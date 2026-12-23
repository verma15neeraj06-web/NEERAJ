// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
// Global Consumer Coin (GCC). Consumer procedures are owner-scoped by ctx.user.id;
// every admin procedure goes through adminProcedure (role asserted server-side).
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { router, publicProcedure, protectedProcedure as coreProtected, middleware } from "./_core/trpc";
import { getRawWebhookBody } from "./_core/trpc-guards";
import { getCookie, setCookie } from "hono/cookie";
import { SignJWT, jwtVerify } from "jose";
import { sessionCookieOptions, requestIsSecure } from "./_core/session-cookie";
import { sessionCookieName } from "../shared/constants";
import { sessionIsRevoked, revokeAllSessions, listLockedAccounts, clearLockout } from "./services/sessions";
import {
  limitRequest,
  SIGNUP_LIMIT,
  LOGIN_IP_LIMIT,
  RESET_REQUEST_LIMIT,
} from "./services/rate-limit";
import { authProvider, readBearerToken, registerLocalUser, AuthError, EmailTakenError } from "./_core/auth";
import { compare as comparePassword, hash as hashPassword } from "bcryptjs";
import { db } from "./_core/db";
import { users, profiles } from "../drizzle/schema";
import {
  storageCommit,
  storageDeleteOwned,
  storageListByOwner,
  storagePutBuffer,
  storagePutUrl,
  storageReadBuffer,
  StorageError,
} from "./_core/storage";
import { adminAuth } from "../src/lib/firebase-admin.ts";
import * as q from "./db";
import * as dc from "./deposit-claims";
import * as g from "./gateway";
import * as fx from "./services/fx";
import * as xb from "./services/crossborder";
import * as catalogSync from "./services/catalogSync";
import { AppError } from "./db";
import { BANK_SWIFT_CODE, COUNTRIES, POSTS, SECTORS, QUALITY_PARAMETERS, TRANSFER_CHANNELS, SALARY_FREQUENCIES, CROSS_BORDER_RAILS, CRYPTO_NETWORKS } from "../shared/gcc";
import { LANGUAGES } from "../shared/languages";
import { missingStoredRegistrationFields, normalizeBloodGroup } from "../shared/registration";
import { monthlyFromDaily, yearlyFromDaily } from "../shared/plantation";
import { normalizeSector, sectorProblem } from "../shared/partners";
import { loginIdentityProblem, normalizeEmail } from "../shared/login-identity";
import { isGatedPath, isCoinPublishingPath, actionLabel, heldMessage, isApprovalScope, type ApprovalScope } from "../shared/approval";
import * as ap from "./approvals";
import * as rails from "./rails";
import { mailDomainFor } from "../shared/official-email";
import { checkMailRouting } from "./services/official-email";
import {
  translateStrings,
  translateStringsWithMeta,
  getTranslationCoverage,
  isSupportedLanguage,
} from "./services/translate";
import { outboundFetch } from "./_core/fetch";
import * as ce from "./consumer-export";
import * as fl from "./flights";
import * as fuel from "./fuel";
import * as hotels from "./hotels";
import * as cabs from "./cabs";
import * as groceries from "./groceries";
import * as cinemas from "./cinemas";
import * as ships from "./ships";
import * as googleServices from "./googleServices";
import * as jewelry from "./jewelry";
import * as apparel from "./apparel";
import * as cosmetics from "./cosmetics";
import * as recharges from "./recharges";
import * as electronics from "./electronics";
import * as healthcare from "./healthcare";
import * as dualRail from "./services/dualRail";
import * as teamilyBridge from "./services/teamilyBridge";

/**
 * The largest photograph this app will store, in bytes.
 *
 * The real ceiling is lower and is not this number: tRPC's body cap is 128 KB
 * (`_core/index.ts`), and base64 inflates by a third, so a request can carry
 * roughly 90 KB of image. The browser downscales to fit that before sending —
 * see `preparePhoto` in `client/src/components/gcc/PhotoUpload.tsx`. This check
 * is the server's own backstop for a caller that bypasses the form, and it is
 * deliberately generous so it never fires on a legitimate upload.
 */
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Refuse a storage key that is not one of this user's own uploads.
 *
 * A photograph key arrives from the browser, so it is a value the caller
 * controls. Without this check a member could point their profile at another
 * member's file and have that person's face printed on their own ID card — the
 * upload itself is owner-scoped, but the KEY is just a string until it is
 * checked here. `storageListByOwner` is the same index the files page reads, so
 * "owned" means the same thing in both places.
 */
async function assertOwnedUpload(userId: string, key: string): Promise<void> {
  const owned = await storageListByOwner(userId, { limit: 500 });
  if (!owned.some((f) => f.key === key)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "That photograph is not one of your uploads — please upload it again.",
    });
  }
}

/** Translate a typed business error into the tRPC code the client can act on. */
function translate(e: unknown): never {
  if (e instanceof AppError) throw new TRPCError({ code: e.code, message: e.message });
  throw e;
}

/**
 * Best-effort client IP, for THROTTLE KEYS only — never an authorization
 * decision.
 *
 * `x-forwarded-for` is a list the client can seed: a caller may send
 * `X-Forwarded-For: 1.2.3.4` and the proxy appends the real address after it.
 * Taking the FIRST hop therefore let a caller choose their own throttle key and
 * dodge the per-IP limit entirely. The address the platform proxy itself
 * observed is `x-real-ip`; failing that, the LAST hop of `x-forwarded-for` (the
 * one the nearest proxy appended); only then the socket's peer address. When
 * none exists — a bare test context — it reports "unknown" and callers that
 * throttle skip it rather than sharing one bucket between every anonymous
 * caller.
 */
function clientIp(c: unknown): string {
  const ctx = c as {
    req?: { header?: (n: string) => string | undefined };
    env?: { incoming?: { socket?: { remoteAddress?: string } } };
  };
  try {
    const real = ctx.req?.header?.("x-real-ip")?.trim();
    if (real) return real;
    const chain = ctx.req
      ?.header?.("x-forwarded-for")
      ?.split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (chain && chain.length > 0) return chain[chain.length - 1];
  } catch {
    // A context without a request object cannot name an address.
  }
  const remote = ctx.env?.incoming?.socket?.remoteAddress;
  if (remote) return remote;
  return "unknown";
}

/** True when the address is real enough to throttle on. */
function throttleable(ip: string): boolean {
  return ip !== "unknown";
}

// ── revocable sessions ───────────────────────────────────────────────────────
// `_core/auth` mints a stateless 30-day JWT and cannot be edited, so the
// "sign out everywhere" check lives here, one step up: every protected request
// re-reads the token's `iat` and refuses it if the user has revoked since. The
// cookie is still verified by `_core` (that is what put `ctx.user` here); this
// only adds the revocation question on top.
//
// `env` is read LAZILY, inside these helpers, never at module load: `_core/env`
// validates DATABASE_URL and JWT_SECRET as it loads, and routers.ts is imported
// by unit tests that mock the database and have neither variable. A top-level
// `import { env }` would throw before a single test ran.
async function authEnv() {
  const { env } = await import("./_core/env");
  return env;
}

function sessionCookie(slug: string): string {
  return sessionCookieName(slug);
}

/**
 * The caller's session token, as far as revocation is concerned.
 *
 * `present: false` means there is no cookie to judge — the request was
 * authenticated some other way (a test caller, or a future provider), and there
 * is nothing to revoke. `present: true, issuedAt: null` means a cookie exists
 * but its `iat` cannot be read, which is treated as stale: it cannot be shown to
 * post-date a revocation.
 */
async function readSessionToken(c: unknown): Promise<{ present: boolean; issuedAt: number | null }> {
  let token: string | undefined;
  let cookieName: string | null = null;
  try {
    const env = await authEnv();
    cookieName = sessionCookie(env.appSlug);
    token = getCookie(c as never, cookieName) ?? readBearerToken(c as never);
  } catch {
    return { present: false, issuedAt: null };
  }
  if (!token) return { present: false, issuedAt: null };
  try {
    const env = await authEnv();
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.jwtSecret));
    return { present: true, issuedAt: typeof payload.iat === "number" ? payload.iat : null };
  } catch {
    return { present: true, issuedAt: null };
  }
}

/**
 * §7 — THE APPROVAL GATE.
 *
 * Every mutation that reaches `protectedProcedure` (and therefore every
 * `adminProcedure` mutation, since adminProcedure builds on it) passes through
 * here BEFORE its body runs. If the change is held, this writes a
 * `change_requests` row and THROWS — the procedure body never executes, so
 * nothing in the app has changed. That is the whole point: a held change is not
 * a change that happened and was flagged, it is a change that did not happen.
 *
 * Four things it is careful about:
 *
 * 1. **No approver, no gate.** A gate that held every administrative change
 *    while nobody could approve it would lock the only administrator out of
 *    their own console. `policy.active` is false until someone is designated,
 *    and the console says so on screen rather than failing silently.
 *
 * 2. **The approver's own changes are not held.** Their act IS the permission
 *    the gate exists to require; holding it would be a self-approval loop.
 *
 * 3. **A replay is not re-gated.** When the approver approves, the stored action
 *    is executed through the real router with `approvalReplay` set. That flag is
 *    set only here, server-side, never from client input.
 *
 * 4. **Queries are never held.** Reading the console is not changing it.
 */
const approvalGate = middleware(async ({ ctx, type, path, getRawInput, next }) => {
  if (type !== "mutation") return next();
  if ((ctx as { approvalReplay?: boolean }).approvalReplay) return next();

  // The gate sits after `coreProtected`, so a user is present at runtime; the
  // type is still nullable here because the middleware's ctx is inferred from
  // the root, so narrow it explicitly rather than asserting.
  const user = ctx.user;
  if (!user) return next();

  const policy = await ap.getApprovalPolicy();
  if (!policy.active) return next();
  // §7.1 — the bank always publishes the coin. Checked BEFORE the scope and
  // approver logic, so a coin release is published at every gate scope and
  // never writes a change request. Enforced here, server-side, for every coin
  // release path — including one added later (see `isCoinPublishingPath`).
  if (isCoinPublishingPath(path)) return next();
  if (!isGatedPath(path, policy.scope)) return next();

  // The approver acting directly is the permission being asked for.
  if (policy.approverUserId && user.id === policy.approverUserId) return next();

  const label = actionLabel(path);
  // `getRawInput()` — not the middleware's `input`, which is undefined this
  // early in the chain (the gate runs BEFORE input validation). The raw input is
  // exactly what must be stored: it is what the caller sent, and it is what gets
  // replayed through the procedure's own validator on approval.
  const rawInput = await getRawInput();
  const row = await ap.createChangeRequest({
    requestedBy: user.id,
    requestedByEmail: user.email ?? null,
    path,
    input: rawInput,
  });

  throw new TRPCError({
    code: "FORBIDDEN",
    message: heldMessage(label),
    cause: { changeRequestId: row?.id ?? null, held: true },
  });
});

/**
 * protectedProcedure + the revocation check + the approval gate. A token issued
 * before the user's last "sign out everywhere" is treated as anonymous, so the
 * client is bounced to the sign-in page exactly as if the cookie had expired.
 */
const protectedProcedure = coreProtected.use(async ({ ctx, next }) => {
  const token = await readSessionToken(ctx.c);
  if (token.present && (await sessionIsRevoked(ctx.user.id, { issuedAt: token.issuedAt }))) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Your session has ended. Please sign in again." });
  }
  return next({ ctx });
}).use(approvalGate);

/** adminProcedure built on the revoking protectedProcedure, so an admin's
 *  revoked token cannot reach the console either. */
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
  return next({ ctx });
});

const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  signup: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(8),
        name: z.string().optional(),
        /** §6.10 — the referrer's code, from `?ref=` on the register page. */
        ref: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Per-IP throttle: signup runs bcrypt, so an unbounded loop from one
      // address is a cheap way to burn the server's CPU. Counted before the
      // hash, and keyed on the address rather than the email so changing the
      // email does not reset it. An address we cannot determine has no bucket
      // to share, so it is not throttled rather than being throttled as one.
      const ip = clientIp(ctx.c);
      if (throttleable(ip)) {
        const gate = limitRequest(`signup:${ip}`, SIGNUP_LIMIT);
        if (!gate.ok) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Too many accounts created from this connection. Try again in ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes === 1 ? "" : "s"}.`,
          });
        }
      }
      try {
        const user = await registerLocalUser(input.email, input.password, input.name);
        await authProvider().login(ctx.c, input.email, input.password);
        await q.ensureAccount(user.id, user.email, user.name);
        // §6.10 — the appreciation for bringing this consumer in. It runs AFTER
        // the account exists, and it can never fail the signup: a bad code, a
        // self-referral or a bank that cannot pay all leave the account created.
        // The result is returned so the page can say what actually happened
        // rather than promising a credit that was not made.
        let referral: Awaited<ReturnType<typeof q.recordReferral>> | null = null;
        if (input.ref) {
          try {
            referral = await q.recordReferral({ code: input.ref, refereeUserId: user.id });
          } catch {
            referral = { recorded: false, reason: "unknown-code" };
          }
        }
        return { ...user, referral };
      } catch (e: unknown) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
    }),

  /**
   * Every login identifies the account by the email address it was registered
   * with in this application — nothing else. The value is normalised here (the
   * `users.email` column is stored lower-cased) and a wallet ID, a mobile number
   * or any other shape is refused with a message that names the mistake, before
   * a password is compared or a failure is counted against the account.
   */
  login: publicProcedure
    .input(z.object({ email: z.string().min(1).max(200), password: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const problem = loginIdentityProblem(input.email);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem.message });
      const email = normalizeEmail(input.email);
      const ip = clientIp(ctx.c);
      if (throttleable(ip)) {
        const gate = limitRequest(`login:${ip}`, LOGIN_IP_LIMIT);
        if (!gate.ok) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Too many sign-in attempts from this connection. Try again in ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes === 1 ? "" : "s"}.`,
          });
        }
      }
      // Refuse a locked-out pair BEFORE comparing the password, so a locked
      // account cannot be probed and a spray from one IP is stopped early.
      try {
        await q.assertLoginAllowed(email, ip);
      } catch (e) {
        translate(e);
      }
      try {
        const user = await authProvider().login(ctx.c, email, input.password);
        // A good password clears the failure record for this pair.
        await q.clearLoginFailures(email, ip);
        await q.ensureAccount(user.id, user.email, user.name);
        return user;
      } catch (e) {
        if (e instanceof AuthError) {
          // Count the failure; this may lock the pair for the cooldown.
          await q.recordLoginFailure(email, ip);
          throw new TRPCError({ code: "UNAUTHORIZED", message: e.message });
        }
        throw e;
      }
    }),

  loginWithFirebase: publicProcedure
    .input(
      z.object({
        idToken: z.string().min(10),
        ref: z.string().max(40).optional(),
        requireAdmin: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(input.idToken);
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid Firebase authentication token." });
      }
      const email = (decoded.email ?? "").trim().toLowerCase();
      if (!email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Google account has no email address." });
      }
      const name = typeof decoded.name === "string" ? decoded.name : null;

      const [existingByUid] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      const [existingByEmail] = existingByUid
        ? [existingByUid]
        : await db.select().from(users).where(eq(users.email, email)).limit(1);

      let existingByRecovery: typeof users.$inferSelect | undefined;
      if (!existingByUid && !existingByEmail && decoded.email_verified) {
        const [recoveryProfile] = await db
          .select({ userId: profiles.userId })
          .from(profiles)
          .where(eq(profiles.recoveryEmail, email))
          .limit(1);
        if (recoveryProfile) {
          const [matchedUser] = await db
            .select()
            .from(users)
            .where(eq(users.id, recoveryProfile.userId))
            .limit(1);
          existingByRecovery = matchedUser;
        }
      }

      if (!existingByUid && !existingByEmail && !existingByRecovery && input.requireAdmin) {
        const [adminRow] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.role, "admin"))
          .limit(1);
        throw new TRPCError({
          code: "FORBIDDEN",
          message: adminRow
            ? `That Gmail address (${email}) is not linked to the administrator account. Sign in with the registered administrator email & password, or link this Gmail in Administrator Settings.`
            : "No administrator account is registered for that Gmail address. Register the administrator first.",
        });
      }

      let userRow;
      let isNewUser = false;
      const existing = existingByUid ?? existingByEmail ?? existingByRecovery;
      if (existingByUid) {
        userRow = existingByUid;
      } else if (existing) {
        const [updated] = await db
          .update(users)
          .set({ uid: decoded.uid, name: existing.name ?? name })
          .where(eq(users.id, existing.id))
          .returning();
        userRow = updated;
      } else {
        isNewUser = true;
        const [upserted] = await db
          .insert(users)
          .values({ uid: decoded.uid, email, name })
          .onConflictDoUpdate({
            target: users.uid,
            set: { email, name },
          })
          .returning();
        userRow = upserted;
      }

      if (input.requireAdmin && userRow.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "That Gmail account is a consumer account. Use the consumer log in.",
        });
      }

      await q.clearLoginFailures(userRow.email, clientIp(ctx.c));
      await q.ensureAccount(userRow.id, userRow.email, userRow.name);

      let referral: Awaited<ReturnType<typeof q.recordReferral>> | null = null;
      if (isNewUser && input.ref) {
        try {
          referral = await q.recordReferral({ code: input.ref, refereeUserId: userRow.id });
        } catch {
          referral = { recorded: false, reason: "unknown-code" };
        }
      }

      const env = await authEnv();
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(userRow.id)
        .setIssuedAt()
        .setExpirationTime("30d")
        .sign(new TextEncoder().encode(env.jwtSecret));
      setCookie(
        ctx.c as never,
        sessionCookie(env.appSlug),
        token,
        sessionCookieOptions(env.isProd || requestIsSecure(ctx.c as never)),
      );
      (ctx.c as { header: (k: string, v: string) => void }).header("x-session-token", token);
      return {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role as "user" | "admin",
        referral,
      };
    }),

  linkGoogleAccount: protectedProcedure
    .input(z.object({ idToken: z.string().min(10) }))
    .mutation(async ({ ctx, input }) => {
      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(input.idToken);
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid Firebase authentication token." });
      }
      const [other] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      if (other && other.id !== ctx.user.id) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "That Gmail account is already linked to a different GCC wallet.",
        });
      }
      await db.update(users).set({ uid: decoded.uid }).where(eq(users.id, ctx.user.id));
      return { ok: true, linkedEmail: decoded.email ?? ctx.user.email };
    }),

  hasPassword: protectedProcedure.query(async ({ ctx }) => {
    const [row] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, ctx.user.id))
      .limit(1);
    return { hasPassword: Boolean(row?.passwordHash) };
  }),

  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string().optional(),
        newPassword: z.string().min(8, "Password must be at least 8 characters."),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [row] = await db.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Account not found." });
      if (row.passwordHash) {
        if (!input.currentPassword) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Enter your current password." });
        }
        const ok = await comparePassword(input.currentPassword, row.passwordHash);
        if (!ok) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
        }
      }
      const passwordHash = await hashPassword(input.newPassword, 10);
      await db.update(users).set({ passwordHash }).where(eq(users.id, ctx.user.id));
      return { ok: true };
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    await authProvider().logout(ctx.c);
    return { ok: true };
  }),

  /**
   * Sign out everywhere: kills every session token this account already holds,
   * on every device, and re-issues the caller's own cookie so the device that
   * pressed the button stays signed in.
   *
   * The revocation is a `session_epochs` row; the guard on protectedProcedure
   * refuses any token whose `iat` is at or before it. The replacement cookie is
   * minted one whole second later, because `iat` is second-granular — a token
   * issued in the same second would compare equal and be refused with the rest.
   */
  signOutAllSessions: protectedProcedure.mutation(async ({ ctx }) => {
    const revokedAt = await revokeAllSessions(ctx.user.id);
    const notBefore = Math.floor(revokedAt.getTime() / 1000) * 1000 + 1000;
    const waitMs = notBefore - Date.now();
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    // Re-mint the caller's own cookie. `_core/auth`'s login() would re-check a
    // password we do not have here, so the token is signed directly with the
    // same key, subject and cookie options the provider uses — the cookie name
    // and options come from the shared helpers, not from a copy.
    const env = await authEnv();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(ctx.user.id)
      .setIssuedAt()
      .setExpirationTime("30d")
      .sign(new TextEncoder().encode(env.jwtSecret));
    setCookie(
      ctx.c as never,
      sessionCookie(env.appSlug),
      token,
      sessionCookieOptions(env.isProd || requestIsSecure(ctx.c as never)),
    );
    (ctx.c as { header: (k: string, v: string) => void }).header("x-session-token", token);
    return { ok: true, revokedAt };
  }),

  /**
   * Password recovery, step 1 — the user files a request. The platform has no
   * email or SMS sender, so this does not claim a message was sent: it records
   * the request for the administrator, who issues a one-time code.
   */
  requestPasswordReset: publicProcedure
    .input(
      z.object({
        email: z.string().min(1).max(200),
        channel: z.enum(["email", "mobile"]),
        contact: z.string().min(3).max(120),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Recovery identifies the account the same way a login does: by the email
      // address registered here. A wallet ID or a mobile number is refused with
      // the same message the login form gives.
      const problem = loginIdentityProblem(input.email);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem.message });
      const email = normalizeEmail(input.email);
      // Per-IP throttle: each request writes a row and lands in the admin's
      // queue, so an unbounded loop from one address is a way to flood both.
      const ip = clientIp(ctx.c);
      if (throttleable(ip)) {
        const gate = limitRequest(`reset:${ip}`, RESET_REQUEST_LIMIT);
        if (!gate.ok) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Too many reset requests from this connection. Try again in ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes === 1 ? "" : "s"}.`,
          });
        }
      }
      try {
        return await q.requestPasswordReset({ ...input, email });
      } catch (e) {
        translate(e);
      }
    }),

  /** Password recovery, step 2 — the user redeems the code and sets a password. */
  resetPassword: publicProcedure
    .input(z.object({ email: z.string().min(1).max(200), code: z.string().min(4).max(40), password: z.string().min(8) }))
    .mutation(async ({ input }) => {
      const problem = loginIdentityProblem(input.email);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem.message });
      try {
        return await q.consumePasswordReset({
          email: normalizeEmail(input.email),
          code: input.code,
          applyNewPassword: async (userId) => {
            const passwordHash = await hashPassword(input.password, 10);
            await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
          },
        });
      } catch (e) {
        translate(e);
      }
    }),

  /** §4.8 — one administrator only. The landing page uses this to gate the form. */
  adminExists: publicProcedure.query(async () => {
    const [row] = await db.select({ n: sql<string>`count(*)` }).from(users).where(eq(users.role, "admin"));
    return { exists: Number(row?.n ?? 0) > 0 };
  }),

  /**
   * §1.8 / §4.8 — administrator registration. Refused once an administrator
   * exists: the platform has a single admin (the Ex Site Quality Manager).
   */
  registerAdmin: publicProcedure
    .input(z.object({ email: z.string().email(), password: z.string().min(8), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await db.select({ n: sql<string>`count(*)` }).from(users).where(eq(users.role, "admin"));
      if (Number(row?.n ?? 0) > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "An administrator already exists. This platform has a single administrator.",
        });
      }
      let user;
      try {
        user = await registerLocalUser(input.email, input.password, input.name);
      } catch (e: unknown) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
      // Promote atomically: the UPDATE only lands if NO admin exists at the
      // moment it runs. Two concurrent registrations both pass the count check
      // above, but only one can win this guarded write — the loser gets zero
      // rows back, so its account is removed and it is refused. Without this a
      // race could mint a second administrator.
      const promoted = await db
        .update(users)
        .set({ role: "admin" })
        .where(
          and(
            eq(users.id, user.id),
            sql`not exists (select 1 from ${users} where ${users.role} = 'admin' and ${users.id} <> ${user.id})`,
          ),
        )
        .returning({ id: users.id });
      if (promoted.length === 0) {
        // Lost the race: undo the account we just created so it is not left as
        // an ordinary user with a password the caller chose.
        await db.delete(users).where(eq(users.id, user.id));
        throw new TRPCError({
          code: "CONFLICT",
          message: "An administrator already exists. This platform has a single administrator.",
        });
      }
      await authProvider().login(ctx.c, input.email, input.password);
      await q.ensureAccount(user.id, user.email, user.name);
      return { ...user, role: "admin" };
    }),

  registerAdminWithFirebase: publicProcedure
    .input(z.object({ idToken: z.string().min(10), name: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(input.idToken);
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid Firebase authentication token." });
      }
      const email = (decoded.email ?? "").trim().toLowerCase();
      if (!email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Google account has no email address." });
      }
      const [row] = await db.select({ n: sql<string>`count(*)` }).from(users).where(eq(users.role, "admin"));
      if (Number(row?.n ?? 0) > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "An administrator already exists. This platform has a single administrator.",
        });
      }
      const displayName = (input.name ?? "").trim() || (typeof decoded.name === "string" ? decoded.name : null);
      const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      let userRow;
      let createdNew = false;
      if (existing) {
        const [updated] = await db
          .update(users)
          .set({ uid: decoded.uid, name: existing.name ?? displayName })
          .where(eq(users.id, existing.id))
          .returning();
        userRow = updated;
      } else {
        createdNew = true;
        const [inserted] = await db
          .insert(users)
          .values({ uid: decoded.uid, email, name: displayName })
          .returning();
        userRow = inserted;
      }

      const promoted = await db
        .update(users)
        .set({ role: "admin" })
        .where(
          and(
            eq(users.id, userRow.id),
            sql`not exists (select 1 from ${users} where ${users.role} = 'admin' and ${users.id} <> ${userRow.id})`,
          ),
        )
        .returning();
      if (promoted.length === 0) {
        if (createdNew) await db.delete(users).where(eq(users.id, userRow.id));
        throw new TRPCError({
          code: "CONFLICT",
          message: "An administrator already exists. This platform has a single administrator.",
        });
      }

      await q.ensureAccount(userRow.id, userRow.email, userRow.name);

      const env = await authEnv();
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(userRow.id)
        .setIssuedAt()
        .setExpirationTime("30d")
        .sign(new TextEncoder().encode(env.jwtSecret));
      setCookie(
        ctx.c as never,
        sessionCookie(env.appSlug),
        token,
        sessionCookieOptions(env.isProd || requestIsSecure(ctx.c as never)),
      );
      (ctx.c as { header: (k: string, v: string) => void }).header("x-session-token", token);
      return {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: "admin" as const,
      };
    }),
});

// ── reference data (public: the landing page and forms need it) ─────────────
const refRouter = router({
  countries: publicProcedure.query(() => COUNTRIES),
  posts: publicProcedure.query(() => POSTS),
  sectors: publicProcedure.query(() => SECTORS),
  qualityParameters: publicProcedure.query(() => QUALITY_PARAMETERS),
  channels: publicProcedure.query(() => TRANSFER_CHANNELS),
  frequencies: publicProcedure.query(() => SALARY_FREQUENCIES),
  /** §6.10 — the appreciation paid for bringing a new consumer in. */
  referralBonus: publicProcedure.query(async () => {
    const st = await q.getSettings();
    return { amount: Number(st.referralBonus) };
  }),
  /** §2.7 — the rails a cross-border payment can leave on, and the crypto networks. */
  crossBorderRails: publicProcedure.query(() => CROSS_BORDER_RAILS),
  cryptoNetworks: publicProcedure.query(() => CRYPTO_NETWORKS),
  /**
   * The bank's receiving account, for the login screen and the deposit page.
   *
   * Public on purpose: a person who has not signed in yet — or cannot — still
   * needs to know where to send money, and the account number and SWIFT code are
   * the bank's own published details, not anyone's private data. Returns null
   * when no account is open, so the screen can say so rather than show blanks.
   */
  bankAccount: publicProcedure.query(async () => {
    const account = await q.getCurrentAccount();
    if (!account) return null;
    return {
      accountNumber: account.accountNumber,
      holderName: account.holderName,
      // The bank's published SWIFT. Falls back to the canonical constant when the
      // row predates the code being recorded, so the login screen never shows a
      // blank where a sender needs a code to route a wire.
      swiftCode: account.swiftCode ?? BANK_SWIFT_CODE,
      status: account.status,
    };
  }),

  /**
   * Public card verification — what a QR code on a printed card resolves to.
   *
   * Public on purpose: the person holding the card is showing it to a stranger
   * who has no account here, and the whole point of the QR code is that the
   * stranger can check it. It returns only what is already printed on the card
   * (name, member number, status) — never contact details or a balance.
   */
  verifyIdCard: publicProcedure
    .input(z.object({ cardNumber: z.string().min(3).max(60) }))
    .query(async ({ input }) => {
      const card = await q.verifyIdCard(input.cardNumber);
      if (!card) return { found: false as const };
      return {
        found: true as const,
        cardNumber: card.cardNumber,
        printedName: card.printedName,
        designation: card.designation,
        status: card.status,
        issuedAt: card.issuedAt,
        expiresAt: card.expiresAt,
        photoUpdatedAt: card.photoUpdatedAt,
        revision: card.revision,
        walletId: card.walletId,
        countryCode: card.countryCode,
      };
    }),

  settings: publicProcedure.query(async () => {
    const st = await q.getSettings();
    return {
      hourlyRate: st.hourlyRate,
      dailyPlantation: st.dailyPlantation,
      monthlyPlantation: st.monthlyPlantation,
      coinUsd: st.coinUsd,
      transferFee: st.transferFee,
      reservePercent: st.reservePercent,
      accountCap: st.accountCap,
      salaryFrequency: st.salaryFrequency,
      advanceMaxPercent: st.advanceMaxPercent,
      advanceMaxMonths: st.advanceMaxMonths,
      emergencyFund: st.emergencyFund,
      awardFund: st.awardFund,
      fundingHorizonYears: st.fundingHorizonYears,
    };
  }),

  /**
   * The scheme's two published email identities — customer support and the
   * administrator's own. Public: the landing page, the login pages and the
   * wallet footer all show them, and a visitor who cannot sign in needs the
   * support address most of all.
   *
   * Returns the addresses only. Whether the domain can actually receive mail is
   * a separate, admin-only answer (`admin.officialEmailStatus`), because it is a
   * DNS lookup and the console is where it is acted on.
   */
  officialEmails: publicProcedure.query(() => q.getOfficialEmails()),

  /**
   * The rails the bank can actually use, for a consumer.
   *
   * Public, and deliberately narrow: only `live` rails, and no details. A
   * consumer page that listed every rail in the catalogue would read as a
   * promise the bank has not made.
   */
  liveRails: publicProcedure.query(() => rails.liveRailsForConsumers()),

  /**
   * The coin's value in the international market: its USD peg and what one GCC
   * is worth in the main world currencies at the rates on file. Public, so the
   * landing page can show it without a login.
   */
  coinMarket: publicProcedure.query(async () => {
    const st = await q.getSettings();
    return fx.coinMarketValue(Number(st.coinUsd ?? 2.5));
  }),

  /**
   * §1.4–1.7 — the public counters on the landing page: accounts mapped, coins
   * issued in total, and the total each scheme has issued.
   */
  publicStats: publicProcedure.query(async () => {
    const summary = await q.adminSummary();
    const st = summary.settings;
    const accounts = summary.accountCount;
    return {
      accounts,
      countries: COUNTRIES.length,
      totalIssued: summary.totalIssued,
      reserve: summary.reserve,
      reserveMapped: summary.reserveMapped,
      living: summary.schemeTotals.living ?? 0,
      plantation: summary.schemeTotals.plantation ?? 0,
      salary: summary.schemeTotals.salary ?? 0,
      pension: summary.schemeTotals.pension ?? 0,
      award: summary.schemeTotals.award ?? 0,
      hourlyRate: Number(st.hourlyRate),
      dailyPlantation: Number(st.dailyPlantation),
      monthlyPlantation: Number(st.monthlyPlantation),
      coinUsd: Number(st.coinUsd),
      // What the scheme would issue per year at the current rate, per account.
      livingPerYear: Number(st.hourlyRate) * 24 * 365,
      plantationPerYear: Number(st.dailyPlantation) * 365,
    };
  }),
});

// ── consumer wallet ─────────────────────────────────────────────────────────
const walletRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
    return q.getOverview(ctx.user.id);
  }),

  ledger: protectedProcedure.query(({ ctx }) => q.listLedger(ctx.user.id)),

  /**
   * The signed-in consumer's own live data as one portable JSON document, for
   * copying into another site. Owner-scoped: the id comes from the session.
   */
  exportData: protectedProcedure.query(async ({ ctx }) => {
    try {
      return await ce.exportConsumerData(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * Sends the signed-in consumer's own export to the fixed share destination.
   * The destination is a server-side constant, never an input, so this cannot
   * be pointed at another host.
   */
  shareData: protectedProcedure.mutation(async ({ ctx }) => {
    try {
      return await ce.shareConsumerData(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /** §6.10 — this account's referral code, link and what it has earned. */
  myReferrals: protectedProcedure.query(async ({ ctx }) => {
    try {
      return await q.myReferrals(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * The signed-in member's OWN photo ID card.
   *
   * Scoped to `ctx.user.id` and nothing else, so a member can only ever read the
   * card issued to them — there is no id in the input to tamper with. Returns
   * `null` when no card has been issued yet, which the page shows as an empty
   * state rather than an error: a member who has not been issued a card is not
   * a failure.
   */
  myIdCard: protectedProcedure.query(async ({ ctx }) => {
    try {
      return await q.getMyIdCard(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * The member's own open renewal request, if any.
   *
   * Owner-scoped like `myIdCard`: the caller's id, never a parameter, so a
   * member can only ever read their own request.
   */
  myIdCardRenewal: protectedProcedure.query(async ({ ctx }) => {
    try {
      return await q.getMyIdCardRenewal(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * A member asks for their card to be renewed.
   *
   * This is a REQUEST, not an issue: the card itself is issued by the
   * administrator and held by the approval gate. The member's ask lands in the
   * administrator's queue with the reason and, when the photograph is what
   * lapsed, the replacement photograph.
   */
  requestIdCardRenewal: protectedProcedure
    .input(
      z.object({
        reason: z.enum(["expired", "photo_expired", "lost", "details", "other"]),
        note: z.string().max(500).optional(),
        photoKey: z.string().min(1).max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.requestIdCardRenewal({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  transfers: protectedProcedure.query(({ ctx }) => q.listTransfers(ctx.user.id)),

  complaints: protectedProcedure.query(({ ctx }) => q.listComplaints(ctx.user.id)),

  /**
   * The crypto addresses this account can be paid on. Owner-scoped: the
   * administrator's own addresses come back through the same call, because the
   * administrator holds an account like any consumer.
   */
  cryptoAddresses: protectedProcedure.query(({ ctx }) => q.listCryptoAddresses(ctx.user.id)),

  saveCryptoAddress: protectedProcedure
    .input(
      z.object({
        network: z.enum(["trc20", "erc20", "bep20", "polygon"]),
        address: z.string().min(10).max(120),
        label: z.string().max(60).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.saveCryptoAddress({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  deleteCryptoAddress: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.deleteCryptoAddress(ctx.user.id, input.id);
      } catch (e) {
        translate(e);
      }
    }),

  transfer: protectedProcedure
    .input(
      z.object({
        toWalletId: z.string().min(3),
        amount: z.number().positive(),
        channel: z.enum(["wallet", "bank", "post_office", "upi", "card"]),
        note: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.createTransfer({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  withdraw: protectedProcedure
    .input(
      z.object({
        amount: z.number().positive(),
        destination: z.string().min(2).max(200),
        rail: z.string().max(20).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.withdraw({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  advance: protectedProcedure
    .input(z.object({ amount: z.number().positive(), months: z.number().int().min(1).max(24) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.requestAdvance({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /** §2.6 — repay an outstanding advance, so it is not a one-way door. */
  repayAdvance: protectedProcedure
    .input(z.object({ amount: z.number().positive() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.repayAdvance({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        fullName: z.string().min(1).max(120).optional(),
        gender: z.enum(["male", "female", "other"]).optional(),
        age: z.number().int().min(0).max(120).nullable().optional(),
        bloodGroup: z.string().max(8).nullable().optional(),
        photoKey: z.string().min(1).max(300).optional(),
        /**
         * Take the photograph off the profile. Separate from `photoKey` because
         * absence of a key means "no new picture chosen", which must leave the
         * one on file — and its five-year date — exactly as it is.
         */
        removePhoto: z.boolean().optional(),
        occupation: z.string().max(120).nullable().optional(),
        mobile: z.string().max(40).nullable().optional(),
        recoveryEmail: z.string().max(200).nullable().optional(),
        address: z.string().max(300).nullable().optional(),
        city: z.string().max(120).nullable().optional(),
        state: z.string().max(120).nullable().optional(),
        countryCode: z.string().length(2).optional(),
        pinCode: z.string().max(20).nullable().optional(),
        language: z.string().max(10).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
      const { bloodGroup, photoKey, removePhoto, recoveryEmail, ...rest } = input;
      const patch: Record<string, unknown> = { ...rest };
      if (recoveryEmail !== undefined) {
        if (recoveryEmail === null || recoveryEmail.trim() === "") {
          patch.recoveryEmail = null;
        } else {
          const parsed = z.string().email().safeParse(recoveryEmail.trim());
          if (!parsed.success) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid recovery email address." });
          }
          patch.recoveryEmail = parsed.data.toLowerCase();
        }
      }
      if (bloodGroup !== undefined) {
        if (bloodGroup === null || bloodGroup.trim() === "") {
          patch.bloodGroup = null;
        } else {
          const bg = normalizeBloodGroup(bloodGroup);
          if (!bg) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Choose a blood group from the list (A+, A-, B+, B-, AB+, AB-, O+, O-).",
            });
          }
          patch.bloodGroup = bg;
        }
      }
      if (photoKey) {
        await assertOwnedUpload(ctx.user.id, photoKey);
        patch.photoKey = photoKey;
      } else if (removePhoto) {
        // Both halves go: a stored key with a cleared date would put the picture
        // on the card with no clock at all, which is worse than no picture.
        patch.photoKey = null;
        patch.photoUpdatedAt = null;
      }
      return q.updateProfile(ctx.user.id, patch);
    }),

  updateRecoveryOptions: protectedProcedure
    .input(
      z.object({
        recoveryEmail: z.string().trim().email("Enter a valid recovery email address.").max(200),
        mobile: z.string().trim().min(7, "Enter a valid mobile number (at least 7 digits).").max(40),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const digits = input.mobile.replace(/\D/g, "");
      if (digits.length < 7) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Enter a valid mobile number with at least 7 digits.",
        });
      }
      await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
      const row = await q.updateProfile(ctx.user.id, {
        recoveryEmail: input.recoveryEmail.toLowerCase(),
        mobile: input.mobile,
      });
      return {
        ok: true,
        recoveryEmail: row?.recoveryEmail ?? input.recoveryEmail.toLowerCase(),
        mobile: row?.mobile ?? input.mobile,
      };
    }),

  updateNominee: protectedProcedure
    .input(
      z.object({
        nomineeName: z.string().min(1).max(120),
        nomineeRelation: z.string().min(1).max(60),
        nomineeContact: z.string().min(3).max(60),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
      return q.updateProfile(ctx.user.id, input);
    }),

  /**
   * The consumer's own plantation rate, in GCC per day. `null` puts the account
   * back on the scheme rate.
   *
   * A consumer may only set their rate DOWNWARD (including 0, to opt out). The
   * ceiling is the scheme rate, and it is enforced in the db layer as well as
   * here — a rate a consumer could raise is a rate a consumer could mint money
   * with, so the form is a convenience and the server is the boundary.
   */
  setPlantationRate: protectedProcedure
    .input(z.object({ daily: z.number().min(0).max(1000).nullable() }))
    .mutation(async ({ ctx, input }) => {
      try {
        await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
        return await q.setAccountPlantationRate({
          userId: ctx.user.id,
          daily: input.daily,
          asAdmin: false,
        });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * §1.2 — the whole registration record in one call.
   *
   * A record may be submitted PARTLY filled: the account is opened either way,
   * and it stays pending until the administrator activates it. What is still
   * missing is returned with the saved row, so the form can say so and the
   * console can show it — but a short record is never a reason to refuse the
   * account, because the account's activation is the administrator's decision.
   *
   * Values that ARE supplied are still validated: an age of 0 or a malformed
   * email is a mistake, not an omission, and is refused rather than stored.
   */
  completeRegistration: protectedProcedure
    .input(
      z.object({
        fullName: z.string().max(120).optional(),
        gender: z.enum(["male", "female", "other"]).optional(),
        age: z.number().int().min(0).max(120).nullable().optional(),
        bloodGroup: z.string().max(8).optional(),
        photoKey: z.string().min(1).max(300).optional(),
        occupation: z.string().max(120).optional(),
        mobile: z.string().max(40).optional(),
        recoveryEmail: z.string().max(200).optional(),
        address: z.string().max(300).optional(),
        city: z.string().max(120).optional(),
        state: z.string().max(120).optional(),
        countryCode: z.string().length(2).optional(),
        pinCode: z.string().max(20).optional(),
        nomineeName: z.string().max(120).optional(),
        nomineeRelation: z.string().max(60).optional(),
        nomineeContact: z.string().max(60).optional(),
        language: z.string().min(2).max(10).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Only the values actually supplied are written. An empty string means
      // "not filled in yet", and writing it over a stored value would erase a
      // detail the consumer had already given.
      const patch: Record<string, string | number | null> = {};
      const text = (v: string | undefined) => (v ?? "").trim();
      const put = (key: string, v: string | undefined) => {
        const t = text(v);
        if (t) patch[key] = t;
      };
      put("fullName", input.fullName);
      put("occupation", input.occupation);
      put("mobile", input.mobile);
      if (text(input.recoveryEmail)) {
        const parsed = z.string().email().safeParse(text(input.recoveryEmail));
        if (!parsed.success) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid recovery email address." });
        }
        patch.recoveryEmail = parsed.data.toLowerCase();
      }
      put("address", input.address);
      put("city", input.city);
      put("state", input.state);
      put("pinCode", input.pinCode);
      put("nomineeName", input.nomineeName);
      put("nomineeRelation", input.nomineeRelation);
      put("nomineeContact", input.nomineeContact);
      if (input.gender) patch.gender = input.gender;
      if (input.age != null && input.age > 0) patch.age = input.age;
      if (input.countryCode) patch.countryCode = input.countryCode.toUpperCase();
      if (input.language) patch.language = input.language;

      // The blood group is stored in its canonical form, and a value that is not
      // one of the eight is refused rather than written: a wrong blood group on
      // an ID card is worse than a blank one. The form offers a closed list, so
      // this only fires for a caller that reached the procedure directly.
      if (input.bloodGroup !== undefined) {
        const bg = normalizeBloodGroup(input.bloodGroup);
        if (!bg) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Choose a blood group from the list (A+, A-, B+, B-, AB+, AB-, O+, O-).",
          });
        }
        patch.bloodGroup = bg;
      }

      // A photograph is only accepted when the key is one of THIS user's own
      // uploads. Without the check, a caller could point their profile at another
      // member's file and have it printed on their own card.
      if (input.photoKey) {
        await assertOwnedUpload(ctx.user.id, input.photoKey);
        patch.photoKey = input.photoKey;
      }

      await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
      const row = await q.updateProfile(ctx.user.id, patch);

      // The same rule the incomplete-records page and the register badge run, so
      // the form's notice and the console's list cannot disagree.
      const missing = missingStoredRegistrationFields(row ?? {});
      return { profile: row, missing, complete: missing.length === 0 };
    }),

  fileComplaint: protectedProcedure
    .input(z.object({ ledgerId: z.string().uuid().optional(), reason: z.string().min(5).max(500) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.fileComplaint({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * §2.8 — the wallet's contact form. Files one support request into the
   * complaints queue the administrator already works, as `category = 'support'`.
   * The shape is re-checked in `fileSupportRequest`, so the form's rule and the
   * server's rule are the same rule rather than two that happen to agree.
   */
  fileSupportRequest: protectedProcedure
    .input(
      z.object({
        subject: z.string().max(200),
        message: z.string().max(4000),
        topic: z.string().max(40),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.fileSupportRequest({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  resign: protectedProcedure
    .input(z.object({ reason: z.string().min(5).max(500) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.requestResignation({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /** §6.4 — the award fund is visible to consumers too. */
  awardFund: protectedProcedure.query(async () => {
    const st = await q.getSettings();
    return { awardFund: st.awardFund, awardBalance: st.awardBalance };
  }),

  /**
   * §6.1 — the emergency fund reserved for THIS consumer's own country: the
   * 2-trillion annual ceiling, what has been released this year, and what is
   * left. Owner-scoped: the country comes from the signed-in user's own profile,
   * never from a parameter, so one consumer cannot read another country's figure
   * by passing a code.
   */
  emergencyFund: protectedProcedure.query(({ ctx }) => q.myEmergencyFund(ctx.user.id)),

  /**
   * The bank's acceptance board, as a consumer sees it: which channels the bank
   * can receive on. Read-only and identical for every signed-in user — it is a
   * statement about the bank, not about the account.
   */
  acceptance: protectedProcedure.query(() => q.acceptanceBoardData()),
});

// ── admin console ───────────────────────────────────────────────────────────
const adminRouter = router({
  summary: adminProcedure.query(() => q.adminSummary()),

  accounts: adminProcedure
    .input(z.object({ search: z.string().optional(), countryCode: z.string().optional() }).optional())
    .query(({ input }) => q.listAccounts(input ?? {})),

  /**
   * §1.2 — every account whose registration record is not complete, with the
   * fields each one is missing. The rule is the same one the registration forms
   * and `completeRegistration` enforce; this is the administrator's view of it.
   */
  incompleteRegistrations: adminProcedure
    .input(z.object({ search: z.string().optional() }).optional())
    .query(({ input }) => q.listIncompleteRegistrations(input ?? {})),

  /**
   * The Global Consumer Coin Bank — the coin's treasury in one view: what has
   * been issued, what the bank holds in each pot, what consumers hold, and
   * whether the reserve is funded.
   */
  coinBank: adminProcedure.query(() => q.coinBank()),

  /**
   * §6.1 — the bank's acceptance board: every channel it can receive value on,
   * with each one's status. A channel is active when the bank has somewhere to
   * receive on it (an admin crypto address, or an exchange rate on file) — a
   * configuration fact, not a claim that money can move.
   */
  acceptance: adminProcedure.query(() => q.acceptanceBoardData()),

  /**
   * §2.8 — the bank's own current account, and its statement. Read together so
   * the page can render "no account yet" and "the account" from one response
   * instead of two that could disagree mid-load.
   */
  bankAccount: adminProcedure.query(async () => {
    const account = await q.getCurrentAccount();
    const [accounts, movements, funds, history] = await Promise.all([
      q.listBankAccounts(),
      account ? q.listBankAccountMovements(account.id) : Promise.resolve([]),
      account ? q.bankFundBreakdown(account.id) : Promise.resolve([]),
      account ? q.distributionHistory(account.id, 30) : Promise.resolve(null),
    ]);
    const st = await q.getSettings();
    return {
      account,
      accounts,
      movements,
      funds,
      history,
      distribution: {
        intervalMinutes: Number(st.distributionIntervalMinutes),
        lastRunAt: st.lastDistributionAt ?? null,
      },
    };
  }),

  /**
   * §6.9 — the distribution history on its own, for a chosen window.
   *
   * Separate from `bankAccount` so the chart's range buttons do not re-fetch the
   * whole statement: changing 30 days to 90 should cost one small query, not a
   * reload of every movement on the account.
   */
  /**
   * §6.11 — what the account must hold for 50 billion consumers, and what it
   * holds. The plan's arithmetic comes from `shared/funding.ts`, so the console
   * shows the same figure the server would act on.
   */
  funding: adminProcedure.query(async () => {
    try {
      return await q.fundingPosition();
    } catch (e) {
      translate(e);
    }
  }),

  /** §6.11 — top the account up to the plan. Credits the shortfall only. */
  fundToPlan: adminProcedure.mutation(async ({ ctx }) => {
    try {
      return await q.fundToSchemePlan({ adminUserId: ctx.user.id });
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * §6.11 — the horizon the account is funded for, in years.
   *
   * The recurring streams are multiplied by it; the two reserves are not. It is
   * a policy decision, so it is validated in the db layer as well as here.
   */
  setFundingHorizon: adminProcedure
    .input(z.object({ years: z.number().int().min(1).max(10_000) }))
    .mutation(async ({ input }) => {
      try {
        return await q.setFundingHorizon(input.years);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * §6.11 — the account's balance against the plan, day by day. The balance is
   * real (each movement stores the balance it left); the plan line is today's
   * plan, drawn flat, because nothing records what the rates were on a past day.
   */
  balanceVsPlan: adminProcedure
    .input(z.object({ days: z.number().int().min(7).max(365).default(90) }))
    .query(async ({ input }) => {
      const account = await q.getCurrentAccount();
      if (!account) return null;
      return q.balanceVsPlanHistory(account.id, input.days);
    }),

  /**
   * §6.9 — what each post's pension would be: 50 % of its salary, monthly.
   *
   * A preview, not a payment. It exists so the administrator sets a salary
   * against the pension it implies, rather than discovering it at the first
   * resignation.
   */
  pensionPreview: adminProcedure.query(async () => {
    try {
      return await q.pensionPreviewByPost();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * §6.9 — the pension register: every resigned account, what it is paid a month,
   * and when the next payment falls due. The preview says what a post WOULD pay;
   * this says who is actually being paid.
   */
  pensionRegister: adminProcedure.query(async () => {
    try {
      return await q.pensionRegister();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * §6.9 — the pension register as a CSV. Built from the same `pensionRegister()`
   * the page reads, so the file and the screen cannot disagree.
   */
  pensionRegisterCsv: adminProcedure.query(async () => {
    try {
      return await q.pensionRegisterCsv();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * §6.9 — the pension bill against the bank's balance, day by day. The balance
   * and the pension actually paid are real; the bill line is today's bill, drawn
   * flat, because nothing records what it was on a past day.
   */
  pensionBillVsBalance: adminProcedure
    .input(z.object({ days: z.number().int().min(7).max(365).default(90) }))
    .query(async ({ input }) => {
      const account = await q.getCurrentAccount();
      if (!account) return null;
      return q.pensionBillVsBalance(account.id, input.days);
    }),

  distributionHistory: adminProcedure
    .input(z.object({ days: z.number().int().min(1).max(180).default(30) }))
    .query(async ({ input }) => {
      const account = await q.getCurrentAccount();
      if (!account) return null;
      return q.distributionHistory(account.id, input.days);
    }),

  /**
   * §6.9 — the administrator sets how often the bank distributes scheme credits
   * out of the current account into wallets, in minutes.
   */
  setDistributionInterval: adminProcedure
    .input(z.object({ minutes: z.number().int().min(1).max(60 * 24 * 31) }))
    .mutation(async ({ input }) => {
      try {
        const row = await q.setDistributionInterval(input.minutes);
        return { ok: true, intervalMinutes: Number(row.distributionIntervalMinutes) };
      } catch (e) {
        translate(e);
      }
    }),

  /** §6.9 — run a distribution pass now, ignoring the interval gate. */
  runDistributionNow: adminProcedure.mutation(async () => {
    try {
      return await q.runDistribution({ force: true });
    } catch (e) {
      translate(e);
    }
  }),

  /** §6.9 — credit the scheme's emergency and award funds into the account. */
  ensureGenesisFunding: adminProcedure.mutation(async () => {
    try {
      return await q.ensureGenesisFunding();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * Opens the current account. "Fully operated" is `status = 'open'` on the row
   * as it is created — there is no pending state and nothing to approve after.
   */
  openCurrentAccount: adminProcedure
    .input(
      z.object({
        holderName: z.string().max(120).optional(),
        swiftCode: z.string().max(11).optional(),
        note: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.openCurrentAccount({ adminUserId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Sets the current account's SWIFT/BIC. Separate from opening it, because the
   * code is issued by the bank and often arrives after the account is opened.
   * Validated as a real BIC shape (8 or 11 characters) rather than stored as
   * typed — a wrong SWIFT code sends a wire to an account that does not exist.
   */
  setSwiftCode: adminProcedure
    .input(z.object({ accountId: z.string().uuid(), swiftCode: z.string().max(11) }))
    .mutation(async ({ input }) => {
      try {
        return await q.setBankSwiftCode(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** Credits the current account so it can pay out. Bank money, not a wallet. */
  fundCurrentAccount: adminProcedure
    .input(
      z.object({
        accountId: z.string().uuid(),
        amount: z.number().positive(),
        fund: z.string().max(20).optional(),
        source: z.string().max(120).optional(),
        note: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.fundCurrentAccount(input);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Debits the current account to pay someone. Immediate and final — the account
   * being `open` is what makes that a promise the app can keep.
   */
  payoutFromCurrentAccount: adminProcedure
    .input(
      z.object({
        accountId: z.string().uuid(),
        amount: z.number().positive(),
        destination: z.string().min(1).max(200),
        rail: z.string().max(20).optional(),
        fund: z.string().max(20).optional(),
        reference: z.string().max(120).optional(),
        note: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.payoutFromCurrentAccount(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** §2.8 — answers a support request. Refuses a dispute, which needs a refund decision. */
  answerSupportRequest: adminProcedure
    .input(z.object({ id: z.string().uuid(), reply: z.string().max(2000) }))
    .mutation(async ({ input }) => {
      try {
        return await q.answerSupportRequest(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** Refused while the account still holds coin — that money would vanish. */
  closeCurrentAccount: adminProcedure
    .input(z.object({ accountId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.closeCurrentAccount(input);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * The two official addresses, plus whether the domain can actually receive
   * mail. The two are reported separately on purpose: an address being set is a
   * configuration fact, receiving mail is a DNS fact, and the console must not
   * present the first as the second.
   *
   * `fresh` re-runs the DNS lookup instead of reading the ten-minute cache.
   */
  officialEmailStatus: adminProcedure
    .input(z.object({ fresh: z.boolean().optional() }).optional())
    .query(async ({ input }) => {
      const addresses = await q.getOfficialEmails();
      // The domain checked is the one the published address actually sits on, so
      // the verdict follows the address rather than a constant that could drift
      // from it. The two addresses share a domain by construction.
      const domain = mailDomainFor(addresses);
      const mail = await checkMailRouting(domain, input?.fresh === true);
      return { addresses, mail, domain };
    }),

  /** Saves one or both official addresses. The rule is enforced server-side. */
  setOfficialEmails: adminProcedure
    .input(
      z.object({
        support: z.string().max(200).optional(),
        admin: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.setOfficialEmails(input);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Every rail in the world catalogue, with the bank's status for each.
   *
   * Admin-only: it carries the details the bank holds, including masked keys.
   */
  rails: adminProcedure.query(() => rails.listRails()),

  /**
   * Records a rail's details and status.
   *
   * The status is passed through `effectiveStatus` on the server, so a `live`
   * request with a required detail missing is stored as `configured` and the
   * response says it was downgraded. The console shows that rather than
   * pretending the rail went live.
   */
  setRail: adminProcedure
    .input(
      z.object({
        railId: z.string().min(1).max(80),
        status: z.enum(["not_connected", "configured", "live"]),
        details: z.record(z.string(), z.string().max(400)).optional(),
        note: z.string().max(2000).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await rails.setRail({ ...input, userId: ctx.user.id });
      } catch (e) {
        translate(e);
      }
    }),

  /** Ends a rail's agreement: back to `not_connected`, details forgotten. */
  disconnectRail: adminProcedure
    .input(z.object({ railId: z.string().min(1).max(80) }))
    .mutation(async ({ ctx, input }) => {
      try {
        await rails.disconnectRail(input.railId, ctx.user.id);
        return { ok: true as const };
      } catch (e) {
        translate(e);
      }
    }),

  /** Connects all world payment rails (or selected kinds) and marks them live. */
  connectAllRails: adminProcedure
    .input(
      z
        .object({
          kinds: z
            .array(
              z.enum([
                "wire",
                "instant",
                "ach",
                "card",
                "wallet",
                "mobile_money",
                "remittance",
                "crypto",
                "open_banking",
                "voucher",
              ]),
            )
            .optional(),
        })
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await rails.connectAllWorldRails({
          userId: ctx.user.id,
          kinds: input?.kinds,
        });
      } catch (e) {
        translate(e);
      }
    }),

  /** §2.2–2.5 — benefits start only after the administrator activates an account. */
  activateAccount: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.activateAccount({ userId: input.userId, adminUserId: ctx.user.id });
      } catch (e) {
        translate(e);
      }
    }),

  deactivateAccount: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.deactivateAccount({ userId: input.userId });
      } catch (e) {
        translate(e);
      }
    }),

  /** “Fake delete” — hide the account from the register without removing a row. */
  fakeDeleteAccount: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.fakeDeleteAccount({ userId: input.userId });
      } catch (e) {
        translate(e);
      }
    }),

  /** Reverses system-issued coins on every fake-deleted account not yet reversed. */
  reverseFakeDeletedAccounts: adminProcedure.mutation(async () => {
    try {
      return await q.reverseFakeDeletedAccounts();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * The accounts a fake delete is hiding, with what each still holds and how
   * much of its coin was reversed. `accounts` filters these out, so this is the
   * only place the administrator can see them.
   */
  fakeDeletedAccounts: adminProcedure.query(() => q.listFakeDeletedAccounts()),

  /** Brings a fake-deleted account back into the register. */
  restoreAccount: adminProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.restoreAccount({ userId: input.userId });
      } catch (e) {
        translate(e);
      }
    }),

  /** Password recovery — the administrator's side of the handshake. */
  passwordResets: adminProcedure.query(() => q.listPasswordResets()),

  /**
   * Accounts currently locked out by the login throttle, soonest to expire
   * first. Read-only: the throttle is written by the sign-in path, never here.
   */
  lockedAccounts: adminProcedure.query(() => listLockedAccounts()),

  /** Lifts one lockout early, for a real person who cannot wait the cooldown. */
  clearLockout: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await clearLockout(input.id);
      } catch (e) {
        translate(e);
      }
    }),

  issuePasswordReset: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.issuePasswordReset(input);
      } catch (e) {
        translate(e);
      }
    }),

  rejectPasswordReset: adminProcedure
    .input(z.object({ id: z.string().uuid(), note: z.string().max(300).optional() }))
    .mutation(async ({ input }) => {
      try {
        return await q.rejectPasswordReset(input);
      } catch (e) {
        translate(e);
      }
    }),

  updateSettings: adminProcedure
    .input(
      z.object({
        hourlyRate: z.number().min(0).max(1000).optional(),
        dailyPlantation: z.number().min(0).max(100000).optional(),
        monthlyPlantation: z.number().min(0).max(100000).optional(),
        salaryFrequency: z.enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly"]).optional(),
        reservePercent: z.number().min(0).max(100).optional(),
        coinUsd: z.number().min(0.0001).max(1000).optional(),
        transferFee: z.number().min(0).max(1000).optional(),
        accountCap: z.number().min(1).optional(),
        advanceMaxPercent: z.number().min(0).max(100).optional(),
        advanceMaxMonths: z.number().int().min(1).max(120).optional(),
        /** §6.11 — the funding horizon, settable from the settings page too. */
        fundingHorizonYears: z.number().int().min(1).max(10_000).optional(),
      }),
    )
    .mutation(({ input }) => q.updateSettings(input)),

  /** §6.10 — the administrator's referral register. */
  referrals: adminProcedure
    .input(z.object({ status: z.enum(["all", "pending", "paid", "void"]).default("all") }))
    .query(async ({ input }) => {
      try {
        return await q.listReferrals({ status: input.status });
      } catch (e) {
        translate(e);
      }
    }),

  /** §6.10 — pay every pending referral the bank can now cover. */
  payPendingReferrals: adminProcedure.mutation(async () => {
    try {
      return await q.payPendingReferrals();
    } catch (e) {
      translate(e);
    }
  }),

  /** §6.10 — the appreciation amount, so the register page can quote it. */
  referralBonus: publicProcedure.query(async () => {
    const st = await q.getSettings();
    return { amount: Number(st.referralBonus) };
  }),

  appointments: adminProcedure.query(() => q.listAppointments()),

  /**
   * §6.9 — the salary fixed for each post.
   *
   * The scheme says "salary fixed by admin", and this is where that decision
   * lives: one figure per post, read by the appointment form so an appointment
   * cannot carry a number nobody set. `posts` is the full list the scheme offers,
   * so the page can show a post with no salary yet as "not set" rather than
   * leaving it out and making it look like it does not exist.
   */
  salaryPosts: adminProcedure.query(async () => {
    const [rows, st] = await Promise.all([q.listSalaryPosts(), q.getSettings()]);
    const set = new Map(rows.map((r) => [r.post, r]));
    return {
      rows,
      posts: POSTS.map((post) => ({
        post,
        salaryAmount: set.get(post)?.salaryAmount ?? null,
        frequency: set.get(post)?.frequency ?? null,
        note: set.get(post)?.note ?? null,
        activeAppointments: set.get(post)?.activeAppointments ?? 0,
        updatedAt: set.get(post)?.updatedAt ?? null,
      })),
      /** Posts with a salary fixed, and posts still waiting for one. */
      fixed: rows.length,
      unset: POSTS.length - rows.length,
      defaultFrequency: st.salaryFrequency,
    };
  }),

  /** §6.9 — fix (or change) the salary for one post. */
  setSalaryPost: adminProcedure
    .input(
      z.object({
        post: z.string().min(1).max(80),
        salaryAmount: z.number().positive().max(1_000_000_000),
        frequency: z.enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly"]),
        note: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.setSalaryForPost({ ...input, adminUserId: ctx.user.id });
      } catch (e) {
        translate(e);
      }
    }),

  /** §6.9 — remove a post's fixed salary. Issued appointments keep theirs. */
  clearSalaryPost: adminProcedure
    .input(z.object({ post: z.string().min(1).max(80) }))
    .mutation(async ({ input }) => {
      try {
        return await q.clearSalaryForPost(input.post);
      } catch (e) {
        translate(e);
      }
    }),

  appoint: adminProcedure
    .input(
      z.object({
        userId: z.string().uuid(),
        post: z.string().min(1).max(80),
        salaryAmount: z.number().positive(),
        frequency: z.enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly"]),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.appoint(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** §5.2 — appoint the signed-in administrator's own account, in one step. */
  appointSelf: adminProcedure
    .input(
      z.object({
        post: z.string().min(1).max(80),
        salaryAmount: z.number().positive(),
        frequency: z.enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.appointSelf({
          adminUserId: ctx.user.id,
          email: ctx.user.email,
          name: ctx.user.name ?? null,
          ...input,
        });
      } catch (e) {
        translate(e);
      }
    }),

  endAppointment: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ input }) => q.endAppointment(input.id)),

  resignations: adminProcedure.query(() => q.listResignations()),

  decideResignation: adminProcedure
    .input(z.object({ id: z.string().uuid(), decision: z.enum(["accepted", "removed"]), note: z.string().max(300).optional() }))
    .mutation(async ({ input }) => {
      try {
        return await q.decideResignation(input);
      } catch (e) {
        translate(e);
      }
    }),

  awards: adminProcedure.query(() => q.listAwards()),

  issueAward: adminProcedure
    .input(
      z.object({
        userId: z.string().uuid().optional(),
        recipientName: z.string().min(1).max(120),
        field: z.string().min(1).max(120),
        amount: z.number().positive(),
        signature: z.string().max(120).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.issueAward(input);
      } catch (e) {
        translate(e);
      }
    }),

  // ── Member Photo ID cards ──────────────────────────────────────────────────
  // Issuing a card is an administrative change, so it is HELD by the approval
  // gate like every other one (see ADMIN_GATED_PATHS in shared/approval.ts). It
  // is deliberately NOT a coin release: a card is a document, not coin put into
  // circulation, so the §7.1 exemption does not reach it.
  idCards: adminProcedure.query(() => q.listIdCards()),

  idCard: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ input }) => {
      const card = await q.getIdCard(input.id);
      if (!card) throw new TRPCError({ code: "NOT_FOUND", message: "That card does not exist." });
      return card;
    }),

  issueIdCard: adminProcedure
    .input(
      z.object({
        userId: z.string().uuid(),
        printedName: z.string().min(1).max(120),
        designation: z.string().max(120).optional(),
        photoKey: z.string().min(1).max(300).optional(),
        fatherName: z.string().max(120).optional(),
        age: z.number().int().min(0).max(130).optional(),
        sex: z.enum(["male", "female", "other"]).optional(),
        bloodGroup: z.string().max(8).optional(),
        address: z.string().max(300).optional(),
        city: z.string().max(80).optional(),
        state: z.string().max(80).optional(),
        countryCode: z.string().max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.issueIdCard({ ...input, issuedBy: ctx.user.id });
      } catch (e) {
        translate(e);
      }
    }),

  revokeIdCard: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ input }) => {
      try {
        return await q.revokeIdCard(input.id);
      } catch (e) {
        translate(e);
      }
    }),

  /** Every member renewal request, newest first. */
  idCardRenewals: adminProcedure.query(() => q.listIdCardRenewals()),

  /**
   * Decline a member's renewal request.
   *
   * Only the DECLINE is here: issuing the card is `admin.issueIdCard`, which
   * already closes the member's open request when it runs. Declining is an
   * administrative change, so it is held by the gate like every other one.
   */
  declineIdCardRenewal: adminProcedure
    .input(z.object({ id: z.string().uuid(), note: z.string().min(3).max(500) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.resolveIdCardRenewal({
          id: input.id,
          status: "declined",
          decidedBy: ctx.user.id,
          note: input.note,
        });
      } catch (e) {
        translate(e);
      }
    }),

  banknotes: adminProcedure.query(() => q.listBanknotes()),

  quality: adminProcedure
    .input(z.object({ countryCode: z.string().optional() }).optional())
    .query(({ input }) => q.listQuality(input?.countryCode)),

  setQuality: adminProcedure
    .input(z.object({ countryCode: z.string().length(2), parameterNo: z.number().int().min(1).max(15), score: z.number().int().min(0).max(100) }))
    .mutation(({ input }) => q.setQuality(input)),

  partners: adminProcedure.query(() => q.listPartners()),

  addPartner: adminProcedure
    .input(z.object({ name: z.string().min(1).max(120), sector: z.string().min(1).max(80), countryCode: z.string().length(2), acceptsGcc: z.boolean() }))
    .mutation(({ input }) => {
      // The sector is free text (the form offers the list plus a manual entry),
      // so it is normalized and checked here as well as in the form: a caller
      // that reaches the router directly gets the same rule, and "  Retail  "
      // is stored as "Retail" rather than as a second, near-identical sector.
      const problem = sectorProblem(input.sector);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem.message });
      return q.addPartner({ ...input, sector: normalizeSector(input.sector) });
    }),

  removePartner: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ input }) => q.removePartner(input.id)),

  /**
   * The scheme's plantation rate, in GCC per day, and the administrator's own
   * save for it. Separate from `updateSettings` so the rate has one entry point
   * with its own rule and its own refusal, rather than riding along in a form
   * that also carries the reserve and the account cap.
   */
  plantationRate: adminProcedure.query(async () => {
    const st = await q.getSettings();
    return {
      schemeDaily: await q.getDailyPlantation(),
      monthly: monthlyFromDaily(await q.getDailyPlantation()),
      yearly: yearlyFromDaily(await q.getDailyPlantation()),
      storedMonthly: Number(st.monthlyPlantation),
    };
  }),

  setPlantationRate: adminProcedure
    .input(z.object({ daily: z.number().min(0).max(100000) }))
    .mutation(async ({ input }) => {
      try {
        await q.setSchemePlantationRate(input.daily);
        return { ok: true, daily: await q.getDailyPlantation() };
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * One account's own plantation rate. The administrator may set any value,
   * including one ABOVE the scheme rate — that is the difference between this
   * and the consumer's own control, and it is why the two are separate
   * procedures rather than one with a flag.
   */
  setAccountPlantationRate: adminProcedure
    .input(z.object({ userId: z.string().uuid(), daily: z.number().min(0).max(100000).nullable() }))
    .mutation(async ({ input }) => {
      try {
        await q.setAccountPlantationRate({
          userId: input.userId,
          daily: input.daily,
          asAdmin: true,
        });
        return { ok: true };
      } catch (e) {
        translate(e);
      }
    }),

  emergency: adminProcedure.query(() => q.listEmergency()),

  /**
   * §6.1 — every country's 2-trillion ceiling side by side, for a year.
   *
   * The one-click panel shows one country at a time; this is the register an
   * administrator plans with — which countries have drawn on their ceiling, how
   * much is left, and how many accounts are there to receive a release.
   */
  emergencyByCountry: adminProcedure
    .input(z.object({ year: z.number().int().min(2000).max(2100) }))
    .query(async ({ input }) => {
      try {
        return await q.emergencyByCountry(input.year);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * §6.1 — the per-country emergency register as a CSV. Built from the same
   * `emergencyByCountry()` the page reads, so the file and the screen cannot
   * disagree.
   */
  emergencyByCountryCsv: adminProcedure
    .input(z.object({ year: z.number().int().min(2000).max(2100) }))
    .query(async ({ input }) => {
      try {
        return await q.emergencyByCountryCsv(input.year);
      } catch (e) {
        translate(e);
      }
    }),

  /** What one click for a country would do: accounts, headroom, and the cap left. */
  emergencyCountry: adminProcedure
    .input(z.object({ countryCode: z.string().length(2), year: z.number().int().min(2000).max(2100) }))
    .query(async ({ input }) => {
      try {
        return await q.emergencyCountry(input);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * One click: release emergency funds for a country and credit every active
   * account mapped to it. The amount is the caller's, bounded by the fund, the
   * country's annual allocation and each wallet's cap — all re-checked server-side.
   */
  transferEmergency: adminProcedure
    .input(
      z.object({
        countryCode: z.string().length(2),
        year: z.number().int().min(2000).max(2100),
        amount: z.number().positive(),
        note: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.transferEmergency(input);
      } catch (e) {
        translate(e);
      }
    }),

  allocateEmergency: adminProcedure
    .input(z.object({ countryCode: z.string().length(2), year: z.number().int().min(2000).max(2100), amount: z.number().positive(), note: z.string().max(200).optional() }))
    .mutation(async ({ input }) => {
      try {
        return await q.allocateEmergency(input);
      } catch (e) {
        translate(e);
      }
    }),

  complaints: adminProcedure.query(({ ctx }) => q.listComplaintsAdmin(ctx.user.id)),

  decideComplaint: adminProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        decision: z.enum(["upheld", "rejected"]),
        note: z.string().max(300).optional(),
        /** Optional: return a different amount than the full disputed debit. */
        override: z.number().positive().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await q.decideComplaint(input);
      } catch (e) {
        translate(e);
      }
    }),

  analytics: adminProcedure.query(() => q.analytics()),

  /**
   * The administrator's own ledger. `ensureAccount` runs first for the same
   * reason `admin.wallet` calls it: the administrator holds a wallet like any
   * consumer, and without this the ledger page is empty until the wallet page
   * happens to have been opened — which would leave nothing to complain about.
   */
  ledger: adminProcedure.query(async ({ ctx }) => {
    await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
    return q.listLedger(ctx.user.id);
  }),

  /** §4.1–4.7 — the admin's own wallet, with the reserve mapped in. */
  wallet: adminProcedure.query(async ({ ctx }) => {
    await q.ensureAccount(ctx.user.id, ctx.user.email, ctx.user.name);
    const overview = await q.getOverview(ctx.user.id);
    const summary = await q.adminSummary();
    return { ...overview, summary };
  }),

  /** §1.3 / §3.1 / §5.7 — credit 51% of all issued coins to the admin account. */
  mapReserve: adminProcedure.mutation(async ({ ctx }) => {
    try {
      return await q.mapReserve(ctx.user.id);
    } catch (e) {
      translate(e);
    }
  }),

  /** §5.7 — the admin may withdraw from the reserve. */
  withdrawReserve: adminProcedure
    .input(z.object({ amount: z.number().positive(), destination: z.string().min(2).max(120) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await q.withdrawReserve({ adminUserId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /** §6.2 — sweep every balance above the cap into the deduction account. */
  sweepCaps: adminProcedure.mutation(async () => {
    const rows = await q.listAccounts({ limit: 5000 });
    let swept = 0;
    let accounts = 0;
    for (const r of rows) {
      const amount = await q.enforceCap(r.userId);
      if (amount > 0) {
        swept += amount;
        accounts += 1;
      }
    }
    return { swept, accounts };
  }),
});

// ── file uploads (owner-scoped) ─────────────────────────────────────────────
/**
 * Read one stored object back as a data URL.
 *
 * Both croppers need this — the administrator's, which re-frames a member's
 * photograph before it goes on a card, and the member's own in Settings — and
 * both need it for the same reason. A cropper has to draw the picture into a
 * canvas, and a canvas that has drawn a CROSS-ORIGIN image is TAINTED: `toBlob`
 * and `toDataURL` then throw a SecurityError, so the framed result can never be
 * exported. The stored object lives on the platform's bucket, a different origin
 * from the app, so the browser cannot read it: `fetch('/app-storage/…')` fails
 * outright (no CORS preflight) and an `<img>` of it taints the canvas. Both were
 * reproduced in the sandbox. So the bytes come through THIS app's own server,
 * which is same-origin and holds the storage credential, and arrive as a data
 * URL the cropper can decode without tainting anything.
 *
 * Authorisation is the CALLER's job: this helper reads any key it is given.
 */
async function photoDataUrl(rawKey: string): Promise<{ dataUrl: string; contentType: string }> {
  try {
    const { bytes, contentType } = await storageReadBuffer(rawKey);
    if (bytes.length > PHOTO_MAX_BYTES) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "That photograph is larger than 5 MB and cannot be re-framed here.",
      });
    }
    return {
      dataUrl: `data:${contentType};base64,${bytes.toString("base64")}`,
      contentType,
    };
  } catch (e) {
    if (e instanceof TRPCError) throw e;
    if (e instanceof StorageError && e.code === "not_found") {
      throw new TRPCError({ code: "NOT_FOUND", message: "That photograph is no longer stored." });
    }
    if (e instanceof StorageError && e.code === "forbidden") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "That photograph key is not valid." });
    }
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "That photograph could not be read.",
    });
  }
}

export function sanitizeBasename(name: string): string {
  const last = name.split(/[/\\]/).pop() ?? "";
  const dot = last.lastIndexOf(".");
  const rawStem = dot > 0 ? last.slice(0, dot) : last;
  const rawExt = dot > 0 ? last.slice(dot + 1) : "";
  const stem = rawStem.replace(/[^A-Za-z0-9._-]/g, "").replace(/^\.+/, "") || "upload";
  const ext = rawExt.replace(/[^A-Za-z0-9]/g, "").slice(0, 10);
  return ext ? `${stem}.${ext}` : stem;
}

const filesRouter = router({
  /**
   * Store a photograph sent from the browser as base64, from the SERVER.
   *
   * Why this exists rather than the template's browser-direct PUT: the signed
   * URL points at the object bucket, and that bucket answers no CORS preflight,
   * so a browser PUT fails with "Failed to fetch" before a byte leaves the page
   * (the same PUT from Node returns 200). A photograph therefore cannot travel
   * the direct path in this app.
   *
   * The bytes are already downscaled and re-encoded to JPEG in the browser, so
   * what arrives is a few hundred KB — well inside the 128 KB tRPC body cap is
   * NOT true, which is why the client caps the encoded length and this refuses
   * anything larger with a message the member can act on.
   *
   * Ownership, size and contentType are still read back from storage by
   * `storageCommit`, so nothing here trusts the caller's claims about the file.
   */
  uploadPhoto: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(120),
        contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        /** base64 of the image bytes, no data: prefix. */
        data: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = Buffer.from(input.data, "base64");
      if (bytes.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "The photograph was empty." });
      }
      if (bytes.length > PHOTO_MAX_BYTES) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `The photograph must be 5 MB or smaller — this one is ${(bytes.length / (1024 * 1024)).toFixed(1)} MB.`,
        });
      }

      const key = `${crypto.randomUUID()}-${sanitizeBasename(input.name)}`;
      try {
        const row = await storagePutBuffer(key, bytes, input.contentType, {
          ownerId: ctx.user.id,
          name: input.name,
        });
        return { key: row.key, publicPath: `/app-storage/${row.key}` };
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        if (e instanceof StorageError && e.code === "failed") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "That file type is not accepted." });
        }
        throw e;
      }
    }),

  /**
   * Read a stored photograph back, for the ADMINISTRATOR's cropper.
   *
   * `adminProcedure`, not `protectedProcedure`: this reads any member's
   * photograph by key, and the same role that may issue the card is the one that
   * may read the picture going onto it. A member reading their OWN photograph
   * goes through `readOwnPhoto` below, which checks the key is theirs.
   */
  readPhoto: adminProcedure
    .input(z.object({ key: z.string().min(1).max(300) }))
    .query(({ input }) => photoDataUrl(input.key)),

  /**
   * Read the signed-in MEMBER's own photograph back, for their cropper.
   *
   * This is the member re-framing the picture they uploaded themselves — the one
   * case where the photograph they are about to change is theirs to see. The key
   * is checked against their own uploads first, so a member cannot read another
   * member's picture by guessing a key, and the ownership check is the same
   * `assertOwnedUpload` the profile update uses, so the two cannot drift.
   */
  readOwnPhoto: protectedProcedure
    .input(z.object({ key: z.string().min(1).max(300) }))
    .query(async ({ ctx, input }) => {
      await assertOwnedUpload(ctx.user.id, input.key.replace(/^\/+/, ""));
      return photoDataUrl(input.key);
    }),

  uploadUrl: protectedProcedure
    .input(z.object({ name: z.string().min(1), contentType: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const key = `${crypto.randomUUID()}-${sanitizeBasename(input.name)}`;
      try {
        const { uploadUrl, publicPath } = await storagePutUrl(key, input.contentType, { ownerId: ctx.user.id });
        return { key, uploadUrl, publicPath };
      } catch (e) {
        if (e instanceof StorageError && e.code === "failed") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "That file type is not accepted." });
        }
        throw e;
      }
    }),

  commit: protectedProcedure
    .input(z.object({ key: z.string().min(1), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await storageCommit(input.key, { ownerId: ctx.user.id, name: input.name });
      } catch (e) {
        if (e instanceof StorageError && e.code === "not_found") {
          throw new TRPCError({ code: "NOT_FOUND", message: "Upload not found — did the upload finish?" });
        }
        if (e instanceof StorageError && e.code === "forbidden") {
          throw new TRPCError({ code: "FORBIDDEN", message: "That key belongs to another user." });
        }
        throw e;
      }
    }),

  list: protectedProcedure.query(({ ctx }) => storageListByOwner(ctx.user.id)),

  remove: protectedProcedure
    .input(z.object({ key: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await storageDeleteOwned(ctx.user.id, input.key);
      } catch (e) {
        if (e instanceof StorageError && e.code === "forbidden") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Malformed key." });
        }
        throw e;
      }
    }),
});

// ── payment gateway: deposits and payouts ───────────────────────────────────
// Every procedure here is owner-scoped. The admin half lets the platform owner
// see what the gateway is doing and re-poll a payout that is still in flight.
const gatewayRouter = router({
  /** Is a gateway connected, on which rails, and at what rate? */
  status: protectedProcedure.query(() => g.status()),

  destinations: protectedProcedure.query(({ ctx }) => g.listPayoutAccounts(ctx.user.id)),

  addDestination: protectedProcedure
    .input(
      z.object({
        label: z.string().min(1).max(80),
        channel: z.enum(["bank", "post_office", "paytm", "bhim", "upi"]),
        holderName: z.string().min(2).max(120),
        vpa: z.string().max(120).nullish(),
        accountNumber: z.string().max(30).nullish(),
        ifsc: z.string().max(15).nullish(),
        swiftCode: z.string().max(15).nullish(),
        countryCode: z.string().length(2).nullish(),
        bankName: z.string().max(120).nullish(),
        makeDefault: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.addPayoutAccount({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  removeDestination: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.removePayoutAccount({ userId: ctx.user.id, id: input.id });
      } catch (e) {
        translate(e);
      }
    }),

  setDefaultDestination: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.setPayoutDefault({ userId: ctx.user.id, id: input.id });
      } catch (e) {
        translate(e);
      }
    }),

  orders: protectedProcedure.query(({ ctx }) => g.listOrders(ctx.user.id)),

  /**
   * What a payout of `gcc` to a destination in `countryCode` is worth in that
   * country's own money. `rate: null` means the admin has not set a rate for the
   * currency — the form then says so rather than showing a made-up figure.
   */
  quotePayout: protectedProcedure
    .input(z.object({ gcc: z.number().min(0).max(100_000_000), countryCode: z.string().length(2) }))
    .query(({ input }) => g.quotePayout({ gcc: input.gcc, countryCode: input.countryCode })),

  /** Opens a deposit order. The wallet is credited only once the gateway says paid. */
  startDeposit: protectedProcedure
    .input(
      z.object({
        gccAmount: z.number().positive().max(100_000_000),
        /** Paytm hands the user back to this URL; Razorpay ignores it. */
        callbackUrl: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.startDeposit({
          userId: ctx.user.id,
          gccAmount: input.gccAmount,
          callbackUrl: input.callbackUrl,
        });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Confirms a deposit from the browser callback. The signature is what proves
   * the payment is real; without a match nothing is credited.
   */
  confirmDeposit: protectedProcedure
    .input(
      z.object({
        reference: z.string().min(4).max(60),
        paymentId: z.string().min(4).max(80),
        signature: z.string().min(8).max(200),
        method: z.string().max(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.confirmDeposit({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /** Withdraws to a registered bank / post-office / Paytm / BHIM / UPI destination. */
  startPayout: protectedProcedure
    .input(z.object({ payoutAccountId: z.string().uuid(), gccAmount: z.number().positive().max(100_000_000) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.startPayout({
          userId: ctx.user.id,
          email: ctx.user.email,
          payoutAccountId: input.payoutAccountId,
          gccAmount: input.gccAmount,
        });
      } catch (e) {
        translate(e);
      }
    }),

  /** Re-poll one payout. Safe to call repeatedly; a settled order changes nothing. */
  syncPayout: protectedProcedure
    .input(z.object({ reference: z.string().min(4).max(60) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await g.syncPayout({ userId: ctx.user.id, reference: input.reference });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Paytm's browser callback. Public by necessity — Paytm has no session — and
   * authenticated by the CHECKSUMHASH inside the fields, which is verified with
   * the merchant key. The status is then re-checked against Paytm's own API, so
   * a forged or replayed callback credits nobody.
   */
  paytmCallback: publicProcedure
    .input(z.object({ fields: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ input }) => {
      try {
        return await g.confirmPaytmDeposit({ fields: input.fields });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * The gateway's server-to-server callback — the POST receiver.
   *
   * Public by necessity — the gateway has no session — and authenticated by the
   * HMAC over the raw body instead. A body whose signature does not verify is
   * refused and credits nobody.
   *
   * Why this is not called `webhook`: tRPC answers a GET only on a query and a
   * POST only on a mutation, and it refuses the wrong method with a 405 BEFORE
   * any of this code runs. So one path cannot be both the browser-openable
   * status page and the POST receiver. `webhook` (below) is the half a human
   * opens; this is the half the gateway posts to. Point Razorpay at
   * `/trpc/gateway.webhookPost` and set RAZORPAY_WEBHOOK_SECRET to the same
   * secret in both places.
   */
  webhookPost: publicProcedure
    .input(
      z
        .union([
          z.object({
            /** The raw request body, exactly as the gateway sent it. */
            rawBody: z.string().min(2).max(200_000),
            signature: z.string().max(200).optional(),
          }),
          z.record(z.string(), z.unknown()),
        ])
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      const { verifyWebhookSignature, webhookSecretConfigured } = await import("./services/gateway");

      // Two callers reach this endpoint and they do not look alike:
      //
      //  - the payment gateway itself, which POSTs its own JSON body and puts
      //    the HMAC in the `X-Razorpay-Signature` header. It knows nothing about
      //    tRPC, so there is no `rawBody` field to read — the body IS the event.
      //  - the app's own client, which sends the tRPC envelope with `rawBody`
      //    and `signature` as fields.
      //
      // trpcRequestGuards clones and stores the exact raw request bytes before
      // `@hono/trpc-server` consumes the stream, so HMAC verification runs
      // against the exact bytes Razorpay signed.
      let rawBody =
        input && "rawBody" in input && typeof input.rawBody === "string" ? input.rawBody : undefined;
      let signature =
        input && "signature" in input && typeof input.signature === "string" ? input.signature : undefined;
      let isTest = false;
      if (!rawBody) {
        const c = ctx.c as unknown as { req?: { text?: () => Promise<string>; header?: (n: string) => string | undefined } } | undefined;
        rawBody = getRawWebhookBody(ctx.c);
        if (!rawBody && c?.req?.text) {
          try {
            rawBody = await c.req.text();
          } catch {
            rawBody = undefined;
          }
        }
        if (!rawBody && input && typeof input === "object") {
          rawBody = JSON.stringify(input);
        }
        signature =
          signature ??
          c?.req?.header?.("x-razorpay-signature") ??
          c?.req?.header?.("x-webhook-signature");
        // The console's own test button marks its POST, so a test is never
        // mistaken for a real callback from the gateway in the audit trail.
        isTest = c?.req?.header?.("x-gcc-test-webhook") === "1";
      }

      if (!rawBody || rawBody.length < 2) {
        await g.recordWebhookEvent({
          outcome: "malformed",
          signatureOk: false,
          isTest,
          bodyBytes: rawBody?.length ?? 0,
          detail: "Empty body \u2014 nothing to verify.",
        });
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Webhook body was empty. POST the gateway's JSON body to this URL.",
        });
      }
      if (!verifyWebhookSignature(rawBody, signature)) {
        // Recorded, not just refused: a run of these is how an operator sees
        // that the secret in the gateway's dashboard does not match this app's.
        await g.recordWebhookEvent({
          outcome: "refused",
          signatureOk: false,
          isTest,
          bodyBytes: rawBody.length,
          detail: webhookSecretConfigured()
            ? "Signature did not match the configured secret."
            : "No signing secret is configured, so no callback can verify.",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Webhook signature did not verify." });
      }
      let event: {
        event?: string;
        payload?: {
          payment?: { entity?: { id?: string; order_id?: string; status?: string; method?: string } };
          payout?: { entity?: { id?: string; reference_id?: string; status?: string } };
        };
      };
      try {
        event = JSON.parse(rawBody);
      } catch {
        await g.recordWebhookEvent({
          outcome: "malformed",
          signatureOk: true,
          isTest,
          bodyBytes: rawBody.length,
          detail: "Signature verified but the body was not JSON.",
        });
        throw new TRPCError({ code: "BAD_REQUEST", message: "Webhook body was not JSON." });
      }

      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        // Find the order by the gateway's order id, then settle it.
        const reference = await g.referenceForGatewayRef(payment.order_id);
        if (reference) {
          const settled = await g.settleDeposit({
            reference,
            paymentId: payment.id,
            method: payment.method,
            gatewayStatus: payment.status ?? "captured",
          });
          await g.recordWebhookEvent({
            event: event.event ?? null,
            outcome: "settled",
            signatureOk: true,
            isTest,
            reference,
            gatewayRef: payment.id ?? payment.order_id,
            amount: settled.credited ?? 0,
            bodyBytes: rawBody.length,
            detail:
              settled.credited > 0
                ? `Credited ${settled.credited} GCC to ${reference}.`
                : `${reference} was already settled \u2014 nothing credited.`,
          });
          return settled;
        }
      }

      const payout = event.payload?.payout?.entity;
      if (payout?.reference_id) {
        const owner = await g.orderOwner(payout.reference_id);
        if (owner) {
          const synced = await g.syncPayout({ userId: owner, reference: payout.reference_id });
          await g.recordWebhookEvent({
            event: event.event ?? null,
            outcome: "settled",
            signatureOk: true,
            reference: payout.reference_id,
            gatewayRef: payout.id ?? null,
            bodyBytes: rawBody.length,
            detail: `Payout ${payout.reference_id} re-polled: ${synced.status}.`,
          });
          return synced;
        }
      }

      await g.recordWebhookEvent({
        event: event.event ?? null,
        outcome: "ignored",
        signatureOk: true,
        isTest,
        amount: 0,
        gatewayRef: payment?.id ?? payout?.id ?? null,
        bodyBytes: rawBody.length,
        detail: "Signature verified, but the event named no order this app holds.",
      });
      return { status: "ignored" as const, credited: 0 };
    }),

  /**
   * The webhook endpoint as a browser sees it.
   *
   * Opening the webhook URL used to answer 405 "Unsupported GET-request to
   * mutation procedure" — tRPC's method check, not a fault in the endpoint —
   * which reads like the endpoint is broken when it is not. A GET is answered
   * only by a query, so the human-facing half is this one: it returns 200 with
   * what the endpoint is, whether the signing secret is configured, and the
   * exact URL to paste into the gateway's dashboard.
   *
   * It reads no body and changes nothing, so it is safe to open, refresh or
   * monitor.
   */
  webhook: publicProcedure.query(async () => {
    const { gatewayStatus } = await import("./services/gateway");
    const st = gatewayStatus();
    return {
      ok: true,
      endpoint: "gateway.webhook",
      accepts: "POST",
      postUrl: "/trpc/gateway.webhookPost",
      signatureConfigured: st.hasWebhookSecret,
      message: st.hasWebhookSecret
        ? "This is the Global Consumer Coin gateway webhook. It accepts POST callbacks from the payment gateway at /trpc/gateway.webhookPost. The signing secret is configured, so a body whose signature does not verify is refused and credits nobody."
        : "This is the Global Consumer Coin gateway webhook (accepts POST at /trpc/gateway.webhookPost). The platform is currently running in Direct Bank & Manual Settlement Mode, so unsigned callbacks are refused safely. If you later enable Razorpay automation, set RAZORPAY_WEBHOOK_SECRET in Settings → Secrets.",
    };
  }),
});

const gatewayAdminRouter = router({
  status: adminProcedure.query(() => g.status()),

  summary: adminProcedure.query(() => g.gatewaySummary()),

  /**
   * The last callbacks the gateway sent, newest first — time, event, outcome.
   * `last` is null when nothing has ever arrived, which is a different answer
   * from "the last one was refused", and the console says so.
   */
  webhookEvents: adminProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional())
    .query(({ input }) => g.recentWebhookEvents(input?.limit ?? 20)),

  /**
   * Sends a signed sample event to this app's OWN webhook endpoint, over real
   * HTTP, so the admin can prove the whole path works without waiting for a
   * customer to pay.
   *
   * It is a real test, not a simulation: the body is signed with the configured
   * secret exactly as the gateway signs it, POSTed to the live endpoint, and the
   * endpoint's own answer is returned. The sample names an order that does not
   * exist, so the honest outcome is `ignored` — signature verified, nothing
   * credited. That is the point: it proves the signature path without moving
   * money.
   *
   * With no secret configured there is nothing to sign with, so it refuses and
   * says so rather than sending an unsigned body that would only be refused.
   */
  sendTestWebhook: adminProcedure.mutation(async () => {
    const { signWebhookBody, selfWebhookUrl, webhookSecretConfigured } = await import(
      "./services/gateway"
    );
    if (!webhookSecretConfigured()) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "No signing secret is configured, so there is nothing to sign a test with. Add RAZORPAY_WEBHOOK_SECRET in AI Studio → Settings → Secrets (or runtime .env) first.",
      });
    }

    const stamp = Date.now().toString(36).toUpperCase();
    const body = JSON.stringify({
      event: "payment.captured",
      // A deliberately unknown order: the endpoint must verify the signature and
      // then credit nobody, which is exactly what a test should prove.
      payload: {
        payment: {
          entity: {
            id: `pay_TEST${stamp}`,
            order_id: `order_TEST${stamp}`,
            status: "captured",
            method: "test",
          },
        },
      },
    });
    const signature = signWebhookBody(body);
    const url = selfWebhookUrl();

    let status = 0;
    let answer = "";
    try {
      const res = await outboundFetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": signature ?? "",
          // Marks the audit row as a console test, so a test is never mistaken
          // for a real callback from the gateway.
          "x-gcc-test-webhook": "1",
        },
        body,
        timeoutMs: 8_000,
      });
      status = res.status;
      answer = (await res.text()).slice(0, 400);
    } catch (e) {
      const detail = e instanceof Error ? e.message : "the request failed";
      await g.recordWebhookEvent({
        event: "payment.captured",
        outcome: "refused",
        signatureOk: true,
        bodyBytes: body.length,
        detail: `Test webhook could not be delivered to ${url}: ${detail}`,
        isTest: true,
      });
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `The test could not reach this app's own webhook at ${url}: ${detail}`,
      });
    }

    return {
      ok: status >= 200 && status < 300,
      status,
      url,
      signatureSent: Boolean(signature),
      answer,
      note:
        status >= 200 && status < 300
          ? "The endpoint accepted the signed test event. It names an order that does not exist, so the correct outcome is 'ignored' — signature verified, nothing credited. Check the list below for the new row."
          : "The endpoint refused the test event. The status and body above say why.",
    };
  }),

  orders: adminProcedure
    .input(z.object({ direction: z.enum(["deposit", "payout"]).optional() }).optional())
    .query(({ input }) => g.listAllOrders({ direction: input?.direction })),

  /**
   * Every gateway order as a reconciliation CSV. Returns the file body as text
   * plus its row count, so the console can show what it downloaded and say so
   * when the export bound was hit.
   */
  exportCsv: adminProcedure
    .input(z.object({ direction: z.enum(["deposit", "payout"]).optional() }).optional())
    .query(({ input }) => g.ordersToCsv({ direction: input?.direction })),

  /** Re-poll any account's payout from the console. */
  syncPayout: adminProcedure
    .input(z.object({ reference: z.string().min(4).max(60) }))
    .mutation(async ({ input }) => {
      try {
        return await g.syncPayout({ userId: (await g.orderOwner(input.reference)) ?? "", reference: input.reference });
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Marks a converted payout as paid, after the admin has actually sent the local
   * money from their own bank. This is the only thing that releases the hold on a
   * non-INR payout — nothing marks it paid on its own.
   */
  settleManualPayout: adminProcedure
    .input(
      z.object({
        reference: z.string().min(4).max(60),
        bankReference: z.string().max(80).optional(),
        failed: z.boolean().optional(),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await g.settleManualPayout(input);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Confirms or rejects a built-in deposit order in GCC Built-in Settlement
   * Mode, crediting the member wallet atomically once.
   */
  settleDeposit: adminProcedure
    .input(
      z.object({
        reference: z.string().min(4).max(60),
        bankReference: z.string().max(80).optional(),
        failed: z.boolean().optional(),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await g.settleBuiltInDeposit(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** Every exchange rate on file, with the source each one came from. */
  fxRates: adminProcedure.query(() => fx.listFxRates()),

  /** Where rates come from, and how fresh the live feed is. */
  fxFeed: adminProcedure.query(() => fx.fxFeedStatus()),

  /** Turn the live feed on or off. */
  setFxRateSource: adminProcedure
    .input(z.object({ source: z.enum(["manual", "live"]) }))
    .mutation(async ({ input }) => {
      try {
        return await fx.setFxRateSource(input.source);
      } catch (e) {
        translate(e);
      }
    }),

  /** Pull the live rates now. Refused while the feed is off. */
  refreshFxRates: adminProcedure.mutation(async () => {
    try {
      return await fx.refreshFxRates();
    } catch (e) {
      translate(e);
    }
  }),

  /**
   * Set or update one currency's rate. `perUsd` is units per 1 US dollar. A rate
   * set here is a manual override, which the feed will not overwrite.
   */
  setFxRate: adminProcedure
    .input(
      z.object({
        currency: z.string().length(3),
        perUsd: z.number().positive().max(1_000_000),
        note: z.string().max(200).nullish(),
        source: z.enum(["manual", "live"]).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await fx.setFxRate(input);
      } catch (e) {
        translate(e);
      }
    }),

  deleteFxRate: adminProcedure
    .input(z.object({ currency: z.string().length(3) }))
    .mutation(async ({ input }) => {
      try {
        return await fx.deleteFxRate(input.currency);
      } catch (e) {
        translate(e);
      }
    }),
});

// ── i18n: the 195 languages and machine translation of the interface ────────
//
// The client sends the English strings it is about to render and gets them back
// in the chosen language. Every translation is cached server-side, so a string
// is machine translated once and then served from the database.
const i18nRouter = router({
  languages: publicProcedure.query(() => LANGUAGES),

  /** The signed-in user's own language choice, so the app opens in it. */
  myLanguage: protectedProcedure.query(async ({ ctx }) => {
    const [p] = await db
      .select({ language: profiles.language })
      .from(profiles)
      .where(eq(profiles.userId, ctx.user.id))
      .limit(1);
    return p?.language ?? null;
  }),

  /** The signed-in user's saved language and country for cross-device defaults. */
  myPreferences: protectedProcedure.query(async ({ ctx }) => {
    const [p] = await db
      .select({ language: profiles.language, countryCode: profiles.countryCode })
      .from(profiles)
      .where(eq(profiles.userId, ctx.user.id))
      .limit(1);
    return {
      language: p?.language ?? null,
      countryCode: p?.countryCode ?? null,
    };
  }),

  /** Persist a signed-in user's language choice across devices and sessions. */
  setMyLanguage: protectedProcedure
    .input(z.object({ lang: z.string().min(2).max(10) }))
    .mutation(async ({ ctx, input }) => {
      if (!isSupportedLanguage(input.lang)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Unsupported language code." });
      }
      await db
        .update(profiles)
        .set({ language: input.lang })
        .where(eq(profiles.userId, ctx.user.id));
      return { language: input.lang };
    }),

  /** Cached coverage summary across all 195 countries and supported languages. */
  coverage: publicProcedure.query(() => getTranslationCoverage()),

  /** Backwards-compatible GET translation endpoint. */
  translate: publicProcedure
    .input(
      z.object({
        lang: z.string().min(2).max(10),
        texts: z.array(z.string()).max(400),
      }),
    )
    .query(async ({ input }) => {
      if (!isSupportedLanguage(input.lang)) return {} as Record<string, string>;
      return translateStrings(input.texts, input.lang);
    }),

  /** Preferred POST batch translation endpoint (no URL length limit). */
  translateBatch: publicProcedure
    .input(
      z.object({
        lang: z.string().min(2).max(10),
        texts: z.array(z.string()).max(400),
      }),
    )
    .mutation(async ({ input }) => {
      if (!isSupportedLanguage(input.lang)) {
        return {
          translations: {} as Record<string, string>,
          cachedCount: 0,
          freshCount: 0,
          failedCount: 0,
          provider: "none" as const,
          error: "Unsupported language code.",
        };
      }
      return translateStringsWithMeta(input.texts, input.lang);
    }),
});

// ── cross-border payments ────────────────────────────────────────────────────
// A transfer that leaves the coin system: the coins are converted into the
// destination country's money and paid to a bank, post office, UPI / Paytm /
// BHIM handle or crypto wallet — or, on the one rail that does not leave, to
// another GCC wallet. Every procedure is owner-scoped.
const crossBorderRouter = router({
  /** Price a payment and freeze the price. A currency with no rate is not priced. */
  quote: protectedProcedure
    .input(
      z.object({
        rail: z.string().min(2).max(20),
        destCountry: z.string().length(2),
        gccAmount: z.number().min(0).max(100_000_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await xb.quote({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  /** Send against a frozen quote. The coins are held; a refusal releases them. */
  send: protectedProcedure
    .input(
      z.object({
        quoteId: z.string().uuid(),
        destAddress: z.string().min(3).max(200),
        holderName: z.string().max(120).optional(),
        bankName: z.string().max(120).optional(),
        network: z.string().max(20).optional(),
        note: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await xb.send({ userId: ctx.user.id, email: ctx.user.email, ...input });
      } catch (e) {
        translate(e);
      }
    }),

  list: protectedProcedure.query(({ ctx }) => xb.list(ctx.user.id)),

  /** Cancel a pending transfer that has not been handed to the gateway. */
  cancel: protectedProcedure
    .input(z.object({ transferId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await xb.cancel({ userId: ctx.user.id, transferId: input.transferId });
      } catch (e) {
        translate(e);
      }
    }),
});

const crossBorderAdminRouter = router({
  list: adminProcedure.query(() => xb.listAll()),

  /** Cross-border payments the refund sweep returned automatically. */
  autoRefunded: adminProcedure.query(() => xb.listAutoRefunded()),

  /** Every rail's daily ceiling, plus the account-wide ceiling across all rails. */
  limits: adminProcedure.query(() => xb.limitsOverview()),

  /** Sets one rail's daily ceiling. Zero removes the ceiling on that rail. */
  setLimit: adminProcedure
    .input(z.object({ rail: z.string().min(2).max(20), dailyLimitGcc: z.number().min(0).max(1_000_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return await xb.setLimit(input);
      } catch (e) {
        translate(e);
      }
    }),

  /** Sets the account-wide ceiling across every rail. Zero removes it. */
  setAccountCap: adminProcedure
    .input(z.object({ dailyCapGcc: z.number().min(0).max(1_000_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return await xb.setAccountCap(input.dailyCapGcc);
      } catch (e) {
        translate(e);
      }
    }),

  /**
   * Marks a manual cross-border transfer as actually paid, after the platform
   * owner has sent the local money from their own bank. This is the only thing
   * that releases the hold on a non-INR transfer.
   */
  settle: adminProcedure
    .input(
      z.object({
        transferId: z.string().uuid(),
        bankReference: z.string().max(80).optional(),
        failed: z.boolean().optional(),
        reason: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await xb.settleManual(input);
      } catch (e) {
        translate(e);
      }
    }),
});

// ── deposit claims: the channels the gateway does not cover ──────────────────
// A bank transfer into the bank's own account, a post-office deposit, or USDT to
// a receiving address arrives with nothing calling back. The consumer files a
// claim; an administrator confirms the money landed and credits it. The claim
// itself never touches a balance — see `decideDepositClaim` in db.ts.
const depositRouter = router({
  /** Where money can be sent, per channel, read from configuration. */
  channels: protectedProcedure.query(() => dc.depositChannels()),

  /** This account's own claims, newest first. */
  claims: protectedProcedure.query(({ ctx }) => dc.listDepositClaims(ctx.user.id)),

  /** Files a claim. Pending until an administrator confirms the money arrived. */
  claim: protectedProcedure
    .input(
      z.object({
        channel: z.enum(["bank", "post_office", "crypto", "upi"]),
        network: z.enum(["trc20", "erc20", "bep20", "polygon"]).nullish(),
        amount: z.number().positive().max(100_000_000),
        reference: z.string().min(4).max(120),
        note: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await dc.createDepositClaim({ userId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),
});

const depositAdminRouter = router({
  /** Every claim, newest first, with the claimant and their wallet. */
  claims: adminProcedure.query(() => dc.listDepositClaimsAdmin()),

  /**
   * Confirms the money arrived and credits it, or rejects the claim. `amount`
   * lets the administrator credit what actually landed; it may not exceed the
   * claim. Guarded on `pending`, so a double decision credits once.
   */
  decide: adminProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        decision: z.enum(["credit", "reject"]),
        amount: z.number().positive().max(100_000_000).optional(),
        note: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await dc.decideDepositClaim({ adminUserId: ctx.user.id, ...input });
      } catch (e) {
        translate(e);
      }
    }),
});

// ── §7 — the approval gate's own procedures ─────────────────────────────────
//
// These are the ONLY procedures the gate never holds (see UNGATED_PATHS): if
// approving were itself a change awaiting approval, the gate would deadlock and
// nobody could ever nominate the first approver.
//
// Who may do what:
// - `nominateApprover` — any administrator. This is the one-click "I am the Ex
//   Site Quality Manager" the console offers while the gate is unconfigured.
// - `setApprovalScope` — the designated approver only, once one exists. The
//   person the gate protects must be the one who widens or narrows it; letting
//   the held administrator widen it would make the setting decorative.
// - `approve` / `reject` — the designated approver only.
const approvalsRouter = router({
  /** The policy, plus what is waiting. The console reads this on every page. */
  policy: protectedProcedure.query(async ({ ctx }) => {
    const policy = await ap.getApprovalPolicy();
    const pending = await ap.pendingChangeCount();
    return {
      ...policy,
      pending,
      /** Is the caller the designated approver? Drives the page's controls. */
      isApprover: policy.approverUserId !== null && policy.approverUserId === ctx.user.id,
      /** May the caller nominate? Any admin, while nobody is designated. */
      canNominate: ctx.user.role === "admin",
    };
  }),

  list: protectedProcedure
    .input(z.object({ status: z.enum(["pending", "approved", "rejected", "failed"]).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const policy = await ap.getApprovalPolicy();
      const isApprover = policy.approverUserId !== null && policy.approverUserId === ctx.user.id;
      if (!isApprover && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the administrator or the approver can read the approvals queue." });
      }
      return ap.listChangeRequests(input?.status);
    }),

  /** Designate the approver. `null` clears it, which turns the gate off. */
  nominateApprover: protectedProcedure
    .input(z.object({ userId: z.string().uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only an administrator can designate the approver." });
      }
      try {
        return await ap.nominateApprover(input.userId);
      } catch (e) {
        translate(e);
      }
    }),

  /** Widen the gate to everything, or narrow it back to administrative changes. */
  setApprovalScope: protectedProcedure
    .input(z.object({ scope: z.enum(["admin", "all"]) }))
    .mutation(async ({ ctx, input }) => {
      const policy = await ap.getApprovalPolicy();
      if (policy.approverUserId && policy.approverUserId !== ctx.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the designated approver can change how wide the gate is.",
        });
      }
      if (!policy.approverUserId && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only an administrator can change the gate's scope." });
      }
      if (!isApprovalScope(input.scope)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown approval scope." });
      }
      return ap.setApprovalScope(input.scope as ApprovalScope);
    }),

  /**
   * Approve a held change — which EXECUTES it through the real router.
   *
   * The stored (path, input) is replayed with `approvalReplay: true`, so the
   * procedure's own validation, guards and money paths all run exactly as they
   * would have for the original caller. The replay flag is set here, server-side;
   * it is never read from client input.
   *
   * The claim is guarded on `status = 'pending'`, so two approvers clicking at
   * once cannot execute the same action twice.
   */
  approve: protectedProcedure
    .input(z.object({ id: z.string().uuid(), note: z.string().max(300).optional() }))
    .mutation(async ({ ctx, input }) => {
      const policy = await ap.getApprovalPolicy();
      if (!policy.approverUserId || policy.approverUserId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the designated approver can approve a change." });
      }

      const req = await ap.getChangeRequest(input.id);
      if (!req) throw new TRPCError({ code: "NOT_FOUND", message: "That change request does not exist." });
      if (req.status !== "pending") {
        throw new TRPCError({ code: "CONFLICT", message: `That change was already ${req.status}.` });
      }

      const claimed = await ap.claimChangeRequest(input.id, ctx.user.id);
      if (!claimed) {
        throw new TRPCError({ code: "CONFLICT", message: "That change was already decided by someone else." });
      }

      // Replay through the real router. `approvalReplay` is what stops the gate
      // from holding its own replay.
      const caller = appRouter.createCaller({
        ...ctx,
        approvalReplay: true,
      } as unknown as typeof ctx);

      try {
        const result = await runStoredAction(caller, req.path, req.input);
        const note = input.note?.trim()
          ? `${input.note.trim()} — executed.`
          : "Executed.";
        await ap.recordChangeOutcome(input.id, true, note);
        return { ok: true, path: req.path, result };
      } catch (e) {
        const message = e instanceof Error ? e.message : "The action failed.";
        await ap.recordChangeOutcome(input.id, false, message);
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Approved, but the action failed: ${message}`,
        });
      }
    }),

  /** Reject a held change. A note is required — a rejection with no reason is not a record. */
  reject: protectedProcedure
    .input(z.object({ id: z.string().uuid(), note: z.string().min(1).max(300) }))
    .mutation(async ({ ctx, input }) => {
      const policy = await ap.getApprovalPolicy();
      if (!policy.approverUserId || policy.approverUserId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the designated approver can reject a change." });
      }
      const ok = await ap.rejectChangeRequest(input.id, ctx.user.id, input.note.trim());
      if (!ok) {
        throw new TRPCError({ code: "CONFLICT", message: "That change was already decided." });
      }
      return { ok: true };
    }),
});

/**
 * Execute a stored action by its procedure path.
 *
 * The path is a dotted tRPC path (`admin.setPlantationRate`). It is resolved
 * against the real router object, so an unknown path fails loudly rather than
 * silently doing nothing — a stored action that cannot be replayed must be
 * visible as a failure, not as a success.
 */
async function runStoredAction(
  caller: Record<string, unknown>,
  path: string,
  input: unknown,
): Promise<unknown> {
  const parts = path.split(".");
  let node: unknown = caller;
  for (const part of parts) {
    // tRPC's caller is a recursive Proxy that is CALLABLE at every level, so a
    // sub-router is a function, not a plain object — accept both. And resolve by
    // property ACCESS, not `in`: the proxy does not trap `has`, so `part in node`
    // is false for every real procedure.
    if (node === null || (typeof node !== "object" && typeof node !== "function")) {
      throw new Error(`Unknown procedure: ${path}`);
    }
    node = (node as Record<string, unknown>)[part];
    if (node === undefined) throw new Error(`Unknown procedure: ${path}`);
  }
  if (typeof node !== "function") throw new Error(`Not a procedure: ${path}`);
  return (node as (i: unknown) => Promise<unknown>).call(null, input);
}

// ── consumer data received from another GCC Wallet site ──────────────────────
// The receiving half of the "Share to site" button on /wallet/export. The
// sending site POSTs the consumer's export document here; this site validates
// its shape and stores it whole, as received, for a person to read. It is not
// merged into any account, wallet or ledger on this side — see
// server/consumer-intake.ts for why.
const consumerDataRouter = router({
  /**
   * Accept one consumer export document. Public: the sending site is another
   * deployment with no account here. The document is validated (format marker,
   * version, size) and stored; nothing in it is trusted for money or identity.
   */
  receive: publicProcedure
    .input(
      z.object({
        document: z.unknown(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { receiveConsumerData, IntakeError } = await import("./consumer-intake");
      try {
        const result = await receiveConsumerData(input.document, {
          receivedFrom: clientIp(ctx.c),
        });
        return { received: true as const, id: result.id, bytes: result.bytes };
      } catch (e) {
        if (e instanceof IntakeError) {
          throw new TRPCError({
            code: e.code === "PAYLOAD_TOO_LARGE" ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
            message: e.message,
          });
        }
        throw e;
      }
    }),

  /**
   * One chunk of a large export. The sender splits the JSON text into chunks
   * under the 128 KB request cap, posts each here, then calls `receiveComplete`.
   */
  receiveChunk: publicProcedure
    .input(
      z.object({
        uploadId: z.string().uuid(),
        idx: z.number().int().min(0).max(63),
        data: z.string().min(1).max(60_000),
      }),
    )
    .mutation(async ({ input }) => {
      const { storeConsumerChunk, IntakeError } = await import("./consumer-intake");
      try {
        return await storeConsumerChunk(input.uploadId, input.idx, input.data);
      } catch (e) {
        if (e instanceof IntakeError) {
          throw new TRPCError({
            code: e.code === "PAYLOAD_TOO_LARGE" ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
            message: e.message,
          });
        }
        throw e;
      }
    }),

  /** Joins the chunks of one upload and stores the document. */
  receiveComplete: publicProcedure
    .input(z.object({ uploadId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { completeConsumerUpload, IntakeError } = await import("./consumer-intake");
      try {
        const result = await completeConsumerUpload(input.uploadId, {
          receivedFrom: clientIp(ctx.c),
        });
        return { received: true as const, id: result.id, bytes: result.bytes };
      } catch (e) {
        if (e instanceof IntakeError) {
          throw new TRPCError({
            code: e.code === "PAYLOAD_TOO_LARGE" ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
            message: e.message,
          });
        }
        throw e;
      }
    }),

  /** What has arrived, newest first, without the full payloads. Admin only. */
  list: adminProcedure.query(async () => {
    const { listConsumerIntake } = await import("./consumer-intake");
    return listConsumerIntake(100);
  }),

  /** One received document with its full payload. Admin only. */
  get: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ input }) => {
      const { getConsumerIntake } = await import("./consumer-intake");
      const row = await getConsumerIntake(input.id);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "No such received document." });
      return row;
    }),
});

const flightsRouter = router({
  catalog: publicProcedure.query(async () => fl.getAviationCatalog()),
  search: publicProcedure
    .input(
      z.object({
        originIata: z.string().min(3).max(4),
        destIata: z.string().min(3).max(4),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        returnDate: z.string().nullable().optional(),
        tripType: z.enum(["one_way", "round_trip"]).default("one_way"),
        cabinClass: z.enum(["economy", "premium_economy", "business", "first"]).default("economy"),
        passengers: z.number().int().min(1).max(6).default(1),
        airlineCode: z.string().max(4).optional(),
        aircraftId: z.string().max(40).optional(),
        scope: z.enum(["all", "domestic", "international"]).default("all"),
        nonStopOnly: z.boolean().default(false),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => fl.searchFlights(input).catch(translate)),
  book: protectedProcedure
    .input(
      z.object({
        offerId: z.string().min(3).max(120),
        originIata: z.string().min(3).max(4),
        destIata: z.string().min(3).max(4),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        returnDate: z.string().nullable().optional(),
        tripType: z.enum(["one_way", "round_trip"]),
        cabinClass: z.enum(["economy", "premium_economy", "business", "first"]),
        airlineCode: z.string().max(4).optional(),
        aircraftId: z.string().max(40).optional(),
        scope: z.enum(["all", "domestic", "international"]).default("all"),
        currency: z.string().min(3).max(4).optional(),
        passengers: z
          .array(
            z.object({
              fullName: z.string().min(2).max(120),
              passportOrId: z.string().min(4).max(40),
              nationality: z.string().min(2).max(60),
              seat: z.string().max(6).optional(),
            }),
          )
          .min(1)
          .max(6),
        contactEmail: z.string().email().max(160),
        contactPhone: z.string().max(40).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      fl.bookFlight({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myBookings: protectedProcedure.query(async ({ ctx }) =>
    fl.listUserBookings(ctx.user.id).catch(translate),
  ),
  checkIn: protectedProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        seats: z.array(z.string().max(6)).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      fl.checkInFlight({ userId: ctx.user.id, bookingId: input.bookingId, seats: input.seats }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      fl.cancelFlightBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
});

const flightsAdminRouter = router({
  list: adminProcedure.query(async () => fl.listAllFlightBookings().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["complete", "refund"]),
      }),
    )
    .mutation(async ({ input }) => fl.adminUpdateFlightBooking(input).catch(translate)),
});

const fuelGradeSchema = z.enum([
  "unleaded_91",
  "super_95",
  "high_octane_98",
  "diesel_b7",
  "premium_diesel",
  "cng",
  "lpg_autogas",
  "lng",
  "ev_dc_fast",
  "hydrogen_h2",
  "cooking_lpg",
]);

const fuelRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    fuel.getFuelCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  quotes: publicProcedure
    .input(
      z.object({
        gradeId: fuelGradeSchema.default("super_95"),
        quantityUnits: z.number().min(1).max(5000).default(25),
        scope: z.enum(["all", "domestic", "international"]).default("all"),
        countryCode: z.string().max(4).optional(),
        brandCode: z.string().max(10).optional(),
        query: z.string().max(80).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      fuel.searchFuelQuotes({ ...input, userId: ctx.user?.id ?? null }).catch(translate),
    ),
  purchase: protectedProcedure
    .input(
      z.object({
        stationId: z.string().min(3).max(60),
        gradeId: fuelGradeSchema,
        quantityUnits: z.number().min(1).max(5000),
        pumpNumber: z.string().min(1).max(24).default("Bay 01"),
        vehiclePlate: z.string().max(24).nullable().optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      fuel.purchaseFuel({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myPurchases: protectedProcedure.query(async ({ ctx }) =>
    fuel.listUserFuelPurchases(ctx.user.id).catch(translate),
  ),
  markDispensed: protectedProcedure
    .input(z.object({ purchaseId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      fuel.markFuelDispensed({ userId: ctx.user.id, purchaseId: input.purchaseId }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ purchaseId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      fuel.cancelFuelPurchase({ userId: ctx.user.id, purchaseId: input.purchaseId }).catch(translate),
    ),
});

const fuelAdminRouter = router({
  list: adminProcedure.query(async () => fuel.listAllFuelPurchases().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        purchaseId: z.string().uuid(),
        action: z.enum(["complete", "refund"]),
      }),
    )
    .mutation(async ({ input }) => fuel.adminUpdateFuelPurchase(input).catch(translate)),
});

const propertyTypeSchema = z.enum(["all", "hotel", "motel", "resort", "serviced_apartment", "hostel", "inn"]);
const roomCategorySchema = z.enum(["standard", "twin_motel", "deluxe", "executive_suite", "family_villa", "presidential"]);
const boardBasisSchema = z.enum(["room_only", "breakfast", "half_board", "all_inclusive"]);

const hotelsRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    hotels.getHotelCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  search: publicProcedure
    .input(
      z.object({
        checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        roomCategory: roomCategorySchema.default("standard"),
        boardBasis: boardBasisSchema.default("breakfast"),
        roomsCount: z.number().int().min(1).max(10).default(1),
        guestsCount: z.number().int().min(1).max(20).default(2),
        scope: z.enum(["all", "domestic", "international"]).default("all"),
        propertyType: propertyTypeSchema.default("all"),
        countryCode: z.string().max(4).optional(),
        chainCode: z.string().max(10).optional(),
        minStars: z.number().int().min(1).max(5).optional(),
        freeParkingOnly: z.boolean().default(false),
        query: z.string().max(80).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      hotels.searchHotels({ ...input, userId: ctx.user?.id ?? null }).catch(translate),
    ),
  book: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().min(3).max(60),
        checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        roomCategory: roomCategorySchema,
        boardBasis: boardBasisSchema,
        roomsCount: z.number().int().min(1).max(10).default(1),
        guestsCount: z.number().int().min(1).max(20).default(2),
        leadGuestName: z.string().min(2).max(120),
        guestIdDoc: z.string().min(4).max(40),
        contactEmail: z.string().email().max(160),
        specialRequest: z.string().max(240).nullable().optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      hotels.bookHotel({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myBookings: protectedProcedure.query(async ({ ctx }) =>
    hotels.listUserHotelBookings(ctx.user.id).catch(translate),
  ),
  checkIn: protectedProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        roomPreference: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      hotels.checkInHotel({ userId: ctx.user.id, bookingId: input.bookingId, roomPreference: input.roomPreference }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      hotels.cancelHotelBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
});

const hotelsAdminRouter = router({
  list: adminProcedure.query(async () => hotels.listAllHotelBookings().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["complete", "refund"]),
      }),
    )
    .mutation(async ({ input }) => hotels.adminUpdateHotelBooking(input).catch(translate)),
});

const cabRideTypeSchema = z.enum(["city_cab", "airport_transfer", "outstation", "hourly_rental"]);
const cabVehicleClassSchema = z.enum([
  "auto_tuk",
  "moto_bike",
  "hatchback_mini",
  "sedan_prime",
  "suv_xl",
  "ev_green",
  "luxury_chauffeur",
]);

const cabsRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    cabs.getCabCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  quotes: publicProcedure
    .input(
      z.object({
        rideType: cabRideTypeSchema.default("city_cab"),
        vehicleClass: cabVehicleClassSchema.default("sedan_prime"),
        distanceKm: z.number().min(1).max(1200).default(12),
        passengersCount: z.number().int().min(1).max(6).default(1),
        scope: z.enum(["all", "domestic", "international"]).default("all"),
        countryCode: z.string().max(4).optional(),
        operatorCode: z.string().max(12).optional(),
        query: z.string().max(80).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      cabs.searchCabQuotes({ ...input, userId: ctx.user?.id ?? null }).catch(translate),
    ),
  book: protectedProcedure
    .input(
      z.object({
        fleetId: z.string().min(3).max(60),
        rideType: cabRideTypeSchema,
        vehicleClass: cabVehicleClassSchema,
        distanceKm: z.number().min(1).max(1200),
        passengersCount: z.number().int().min(1).max(6).default(1),
        pickupAddress: z.string().min(3).max(200),
        dropoffAddress: z.string().min(3).max(200),
        pickupDateTime: z.string().min(2).max(60).default("Immediate Dispatch"),
        riderName: z.string().min(2).max(120),
        riderPhone: z.string().min(6).max(32),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      cabs.bookCab({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myBookings: protectedProcedure.query(async ({ ctx }) =>
    cabs.listUserCabBookings(ctx.user.id).catch(translate),
  ),
  updateStatus: protectedProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["start", "complete"]),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      cabs.startOrCompleteCabRide({ userId: ctx.user.id, bookingId: input.bookingId, action: input.action }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      cabs.cancelCabBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
});

const cabsAdminRouter = router({
  list: adminProcedure.query(async () => cabs.listAllCabBookings().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["complete", "refund"]),
      }),
    )
    .mutation(async ({ input }) => cabs.adminUpdateCabBooking(input).catch(translate)),
});

const groceryFulfilmentSchema = z.enum(["express_delivery", "scheduled_delivery", "store_pickup"]);
const groceryLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(50),
});

const groceriesRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    groceries.getGroceryCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  stores: publicProcedure
    .input(
      z.object({
        countryCode: z.string().max(4).optional(),
        region: z.string().max(40).optional(),
        query: z.string().max(80).optional(),
      }).optional(),
    )
    .query(async ({ input }) =>
      groceries.listGroceryStores(input ?? {}).catch(translate),
    ),
  quote: publicProcedure
    .input(
      z.object({
        storeId: z.string().min(3).max(60),
        items: z.array(groceryLineSchema).min(1).max(50),
        fulfilmentMode: groceryFulfilmentSchema.default("express_delivery"),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => groceries.getGroceryOrderQuote(input).catch(translate)),
  placeOrder: protectedProcedure
    .input(
      z.object({
        storeId: z.string().min(3).max(60),
        items: z.array(groceryLineSchema).min(1).max(50),
        fulfilmentMode: groceryFulfilmentSchema,
        deliveryAddress: z.string().max(240).default(""),
        deliveryWindow: z.string().max(80).default(""),
        recipientName: z.string().min(2).max(120),
        recipientPhone: z.string().min(6).max(32),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      groceries.placeGroceryOrder({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myOrders: protectedProcedure.query(async ({ ctx }) =>
    groceries.listUserGroceryOrders(ctx.user.id).catch(translate),
  ),
  confirmDelivery: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      groceries.confirmGroceryDelivery({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      groceries.cancelGroceryOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
    ),
});

const groceriesAdminRouter = router({
  list: adminProcedure.query(async () => groceries.listAllGroceryOrders().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        orderId: z.string().uuid(),
        action: z.enum(["pack", "dispatch", "deliver", "refund"]),
      }),
    )
    .mutation(async ({ input }) => groceries.adminUpdateGroceryOrder(input).catch(translate)),
});

const cinemaFormatSchema = z.enum([
  "2d",
  "3d",
  "imax_laser",
  "4dx",
  "dolby_atmos",
  "vip_lounge",
  "screenx",
]);

const cinemaSnackLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(20),
});

const cinemasRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    cinemas.getCinemaCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  theaters: publicProcedure
    .input(
      z.object({
        countryCode: z.string().max(4).optional(),
        region: z.string().max(40).optional(),
        chainCode: z.string().max(12).optional(),
        query: z.string().max(80).optional(),
      }).optional(),
    )
    .query(async ({ input }) =>
      cinemas.listCinemaTheaters(input ?? {}).catch(translate),
    ),
  occupiedSeats: publicProcedure
    .input(
      z.object({
        theaterId: z.string().min(3).max(60),
        movieId: z.string().min(3).max(24),
        showDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        showtime: z.string().min(3).max(12),
      }),
    )
    .query(async ({ input }) => cinemas.getOccupiedSeats(input).catch(translate)),
  quote: publicProcedure
    .input(
      z.object({
        theaterId: z.string().min(3).max(60),
        movieId: z.string().min(3).max(24),
        formatId: cinemaFormatSchema.default("2d"),
        seats: z.array(z.string().min(2).max(4)).min(1).max(10),
        snacks: z.array(cinemaSnackLineSchema).max(20).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => cinemas.getCinemaQuote(input).catch(translate)),
  book: protectedProcedure
    .input(
      z.object({
        theaterId: z.string().min(3).max(60),
        movieId: z.string().min(3).max(24),
        language: z.string().min(2).max(40),
        formatId: cinemaFormatSchema,
        showDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        showtime: z.string().min(3).max(12),
        seats: z.array(z.string().min(2).max(4)).min(1).max(10),
        snacks: z.array(cinemaSnackLineSchema).max(20).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      cinemas.bookCinemaTickets({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myBookings: protectedProcedure.query(async ({ ctx }) =>
    cinemas.listUserCinemaBookings(ctx.user.id).catch(translate),
  ),
  checkIn: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      cinemas.checkInCinemaBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      cinemas.cancelCinemaBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
});

const cinemasAdminRouter = router({
  list: adminProcedure.query(async () => cinemas.listAllCinemaBookings().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["check_in", "refund"]),
      }),
    )
    .mutation(async ({ input }) => cinemas.adminUpdateCinemaBooking(input).catch(translate)),
});

const shipVesselSchema = z.enum([
  "cruise_ship",
  "ferry",
  "river_cruise",
  "catamaran",
  "yacht",
  "expedition",
]);
const shipCabinSchema = z.enum([
  "deck_seat",
  "interior",
  "ocean_view",
  "balcony",
  "suite",
  "private_charter",
]);
const shipAddonLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(20),
});
const shipPassengerSchema = z.object({
  fullName: z.string().min(2).max(120),
  passportOrId: z.string().min(3).max(40),
  nationality: z.string().min(2).max(60),
});

const shipsRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    ships.getShipCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  ports: publicProcedure
    .input(
      z.object({
        countryCode: z.string().max(4).optional(),
        region: z.string().max(40).optional(),
        kind: z.string().max(30).optional(),
        query: z.string().max(80).optional(),
      }).optional(),
    )
    .query(async ({ input }) => ships.listShipPorts(input ?? {}).catch(translate)),
  quote: publicProcedure
    .input(
      z.object({
        voyageMode: z.enum(["scheduled", "custom_route"]),
        voyageId: z.string().max(40).optional(),
        originPortId: z.string().max(60).optional(),
        destPortId: z.string().max(60).optional(),
        vesselType: shipVesselSchema.optional(),
        cabinClass: shipCabinSchema.default("deck_seat"),
        tripType: z.enum(["one_way", "round_trip"]).default("one_way"),
        passengersCount: z.number().int().min(1).max(20).default(1),
        addons: z.array(shipAddonLineSchema).max(12).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => ships.getShipQuote(input).catch(translate)),
  book: protectedProcedure
    .input(
      z.object({
        voyageMode: z.enum(["scheduled", "custom_route"]),
        voyageId: z.string().max(40).optional(),
        originPortId: z.string().max(60).optional(),
        destPortId: z.string().max(60).optional(),
        vesselType: shipVesselSchema.optional(),
        cabinClass: shipCabinSchema,
        tripType: z.enum(["one_way", "round_trip"]),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        passengers: z.array(shipPassengerSchema).min(1).max(20),
        addons: z.array(shipAddonLineSchema).max(12).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      ships.bookShipVoyage({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myBookings: protectedProcedure.query(async ({ ctx }) =>
    ships.listUserShipBookings(ctx.user.id).catch(translate),
  ),
  checkIn: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      ships.checkInShipBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
  cancel: protectedProcedure
    .input(z.object({ bookingId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      ships.cancelShipBooking({ userId: ctx.user.id, bookingId: input.bookingId }).catch(translate),
    ),
});

const shipsAdminRouter = router({
  list: adminProcedure.query(async () => ships.listAllShipBookings().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        action: z.enum(["check_in", "board", "refund"]),
      }),
    )
    .mutation(async ({ input }) => ships.adminUpdateShipBooking(input).catch(translate)),
});

const digitalAddonLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(500),
});

const googleServicesRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    googleServices.getGoogleServicesCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  hubs: publicProcedure
    .input(
      z.object({
        region: z.string().max(40).optional(),
        countryCode: z.string().max(4).optional(),
        query: z.string().max(80).optional(),
      }).optional(),
    )
    .query(async ({ input }) => googleServices.listCountryHubs(input ?? {}).catch(translate)),
  quote: publicProcedure
    .input(
      z.object({
        countryCode: z.string().min(2).max(4),
        serviceSku: z.string().min(3).max(40),
        billingCycle: z.enum(["monthly", "annual", "one_time"]).default("monthly"),
        quantity: z.number().int().min(1).max(500).default(1),
        addons: z.array(digitalAddonLineSchema).max(12).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => googleServices.getGoogleServiceQuote(input).catch(translate)),
  book: protectedProcedure
    .input(
      z.object({
        countryCode: z.string().min(2).max(4),
        serviceSku: z.string().min(3).max(40),
        billingCycle: z.enum(["monthly", "annual", "one_time"]),
        quantity: z.number().int().min(1).max(500),
        targetAccountEmail: z.string().email().max(160),
        organizationName: z.string().max(120).optional(),
        domainName: z.string().max(120).optional(),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        addons: z.array(digitalAddonLineSchema).max(12).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      googleServices.bookDigitalService({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myOrders: protectedProcedure.query(async ({ ctx }) =>
    googleServices.listUserOrders(ctx.user.id).catch(translate),
  ),
  cancel: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      googleServices.cancelUserOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
    ),
});

const googleServicesAdminRouter = router({
  list: adminProcedure.query(async () => googleServices.listAllOrders().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        orderId: z.string().uuid(),
        action: z.enum(["provision", "suspend", "refund"]),
      }),
    )
    .mutation(async ({ input }) => googleServices.adminUpdateOrder(input).catch(translate)),
});

const jewelryLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(20),
});
const jewelryAddonLineSchema = z.object({
  sku: z.string().min(3).max(40),
  quantity: z.number().int().min(1).max(20),
});
const jewelryMetalSchema = z.enum(["standard", "18k_gold", "22k_gold", "24k_gold", "platinum_950"]);
const jewelryFulfillmentSchema = z.enum(["insured_delivery", "boutique_pickup", "vault_custody"]);

const jewelryRouter = router({
  catalog: publicProcedure.query(async ({ ctx }) =>
    jewelry.getJewelryCatalog(ctx.user?.id ?? null).catch(translate),
  ),
  boutiques: publicProcedure
    .input(
      z.object({
        countryCode: z.string().max(4).optional(),
        region: z.string().max(40).optional(),
        brandCode: z.string().max(12).optional(),
        query: z.string().max(80).optional(),
      }).optional(),
    )
    .query(async ({ input }) => jewelry.listJewelryBoutiques(input ?? {}).catch(translate)),
  quote: publicProcedure
    .input(
      z.object({
        boutiqueId: z.string().min(3).max(40),
        metalOption: jewelryMetalSchema.default("standard"),
        fulfillmentMode: jewelryFulfillmentSchema.default("insured_delivery"),
        items: z.array(jewelryLineSchema).min(1).max(20),
        addons: z.array(jewelryAddonLineSchema).max(12).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .query(async ({ input }) => jewelry.getJewelryQuote(input).catch(translate)),
  order: protectedProcedure
    .input(
      z.object({
        boutiqueId: z.string().min(3).max(40),
        metalOption: jewelryMetalSchema,
        fulfillmentMode: jewelryFulfillmentSchema,
        items: z.array(jewelryLineSchema).min(1).max(20),
        addons: z.array(jewelryAddonLineSchema).max(12).optional(),
        recipientName: z.string().min(2).max(120),
        recipientPhone: z.string().min(6).max(40),
        shippingAddress: z.string().max(300).optional(),
        engravingNote: z.string().max(120).optional(),
        currency: z.string().min(3).max(4).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      jewelry.placeJewelryOrder({ ...input, userId: ctx.user.id }).catch(translate),
    ),
  myOrders: protectedProcedure.query(async ({ ctx }) =>
    jewelry.listUserJewelryOrders(ctx.user.id).catch(translate),
  ),
  cancel: protectedProcedure
    .input(z.object({ orderId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) =>
      jewelry.cancelJewelryOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
    ),
});

const jewelryAdminRouter = router({
  list: adminProcedure.query(async () => jewelry.listAllJewelryOrders().catch(translate)),
  update: adminProcedure
    .input(
      z.object({
        orderId: z.string().uuid(),
        action: z.enum(["assay", "dispatch", "deliver", "refund"]),
      }),
    )
    .mutation(async ({ input }) => jewelry.adminUpdateJewelryOrder(input).catch(translate)),
});

export const appRouter = router({
  auth: authRouter,
  consumerData: consumerDataRouter,
  ref: refRouter,
  wallet: walletRouter,
  admin: adminRouter,
  approvals: approvalsRouter,
  files: filesRouter,
  gateway: gatewayRouter,
  gatewayAdmin: gatewayAdminRouter,
  deposit: depositRouter,
  depositAdmin: depositAdminRouter,
  crossBorder: crossBorderRouter,
  crossBorderAdmin: crossBorderAdminRouter,
  flights: flightsRouter,
  flightsAdmin: flightsAdminRouter,
  fuel: fuelRouter,
  fuelAdmin: fuelAdminRouter,
  hotels: hotelsRouter,
  hotelsAdmin: hotelsAdminRouter,
  cabs: cabsRouter,
  cabsAdmin: cabsAdminRouter,
  groceries: groceriesRouter,
  groceriesAdmin: groceriesAdminRouter,
  cinemas: cinemasRouter,
  cinemasAdmin: cinemasAdminRouter,
  ships: shipsRouter,
  shipsAdmin: shipsAdminRouter,
  googleServices: googleServicesRouter,
  googleServicesAdmin: googleServicesAdminRouter,
  jewelry: jewelryRouter,
  jewelryAdmin: jewelryAdminRouter,
  apparel: router({
    catalog: publicProcedure.query(async ({ ctx }) =>
      apparel.getApparelCatalog(ctx.user?.id ?? null).catch(translate),
    ),
    stores: publicProcedure
      .input(
        z.object({
          countryCode: z.string().max(4).optional(),
          region: z.string().max(40).optional(),
          brandCode: z.string().max(12).optional(),
          query: z.string().max(80).optional(),
        }).optional(),
      )
      .query(async ({ input }) => apparel.listApparelStores(input ?? {}).catch(translate)),
    quote: publicProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "express_fitting"]).default("home_delivery"),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
                selectedSize: z.string().max(40).optional(),
                selectedColor: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
              }),
            )
            .max(12)
            .optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .query(async ({ input }) => apparel.getApparelQuote(input).catch(translate)),
    order: protectedProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "express_fitting"]),
          preferredDate: z.string().max(40).optional(),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
                selectedSize: z.string().max(40).optional(),
                selectedColor: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
              }),
            )
            .max(12)
            .optional(),
          recipientName: z.string().min(2).max(120),
          recipientPhone: z.string().min(6).max(40),
          shippingAddress: z.string().max(300).optional(),
          tailoringNote: z.string().max(180).optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) =>
        apparel.placeApparelOrder({ ...input, userId: ctx.user.id }).catch(translate),
      ),
    myOrders: protectedProcedure.query(async ({ ctx }) =>
      apparel.listUserApparelOrders(ctx.user.id).catch(translate),
    ),
    cancel: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) =>
        apparel.cancelApparelOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
      ),
  }),
  apparelAdmin: router({
    list: adminProcedure.query(async () => apparel.listAllApparelOrders().catch(translate)),
    update: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          action: z.enum(["pack", "dispatch", "deliver", "refund"]),
        }),
      )
      .mutation(async ({ input }) => apparel.adminUpdateApparelOrder(input).catch(translate)),
  }),
  cosmetics: router({
    catalog: publicProcedure.query(async ({ ctx }) =>
      cosmetics.getCosmeticCatalog(ctx.user?.id ?? null).catch(translate),
    ),
    stores: publicProcedure
      .input(
        z.object({
          countryCode: z.string().max(4).optional(),
          region: z.string().max(40).optional(),
          brandCode: z.string().max(12).optional(),
          query: z.string().max(80).optional(),
        }).optional(),
      )
      .query(async ({ input }) => cosmetics.listCosmeticStores(input ?? {}).catch(translate)),
    quote: publicProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "salon_booking"]).default("home_delivery"),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
                selectedVariant: z.string().max(60).optional(),
                selectedVolume: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
              }),
            )
            .max(12)
            .optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .query(async ({ input }) => cosmetics.getCosmeticQuote(input).catch(translate)),
    order: protectedProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "salon_booking"]),
          appointmentDate: z.string().max(40).optional(),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
                selectedVariant: z.string().max(60).optional(),
                selectedVolume: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(30),
              }),
            )
            .max(12)
            .optional(),
          recipientName: z.string().min(2).max(120),
          recipientPhone: z.string().min(6).max(40),
          shippingAddress: z.string().max(300).optional(),
          skinNote: z.string().max(200).optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) =>
        cosmetics.placeCosmeticOrder({ ...input, userId: ctx.user.id }).catch(translate),
      ),
    myOrders: protectedProcedure.query(async ({ ctx }) =>
      cosmetics.listUserCosmeticOrders(ctx.user.id).catch(translate),
    ),
    cancel: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) =>
        cosmetics.cancelCosmeticOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
      ),
  }),
  cosmeticsAdmin: router({
    list: adminProcedure.query(async () => cosmetics.listAllCosmeticOrders().catch(translate)),
    update: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          action: z.enum(["pack", "dispatch", "deliver", "refund"]),
        }),
      )
      .mutation(async ({ input }) => cosmetics.adminUpdateCosmeticOrder(input).catch(translate)),
  }),
  recharges: router({
    catalog: publicProcedure.query(async ({ ctx }) =>
      recharges.getRechargeCatalog(ctx.user?.id ?? null).catch(translate),
    ),
    operators: publicProcedure
      .input(
        z.object({
          countryCode: z.string().max(4).optional(),
          region: z.string().max(40).optional(),
          category: z
            .enum(["all", "mobile_prepaid", "mobile_postpaid", "dth_tv", "broadband", "data_esim", "landline_voip"])
            .optional(),
          query: z.string().max(80).optional(),
        }).optional(),
      )
      .query(async ({ input }) => recharges.listTelecomOperators(input ?? {}).catch(translate)),
    quote: publicProcedure
      .input(
        z.object({
          operatorId: z.string().min(3).max(40),
          planSku: z.string().min(3).max(40),
          monthsQty: z.number().int().min(1).max(12).optional(),
          customAmountUsd: z.number().min(1).max(500).optional(),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(12),
              }),
            )
            .max(10)
            .optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .query(async ({ input }) => recharges.getRechargeQuote(input).catch(translate)),
    order: protectedProcedure
      .input(
        z.object({
          operatorId: z.string().min(3).max(40),
          planSku: z.string().min(3).max(40),
          monthsQty: z.number().int().min(1).max(12).optional(),
          customAmountUsd: z.number().min(1).max(500).optional(),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(12),
              }),
            )
            .max(10)
            .optional(),
          targetNumber: z.string().min(5).max(40),
          circleOrRegion: z.string().max(80).optional(),
          customerName: z.string().min(2).max(120),
          customerEmail: z.string().max(160).optional(),
          note: z.string().max(200).optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) =>
        recharges.placeRechargeOrder({ ...input, userId: ctx.user.id }).catch(translate),
      ),
    myOrders: protectedProcedure.query(async ({ ctx }) =>
      recharges.listUserRechargeOrders(ctx.user.id).catch(translate),
    ),
    cancel: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) =>
        recharges.cancelRechargeOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
      ),
    providerStatus: publicProcedure.query(() => recharges.getLiveProviderStatus()),
  }),
  rechargesAdmin: router({
    list: adminProcedure.query(async () => recharges.listAllRechargeOrders().catch(translate)),
    providerStatus: adminProcedure.query(() => recharges.getLiveProviderStatus()),
    dispatchLive: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          provider: z.enum(["bbps", "reloadly", "ding", "dtone"]).optional(),
        }),
      )
      .mutation(async ({ input }) => recharges.adminDispatchRechargeLive(input).catch(translate)),
    update: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          action: z.enum(["process", "complete", "refund"]),
        }),
      )
      .mutation(async ({ input }) => recharges.adminUpdateRechargeOrder(input).catch(translate)),
  }),
  dualRail: router({
    status: publicProcedure.query(() => dualRail.getDualRailSnapshot()),
    corridors: publicProcedure
      .input(
        z
          .object({
            region: z.string().max(40).optional(),
            query: z.string().max(80).optional(),
            onlyLive: z.boolean().optional(),
          })
          .optional(),
      )
      .query(({ input }) => dualRail.listDualRailCorridors(input ?? {})),
    quote: publicProcedure
      .input(
        z.object({
          countryCode: z.string().min(2).max(2),
          service: z.enum(["deposit", "payout", "cross_border", "telecom_recharge"]),
          amountGcc: z.number().min(0.01).max(1_000_000),
        }),
      )
      .query(async ({ input }) => dualRail.quoteDualRailSettlement(input).catch(translate)),
    security: publicProcedure.query(async () => {
      const s = await q.getSecurityEncryptionStatus().catch(translate);
      return {
        ...s,
        rateLimits: {
          signupPerHour: SIGNUP_LIMIT,
          loginPerHour: LOGIN_IP_LIMIT,
          passwordResetPerHour: RESET_REQUEST_LIMIT,
        },
      };
    }),
  }),
  catalogSync: router({
    snapshot: publicProcedure
      .input(z.object({ currency: z.string().min(3).max(3).optional() }).optional())
      .query(async ({ input }) => catalogSync.getCatalogSyncSnapshot(input?.currency)),
    refresh: publicProcedure.mutation(async ({ ctx }) => {
      const ip = clientIp(ctx.c);
      if (throttleable(ip)) {
        const gate = limitRequest(`catalog-sync:${ip}`, 10);
        if (!gate.ok) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Sync requested recently. Try again in ${gate.retryAfterMinutes} minute${gate.retryAfterMinutes === 1 ? "" : "s"}.`,
          });
        }
      }
      return catalogSync.syncCatalogNow();
    }),
  }),
  electronics: router({
    catalog: publicProcedure.query(async ({ ctx }) =>
      electronics.getElectronicsCatalog(ctx.user?.id ?? null).catch(translate),
    ),
    stores: publicProcedure
      .input(
        z.object({
          countryCode: z.string().max(4).optional(),
          region: z.string().max(40).optional(),
          brandCode: z.string().max(12).optional(),
          query: z.string().max(80).optional(),
        }).optional(),
      )
      .query(async ({ input }) => electronics.listElectronicsStores(input ?? {}).catch(translate)),
    quote: publicProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "trade_in_appointment"]).default("home_delivery"),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(20),
                selectedStorage: z.string().max(40).optional(),
                selectedColor: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(20),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(20),
              }),
            )
            .max(10)
            .optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .query(async ({ input }) => electronics.getElectronicsQuote(input).catch(translate)),
    order: protectedProcedure
      .input(
        z.object({
          storeId: z.string().min(3).max(40),
          fulfillmentMode: z.enum(["home_delivery", "store_pickup", "trade_in_appointment"]),
          appointmentDate: z.string().max(40).optional(),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(20),
                selectedStorage: z.string().max(40).optional(),
                selectedColor: z.string().max(40).optional(),
              }),
            )
            .min(1)
            .max(20),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(20),
              }),
            )
            .max(10)
            .optional(),
          recipientName: z.string().min(2).max(120),
          recipientPhone: z.string().min(6).max(40),
          shippingAddress: z.string().max(300).optional(),
          deviceNote: z.string().max(200).optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) =>
        electronics.placeElectronicsOrder({ ...input, userId: ctx.user.id }).catch(translate),
      ),
    myOrders: protectedProcedure.query(async ({ ctx }) =>
      electronics.listUserElectronicsOrders(ctx.user.id).catch(translate),
    ),
    cancel: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) =>
        electronics.cancelElectronicsOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
      ),
  }),
  electronicsAdmin: router({
    list: adminProcedure.query(async () => electronics.listAllElectronicsOrders().catch(translate)),
    update: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          action: z.enum(["pack", "dispatch", "deliver", "refund"]),
        }),
      )
      .mutation(async ({ input }) => electronics.adminUpdateElectronicsOrder(input).catch(translate)),
  }),
  healthcare: router({
    catalog: publicProcedure.query(async ({ ctx }) =>
      healthcare.getHealthcareCatalog(ctx.user?.id ?? null).catch(translate),
    ),
    facilities: publicProcedure
      .input(
        z
          .object({
            countryCode: z.string().max(4).optional(),
            region: z.string().max(40).optional(),
            facilityType: z
              .enum(["all", "hospital", "clinic", "medical_store", "wholesale_agency"])
              .optional(),
            groupCode: z.string().max(12).optional(),
            query: z.string().max(80).optional(),
          })
          .optional(),
      )
      .query(async ({ input }) => healthcare.listHealthcareFacilities(input ?? {}).catch(translate)),
    quote: publicProcedure
      .input(
        z.object({
          facilityId: z.string().min(3).max(40),
          fulfillmentMode: z
            .enum([
              "hospital_visit",
              "clinic_appointment",
              "pharmacy_pickup",
              "home_delivery",
              "wholesale_freight",
            ])
            .default("clinic_appointment"),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(100),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(10),
              }),
            )
            .max(10)
            .optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .query(async ({ input }) => healthcare.getHealthcareQuote(input).catch(translate)),
    order: protectedProcedure
      .input(
        z.object({
          facilityId: z.string().min(3).max(40),
          fulfillmentMode: z.enum([
            "hospital_visit",
            "clinic_appointment",
            "pharmacy_pickup",
            "home_delivery",
            "wholesale_freight",
          ]),
          appointmentDate: z.string().max(40).optional(),
          prescriptionRef: z.string().max(80).optional(),
          items: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(100),
              }),
            )
            .min(1)
            .max(25),
          addons: z
            .array(
              z.object({
                sku: z.string().min(3).max(40),
                quantity: z.number().int().min(1).max(10),
              }),
            )
            .max(10)
            .optional(),
          patientOrBuyerName: z.string().min(2).max(120),
          recipientPhone: z.string().min(6).max(40),
          shippingAddress: z.string().max(300).optional(),
          clinicalNote: z.string().max(240).optional(),
          currency: z.string().min(3).max(4).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) =>
        healthcare.placeHealthcareOrder({ ...input, userId: ctx.user.id }).catch(translate),
      ),
    myOrders: protectedProcedure.query(async ({ ctx }) =>
      healthcare.listUserHealthcareOrders(ctx.user.id).catch(translate),
    ),
    cancel: protectedProcedure
      .input(z.object({ orderId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) =>
        healthcare.cancelHealthcareOrder({ userId: ctx.user.id, orderId: input.orderId }).catch(translate),
      ),
  }),
  healthcareAdmin: router({
    list: adminProcedure.query(async () => healthcare.listAllHealthcareOrders().catch(translate)),
    update: adminProcedure
      .input(
        z.object({
          orderId: z.string().uuid(),
          action: z.enum(["verify", "dispatch", "complete", "refund"]),
        }),
      )
      .mutation(async ({ input }) => healthcare.adminUpdateHealthcareOrder(input).catch(translate)),
  }),
  bridgeAdmin: router({
    status: adminProcedure.query(async () => teamilyBridge.getBridgeStatus().catch(translate)),
    ping: adminProcedure.mutation(async () => teamilyBridge.pingTeamilyTarget().catch(translate)),
    sendTest: adminProcedure.mutation(async () => teamilyBridge.sendBridgeTestEvent().catch(translate)),
    retry: adminProcedure
      .input(z.object({ eventId: z.string().uuid() }))
      .mutation(async ({ input }) => teamilyBridge.retryBridgeEvent(input.eventId).catch(translate)),
    retryPending: adminProcedure.mutation(async () =>
      teamilyBridge.retryPendingBridgeEvents(25).catch(translate),
    ),
    createCopyLinks: adminProcedure
      .input(z.object({ ttlHours: z.number().int().min(1).max(168).default(24) }))
      .mutation(({ ctx, input }) => {
        const baseOrigin = teamilyBridge.resolveTrustedPublicOrigin({
          forwardedProto: ctx.c.req.header("x-forwarded-proto"),
          forwardedHost: ctx.c.req.header("x-forwarded-host"),
          host: ctx.c.req.header("host"),
        });
        return teamilyBridge.createSignedCopyLinks({ baseOrigin, ttlHours: input.ttlHours });
      }),
    revokeCopyLinks: adminProcedure.mutation(() => teamilyBridge.revokeAllCopyLinks()),
  }),
  i18n: i18nRouter,
});

export type AppRouter = typeof appRouter;

// ── §6.9 — the distribution tick ─────────────────────────────────────────────
// The bank distributes scheme credits out of its current account on the interval
// the administrator sets. `runDistribution` itself enforces that interval, so
// this timer can tick often and still never distribute more often than chosen.
//
// It is registered here because `routers.ts` is imported once at server start
// (by `_core/index.ts`), which is the only agent-owned hook into startup. It is
// skipped under the test runner so a suite never leaves a timer running, and it
// is `unref`'d so it never holds the process open.
if (!process.env.VITEST && process.env.NODE_ENV !== "test") {
  const tick = setInterval(() => {
    q.runDistribution().catch((e) => {
      // eslint-disable-next-line no-console
      console.error("[distribution] pass failed", e);
    });
    // §2.7 — the cross-border refund sweep. A payment that did not complete
    // (failed, never activated, or still pending past the 24-hour window) has
    // its held coins put back automatically. It is a second, independent timer
    // body so a failure in one pass cannot stop the other, and it is wrapped
    // again here so an unexpected throw never reaches the interval.
    xb.refundStaleCrossBorders().catch((e) => {
      // eslint-disable-next-line no-console
      console.error("[crossborder-refund] pass failed", e);
    });
  }, 60_000);
  if (typeof tick.unref === "function") tick.unref();
}
