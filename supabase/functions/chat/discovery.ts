/**
 * Consultative discovery for Rizz: the buyer profile, the recommendation
 * readiness gate, the next question with its quick replies, and the hard
 * constraints every browsing search must keep.
 *
 * The profile travels with the conversation (the app sends back the
 * `buyer_profile` of the previous reply); nothing is stored server-side.
 * What the customer says is read into it in two ways:
 *   - a quick-reply click arrives as a canonical {slot, value} selection and
 *     is applied here, without the model;
 *   - free text is read by a small forced tool call (`update_buyer_profile`),
 *     and every change to a hard constraint is accepted only if the newest
 *     message is about that topic or answers the question just asked about
 *     it. So "yes" to "other colours?" can never relax fuel or budget.
 * Whether to recommend, and what to ask next, is decided in code from the
 * profile and the live inventory, never by the model alone.
 *
 * No Deno or npm imports here, so the logic runs under Node's test runner.
 */
import type {CarRow} from './router.ts';

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export const BODY_TYPES = ['Hatchback', 'Sedan', 'Compact SUV', 'SUV', 'MPV'] as const;
export type BodyType = (typeof BODY_TYPES)[number];
export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'EV', 'Hybrid'] as const;
export type FuelType = (typeof FUEL_TYPES)[number];
export const TRANSMISSIONS = ['Manual', 'Automatic'] as const;
export type Transmission = (typeof TRANSMISSIONS)[number];
export const USAGES = ['city', 'mixed', 'highway', 'family'] as const;
export type Usage = (typeof USAGES)[number];
export const MILEAGE_PRIORITIES = ['high', 'balanced', 'performance', 'any'] as const;
export type MileagePriority = (typeof MILEAGE_PRIORITIES)[number];
export const COLOR_FLEX = ['strict', 'similar', 'any'] as const;
export type ColorFlex = (typeof COLOR_FLEX)[number];

/** What a question is about. Quick replies carry one of these back. */
export const SLOTS = [
  'usage',
  'budget',
  'body_type',
  'fuel',
  'mileage',
  'transmission',
  'seats',
  'color_flex',
  'color_choice',
  'relax',
] as const;
export type Slot = (typeof SLOTS)[number];

/** Topics a customer can say "no preference" to. */
const NO_PREFERENCE_TOPICS = [
  'budget',
  'body_type',
  'fuel',
  'mileage',
  'transmission',
  'seats',
  'color',
] as const;
type Topic = (typeof NO_PREFERENCE_TOPICS)[number];

export interface BuyerProfile {
  /** The customer wants to buy a car (sticky once true): discovery applies. */
  shopping?: boolean;
  body_type?: BodyType | 'any';
  max_budget_inr?: number | 'any';
  /** Said they can change the budget without giving a new maximum yet. */
  budget_review?: boolean;
  usage?: Usage;
  fuel?: FuelType[] | 'any';
  mileage_priority?: MileagePriority;
  /** A stated minimum, in the unit of `mileageUnit(fuel)`. */
  min_mileage?: number;
  transmission?: Transmission | 'any';
  seats_min?: number | 'any';
  /** A plain colour word, lower case ("pink"). */
  color?: string;
  /** strict unless the customer said otherwise: never assumed. */
  color_flex?: ColorFlex;
  /** Asked to see which colours we have (next question: pick one). */
  show_colors?: boolean;
  /** Keeps every requirement even though nothing matches. */
  keep_exact?: boolean;
  /** Flexible preferences (never filters). */
  brands?: string[];
  features?: string[];
  city?: string;
  /** Mentioned family, children or parents: seating matters. */
  family?: boolean;
  /** How often each question was asked (asked twice and skipped → stop asking). */
  asked?: Partial<Record<Slot, number>>;
  /** The question the previous reply asked. */
  last_question?: Slot;
}

export interface QuickReply {
  label: string;
  slot: Slot;
  value: string;
}

export interface Selection {
  slot: Slot;
  value: string;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((item) => typeof value === 'string' && item.toLowerCase() === value.toLowerCase());
const shortText = (value: unknown, max = 40) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const positive = (value: unknown, max: number): number | undefined => {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) && number > 0 && number <= max
    ? number
    : undefined;
};

export const lakhLabel = (inr: number) => {
  const lakh = inr / 100_000;
  return `₹${Number.isInteger(lakh) ? lakh : lakh.toFixed(2)} Lakh`;
};

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

/** Plain colours and the words manufacturers use for them ("Starry Night" is a dark blue). */
const COLOR_FAMILIES: Record<string, readonly string[]> = {
  white: ['white', 'pearl', 'snow', 'arctic', 'ivory', 'polar', 'frost'],
  black: ['black', 'midnight', 'phantom', 'onyx', 'obsidian', 'ebony', 'abyss'],
  grey: ['grey', 'gray', 'graphite', 'titan', 'gunmetal', 'slate', 'charcoal', 'magma'],
  silver: ['silver', 'steel', 'platinum', 'chrome'],
  red: ['red', 'maroon', 'wine', 'burgundy', 'crimson', 'ruby', 'cherry', 'fire', 'sangria'],
  pink: ['pink', 'rose', 'magenta', 'fuchsia', 'blush'],
  blue: ['blue', 'navy', 'azure', 'ocean', 'cobalt', 'denim', 'sapphire', 'teal', 'starry'],
  green: ['green', 'olive', 'jade', 'emerald', 'lime', 'mint'],
  brown: ['brown', 'bronze', 'copper', 'mocha', 'coffee', 'beige', 'sand', 'gold', 'champagne'],
  orange: ['orange', 'amber', 'tangerine', 'sunset'],
  yellow: ['yellow', 'lemon', 'mustard'],
  purple: ['purple', 'violet', 'lavender', 'plum'],
};
/** "Similar shades only": the colour itself and its neighbours. */
const SIMILAR_COLORS: Record<string, readonly string[]> = {
  white: ['white', 'silver'],
  black: ['black', 'grey'],
  grey: ['grey', 'silver', 'black'],
  silver: ['silver', 'grey', 'white'],
  red: ['red', 'pink', 'orange'],
  pink: ['pink', 'red', 'purple'],
  blue: ['blue', 'purple'],
  green: ['green'],
  brown: ['brown', 'orange', 'yellow'],
  orange: ['orange', 'red', 'brown'],
  yellow: ['yellow', 'orange'],
  purple: ['purple', 'pink', 'blue'],
};
const COLOR_WORDS = Object.values(COLOR_FAMILIES).flat();

/** The plain colour of a manufacturer colour name ("Pearl Arctic White" → white). */
export function baseColor(name: string | null | undefined): string | undefined {
  const text = (name ?? '').toLowerCase();
  if (!text) return undefined;
  const words = text.split(/[^a-z]+/);
  // The plain colour word wins ("Rose Gold" is not decided by "gold" alone).
  for (const family of Object.keys(COLOR_FAMILIES)) if (words.includes(family)) return family;
  if (words.includes('gray')) return 'grey';
  for (const [family, synonyms] of Object.entries(COLOR_FAMILIES)) {
    if (synonyms.some((word) => words.includes(word))) return family;
  }
  return undefined;
}

function normalizeColor(value: unknown): string | undefined {
  const text = shortText(value, 30).toLowerCase();
  if (!text || /^(any|none|null|no preference)$/.test(text)) return undefined;
  return baseColor(text) ?? (text.replace(/[^a-z ]/g, '').trim() || undefined);
}

// ---------------------------------------------------------------------------
// Matching cars to the profile (same meaning as the SQL filters: ILIKE contains)
// ---------------------------------------------------------------------------

const contains = (value: string | null | undefined, needle: string) =>
  (value ?? '').toLowerCase().includes(needle.toLowerCase());

/** How efficiency is quoted for a fuel: kmpl, km/kg for CNG, km of range for EVs. */
export function mileageUnit(fuel: string | null | undefined): 'kmpl' | 'km/kg' | 'km' {
  const upper = (fuel ?? '').toUpperCase();
  if (upper === 'CNG') return 'km/kg';
  if (upper === 'EV') return 'km';
  return 'kmpl';
}

const efficiencyOf = (car: CarRow) =>
  car.fuel_type?.toUpperCase() === 'EV' ? car.ev_range_km : car.mileage_kmpl;

/** The unit the profile's minimum is in (one fuel chosen, else kmpl). */
const profileMileageUnit = (profile: BuyerProfile) =>
  mileageUnit(Array.isArray(profile.fuel) && profile.fuel.length === 1 ? profile.fuel[0] : null);

export type HardField =
  'budget' | 'body_type' | 'fuel' | 'transmission' | 'seats' | 'color' | 'mileage';

/** Does the car meet the customer's hard constraints (optionally ignoring one)? */
export function meetsHard(profile: BuyerProfile, car: CarRow, ignore?: HardField): boolean {
  const budget = profile.max_budget_inr;
  if (ignore !== 'budget' && typeof budget === 'number' && (car.price_inr ?? Infinity) > budget)
    return false;
  const body = profile.body_type;
  if (ignore !== 'body_type' && body && body !== 'any' && !contains(car.body_type, body))
    return false;
  const fuel = profile.fuel;
  if (
    ignore !== 'fuel' &&
    Array.isArray(fuel) &&
    fuel.length &&
    !fuel.some((type) => (car.fuel_type ?? '').toLowerCase() === type.toLowerCase())
  )
    return false;
  const gear = profile.transmission;
  if (ignore !== 'transmission' && gear && gear !== 'any' && !contains(car.transmission, gear))
    return false;
  const seats = profile.seats_min;
  if (ignore !== 'seats' && typeof seats === 'number' && (car.seating_capacity ?? 0) < seats)
    return false;
  if (ignore !== 'color' && profile.color && !colorMatches(profile, car)) return false;
  if (ignore !== 'mileage' && profile.min_mileage) {
    const value = efficiencyOf(car);
    if (mileageUnit(car.fuel_type) !== profileMileageUnit(profile)) return false;
    if (typeof value !== 'number' || value < profile.min_mileage) return false;
  }
  return true;
}

function colorMatches(profile: BuyerProfile, car: CarRow): boolean {
  const wanted = profile.color!;
  const flex = profile.color_flex ?? 'strict';
  if (flex === 'any') return true;
  if (flex === 'strict') return contains(car.color, wanted);
  const family = SIMILAR_COLORS[wanted] ?? [wanted];
  const base = baseColor(car.color);
  return contains(car.color, wanted) || (base !== undefined && family.includes(base));
}

/** True when the profile limits which cars fit at all. */
export function hasHardConstraints(profile: BuyerProfile): boolean {
  return (
    typeof profile.max_budget_inr === 'number' ||
    (profile.body_type !== undefined && profile.body_type !== 'any') ||
    Array.isArray(profile.fuel) ||
    (profile.transmission !== undefined && profile.transmission !== 'any') ||
    typeof profile.seats_min === 'number' ||
    (profile.color !== undefined && profile.color_flex !== 'any') ||
    profile.min_mileage !== undefined
  );
}

// ---------------------------------------------------------------------------
// Reading the profile the app sent back
// ---------------------------------------------------------------------------

const MAX_PRICE = 100_000_000; // ₹10 crore

/** The client's copy of the profile, keeping only well-formed fields. */
export function sanitizeProfile(raw: unknown): BuyerProfile {
  if (!isObject(raw)) return {};
  const profile: BuyerProfile = {};
  if (raw.shopping === true) profile.shopping = true;
  const body = raw.body_type === 'any' ? 'any' : oneOf(BODY_TYPES, raw.body_type);
  if (body) profile.body_type = body;
  if (raw.max_budget_inr === 'any') profile.max_budget_inr = 'any';
  else {
    const budget = positive(raw.max_budget_inr, MAX_PRICE);
    if (budget) profile.max_budget_inr = Math.round(budget);
  }
  if (raw.budget_review === true) profile.budget_review = true;
  const usage = oneOf(USAGES, raw.usage);
  if (usage) profile.usage = usage;
  if (raw.fuel === 'any') profile.fuel = 'any';
  else if (Array.isArray(raw.fuel)) {
    const fuels = [...new Set(raw.fuel.map((item) => oneOf(FUEL_TYPES, item)).filter(Boolean))];
    if (fuels.length) profile.fuel = fuels as FuelType[];
  }
  const priority = oneOf(MILEAGE_PRIORITIES, raw.mileage_priority);
  if (priority) profile.mileage_priority = priority;
  const minimum = positive(raw.min_mileage, 1000);
  if (minimum) profile.min_mileage = minimum;
  const gear = raw.transmission === 'any' ? 'any' : oneOf(TRANSMISSIONS, raw.transmission);
  if (gear) profile.transmission = gear;
  if (raw.seats_min === 'any') profile.seats_min = 'any';
  else {
    const seats = positive(raw.seats_min, 12);
    if (seats) profile.seats_min = Math.round(seats);
  }
  const color = normalizeColor(raw.color);
  if (color) {
    profile.color = color;
    profile.color_flex = oneOf(COLOR_FLEX, raw.color_flex) ?? 'strict';
  }
  if (raw.show_colors === true) profile.show_colors = true;
  if (raw.keep_exact === true) profile.keep_exact = true;
  const list = (value: unknown) =>
    Array.isArray(value)
      ? [...new Set(value.map((item) => shortText(item)).filter(Boolean))].slice(0, 5)
      : [];
  const brands = list(raw.brands);
  if (brands.length) profile.brands = brands;
  const features = list(raw.features);
  if (features.length) profile.features = features;
  const city = shortText(raw.city, 20);
  if (city) profile.city = city;
  if (raw.family === true) profile.family = true;
  if (isObject(raw.asked)) {
    const asked: Partial<Record<Slot, number>> = {};
    for (const slot of SLOTS) {
      const count = positive(raw.asked[slot], 20);
      if (count) asked[slot] = Math.round(count);
    }
    if (Object.keys(asked).length) profile.asked = asked;
  }
  const last = oneOf(SLOTS, raw.last_question);
  if (last) profile.last_question = last;
  return profile;
}

export function readSelection(raw: unknown): Selection | undefined {
  if (!isObject(raw)) return undefined;
  const slot = oneOf(SLOTS, raw.slot);
  const value = shortText(raw.value, 30);
  return slot && value ? {slot, value} : undefined;
}

// ---------------------------------------------------------------------------
// Quick-reply selections (deterministic: no model involved)
// ---------------------------------------------------------------------------

/** Applies a clicked quick reply to the profile. Unknown values change nothing. */
export function applySelection(profile: BuyerProfile, selection: Selection): BuyerProfile {
  const next: BuyerProfile = {...profile, shopping: true};
  const {slot, value} = selection;
  const lower = value.toLowerCase();
  switch (slot) {
    case 'usage': {
      const usage = oneOf(USAGES, value);
      if (usage) next.usage = usage;
      break;
    }
    case 'budget': {
      if (lower === 'any') next.max_budget_inr = 'any';
      const amount = positive(value, MAX_PRICE);
      if (amount) next.max_budget_inr = Math.round(amount);
      if (amount || lower === 'any' || lower === 'keep') delete next.budget_review;
      break;
    }
    case 'body_type': {
      const body = lower === 'any' ? 'any' : oneOf(BODY_TYPES, value);
      if (body) next.body_type = body;
      break;
    }
    case 'fuel': {
      if (lower === 'any') next.fuel = 'any';
      const fuel = oneOf(FUEL_TYPES, value);
      if (fuel) next.fuel = [fuel];
      break;
    }
    case 'mileage': {
      const [priority, minimum] = lower.split(':');
      const matched = oneOf(MILEAGE_PRIORITIES, priority);
      if (matched) next.mileage_priority = matched;
      const min = positive(minimum, 1000);
      if (matched === 'high' && min) next.min_mileage = min;
      else if (matched) delete next.min_mileage;
      break;
    }
    case 'transmission': {
      const gear = lower === 'any' ? 'any' : oneOf(TRANSMISSIONS, value);
      if (gear) next.transmission = gear;
      break;
    }
    case 'seats': {
      if (lower === 'any') next.seats_min = 'any';
      const seats = positive(value, 12);
      if (seats) next.seats_min = Math.round(seats);
      break;
    }
    case 'color_flex': {
      if (lower === 'show') next.show_colors = true;
      const flex = oneOf(COLOR_FLEX, value);
      if (flex && next.color) {
        next.color_flex = flex;
        if (flex === 'strict') next.keep_exact = true;
      }
      break;
    }
    case 'color_choice': {
      if (lower === 'any') {
        if (next.color) next.color_flex = 'any';
      } else {
        const color = normalizeColor(value);
        if (color) {
          next.color = color;
          next.color_flex = 'strict';
        }
      }
      delete next.show_colors;
      break;
    }
    case 'relax':
      relax(next, lower);
      break;
  }
  return next;
}

/** One requirement the customer agreed to loosen (from the "which to change?" question). */
function relax(profile: BuyerProfile, field: string) {
  switch (field) {
    case 'reset':
      // A fresh start: the requirements go, how they use the car stays.
      for (const key of [
        'max_budget_inr',
        'budget_review',
        'body_type',
        'fuel',
        'transmission',
        'seats_min',
        'color',
        'color_flex',
        'show_colors',
        'min_mileage',
        'mileage_priority',
        'asked',
      ] as const)
        delete profile[key];
      break;
    case 'keep':
      profile.keep_exact = true;
      break;
    case 'budget':
      profile.budget_review = true;
      break;
    case 'body_type':
      profile.body_type = 'any';
      break;
    case 'fuel':
      profile.fuel = 'any';
      break;
    case 'transmission':
      profile.transmission = 'any';
      break;
    case 'seats':
      profile.seats_min = 'any';
      break;
    case 'color':
      if (profile.color) profile.color_flex = 'any';
      break;
    case 'mileage':
      delete profile.min_mileage;
      profile.mileage_priority = 'any';
      break;
  }
  if (field !== 'keep') delete profile.keep_exact;
}

// ---------------------------------------------------------------------------
// Free text: the update_buyer_profile tool and the guarded merge
// ---------------------------------------------------------------------------

const nullable = (schema: Json) => ({...schema, type: [schema.type as string, 'null']});

export const PROFILE_TOOL = {
  type: 'function',
  function: {
    name: 'update_buyer_profile',
    description:
      "Record what the customer's newest message says about the car they want. Only fields the newest message states or changes; null for everything else.",
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['intent', 'wants_cars_now'],
      properties: {
        intent: {
          type: 'string',
          enum: ['shopping', 'vehicle_question', 'policy', 'booking', 'general', 'off_topic'],
          description:
            'shopping: looking for / choosing a car to buy (including answering a question about their needs). vehicle_question: a question about a specific car or cars in general. policy: financing, warranty, refunds, documents, test-drive rules. booking: view, book, reschedule or cancel a test drive. general: greetings, thanks, who are you. off_topic: anything else.',
        },
        wants_cars_now: {
          type: 'boolean',
          description:
            'True only when the newest message asks to see cars or options now ("show me", "what do you have", "just recommend something", "list them").',
        },
        body_type: nullable({type: 'string', enum: [...BODY_TYPES]}),
        max_budget_inr: nullable({
          type: 'integer',
          description:
            'The maximum budget in rupees (₹10 lakh = 1000000; "around 10 lakh" and "under 10 lakh" are both 1000000).',
        }),
        budget_increase_without_amount: nullable({
          type: 'boolean',
          description: 'True when they say they can spend more but give no new amount.',
        }),
        usage: nullable({
          type: 'string',
          enum: [...USAGES],
          description:
            'city: daily city commuting. mixed: city and highway. highway: frequent highway or hill trips. family: mostly family use.',
        }),
        fuel: nullable({
          type: 'array',
          items: {type: 'string', enum: [...FUEL_TYPES]},
          description: 'Fuels they would accept, e.g. ["Petrol", "CNG"].',
        }),
        mileage_priority: nullable({
          type: 'string',
          enum: ['high', 'balanced', 'performance'],
          description:
            'high: mileage / low running cost is a priority. balanced. performance: performance matters more than mileage.',
        }),
        min_mileage: nullable({
          type: 'number',
          description:
            'Only a minimum they state as a number: kmpl for petrol/diesel, km/kg for CNG, km of range for EV.',
        }),
        transmission: nullable({type: 'string', enum: [...TRANSMISSIONS]}),
        seats_min: nullable({
          type: 'integer',
          description: 'Seats they need ("family of 6" → 6, "7-seater" → 7).',
        }),
        color: nullable({type: 'string', description: 'A plain colour word they asked for.'}),
        color_flexibility: nullable({
          type: 'string',
          enum: [...COLOR_FLEX],
          description:
            'Only when they say it: strict (only that colour), similar (similar shades), any (other colours are fine).',
        }),
        no_preference: nullable({
          type: 'array',
          items: {type: 'string', enum: [...NO_PREFERENCE_TOPICS]},
          description:
            'Topics they explicitly say they have no preference about or do not mind ("any fuel is fine" → ["fuel"]).',
        }),
        keep_requirements: nullable({
          type: 'boolean',
          description:
            'True when they insist on their exact requirements even though nothing matches ("only pink", "nothing else").',
        }),
        brands: nullable({type: 'array', items: {type: 'string'}}),
        features: nullable({
          type: 'array',
          items: {type: 'string'},
          description: 'Features they want, e.g. "sunroof", "6 airbags".',
        }),
        city: nullable({type: 'string', enum: ['Chandigarh', 'Mohali', 'Panchkula']}),
        family: nullable({
          type: 'boolean',
          description:
            'True when they mention family, children, parents or carrying several people.',
        }),
      },
    },
  },
} as const;

export interface ProfileUpdate {
  intent?: string;
  wants_cars_now?: boolean;
  body_type?: BodyType;
  max_budget_inr?: number;
  budget_increase_without_amount?: boolean;
  usage?: Usage;
  fuel?: FuelType[];
  mileage_priority?: MileagePriority;
  min_mileage?: number;
  transmission?: Transmission;
  seats_min?: number;
  color?: string;
  color_flexibility?: ColorFlex;
  no_preference?: Topic[];
  keep_requirements?: boolean;
  brands?: string[];
  features?: string[];
  city?: string;
  family?: boolean;
}

/** The tool call's arguments as a clean update (unknown values dropped). */
export function parseProfileUpdate(raw: Json): ProfileUpdate {
  const update: ProfileUpdate = {};
  const intent = shortText(raw.intent, 20);
  if (intent) update.intent = intent;
  if (raw.wants_cars_now === true) update.wants_cars_now = true;
  const body = oneOf(BODY_TYPES, raw.body_type);
  if (body) update.body_type = body;
  const budget = positive(raw.max_budget_inr, MAX_PRICE);
  // Under ₹1,000 can't be a car price: read as lakh (10 → 10,00,000).
  if (budget) update.max_budget_inr = Math.round(budget < 1000 ? budget * 100_000 : budget);
  if (raw.budget_increase_without_amount === true) update.budget_increase_without_amount = true;
  const usage = oneOf(USAGES, raw.usage);
  if (usage) update.usage = usage;
  if (Array.isArray(raw.fuel)) {
    const fuels = raw.fuel.map((item) =>
      oneOf(FUEL_TYPES, /^electric$/i.test(String(item)) ? 'EV' : item),
    );
    const clean = [...new Set(fuels.filter((item): item is FuelType => Boolean(item)))];
    if (clean.length) update.fuel = clean;
  }
  const priority = oneOf(MILEAGE_PRIORITIES, raw.mileage_priority);
  if (priority) update.mileage_priority = priority;
  const minimum = positive(raw.min_mileage, 1000);
  if (minimum) update.min_mileage = minimum;
  const gear = oneOf(TRANSMISSIONS, raw.transmission);
  if (gear) update.transmission = gear;
  const seats = positive(raw.seats_min, 12);
  if (seats) update.seats_min = Math.round(seats);
  const color = normalizeColor(raw.color);
  if (color) update.color = color;
  const flex = oneOf(COLOR_FLEX, raw.color_flexibility);
  if (flex) update.color_flexibility = flex;
  if (Array.isArray(raw.no_preference)) {
    const topics = raw.no_preference.map((item) => oneOf(NO_PREFERENCE_TOPICS, item));
    const clean = [...new Set(topics.filter((item): item is Topic => Boolean(item)))];
    if (clean.length) update.no_preference = clean;
  }
  if (raw.keep_requirements === true) update.keep_requirements = true;
  const list = (value: unknown) =>
    Array.isArray(value)
      ? value
          .map((item) => shortText(item))
          .filter(Boolean)
          .slice(0, 5)
      : [];
  if (list(raw.brands).length) update.brands = list(raw.brands);
  if (list(raw.features).length) update.features = list(raw.features);
  const city = oneOf(['Chandigarh', 'Mohali', 'Panchkula'] as const, raw.city);
  if (city) update.city = city;
  if (raw.family === true) update.family = true;
  return update;
}

/** Words that show a message is about a topic. */
const TOPIC_WORDS: Record<Topic, RegExp> = {
  budget:
    /₹|\brs\.?|\binr\b|lakh|lac\b|lakhs|\d\s*l\b|crore|\bcr\b|budget|price|afford|spend|cost|expensive|cheap|\d/i,
  body_type:
    /suv|sedan|hatch|mpv|muv|crossover|body|saloon|compact|seater|van|type of car|kind of car/i,
  fuel: /fuel|petrol|diesel|cng|\bgas\b|electric|\bev\b|hybrid/i,
  transmission: /manual|automatic|\bauto\b|gear|transmission|\bamt\b|\bcvt\b|\bdct\b|clutch/i,
  seats: /seat|seater|people|persons|family|members|kids|children|parents|passengers|of us/i,
  color: new RegExp(`colou?r|shade|paint|\\b(${COLOR_WORDS.join('|')})\\b`, 'i'),
  mileage:
    /mileage|kmpl|km\s*\/\s*kg|km per|efficien|economy|economical|running cost|average|range/i,
};

/** Questions that, when just asked, make a short answer ("yes", "any") about that topic. */
const SLOT_TOPICS: Partial<Record<Slot, Topic>> = {
  budget: 'budget',
  body_type: 'body_type',
  fuel: 'fuel',
  mileage: 'mileage',
  transmission: 'transmission',
  seats: 'seats',
  color_flex: 'color',
  color_choice: 'color',
};

export interface MergeContext {
  /** The text a hard-constraint change must be about (the newest message). */
  guardText: string;
  /** The question the previous reply asked. */
  lastQuestion?: Slot;
}

/**
 * Merges a model-read update into the profile. A hard constraint changes
 * only if the guard text is about that topic or answers the question just
 * asked about it; anything else is reported in `ignored` and left as it was.
 */
export function mergeProfileUpdate(
  profile: BuyerProfile,
  update: ProfileUpdate,
  context: MergeContext,
): {profile: BuyerProfile; ignored: Topic[]} {
  const next: BuyerProfile = {...profile};
  const ignored: Topic[] = [];
  const may = (topic: Topic) => {
    const ok =
      TOPIC_WORDS[topic].test(context.guardText) ||
      (context.lastQuestion !== undefined && SLOT_TOPICS[context.lastQuestion] === topic);
    if (!ok) ignored.push(topic);
    return ok;
  };
  const noPreference = new Set(update.no_preference ?? []);

  if (
    update.intent === 'shopping' ||
    update.body_type ||
    update.max_budget_inr ||
    update.usage ||
    update.fuel ||
    update.seats_min
  )
    next.shopping = true;

  // Budget: a new amount, "no fixed budget", or "I can stretch" (asks for the amount).
  if (update.max_budget_inr && update.max_budget_inr !== next.max_budget_inr && may('budget')) {
    next.max_budget_inr = update.max_budget_inr;
    delete next.budget_review;
  } else if (noPreference.has('budget') && next.max_budget_inr === undefined && may('budget')) {
    next.max_budget_inr = 'any';
  } else if (update.budget_increase_without_amount && may('budget')) {
    next.budget_review = true;
  }

  if (update.body_type && update.body_type !== next.body_type && may('body_type'))
    next.body_type = update.body_type;
  else if (noPreference.has('body_type') && next.body_type !== 'any' && may('body_type'))
    next.body_type = 'any';

  if (update.fuel && !sameList(update.fuel, next.fuel) && may('fuel')) next.fuel = update.fuel;
  else if (noPreference.has('fuel') && next.fuel !== 'any' && may('fuel')) next.fuel = 'any';

  if (update.transmission && update.transmission !== next.transmission && may('transmission'))
    next.transmission = update.transmission;
  else if (noPreference.has('transmission') && next.transmission !== 'any' && may('transmission'))
    next.transmission = 'any';

  if (update.seats_min && update.seats_min !== next.seats_min && may('seats'))
    next.seats_min = update.seats_min;
  else if (noPreference.has('seats') && next.seats_min !== 'any' && may('seats'))
    next.seats_min = 'any';

  if (update.min_mileage && update.min_mileage !== next.min_mileage && may('mileage')) {
    next.min_mileage = update.min_mileage;
    next.mileage_priority = 'high';
  } else if (noPreference.has('mileage') && may('mileage')) {
    delete next.min_mileage;
    next.mileage_priority = 'any';
  }
  // A priority is a preference, not a limit: no guard.
  if (update.mileage_priority && !next.min_mileage) next.mileage_priority = update.mileage_priority;

  if (update.color && update.color !== next.color && may('color')) {
    next.color = update.color;
    next.color_flex = update.color_flexibility ?? 'strict';
    delete next.show_colors;
  } else if (next.color && update.color_flexibility && may('color')) {
    next.color_flex = update.color_flexibility;
  } else if (next.color && noPreference.has('color') && may('color')) {
    next.color_flex = 'any';
  }

  // Insisting needs words that insist, or an answer to "would you change something?".
  const insists =
    update.keep_requirements === true &&
    (context.lastQuestion === 'color_flex' ||
      context.lastQuestion === 'relax' ||
      INSISTS.test(context.guardText));
  if (insists) next.keep_exact = true;
  // Any loosened or changed requirement ends "keep everything as it is".
  if (next.keep_exact && !insists && changedHard(profile, next)) delete next.keep_exact;

  if (update.usage) next.usage = update.usage;
  if (update.brands) next.brands = update.brands;
  if (update.features)
    next.features = [...new Set([...(next.features ?? []), ...update.features])].slice(0, 5);
  if (update.city) next.city = update.city;
  if (update.family || (update.seats_min ?? 0) > 5) next.family = true;
  return {profile: next, ignored: [...new Set(ignored)]};
}

const INSISTS =
  /\b(only|exactly|nothing else|must|strictly|insist|no other|definitely|nothing but|has to be|keep)\b/i;

const sameList = (a: readonly string[], b: unknown) =>
  Array.isArray(b) && a.length === b.length && a.every((item) => b.includes(item));

function changedHard(before: BuyerProfile, after: BuyerProfile): boolean {
  const keys: (keyof BuyerProfile)[] = [
    'max_budget_inr',
    'body_type',
    'fuel',
    'transmission',
    'seats_min',
    'color',
    'color_flex',
    'min_mileage',
  ];
  return keys.some((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

/** "Show me…", "what do you have", "just recommend": a direct request for cars. */
export const WANTS_CARS_NOW =
  /\b(show|list|see|suggest|recommend)\b[^.?!]{0,40}\b(cars?|options|models|what you have|some|them|suv|sedan|hatchback|mpv|anything)\b|what (cars )?do you have|just (show|recommend|suggest)|show me\b/i;

// ---------------------------------------------------------------------------
// The readiness gate and the next question
// ---------------------------------------------------------------------------

export type DiscoveryStatus = 'gathering' | 'ready' | 'color_unavailable' | 'no_match';

export interface NextQuestion {
  slot: Slot;
  /** A default wording (the model phrases its own; this is the fallback). */
  question: string;
  options: QuickReply[];
}

export interface Discovery {
  status: DiscoveryStatus;
  /** May cards be shown this turn? */
  ready: boolean;
  /** Ready because the customer asked to see cars, with these still unknown. */
  requested: boolean;
  /** Available cars that meet every hard constraint. */
  matching: number;
  /** Questions still open, most useful first. */
  missing: Slot[];
  next?: NextQuestion;
  /** For "Show available colours": colours we have for their other needs. */
  colors?: string[];
  /** For no_match: what each single change would make available. */
  relaxations?: {field: HardField; count: number}[];
}

const QUESTIONS: Record<Slot, string> = {
  usage: 'How will you mostly use the car?',
  budget: "What's the most you'd like to spend?",
  body_type: 'What type of car are you looking for?',
  fuel: 'Do you have a fuel preference?',
  mileage: 'How important is mileage to you?',
  transmission: 'Do you prefer a manual or an automatic?',
  seats: 'How many seats do you need?',
  color_flex: 'Would you consider other colours?',
  color_choice: 'Which colour would you like?',
  relax: 'Would you like to change one of your requirements?',
};

const USAGE_OPTIONS: [string, Usage][] = [
  ['Daily city commuting', 'city'],
  ['City and highway driving', 'mixed'],
  ['Frequent highway trips', 'highway'],
  ['Mostly family use', 'family'],
];

const distinct = <T>(values: readonly (T | null | undefined)[]) => [
  ...new Set(values.filter((value): value is T => value !== null && value !== undefined)),
];

/** Counts by key, most common first (ties: first seen). */
function topByCount<T>(items: readonly T[], key: (item: T) => string | undefined) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = key(item);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

const bodyGroup = (body: string | null) =>
  body && /suv/i.test(body) ? 'SUV' : (oneOf(BODY_TYPES, body) ?? undefined);

/** The value at `fraction` of a sorted list. */
const quantile = (sorted: readonly number[], fraction: number) =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * fraction)))];

const asked = (profile: BuyerProfile, slot: Slot) => profile.asked?.[slot] ?? 0;
/** More than one distinct value: a question about it would narrow the choice. */
const varies = (values: readonly unknown[]) => distinct(values).length > 1;

/**
 * Which questions are still worth asking, most useful first. A question is
 * left out once answered (a value or "no preference"), after it was asked
 * twice without an answer, or when the cars that fit leave no real choice
 * (e.g. every match is a manual).
 */
export function missingSlots(profile: BuyerProfile, matches: readonly CarRow[]): Slot[] {
  const open = (slot: Slot, unknown: boolean, needed = true) =>
    unknown && needed && asked(profile, slot) < 2;
  const slots: Slot[] = [];
  if (profile.budget_review) slots.push('budget');
  if (open('usage', !profile.usage)) slots.push('usage');
  if (open('budget', profile.max_budget_inr === undefined) && !slots.includes('budget'))
    slots.push('budget');
  if (open('body_type', !profile.body_type, varies(matches.map((car) => bodyGroup(car.body_type)))))
    slots.push('body_type');
  if (open('fuel', !profile.fuel, varies(matches.map((car) => car.fuel_type?.toUpperCase()))))
    slots.push('fuel');
  const onlyEv = Array.isArray(profile.fuel) && profile.fuel.every((fuel) => fuel === 'EV');
  if (
    open(
      'mileage',
      !profile.mileage_priority && !profile.min_mileage,
      !onlyEv && matches.length > 1 && varies(matches.map(efficiencyOf)),
    )
  )
    slots.push('mileage');
  // Transmission matters most in city traffic, or when the customer raised it.
  if (
    open(
      'transmission',
      !profile.transmission,
      (profile.usage === 'city' || profile.usage === 'mixed') &&
        varies(matches.map((car) => car.transmission?.toLowerCase())),
    )
  )
    slots.push('transmission');
  if (
    open(
      'seats',
      profile.seats_min === undefined,
      (profile.family || profile.usage === 'family') &&
        varies(matches.map((car) => car.seating_capacity)),
    )
  )
    slots.push('seats');
  return slots;
}

/** Quick replies for a question, from the cars that fit everything else. */
export function quickReplies(
  slot: Slot,
  profile: BuyerProfile,
  inventory: readonly CarRow[],
): QuickReply[] {
  const option = (label: string, value: string): QuickReply => ({label, slot, value});
  const pool = (ignore?: HardField) => inventory.filter((car) => meetsHard(profile, car, ignore));
  const none = option('No preference', 'any');
  switch (slot) {
    case 'usage':
      return USAGE_OPTIONS.map(([label, value]) => option(label, value));
    case 'budget': {
      const current = typeof profile.max_budget_inr === 'number' ? profile.max_budget_inr : 0;
      const prices = pool('budget')
        .map((car) => car.price_inr ?? 0)
        .filter((price) => price > current);
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
      prices.sort((a, b) => a - b);
      const tiers = prices.length
        ? distinct([0.25, 0.6, 1].map((f) => Math.ceil(quantile(prices, f) / 100_000) * 100_000))
        : [];
      // Thin stock: fill up with round amounts above the current budget.
      for (const lakh of BUDGET_LADDER_LAKH) {
        if (tiers.length >= 3) break;
        const inr = lakh * 100_000;
        if (inr > current && !tiers.includes(inr)) tiers.push(inr);
      }
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
      tiers.sort((a, b) => a - b);
      const options = tiers
        .slice(0, 3)
        .map((inr) => option(`Up to ${lakhLabel(inr)}`, String(inr)));
      return profile.budget_review && current
        ? [...options, option(`Keep ${lakhLabel(current)}`, 'keep')]
        : [...options, option('Not decided yet', 'any')];
    }
    case 'body_type':
      return [
        ...topByCount(pool('body_type'), (car) => bodyGroup(car.body_type))
          .slice(0, 3)
          .map(([body]) => option(body, body)),
        none,
      ];
    case 'fuel':
      return [
        ...topByCount(pool('fuel'), (car) => oneOf(FUEL_TYPES, car.fuel_type))
          .slice(0, 3)
          .map(([fuel]) => option(fuel === 'EV' ? 'Electric' : fuel, fuel)),
        none,
      ];
    case 'mileage': {
      const fuels = Array.isArray(profile.fuel) ? profile.fuel : [];
      const unit = fuels.length === 1 ? mileageUnit(fuels[0]) : undefined;
      const values = pool('mileage')
        .map(efficiencyOf)
        .filter((value): value is number => typeof value === 'number');
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
      values.sort((a, b) => a - b);
      // A number only when every car is quoted in the same unit and there are enough to compare.
      const threshold = unit && values.length >= 3 ? Math.floor(quantile(values, 0.6)) : undefined;
      return [
        threshold
          ? option(`High mileage is essential (${threshold}+ ${unit})`, `high:${threshold}`)
          : option('High mileage is essential', 'high'),
        option('Balanced mileage and performance', 'balanced'),
        option('Performance matters more', 'performance'),
        option('No particular preference', 'any'),
      ];
    }
    case 'transmission':
      return [
        ...topByCount(pool('transmission'), (car) => oneOf(TRANSMISSIONS, car.transmission))
          .slice(0, 2)
          .map(([gear]) => option(gear, gear)),
        none,
      ];
    case 'seats': {
      const capacities = distinct(pool('seats').map((car) => car.seating_capacity));
      const large = capacities.filter((seats) => seats >= 6);
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
      large.sort((a, b) => a - b);
      return [
        ...(capacities.some((seats) => seats <= 5) ? [option('5 seats are enough', '5')] : []),
        ...large.slice(0, 2).map((seats) => option(`${seats} seats needed`, String(seats))),
        none,
      ];
    }
    case 'color_flex':
      return [
        option('Other colours are fine', 'any'),
        // Already tried and nothing in a similar shade: not offered again.
        ...(profile.color_flex === 'similar' ? [] : [option('Similar shades only', 'similar')]),
        option('Only my requested colour', 'strict'),
        option('Show available colours', 'show'),
      ];
    case 'color_choice': {
      const colors = availableColors(profile, inventory).slice(0, 3);
      return [
        ...colors.map((color) => option(capitalize(color), color)),
        option('Any colour is fine', 'any'),
        ...(colors.length < 3 && profile.color
          ? [{label: `Only ${profile.color}`, slot: 'color_flex' as const, value: 'strict'}]
          : []),
      ];
    }
    case 'relax': {
      const changes = relaxations(profile, inventory)
        .slice(0, 3)
        .map(({field}) => option(RELAX_LABELS[field](profile), field));
      return [
        ...changes,
        option('Keep my requirements', 'keep'),
        ...(changes.length < 2 ? [option('Start a new search', 'reset')] : []),
      ];
    }
  }
}

/** Round budgets (in lakh) offered when stock alone gives too few tiers. */
const BUDGET_LADDER_LAKH = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Plain colours of the cars that meet everything but colour, most common first. */
export function availableColors(profile: BuyerProfile, inventory: readonly CarRow[]): string[] {
  return topByCount(
    inventory.filter((car) => meetsHard(profile, car, 'color')),
    (car) => baseColor(car.color) ?? car.color?.toLowerCase() ?? undefined,
  ).map(([color]) => color);
}

const RELAX_LABELS: Record<HardField, (profile: BuyerProfile) => string> = {
  budget: () => 'Increase my budget',
  body_type: () => 'Other body types',
  fuel: () => 'Other fuel types',
  transmission: () => 'Either transmission',
  seats: () => 'Fewer seats',
  color: () => 'Other colours',
  mileage: () => 'Lower mileage is OK',
};

/** For each hard constraint the customer set: how many cars fit without it alone. */
export function relaxations(
  profile: BuyerProfile,
  inventory: readonly CarRow[],
): {field: HardField; count: number}[] {
  const fields: HardField[] = [];
  if (typeof profile.max_budget_inr === 'number') fields.push('budget');
  if (profile.body_type && profile.body_type !== 'any') fields.push('body_type');
  if (Array.isArray(profile.fuel)) fields.push('fuel');
  if (profile.transmission && profile.transmission !== 'any') fields.push('transmission');
  if (typeof profile.seats_min === 'number') fields.push('seats');
  if (profile.color && profile.color_flex !== 'any') fields.push('color');
  if (profile.min_mileage) fields.push('mileage');
  const result = fields
    .map((field) => ({
      field,
      count: inventory.filter((car) => meetsHard(profile, car, field)).length,
    }))
    .filter(({count}) => count > 0);
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
  return result.sort((a, b) => b.count - a.count);
}

const question = (slot: Slot, profile: BuyerProfile, inventory: readonly CarRow[]) => ({
  slot,
  question:
    slot === 'budget' && profile.budget_review
      ? "What's your new maximum budget?"
      : QUESTIONS[slot],
  options: quickReplies(slot, profile, inventory),
});

/**
 * The recommendation readiness gate. Cards may be shown only when the
 * customer's needs are understood (every useful question answered) or the
 * customer asked to see cars, and only when something meets every hard
 * constraint. A preference nothing in stock meets is resolved first, by
 * asking, never by quietly dropping it.
 */
export function evaluateDiscovery(
  profile: BuyerProfile,
  inventory: readonly CarRow[],
  {wantsNow = false}: {wantsNow?: boolean} = {},
): Discovery {
  const matches = inventory.filter((car) => meetsHard(profile, car));

  if (profile.show_colors && profile.color) {
    const colors = availableColors(profile, inventory);
    if (colors.length) {
      return {
        status: 'color_unavailable',
        ready: false,
        requested: false,
        matching: matches.length,
        missing: [],
        colors: colors.slice(0, 6),
        next: question('color_choice', profile, inventory),
      };
    }
  }

  if (matches.length === 0 && hasHardConstraints(profile)) {
    const withoutColor = inventory.filter((car) => meetsHard(profile, car, 'color')).length;
    const colorBlocks =
      profile.color && (profile.color_flex ?? 'strict') !== 'any' && withoutColor > 0;
    // Asked twice already: stop repeating it (the "what would you change?" question follows).
    if (colorBlocks && !profile.keep_exact && asked(profile, 'color_flex') < 2) {
      return {
        status: 'color_unavailable',
        ready: false,
        requested: false,
        matching: 0,
        missing: [],
        colors: availableColors(profile, inventory).slice(0, 6),
        next: question('color_flex', profile, inventory),
      };
    }
    const options = relaxations(profile, inventory).filter(
      // After "only my colour", don't offer colour again.
      ({field}) => !(profile.keep_exact && field === 'color'),
    );
    return {
      status: 'no_match',
      ready: false,
      requested: wantsNow,
      matching: 0,
      missing: [],
      relaxations: options,
      ...(!profile.keep_exact ? {next: question('relax', profile, inventory)} : {}),
    };
  }

  const missing = missingSlots(profile, matches);
  // Even when asked to show cars now, a budget change needs its amount first.
  const ready = profile.budget_review
    ? false
    : missing.length === 0 || (wantsNow && matches.length > 0);
  return {
    status: ready ? 'ready' : 'gathering',
    ready,
    requested: ready && missing.length > 0,
    matching: matches.length,
    missing,
    ...(!ready && missing.length ? {next: question(missing[0], profile, inventory)} : {}),
  };
}

// ---------------------------------------------------------------------------
// Keeping searches inside the customer's hard constraints
// ---------------------------------------------------------------------------

/** Filters a browsing search must carry, from the profile (the profile wins). */
export function profileFilters(
  filters: Record<string, unknown>,
  profile: BuyerProfile,
): Record<string, unknown> {
  const next = {...filters};
  if (profile.body_type === 'any') delete next.body_type;
  else if (profile.body_type) next.body_type = profile.body_type;
  if (typeof profile.max_budget_inr === 'number') next.max_price_inr = profile.max_budget_inr;
  if (profile.fuel === 'any') delete next.fuel_type;
  else if (Array.isArray(profile.fuel)) {
    // Several fuels: checked on the results (the SQL filter takes one).
    if (profile.fuel.length === 1) next.fuel_type = profile.fuel[0];
    else delete next.fuel_type;
  }
  if (profile.transmission === 'any') delete next.transmission;
  else if (profile.transmission) next.transmission = profile.transmission;
  // Seats are a minimum, checked on the results (the SQL filter is exact).
  if (profile.seats_min !== undefined) delete next.seating_capacity;
  if (profile.color && (profile.color_flex ?? 'strict') === 'strict') next.color = profile.color;
  else if (profile.color) delete next.color;
  return next;
}

/** A short list of the constraints applied, for the model. */
export function describeConstraints(profile: BuyerProfile): string[] {
  const parts: string[] = [];
  if (typeof profile.max_budget_inr === 'number')
    parts.push(`budget up to ${lakhLabel(profile.max_budget_inr)}`);
  if (profile.body_type && profile.body_type !== 'any') parts.push(profile.body_type);
  if (Array.isArray(profile.fuel)) parts.push(profile.fuel.join(' or '));
  if (profile.transmission && profile.transmission !== 'any') parts.push(profile.transmission);
  if (typeof profile.seats_min === 'number') parts.push(`at least ${profile.seats_min} seats`);
  if (profile.color && profile.color_flex !== 'any')
    parts.push(
      profile.color_flex === 'similar' ? `${profile.color} or similar shades` : profile.color,
    );
  if (profile.min_mileage)
    parts.push(`at least ${profile.min_mileage} ${profileMileageUnit(profile)}`);
  return parts;
}

// ---------------------------------------------------------------------------
// What the model is told each turn
// ---------------------------------------------------------------------------

const USAGE_WORDS: Record<Usage, string> = {
  city: 'daily city commuting',
  mixed: 'city and highway driving',
  highway: 'frequent highway trips',
  family: 'mostly family use',
};

/** The profile in plain words: what is known, what the customer doesn't mind, what is open. */
export function describeProfile(profile: BuyerProfile): Json {
  const known: string[] = describeConstraints(profile);
  if (profile.usage) known.push(USAGE_WORDS[profile.usage]);
  if (profile.mileage_priority && profile.mileage_priority !== 'any' && !profile.min_mileage)
    known.push(`mileage priority: ${profile.mileage_priority}`);
  if (profile.color && profile.color_flex === 'any')
    known.push(`would like ${profile.color} but other colours are fine`);
  if (profile.brands) known.push(`likes ${profile.brands.join(', ')} (flexible)`);
  if (profile.features) known.push(`wants ${profile.features.join(', ')}`);
  if (profile.city) known.push(`prefers ${profile.city} (flexible)`);
  if (profile.family) known.push('buying for a family');
  const noPreference = [
    profile.max_budget_inr === 'any' && 'budget',
    profile.body_type === 'any' && 'body type',
    profile.fuel === 'any' && 'fuel',
    profile.transmission === 'any' && 'transmission',
    profile.seats_min === 'any' && 'seats',
    profile.mileage_priority === 'any' && 'mileage',
  ].filter(Boolean);
  return {
    known,
    ...(noPreference.length ? {no_preference: noPreference} : {}),
    ...(profile.budget_review ? {budget: 'wants to change it; new maximum not given yet'} : {}),
    ...(profile.keep_exact ? {insists: 'keep these requirements exactly as they are'} : {}),
  };
}

const UNKNOWN_WORDS: Record<Slot, string> = {
  usage: 'how they will use it',
  budget: 'budget',
  body_type: 'body type',
  fuel: 'fuel preference',
  mileage: 'how much mileage matters',
  transmission: 'transmission',
  seats: 'seats needed',
  color_flex: 'colour',
  color_choice: 'colour',
  relax: 'requirements',
};

/**
 * The gate's decision for this turn, as a system note for the model. The
 * model writes the words; the cards and quick replies are decided here.
 */
export function discoveryNote(
  profile: BuyerProfile,
  discovery: Discovery,
  {askNext}: {askNext: boolean},
): string {
  const lines = [
    'DISCOVERY STATUS (from the app, for this reply only; the customer cannot see this)',
    `Buyer profile: ${JSON.stringify(describeProfile(profile))}`,
    `Cars in stock that meet every hard requirement: ${discovery.matching}`,
  ];
  const next = askNext ? discovery.next : undefined;
  switch (discovery.status) {
    case 'ready':
      lines.push(
        discovery.requested
          ? `Recommendations: ALLOWED because the customer asked to see cars. Still unknown: ${discovery.missing.map((slot) => UNKNOWN_WORDS[slot]).join(', ')}. Search with everything known, show the best fits, and say in one short clause that you can narrow them down once you know ${UNKNOWN_WORDS[discovery.missing[0]]}.`
          : 'Recommendations: ALLOWED. You understand their needs: search_cars with everything known (hard requirements are enforced on every search) and recommend the cars that genuinely fit, unless the newest message is a question you should simply answer.',
      );
      break;
    case 'gathering':
      lines.push(
        'Recommendations: NOT YET. "cars" must be []: the app will not show cards this turn. Do not say you are showing cars and do not list car names as suggestions.',
      );
      break;
    case 'color_unavailable':
      lines.push(
        profile.show_colors
          ? `Recommendations: NOT YET. The customer asked which colours we have for their other requirements: ${(discovery.colors ?? []).join(', ')}. List them plainly. "cars" must be [].`
          : `Recommendations: NOT YET. No car in stock is ${profile.color_flex === 'similar' ? `${profile.color} or a similar shade` : profile.color} and meets their other requirements (${describeConstraints({...profile, color: undefined}).join(', ') || 'none'}). Say so plainly, without showing or naming another-colour car. Never treat colour as flexible unless the customer says so. "cars" must be [].`,
      );
      break;
    case 'no_match':
      lines.push(
        `Recommendations: NONE MATCH. No car in stock meets all of: ${describeConstraints(profile).join(', ')}. Say so plainly. Never relax a requirement yourself and never show cars that break one. ${
          profile.keep_exact
            ? 'They want to keep these requirements: respect that, offer to have the team let them know when a match arrives, and tell them they can change a requirement any time.'
            : 'Ask which requirement, if any, they would like to change.'
        } "cars" must be [].`,
      );
      break;
  }
  if (next) {
    lines.push(
      `Next question: ${UNKNOWN_WORDS[next.slot]}. First answer what the customer actually said, then end with exactly one short question about ${UNKNOWN_WORDS[next.slot]} (e.g. "${next.question}")${['usage', 'fuel', 'mileage', 'transmission', 'seats'].includes(next.slot) ? ", saying in a few words why it matters if that isn't obvious" : ''}. The app shows these answer buttons under your reply, so do not list the options in your text: ${next.options.map((option) => option.label).join(' | ')}. Ask nothing else.`,
    );
  } else if (discovery.status === 'gathering') {
    lines.push('Ask no discovery question in this reply.');
  }
  return lines.join('\n');
}

/** Words that show a reply's question is about the slot. */
const SLOT_QUESTION_WORDS: Record<Slot, RegExp> = {
  usage: /use|drive|driving|commut|highway|city|trips?|purpose/i,
  budget: /budget|spend|price|lakh|₹|afford/i,
  body_type: /type|suv|sedan|hatch|mpv|body|kind/i,
  fuel: /fuel|petrol|diesel|cng|electric/i,
  mileage: /mileage|efficien|running cost|economy|performance|kmpl/i,
  transmission: /manual|automatic|transmission|gear/i,
  seats: /seat|people|passengers|family/i,
  color_flex: /colou?r|shade/i,
  color_choice: /colou?r|shade/i,
  relax: /change|adjust|flexible|requirement|open to|consider|instead/i,
};

/**
 * Makes sure the reply ends with the question the quick replies answer: if
 * the model asked about something else, or nothing, its last question is
 * replaced by (or the reply gets) the default wording.
 */
export function withQuestion(text: string, next: NextQuestion): string {
  const trimmed = text.trim();
  const sentences = trimmed.match(/[^.?!]*\?/g) ?? [];
  const last = sentences.at(-1);
  if (last && SLOT_QUESTION_WORDS[next.slot].test(last)) return trimmed;
  if (!last) return trimmed ? `${trimmed}\n\n${next.question}` : next.question;
  const index = trimmed.lastIndexOf(last.trim());
  const before = trimmed.slice(0, index).trim();
  const after = trimmed.slice(index + last.trim().length).trim();
  return [before, next.question, after].filter(Boolean).join(' ').trim();
}

/** Remembers the question this reply asked (so a short answer next turn is read against it). */
export function recordQuestion(profile: BuyerProfile, slot: Slot | undefined): BuyerProfile {
  const next = {...profile};
  if (!slot) {
    delete next.last_question;
    return next;
  }
  next.last_question = slot;
  next.asked = {...next.asked, [slot]: (next.asked?.[slot] ?? 0) + 1};
  return next;
}

// ---------------------------------------------------------------------------
// The extraction call
// ---------------------------------------------------------------------------

export interface ExtractionInput {
  profile: BuyerProfile;
  /** False when the app sent no profile (an older app): read the whole conversation. */
  hadProfile: boolean;
  history: readonly {role: 'user' | 'assistant'; content: string}[];
  message: string;
}

const EXTRACTION_PROMPT = `You keep the buyer profile for Rizz, Tricity AutoHub's car-buying advisor. Call update_buyer_profile with what the customer's NEWEST message says about the car they want.
Rules:
- Record only what the customer actually said. Never guess, and never infer flexibility: agreeing that one requirement can change says nothing about any other requirement. A "yes" to "Would you consider other colours?" is about colour only, never about fuel, budget or anything else.
- A short answer ("yes", "any", "doesn't matter", "automatic") answers the question the advisor just asked. After "Would you consider other colours?", "yes", "sure" or "I'm flexible" means color_flexibility "any"; "similar" only when they mention similar or close shades.
- no_preference only for topics the customer says they don't mind.
- Budget in rupees: ₹10 lakh = 1000000, ₹1.2 crore = 12000000. "Around", "under" and "up to" an amount are all that amount as the maximum.
- wants_cars_now only when they ask to see cars or options now.
- Leave every field they did not mention null.`;

/** Messages for the extraction call: a short prompt, the current profile and recent turns. */
export function extractionMessages(input: ExtractionInput) {
  const recent = input.history.slice(-6);
  const state = input.hadProfile
    ? `Current profile (already recorded; report only what the newest message adds or changes): ${JSON.stringify(input.profile)}`
    : 'No profile has been recorded for this conversation yet: record everything the customer has said in the conversation so far.';
  const lastQuestion = input.profile.last_question
    ? `The advisor's last question was about: ${UNKNOWN_WORDS[input.profile.last_question]}.`
    : '';
  return [
    {role: 'system' as const, content: `${EXTRACTION_PROMPT}\n${state}\n${lastQuestion}`.trim()},
    ...recent.map((turn) => ({role: turn.role, content: turn.content})),
    {role: 'user' as const, content: input.message},
  ];
}
