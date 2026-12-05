/**
 * Supabase Edge Function `chat` (Rizz). Deploy:
 *   supabase secrets set OPENROUTER_API_KEY=... CHAT_MODEL=openai/gpt-5.6-luna \
 *     EMBEDDING_MODEL=openai/text-embedding-3-small
 *   supabase functions deploy chat
 * supabase/config.toml keeps `verify_jwt = false`: guests call this with the
 * sb_publishable_ key, which is not a JWT. So the function protects itself:
 * size limits, signed-in callers verified with Supabase Auth, and per-caller
 * plus global rate limits before any OpenRouter call (see rateLimit.ts).
 * It only reads inventory and policies; bookings go through the app.
 *
 * Optional secrets: CHAT_LIMIT_PER_MINUTE / _PER_HOUR / _PER_DAY,
 * CHAT_LIMIT_GLOBAL_PER_DAY, ALLOWED_ORIGIN, APP_URL.
 */
import {createClient} from 'npm:@supabase/supabase-js@2';
import {createRateLimitStore, createSupabaseStore, type SupabaseLike} from './db.ts';
import {answerChat, BadRequestError, createProfileExtractor} from './handler.ts';
import {createOpenRouter, DEFAULT_CHAT_MODEL, DEFAULT_EMBEDDING_MODEL} from './openrouter.ts';
import {
  bearerToken,
  clientIp,
  hashIp,
  limitsFromEnv,
  looksLikeUserJwt,
  RateLimitError,
  rateLimitRules,
  verdictFrom,
  type RateLimitVerdict,
} from './rateLimit.ts';

/** Larger bodies are refused before parsing (the app sends ~16 short turns). */
const MAX_BODY_BYTES = 64 * 1024;

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const required = (name: string) => {
  const value = env(name);
  if (!value) throw new Error(`Missing secret ${name}`);
  return value;
};

/** The new secret key when the project has one, else the legacy service_role key. */
function adminKey(): string {
  const keys = env('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, unknown>;
      const key = parsed.default ?? Object.values(parsed)[0];
      if (typeof key === 'string' && key) return key;
    } catch {
      // fall back to the legacy key
    }
  }
  return env('SUPABASE_SECRET_KEY') ?? required('SUPABASE_SERVICE_ROLE_KEY');
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {...CORS_HEADERS, 'Content-Type': 'application/json', ...headers},
  });

const log = (event: Record<string, unknown>) => console.log(JSON.stringify({fn: 'chat', ...event}));

const ADMIN_KEY = adminKey();
// The RPCs are only executable by service_role (see the migrations).
const supabase = createClient(required('SUPABASE_URL'), ADMIN_KEY, {
  auth: {persistSession: false, autoRefreshToken: false},
});
const openRouter = createOpenRouter({
  apiKey: required('OPENROUTER_API_KEY'),
  chatModel: env('CHAT_MODEL') ?? DEFAULT_CHAT_MODEL,
  embeddingModel: env('EMBEDDING_MODEL') ?? DEFAULT_EMBEDDING_MODEL,
  appUrl: env('APP_URL'),
});
const store = createSupabaseStore(supabase as unknown as SupabaseLike);
const rateLimitStore = createRateLimitStore(supabase as unknown as SupabaseLike);
const limits = limitsFromEnv(env);
const extractProfile = createProfileExtractor(openRouter.complete);

/** A verified user id for signed-in callers, otherwise a hashed client IP. */
async function callerKey(request: Request): Promise<string> {
  const token = bearerToken(request.headers.get('authorization'));
  if (looksLikeUserJwt(token)) {
    const {data} = await supabase.auth.getUser(token);
    if (data.user?.id) return `user:${data.user.id}`;
  }
  return `ip:${await hashIp(clientIp(request.headers), ADMIN_KEY)}`;
}

/** Counts the turn. If the counter itself fails, the turn is allowed and logged. */
async function checkRateLimit(request: Request): Promise<RateLimitVerdict> {
  try {
    const verdict = verdictFrom(
      await rateLimitStore.hit(rateLimitRules(await callerKey(request), limits)),
    );
    if (!verdict.allowed) log({rate_limited: true, retry_after: verdict.retryAfterSeconds});
    return verdict;
  } catch (error) {
    log({rate_limit_error: error instanceof Error ? error.message : String(error)});
    return {allowed: true};
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', {headers: CORS_HEADERS});
  if (request.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return json({error: 'Request too large'}, 413);
  }
  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
      return json({error: 'Request too large'}, 413);
    }
    body = JSON.parse(text);
  } catch {
    return json({error: 'Expected a JSON body'}, 400);
  }

  try {
    const response = await answerChat(body, {
      complete: openRouter.complete,
      embed: openRouter.embed,
      store,
      checkRateLimit: () => checkRateLimit(request),
      extractProfile,
      log,
    });
    return json(response);
  } catch (error) {
    if (error instanceof BadRequestError) return json({error: error.message}, 400);
    if (error instanceof RateLimitError) {
      return json({error: 'Too many requests. Please try again shortly.'}, 429, {
        'Retry-After': String(error.retryAfterSeconds),
      });
    }
    console.error(
      JSON.stringify({fn: 'chat', error: error instanceof Error ? error.message : String(error)}),
    );
    return json({error: 'Rizz could not answer right now.'}, 502);
  }
});
