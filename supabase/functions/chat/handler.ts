/**
 * One chat turn: the model routes the question to search_cars /
 * search_policies, we run them, and the model writes the final JSON answer.
 * The response matches what the app reads (lead_text, cars, follow_up,
 * reply, citations); car ids and citations are checked against what the
 * tools actually returned, so the model can't show a car or policy it made up.
 */
import type {Complete, LlmMessage, ToolCall} from './openrouter.ts';
import {SYSTEM_PROMPT} from './prompt.ts';
import {RateLimitError, type RateLimitVerdict} from './rateLimit.ts';
import {
  carResultForModel,
  policyResultForModel,
  ROUTER_TOOLS,
  searchCars,
  searchPolicies,
  type CarRow,
  type Embed,
  type PolicyRow,
  type RetrievalStore,
} from './router.ts';

export const MAX_MESSAGE_CHARS = 2000;
/** Earlier messages kept as context, so requirements from early in the chat are remembered. */
export const MAX_HISTORY_TURNS = 16;
/** Rounds of tool calls before the model must answer (lets it search, then relax and search again). */
export const MAX_TOOL_ROUNDS = 3;
const MAX_CARS_SHOWN = 4;
const SNIPPET_CHARS = 240;

export class BadRequestError extends Error {}

export interface ChatDeps {
  complete: Complete;
  embed: Embed;
  store: RetrievalStore;
  /**
   * Counts this turn against the caller's limits; runs after the request is
   * validated and before any OpenRouter call. Throws RateLimitError when over.
   */
  checkRateLimit?: () => Promise<RateLimitVerdict>;
  /** Server-side log of each retrieval (never sent to the model). */
  log?: (event: Record<string, unknown>) => void;
  /** The current time (tests pass a fixed one). */
  now?: () => Date;
}

export const BOOKING_ACTION_TYPES = ['view', 'book', 'reschedule', 'cancel'] as const;
const SHOWROOM_CITIES = ['Chandigarh', 'Mohali', 'Panchkula'] as const;
const MAX_DAYS_AHEAD = 60;

/**
 * What the customer wants to do with their test drives. Only a hint for the
 * app's booking panel, which signs the customer in and makes every change
 * with their own session: this function never reads or writes bookings.
 */
export interface BookingAction {
  type: (typeof BOOKING_ACTION_TYPES)[number];
  car_id?: string;
  booking_hint?: string;
  preferred_date?: string;
  showroom_city?: (typeof SHOWROOM_CITIES)[number];
}

export interface ChatCitation {
  title: string;
  doc_name: string;
  section_header: string | null;
  snippet?: string;
}

/** One line per tool call, returned so the router's decisions are visible. */
export interface RouterTrace {
  tool: string;
  mode: string;
  result_count: number;
  fallback?: string;
  error?: true;
}

export interface ChatResponse {
  lead_text: string;
  follow_up: string;
  reply: string;
  cars: CarRow[];
  citations: ChatCitation[];
  /** Set when the customer wants to view, book, reschedule or cancel a test drive. */
  booking_action: BookingAction | null;
  router: RouterTrace[];
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** `{message, history}` from the app, size-limited. */
export function readChatRequest(body: unknown): {message: string; history: LlmMessage[]} {
  if (!isObject(body)) throw new BadRequestError('Expected a JSON object');
  const message = text(body.message).slice(0, MAX_MESSAGE_CHARS);
  if (!message) throw new BadRequestError('`message` is required');
  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history = rawHistory
    .filter(
      (turn): turn is {role: 'user' | 'assistant'; content: string} =>
        isObject(turn) &&
        (turn.role === 'user' || turn.role === 'assistant') &&
        text(turn.content) !== '',
    )
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => ({role: turn.role, content: text(turn.content).slice(0, MAX_MESSAGE_CHARS)}));
  return {message, history};
}

/** The model's final JSON (tolerates code fences and stray prose around it). */
export function parseModelAnswer(content: string | null): {
  lead_text: string;
  follow_up: string;
  reply: string;
  carIds: string[];
  citations: {doc_name: string; section_header: string}[];
  bookingAction: unknown;
} {
  const raw = (content ?? '').trim();
  let parsed: unknown;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      parsed = JSON.parse(raw.slice(start, end + 1));
    } catch {
      parsed = undefined;
    }
  }
  if (!isObject(parsed)) {
    return {
      lead_text: '',
      follow_up: '',
      reply: raw,
      carIds: [],
      citations: [],
      bookingAction: null,
    };
  }
  const carIds = (Array.isArray(parsed.cars) ? parsed.cars : [])
    .map((car) => (isObject(car) ? car.id : car))
    .map((id) => (typeof id === 'number' ? String(id) : text(id)))
    .filter(Boolean);
  const citations = (Array.isArray(parsed.citations) ? parsed.citations : []).flatMap((item) =>
    isObject(item)
      ? [{doc_name: text(item.doc_name ?? item.title), section_header: text(item.section_header)}]
      : typeof item === 'string'
        ? [{doc_name: item.trim(), section_header: ''}]
        : [],
  );
  return {
    lead_text: text(parsed.lead_text),
    follow_up: text(parsed.follow_up),
    reply: text(parsed.reply),
    carIds,
    citations,
    bookingAction: parsed.booking_action ?? null,
  };
}

/** YYYY-MM-DD for `date` in India. */
export function indiaDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata'}).format(date);
}

/** "Today is Thursday, 3 December 2026 (2026-12-03) in India." for relative dates. */
export function todayNote(date: Date): string {
  const long = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return `Today is ${long} (${indiaDate(date)}) in India.`;
}

const addDays = (value: string, days: number) => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const isRealDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/**
 * The model's booking_action, keeping only well-formed fields: a known type,
 * a car this turn's search returned (and that is available) for 'book', a
 * bookable date and a real showroom. Anything else is dropped.
 */
export function resolveBookingAction(
  raw: unknown,
  carsSeen: ReadonlyMap<string, CarRow>,
  today: string,
): BookingAction | null {
  if (!isObject(raw)) return null;
  const type = BOOKING_ACTION_TYPES.find((value) => value === text(raw.type).toLowerCase());
  if (!type) return null;
  const action: BookingAction = {type};
  if (type === 'book') {
    const car = carsSeen.get(text(raw.car_id));
    if (!car || car.stock_status !== 'available') return null;
    action.car_id = String(car.id);
  } else {
    const hint = text(raw.booking_hint)
      .replace(/[[\]{}<>]/g, '')
      .slice(0, 60)
      .trim();
    if (hint) action.booking_hint = hint;
  }
  const date = text(raw.preferred_date);
  if (isRealDate(date) && date >= today && date <= addDays(today, MAX_DAYS_AHEAD)) {
    action.preferred_date = date;
  }
  const city = SHOWROOM_CITIES.find((name) => same(name, text(raw.showroom_city)));
  if (city) action.showroom_city = city;
  return action;
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/** Only sections search_policies returned; a doc_name alone matches its first retrieved section. */
export function resolveCitations(
  cited: {doc_name: string; section_header: string}[],
  retrieved: readonly PolicyRow[],
): ChatCitation[] {
  const seen = new Set<string>();
  const result: ChatCitation[] = [];
  for (const citation of cited) {
    const section =
      retrieved.find(
        (row) =>
          same(row.doc_name, citation.doc_name) &&
          same(row.section_header, citation.section_header),
      ) ??
      (citation.section_header
        ? undefined
        : retrieved.find((row) => same(row.doc_name, citation.doc_name)));
    if (!section) continue;
    const key = `${section.doc_name}|${section.section_header ?? ''}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const snippet = section.content.replace(/\s+/g, ' ').trim();
    result.push({
      title: section.section_header
        ? `${section.doc_name} · ${section.section_header}`
        : section.doc_name,
      doc_name: section.doc_name,
      section_header: section.section_header,
      ...(snippet
        ? {
            snippet:
              snippet.length > SNIPPET_CHARS ? `${snippet.slice(0, SNIPPET_CHARS - 1)}…` : snippet,
          }
        : {}),
    });
  }
  return result;
}

const FALLBACK_REPLY =
  "Sorry, I couldn't put an answer together just now. Could you ask that again?";

export async function answerChat(body: unknown, deps: ChatDeps): Promise<ChatResponse> {
  const {message, history} = readChatRequest(body);
  const verdict = await deps.checkRateLimit?.();
  if (verdict && !verdict.allowed) throw new RateLimitError(verdict.retryAfterSeconds);
  const now = deps.now?.() ?? new Date();
  const messages: LlmMessage[] = [
    {role: 'system', content: SYSTEM_PROMPT},
    {role: 'system', content: todayNote(now)},
    ...history,
    {role: 'user', content: message},
  ];
  const carsSeen = new Map<string, CarRow>();
  const policiesSeen: PolicyRow[] = [];
  const router: RouterTrace[] = [];

  const runTool = async (call: ToolCall): Promise<Json> => {
    const name = call.function?.name;
    try {
      if (name === 'search_cars') {
        const result = await searchCars(call.function.arguments, deps);
        for (const car of result.cars) carsSeen.set(String(car.id), car);
        router.push({
          tool: name,
          mode: result.mode,
          result_count: result.cars.length,
          ...(result.fallback ? {fallback: result.fallback} : {}),
        });
        deps.log?.({
          tool: name,
          mode: result.mode,
          filters: result.filters,
          count: result.cars.length,
        });
        return carResultForModel(result);
      }
      if (name === 'search_policies') {
        const result = await searchPolicies(call.function.arguments, deps);
        policiesSeen.push(...result.sections);
        router.push({tool: name, mode: result.mode, result_count: result.sections.length});
        deps.log?.({tool: name, mode: result.mode, count: result.sections.length});
        return policyResultForModel(result);
      }
      return {error: `Unknown tool ${name}`};
    } catch (error) {
      router.push({tool: name ?? 'unknown', mode: 'error', result_count: 0, error: true});
      deps.log?.({tool: name, error: error instanceof Error ? error.message : String(error)});
      return {error: 'Search is unavailable right now. Tell the buyer and offer to try again.'};
    }
  };

  let content: string | null = null;
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    // After the last tool round the model must answer from what it has.
    const canUseTools = round < MAX_TOOL_ROUNDS;
    const result = await deps.complete({messages, tools: canUseTools ? ROUTER_TOOLS : undefined});
    if (result.toolCalls.length === 0 || !canUseTools) {
      content = result.content;
      break;
    }
    messages.push({role: 'assistant', content: result.content, tool_calls: result.toolCalls});
    const outputs = await Promise.all(result.toolCalls.map(runTool));
    result.toolCalls.forEach((call, index) =>
      messages.push({role: 'tool', tool_call_id: call.id, content: JSON.stringify(outputs[index])}),
    );
  }

  const answer = parseModelAnswer(content);
  const bookingAction = resolveBookingAction(answer.bookingAction, carsSeen, indiaDate(now));
  // Cards are only the cars the model chose, and only ones a search returned this
  // turn. An empty (or missing) `cars` means no cards: retrieved cars are never
  // shown as a fallback, because many turns search without recommending.
  // A car to book is always among the cards (the app books it from there).
  const carIds = [
    ...new Set([...(bookingAction?.car_id ? [bookingAction.car_id] : []), ...answer.carIds]),
  ];
  const cars = carIds
    .flatMap((id) => (carsSeen.has(id) ? [carsSeen.get(id)!] : []))
    .slice(0, MAX_CARS_SHOWN);
  const citations = resolveCitations(answer.citations, policiesSeen);

  const lead = answer.lead_text;
  const followUp = answer.follow_up;
  const reply =
    (lead || followUp ? [lead, followUp].filter(Boolean).join('\n\n') : answer.reply) ||
    (cars.length ? '' : FALLBACK_REPLY);
  return {
    lead_text: lead,
    follow_up: followUp,
    reply,
    cars,
    citations,
    booking_action: bookingAction,
    router,
  };
}
