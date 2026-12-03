-- Hybrid retrieval for the `chat` Edge Function: PostgreSQL full-text
-- search and pgvector similarity, fused with Reciprocal Rank Fusion (RRF).
-- Measured in docs/RAG_EVALUATION.md (npm run eval:retrieval).
--
-- Additive only. No table, row, chunk id or embedding changes, and
-- match_cars / match_policy_chunks are left as they are, so the chat
-- function that is live while this runs keeps working.
--
-- RRF: score = 1 / (rrf_k + keyword_rank) + 1 / (rrf_k + semantic_rank)
-- over the top candidate_count of each list; a list an item is missing from
-- adds 0. Ties go to the better semantic rank, then price (cars), then id.
--
-- * match_policy_chunks_hybrid: the keyword list holds the sections that
--   contain every word of the question (websearch_to_tsquery, so quoted
--   phrases and -word work too), ranked by ts_rank_cd. Exact policy terms
--   ("RTO Forms 29 and 30", "Delivery Order") lift the section that has
--   them; for conversational questions that match no section in full, the
--   result is the semantic ranking. Matching any word instead put sections
--   that merely share words like "car" or "booking" first and measured
--   worse than semantic alone.
-- * match_cars_hybrid: every hard filter (price, fuel, seats, stock, city,
--   ...) is applied first, exactly as in match_cars, and both lists rank
--   only the cars that pass them, so similarity can never bring in a car
--   that breaks a filter. The keyword list holds cars whose make, model,
--   variant, body type, fuel, transmission or summary contain any word of
--   the semantic query (ranked by ts_rank_cd): preference words such as
--   "quiet", "boot", "resale" or "5-star" pick out the right summaries.
--
-- Both take a null query_embedding (embedding service down) and then rank
-- by keyword alone; a query with no searchable words ranks by similarity.
--
-- Safe to re-run.

set search_path = public, extensions;

-- 1. Full-text index on policy sections (an expression index: the table is
--    not altered).
create index if not exists policy_chunks_fts_idx
  on public.policy_chunks
  using gin (to_tsvector('english'::regconfig, chunk_text));

-- No full-text index on public.cars: match_cars_hybrid searches only the
-- cars that passed the filters (the inventory is a few dozen cars), so it
-- computes their text vectors on the fly and an index would not be used.

-- 2. Any word of the query, as a tsquery: 'quiet & cabin' -> 'quiet | cabin'.
--    Null when nothing searchable is left (only stop words).
create or replace function public.any_word_tsquery(query_text text)
returns tsquery
language sql
immutable
set search_path = ''
as $$
  select nullif(
    replace(pg_catalog.plainto_tsquery('english'::regconfig, coalesce(query_text, ''))::text,
            ' & ', ' | '),
    ''
  )::tsquery;
$$;

-- 3. Policy sections.
create or replace function public.match_policy_chunks_hybrid(
  query_text text,
  query_embedding vector(1536),
  match_count integer default 4,
  rrf_k integer default 60,
  candidate_count integer default 20
)
returns table (
  id text,
  doc_name text,
  section_header text,
  chunk_text text,
  similarity double precision,
  keyword_rank integer,
  semantic_rank integer,
  rrf_score double precision
)
language sql
stable
set search_path = public, extensions
as $$
  with params as (
    select
      (select q from websearch_to_tsquery('english'::regconfig, coalesce(query_text, '')) q
        where numnode(q) > 0) as tsq,
      least(greatest(coalesce(candidate_count, 20), 1), 100) as candidates,
      greatest(coalesce(rrf_k, 60), 1) as k
  ),
  semantic as (
    select p.id, row_number() over (order by p.embedding <=> query_embedding, p.id)::integer as rnk
    from public.policy_chunks p
    where query_embedding is not null and p.embedding is not null
    order by p.embedding <=> query_embedding, p.id
    limit (select candidates from params)
  ),
  keyword as (
    select ranked.id, row_number() over (order by ranked.score desc, ranked.id)::integer as rnk
    from (
      select p.id, ts_rank_cd(to_tsvector('english'::regconfig, p.chunk_text), params.tsq) as score
      from public.policy_chunks p, params
      where params.tsq is not null
        and to_tsvector('english'::regconfig, p.chunk_text) @@ params.tsq
    ) ranked
    order by ranked.score desc, ranked.id
    limit (select candidates from params)
  ),
  fused as (
    select
      coalesce(s.id, kw.id) as id,
      kw.rnk as keyword_rank,
      s.rnk as semantic_rank,
      (coalesce(1.0 / ((select k from params) + kw.rnk), 0)
        + coalesce(1.0 / ((select k from params) + s.rnk), 0))::double precision as rrf_score
    from semantic s
    full join keyword kw on kw.id = s.id
  )
  select
    p.id::text,
    p.doc_name::text,
    p.section_header::text,
    p.chunk_text::text,
    (1 - (p.embedding <=> query_embedding))::double precision as similarity,
    f.keyword_rank,
    f.semantic_rank,
    f.rrf_score
  from fused f
  join public.policy_chunks p on p.id = f.id
  order by f.rrf_score desc, f.semantic_rank nulls last, p.id
  limit least(greatest(coalesce(match_count, 4), 1), 20);
$$;

-- 4. Cars: the filters of match_cars first, then RRF within what is left.
create or replace function public.match_cars_hybrid(
  query_text text,
  query_embedding vector(1536),
  match_count integer,
  filter_make text default null,
  filter_model text default null,
  filter_city text default null,
  filter_fuel_type text default null,
  filter_transmission text default null,
  filter_body_type text default null,
  filter_seating_capacity integer default null,
  filter_max_price_inr numeric default null,
  filter_stock_status text default null,
  filter_color text default null,
  rrf_k integer default 60,
  candidate_count integer default 20
)
returns table (
  id text,
  make text,
  model text,
  variant text,
  year integer,
  price_inr numeric,
  fuel_type text,
  transmission text,
  body_type text,
  seating_capacity integer,
  mileage_kmpl numeric,
  ev_range_km numeric,
  city text,
  sector_location text,
  stock_status text,
  color text,
  summary_description text,
  image_url text,
  created_at timestamptz,
  similarity double precision,
  keyword_rank integer,
  semantic_rank integer,
  rrf_score double precision
)
language sql
stable
set search_path = public, extensions
as $$
  with params as (
    select
      public.any_word_tsquery(query_text) as tsq,
      least(greatest(coalesce(candidate_count, 20), 1), 100) as candidates,
      greatest(coalesce(rrf_k, 60), 1) as k
  ),
  -- Materialized: the similarity ranking below is an exact scan of the cars
  -- that passed the filters, never an approximate (HNSW) index scan that
  -- could return fewer matches than asked for once filters are applied.
  eligible as materialized (
    select c.*,
           to_tsvector('english'::regconfig,
             coalesce(c.make, '') || ' ' || coalesce(c.model, '') || ' ' ||
             coalesce(c.variant, '') || ' ' || coalesce(c.body_type, '') || ' ' ||
             coalesce(c.fuel_type, '') || ' ' || coalesce(c.transmission, '') || ' ' ||
             coalesce(c.summary_description, '')) as document
    from public.cars c
    where c.embedding is not null
      and (filter_make is null or c.make::text ilike public.ilike_contains_pattern(filter_make))
      and (filter_model is null or c.model::text ilike public.ilike_contains_pattern(filter_model))
      and (filter_city is null or c.city::text ilike public.ilike_contains_pattern(filter_city))
      and (filter_fuel_type is null
           or c.fuel_type::text ilike public.ilike_contains_pattern(filter_fuel_type))
      and (filter_transmission is null
           or c.transmission::text ilike public.ilike_contains_pattern(filter_transmission))
      and (filter_body_type is null
           or c.body_type::text ilike public.ilike_contains_pattern(filter_body_type))
      and (filter_color is null or c.color::text ilike public.ilike_contains_pattern(filter_color))
      and (filter_seating_capacity is null or c.seating_capacity = filter_seating_capacity)
      and (filter_max_price_inr is null or c.price_inr <= filter_max_price_inr)
      and (filter_stock_status is null or c.stock_status::text = lower(filter_stock_status))
  ),
  semantic as (
    select e.id,
           row_number() over (order by e.embedding <=> query_embedding, e.price_inr, e.id)::integer
             as rnk
    from eligible e
    where query_embedding is not null
    order by e.embedding <=> query_embedding, e.price_inr, e.id
    limit (select candidates from params)
  ),
  keyword as (
    select ranked.id, row_number() over (order by ranked.score desc, ranked.id)::integer as rnk
    from (
      select e.id, ts_rank_cd(e.document, params.tsq) as score
      from eligible e, params
      where params.tsq is not null and e.document @@ params.tsq
    ) ranked
    order by ranked.score desc, ranked.id
    limit (select candidates from params)
  ),
  fused as (
    select
      coalesce(s.id, kw.id) as id,
      kw.rnk as keyword_rank,
      s.rnk as semantic_rank,
      (coalesce(1.0 / ((select k from params) + kw.rnk), 0)
        + coalesce(1.0 / ((select k from params) + s.rnk), 0))::double precision as rrf_score
    from semantic s
    full join keyword kw on kw.id = s.id
  )
  select
    e.id::text,
    e.make::text,
    e.model::text,
    e.variant::text,
    e.year::integer,
    e.price_inr::numeric,
    e.fuel_type::text,
    e.transmission::text,
    e.body_type::text,
    e.seating_capacity::integer,
    e.mileage_kmpl::numeric,
    e.ev_range_km::numeric,
    e.city::text,
    e.sector_location::text,
    e.stock_status::text,
    e.color::text,
    e.summary_description::text,
    e.image_url::text,
    e.created_at::timestamptz,
    (1 - (e.embedding <=> query_embedding))::double precision as similarity,
    f.keyword_rank,
    f.semantic_rank,
    f.rrf_score
  from fused f
  join eligible e on e.id = f.id
  order by f.rrf_score desc, f.semantic_rank nulls last, e.price_inr, e.id
  limit least(greatest(coalesce(match_count, 5), 1), 20);
$$;

-- 5. Only the Edge Function (service role) may call the new functions.
revoke all on function public.any_word_tsquery(text) from public, anon, authenticated;
revoke all on function public.match_policy_chunks_hybrid(text, vector, integer, integer, integer)
  from public, anon, authenticated;
revoke all on function public.match_cars_hybrid(
  text, vector, integer, text, text, text, text, text, text, integer, numeric, text, text,
  integer, integer
) from public, anon, authenticated;

grant execute on function public.any_word_tsquery(text) to service_role;
grant execute on function public.match_policy_chunks_hybrid(text, vector, integer, integer, integer)
  to service_role;
grant execute on function public.match_cars_hybrid(
  text, vector, integer, text, text, text, text, text, text, integer, numeric, text, text,
  integer, integer
) to service_role;
