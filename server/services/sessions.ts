// ─────────────────────────────────────────────────────────────────────────────
// Revocable sessions.
//
// The session cookie is a signed 30-day JWT held in `_core/auth`. That module
// owns the cookie and the signature; it cannot be edited (it is `_core`), and
// its `getSession` has no notion of revocation. So revocation is enforced one
// step up the stack, in the tRPC context: this module answers "was this token
// issued before the user last asked for every session to be killed?", and the
// context turns a "yes" into an anonymous request.
//
// The comparison is on the token's `iat` claim (issued-at, whole seconds) against
// `session_epochs.valid_after`. A sign-out-everywhere writes `valid_after = now`
// and the caller's replacement cookie is minted a moment later with a later
// `iat`, so the person who pressed the button stays signed in on the device they
// pressed it from and every other device is logged out.
//
// `iat` is second-granular, so the replacement token is issued at least one
// second after the epoch — otherwise a token minted in the same second would
// compare equal and be refused along with the rest.
// ─────────────────────────────────────────────────────────────────────────────
import { and, asc, eq, gt } from "drizzle-orm";
import * as s from "../../drizzle/schema";

// `_core/db` reads DATABASE_URL at module load, and routers.ts is imported by
// unit tests that mock the database and have no such variable. Importing it
// lazily keeps this module importable in those tests; the handle is resolved on
// first use, which is always inside a real request.
async function database() {
  const { db } = await import("../_core/db");
  return db;
}

/** The verification claims this module needs off a decoded session token. */
export type SessionClock = {
  /** JWT `iat`, in seconds since the epoch. */
  issuedAt: number | null;
};

/**
 * True when this token predates the user's last "sign out everywhere".
 *
 * A user with no epoch row has never revoked, so nothing is stale. A token with
 * no readable `iat` is treated as stale: it cannot be shown to post-date the
 * revocation, and refusing it is the safe direction.
 */
export async function sessionIsRevoked(userId: string, token: SessionClock): Promise<boolean> {
  const db = await database();
  const [row] = await db
    .select({ validAfter: s.sessionEpochs.validAfter })
    .from(s.sessionEpochs)
    .where(eq(s.sessionEpochs.userId, userId))
    .limit(1);
  if (!row) return false;
  if (token.issuedAt == null) return true;
  // Both sides in whole seconds: `iat` is truncated to the second by the JWT
  // spec, so a sub-second `valid_after` must round the same way or a token
  // issued in the same second as the revocation reads as older than it is.
  const validAfterSec = Math.floor(row.validAfter.getTime() / 1000);
  return token.issuedAt <= validAfterSec;
}

/**
 * Kills every session token this user already holds, and returns the instant the
 * replacement cookie must be minted after.
 *
 * `validAfter` is deliberately "now" rather than "now + 1s": the next token is
 * issued by the caller, and the caller decides how it waits. Returning the
 * instant keeps that decision where the cookie is written.
 */
export async function revokeAllSessions(userId: string, now: Date = new Date()): Promise<Date> {
  const db = await database();
  const [row] = await db
    .insert(s.sessionEpochs)
    .values({ userId, validAfter: now, updatedAt: now })
    .onConflictDoUpdate({
      target: s.sessionEpochs.userId,
      set: { validAfter: now, updatedAt: now },
    })
    .returning({ validAfter: s.sessionEpochs.validAfter });
  return row?.validAfter ?? now;
}

/**
 * The instant at which a replacement session may be minted without being caught
 * by the revocation just written — one whole second after it, so the new token's
 * `iat` is strictly greater than `valid_after` even at second granularity.
 */
export function replacementSessionNotBefore(revokedAt: Date): number {
  return Math.floor(revokedAt.getTime() / 1000) * 1000 + 1000;
}

/** True once the wall clock has reached `t` (ms). */
export function hasReached(t: number, now: number = Date.now()): boolean {
  return now >= t;
}

// ─────────────────────────────────────────────────────────────────────────────
// Locked-out accounts: the administrator's view of the login throttle.
//
// The throttle itself lives in `server/db.ts` (`auth_attempts`, one row per
// email+IP pair). This read answers the question the console needs — which
// accounts are locked right now — with the account's own email and name where
// one exists, so a row is a person and not a bare address string.
// ─────────────────────────────────────────────────────────────────────────────
export type LockedAccount = {
  id: string;
  email: string;
  ip: string;
  failCount: number;
  lockedUntil: Date;
  /** Whole minutes left on the lockout, at least 1. */
  minutesLeft: number;
  /** The account this address belongs to, when one exists. */
  accountName: string | null;
  accountRole: string | null;
  /** False when the address has no account — a spray against a typo or an ex-user. */
  hasAccount: boolean;
};

/** Every lockout still in force, soonest to expire first. */
export async function listLockedAccounts(now: Date = new Date()): Promise<LockedAccount[]> {
  const db = await database();
  const rows = await db
    .select({
      id: s.authAttempts.id,
      email: s.authAttempts.email,
      ip: s.authAttempts.ip,
      failCount: s.authAttempts.failCount,
      lockedUntil: s.authAttempts.lockedUntil,
      accountName: s.users.name,
      accountRole: s.users.role,
      accountId: s.users.id,
    })
    .from(s.authAttempts)
    .leftJoin(s.users, eq(s.users.email, s.authAttempts.email))
    .where(and(gt(s.authAttempts.lockedUntil, now)))
    .orderBy(asc(s.authAttempts.lockedUntil));

  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    ip: r.ip,
    failCount: r.failCount,
    lockedUntil: r.lockedUntil as Date,
    minutesLeft: Math.max(1, Math.ceil(((r.lockedUntil as Date).getTime() - now.getTime()) / 60_000)),
    accountName: r.accountName ?? null,
    accountRole: r.accountRole ?? null,
    hasAccount: r.accountId != null,
  }));
}

/**
 * Lifts a lockout early: deletes the failure record, which is what a successful
 * sign-in would do. The administrator uses this when a real person is locked out
 * of their own account and cannot wait for the cooldown.
 */
export async function clearLockout(id: string): Promise<{ cleared: boolean }> {
  const db = await database();
  const deleted = await db.delete(s.authAttempts).where(eq(s.authAttempts.id, id)).returning({
    id: s.authAttempts.id,
  });
  return { cleared: deleted.length > 0 };
}
