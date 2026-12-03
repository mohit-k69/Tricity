-- Rate limiting for the `chat` Edge Function. It runs with gateway JWT
-- verification off (guests use the publishable key), so it counts every
-- turn here before calling OpenRouter: per caller (verified user id, or a
-- hashed IP) and a global daily cap. See supabase/functions/chat/rateLimit.ts.
--
-- Additive only: one new table and one new function, service role only.
-- Safe to re-run.

create table if not exists public.chat_rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

comment on table public.chat_rate_limits is
  'Fixed-window counters for the chat Edge Function. Keys hold user ids or HMAC-hashed IPs, never raw IPs. Rows older than two days are cleared by chat_rate_limit_hit.';

-- RLS on with no policies: only the service role (which bypasses RLS) can use it.
alter table public.chat_rate_limits enable row level security;
revoke all on table public.chat_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.chat_rate_limits to service_role;

-- Counts one hit against each rule, in order, and returns the counts.
-- Stops after the first rule that is over its limit, so later rules (the
-- global cap) are not counted for a caller who is already blocked.
--   rules: [{"key": text, "window_seconds": int, "max_hits": int}, ...]
create or replace function public.chat_rate_limit_hit(rules jsonb)
returns table (key text, hits integer, max_hits integer, retry_after_seconds integer)
language plpgsql
volatile
set search_path = ''
as $$
#variable_conflict use_column
declare
  rule jsonb;
  rule_key text;
  rule_window integer;
  rule_max integer;
  window_from timestamptz;
  counted integer;
begin
  if jsonb_typeof(rules) is distinct from 'array' then
    raise exception 'rules must be a JSON array';
  end if;

  for rule in select value from jsonb_array_elements(rules)
  loop
    rule_key := rule ->> 'key';
    rule_window := (rule ->> 'window_seconds')::integer;
    rule_max := (rule ->> 'max_hits')::integer;
    if rule_key is null or rule_window is null or rule_window <= 0 or rule_max is null then
      raise exception 'invalid rate limit rule: %', rule;
    end if;

    window_from := to_timestamp(floor(extract(epoch from now()) / rule_window) * rule_window);

    insert into public.chat_rate_limits as r (key, window_start, hits)
    values (rule_key, window_from, 1)
    on conflict (key, window_start) do update set hits = r.hits + 1
    returning r.hits into counted;

    key := rule_key;
    hits := counted;
    max_hits := rule_max;
    retry_after_seconds := greatest(
      1,
      ceil(extract(epoch from (window_from + make_interval(secs => rule_window) - now())))::integer
    );
    return next;

    exit when counted > rule_max;
  end loop;

  -- Housekeeping on roughly 1 call in 50.
  if random() < 0.02 then
    delete from public.chat_rate_limits where window_start < now() - interval '2 days';
  end if;
end;
$$;

revoke all on function public.chat_rate_limit_hit(jsonb) from public, anon, authenticated;
grant execute on function public.chat_rate_limit_hit(jsonb) to service_role;
