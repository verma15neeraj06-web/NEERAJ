// ─────────────────────────────────────────────────────────────────────────────
// Per-IP request throttle for the two endpoints an anonymous caller can use to
// make the app do work on their behalf: sign-up (bcrypt hashing per request)
// and the password-reset request (a row per call, plus an admin queue entry).
//
// What this is: a sliding window held in this process's memory. What it is not:
// a distributed limiter. A restart clears it and a second instance would hold
// its own counter — so it raises the cost of a spray from one address rather
// than capping it globally. That is the honest description, and it is why the
// login lockout is stored in the database instead (that one must survive a
// restart, because it guards credentials).
//
// The key is the caller's IP, so the limit is per address across every account:
// one address cannot create an unbounded number of accounts, whichever emails
// it uses.
// ─────────────────────────────────────────────────────────────────────────────

export const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
/** New accounts one address may create in the window. */
export const SIGNUP_LIMIT = 10;
/** Login attempts one address may attempt in the window (in addition to DB lockout). */
export const LOGIN_IP_LIMIT = 30;
/** Reset requests one address may file in the window. */
export const RESET_REQUEST_LIMIT = 10;
/** Admin claim/register attempts one address may make in the window. */
export const ADMIN_CLAIM_LIMIT = 10;

/** Above this many keys, expired buckets are swept so memory cannot grow free. */
const MAX_KEYS = 10_000;

const buckets = new Map<string, number[]>();

export type RateDecision =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterMs: number; retryAfterMinutes: number };

/**
 * Counts one request against `key`. Records the hit when allowed, so call this
 * exactly once per request, before the work it protects.
 */
export function limitRequest(
  key: string,
  max: number,
  windowMs: number = RATE_WINDOW_MS,
  now: number = Date.now(),
): RateDecision {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (hits.length >= max) {
    buckets.set(key, hits);
    const retryAfterMs = Math.max(0, hits[0] + windowMs - now);
    return {
      ok: false,
      retryAfterMs,
      // At least 1: "try again in 0 minutes" reads as a bug to a person.
      retryAfterMinutes: Math.max(1, Math.ceil(retryAfterMs / 60_000)),
    };
  }

  hits.push(now);
  buckets.set(key, hits);

  if (buckets.size > MAX_KEYS) sweep(now, windowMs);
  return { ok: true, remaining: max - hits.length };
}

/** Drops buckets whose every hit has aged out. */
function sweep(now: number, windowMs: number): void {
  const cutoff = now - windowMs;
  for (const [key, hits] of buckets) {
    if (hits.length === 0 || hits[hits.length - 1] <= cutoff) buckets.delete(key);
  }
}

/** Test seam: forget every counter. */
export function resetRateLimits(): void {
  buckets.clear();
}

/** How many keys are being tracked (test seam / diagnostics). */
export function rateLimitKeyCount(): number {
  return buckets.size;
}
