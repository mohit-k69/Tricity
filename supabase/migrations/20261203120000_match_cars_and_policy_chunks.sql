-- Vector search for the `chat` Edge Function (Rizz's query router).
--
-- Additive only: nothing is dropped or replaced, so the chat function
-- that is live while this runs keeps working.
--
-- * public.match_cars gains a second overload (below) with the router's
--   filters: make, model, city, fuel_type, transmission, body_type, color
--   (ILIKE '%value%'), seating_capacity (exact), max_price_inr (ceiling),
--   stock_status (exact). It is told apart from the original
--   match_cars(vector, filter_city, filter_fuel, ...) by its argument names
--   and types, both through PostgREST and in SQL with named arguments.
-- * public.match_policy_chunks(query_embedding, match_count) already exists
--   with the shape the function needs (doc_name, section_header, chunk_text,
--   similarity) and is not touched.
--
-- Both rank by cosine similarity, 1 - (embedding <=> query_embedding),
-- against the vector(1536) columns (openai/text-embedding-3-small).
-- Keyword / SQL mode needs no RPC: the function queries public.cars.
--
-- Safe to re-run.

set search_path = public, extensions;

create extension if not exists vector with schema extensions;

-- 1. Stop if the embedding columns are not what the function sends.
do $$
declare
  target record;
  column_type text;
begin
  for target in
    select * from (values ('public.cars'), ('public.policy_chunks')) as t (tbl)
  loop
    select format_type(a.atttypid, a.atttypmod)
      into column_type
      from pg_attribute a
     where a.attrelid = target.tbl::regclass
       and a.attname = 'embedding'
       and not a.attisdropped;
    if column_type is null then
      raise exception '%.embedding is missing', target.tbl;
    elsif column_type not like '%vector(1536)' then
      raise exception '%.embedding is %, expected vector(1536)', target.tbl, column_type;
    end if;
  end loop;
end
$$;

-- 2. `%needle%` for ILIKE, with %, _ and \ in the needle matched literally.
create or replace function public.ilike_contains_pattern(needle text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select '%' || replace(replace(replace(needle, '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

-- 3. Cars: every non-null filter is applied first, then the remaining cars
--    are ranked by cosine similarity.
create or replace function public.match_cars(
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
  filter_color text default null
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
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id::text,
    c.make::text,
    c.model::text,
    c.variant::text,
    c.year::integer,
    c.price_inr::numeric,
    c.fuel_type::text,
    c.transmission::text,
    c.body_type::text,
    c.seating_capacity::integer,
    c.mileage_kmpl::numeric,
    c.ev_range_km::numeric,
    c.city::text,
    c.sector_location::text,
    c.stock_status::text,
    c.color::text,
    c.summary_description::text,
    c.image_url::text,
    c.created_at::timestamptz,
    (1 - (c.embedding <=> query_embedding))::double precision as similarity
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
  order by c.embedding <=> query_embedding, c.price_inr, c.id
  limit least(greatest(coalesce(match_count, 5), 1), 20);
$$;

-- 4. Only the Edge Function (service role) may call the new functions.
--    The original match_cars and match_policy_chunks keep their grants.
revoke all on function public.ilike_contains_pattern(text) from public, anon, authenticated;
revoke all on function public.match_cars(
  vector, integer, text, text, text, text, text, text, integer, numeric, text, text
) from public, anon, authenticated;

grant execute on function public.ilike_contains_pattern(text) to service_role;
grant execute on function public.match_cars(
  vector, integer, text, text, text, text, text, text, integer, numeric, text, text
) to service_role;
