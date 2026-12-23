// ──────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the plantation scheme rate.
//
// The scheme pays 4 GCC per day. That is the default, and it is a SETTING: the
// administrator can change the scheme rate, and a consumer can set their own
// rate for their own account.
//
// The one rule that matters is the asymmetry between the two:
//
//   • the ADMINISTRATOR may set any rate, up or down;
//   • a CONSUMER may only set their rate DOWNWARD (including 0, to opt out).
//
// A rate a consumer could raise is a rate a consumer could mint money with, so
// the ceiling for a consumer is the scheme rate and nothing above it. This is
// enforced in the db layer as well as in the form — a form is a convenience, not
// a boundary.
//
// Everything here is pure: no database, no clock, no I/O. The accrual in
// `server/db.ts` and the two forms both read these functions, so the number a
// consumer sees and the number the server credits cannot drift apart.
// ──────────────────────────────────────────────────────────────────────────────

/** The scheme's plantation rate, in GCC per day, when nothing overrides it. */
export const DEFAULT_DAILY_PLANTATION = 4;

/** Days in the month the monthly figure is quoted against (daily × 30). */
export const PLANTATION_DAYS_PER_MONTH = 30;

/** The most a consumer may set their own rate to, in GCC per day. */
export const CONSUMER_MAX_DAILY_PLANTATION = 1000;

/** The most the administrator may set the scheme rate to, in GCC per day. */
export const ADMIN_MAX_DAILY_PLANTATION = 100000;

export type PlantationRateInput = {
  /** The scheme rate from the policy row, in GCC per day. */
  schemeDaily: number;
  /** This account's own rate, or null/undefined to use the scheme rate. */
  overrideDaily?: number | null;
};

/**
 * The rate that actually applies to one account, in GCC per day.
 *
 * An override of 0 is a real value — it means "this account has opted out" — so
 * it must not be treated as "no override". Only null/undefined falls back to the
 * scheme rate, which is why this checks for nullish rather than falsy.
 */
export function effectiveDailyRate(input: PlantationRateInput): number {
  const scheme = sanitizeRate(input.schemeDaily, DEFAULT_DAILY_PLANTATION);
  if (input.overrideDaily === null || input.overrideDaily === undefined) return scheme;
  return sanitizeRate(input.overrideDaily, scheme);
}

/** The monthly figure a page quotes, derived from the daily rate. */
export function monthlyFromDaily(daily: number): number {
  return round4(sanitizeRate(daily, 0) * PLANTATION_DAYS_PER_MONTH);
}

/** The yearly figure, derived from the daily rate. */
export function yearlyFromDaily(daily: number): number {
  return round4(sanitizeRate(daily, 0) * 365);
}

/**
 * What one account has earned over a whole number of elapsed days.
 *
 * Plantation accrues in whole days, the way living support accrues in whole
 * hours: a part-day is not credited, it is carried until the next whole day.
 */
export function plantationForDays(daily: number, days: number): number {
  const d = Math.floor(days);
  if (!Number.isFinite(d) || d <= 0) return 0;
  return round4(sanitizeRate(daily, 0) * d);
}

export type RateProblem = { message: string };

/**
 * The rule for a CONSUMER setting their own rate. Returns null when the value is
 * allowed, or the reason it is not.
 *
 * The ceiling is the scheme rate: a consumer may lower their rate or set it to
 * zero, never raise it above what the scheme pays.
 */
export function consumerRateProblem(value: number, schemeDaily: number): RateProblem | null {
  if (!Number.isFinite(value)) return { message: "Enter a number of GCC per day." };
  if (value < 0) return { message: "A daily rate cannot be negative." };
  if (value > CONSUMER_MAX_DAILY_PLANTATION) {
    return { message: `A daily rate cannot be more than ${CONSUMER_MAX_DAILY_PLANTATION} GCC.` };
  }
  const scheme = sanitizeRate(schemeDaily, DEFAULT_DAILY_PLANTATION);
  if (value > scheme) {
    return {
      message: `You can lower your plantation rate, but not raise it above the scheme rate of ${scheme} GCC a day. Ask the administrator to change the scheme rate.`,
    };
  }
  return null;
}

/** The rule for the ADMINISTRATOR setting the scheme rate. */
export function adminRateProblem(value: number): RateProblem | null {
  if (!Number.isFinite(value)) return { message: "Enter a number of GCC per day." };
  if (value < 0) return { message: "A daily rate cannot be negative." };
  if (value > ADMIN_MAX_DAILY_PLANTATION) {
    return { message: `A daily rate cannot be more than ${ADMIN_MAX_DAILY_PLANTATION} GCC.` };
  }
  return null;
}

/** The rule for the ADMINISTRATOR setting one account's own rate. */
export function adminOverrideProblem(value: number | null): RateProblem | null {
  if (value === null) return null; // clearing the override is always allowed
  if (!Number.isFinite(value)) return { message: "Enter a number of GCC per day." };
  if (value < 0) return { message: "A daily rate cannot be negative." };
  if (value > ADMIN_MAX_DAILY_PLANTATION) {
    return { message: `A daily rate cannot be more than ${ADMIN_MAX_DAILY_PLANTATION} GCC.` };
  }
  return null;
}

/** Rounds to the 4 decimal places the money columns store. */
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** A finite, non-negative rate, or the fallback when the value is unusable. */
function sanitizeRate(n: number, fallback: number): number {
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}
