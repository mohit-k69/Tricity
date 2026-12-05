import {CAR_CITIES, type Car, type CarCity, type FuelType, type StockStatus} from '../types/car.ts';
import {isDbDate, isShowroomCity} from '../utils/bookingRules.ts';
import {carFullName} from '../utils/carFormat.ts';
import {
  ChatError,
  type BookingIntent,
  type ChatCitation,
  type ChatMessage,
  type BuyerProfile,
  type ChatReply,
  type ChatReplySections,
  type ChatSendOptions,
  type ChatTurn,
  type QuickReply,
} from '../types/chat.ts';

/** How many earlier messages go with each question (the newest ones). */
export const MAX_HISTORY_TURNS = 16;
/** Long answers are trimmed in the history to keep requests small. */
const MAX_TURN_CHARS = 2000;
/** Retrieval plus generation can take a while; give up after this. */
export const CHAT_TIMEOUT_MS = 60_000;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const firstString = (source: Json, keys: readonly string[]): string | undefined => {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
};

const firstNumber = (source: Json, keys: readonly string[]): number | null => {
  for (const key of keys) {
    const value = source[key];
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof number === 'number' && Number.isFinite(number)) return number;
  }
  return null;
};

const firstArray = (source: Json, keys: readonly string[]): unknown[] => {
  for (const key of keys) {
    if (Array.isArray(source[key])) return source[key] as unknown[];
  }
  return [];
};

/**
 * "[Cars shown: 2022 Hyundai Creta SX (Mohali, available, id A)]": tells Rizz
 * which cards the customer already has on screen, so it can refer to them
 * ("the Creta") without showing the same cards again.
 */
export function shownCarsNote(cars: readonly Car[]): string {
  if (cars.length === 0) return '';
  const list = cars
    .map((car) => {
      const details = [car.city, car.stock_status, `id ${car.id}`].filter(Boolean).join(', ');
      return `${carFullName(car) || car.id} (${details})`;
    })
    .join('; ');
  return `[Cars shown: ${list}]`;
}

/**
 * "[Booking panel shown: reschedule]": tells Rizz the app is already handling
 * a booking request, without any booking details or personal data.
 */
export function bookingPanelNote(type: BookingIntent['type']): string {
  return `[Booking panel shown: ${type}]`;
}

/** Earlier messages as context for the Edge Function (failed replies left out). */
export function toHistory(messages: readonly ChatMessage[]): ChatTurn[] {
  return messages.flatMap((message): ChatTurn[] => {
    if (message.role === 'error') return [];
    if (message.role === 'booking') {
      return [{role: 'assistant', content: bookingPanelNote(message.intent.type)}];
    }
    if (message.role === 'user') return [{role: 'user', content: message.text}];
    const note = shownCarsNote(message.cars);
    if (!note) return [{role: 'assistant', content: message.text}];
    // Shortened first, so the note survives the per-turn size limit.
    const text = message.text.trim().slice(0, Math.max(0, MAX_TURN_CHARS - note.length - 2));
    return [{role: 'assistant', content: text ? `${text}\n\n${note}` : note}];
  });
}

/** The last few messages, oldest first, as `{role, content}` turns. */
export function recentHistory(
  turns: readonly ChatTurn[],
  maxTurns: number = MAX_HISTORY_TURNS,
): ChatTurn[] {
  return turns
    .filter((turn) => turn.content.trim().length > 0)
    .slice(-Math.max(0, maxTurns))
    .map((turn) => ({role: turn.role, content: turn.content.trim().slice(0, MAX_TURN_CHARS)}));
}

/**
 * Request body. `message` + `history` is the contract; `messages` repeats the
 * same conversation in the common chat-completions shape for compatibility.
 */
export function buildChatBody(
  message: string,
  history: readonly ChatTurn[],
  {buyerProfile, selection}: ChatSendOptions = {},
) {
  const recent = recentHistory(history);
  const question = message.trim();
  return {
    message: question,
    history: recent,
    messages: [...recent, {role: 'user', content: question}],
    ...(buyerProfile ? {buyer_profile: buyerProfile} : {}),
    ...(selection ? {selection: {slot: selection.slot, value: selection.value}} : {}),
  };
}

/** At most four well-formed answer buttons, without repeats. */
export function toQuickReplies(raw: unknown): QuickReply[] {
  if (!Array.isArray(raw)) return [];
  const replies: QuickReply[] = [];
  for (const item of raw) {
    if (!isObject(item)) continue;
    const label = firstString(item, ['label', 'text']);
    const slot = firstString(item, ['slot']);
    const value = firstString(item, ['value']);
    if (!label || !slot || !value || replies.some((reply) => reply.label === label)) continue;
    replies.push({label: label.slice(0, 60), slot, value});
  }
  return replies.slice(0, 4);
}

const FUEL_TYPES: readonly FuelType[] = ['CNG', 'Diesel', 'EV', 'Hybrid', 'Petrol'];
const STOCK: readonly StockStatus[] = ['available', 'reserved', 'sold'];

/** A recommended car as the backend described it (may be partial). */
export function toChatCar(raw: unknown): Car | null {
  if (typeof raw === 'string') raw = {id: raw};
  if (!isObject(raw)) return null;
  const source = isObject(raw.car) ? {...raw, ...raw.car} : raw;
  const id =
    firstString(source, ['id', 'car_id', 'carId']) ??
    (typeof source.id === 'number' ? String(source.id) : undefined);
  if (!id) return null;

  const fuel = firstString(source, ['fuel_type', 'fuel']);
  const status = firstString(source, ['stock_status', 'status'])?.toLowerCase();
  const city = firstString(source, ['city']);
  const matchedFuel = FUEL_TYPES.find((type) => type.toLowerCase() === fuel?.toLowerCase());
  const matchedCity = CAR_CITIES.find((name) => name.toLowerCase() === city?.toLowerCase());

  return {
    id,
    make: firstString(source, ['make', 'brand']) ?? '',
    model: firstString(source, ['model', 'name', 'title']) ?? '',
    variant: firstString(source, ['variant']) ?? null,
    year: firstNumber(source, ['year']) ?? 0,
    price_inr: firstNumber(source, ['price_inr', 'price']) ?? Number.NaN,
    fuel_type: (matchedFuel ?? fuel ?? '') as FuelType,
    transmission: firstString(source, ['transmission']) ?? '',
    body_type: firstString(source, ['body_type']) ?? null,
    seating_capacity: firstNumber(source, ['seating_capacity']),
    mileage_kmpl: firstNumber(source, ['mileage_kmpl']),
    ev_range_km: firstNumber(source, ['ev_range_km']),
    city: (matchedCity ?? city ?? '') as CarCity,
    sector_location: firstString(source, ['sector_location']) ?? null,
    stock_status: STOCK.find((value) => value === status) ?? 'available',
    color: firstString(source, ['color']) ?? null,
    summary_description: null,
    image_url: firstString(source, ['image_url', 'image']) ?? null,
    created_at: firstString(source, ['created_at']) ?? '',
  };
}

/** A citation from a string, or from any object naming its source. */
export function toCitation(raw: unknown): ChatCitation | null {
  if (typeof raw === 'string') return raw.trim() ? {title: raw.trim()} : null;
  if (!isObject(raw)) return null;
  const title = firstString(raw, [
    'title',
    'name',
    'label',
    'policy',
    'policy_name',
    'document',
    'doc_title',
    'source',
    'section',
  ]);
  const url = firstString(raw, ['url', 'link', 'href']);
  const snippet = firstString(raw, ['snippet', 'excerpt', 'quote', 'content', 'text']);
  if (!title && !url) return null;
  const citation: ChatCitation = {title: title ?? url!};
  if (url && /^https?:\/\//i.test(url)) citation.url = url;
  if (snippet) citation.snippet = snippet;
  return citation;
}

const INTRO_KEYS = ['lead_text', 'leadText', 'intro', 'lead', 'opening'] as const;
const FOLLOW_UP_KEYS = ['follow_up', 'followUp', 'followup', 'follow_up_text'] as const;

/** Non-empty parts as paragraphs. */
const joinParagraphs = (...parts: (string | null | undefined)[]) =>
  parts.filter((part): part is string => Boolean(part)).join('\n\n');

/** `text` after a leading `prefix`, or null when it does not start with it. */
function withoutPrefix(text: string, prefix: string): string | null {
  return text.startsWith(prefix) ? text.slice(prefix.length).trim() : null;
}

/**
 * The reply as one text plus, when the backend sent an opener (`lead_text` /
 * `intro`), the opener and everything meant for below the cars. With an
 * opener, `reply` is read as the follow-up (repeating the opener is fine).
 */
function replySections(
  reply: string,
  intro: string | undefined,
  followUp: string | undefined,
): ChatReplySections & {text: string} {
  const extra = followUp && !reply.includes(followUp) ? followUp : undefined;
  if (!intro) return {text: joinParagraphs(reply, extra)};

  const afterIntro = reply === intro ? '' : (withoutPrefix(reply, intro) ?? reply);
  const below = joinParagraphs(afterIntro, extra);
  return {text: joinParagraphs(intro, below), intro, followUp: below};
}

const BOOKING_TYPES: readonly BookingIntent['type'][] = ['view', 'book', 'reschedule', 'cancel'];

/** `booking_action` from the response, keeping only well-formed fields. */
export function toBookingIntent(raw: unknown): BookingIntent | undefined {
  if (!isObject(raw)) return undefined;
  const type = BOOKING_TYPES.find((value) => value === raw.type);
  if (!type) return undefined;
  const intent: BookingIntent = {type};
  const carId = firstString(raw, ['car_id', 'carId']);
  if (carId && type === 'book') intent.carId = carId;
  const hint = firstString(raw, ['booking_hint', 'bookingHint']);
  if (hint && type !== 'book') intent.bookingHint = hint.slice(0, 80);
  const date = firstString(raw, ['preferred_date', 'preferredDate']);
  if (date && isDbDate(date)) intent.preferredDate = date;
  const city = firstString(raw, ['showroom_city', 'showroomCity']);
  const matchedCity = CAR_CITIES.find((name) => name.toLowerCase() === city?.toLowerCase());
  if (matchedCity && isShowroomCity(matchedCity)) intent.showroomCity = matchedCity;
  // A booking needs a car; without one the reply itself asks which car.
  return type === 'book' && !intent.carId ? undefined : intent;
}

/** Reads the reply text, citations and recommended cars from the response body. */
export function parseChatResponse(body: unknown): ChatReplySections & {
  text: string;
  citations: ChatCitation[];
  cars: Car[];
  bookingIntent?: BookingIntent;
  quickReplies?: QuickReply[];
  buyerProfile?: BuyerProfile;
} {
  if (typeof body === 'string') return {text: body.trim(), citations: [], cars: []};
  if (!isObject(body)) return {text: '', citations: [], cars: []};
  const source = isObject(body.data) ? {...body, ...body.data} : body;

  const message = source.message;
  const reply =
    firstString(source, ['reply', 'answer', 'response', 'text', 'content', 'output']) ??
    (typeof message === 'string'
      ? message.trim()
      : isObject(message)
        ? firstString(message, ['content', 'text'])
        : undefined) ??
    '';
  const sections = replySections(
    reply,
    firstString(source, INTRO_KEYS),
    firstString(source, FOLLOW_UP_KEYS),
  );

  const citations: ChatCitation[] = [];
  const seen = new Set<string>();
  for (const raw of firstArray(source, [
    'citations',
    'sources',
    'policy_citations',
    'policies',
    'references',
  ])) {
    const citation = toCitation(raw);
    const key = citation ? `${citation.title}|${citation.url ?? ''}`.toLowerCase() : '';
    if (citation && !seen.has(key)) {
      seen.add(key);
      citations.push(citation);
    }
  }

  const carIds = new Set<string>();
  const cars: Car[] = [];
  for (const raw of firstArray(source, [
    'cars',
    'recommended_cars',
    'recommendedCars',
    'recommendations',
    'vehicles',
    'car_ids',
    'carIds',
  ])) {
    const car = toChatCar(raw);
    if (car && !carIds.has(car.id)) {
      carIds.add(car.id);
      cars.push(car);
    }
  }

  const bookingIntent = toBookingIntent(source.booking_action);
  const quickReplies = toQuickReplies(source.quick_replies);
  return {
    ...sections,
    citations,
    cars,
    ...(bookingIntent ? {bookingIntent} : {}),
    ...(quickReplies.length ? {quickReplies} : {}),
    ...(isObject(source.buyer_profile) ? {buyerProfile: source.buyer_profile} : {}),
  };
}

/** Opener when the backend sent cars but no words. */
export const FALLBACK_CARS_INTRO = 'Here are the closest matches for you:';

/** Friendly wording for each failure; shown inline with a retry button. */
export const CHAT_ERROR_MESSAGES = {
  network: "Couldn't reach Rizz AI. Check your connection and try again.",
  timeout: 'Rizz AI is taking too long to answer. Please try again.',
  'rate-limit': 'Rizz AI is getting a lot of questions right now. Please try again in a moment.',
  unauthorized: 'Your session has expired. Sign in again, or try again as a guest.',
  server: 'Rizz AI ran into a problem answering that. Please try again.',
  empty: "Rizz AI didn't have an answer for that. Please try again or rephrase.",
} as const;

export interface ChatServiceOptions {
  /** `${VITE_SUPABASE_URL}/functions/v1/chat` */
  endpoint: string;
  publishableKey: string;
  /** The signed-in user's access token, or null for guests. */
  getAccessToken: () => Promise<string | null>;
  /** Live rows for recommended cars, keyed by id (throws when unavailable). */
  lookupCars?: (ids: readonly string[]) => Promise<Map<string, Car>>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Headers for the Edge Function: the user's token when signed in, else the publishable key. */
export function chatHeaders(
  publishableKey: string,
  accessToken: string | null,
): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    apikey: publishableKey,
    Authorization: `Bearer ${accessToken || publishableKey}`,
  };
}

/** Recommended cars in the backend's order, using live rows when the lookup works. */
async function withLiveCars(
  cars: Car[],
  lookupCars: ChatServiceOptions['lookupCars'],
): Promise<Car[]> {
  if (cars.length === 0 || !lookupCars) return cars.filter(isDisplayable);
  let live: Map<string, Car>;
  try {
    live = await lookupCars(cars.map((car) => car.id));
  } catch {
    return cars.filter(isDisplayable);
  }
  // Ids the inventory doesn't have (any more) are dropped.
  return cars.flatMap((car) => (live.has(car.id) ? [live.get(car.id)!] : []));
}

/** Enough to draw a card: a name and a price. */
const isDisplayable = (car: Car) =>
  Boolean(car.make || car.model) && Number.isFinite(car.price_inr);

export function createChatService({
  endpoint,
  publishableKey,
  getAccessToken,
  lookupCars,
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = CHAT_TIMEOUT_MS,
}: ChatServiceOptions) {
  return {
    async sendMessage(
      message: string,
      history: readonly ChatTurn[],
      options: ChatSendOptions = {},
    ): Promise<ChatReply> {
      const accessToken = await getAccessToken().catch(() => null);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: chatHeaders(publishableKey, accessToken),
          body: JSON.stringify(buildChatBody(message, history, options)),
          signal: controller.signal,
        });
      } catch {
        throw controller.signal.aborted
          ? new ChatError('timeout', CHAT_ERROR_MESSAGES.timeout)
          : new ChatError('network', CHAT_ERROR_MESSAGES.network);
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        if (response.status === 429)
          throw new ChatError('rate-limit', CHAT_ERROR_MESSAGES['rate-limit']);
        if (response.status === 401 || response.status === 403) {
          throw new ChatError('unauthorized', CHAT_ERROR_MESSAGES.unauthorized);
        }
        throw new ChatError('server', CHAT_ERROR_MESSAGES.server);
      }

      let body: unknown;
      try {
        const raw = await response.text();
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw; // plain-text answer
        }
      } catch {
        throw new ChatError('network', CHAT_ERROR_MESSAGES.network);
      }

      const parsed = parseChatResponse(body);
      const cars = await withLiveCars(parsed.cars, lookupCars);
      if (!parsed.text && cars.length === 0 && !parsed.bookingIntent)
        throw new ChatError('empty', CHAT_ERROR_MESSAGES.empty);
      return {...parsed, text: parsed.text || FALLBACK_CARS_INTRO, cars};
    },
  };
}
