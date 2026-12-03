# Rizz retrieval: architecture and evaluation

How Rizz finds cars and policy sections, what was measured, and what
changed because of it. All numbers come from `npm run eval:retrieval` and
`npm run eval:advisor`. They were run on a local copy of production's 50 cars
and 15 policy sections, with their production embeddings, on 3 Dec 2026.

## 1. What existed before (audit)

| Capability                  | Before                                                                                                                                                                                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structured SQL retrieval    | Yes. `search_cars` without a `semantic_query` queries `public.cars` through PostgREST: `ILIKE '%v%'` on make / model / city / fuel / transmission / body type / colour, exact seats and stock status, `price_inr <= max`. Results are ordered cheapest first, limit 5 (`db.ts`). |
| Keyword / full-text search  | **None.** No `tsvector` column or index, and no FTS query anywhere. "Keyword mode" above is SQL filtering, not text search.                                                                                                                                                      |
| Semantic vector search      | Yes. pgvector cosine on `vector(1536)` embeddings (`openai/text-embedding-3-small`), HNSW indexes on both tables. Cars use `match_cars` (`20261203120000`); policies use `match_policy_chunks`.                                                                                  |
| "Hybrid" retrieval          | Cars only, and not fusion. `match_cars` applies every filter in SQL and then ranks the remaining cars by cosine similarity. Policies were **semantic only**.                                                                                                                     |
| RRF or other fusion         | **None.**                                                                                                                                                                                                                                                                        |
| Reranking                   | **None.**                                                                                                                                                                                                                                                                        |
| Metadata filtering          | Cars: the 10 router filters, always applied before ranking. Policies: none. The only metadata is `doc_name` and `section_header`, across 4 documents.                                                                                                                            |
| Chunking / context assembly | 15 sections, one per policy heading (`<doc>-sec-<n>`). Each chunk's text starts with "Tricity AutoHub — <document title> — <section header>". The top 4 go to the model as `doc_name`, `section_header`, `content` and `similarity`. Cars go as compact JSON with the summary.   |
| Citations                   | The model lists `doc_name` and `section_header`. `resolveCitations` (`handler.ts`) keeps only sections that a search returned in the same turn. Car cards are likewise limited to ids a search returned.                                                                         |

The SQL path was already authoritative for hard constraints: filters run
before any ranking, so similarity could never bring in a car that breaks
one.

## 2. What changed

Migration `supabase/migrations/20261203150000_hybrid_retrieval.sql` is
additive. No table, row, chunk id or embedding changes, and `match_cars` and
`match_policy_chunks` stay as they are.

- **`match_policy_chunks_hybrid(query_text, query_embedding, match_count)`**
  fuses two ranked lists with Reciprocal Rank Fusion (k = 60, top 20 of
  each):
  - full-text: sections containing every word of the question
    (`websearch_to_tsquery('english')`), ranked by `ts_rank_cd`, over a GIN
    expression index;
  - cosine similarity.

  It returns the same columns as before plus `keyword_rank`, `semantic_rank`
  and `rrf_score`. Citations work unchanged.

- **`match_cars_hybrid(query_text, query_embedding, match_count, filter_*)`**
  applies the same filters as `match_cars` to a materialized set of eligible
  cars. It then fuses two lists, both ranked only within that set:
  - full-text: cars whose make, model, variant, body type, fuel,
    transmission or summary contain any word of the `semantic_query`;
  - cosine similarity (an exact scan of the eligible cars).

  There is no full-text index on `cars`: the search covers only the few
  dozen cars that pass the filters, so it is computed on the fly. An index
  expression would also have needed EXECUTE rights for every role that
  writes the table.

- **Router** (`router.ts`, `db.ts`):
  - Semantic and Hybrid car searches call `match_cars_hybrid` with the
    `semantic_query` text.
  - `search_policies` calls `match_policy_chunks_hybrid` (mode `hybrid`).
  - If the embedding API fails, policy search now falls back to full-text
    only (mode `keyword`, with a note for the model) instead of erroring.
  - Keyword / SQL car mode is unchanged.
- **Prompt** (one rule, after the advisor eval found a problem, see §6):
  cite only sections that state what the reply says, and no citations when
  the sections don't answer the question.

The two functions use different full-text rules because each one measured
better on its own data (§3). Policy sections share common words: "car",
"booking" and "refund" appear in most of them. So matching any word ranked
the wrong sections first and was worse than semantic alone. Car summaries
describe one car each, and short preference words ("quiet", "boot",
"resale", "5-star") pick out the right ones; requiring every word matched
almost nothing.

## 3. Results

Metrics are macro-averaged over queries:

- **Recall@k:** share of judged-relevant items (grade ≥ 1) in the top k.
- **MRR:** 1 / rank of the first relevant item in the top 10.
- **nDCG@5:** graded (gain 2^grade − 1).

Policies also report Recall@4, because 4 sections are sent to the model.
"Before" is what production runs today.

### Policy sections, 20 queries

| Method                                            | Recall@5  | Recall@4  | MRR       | nDCG@5    |
| ------------------------------------------------- | --------- | --------- | --------- | --------- |
| Keyword only: FTS, all words                      | 0.300     | 0.300     | 0.300     | 0.300     |
| Keyword only: FTS, any word                       | 0.800     | 0.700     | 0.724     | 0.725     |
| **Before:** semantic only (`match_policy_chunks`) | 1.000     | 1.000     | 0.963     | 0.961     |
| Hybrid RRF, any-word FTS                          | 0.900     | 0.900     | 0.855     | 0.841     |
| **After:** hybrid RRF, all-words FTS              | **1.000** | **1.000** | **1.000** | **0.990** |

### Policy sections, holdout, 8 queries

These were written and judged after the first run, before they were run.
They check the any-word / all-words choice on queries it wasn't made on.

| Method                               | Recall@5  | Recall@4  | MRR       | nDCG@5    |
| ------------------------------------ | --------- | --------- | --------- | --------- |
| Keyword only: FTS, all words         | 0.563     | 0.563     | 0.625     | 0.603     |
| Keyword only: FTS, any word          | 0.938     | 0.938     | 1.000     | 0.978     |
| **Before:** semantic only            | 0.938     | 0.938     | 0.854     | 0.870     |
| Hybrid RRF, any-word FTS             | 0.938     | 0.938     | 1.000     | 0.978     |
| **After:** hybrid RRF, all-words FTS | **0.938** | **0.938** | **1.000** | **0.978** |

### Cars, 10 queries (each inside its hard filters)

| Method                                                    | Recall@5  | MRR       | nDCG@5    | Hard-constraint violations (top 5) |
| --------------------------------------------------------- | --------- | --------- | --------- | ---------------------------------- |
| SQL filters, cheapest first (keyword mode, unchanged)     | 0.295     | 0.491     | 0.315     | 0                                  |
| Keyword only: FTS, all words                              | 0.142     | 0.300     | 0.193     | 0                                  |
| Keyword only: FTS, any word                               | 0.566     | 0.950     | 0.770     | 0                                  |
| **Before:** filters, then similarity (`match_cars`)       | 0.585     | 0.900     | 0.741     | 0                                  |
| Hybrid RRF, all-words FTS                                 | 0.585     | 0.900     | 0.741     | 0                                  |
| **After:** filters, then hybrid RRF (`match_cars_hybrid`) | **0.648** | **0.950** | **0.823** | **0**                              |
| Similarity over all cars, filters ignored (never used)    | 0.476     | 0.700     | 0.558     | 15                                 |

### Cars, holdout, 6 queries

| Method                               | Recall@5  | MRR       | nDCG@5    | Violations |
| ------------------------------------ | --------- | --------- | --------- | ---------- |
| SQL filters, cheapest first          | 0.294     | 0.389     | 0.305     | 0          |
| Keyword only: FTS, any word          | 0.592     | 0.778     | 0.726     | 0          |
| **Before:** filters, then similarity | 0.672     | 0.806     | 0.642     | 0          |
| **After:** filters, then hybrid RRF  | **0.672** | **0.875** | **0.777** | **0**      |
| Similarity over all cars, no filters | 0.267     | 0.250     | 0.232     | 20         |

The last row of each car table shows why the filters must come first.
Ranking by similarity alone would have shown 35 cars, across the two sets,
that break the customer's budget, fuel, seats or stock requirement. Every
production path, before and after, has 0. The harness also checks that both
SQL functions rank exactly like an independent RRF computed in the script
(it reports "identical rankings").

**How to read these numbers.** The sets are small: 15 policy sections, 50
cars and 44 queries. A single query moves an average by 0.03 to 0.1.
Semantic search was already strong on the policies. Hybrid's gain there is
concentrated in exact policy terms (P03, H01, H02); no other policy query's
score changed. Relevance was judged from the text by one reviewer.

## 4. Dataset

`tests/eval/retrievalDataset.json`: each query has its category, its hard
filters (cars), graded relevant ids and a note explaining the judgment.
Grades were written from the policy and car text before any search was run.
Anything not listed is grade 0.

44 queries: a main set of 30 (20 policy, 10 car) and a holdout of 14 (8
policy, 6 car).

| Category                                           | Main | Holdout | Examples                                                                                     |
| -------------------------------------------------- | ---- | ------- | -------------------------------------------------------------------------------------------- |
| Exact keyword / exact policy terminology           | 6    | 5       | "RTO Forms 29 and 30", "HDFC foreclosure charges", "Delivery Order", "inventory-holding fee" |
| Paraphrased (no shared wording)                    | 8    | 2       | "Will adding a louder sound system to my car cause problems with the guarantee?"             |
| Keyword + semantic combined                        | 4    | 2       | "refund of booking token after 10 days", "safe car with a 5 star rating"                     |
| Refund / exchange / cancellation / booking (other) | 3    | 0       | "Can I return my car within a week of delivery?"                                             |
| Structured vehicle constraints                     | 2    | 0       | "7 seater diesel" with seats 7, diesel, ≤ ₹25 lakh                                           |
| Subjective driving preferences (with filters)      | 7    | 5       | "comfortable back seat for elderly parents" with ≤ ₹25 lakh and available only               |

Refund, exchange, cancellation and booking questions appear across these
rows: 15 of the 28 policy queries are about them (13 by category, plus P05
on the price lock and H02 on the cancellation fee).

Expected results for a few queries (the full list is in the JSON):

| Query                                              | Expected (grade)                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| P03 "RTO Forms 29 and 30"                          | `trade_in-sec-2` (2)                                                     |
| P06 "Can I get my money back if I change my mind…" | `test_drive_booking-sec-4` (2), `warranty_returns-sec-2` (1)             |
| P13 "exchange bonus for a car above 15 lakh"       | `trade_in-sec-3` (2); the return guarantee also says "exchange" and is 0 |
| C01 "electric car", EV + available                 | CAR-003, CAR-024, CAR-033, CAR-044 (2); reserved CAR-034 must not appear |
| C09 "comfortable back seat for elderly parents"    | CAR-023, CAR-030, CAR-024 (2), … ; reserved Innova must not appear       |

## 5. Examples

Successes (nDCG@5, before → after):

- **"RTO Forms 29 and 30"** (P03), 0.431 → 1.000. Semantic search put the
  return guarantee first and the trade-in documents section 4th. The
  all-words FTS match lifts the section that lists the forms to 1st.
- **"Delivery Order"** (H01), 0.631 → 1.000, and **"inventory-holding
  fee"** (H02), 0.500 → 1.000. Same pattern on the holdout.
- **"safe car with a 5 star rating"**, ≤ ₹15 lakh (CH3), 0.234 → 0.718. The
  embedding didn't separate "5-star rating" from general praise; FTS finds
  the four 5-star summaries.
- **"comfortable back seat for elderly parents"**, available ≤ ₹25 lakh
  (C09), 0.263 → 0.649. The Syros summary ("parent-carrying use") moves into
  the top 5.

Failures and limits:

- **"weekend trips to the mountains"** (CH6) scores 0.164 → 0.270, poor
  either way. The summaries say "hill" and "ghats"; neither the embedding
  nor FTS links "mountains" to them strongly enough. Remedy if it matters:
  write summaries with the words buyers use. Ranking can't fix a
  vocabulary gap.
- **"big boot for luggage on road trips"** (C05): the Jimny ranks 1st
  before and after, because its summary mentions "the boot is tiny". Neither
  method understands negation; the model reads the summary and doesn't
  recommend it.
- **"fun to drive with sporty handling"** (C06) got worse, 0.861 → 0.701.
  "Drive" matches easy-to-drive city cars in FTS and pushes the Verna out of
  the top 5. This is the cost of any-word matching for cars. It is
  outweighed on average: in the main set 6 car queries got better, 2 worse
  and 2 stayed equal; in the holdout 4 got better and none worse.
- **Any-word FTS on policies** (rejected): "Will adding a louder sound
  system…" (P11) fell from 1.000 to 0.000. The warranty-void section shares
  no words with it, and sections that share "car" crowded it out.

## 6. Reranking

Policies: after hybrid, MRR is 1.000 on both sets. The section that answers
is always first, so there is nothing for a reranker to fix. None was added.

Cars: relevant cars still sit below rank 5 for some queries, so an LLM
reranker was measured as an experiment (`RERANK=1 npm run eval:retrieval`).
The chat model reorders the top 15 hybrid candidates listwise. Over 4 runs:

| Cars                | Hybrid nDCG@5 | + rerank nDCG@5 (4 runs) | Hybrid Recall@5 | + rerank Recall@5 (4 runs) |
| ------------------- | ------------- | ------------------------ | --------------- | -------------------------- |
| Main (10 queries)   | 0.823         | 0.898 – 0.909            | 0.648           | 0.712 – 0.726              |
| Holdout (6 queries) | 0.777         | 0.896 – 0.909            | 0.672           | 0.783 – 0.811              |

That is a measurable gain. **It is not shipped**, for three reasons:

1. It adds a model call to every car search that has a `semantic_query`.
   The call took 7.5 s on average (16 calls), on top of the turn's other
   calls.
2. The chat model already reads all 5 results with their summaries and
   picks which (at most 4) to show, so part of this gain already happens in
   production.
3. The relevance judgments and the reranker are both an LLM reading the
   same summaries, so this experiment probably overstates the gain.

It is worth revisiting if the inventory grows enough that the right car is
often outside the top 5. The cheaper first step is to send 8 results to the
model instead of 5.

## 7. Advisor evaluation (live, real data)

`npm run eval:advisor` runs the real handler, prompt and model, with
retrieval served by the new SQL functions on the local copy. Each scenario
checks behaviour, not wording:

- the right section or car was retrieved;
- the reply states the fact from it, or says plainly that it isn't
  available;
- every citation is a section retrieved that turn, and the right one is
  cited;
- earlier requirements are kept;
- cards meet the hard constraints.

Totals across all runs (4 full runs, plus 3 extra runs of A7):

| Scenario                                                                     | Result                                                                     |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| A1 Refund 10 days after booking: says 50%, cites the cancellation section    | 4/4                                                                        |
| A2 "RTO Forms 29 and 30" for trade-in: retrieved, required, cited            | 4/4                                                                        |
| A3 Free car wash (in no policy): says it isn't covered, invents nothing      | 0/1 before the prompt fix (irrelevant citation), 3/3 after                 |
| A4 CIBIL 620 at HDFC: below 650 means NBFC only (13.50%+), cited             | 4/4                                                                        |
| A5 Automatic under ₹12 lakh, easy in city traffic: cards meet both, fit      | 4/4                                                                        |
| A6 7-seat diesel ≤ ₹25 lakh, then "most comfortable on highways?"            | 4/4 (all filters kept in turn 2)                                           |
| A7 "Do you have a Toyota Fortuner?" (not in stock): says no, no invented car | Reply correct in 7/7; the check misread 2 ("No, there isn’t…"), fixed; 3/3 |
| A8 Test drive of the reserved Scorpio N: says reserved, cites the policy     | 4/4                                                                        |

The first run found one real problem. For A3, Rizz correctly said the
policies don't mention free car washes, but still cited "What Voids
Warranty", a retrieved section that says nothing about it. The citation
check (only retrieved sections) can't catch that. A one-line prompt rule
fixed it in every later run: cite only sections that state what you say,
and leave citations empty when the sections don't answer. The A7 "failures"
were the check's own wording patterns (a curly apostrophe, then "No, there
isn’t … listed"); the replies themselves were correct.

`npm run eval:rizz` (the behaviour scenarios on sample data) passed 18 of 19 after the prompt change. The one
failure was the check itself: its regex read "no cash refund is available"
as a promise of a refund. After fixing the regex, that scenario passed 3 of
3 runs.

## 8. Reproducing

Use a local copy, never production. With the Supabase CLI and the database
password, as the project owner:

```bash
createdb rag_eval
```

```bash
psql -d rag_eval -c "create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema extensions; create extension vector with schema extensions;"
```

```bash
pg_dump "$PRODUCTION_DB_URL" --no-owner --no-privileges -t public.cars -t public.policy_chunks | psql -d rag_eval
```

The "before" policy arm calls production's `match_policy_chunks`, which
lives outside the migrations. Create it locally:

```bash
psql -d rag_eval -c "create function public.match_policy_chunks(query_embedding extensions.vector, match_count integer default 4) returns table(id text, doc_name text, section_header text, chunk_text text, similarity double precision) language sql stable set search_path = public, extensions as \$\$ select p.id, p.doc_name, p.section_header, p.chunk_text, 1 - (p.embedding <=> query_embedding) from public.policy_chunks p where p.embedding is not null order by p.embedding <=> query_embedding limit match_count \$\$;"
```

```bash
for f in supabase/migrations/20261203120000_*.sql supabase/migrations/20261203150000_*.sql; do psql -v ON_ERROR_STOP=1 -d rag_eval -f "$f"; done
```

```bash
DATABASE_URL=postgresql:///rag_eval OPENROUTER_API_KEY=... npm run eval:retrieval
```

```bash
DATABASE_URL=postgresql:///rag_eval OPENROUTER_API_KEY=... npm run eval:advisor
```

These steps were checked on a fresh database and give the numbers above.
The copy used for this report came from a read-only export of the same two
tables rather than `pg_dump`, which needs the database password.

Query embeddings are cached in `tests/eval/.cache/` (git-ignored), so later
retrieval runs compare the same vectors and cost nothing. The dump contains
production data: keep it out of the repository.

## 9. Manual testing in the app (after deploying)

Open Rizz in the app and try each message in a new chat:

1. "Do I need RTO Forms 29 and 30 to trade in my car?" The answer says yes,
   and the source chip reads "trade_in.md · 2. Inspection & Valuation
   Process".
2. "If I cancel 10 days after paying the token, what do I get back?" 50% of
   the token, cited from "4. Booking Cancellation & Refund Policy".
3. "Do you give a free car wash with every service?" It says the policies
   don't cover it and shows **no** source chip.
4. "Show me automatic cars under 12 lakh that are easy in city traffic."
   Every card is automatic and at most ₹12 lakh.
5. "I need a 7 seater diesel, budget 25 lakh", then "Which is most
   comfortable on highways?" The second answer stays with 7-seat diesels
   within ₹25 lakh.
6. "Safe car with a 5 star rating under 15 lakh." The cards include 5-star
   cars (Altroz, Punch, Dzire or Victoris).
7. "Can I test drive the Scorpio N?" It says the car is reserved, citing
   "2. Reserved & Sold Vehicles".

In the function logs, `search_policies` lines show mode `hybrid`. Mode
`keyword` means the embedding API failed and full-text answered alone.

## 10. Files changed

New:

- `supabase/migrations/20261203150000_hybrid_retrieval.sql`: adds
  `match_policy_chunks_hybrid`, `match_cars_hybrid`, `any_word_tsquery` and
  the `policy_chunks_fts_idx` GIN expression index. All new functions are
  service role only. Rollback SQL is in `docs/RELEASE_CHAT.md`.
- `tests/eval/retrievalDataset.json`: 44 judged queries.
- `tests/eval/retrievalEval.ts`: Recall@k, MRR, nDCG@5, violations and the
  optional rerank experiment (`npm run eval:retrieval`).
- `tests/eval/advisorEval.ts`: live advisor scenarios on real data
  (`npm run eval:advisor`).
- `tests/eval/localDb.ts`: psql access and the chat store over a local
  copy.
- `docs/RAG_EVALUATION.md`: this page.

Changed:

- `supabase/functions/chat/router.ts`, `db.ts`: the store calls the hybrid
  RPCs with the query text. Policy search has a full-text fallback and mode
  `hybrid` / `keyword`.
- `supabase/functions/chat/prompt.ts`: the citation rule (§7).
- `tests/chatRouter.test.ts`: new store signatures and the policy fallback.
- `tests/eval/rizzScenarios.ts`: new store signatures; refund-check regex.
- `package.json` (`eval:retrieval`, `eval:advisor`), `.gitignore`
  (embedding cache).
- `docs/RIZZ_SYSTEM_PROMPT.md`, `docs/RELEASE_CHAT.md`,
  `docs/PROJECT_STATUS.md`.

Unchanged: the frontend, booking and authentication flow, rate limits,
tables and their data, chunk ids, embeddings, `match_cars` and
`match_policy_chunks`.
