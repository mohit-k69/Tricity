/**
 * One chat turn: the model routes the question to search_cars /
 * search_policies, we run them, and the model writes the final JSON answer.
 * The response matches what the app reads (lead_text, cars, follow_up,
 * reply, citations); car ids and citations are checked against what the
 * tools actually returned, so the model can't show a car or policy it made up.
 */
import {
  applySelection,
  describeConstraints,
  discoveryNote,
  evaluateDiscovery,
  extractionMessages,
  meetsHard,
  mergeProfileUpdate,
  parseProfileUpdate,
  PROFILE_TOOL,
  profileFilters,
  readSelection,
  recordQuestion,
  sanitizeProfile,
  WANTS_CARS_NOW,
  withQuestion,
  type BuyerProfile,
  type Discovery,
  type DiscoveryStatus,
  type ExtractionInput,
  type ProfileUpdate,
  type QuickReply,
  type Selection,
  type Slot,
} from './discovery.ts';
import type {Complete, LlmMessage, ToolCall, ToolChoice} from './openrouter.ts';
import {SYSTEM_PROMPT} from './prompt.ts';
import {RateLimitError, type RateLimitVerdict} from './rateLimit.ts';
import {
  carResultForModel,
  policyResultForModel,
  ROUTER_TOOLS,
  searchCars,
  searchPolicies,
  type CarFilters,
  type CarRow,
  type CarSearchArgs,
  type Embed,
  type PolicyRow,
  type PreparedCarSearch,
  type RetrievalStore,
} from './router.ts';

export const MAX_MESSAGE_CHARS = 2000;
/** Earlier messages kept as context, so requirements from early in the chat are remembered. */
export const MAX_HISTORY_TURNS = 16;
/** Rounds of tool calls before the model must answer (lets it search, then relax and search again). */
export const MAX_TOOL_ROUNDS = 3;
const MAX_CARS_SHOWN = 4;
const SNIPPET_CHARS = 240;
/** Available cars read once per discovery turn (production has about 50). */
export const INVENTORY_LIMIT = 200;
/** Rows fetched before a search's results are checked against the customer's requirements. */
const CONSTRAINED_FETCH_LIMIT = 40;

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
  /**
   * Reads what a free-text message says about the car the customer wants
   * (see createProfileExtractor). Without it, only quick-reply selections
   * and the profile the app sent back are used.
   */
  extractProfile?: (input: ExtractionInput) => Promise<ProfileUpdate | null>;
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

/** The readiness gate's decision for this turn (for the app and for debugging). */
export interface DiscoveryTrace {
  status: DiscoveryStatus;
  ready: boolean;
  matching: number;
  missing: Slot[];
  next_question: Slot | null;
}

export interface ChatResponse {
  lead_text: string;
  follow_up: string;
  reply: string;
  cars: CarRow[];
  citations: ChatCitation[];
  /** Set when the customer wants to view, book, reschedule or cancel a test drive. */
  booking_action: BookingAction | null;
  /** Answer buttons for the question this reply asks ([] when it asks none). */
  quick_replies: QuickReply[];
  /** What is known about the car the customer wants; the app sends it back next turn. */
  buyer_profile: BuyerProfile;
  /** Null when the customer isn't shopping for a car. */
  discovery: DiscoveryTrace | null;
  router: RouterTrace[];
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export interface ChatRequest {
  message: string;
  history: {role: 'user' | 'assistant'; content: string}[];
  /** The previous reply's buyer_profile (empty for a new conversation or an older app). */
  profile: BuyerProfile;
  hadProfile: boolean;
  /** A quick reply the customer tapped (its label is `message`). */
  selection?: Selection;
}

/** `{message, history, buyer_profile?, selection?}` from the app, size-limited. */
export function readChatRequest(body: unknown): ChatRequest {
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
  const selection = readSelection(body.selection);
  return {
    message,
    history,
    profile: sanitizeProfile(body.buyer_profile),
    hadProfile: isObject(body.buyer_profile),
    ...(selection ? {selection} : {}),
  };
}

/**
 * `update_buyer_profile` as a forced tool call with a short prompt of its
 * own: a small, separate request that reads the customer's newest message.
 */
export function createProfileExtractor(complete: Complete) {
  return async (input: ExtractionInput): Promise<ProfileUpdate | null> => {
    const toolChoice: ToolChoice = {type: 'function', function: {name: 'update_buyer_profile'}};
    const result = await complete({
      messages: extractionMessages(input),
      tools: [PROFILE_TOOL],
      toolChoice,
      maxTokens: 600,
    });
    const call = result.toolCalls.find((item) => item.function?.name === 'update_buyer_profile');
    if (!call) return null;
    const raw = call.function.arguments;
    let args: unknown = raw;
    if (typeof raw === 'string') {
      try {
        args = JSON.parse(raw);
      } catch {
        return null;
      }
    }
    return isObject(args) ? parseProfileUpdate(args) : null;
  };
}

/** The profile without the bookkeeping, to tell whether the customer changed anything. */
const needs = ({asked: _asked, last_question: _last, ...rest}: BuyerProfile) =>
  JSON.stringify(rest);

/**
 * Browsing searches carry the customer's hard requirements (the profile
 * wins over the model's filters) and only cars that meet them come back.
 * A search for a specific model is left as it is: the customer asked about
 * that car.
 */
function constrainSearch(profile: BuyerProfile) {
  return (args: CarSearchArgs): PreparedCarSearch => {
    if (!profile.shopping || args.filters.model) return {args};
    const filters = profileFilters(args.filters, profile) as CarFilters;
    if (!filters.stock_status) filters.stock_status = 'available';
    return {
      args: {...args, filters},
      keep: (car) => meetsHard(profile, car),
      fetchLimit: CONSTRAINED_FETCH_LIMIT,
      enforced: describeConstraints(profile),
    };
  };
}

const AGREES =
  /^\W*(yes|yeah|yep|sure|ok(ay)?|fine|of course|definitely|absolutely|why not|i'?m (flexible|open)|flexible|open to (it|that|other)|other colou?rs (are|is) (fine|ok(ay)?))\b/i;
const DISAGREES = /\b(no|not|only|never|nothing else|don'?t|do not|must)\b/i;

const NO_DISCOVERY_QUESTION_INTENTS = new Set(['booking', 'off_topic']);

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
  const request = readChatRequest(body);
  const {message, history, selection} = request;
  const verdict = await deps.checkRateLimit?.();
  if (verdict && !verdict.allowed) throw new RateLimitError(verdict.retryAfterSeconds);
  const now = deps.now?.() ?? new Date();

  // 1. The buyer profile: a tapped quick reply is applied as it is; free text is read by the model.
  const before = request.profile;
  let profile = selection ? applySelection(before, selection) : before;
  let update: ProfileUpdate | null = null;
  if (!selection && deps.extractProfile) {
    // One retry: a missed reading would let the turn skip the gate.
    for (let attempt = 1; attempt <= 2 && !update; attempt += 1) {
      try {
        update = await deps.extractProfile({
          profile,
          hadProfile: request.hadProfile,
          history,
          message,
        });
      } catch (error) {
        deps.log?.({
          profile_error: error instanceof Error ? error.message : String(error),
          attempt,
        });
      }
    }
  }
  // A plain yes to "Would you consider other colours?" means other colours are fine,
  // even if the model's reading missed it (it can never touch anything but colour).
  if (
    !selection &&
    before.last_question === 'color_flex' &&
    !update?.color_flexibility &&
    !update?.color &&
    !update?.keep_requirements &&
    AGREES.test(message) &&
    !DISAGREES.test(message)
  ) {
    profile = applySelection(profile, {slot: 'color_flex', value: 'any'});
  }
  if (update) {
    // A hard requirement changes only if the customer's own words are about it.
    const guardText = request.hadProfile
      ? message
      : [
          ...history.filter((turn) => turn.role === 'user').map((turn) => turn.content),
          message,
        ].join('\n');
    const merged = mergeProfileUpdate(profile, update, {
      guardText,
      lastQuestion: before.last_question,
    });
    profile = merged.profile;
    if (merged.ignored.length) deps.log?.({profile_change_ignored: merged.ignored});
  }
  const intent = selection ? 'shopping' : update?.intent;
  const wantsNow = !selection && (update?.wants_cars_now === true || WANTS_CARS_NOW.test(message));

  // 2. The readiness gate, from the profile and the cars in stock.
  let discovery: Discovery | null = null;
  if (profile.shopping) {
    try {
      const inventory = await deps.store.keywordSearchCars(
        {stock_status: 'available'},
        INVENTORY_LIMIT,
      );
      discovery = evaluateDiscovery(profile, inventory, {wantsNow});
    } catch (error) {
      deps.log?.({inventory_error: error instanceof Error ? error.message : String(error)});
    }
  }
  const askNext = Boolean(discovery?.next) && !NO_DISCOVERY_QUESTION_INTENTS.has(intent ?? '');
  deps.log?.({
    discovery: discovery?.status ?? 'off',
    intent,
    missing: discovery?.missing,
    next: askNext ? discovery?.next?.slot : undefined,
  });

  const messages: LlmMessage[] = [
    {role: 'system', content: SYSTEM_PROMPT},
    {role: 'system', content: todayNote(now)},
    ...history,
    {role: 'user', content: message},
    ...(discovery
      ? [{role: 'system' as const, content: discoveryNote(profile, discovery, {askNext})}]
      : []),
  ];
  const carsSeen = new Map<string, CarRow>();
  /** Cars from a search for a specific model (the customer asked about that car). */
  const lookedUp = new Set<string>();
  const policiesSeen: PolicyRow[] = [];
  const router: RouterTrace[] = [];
  const prepare = constrainSearch(profile);

  const runTool = async (call: ToolCall): Promise<Json> => {
    const name = call.function?.name;
    try {
      if (name === 'search_cars') {
        const result = await searchCars(call.function.arguments, deps, prepare);
        for (const car of result.cars) {
          carsSeen.set(String(car.id), car);
          if (result.filters.model) lookedUp.add(String(car.id));
        }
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

  // Once the needs are understood, a turn that changed them (or asked for cars) always searches.
  const mustSearch =
    discovery?.ready === true &&
    (intent === 'shopping' || wantsNow) &&
    (wantsNow || needs(profile) !== needs(before));
  let content: string | null = null;
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    // After the last tool round the model must answer from what it has.
    const canUseTools = round < MAX_TOOL_ROUNDS;
    const result = await deps.complete({
      messages,
      tools: canUseTools ? ROUTER_TOOLS : undefined,
      ...(canUseTools && round === 0 && mustSearch
        ? {toolChoice: {type: 'function', function: {name: 'search_cars'}} as ToolChoice}
        : {}),
    });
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
  // The gate decides whether there are cards at all: while needs are still being
  // understood, only the car the customer asked to book. Cards always meet the
  // customer's hard requirements, unless the customer asked about that model.
  const showCars = !discovery || discovery.ready;
  const cars = carIds
    .flatMap((id) => (carsSeen.has(id) ? [carsSeen.get(id)!] : []))
    .filter((car) =>
      showCars
        ? !profile.shopping || lookedUp.has(String(car.id)) || meetsHard(profile, car)
        : String(car.id) === bookingAction?.car_id,
    )
    .slice(0, MAX_CARS_SHOWN);
  if (cars.length < carIds.filter((id) => carsSeen.has(id)).length) {
    deps.log?.({cards_withheld: carIds.length - cars.length, gate: discovery?.status});
  }
  const citations = resolveCitations(answer.citations, policiesSeen);

  let lead = answer.lead_text;
  let followUp = answer.follow_up;
  // The quick replies answer the question this reply asks: make sure it ends with it.
  const next = askNext && !cars.length ? discovery?.next : undefined;
  if (next) {
    lead = withQuestion([lead, followUp].filter(Boolean).join('\n\n') || answer.reply, next);
    followUp = '';
  }
  const reply =
    (lead || followUp ? [lead, followUp].filter(Boolean).join('\n\n') : answer.reply) ||
    (cars.length ? '' : FALLBACK_REPLY);
  profile = recordQuestion(profile, next?.slot);
  return {
    lead_text: lead,
    follow_up: followUp,
    reply,
    cars,
    citations,
    booking_action: bookingAction,
    quick_replies: next?.options ?? [],
    buyer_profile: profile,
    discovery: discovery
      ? {
          status: discovery.status,
          ready: discovery.ready,
          matching: discovery.matching,
          missing: discovery.missing,
          next_question: next?.slot ?? null,
        }
      : null,
    router,
  };
}
