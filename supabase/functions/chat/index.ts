/**
 * Supabase Edge Function `chat` (Rizz). Deploy:
 *   supabase secrets set OPENROUTER_API_KEY=... CHAT_MODEL=openai/gpt-5.6-luna \
 *     EMBEDDING_MODEL=openai/text-embedding-3-small
 *   supabase functions deploy chat --no-verify-jwt
 * (`--no-verify-jwt` because guests call it with the sb_publishable_ key,
 * which is not a JWT. The function itself only reads inventory and policies.)
 *
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
 */
import {createClient} from 'npm:@supabase/supabase-js@2';
import {createSupabaseStore, type SupabaseLike} from './db.ts';
import {answerChat, BadRequestError} from './handler.ts';
import {createOpenRouter, DEFAULT_CHAT_MODEL, DEFAULT_EMBEDDING_MODEL} from './openrouter.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const required = (name: string) => {
  const value = env(name);
  if (!value) throw new Error(`Missing secret ${name}`);
  return value;
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {...CORS_HEADERS, 'Content-Type': 'application/json'},
  });

// Service role: the RPCs are only executable by service_role (see the migration).
const supabase = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: {persistSession: false, autoRefreshToken: false},
});
const openRouter = createOpenRouter({
  apiKey: required('OPENROUTER_API_KEY'),
  chatModel: env('CHAT_MODEL') ?? DEFAULT_CHAT_MODEL,
  embeddingModel: env('EMBEDDING_MODEL') ?? DEFAULT_EMBEDDING_MODEL,
  appUrl: env('APP_URL'),
});
const store = createSupabaseStore(supabase as unknown as SupabaseLike);

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', {headers: CORS_HEADERS});
  if (request.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({error: 'Expected a JSON body'}, 400);
  }

  try {
    const response = await answerChat(body, {
      complete: openRouter.complete,
      embed: openRouter.embed,
      store,
      log: (event) => console.log(JSON.stringify({fn: 'chat', ...event})),
    });
    return json(response);
  } catch (error) {
    if (error instanceof BadRequestError) return json({error: error.message}, 400);
    console.error(
      JSON.stringify({fn: 'chat', error: error instanceof Error ? error.message : String(error)}),
    );
    return json({error: 'Rizz could not answer right now.'}, 502);
  }
});
