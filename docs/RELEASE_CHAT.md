# Release: chat function v5 (Rizz query router + rate limits)

What ships:

| Part     | Change                                                                                                                       | Reversible by                                 |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Database | `20261203120000`: new `match_cars` overload. `20261203130000`: `chat_rate_limits` + `chat_rate_limit_hit`. Additive only.    | Rollback SQL below (tested)                   |
| Function | `chat` v5: router, consultative prompt, rate limits, read-only tools. `verify_jwt = false` pinned in `supabase/config.toml`. | Redeploy the v4 backup                        |
| App      | 16 messages of history, "cars shown" notes. Works with v4 and v5.                                                            | Revert the merge on `main` (Vercel redeploys) |

**Behaviour change:** Rizz no longer books, reschedules or cancels test drives
in chat. A test-drive request shows the car's card; its **Book Test Drive**
button opens the app's booking sheet (signed-in users, row-level security).

Order matters: **database, then function, then app.** The migrations only
add things, so the live v4 function keeps working after step 2; v5 needs
them in place before step 3.

```bash
export PROJECT_REF=<project ref>
```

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

Go on only if the dry run lists exactly these two, and nothing else:

- `20261203120000_match_cars_and_policy_chunks.sql`
- `20261203130000_chat_rate_limits.sql`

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
supabase db query --remote="$PROJECT_REF" --read-only "select p.oid::regprocedure, has_function_privilege('anon', p.oid, 'execute') as anon from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('match_cars', 'match_policy_chunks', 'chat_rate_limit_hit', 'ilike_contains_pattern') order by 1"
```

Expected: two `match_cars` (the original with `anon = t`, the new one with
`anon = f`), `match_policy_chunks` (`anon = t`, unchanged), and the two new
helpers (`anon = f`). Rizz v4 should still answer in the app.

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

Function logs (Dashboard, Edge Functions, `chat`, Logs) should show
`search_cars` / `search_policies` lines and no `rate_limit_error`.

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

**Database** (only after the function is back on v4; v5 needs these):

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

Then mark the two migrations as reverted:

```bash
supabase migration repair 20261203120000 20261203130000 --status reverted --linked
```

## Later clean-up (separate release, once v5 has run cleanly)

v5 calls only the new `match_cars` overload, with the service role. The
original overload and the anon / authenticated grants on
`match_policy_chunks` are then unused; remove them in a new migration so the
public API key can no longer call them:

```sql
drop function if exists public.match_cars(
  extensions.vector, text, text, text, text, integer, integer, text, integer
);
revoke execute on function public.match_policy_chunks(extensions.vector, integer)
  from public, anon, authenticated;
```
