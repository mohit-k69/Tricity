/**
 * Retrieval evaluation: keyword-only vs semantic-only vs hybrid (RRF), for
 * policy sections and cars, against tests/eval/retrievalDataset.json.
 *
 *   DATABASE_URL=postgres://... OPENROUTER_API_KEY=... npm run eval:retrieval
 *
 * DATABASE_URL must point at a database with public.cars and
 * public.policy_chunks (with their embeddings) and the migrations in
 * supabase/migrations applied: a local copy, never production (see
 * docs/RAG_EVALUATION.md). Queries are embedded once with the production
 * embedding model and cached in tests/eval/.cache/ (git-ignored), so
 * repeated runs compare the same vectors. Uses the `psql` client.
 *
 * Metrics (macro-averaged over queries):
 *   Recall@k  share of the judged-relevant items (grade >= 1) in the top k
 *   MRR       1 / rank of the first relevant item in the top 10 (0 if none)
 *   nDCG@5    graded (gain 2^grade - 1), against the ideal order of all
 *             judged items
 * Cars also report hard-constraint violations: returned cars that break a
 * filter (price, fuel, seats, stock...). Every production path must have 0.
 *
 * RERANK=1 adds an experimental arm for cars: the chat model (CHAT_MODEL)
 * reorders the top 15 hybrid candidates listwise. It is not used in
 * production; it exists to measure whether a reranker would pay for its
 * extra model call.
 */
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {databaseUrl, literal, sqlJson, vectorLiteral} from './localDb.ts';

type Grades = Record<string, number>;
type CarFilters = {
  make?: string;
  model?: string;
  city?: string;
  fuel_type?: string;
  transmission?: string;
  body_type?: string;
  color?: string;
  seating_capacity?: number;
  max_price_inr?: number;
  stock_status?: string;
};
type EvalQuery = {
  id: string;
  kind: 'policy' | 'car';
  category: string;
  query: string;
  filters?: CarFilters;
  relevant: Grades;
  note: string;
  holdout?: boolean;
};
type Car = {
  id: string;
  make: string;
  model: string;
  city: string;
  fuel_type: string;
  transmission: string;
  body_type: string;
  color: string;
  seating_capacity: number;
  price_inr: number;
  stock_status: string;
  name: string;
  summary: string;
};

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(readFileSync(join(here, 'retrievalDataset.json'), 'utf8')) as {
  queries: EvalQuery[];
};
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? 'openai/text-embedding-3-small';
const RRF_K = 60;
const CANDIDATES = 20;
const CACHE = join(here, '.cache', 'query-embeddings.json');

const out = (line = '') => process.stdout.write(`${line}\n`);

databaseUrl();

// ---------------------------------------------------------------------------
// Database and embeddings
// ---------------------------------------------------------------------------

const cacheKey = (text: string) => `${EMBEDDING_MODEL}\n${text}`;

async function embedAll(texts: string[]): Promise<Map<string, number[]>> {
  const cache: Record<string, number[]> = existsSync(CACHE)
    ? JSON.parse(readFileSync(CACHE, 'utf8'))
    : {};
  for (const text of texts) {
    if (cache[cacheKey(text)]) continue;
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) throw new Error(`OPENROUTER_API_KEY is needed to embed: ${text}`);
    const response = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({model: EMBEDDING_MODEL, input: text}),
    });
    if (!response.ok) throw new Error(`Embedding failed (${response.status})`);
    const body = (await response.json()) as {data?: {embedding?: number[]}[]};
    const vector = body.data?.[0]?.embedding;
    if (!vector || vector.length !== 1536) throw new Error('Unexpected embedding');
    cache[cacheKey(text)] = vector;
  }
  mkdirSync(dirname(CACHE), {recursive: true});
  writeFileSync(CACHE, JSON.stringify(cache));
  return new Map(texts.map((text) => [text, cache[cacheKey(text)]]));
}

// ---------------------------------------------------------------------------
// Ranking helpers
// ---------------------------------------------------------------------------

/** Reciprocal Rank Fusion, the same formula and tie-break as the SQL function. */
function rrf(keyword: string[], semantic: string[], k = RRF_K): string[] {
  const score = new Map<string, number>();
  const semanticRank = new Map<string, number>();
  keyword.slice(0, CANDIDATES).forEach((id, i) => {
    score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1));
  });
  semantic.slice(0, CANDIDATES).forEach((id, i) => {
    score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1));
    semanticRank.set(id, i + 1);
  });
  const ids = [...score.keys()];
  // oxlint-disable-next-line no-array-sort -- sorting a fresh local copy
  ids.sort(
    (a, b) =>
      (score.get(b) ?? 0) - (score.get(a) ?? 0) ||
      (semanticRank.get(a) ?? Infinity) - (semanticRank.get(b) ?? Infinity) ||
      (a < b ? -1 : a > b ? 1 : 0),
  );
  return ids;
}

function recallAt(ranked: string[], grades: Grades, k: number): number {
  const relevant = Object.keys(grades).filter((id) => grades[id] > 0);
  if (relevant.length === 0) return 1;
  const top = new Set(ranked.slice(0, k));
  return relevant.filter((id) => top.has(id)).length / relevant.length;
}

function reciprocalRank(ranked: string[], grades: Grades): number {
  const index = ranked.slice(0, 10).findIndex((id) => (grades[id] ?? 0) > 0);
  return index < 0 ? 0 : 1 / (index + 1);
}

const gain = (grade: number) => 2 ** grade - 1;

function ndcgAt(ranked: string[], grades: Grades, k: number): number {
  const dcg = ranked
    .slice(0, k)
    .reduce((sum, id, i) => sum + gain(grades[id] ?? 0) / Math.log2(i + 2), 0);
  const ideal = Object.values(grades);
  // oxlint-disable-next-line no-array-sort -- sorting a fresh local copy
  ideal.sort((a, b) => b - a);
  const idcg = ideal.slice(0, k).reduce((sum, g, i) => sum + gain(g) / Math.log2(i + 2), 0);
  return idcg === 0 ? 1 : dcg / idcg;
}

// ---------------------------------------------------------------------------
// Policy arms
// ---------------------------------------------------------------------------

function policyRankings(query: string, embedding: number[]) {
  const vector = vectorLiteral(embedding);
  const keywordAnd = sqlJson<string[] | null>(`
    select json_agg(id order by score desc, id) from (
      select id, ts_rank_cd(to_tsvector('english', chunk_text), q) as score
      from policy_chunks, websearch_to_tsquery('english', ${literal(query)}) q
      where to_tsvector('english', chunk_text) @@ q) s;`);
  const keyword = sqlJson<string[] | null>(`
    select json_agg(id order by score desc, id) from (
      select id, ts_rank_cd(to_tsvector('english', chunk_text), q) as score
      from policy_chunks, any_word_tsquery(${literal(query)}) q
      where q is not null and to_tsvector('english', chunk_text) @@ q) s;`);
  // Production today: match_policy_chunks (semantic only).
  const semantic = sqlJson<string[]>(
    `select json_agg(id) from match_policy_chunks(${vector}, ${CANDIDATES});`,
  );
  // The new function, as the chat function calls it (all-words keyword list).
  const hybrid = sqlJson<string[]>(
    `select json_agg(id) from match_policy_chunks_hybrid(${literal(query)}, ${vector}, 10);`,
  );
  return {
    keyword_and: keywordAnd ?? [],
    keyword_any: keyword ?? [],
    semantic,
    hybrid_any: rrf(keyword ?? [], semantic),
    hybrid,
    reference: rrf(keywordAnd ?? [], semantic),
  };
}

// ---------------------------------------------------------------------------
// Car arms (all inside the hard filters, like production)
// ---------------------------------------------------------------------------

/** The filters as SQL, mirroring match_cars and the PostgREST keyword query. */
function carWhere(filters: CarFilters): string {
  const parts: string[] = ['c.embedding is not null'];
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
    if (value) parts.push(`c.${column} ilike ilike_contains_pattern(${literal(value)})`);
  }
  if (filters.seating_capacity) parts.push(`c.seating_capacity = ${filters.seating_capacity}`);
  if (filters.max_price_inr) parts.push(`c.price_inr <= ${filters.max_price_inr}`);
  if (filters.stock_status) parts.push(`c.stock_status = lower(${literal(filters.stock_status)})`);
  return parts.join(' and ');
}

// The same text match_cars_hybrid searches.
const CAR_DOCUMENT = `to_tsvector('english', coalesce(c.make, '') || ' ' || coalesce(c.model, '')
  || ' ' || coalesce(c.variant, '') || ' ' || coalesce(c.body_type, '') || ' '
  || coalesce(c.fuel_type, '') || ' ' || coalesce(c.transmission, '') || ' '
  || coalesce(c.summary_description, ''))`;

function matchCarsArgs(filters: CarFilters): string {
  const named: [string, string | number | undefined][] = [
    ['filter_make', filters.make],
    ['filter_model', filters.model],
    ['filter_city', filters.city],
    ['filter_fuel_type', filters.fuel_type],
    ['filter_transmission', filters.transmission],
    ['filter_body_type', filters.body_type],
    ['filter_color', filters.color],
    ['filter_seating_capacity', filters.seating_capacity],
    ['filter_max_price_inr', filters.max_price_inr],
    ['filter_stock_status', filters.stock_status],
  ];
  return named
    .filter(([, value]) => value !== undefined)
    .map(
      ([name, value]) => `${name} => ${typeof value === 'number' ? value : literal(String(value))}`,
    )
    .join(', ');
}

function carRankings(query: string, filters: CarFilters, embedding: number[]) {
  const vector = vectorLiteral(embedding);
  const where = carWhere(filters);
  // Production keyword mode: filters, cheapest first.
  const sql = sqlJson<string[] | null>(
    `select json_agg(id order by price_inr, id) from cars c where ${where};`,
  );
  const keywordFor = (tsquery: string) =>
    sqlJson<string[] | null>(`
    select json_agg(id order by score desc, id) from (
      select c.id, ts_rank_cd(${CAR_DOCUMENT}, q) as score
      from cars c, ${tsquery} q
      where q is not null and ${where} and ${CAR_DOCUMENT} @@ q) s;`) ?? [];
  const keywordAnd = keywordFor(`websearch_to_tsquery('english', ${literal(query)})`);
  const keyword = keywordFor(`any_word_tsquery(${literal(query)})`);
  // Production semantic/hybrid mode: match_cars filters first, then ranks by similarity.
  const extra = matchCarsArgs(filters);
  const semantic = sqlJson<string[] | null>(
    `select json_agg(id) from match_cars(query_embedding => ${vector}, match_count => ${CANDIDATES}${
      extra ? `, ${extra}` : ''
    });`,
  );
  // Similarity alone over every car, ignoring the filters (never used in
  // production): shows what would happen if similarity could override them.
  const unfiltered = sqlJson<string[]>(`
    select json_agg(id order by d, id) from (
      select c.id, c.embedding <=> ${vector} as d from cars c
      where c.embedding is not null order by d, c.id limit 5) s;`);
  // The new function, as the chat function calls it (any-word keyword list).
  const hybrid = sqlJson<string[] | null>(
    `select json_agg(id) from match_cars_hybrid(query_text => ${literal(query)},
       query_embedding => ${vector}, match_count => 20${extra ? `, ${extra}` : ''});`,
  );
  return {
    sql: sql ?? [],
    keyword_and: keywordAnd,
    keyword_any: keyword,
    semantic: semantic ?? [],
    hybrid_and: rrf(keywordAnd, semantic ?? []),
    hybrid: hybrid ?? [],
    reference: rrf(keyword, semantic ?? []),
    semantic_unfiltered: unfiltered,
  };
}

const contains = (value: string, needle?: string) =>
  !needle || value.toLowerCase().includes(needle.toLowerCase());

function violates(car: Car, filters: CarFilters): boolean {
  return !(
    contains(car.make, filters.make) &&
    contains(car.model, filters.model) &&
    contains(car.city, filters.city) &&
    contains(car.fuel_type, filters.fuel_type) &&
    contains(car.transmission, filters.transmission) &&
    contains(car.body_type, filters.body_type) &&
    contains(car.color, filters.color) &&
    (!filters.seating_capacity || car.seating_capacity === filters.seating_capacity) &&
    (!filters.max_price_inr || car.price_inr <= filters.max_price_inr) &&
    (!filters.stock_status || car.stock_status === filters.stock_status.toLowerCase())
  );
}

// ---------------------------------------------------------------------------
// Experimental reranker (RERANK=1): listwise, by the chat model
// ---------------------------------------------------------------------------

const CHAT_MODEL = process.env.CHAT_MODEL ?? 'openai/gpt-5.6-luna';
const RERANK_DEPTH = 15;

const rerankMs: number[] = [];

async function rerankCars(query: string, candidates: Car[]): Promise<string[]> {
  const started = Date.now();
  const list = candidates.map((car) => `${car.id}: ${car.name}. ${car.summary}`).join('\n');
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: CHAT_MODEL,
      response_format: {type: 'json_object'},
      messages: [
        {
          role: 'system',
          content:
            'You rank cars for a car buyer. Every candidate already meets the hard requirements. Order ALL candidate ids from best to worst fit for what the buyer wants, judging only from each description. Reply with JSON: {"ids": [...]}',
        },
        {role: 'user', content: `Buyer wants: ${query}\n\nCandidates:\n${list}`},
      ],
    }),
  });
  if (!response.ok) throw new Error(`Rerank failed (${response.status})`);
  const body = (await response.json()) as {choices?: {message?: {content?: string}}[]};
  rerankMs.push(Date.now() - started);
  const ids = (JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as {ids?: unknown}).ids;
  const known = new Set(candidates.map((car) => car.id));
  // Keep only candidate ids, once each; anything the model left out keeps its order.
  const ranked = (Array.isArray(ids) ? ids : []).filter(
    (id): id is string => typeof id === 'string' && known.delete(id),
  );
  return [...ranked, ...candidates.map((car) => car.id).filter((id) => known.has(id))];
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

type Scores = {recall5: number; recall4: number; mrr: number; ndcg5: number};
const score = (ranked: string[], grades: Grades): Scores => ({
  recall5: recallAt(ranked, grades, 5),
  recall4: recallAt(ranked, grades, 4),
  mrr: reciprocalRank(ranked, grades),
  ndcg5: ndcgAt(ranked, grades, 5),
});
const mean = (rows: {s: Scores}[], key: keyof Scores) =>
  rows.reduce((sum, row) => sum + row.s[key], 0) / Math.max(rows.length, 1);
const f3 = (value: number) => value.toFixed(3);

const embeddings = await embedAll(dataset.queries.map((q) => q.query));
const cars = new Map(
  sqlJson<Car[]>(
    `select json_agg(json_build_object('id', id, 'make', make, 'model', model, 'city', city,
       'fuel_type', fuel_type, 'transmission', transmission, 'body_type', body_type,
       'color', color, 'seating_capacity', seating_capacity, 'price_inr', price_inr,
       'stock_status', stock_status, 'name', concat_ws(' ', make, model, variant),
       'summary', summary_description)) from cars;`,
  ).map((car) => [car.id, car]),
);

const perArm = new Map<string, {kind: string; category: string; id: string; s: Scores}[]>();
const violations = new Map<string, number>();
const details: Record<string, Record<string, string[]>> = {};
let hybridMismatch = 0;

for (const q of dataset.queries) {
  const embedding = embeddings.get(q.query) as number[];
  const arms: Record<string, string[]> =
    q.kind === 'policy'
      ? policyRankings(q.query, embedding)
      : carRankings(q.query, q.filters ?? {}, embedding);
  // The SQL function must rank exactly like the RRF reference computed here.
  if (arms.hybrid.join() !== arms.reference.slice(0, arms.hybrid.length).join()) {
    hybridMismatch += 1;
    out(`Mismatch on ${q.id}: ${arms.hybrid.join()} vs ${arms.reference.join()}`);
  }
  delete arms.reference;
  if (process.env.RERANK === '1' && q.kind === 'car') {
    const candidates = arms.hybrid.slice(0, RERANK_DEPTH).map((id) => cars.get(id) as Car);
    arms.hybrid_rerank = await rerankCars(q.query, candidates);
  }
  details[q.id] = Object.fromEntries(Object.entries(arms).map(([a, ids]) => [a, ids.slice(0, 5)]));
  for (const [arm, ranked] of Object.entries(arms)) {
    const key = `${q.holdout ? `${q.kind}-holdout` : q.kind}:${arm}`;
    if (!perArm.has(key)) perArm.set(key, []);
    perArm
      .get(key)
      ?.push({kind: q.kind, category: q.category, id: q.id, s: score(ranked, q.relevant)});
    if (q.kind === 'car') {
      const bad = ranked
        .slice(0, 5)
        .filter((id) => violates(cars.get(id) as Car, q.filters ?? {})).length;
      violations.set(key, (violations.get(key) ?? 0) + bad);
    }
  }
}

const ARM_LABELS: Record<string, string> = {
  sql: 'SQL filters, cheapest first (keyword mode, unchanged)',
  keyword_and: 'Keyword only: FTS, all words',
  keyword_any: 'Keyword only: FTS, any word',
  semantic: 'Semantic only: pgvector (before)',
  hybrid_and: 'Hybrid RRF: all-words FTS + pgvector',
  hybrid_any: 'Hybrid RRF: any-word FTS + pgvector',
  semantic_unfiltered: 'Similarity over all cars, filters ignored (never used)',
  hybrid_rerank: 'Hybrid + LLM listwise rerank of top 15 (experiment)',
};
const shippedLabel = (kind: string) =>
  kind.startsWith('car')
    ? 'Hybrid RRF: any-word FTS + pgvector, match_cars_hybrid (after)'
    : 'Hybrid RRF: all-words FTS + pgvector, match_policy_chunks_hybrid (after)';

const GROUPS = {
  policy: 'Policy sections',
  'policy-holdout': 'Policy sections, holdout',
  car: 'Cars',
  'car-holdout': 'Cars, holdout',
} as const;
for (const kind of Object.keys(GROUPS) as (keyof typeof GROUPS)[]) {
  const count = dataset.queries.filter(
    (q) => (q.holdout ? `${q.kind}-holdout` : q.kind) === kind,
  ).length;
  out(`\n## ${GROUPS[kind]} (${count} queries)\n`);
  out(
    !kind.startsWith('car')
      ? '| Method | Recall@5 | Recall@4 (sent to model) | MRR | nDCG@5 |'
      : '| Method | Recall@5 | MRR | nDCG@5 | Hard-constraint violations in top 5 |',
  );
  out('| --- | --- | --- | --- | --- |');
  for (const [key, rows] of perArm) {
    if (!key.startsWith(`${kind}:`)) continue;
    const arm = key.slice(kind.length + 1);
    const label =
      arm === 'hybrid'
        ? shippedLabel(kind)
        : arm === 'semantic' && kind.startsWith('car')
          ? 'Filters, then similarity: match_cars (before)'
          : (ARM_LABELS[arm] ?? arm);
    out(
      !kind.startsWith('car')
        ? `| ${label} | ${f3(mean(rows, 'recall5'))} | ${f3(mean(rows, 'recall4'))} | ${f3(mean(rows, 'mrr'))} | ${f3(mean(rows, 'ndcg5'))} |`
        : `| ${label} | ${f3(mean(rows, 'recall5'))} | ${f3(mean(rows, 'mrr'))} | ${f3(mean(rows, 'ndcg5'))} | ${violations.get(key) ?? 0} |`,
    );
  }
}

out('\n## Per query (nDCG@5; top 5 ids)\n');
for (const q of dataset.queries) {
  const scores = [...perArm]
    .filter(([key]) => key.startsWith(`${q.holdout ? `${q.kind}-holdout` : q.kind}:`))
    .map(([key, rows]) => {
      const row = rows.find((r) => r.id === q.id);
      return `${key.split(':')[1]}=${f3(row?.s.ndcg5 ?? 0)}`;
    });
  out(`- ${q.id} [${q.category}] "${q.query}": ${scores.join(', ')}`);
  for (const [arm, ids] of Object.entries(details[q.id]))
    out(
      `    ${arm}: ${ids.map((id) => `${id}${q.relevant[id] ? `(${q.relevant[id]})` : ''}`).join(' ')}`,
    );
}

out(
  `\nSQL functions vs RRF reference: ${hybridMismatch === 0 ? 'identical rankings' : `${hybridMismatch} queries differ`}`,
);
if (rerankMs.length > 0) {
  const total = rerankMs.reduce((sum, ms) => sum + ms, 0);
  out(
    `Rerank: ${rerankMs.length} model calls, mean ${Math.round(total / rerankMs.length)} ms each`,
  );
}
if (hybridMismatch > 0) process.exitCode = 1;
