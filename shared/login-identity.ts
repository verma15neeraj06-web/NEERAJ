// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — what a login may be identified by.
//
// Every login in this application (consumer, administrator, password recovery)
// identifies the account by ONE thing: the email address that account was
// registered with here. Not the wallet ID, not the mobile number, not a
// username. This module is the single expression of that rule, used by the
// login forms and by the server procedure that actually authenticates, so a
// caller that skips the form gets the same refusal the form shows.
//
// The address is normalised (trimmed, lower-cased) before it is compared, so
// the registered address always works however it was typed — the stored value
// is lower-cased at registration, and a login that did not normalise would
// refuse "Neeraj@Example.com" for an account registered as
// "neeraj@example.com".
// ─────────────────────────────────────────────────────────────────────────────

/** The one sentence every login surface repeats about what to type. */
export const LOGIN_EMAIL_HINT = "Use the email address you registered with in this application.";

/** Trim and lower-case — the form the `users.email` column is stored in. */
export function normalizeEmail(value: string): string {
  return String(value ?? "").trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** True when the value is shaped like an email address. */
export function isEmailAddress(value: string): boolean {
  return EMAIL_RE.test(normalizeEmail(value));
}

/** GCC-CC-SS-00000-00000 (§2.1) — a wallet ID, which is not a login. */
const WALLET_ID_RE = /^GCC-[A-Z]{2}-[A-Z0-9]{2}-\d{5}-\d{5}$/i;

/** A phone number: digits with optional +, spaces, dashes or brackets. */
const PHONE_RE = /^\+?[\d\s()-]{7,}$/;

export type LoginIdentityProblem = {
  code: "empty" | "wallet_id" | "mobile" | "not_email";
  message: string;
};

/**
 * Why this value cannot identify an account, or `null` when it can.
 *
 * The messages name the mistake rather than saying "invalid" — someone who
 * pastes their wallet ID or their mobile number is told which one it is and
 * what to use instead, which is the whole point of the rule.
 */
export function loginIdentityProblem(value: string): LoginIdentityProblem | null {
  const v = String(value ?? "").trim();
  if (!v) {
    return { code: "empty", message: `Enter the email address you registered with. ${LOGIN_EMAIL_HINT}` };
  }
  if (WALLET_ID_RE.test(v)) {
    return {
      code: "wallet_id",
      message: `That is a wallet ID, not a login. ${LOGIN_EMAIL_HINT}`,
    };
  }
  if (PHONE_RE.test(v)) {
    return {
      code: "mobile",
      message: `That is a mobile number, not a login. ${LOGIN_EMAIL_HINT}`,
    };
  }
  if (!isEmailAddress(v)) {
    return {
      code: "not_email",
      message: `That is not a valid email address. ${LOGIN_EMAIL_HINT}`,
    };
  }
  return null;
}

/** True when the value may be used to identify an account. */
export function isLoginEmail(value: string): boolean {
  return loginIdentityProblem(value) === null;
}
