import {
  CAR_COLUMNS,
  ilikeContains,
  KEYWORD_FILTERS,
  type CarFilters,
  type CarRow,
  type PolicyRow,
  type RetrievalStore,
} from './router.ts';
import type {RateLimitHit, RateLimitRule} from './rateLimit.ts';

type Result = {data: unknown; error: {message: string} | null};

/** The parts of a supabase-js query builder this file uses. */
export interface QueryBuilder extends PromiseLike<Result> {
  ilike(column: string, pattern: string): QueryBuilder;
  eq(column: string, value: string | number): QueryBuilder;
  lte(column: string, value: number): QueryBuilder;
  order(column: string, options: {ascending: boolean}): QueryBuilder;
  limit(count: number): QueryBuilder;
}

/** The parts of a supabase-js client this file uses (a service-role client). */
export interface SupabaseLike {
  from(table: string): {select(columns: string): QueryBuilder};
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<Result>;
}

const rows = <T>(result: Result, what: string): T[] => {
  if (result.error) throw new Error(`${what} failed: ${result.error.message}`);
  return Array.isArray(result.data) ? (result.data as T[]) : [];
};

/** `match_cars_hybrid` arguments: every filter is sent, null when unused. */
export function matchCarsArgs(
  query: string,
  embedding: number[],
  filters: CarFilters,
  limit: number,
) {
  return {
    query_text: query,
    query_embedding: embedding,
    match_count: limit,
    filter_make: filters.make ?? null,
    filter_model: filters.model ?? null,
    filter_city: filters.city ?? null,
    filter_fuel_type: filters.fuel_type ?? null,
    filter_transmission: filters.transmission ?? null,
    filter_body_type: filters.body_type ?? null,
    filter_seating_capacity: filters.seating_capacity ?? null,
    filter_max_price_inr: filters.max_price_inr ?? null,
    filter_stock_status: filters.stock_status ?? null,
    filter_color: filters.color ?? null,
  };
}

export function createSupabaseStore(client: SupabaseLike): RetrievalStore {
  return {
    async keywordSearchCars(filters, limit) {
      let query = client.from('cars').select(CAR_COLUMNS);
      for (const key of KEYWORD_FILTERS) {
        const value = filters[key];
        if (value) query = query.ilike(key, ilikeContains(value));
      }
      if (filters.seating_capacity !== undefined)
        query = query.eq('seating_capacity', filters.seating_capacity);
      if (filters.max_price_inr !== undefined)
        query = query.lte('price_inr', filters.max_price_inr);
      if (filters.stock_status) query = query.eq('stock_status', filters.stock_status);
      const result = await query
        .order('price_inr', {ascending: true})
        .order('id', {ascending: true})
        .limit(limit);
      return rows<CarRow>(result, 'Keyword car search');
    },

    async matchCars(query, embedding, filters, limit) {
      const result = await client.rpc(
        'match_cars_hybrid',
        matchCarsArgs(query, embedding, filters, limit),
      );
      return rows<CarRow>(result, 'match_cars_hybrid');
    },

    async matchPolicyChunks(query, embedding, limit) {
      const result = await client.rpc('match_policy_chunks_hybrid', {
        query_text: query,
        query_embedding: embedding,
        match_count: limit,
      });
      // The section text comes back as `chunk_text`, as in public.policy_chunks.
      return rows<PolicyRow & {chunk_text?: string | null}>(
        result,
        'match_policy_chunks_hybrid',
      ).map(({chunk_text, ...row}) => ({...row, content: row.content ?? chunk_text ?? ''}));
    },
  };
}

/** Counts one chat turn against each rule (`chat_rate_limit_hit` RPC, service role only). */
export function createRateLimitStore(client: SupabaseLike) {
  return {
    async hit(rules: readonly RateLimitRule[]): Promise<RateLimitHit[]> {
      const result = await client.rpc('chat_rate_limit_hit', {rules});
      return rows<RateLimitHit>(result, 'chat_rate_limit_hit');
    },
  };
}
