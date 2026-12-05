/**
 * Query router for Rizz: the two tools the model can call, and the decision
 * gate that picks Keyword / SQL, Semantic or Hybrid retrieval for each call.
 *
 * No Deno or npm imports here, so the logic runs under Node's test runner.
 */

export const EMBEDDING_DIMENSIONS = 1536;
/** Cars returned per `search_cars` call. */
export const CAR_RESULT_LIMIT = 5;
/** Policy sections returned per `search_policies` call. */
export const POLICY_RESULT_LIMIT = 4;

/** Columns the function reads from `public.cars` (never `embedding`, `content_hash`, `owner_reviews`). */
export const CAR_COLUMNS =
  'id, make, model, variant, year, price_inr, fuel_type, transmission, body_type, seating_capacity, mileage_kmpl, ev_range_km, city, sector_location, stock_status, color, summary_description, image_url, created_at';

const STOCK_STATUSES = ['available', 'reserved', 'sold'] as const;
type StockStatus = (typeof STOCK_STATUSES)[number];

/** Columns matched with `ILIKE '%value%'`. */
export const KEYWORD_FILTERS = [
  'make',
  'model',
  'city',
  'fuel_type',
  'transmission',
  'body_type',
  'color',
] as const;
type KeywordFilter = (typeof KEYWORD_FILTERS)[number];

/** Cleaned `search_cars` arguments: every key is optional, nulls are dropped. */
export type CarFilters = Partial<Record<KeywordFilter, string>> & {
  seating_capacity?: number;
  max_price_inr?: number;
  stock_status?: StockStatus;
};

export interface CarSearchArgs {
  semantic_query?: string;
  filters: CarFilters;
}

/** A row of `public.cars` as the function returns it (plus `similarity` in semantic mode). */
export interface CarRow {
  id: string;
  make: string;
  model: string;
  variant: string | null;
  year: number | null;
  price_inr: number | null;
  fuel_type: string | null;
  transmission: string | null;
  body_type: string | null;
  seating_capacity: number | null;
  mileage_kmpl: number | null;
  ev_range_km: number | null;
  city: string | null;
  sector_location: string | null;
  stock_status: string | null;
  color: string | null;
  summary_description: string | null;
  image_url: string | null;
  similarity?: number;
}

export interface PolicyRow {
  id: string | null;
  doc_name: string;
  section_header: string | null;
  content: string;
  /** Cosine similarity; null when the question could not be embedded. */
  similarity: number | null;
  /** Position in the full-text and vector lists that RRF fused (null: not in that list). */
  keyword_rank?: number | null;
  semantic_rank?: number | null;
}

/** What the router needs from the database (see db.ts for the Supabase version). */
export interface RetrievalStore {
  /** Keyword / SQL mode: ILIKE + exact filters on `public.cars`, cheapest first. */
  keywordSearchCars(filters: CarFilters, limit: number): Promise<CarRow[]>;
  /**
   * `match_cars_hybrid` RPC: the filters first, then the cars that pass them
   * ranked by Reciprocal Rank Fusion of full-text (any word of `query`) and
   * cosine similarity.
   */
  matchCars(
    query: string,
    embedding: number[],
    filters: CarFilters,
    limit: number,
  ): Promise<CarRow[]>;
  /**
   * `match_policy_chunks_hybrid` RPC: RRF of full-text (sections containing
   * every word of `query`) and cosine similarity; full-text only when
   * `embedding` is null.
   */
  matchPolicyChunks(query: string, embedding: number[] | null, limit: number): Promise<PolicyRow[]>;
}

export type Embed = (text: string) => Promise<number[]>;

export type CarSearchMode = 'keyword' | 'semantic' | 'hybrid';

/**
 * How a search is kept inside the customer's hard requirements (see
 * discovery.ts): the filters to use instead of the model's, a check every
 * returned car must pass, and how many rows to fetch before that check.
 */
export interface PreparedCarSearch {
  args: CarSearchArgs;
  keep?: (car: CarRow) => boolean;
  fetchLimit?: number;
  /** The requirements applied, in plain words, for the model. */
  enforced?: string[];
}

export interface CarSearchResult {
  mode: CarSearchMode;
  /** The customer's requirements that were applied to this search. */
  enforced?: string[];
  /** Set when semantic search failed and keyword mode answered instead. */
  fallback?: 'embedding_failed';
  semantic_query?: string;
  filters: CarFilters;
  cars: CarRow[];
}

export interface PolicySearchResult {
  /** hybrid: full-text + vector (RRF); keyword: full-text only, because embedding failed. */
  mode: 'hybrid' | 'keyword';
  /** Set when the question could not be embedded and full-text search answered alone. */
  fallback?: 'embedding_failed';
  query: string;
  sections: PolicyRow[];
}

// ---------------------------------------------------------------------------
// Tool definitions (OpenAI / OpenRouter function-calling format)
// ---------------------------------------------------------------------------

const nullableString = (description: string) => ({type: ['string', 'null'], description});

export const ROUTER_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_cars',
      description:
        "Search Tricity AutoHub's live car inventory. Put hard constraints in the filters and how the buyer wants the car to feel or what they will use it for in semantic_query. Leave out anything the buyer did not ask for.",
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          semantic_query: nullableString(
            'Comfort, driving feel or use case in plain words, e.g. "smooth quiet ride for long highway drives to Shimla" or "easy to park for city commutes". Null for purely factual searches like "diesel SUVs in Mohali".',
          ),
          make: nullableString('Brand, e.g. "Hyundai".'),
          model: nullableString('Model name, e.g. "Creta".'),
          city: nullableString('One of "Chandigarh", "Mohali", "Panchkula".'),
          fuel_type: nullableString('One of "Petrol", "Diesel", "CNG", "EV", "Hybrid".'),
          transmission: nullableString('"Manual" or "Automatic".'),
          body_type: nullableString(
            'One of "Hatchback", "Sedan", "Compact SUV", "SUV", "MPV". "SUV" also matches compact SUVs.',
          ),
          color: nullableString(
            'A plain colour word, e.g. "White", "Grey", "Blue", "Red". Colours are stored as manufacturer names such as "Pearl White" or "Starry Night", so a plain word may miss some shades: check the color of other results before saying a colour is unavailable.',
          ),
          seating_capacity: {
            type: ['integer', 'null'],
            description: 'Exact number of seats, e.g. 7.',
          },
          max_price_inr: {
            type: ['integer', 'null'],
            description:
              "The customer's stated budget in rupees (not lakh): ₹20 lakh is 2000000. Never higher than the customer said.",
          },
          stock_status: {
            type: ['string', 'null'],
            enum: [...STOCK_STATUSES, null],
            description:
              'Only set when the customer asks to see cars of a specific status. Leave null when checking whether a particular car can be test-driven, so a reserved or sold car still shows up with its status.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_policies',
      description:
        "Search Tricity AutoHub's policy documents (financing and EMIs, test drives, bookings and cancellations, returns and refunds, warranty, trade-in / exchange, documents and RTO transfer).",
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: {
          query: {
            type: 'string',
            description: 'The policy question in plain words, e.g. "refund after RC transfer".',
          },
        },
      },
    },
  },
] as const;

export type ToolName = (typeof ROUTER_TOOLS)[number]['function']['name'];

// ---------------------------------------------------------------------------
// Argument cleaning
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const MAX_TEXT = 200;

function cleanText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  return text && !/^(null|none|any|undefined)$/i.test(text) ? text : undefined;
}

function cleanNumber(value: unknown): number | undefined {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) && number > 0 ? number : undefined;
}

/** Tool arguments arrive as a JSON string (or already parsed); bad JSON means no arguments. */
export function parseToolArguments(raw: unknown): Json {
  if (isObject(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Turns raw `search_cars` arguments into a semantic query and clean filters.
 * A price under ₹1,000 can't be a car price, so it is read as lakh (20 → 20,00,000).
 */
export function normalizeCarSearchArgs(raw: unknown): CarSearchArgs {
  const args = parseToolArguments(raw);
  const filters: CarFilters = {};

  for (const key of KEYWORD_FILTERS) {
    const value = cleanText(args[key]);
    if (value) filters[key] = value;
  }

  const seats = cleanNumber(args.seating_capacity);
  if (seats !== undefined) filters.seating_capacity = Math.round(seats);

  const price = cleanNumber(args.max_price_inr);
  if (price !== undefined)
    filters.max_price_inr = Math.round(price < 1000 ? price * 100_000 : price);

  const status = cleanText(args.stock_status)?.toLowerCase();
  const matched = STOCK_STATUSES.find((value) => value === status);
  if (matched) filters.stock_status = matched;

  const semantic = cleanText(args.semantic_query);
  return semantic ? {semantic_query: semantic, filters} : {filters};
}

export function normalizePolicyQuery(raw: unknown): string | undefined {
  const args = parseToolArguments(raw);
  return cleanText(args.query) ?? cleanText(args.semantic_query);
}

/** `%value%` for ILIKE, with the user's own `%`, `_` and `\` matched literally. */
export function ilikeContains(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const hasFilters = (filters: CarFilters) => Object.keys(filters).length > 0;

/** The decision gate: no semantic query → Keyword / SQL; otherwise Semantic, or Hybrid with filters. */
export function chooseCarSearchMode(args: CarSearchArgs): CarSearchMode {
  if (!args.semantic_query) return 'keyword';
  return hasFilters(args.filters) ? 'hybrid' : 'semantic';
}

function checkEmbedding(embedding: number[]): number[] {
  if (embedding.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected a ${EMBEDDING_DIMENSIONS}-dim embedding, got ${embedding.length}`);
  }
  return embedding;
}

// ---------------------------------------------------------------------------
// Tool execution
// ---------------------------------------------------------------------------

/**
 * `search_cars`. Keyword mode never calls the embedding API. Semantic / Hybrid
 * mode embeds `semantic_query` and lets `match_cars_hybrid` apply the filters
 * before ranking the cars that pass them (full-text + cosine similarity,
 * fused with RRF). If embedding fails, keyword mode answers.
 */
export async function searchCars(
  rawArgs: unknown,
  deps: {store: RetrievalStore; embed: Embed},
  prepare?: (args: CarSearchArgs) => PreparedCarSearch,
): Promise<CarSearchResult> {
  const prepared = prepare?.(normalizeCarSearchArgs(rawArgs)) ?? {
    args: normalizeCarSearchArgs(rawArgs),
  };
  const {args} = prepared;
  const mode = chooseCarSearchMode(args);
  const limit = prepared.keep ? (prepared.fetchLimit ?? CAR_RESULT_LIMIT) : CAR_RESULT_LIMIT;
  const finish = (cars: CarRow[]) =>
    (prepared.keep ? cars.filter(prepared.keep) : cars).slice(0, CAR_RESULT_LIMIT);
  const enforced = prepared.enforced?.length ? {enforced: prepared.enforced} : {};

  if (mode === 'keyword') {
    const cars = finish(await deps.store.keywordSearchCars(args.filters, limit));
    return {mode, ...enforced, filters: args.filters, cars};
  }

  let embedding: number[];
  try {
    embedding = checkEmbedding(await deps.embed(args.semantic_query!));
  } catch {
    const cars = finish(await deps.store.keywordSearchCars(args.filters, limit));
    return {
      mode: 'keyword',
      ...enforced,
      fallback: 'embedding_failed',
      semantic_query: args.semantic_query,
      filters: args.filters,
      cars,
    };
  }
  const cars = finish(
    await deps.store.matchCars(args.semantic_query!, embedding, args.filters, limit),
  );
  return {mode, ...enforced, semantic_query: args.semantic_query, filters: args.filters, cars};
}

/**
 * `search_policies`: the top 4 sections by hybrid search (full-text + cosine
 * similarity, fused with RRF). If the question can't be embedded, full-text
 * search answers alone.
 */
export async function searchPolicies(
  rawArgs: unknown,
  deps: {store: RetrievalStore; embed: Embed},
): Promise<PolicySearchResult> {
  const query = normalizePolicyQuery(rawArgs);
  if (!query) return {mode: 'hybrid', query: '', sections: []};
  let embedding: number[] | null = null;
  try {
    embedding = checkEmbedding(await deps.embed(query));
  } catch {
    embedding = null;
  }
  const sections = await deps.store.matchPolicyChunks(query, embedding, POLICY_RESULT_LIMIT);
  return embedding
    ? {mode: 'hybrid', query, sections}
    : {mode: 'keyword', fallback: 'embedding_failed', query, sections};
}

// ---------------------------------------------------------------------------
// What the model sees from each tool
// ---------------------------------------------------------------------------

const lakh = (price: number | null) =>
  typeof price === 'number' && Number.isFinite(price)
    ? `₹${(price / 100_000).toFixed(2)} Lakh`
    : null;

/** Efficiency the way buyers read it: km for EVs, km/kg for CNG, kmpl otherwise. */
function efficiency(car: CarRow): string | null {
  if (car.fuel_type?.toUpperCase() === 'EV')
    return car.ev_range_km ? `${car.ev_range_km} km range` : null;
  if (!car.mileage_kmpl) return null;
  return car.fuel_type?.toUpperCase() === 'CNG'
    ? `${car.mileage_kmpl} km/kg`
    : `${car.mileage_kmpl} kmpl`;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Compact JSON for the model: ids to pick from, display-ready prices, and why nothing matched. */
export function carResultForModel(result: CarSearchResult): Json {
  return {
    mode: result.mode,
    ...(result.fallback
      ? {note: 'Semantic search was unavailable; these are keyword matches.'}
      : {}),
    filters_applied: result.filters,
    ...(result.enforced
      ? {
          customer_requirements_applied: `${result.enforced.join(', ')} (always applied; only the customer can change them)`,
        }
      : {}),
    ...(result.semantic_query ? {semantic_query: result.semantic_query} : {}),
    result_count: result.cars.length,
    ...(result.cars.length === 0
      ? {
          no_match:
            "No car matched every filter. Tell the customer plainly what is missing. Never drop one of the customer's requirements yourself (budget, body type, fuel, transmission, seats, colour, mileage) and never raise max_price_inr unless the customer has given a new maximum budget.",
        }
      : {}),
    cars: result.cars.map((car) => ({
      id: car.id,
      name: [car.year, car.make, car.model, car.variant].filter(Boolean).join(' '),
      price: lakh(car.price_inr),
      price_inr: car.price_inr,
      fuel_type: car.fuel_type,
      efficiency: efficiency(car),
      transmission: car.transmission,
      body_type: car.body_type,
      seats: car.seating_capacity,
      color: car.color,
      city: car.city,
      sector_location: car.sector_location,
      stock_status: car.stock_status,
      summary: car.summary_description,
      ...(typeof car.similarity === 'number' ? {similarity: round(car.similarity)} : {}),
    })),
  };
}

export function policyResultForModel(result: PolicySearchResult): Json {
  return {
    mode: result.mode,
    ...(result.fallback
      ? {note: 'Semantic search was unavailable; these sections matched the words of the question.'}
      : {}),
    query: result.query,
    result_count: result.sections.length,
    sections: result.sections.map((section) => ({
      doc_name: section.doc_name,
      section_header: section.section_header,
      content: section.content,
      ...(typeof section.similarity === 'number' ? {similarity: round(section.similarity)} : {}),
    })),
  };
}
