/**
 * Abuse protection for the chat function. Gateway JWT verification is off
 * (guests use the publishable key), so the function limits every caller
 * itself before any OpenRouter call:
 *
 * - per caller: a signed-in user's verified id, otherwise a keyed hash of the
 *   client IP (raw IPs are never stored);
 * - globally: a daily cap on all chat turns, the backstop for OpenRouter spend.
 *
 * Counters live in `public.chat_rate_limits` behind the
 * `chat_rate_limit_hit` RPC (fixed windows, service role only). No Deno or
 * npm imports here, so this runs under Node's test runner too.
 */

export interface RateLimits {
  perMinute: number;
  perHour: number;
  perDay: number;
  globalPerDay: number;
}

export const DEFAULT_RATE_LIMITS: RateLimits = {
  perMinute: 8,
  perHour: 60,
  perDay: 200,
  globalPerDay: 3000,
};

export interface RateLimitRule {
  key: string;
  window_seconds: number;
  max_hits: number;
}

/** One row per rule the RPC counted (it stops at the first exceeded rule). */
export interface RateLimitHit {
  key: string;
  hits: number;
  max_hits: number;
  retry_after_seconds: number;
}

export type RateLimitVerdict = {allowed: true} | {allowed: false; retryAfterSeconds: number};

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super('Rate limit exceeded');
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Limits from secrets (CHAT_LIMIT_PER_MINUTE, ...), falling back to the defaults. */
export function limitsFromEnv(get: (name: string) => string | undefined): RateLimits {
  const read = (name: string, fallback: number) => {
    const value = Number(get(name));
    return Number.isInteger(value) && value > 0 ? value : fallback;
  };
  return {
    perMinute: read('CHAT_LIMIT_PER_MINUTE', DEFAULT_RATE_LIMITS.perMinute),
    perHour: read('CHAT_LIMIT_PER_HOUR', DEFAULT_RATE_LIMITS.perHour),
    perDay: read('CHAT_LIMIT_PER_DAY', DEFAULT_RATE_LIMITS.perDay),
    globalPerDay: read('CHAT_LIMIT_GLOBAL_PER_DAY', DEFAULT_RATE_LIMITS.globalPerDay),
  };
}

/**
 * Caller rules first, the global cap last: the RPC stops counting at the
 * first exceeded rule, so a blocked caller doesn't use up the global budget.
 */
export function rateLimitRules(caller: string, limits: RateLimits): RateLimitRule[] {
  return [
    {key: `chat:${caller}:minute`, window_seconds: 60, max_hits: limits.perMinute},
    {key: `chat:${caller}:hour`, window_seconds: 3600, max_hits: limits.perHour},
    {key: `chat:${caller}:day`, window_seconds: 86_400, max_hits: limits.perDay},
    {key: 'chat:global:day', window_seconds: 86_400, max_hits: limits.globalPerDay},
  ];
}

export function verdictFrom(hits: readonly RateLimitHit[]): RateLimitVerdict {
  const exceeded = hits.find((hit) => hit.hits > hit.max_hits);
  return exceeded
    ? {allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(exceeded.retry_after_seconds))}
    : {allowed: true};
}

/** The bearer token from an Authorization header, or null. */
export function bearerToken(authorization: string | null): string | null {
  const match = authorization?.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

/** A user access token is a three-part JWT; the sb_publishable_ / sb_secret_ keys are not. */
export function looksLikeUserJwt(token: string | null): token is string {
  return Boolean(token && !token.startsWith('sb_') && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token));
}

/** The client IP as the platform reports it ("unknown" when absent). */
export function clientIp(headers: {get(name: string): string | null}): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (
    headers.get('cf-connecting-ip')?.trim() ||
    forwarded ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

/** HMAC-SHA-256 of the IP, so counters never hold a raw (personal) IP address. */
export async function hashIp(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    {name: 'HMAC', hash: 'SHA-256'},
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(ip)));
  return Array.from(signature.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
