# Release: chat function v5 (Rizz query router, hybrid retrieval, rate limits, in-chat booking management)

What ships:

| Part     | Change                                                                                                                                                                                                                                                                                                                                                                                                                              | Reversible by                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Database | `20261203120000`: new `match_cars` overload. `20261203130000`: `chat_rate_limits` + `chat_rate_limit_hit`. `20261203140000`: booking rules + `test_drive_availability`; the legacy `bookings.customer_phone` becomes optional (no phone is collected any more; existing values are kept). `20261203150000`: hybrid search (`match_cars_hybrid`, `match_policy_chunks_hybrid`, a full-text index on policy sections). Additive only. | Rollback SQL below (tested)                   |
| Function | `chat` v5: router with hybrid retrieval (full-text + vector, RRF), consultative prompt, rate limits, read-only tools, `booking_action` hints. `verify_jwt = false` pinned in `supabase/config.toml`.                                                                                                                                                                                                                                | Redeploy the v4 backup                        |
| App      | 16 messages of history, "cars shown" notes, in-chat sign-in and booking panel. Works with v4 and v5 (with v4 there is simply no panel).                                                                                                                                                                                                                                                                                             | Revert the merge on `main` (Vercel redeploys) |

**Behaviour change:** the chat function no longer touches bookings at all.
Booking requests in the chat ("I want to reschedule my test drive") open a
booking panel in the conversation: it signs the customer in if needed, then
shows, books, reschedules or cancels only their own bookings with their own
session (row-level security), after an availability check and their
explicit confirmation. See "Booking management" in
`docs/RIZZ_SYSTEM_PROMPT.md`.

Order matters: **database, then function, then app.** The migrations only
add things, so the live v4 function and the current app keep working after
step 2; v5 and the new app need them in place.

The booking rules apply to every signed-in client from step 2 on, including
the current app's booking sheet and My bookings (for valid bookings nothing
changes). They don't apply to server code using the service role.

```bash
export PROJECT_REF=<project ref>
```

## Preview first (staging project, production untouched)

The app calls `${VITE_SUPABASE_URL}/functions/v1/chat`, so a Vercel Preview
with the production URL talks to the production function. To test this
release in Preview, give Preview its own Supabase project.

The base tables (`cars`, `bookings`, `policy_chunks` and their policies)
were created in the SQL editor and are not in `supabase/migrations/`, so
copy the schema from production first. The dumps only read production.
Keep them outside the repository.

```bash
export PROD_REF=<production ref> STAGING_REF=<staging ref>
```

```bash
supabase db dump --linked --schema public -f ~/tricity-backups/schema.sql
```

(run while linked to production), then:

```bash
pg_dump "$PROD_DB_URL" --data-only --table public.cars --table public.policy_chunks -f ~/tricity-backups/data.sql
```

(`PROD_DB_URL`: the production connection string from Dashboard, Connect.)

In the staging project: enable the `vector` extension, apply
`schema.sql`, then `data.sql` (no bookings or users are copied), then:

```bash
supabase link --project-ref "$STAGING_REF"
```

```bash
supabase migration repair 20261203000000 --status applied --linked
```

Skip that repair if `delete_my_account` is not in the dumped schema. Then:

```bash
supabase db push --linked
```

```bash
supabase secrets set OPENROUTER_API_KEY=... CHAT_MODEL=openai/gpt-5.6-luna EMBEDDING_MODEL=openai/text-embedding-3-small --project-ref "$STAGING_REF"
```

```bash
supabase functions deploy chat --project-ref "$STAGING_REF"
```

In Vercel (Project, Settings, Environment Variables), set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for **Preview
only** to the staging project's values, then redeploy the Preview. Sign-up
in staging needs its own Auth settings (site URL = the Preview URL).
Run the smoke tests in step 3 against the Preview. When it is good, follow
steps 0 to 4 below for production.

## 0. Backups (before anything else)

Keep these outside the repository (it is public):

```bash
mkdir -p ~/tricity-backups/chat-v4 && cd ~/tricity-backups/chat-v4
```

```bash
supabase functions download chat --use-api --project-ref "$PROJECT_REF"
```

```bash
supabase db query --remote="$PROJECT_REF" --read-only "select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('match_cars', 'match_policy_chunks')"
```

## 1. Pre-flight checks (read-only)

Run from the repository root on the release commit. These need a token or
database password with database access: the CLI creates a temporary login
role, which a read-only token is not allowed to do.

```bash
supabase link --project-ref "$PROJECT_REF"
```

```bash
supabase migration list --linked
```

Production has never had CLI migration history: everything up to now was
applied in the SQL editor. So the first listing shows **every** local
migration as pending, including `20261203000000_delete_my_account`, which
is already applied in production. Record it as applied (this writes only to
`supabase_migrations.schema_migrations`):

```bash
supabase migration repair 20261203000000 --status applied --linked
```

```bash
supabase migration list --linked
```

```bash
supabase db push --dry-run --linked
```

Go on only if the dry run lists exactly these four, and nothing else:

- `20261203120000_match_cars_and_policy_chunks.sql`
- `20261203130000_chat_rate_limits.sql`
- `20261203140000_booking_rules.sql`
- `20261203150000_hybrid_retrieval.sql` (needs `ilike_contains_pattern`
  from `20261203120000`, so they go in the same push)

`20261203140000` stops by itself if two confirmed bookings share a car and
date (none do today). Its tests run against an empty scratch Postgres, never
the project:

```bash
createdb bookings_test && psql -v ON_ERROR_STOP=1 -d bookings_test -f supabase/tests/bookings_security.sql
```

Also confirm the secrets exist (names only):

```bash
supabase secrets list --project-ref "$PROJECT_REF"
```

Needed: `OPENROUTER_API_KEY`, `CHAT_MODEL`, `EMBEDDING_MODEL`, and the
built-in `SUPABASE_URL` with `SUPABASE_SECRET_KEYS` or
`SUPABASE_SERVICE_ROLE_KEY`.

Set a monthly credit limit on the OpenRouter key in the OpenRouter
dashboard: a hard stop on spend that doesn't depend on this code.

## 2. Apply the migrations

```bash
supabase db push --linked
```

Check (read-only): the original functions are untouched and the new ones
exist.

```bash
supabase db query --remote="$PROJECT_REF" --read-only "select p.oid::regprocedure, has_function_privilege('anon', p.oid, 'execute') as anon from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('match_cars', 'match_policy_chunks', 'chat_rate_limit_hit', 'ilike_contains_pattern', 'match_cars_hybrid', 'match_policy_chunks_hybrid', 'any_word_tsquery') order by 1"
```

Expected: two `match_cars` (the original with `anon = t`, the new one with
`anon = f`), `match_policy_chunks` (`anon = t`, unchanged), and every new
function with `anon = f`: `chat_rate_limit_hit`, `ilike_contains_pattern`,
`match_cars_hybrid`, `match_policy_chunks_hybrid` and `any_word_tsquery`.
Rizz v4 should still answer in the app.

```bash
supabase db query --remote="$PROJECT_REF" --read-only "select tgname from pg_trigger where tgrelid = 'public.bookings'::regclass and not tgisinternal; select has_function_privilege('anon', 'public.test_drive_availability(text, date, text, uuid)', 'execute') as anon, has_function_privilege('authenticated', 'public.test_drive_availability(text, date, text, uuid)', 'execute') as signed_in"
```

Expected: `bookings_enforce_rules`; `anon = f`, `signed_in = t`.

## 3. Deploy the function

```bash
supabase functions deploy chat --project-ref "$PROJECT_REF"
```

```bash
supabase functions list --project-ref "$PROJECT_REF"
```

`chat` should be one version higher, with `VERIFY_JWT` false.

Smoke test in the app, as a guest and signed in:

- "Who are you?" gets an answer and no cards.
- "Show me SUVs under 15 lakh" gets cards.
- "Can I test drive the <a car from the cards>?" gets that car's card.
- "Do I need RTO Forms 29 and 30 to trade in my car?" says yes and cites
  `trade_in.md · 2. Inspection & Valuation Process`.
- "Do you give a free car wash with every service?" says the policies don't
  cover it, with no source chip.
- "My budget is around ₹10 lakh and I want a pink sedan." (if no pink sedan
  is in stock within ₹10 lakh) shows no cards, says so, and offers four
  buttons. "Other colours are fine" keeps the budget and sedan, asks how the
  car will be used (four buttons), then fuel, mileage and so on, and shows
  cars only once those are answered.
- "Just show me some SUVs under ₹15 lakh" shows SUVs within ₹15 lakh at once.

More checks: "Manual testing in the app" in `docs/RAG_EVALUATION.md`.

After step 4, with a test account that has a booking:

- As a guest, "I want to reschedule my test drive" shows the sign-in form in
  the chat. A wrong password says "Incorrect email or password" and clears
  the field.
- Signed in: the booking is listed, a new date can be checked and
  confirmed, and My bookings shows the new date.
- "Cancel my test drive" asks for confirmation, then shows it cancelled.
- Another account never sees that booking.

Function logs (Dashboard, Edge Functions, `chat`, Logs) should show
`search_cars` / `search_policies` lines (`search_policies` with mode
`hybrid`), a `discovery` line per buying turn, and no `rate_limit_error`,
`profile_error` or `inventory_error`.

Discovery adds no migration and no secret. Each typed message in a buying
conversation makes one extra small OpenRouter call (`update_buyer_profile`,
at most 600 tokens out); tapped quick replies make none. The gate reads the
available cars once per buying turn (one `public.cars` query).

## 4. Release the app

Merge the release branch into `main`; Vercel deploys it.

## Rollback

Each step can be undone on its own, newest first.

**App:** revert the merge commit on `main`. The previous app works with
either function version.

**Function:** redeploy the v4 backup. v4 uses only the original
`match_cars` and `match_policy_chunks`, which the migrations leave in place,
so the database doesn't need rolling back for this.

```bash
mkdir -p /tmp/chat-v4/supabase/functions/chat
```

```bash
cp ~/tricity-backups/chat-v4/supabase/functions/chat/index.ts /tmp/chat-v4/supabase/functions/chat/index.ts
```

```bash
supabase functions deploy chat --no-verify-jwt --project-ref "$PROJECT_REF" --workdir /tmp/chat-v4
```

**Database** (only after the app and function are rolled back; they need
these). Hybrid search:

```sql
begin;
drop function if exists public.match_policy_chunks_hybrid(
  text, extensions.vector, integer, integer, integer
);
drop function if exists public.match_cars_hybrid(
  text, extensions.vector, integer, text, text, text, text, text, text, integer, numeric, text,
  text, integer, integer
);
drop index if exists public.policy_chunks_fts_idx;
drop function if exists public.any_word_tsquery(text);
commit;
```

Booking rules:

```sql
begin;
drop trigger if exists bookings_enforce_rules on public.bookings;
drop function if exists public.bookings_enforce_rules();
drop function if exists public.test_drive_availability(text, date, text, uuid);
drop function if exists public.booking_check_slot(text, date, text);
drop index if exists public.bookings_one_confirmed_per_car_day;
drop index if exists public.bookings_user_id_idx;
commit;
```

`customer_phone` deliberately stays optional after a rollback: bookings made
since the release have no phone number, so `NOT NULL` can't come back.

Router and rate limits:

```sql
begin;
drop function if exists public.chat_rate_limit_hit(jsonb);
drop table if exists public.chat_rate_limits;
drop function if exists public.match_cars(
  extensions.vector, integer, text, text, text, text, text, text, integer, numeric, text, text
);
drop function if exists public.ilike_contains_pattern(text);
commit;
```

Then mark the migrations you rolled back as reverted:

```bash
supabase migration repair 20261203120000 20261203130000 20261203140000 20261203150000 --status reverted --linked
```

## Later clean-up (separate release, once v5 has run cleanly)

v5 calls only `match_cars_hybrid` and `match_policy_chunks_hybrid`, with
the service role. The original `match_cars` overload and the anon /
authenticated grants on `match_policy_chunks` are then unused; remove them
in a new migration so the public API key can no longer call them (the new
`match_cars` overload and `match_policy_chunks` itself stay: the retrieval
evaluation uses them as its "before" baseline):

```sql
drop function if exists public.match_cars(
  extensions.vector, text, text, text, text, integer, integer, text, integer
);
revoke execute on function public.match_policy_chunks(extensions.vector, integer)
  from public, anon, authenticated;
```
