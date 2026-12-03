/**
 * psql access to a LOCAL copy of the database for the evals (never
 * production): DATABASE_URL must point at a database with public.cars and
 * public.policy_chunks, their embeddings, and supabase/migrations applied.
 * See docs/RAG_EVALUATION.md for how to make one.
 */
import {execFileSync} from 'node:child_process';
import {CAR_COLUMNS} from '../../supabase/functions/chat/router.ts';
import type {
  CarFilters,
  CarRow,
  PolicyRow,
  RetrievalStore,
} from '../../supabase/functions/chat/router.ts';

export const literal = (text: string) => `'${text.replaceAll("'", "''")}'`;
export const vectorLiteral = (embedding: number[]) =>
  `'[${embedding.join(',')}]'::extensions.vector`;

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    process.stderr.write('Set DATABASE_URL to a local copy of the database (never production).\n');
    process.exit(2);
  }
  return url;
}

/** Runs SQL whose last statement returns a single json value. */
export function sqlJson<T>(sql: string): T {
  const text = execFileSync(
    'psql',
    [databaseUrl(), '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-f', '-'],
    {input: `set search_path = public, extensions;\n${sql}`, encoding: 'utf8'},
  ).trim();
  return JSON.parse(text || 'null') as T;
}

const sqlValue = (value: string | number | null | undefined) =>
  value === undefined || value === null
    ? 'null'
    : typeof value === 'number'
      ? String(value)
      : literal(value);

/** `match_cars_hybrid` filter arguments, by name. */
export function carFilterArgs(filters: CarFilters): string {
  return [
    `filter_make => ${sqlValue(filters.make)}`,
    `filter_model => ${sqlValue(filters.model)}`,
    `filter_city => ${sqlValue(filters.city)}`,
    `filter_fuel_type => ${sqlValue(filters.fuel_type)}`,
    `filter_transmission => ${sqlValue(filters.transmission)}`,
    `filter_body_type => ${sqlValue(filters.body_type)}`,
    `filter_seating_capacity => ${sqlValue(filters.seating_capacity)}`,
    `filter_max_price_inr => ${sqlValue(filters.max_price_inr)}`,
    `filter_stock_status => ${sqlValue(filters.stock_status)}`,
    `filter_color => ${sqlValue(filters.color)}`,
  ].join(', ');
}

/**
 * The chat function's RetrievalStore over psql, calling the same SQL as
 * db.ts does through PostgREST. `onRows` sees every result (for checks).
 */
export function createPsqlStore(
  onRows?: (tool: 'cars' | 'policies', rows: (CarRow | PolicyRow)[]) => void,
): RetrievalStore {
  const report = <T extends CarRow | PolicyRow>(tool: 'cars' | 'policies', rows: T[]) => {
    onRows?.(tool, rows);
    return rows;
  };
  return {
    async keywordSearchCars(filters, limit) {
      const where = ['true'];
      for (const column of [
        'make',
        'model',
        'city',
        'fuel_type',
        'transmission',
        'body_type',
        'color',
      ] as const) {
        const value = filters[column];
        if (value) where.push(`${column} ilike ilike_contains_pattern(${literal(value)})`);
      }
      if (filters.seating_capacity !== undefined)
        where.push(`seating_capacity = ${filters.seating_capacity}`);
      if (filters.max_price_inr !== undefined) where.push(`price_inr <= ${filters.max_price_inr}`);
      if (filters.stock_status) where.push(`stock_status = ${literal(filters.stock_status)}`);
      const rows = sqlJson<CarRow[] | null>(`
        select json_agg(c) from (select ${CAR_COLUMNS} from cars where ${where.join(' and ')}
        order by price_inr, id limit ${limit}) c;`);
      return report('cars', rows ?? []);
    },
    async matchCars(query, embedding, filters, limit) {
      const rows = sqlJson<CarRow[] | null>(`
        select json_agg(m) from match_cars_hybrid(query_text => ${literal(query)},
          query_embedding => ${vectorLiteral(embedding)}, match_count => ${limit},
          ${carFilterArgs(filters)}) m;`);
      return report('cars', rows ?? []);
    },
    async matchPolicyChunks(query, embedding, limit) {
      const rows = sqlJson<(PolicyRow & {chunk_text: string})[] | null>(`
        select json_agg(m) from match_policy_chunks_hybrid(${literal(query)},
          ${embedding ? vectorLiteral(embedding) : 'null'}, ${limit}) m;`);
      return report(
        'policies',
        (rows ?? []).map(({chunk_text, ...row}) => ({...row, content: chunk_text})),
      );
    },
  };
}
