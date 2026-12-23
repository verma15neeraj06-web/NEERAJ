// ── AGENT-OWNED: business data-access ────────────────────────────────────────
// Global Consumer Coin (GCC). All money is numeric(24,4) read back as a number.
// Every consumer query is scoped by userId; admin queries are only reachable
// through adminProcedure in routers.ts.
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import type { BatchItem } from "drizzle-orm/batch";
import { atomic, db, isUniqueViolation } from "./_core/db";
import { revokeAllSessions } from "./services/sessions";
import { encryptJson, encryptText, hashBlindIndex, vaultStatus } from "./services/crypto-vault";
import * as s from "../drizzle/schema";
import {
  AGE_BUCKETS,
  BALANCE_BUCKETS,
  BANKNOTE_SPECS,
  COUNTRIES,
  COUNTRY_BY_CODE,
  QUALITY_PARAMETERS,
  POSTS,
  SALARY_FREQUENCIES,
  checkCryptoAddress,
  cryptoNetwork,
  frequencyMonths,
  frequencyDays,
  idCardExpiry,
  stateCode as sharedStateCode,
} from "../shared/gcc";
import { toCsv } from "./csv";
import { missingStoredRegistrationFields } from "../shared/registration";
import { fundingPlan, fundingShortfall } from "../shared/funding";
import { PENSION_SHARE, monthlyPension, pensionPreview, pensionPreviewForPost } from "../shared/pension";
import {
  adminOverrideProblem,
  adminRateProblem,
  consumerRateProblem,
  effectiveDailyRate,
  monthlyFromDaily,
  plantationForDays,
} from "../shared/plantation";
import { incompleteByCountry } from "../shared/allocation";
import { acceptanceBoard } from "../shared/acceptance";
import { supportRequestProblem } from "../shared/support";
import {
  BANK_FUND_VALUES,
  PAYOUT_RAIL_VALUES,
  payoutRailLabel,
  railSettlesHere,
  withdrawableFrom,
  withdrawalProblem,
} from "../shared/payout";
import {
  addressesCollide,
  emailProblem,
  normalizeAddress,
  resolveOfficialEmails,
  type OfficialEmailAddresses,
} from "../shared/official-email";

export class AppError extends Error {
  constructor(
    message: string,
    public code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "TOO_MANY_REQUESTS" = "BAD_REQUEST",
  ) {
    super(message);
  }
}

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Four decimal places — the scale the money columns store. */
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

/** A plain amount for an error message, without the grouping a UI would add. */
const fmtNum = (v: number): string => round4(v).toFixed(2);

// ── settings ────────────────────────────────────────────────────────────────
export async function getSettings() {
  const [row] = await db.select().from(s.settings).where(eq(s.settings.id, "global")).limit(1);
  if (row) return row;
  const [created] = await db
    .insert(s.settings)
    .values({ id: "global" })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [again] = await db.select().from(s.settings).where(eq(s.settings.id, "global")).limit(1);
  return again;
}

export async function updateSettings(patch: Partial<typeof s.settings.$inferInsert>) {
  await getSettings();
  // The monthly figure is DERIVED from the daily rate, never set independently:
  // two numbers that can disagree about the same rate is exactly the drift this
  // avoids. A caller that sets the daily rate gets the monthly one for free.
  const next = { ...patch };
  if (patch.dailyPlantation !== undefined) {
    next.monthlyPlantation = monthlyFromDaily(num(patch.dailyPlantation));
  }
  const [row] = await db
    .update(s.settings)
    .set({ ...next, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"))
    .returning();
  return row;
}

/**
 * The scheme's plantation rate, in GCC per day, as the policy row holds it.
 * Falls back to the shared default when the column is somehow unusable, so a
 * page that quotes the rate never renders a blank or a NaN.
 */
export async function getDailyPlantation(): Promise<number> {
  const st = await getSettings();
  return effectiveDailyRate({ schemeDaily: num(st.dailyPlantation) });
}

/**
 * Sets ONE account's own plantation rate. `null` clears the override, putting
 * the account back on the scheme rate.
 *
 * `asAdmin` is the whole rule: an administrator may set any rate, a consumer
 * may only set theirs downward. It is checked here as well as in the router, so
 * a caller that reaches the db layer directly gets the same refusal.
 */
export async function setAccountPlantationRate(opts: {
  userId: string;
  daily: number | null;
  asAdmin: boolean;
}) {
  const scheme = await getDailyPlantation();
  const problem = opts.asAdmin
    ? adminOverrideProblem(opts.daily)
    : opts.daily === null
      ? null
      : consumerRateProblem(opts.daily, scheme);
  if (problem) throw new AppError(problem.message, "BAD_REQUEST");

  const [row] = await db
    .update(s.wallets)
    .set({ plantationDailyOverride: opts.daily })
    .where(eq(s.wallets.userId, opts.userId))
    .returning();
  if (!row) throw new AppError("That account has no wallet yet.", "NOT_FOUND");
  return row;
}

/** The scheme rate, validated, for the administrator's own save. */
export async function setSchemePlantationRate(daily: number) {
  const problem = adminRateProblem(daily);
  if (problem) throw new AppError(problem.message, "BAD_REQUEST");
  return updateSettings({ dailyPlantation: daily });
}

// ── official email identities ────────────────────────────────────────────────
/**
 * The scheme's two published addresses, as the policy row holds them.
 *
 * Read through `resolveOfficialEmails` so a row written before these columns
 * existed (or one holding a value that no longer passes the rule) still yields
 * the published defaults rather than a blank. Public pages call this, so it must
 * never throw on a missing or malformed value.
 */
export async function getOfficialEmails(): Promise<OfficialEmailAddresses> {
  const st = await getSettings();
  return resolveOfficialEmails({ support: st.supportEmail, admin: st.adminEmail });
}

/**
 * Saves one or both addresses. Validated here as well as in the router: the
 * router's zod schema checks the shape, this checks the rule (own domain, role's
 * own local part), and a caller that reaches the db layer directly gets the same
 * refusal.
 */
export async function setOfficialEmails(input: Partial<OfficialEmailAddresses>): Promise<OfficialEmailAddresses> {
  const patch: Partial<typeof s.settings.$inferInsert> = {};

  if (input.support !== undefined) {
    const problem = emailProblem("support", input.support);
    if (problem) throw new AppError(problem.message, "BAD_REQUEST");
    patch.supportEmail = normalizeAddress(input.support);
  }
  if (input.admin !== undefined) {
    const problem = emailProblem("admin", input.admin);
    if (problem) throw new AppError(problem.message, "BAD_REQUEST");
    patch.adminEmail = normalizeAddress(input.admin);
  }

  if (Object.keys(patch).length === 0) return getOfficialEmails();

  // The pair rule, checked against the values that will actually be stored —
  // a partial update has to be compared with the address it is not changing.
  const current = await getOfficialEmails();
  const next: OfficialEmailAddresses = {
    support: patch.supportEmail ?? current.support,
    admin: patch.adminEmail ?? current.admin,
  };
  const collision = addressesCollide(next);
  if (collision) throw new AppError(collision, "BAD_REQUEST");

  await updateSettings(patch);
  return getOfficialEmails();
}

// ── wallet id ───────────────────────────────────────────────────────────────
function stateCode(state: string | null | undefined): string {
  return sharedStateCode(state);
}

function random5(): string {
  // Cryptographically secure 5-digit block for GCC-CC-SS-00000-00001 IDs.
  return String(randomInt(0, 100000)).padStart(5, "0");
}

function buildWalletVaultPatch(walletId: string) {
  return {
    walletIdEncrypted: encryptText(walletId),
    walletIdHash: hashBlindIndex("wallet_id", walletId),
    encryptedAt: new Date(),
  };
}

function buildProfileVaultPatch(p: {
  fullName?: string | null;
  email?: string | null;
  recoveryEmail?: string | null;
  mobile?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  countryCode?: string | null;
  pinCode?: string | null;
  nomineeName?: string | null;
  nomineeContact?: string | null;
}) {
  const payload = {
    fullName: p.fullName ?? null,
    email: p.email ?? null,
    recoveryEmail: p.recoveryEmail ?? null,
    mobile: p.mobile ?? null,
    address: p.address ?? null,
    city: p.city ?? null,
    state: p.state ?? null,
    countryCode: p.countryCode ?? null,
    pinCode: p.pinCode ?? null,
    nomineeName: p.nomineeName ?? null,
    nomineeContact: p.nomineeContact ?? null,
  };
  return {
    piiEncrypted: encryptJson(payload),
    piiHash: hashBlindIndex("profile_pii", JSON.stringify(payload)),
    encryptedAt: new Date(),
  };
}

/**
 * The wallet ID is allocated at signup, before the profile has a state, so its
 * state segment starts as "00". Once the state is known the segment is rewritten
 * in place — the two random blocks are kept, so the account keeps its identity.
 */
async function syncWalletStateSegment(userId: string, countryCode: string, state: string | null | undefined) {
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  if (!w) return null;

  const parts = w.walletId.split("-");
  // GCC-CC-SS-00000-00000 → ["GCC", cc, ss, a, b]
  if (parts.length !== 5) return w;

  const want = stateCode(state);
  if (want === "00" || parts[2] === want) {
    if (!w.walletIdEncrypted || !w.walletIdHash) {
      const [row] = await db
        .update(s.wallets)
        .set(buildWalletVaultPatch(w.walletId))
        .where(eq(s.wallets.id, w.id))
        .returning();
      return row ?? w;
    }
    return w;
  }

  const next = `GCC-${countryCode}-${want}-${parts[3]}-${parts[4]}`;
  try {
    const [row] = await db
      .update(s.wallets)
      .set({ walletId: next, ...buildWalletVaultPatch(next) })
      .where(eq(s.wallets.id, w.id))
      .returning();
    return row ?? w;
  } catch (e) {
    // A collision on the rewritten ID is not worth failing the request over.
    if (isUniqueViolation(e)) return w;
    throw e;
  }
}

/** GCC-CC-SS-00000-00000 (§2.1). */
function buildWalletId(countryCode: string, state: string | null | undefined): string {
  return `GCC-${countryCode}-${stateCode(state)}-${random5()}-${random5()}`;
}

// ── account bootstrap ───────────────────────────────────────────────────────
/** Creates the profile + wallet for a user on first access. Idempotent. */
export async function ensureAccount(userId: string, email: string, name: string | null) {
  const [existing] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  if (existing) {
    if (!existing.recoveryEmail && existing.email) {
      const normalized = existing.email.trim().toLowerCase();
      await db
        .update(s.profiles)
        .set({ recoveryEmail: normalized })
        .where(eq(s.profiles.id, existing.id));
      existing.recoveryEmail = normalized;
    }
    if (!existing.piiEncrypted || !existing.piiHash) {
      const vaultPatch = buildProfileVaultPatch(existing);
      await db.update(s.profiles).set(vaultPatch).where(eq(s.profiles.id, existing.id));
      Object.assign(existing, vaultPatch);
    }
    const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
    if (w) {
      // Self-heal a wallet whose state segment was allocated before the state
      // was known ("00") — the account number must show the real state code.
      const healed = await syncWalletStateSegment(userId, existing.countryCode ?? "IN", existing.state);
      return { profile: existing, wallet: healed ?? w };
    }
  }

  const countryCode = existing?.countryCode ?? "IN";
  const state = existing?.state ?? null;

  if (!existing) {
    const fullName = name?.trim() || email.split("@")[0];
    const recoveryEmail = email.trim().toLowerCase();
    await db
      .insert(s.profiles)
      .values({
        userId,
        fullName,
        email,
        recoveryEmail,
        countryCode,
        ...buildProfileVaultPatch({ fullName, email, recoveryEmail, countryCode, state }),
      })
      .onConflictDoNothing();
  }

  const [hasWallet] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  if (hasWallet) {
    const [p] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
    return { profile: p, wallet: hasWallet };
  }

  let wallet: typeof s.wallets.$inferSelect | undefined;
  for (let attempt = 0; attempt < 6 && !wallet; attempt++) {
    try {
      const walletId = buildWalletId(countryCode, state);
      const [row] = await db
        .insert(s.wallets)
        .values({ userId, walletId, ...buildWalletVaultPatch(walletId) })
        .returning();
      wallet = row;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  if (!wallet) throw new AppError("Could not allocate a wallet ID — please retry.", "CONFLICT");

  const [profile] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return { profile, wallet };
}

// ── accrual (§2.2 living, §2.3 plantation, §2.4 salary) ─────────────────────
function monthsBetween(from: Date, to: Date): number {
  let m = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) m -= 1;
  return Math.max(0, m);
}

type AccrualKey = "lastLivingAt" | "lastPlantationAt" | "lastSalaryAt" | "lastPensionAt";

/**
 * Credits one stream atomically: a guarded UPDATE plus a ledger row that only
 * lands when that UPDATE matched.
 *
 * The guard compares the clock column to ITSELF (`col = col`) rather than to a
 * JS Date: a timestamptz carries microseconds and a JS Date only milliseconds,
 * so a round-tripped value never compares equal and the credit would silently
 * never land. The UPDATE still takes the row lock, so two concurrent reads
 * cannot both credit the same elapsed period.
 */
async function creditStream(opts: {
  userId: string;
  kind: string;
  amount: number;
  note: string;
  colKey: AccrualKey;
}) {
  if (opts.amount <= 0) return 0;
  const col = s.wallets[opts.colKey];

  // §6.9 — every scheme credit is paid OUT OF the bank's current account. The
  // coin is first credited into GCC-BANK-000001 (genesis funding), and a
  // consumer's living/plantation/salary credit is a distribution from it. So the
  // bank is debited first, and only if that debit lands does the wallet get the
  // money: a scheme that credited wallets without a matching debit would be
  // minting coin the bank never held.
  //
  // The debit is guarded on `balance >= amount`, so two concurrent credits
  // cannot overdraw the account. If the bank cannot cover it, the credit is
  // skipped and the elapsed period is carried (the clock is not advanced), so
  // the money is paid on a later pass rather than lost.
  const account = await getCurrentAccount();
  if (!account) return 0;
  const held = num(account.balance);
  if (held < opts.amount) return 0;

  const fund = (BANK_FUND_VALUES as readonly string[]).includes(opts.kind) ? opts.kind : "other";
  const balanceAfterBank = round4(held - opts.amount);

  const [debited] = await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} - ${opts.amount}` })
      .where(and(eq(s.bankAccounts.id, account.id), gte(s.bankAccounts.balance, opts.amount)))
      .returning(),
    d.insert(s.bankAccountMovements).values({
      accountId: account.id,
      kind: "distribution",
      fund,
      amount: -opts.amount,
      balanceAfter: balanceAfterBank,
      counterparty: opts.userId,
      note: opts.note,
    }),
  ]);
  if (!Array.isArray(debited) || debited.length === 0) return 0;

  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} + ${opts.amount}`,
        [opts.colKey]: sql`now()`,
      })
      .where(and(eq(s.wallets.userId, opts.userId), sql`${col} = ${col}`))
      .returning(),
    d.insert(s.ledger).select((qb) =>
      qb
        .select({
          id: sql`gen_random_uuid()`.as("id"),
          userId: sql`${opts.userId}::uuid`.as("user_id"),
          kind: sql`${opts.kind}`.as("kind"),
          amount: sql`${opts.amount}::numeric`.as("amount"),
          balanceAfter: sql`${s.wallets.balance}`.as("balance_after"),
          counterparty: sql`null`.as("counterparty"),
          note: sql`${opts.note}`.as("note"),
          status: sql`'completed'`.as("status"),
          createdAt: sql`now()`.as("created_at"),
        })
        .from(s.wallets)
        .where(eq(s.wallets.userId, opts.userId)),
    ),
  ]);

  return updated.length > 0 ? opts.amount : 0;
}

/**
 * §6.2 — any balance above the account cap is swept into the admin deduction
 * account. Runs after accrual, guarded on the balance we read.
 */
export async function enforceCap(userId: string) {
  const st = await getSettings();
  const cap = num(st.accountCap);
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  if (!w) return 0;
  const excess = Math.round((num(w.balance) - cap) * 10000) / 10000;
  if (excess <= 0) return 0;

  const after = num(w.balance) - excess;
  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({ balance: after })
      .where(and(eq(s.wallets.userId, userId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId,
      kind: "deduction",
      amount: -excess,
      balanceAfter: after,
      counterparty: "Admin deduction account",
      note: `Balance above the ${cap.toLocaleString("en-US")} GCC account cap`,
    }),
    d
      .update(s.settings)
      .set({ deductionBalance: sql`${s.settings.deductionBalance} + ${excess}` })
      .where(eq(s.settings.id, "global")),
  ]);
  return updated.length > 0 ? excess : 0;
}

/** Accrues every stream that is due. Called on wallet read — no cron (§6). */
export async function accrue(userId: string) {
  const st = await getSettings();
  // A fake-deleted account earns nothing: its coins have been reversed and its
  // benefits stopped, so no stream may accrue on it again.
  const [prof] = await db
    .select({ deletedAt: s.profiles.deletedAt })
    .from(s.profiles)
    .where(eq(s.profiles.userId, userId))
    .limit(1);
  if (prof?.deletedAt) return;
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  if (!w) return;

  // §6.9 — PENSION. A resigned account is paid 50% of its last appointment's
  // salary once a month, out of the bank's current account, for as long as the
  // administrator keeps the resignation accepted. This runs BEFORE the `active`
  // gate below, because a resigned wallet is by definition not active — and it
  // is the one stream a resigned account still earns.
  //
  // The clock is re-based when the resignation is accepted, so a consumer is
  // never paid for the months before they resigned.
  if (w.status === "resigned" && w.activatedAt) {
    const [lastAppt] = await db
      .select()
      .from(s.appointments)
      .where(eq(s.appointments.userId, userId))
      .orderBy(desc(s.appointments.createdAt))
      .limit(1);
    if (lastAppt) {
      const months = monthsBetween(w.lastPensionAt, new Date());
      if (months > 0) {
        const monthly = round4(num(lastAppt.salaryAmount) * 0.5);
        if (monthly > 0) {
          await creditStream({
            userId,
            kind: "pension",
            amount: round4(months * monthly),
            note: `${months} month${months === 1 ? "" : "s"} of pension at 50% of the ${lastAppt.post} salary`,
            colKey: "lastPensionAt",
          });
        } else {
          // A zero pension still consumes the elapsed months, so they are not
          // banked and collected later if the salary is raised.
          await db
            .update(s.wallets)
            .set({ lastPensionAt: sql`now()` })
            .where(eq(s.wallets.userId, userId));
        }
      }
    }
  }

  if (w.status !== "active") return;

  // Benefits start only after the administrator activates the account. Until
  // then nothing accrues: living support, plantation, salary and pension all
  // wait on this gate, and the clocks are re-based at activation so a consumer
  // is never credited for the time they spent pending.
  if (!w.activatedAt) return;

  // Activation is the ONLY gate on benefits. A record that is still short of a
  // field does not block accrual once the administrator has activated the
  // account: the administrator decides when benefits start, and they are shown
  // what the record is missing at the moment they decide. Completeness is
  // reported (the incomplete-records page, the register badge, the wallet's own
  // notice) but it is not a second, silent gate that could leave an activated
  // account earning nothing.

  const now = new Date();

  // Living support: hourly (§2.2 — 7 GCC/hour = 61,320/year).
  const hours = Math.floor((now.getTime() - w.lastLivingAt.getTime()) / 3_600_000);
  if (hours > 0) {
    await creditStream({
      userId,
      kind: "living",
      amount: hours * num(st.hourlyRate),
      note: `${hours} hour${hours === 1 ? "" : "s"} of living support at ${num(st.hourlyRate)} GCC/hour`,
      colKey: "lastLivingAt",
    });
  }

  // Plantation: daily (§2.3 — 4 GCC/day by default). The rate is the scheme's
  // daily rate unless this account carries its own override, and the credit is
  // computed from whole elapsed days the way living support uses whole hours.
  const dailyRate = effectiveDailyRate({
    schemeDaily: num(st.dailyPlantation),
    overrideDaily: w.plantationDailyOverride === null ? null : num(w.plantationDailyOverride),
  });
  const days = Math.floor((now.getTime() - w.lastPlantationAt.getTime()) / 86_400_000);
  if (days > 0) {
    const amount = plantationForDays(dailyRate, days);
    if (amount > 0) {
      await creditStream({
        userId,
        kind: "plantation",
        amount,
        note: `${days} day${days === 1 ? "" : "s"} of plantation support at ${dailyRate} GCC/day`,
        colKey: "lastPlantationAt",
      });
    } else {
      // A zero rate still consumes the elapsed days. An account that has opted
      // out must not bank them and collect them later if the rate is raised.
      await db
        .update(s.wallets)
        .set({ lastPlantationAt: sql`now()` })
        .where(eq(s.wallets.userId, userId));
    }
  }

  // Salary: from the active appointment, at its own frequency (§2.4).
  const [appt] = await db
    .select()
    .from(s.appointments)
    .where(and(eq(s.appointments.userId, userId), eq(s.appointments.status, "active")))
    .orderBy(desc(s.appointments.createdAt))
    .limit(1);
  if (appt) {
    // A weekly appointment is counted in days; the rest in calendar months.
    const periodDays = frequencyDays(appt.frequency);
    const periodMonths = frequencyMonths(appt.frequency);
    let periods = 0;
    if (periodDays > 0) {
      const elapsedDays = Math.floor((now.getTime() - w.lastSalaryAt.getTime()) / 86_400_000);
      periods = Math.floor(elapsedDays / periodDays);
    } else if (periodMonths > 0) {
      const elapsed = monthsBetween(w.lastSalaryAt, now);
      periods = Math.floor(elapsed / periodMonths);
    }
    if (periods > 0) {
      await creditStream({
        userId,
        kind: "salary",
        amount: periods * num(appt.salaryAmount),
        note: `${periods} × ${appt.frequency.replace("_", "-")} salary as ${appt.post}`,
        colKey: "lastSalaryAt",
      });
    }
  }
}

// ── consumer reads ──────────────────────────────────────────────────────────
export async function getOverview(userId: string) {
  await accrue(userId);
  await enforceCap(userId);
  const st = await getSettings();
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  const [appt] = await db
    .select()
    .from(s.appointments)
    .where(and(eq(s.appointments.userId, userId), eq(s.appointments.status, "active")))
    .limit(1);

  const sums = await db
    .select({ kind: s.ledger.kind, total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(eq(s.ledger.userId, userId))
    .groupBy(s.ledger.kind);

  const byKind: Record<string, number> = {};
  for (const r of sums) byKind[r.kind] = num(r.total);

  const [pendingResign] = await db
    .select()
    .from(s.resignations)
    .where(and(eq(s.resignations.userId, userId), eq(s.resignations.status, "pending")))
    .limit(1);

  return {
    wallet: w,
    profile: p,
    settings: st,
    appointment: appt ?? null,
    /** §2.2–2.5 — benefits are pending until the administrator activates. */
    benefitsActive: Boolean(w.activatedAt),
    activatedAt: w.activatedAt ?? null,
    /**
     * The plantation rate that applies to THIS account, and where it comes from.
     * The wallet shows the effective rate and lets the consumer lower it; the
     * scheme rate is what the ceiling is measured against, so both are returned
     * rather than only the one that wins.
     */
    plantation: {
      schemeDaily: effectiveDailyRate({ schemeDaily: num(st.dailyPlantation) }),
      overrideDaily: w.plantationDailyOverride === null ? null : num(w.plantationDailyOverride),
      effectiveDaily: effectiveDailyRate({
        schemeDaily: num(st.dailyPlantation),
        overrideDaily: w.plantationDailyOverride === null ? null : num(w.plantationDailyOverride),
      }),
      monthly: monthlyFromDaily(
        effectiveDailyRate({
          schemeDaily: num(st.dailyPlantation),
          overrideDaily: w.plantationDailyOverride === null ? null : num(w.plantationDailyOverride),
        }),
      ),
    },
    /**
     * What the registration record is still short of. Reported, never enforced:
     * the account is open either way and activation is the administrator's
     * decision. The wallet shows this so the consumer knows what to fill in.
     */
    registrationMissing: p ? missingStoredRegistrationFields(p) : [],
    pendingResignation: pendingResign ?? null,
    totals: {
      living: byKind.living ?? 0,
      plantation: byKind.plantation ?? 0,
      salary: byKind.salary ?? 0,
      pension: byKind.pension ?? 0,
      award: byKind.award ?? 0,
      received: byKind.transfer_in ?? 0,
      sent: byKind.transfer_out ?? 0,
      withdrawn: byKind.withdrawal ?? 0,
      fees: byKind.fee ?? 0,
      advance: byKind.advance ?? 0,
    },
  };
}

export async function listLedger(userId: string, limit = 200) {
  return db
    .select()
    .from(s.ledger)
    .where(eq(s.ledger.userId, userId))
    .orderBy(desc(s.ledger.createdAt))
    .limit(limit);
}

export async function listTransfers(userId: string) {
  return db
    .select()
    .from(s.transfers)
    .where(eq(s.transfers.fromUserId, userId))
    .orderBy(desc(s.transfers.createdAt))
    .limit(100);
}

export async function listComplaints(userId: string) {
  return db
    .select()
    .from(s.complaints)
    .where(eq(s.complaints.userId, userId))
    .orderBy(desc(s.complaints.createdAt))
    .limit(50);
}

// ── crypto receiving addresses ───────────────────────────────────────────────
// The address an exchange sends USDT to. Owner-scoped: a caller can only ever
// read or write their own rows, and the admin's own addresses live in the same
// table under the admin's user id.
export async function listCryptoAddresses(userId: string) {
  return db
    .select()
    .from(s.cryptoAddresses)
    .where(eq(s.cryptoAddresses.userId, userId))
    .orderBy(asc(s.cryptoAddresses.network));
}

/**
 * Saves (or replaces) the address for one network. The unique index on
 * (user_id, network) is what makes this an upsert rather than a second row, so
 * re-saving a corrected address cannot leave two competing ones behind.
 */
export async function saveCryptoAddress(input: {
  userId: string;
  network: string;
  address: string;
  label?: string | null;
}) {
  const address = input.address.trim();
  const check = checkCryptoAddress(input.network, address);
  if (!check.ok) throw new AppError(check.reason);
  if (!cryptoNetwork(input.network)) throw new AppError("Choose a supported network.");

  const [row] = await db
    .insert(s.cryptoAddresses)
    .values({
      userId: input.userId,
      network: input.network,
      address,
      label: input.label?.trim() || null,
    })
    .onConflictDoUpdate({
      target: [s.cryptoAddresses.userId, s.cryptoAddresses.network],
      set: { address, label: input.label?.trim() || null, updatedAt: new Date() },
    })
    .returning();
  return row;
}

/** Removes one of the caller's own addresses. Scoped by userId, not just id. */
export async function deleteCryptoAddress(userId: string, id: string) {
  const [row] = await db
    .delete(s.cryptoAddresses)
    .where(and(eq(s.cryptoAddresses.id, id), eq(s.cryptoAddresses.userId, userId)))
    .returning();
  if (!row) throw new AppError("That address is not on your account.", "NOT_FOUND");
  return row;
}

// ── transfer (§2.7) ─────────────────────────────────────────────────────────
export async function createTransfer(input: {
  userId: string;
  toWalletId: string;
  amount: number;
  channel: string;
  note?: string;
}) {
  const st = await getSettings();
  const fee = num(st.transferFee);
  const amount = Math.round(input.amount * 10000) / 10000;
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");

  const [sender] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!sender) throw new AppError("Wallet not found.", "NOT_FOUND");
  if (sender.status !== "active") throw new AppError("This wallet is not active.");
  if (sender.balance < amount + fee) {
    throw new AppError(
      `Insufficient balance — you need ${(amount + fee).toFixed(2)} GCC including the ${fee} GCC fee.`,
    );
  }

  const isWallet = input.channel === "wallet";
  let recipient: typeof s.wallets.$inferSelect | undefined;
  if (isWallet) {
    if (input.toWalletId === sender.walletId) throw new AppError("You cannot transfer to your own wallet.");
    [recipient] = await db
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.walletId, input.toWalletId.trim().toUpperCase()))
      .limit(1);
    if (!recipient) throw new AppError("No GCC wallet with that ID.", "NOT_FOUND");
    if (recipient.status !== "active") throw new AppError("The recipient wallet is not active.");
  }

  const transferId = crypto.randomUUID();
  const senderAfter = sender.balance - amount - fee;
  const recipientAfter = recipient ? recipient.balance + amount : 0;

  const results = await atomic((d) => {
    const stmts = [
      // Guarded on the balance we read: a concurrent debit makes this a no-op.
      d
        .update(s.wallets)
        .set({ balance: sql`${s.wallets.balance} - ${amount + fee}` })
        .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, sender.balance)))
        .returning(),
      d.insert(s.ledger).values({
        userId: input.userId,
        kind: "transfer_out",
        amount: -amount,
        balanceAfter: senderAfter,
        counterparty: input.toWalletId,
        note: input.note ?? `Transfer via ${input.channel.replace("_", " ")}`,
      }),
      d.insert(s.ledger).values({
        userId: input.userId,
        kind: "fee",
        amount: -fee,
        balanceAfter: senderAfter,
        counterparty: "Admin deduction account",
        note: "Transfer fee",
      }),
      d.insert(s.transfers).values({
        id: transferId,
        fromUserId: input.userId,
        toWalletId: input.toWalletId,
        amount,
        fee,
        channel: input.channel,
        status: isWallet ? "completed" : "pending",
        note: input.note ?? null,
      }),
      d
        .update(s.settings)
        .set({ deductionBalance: sql`${s.settings.deductionBalance} + ${fee}` })
        .where(eq(s.settings.id, "global")),
    ];

    if (recipient) {
      stmts.push(
        d
          .update(s.wallets)
          .set({ balance: sql`${s.wallets.balance} + ${amount}` })
          .where(eq(s.wallets.userId, recipient.userId))
          .returning(),
        d.insert(s.ledger).values({
          userId: recipient.userId,
          kind: "transfer_in",
          amount,
          balanceAfter: recipientAfter,
          counterparty: sender.walletId,
          note: input.note ?? "Transfer received",
        }),
      );
    }

    return stmts as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  const debited = results[0] as unknown as unknown[];
  if (!Array.isArray(debited) || debited.length === 0) {
    throw new AppError("Your balance changed while sending — please retry.");
  }
  // The recipient credit is the 6th statement (index 5) when a wallet recipient
  // exists. It used to be guarded on the balance we read, so a concurrent change
  // made it match zero rows while the sender's debit still committed — the
  // sender paid and the recipient got nothing. The credit is now an unguarded
  // `balance + amount` (atomic in SQL, cannot lose an update); if it still
  // returns no row the whole batch is rolled back by throwing here.
  if (recipient) {
    const credited = results[5] as unknown as unknown[];
    if (!Array.isArray(credited) || credited.length === 0) {
      throw new AppError("The recipient's wallet could not be credited — please retry.");
    }
  }

  return { transferId, amount, fee, status: isWallet ? "completed" : "pending" };
}

// ── withdrawal (§2.6) ───────────────────────────────────────────────────────
/**
 * §2.8 — a permitted withdrawal.
 *
 * "Permitted" is the whole point: a consumer may withdraw what is actually
 * theirs, which is their balance less any outstanding advance. Borrowed money is
 * not theirs to take out, and letting it out would turn the advance into free
 * cash. `withdrawableFrom` is the same rule the wallet page shows, so the number
 * on screen and the number enforced here cannot drift.
 *
 * The rail decides what happens next, and the app must not overstate it:
 *  - `gcc_wallet` settles HERE. The recipient's wallet is credited and a
 *    `transfer_in` row is written, so the money really has moved.
 *  - `bank`, `post_office` and `crypto` are instructions. The debit is recorded
 *    and the ledger row stays `pending`, because nothing in this application can
 *    move money to a bank, a post office or a chain. The note says so.
 */
export async function withdraw(input: {
  userId: string;
  amount: number;
  destination: string;
  rail?: string;
}) {
  const amount = Math.round(input.amount * 10000) / 10000;
  const rail = input.rail?.trim() || "bank";
  const destination = input.destination?.trim() ?? "";

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");

  const withdrawable = withdrawableFrom({
    balance: num(w.balance),
    advanceOutstanding: num(w.advanceOutstanding),
  });
  const problem = withdrawalProblem({ amount, withdrawable, destination, rail });
  if (problem) throw new AppError(problem);

  // A GCC-to-GCC payout needs a real wallet to land in. Checked before the debit
  // so a typo cannot take the money out of the sender and leave it nowhere.
  let recipient: { userId: string; walletId: string } | null = null;
  if (rail === "gcc_wallet") {
    const [r] = await db
      .select({ userId: s.wallets.userId, walletId: s.wallets.walletId })
      .from(s.wallets)
      .where(eq(s.wallets.walletId, destination))
      .limit(1);
    if (!r) throw new AppError("No GCC wallet has that ID — check it and try again.", "NOT_FOUND");
    if (r.userId === input.userId) {
      throw new AppError("That is your own wallet — a GCC-to-GCC payout has to go to someone else.");
    }
    recipient = r;
  }

  const after = num(w.balance) - amount;
  const settles = railSettlesHere(rail);

  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} - ${amount}` })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "withdrawal",
      amount: -amount,
      balanceAfter: after,
      counterparty: destination,
      note: settles
        ? `Paid out to GCC wallet ${destination}`
        : `Payout instruction by ${payoutRailLabel(rail)} — the transfer itself happens at the bank`,
      status: settles ? "settled" : "pending",
    }),
  ]);
  if (updated.length === 0) throw new AppError("Your balance changed while withdrawing — please retry.");

  // The receiving side of a GCC-to-GCC payout.
  //
  // The credit is `balance + amount` with NO balance guard. That expression is
  // atomic in SQL and can never lose an update, whereas guarding on the balance
  // we read could match zero rows (a concurrent change) and silently leave the
  // sender debited and the recipient uncredited — money that simply vanished.
  // If the recipient row is gone, the sender's debit is reversed instead.
  if (recipient) {
    const [rw] = await db.select().from(s.wallets).where(eq(s.wallets.userId, recipient.userId)).limit(1);
    if (!rw) {
      await atomic((d) => [
        d
          .update(s.wallets)
          .set({ balance: sql`${s.wallets.balance} + ${amount}` })
          .where(eq(s.wallets.userId, input.userId)),
        d.insert(s.ledger).values({
          userId: input.userId,
          kind: "refund",
          amount,
          balanceAfter: num(w.balance),
          counterparty: "GCC-to-GCC payout reversed",
          note: "The receiving wallet no longer exists — the payout was returned",
        }),
      ]);
      throw new AppError("The receiving wallet no longer exists — your balance was restored.", "CONFLICT");
    }
    const rAfter = num(rw.balance) + amount;
    await atomic((d) => [
      d
        .update(s.wallets)
        .set({ balance: sql`${s.wallets.balance} + ${amount}` })
        .where(eq(s.wallets.userId, recipient.userId))
        .returning(),
      d.insert(s.ledger).values({
        userId: recipient.userId,
        kind: "transfer_in",
        amount,
        balanceAfter: rAfter,
        counterparty: w.walletId,
        note: "GCC-to-GCC payout",
        status: "settled",
      }),
    ]);
  }

  return { amount, status: settles ? ("settled" as const) : ("pending" as const), rail };
}

// ── advance (§2.6 — up to 20% for 24 months) ────────────────────────────────
export async function requestAdvance(input: { userId: string; amount: number; months: number }) {
  const st = await getSettings();
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");

  const cap = (w.balance * num(st.advanceMaxPercent)) / 100;
  const months = Math.min(Math.max(1, Math.round(input.months)), st.advanceMaxMonths);
  const amount = Math.round(input.amount * 10000) / 10000;

  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
  if (amount > cap) {
    throw new AppError(
      `The advance limit is ${num(st.advanceMaxPercent)}% of your balance — ${cap.toFixed(2)} GCC.`,
    );
  }
  if (w.advanceOutstanding > 0) {
    throw new AppError("You already have an outstanding advance. Clear it before taking another.");
  }

  const after = w.balance + amount;
  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} + ${amount}`,
        advanceOutstanding: amount,
        advanceMonths: months,
      })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "advance",
      amount,
      balanceAfter: after,
      counterparty: "GCC advance facility",
      note: `Advance repayable over ${months} months`,
    }),
  ]);
  if (updated.length === 0) throw new AppError("Your balance changed while requesting — please retry.");
  return { amount, months, cap };
}

/**
 * §2.6 — repay an outstanding advance.
 *
 * Without this an advance was a one-way door: `advanceOutstanding` was set on
 * request and never cleared, so the consumer could never take another advance
 * and their withdrawable balance stayed permanently reduced by money they had
 * already been given. Repayment debits the wallet (guarded on the balance we
 * read) and reduces the outstanding amount by the same figure, in one batch.
 *
 * A repayment larger than what is owed is refused rather than silently
 * over-crediting the consumer's debt position; the caller repays the exact
 * remainder to clear it.
 */
export async function repayAdvance(input: { userId: string; amount: number }) {
  const amount = Math.round(input.amount * 10000) / 10000;
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");

  const outstanding = num(w.advanceOutstanding);
  if (outstanding <= 0) throw new AppError("You have no outstanding advance to repay.", "CONFLICT");
  if (amount > outstanding + 0.0001) {
    throw new AppError(
      `You only owe ${outstanding.toFixed(2)} GCC — repay that or less.`,
    );
  }
  if (num(w.balance) < amount) {
    throw new AppError(
      `Insufficient balance — you need ${amount.toFixed(2)} GCC to make this repayment.`,
    );
  }

  const remaining = round4(outstanding - amount);
  const after = round4(num(w.balance) - amount);

  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} - ${amount}`,
        advanceOutstanding: sql`greatest(${s.wallets.advanceOutstanding} - ${amount}, 0)`,
        ...(remaining <= 0 ? { advanceMonths: 0 } : {}),
      })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "advance_repayment",
      amount: -amount,
      balanceAfter: after,
      counterparty: "GCC advance facility",
      note: remaining <= 0 ? "Advance repaid in full" : `Advance repayment — ${remaining.toFixed(2)} GCC still outstanding`,
    }),
  ]);
  if (updated.length === 0) throw new AppError("Your balance changed while repaying — please retry.");
  return { repaid: amount, outstanding: remaining };
}

// ── profile / nominee / password (§3.0) ─────────────────────────────────────
export async function updateProfile(
  userId: string,
  patch: Partial<typeof s.profiles.$inferInsert>,
) {
  // A NEW photograph starts the five-year photo clock; re-saving the profile
  // without one must not. `photoUpdatedAt` is therefore derived here rather than
  // trusted from the caller, so no route can restart the clock on a picture that
  // has not changed — which would keep a lapsed photo looking current forever.
  const next: Partial<typeof s.profiles.$inferInsert> = { ...patch };
  if (typeof patch.photoKey === "string" && patch.photoKey.trim()) {
    next.photoUpdatedAt = new Date();
  }

  const [row] = await db
    .update(s.profiles)
    .set(next)
    .where(eq(s.profiles.userId, userId))
    .returning();

  // Re-encrypt the consumer's registration PII snapshot & refresh blind-index hash.
  if (row) {
    const vaultPatch = buildProfileVaultPatch(row);
    const [sealed] = await db
      .update(s.profiles)
      .set(vaultPatch)
      .where(eq(s.profiles.id, row.id))
      .returning();
    if (patch.state !== undefined || patch.countryCode !== undefined) {
      await syncWalletStateSegment(userId, row.countryCode ?? "IN", row.state);
    }
    return sealed ?? row;
  }

  return row;
}

/** Encrypts any legacy profile or wallet rows that do not yet carry AES-256-GCM envelopes. */
export async function backfillEncryptedRecords(): Promise<{
  profilesEncrypted: number;
  walletsEncrypted: number;
}> {
  const unsealedProfiles = await db
    .select()
    .from(s.profiles)
    .where(or(isNull(s.profiles.piiEncrypted), isNull(s.profiles.piiHash)));
  for (const p of unsealedProfiles) {
    await db.update(s.profiles).set(buildProfileVaultPatch(p)).where(eq(s.profiles.id, p.id));
  }

  const unsealedWallets = await db
    .select()
    .from(s.wallets)
    .where(or(isNull(s.wallets.walletIdEncrypted), isNull(s.wallets.walletIdHash)));
  for (const w of unsealedWallets) {
    await db.update(s.wallets).set(buildWalletVaultPatch(w.walletId)).where(eq(s.wallets.id, w.id));
  }

  return {
    profilesEncrypted: unsealedProfiles.length,
    walletsEncrypted: unsealedWallets.length,
  };
}

export async function getSecurityEncryptionStatus() {
  const [{ total: profilesTotal, sealed: profilesSealed }] = await db
    .select({
      total: sql<number>`count(*)::int`,
      sealed: sql<number>`count(${s.profiles.piiEncrypted})::int`,
    })
    .from(s.profiles);

  const [{ total: walletsTotal, sealed: walletsSealed }] = await db
    .select({
      total: sql<number>`count(*)::int`,
      sealed: sql<number>`count(${s.wallets.walletIdEncrypted})::int`,
    })
    .from(s.wallets);

  return {
    vault: vaultStatus(),
    storage: {
      browserLocalStorageForPii: false,
      accountIdGenerator: "CSPRNG (crypto.randomInt)",
      passwordHashing: "bcrypt (cost 10)",
      sessionRevocation: "DB session epoch",
      loginLockout: "DB-persisted auth_attempts",
    },
    coverage: {
      profilesTotal: Number(profilesTotal ?? 0),
      profilesEncrypted: Number(profilesSealed ?? 0),
      walletsTotal: Number(walletsTotal ?? 0),
      walletsEncrypted: Number(walletsSealed ?? 0),
    },
  };
}

// ── complaints (§6.5) ───────────────────────────────────────────────────────
export async function fileComplaint(input: { userId: string; ledgerId?: string; reason: string }) {
  // A complaint is always about ONE debit the consumer can see in their own
  // ledger. Without that row there is no amount to return, which is exactly why
  // a complaint filed with no id could never refund anything.
  if (!input.ledgerId) {
    throw new AppError("Choose the transaction you want to dispute from your ledger.");
  }
  const [l] = await db.select().from(s.ledger).where(eq(s.ledger.id, input.ledgerId)).limit(1);
  if (!l || l.userId !== input.userId) {
    throw new AppError("That transaction is not in your ledger.", "NOT_FOUND");
  }
  if (num(l.amount) >= 0) {
    throw new AppError("Only an outgoing payment can be disputed — pick the debit.");
  }
  if (!["transfer_out", "withdrawal", "fee"].includes(l.kind)) {
    throw new AppError("Only an outgoing payment can be disputed.");
  }

  const [already] = await db
    .select()
    .from(s.complaints)
    .where(and(eq(s.complaints.ledgerId, input.ledgerId), eq(s.complaints.status, "open")))
    .limit(1);
  if (already) throw new AppError("There is already an open complaint about this transaction.", "CONFLICT");

  const [row] = await db
    .insert(s.complaints)
    .values({ userId: input.userId, ledgerId: input.ledgerId, reason: input.reason.trim() })
    .returning();
  return row;
}

/**
 * §2.8 — a support request from the wallet's contact form.
 *
 * It writes ONE row into the complaints queue with `category = 'support'`. That
 * is the whole point: the administrator already works that queue, so a question
 * lands where it will be seen rather than in a second inbox nobody opens.
 *
 * No `ledgerId` is set and none is accepted, so the refund path in
 * `decideComplaint` cannot be reached for it — `disputedAmount` comes back null
 * and the queue says so, instead of offering a refund of zero.
 *
 * The shape is re-checked here, not only in the form: `supportRequestProblem` is
 * the same rule the form uses, so a request the UI would refuse cannot be filed
 * by calling the procedure directly.
 */
export async function fileSupportRequest(input: {
  userId: string;
  subject: string;
  message: string;
  topic: string;
}) {
  const problem = supportRequestProblem({
    subject: input.subject,
    message: input.message,
    topic: input.topic,
  });
  if (problem) throw new AppError(problem);

  // One open request per topic at a time. Without this a consumer can file the
  // same message repeatedly (a double click, or impatience) and the queue fills
  // with copies of one question.
  const [already] = await db
    .select({ id: s.complaints.id })
    .from(s.complaints)
    .where(
      and(
        eq(s.complaints.userId, input.userId),
        eq(s.complaints.category, "support"),
        eq(s.complaints.status, "open"),
        eq(s.complaints.topic, input.topic),
      ),
    )
    .limit(1);
  if (already) {
    throw new AppError(
      "You already have an open request on this topic — the administrator will answer that one rather than a duplicate.",
      "CONFLICT",
    );
  }

  const [row] = await db
    .insert(s.complaints)
    .values({
      userId: input.userId,
      category: "support",
      subject: input.subject.trim(),
      topic: input.topic,
      reason: input.message.trim(),
      status: "open",
    })
    .returning();
  return row;
}

export async function requestResignation(input: { userId: string; reason: string }) {
  const [open] = await db
    .select()
    .from(s.resignations)
    .where(and(eq(s.resignations.userId, input.userId), eq(s.resignations.status, "pending")))
    .limit(1);
  if (open) throw new AppError("You already have a resignation under review.", "CONFLICT");
  const [row] = await db
    .insert(s.resignations)
    .values({ userId: input.userId, reason: input.reason })
    .returning();
  return row;
}

// ── ADMIN ───────────────────────────────────────────────────────────────────
export async function adminSummary() {
  const st = await getSettings();

  const [issued] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(inArray(s.ledger.kind, ["living", "plantation", "salary", "award"]));

  const [held] = await db
    .select({ total: sql<string>`coalesce(sum(${s.wallets.balance}), 0)` })
    .from(s.wallets);

  const [accounts] = await db.select({ n: sql<string>`count(*)` }).from(s.wallets);
  const [pendingResign] = await db
    .select({ n: sql<string>`count(*)` })
    .from(s.resignations)
    .where(eq(s.resignations.status, "pending"));
  const [openComplaints] = await db
    .select({ n: sql<string>`count(*)` })
    .from(s.complaints)
    .where(eq(s.complaints.status, "open"));

  const scheme = await db
    .select({ kind: s.ledger.kind, total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(inArray(s.ledger.kind, ["living", "plantation", "salary", "pension", "award"]))
    .groupBy(s.ledger.kind);

  const schemeTotals: Record<string, number> = {};
  for (const r of scheme) schemeTotals[r.kind] = num(r.total);

  const totalIssued = num(issued?.total);
  const reserve = (totalIssued * num(st.reservePercent)) / 100;

  const [reservedRow] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(eq(s.ledger.kind, "reserve"));

  return {
    settings: st,
    totalIssued,
    reserve,
    reserveMapped: num(reservedRow?.total),
    reservePercent: num(st.reservePercent),
    totalHeld: num(held?.total),
    accountCount: num(accounts?.n),
    pendingResignations: num(pendingResign?.n),
    openComplaints: num(openComplaints?.n),
    schemeTotals,
  };
}

/**
 * The Global Consumer Coin Bank — the coin's treasury in one view.
 *
 * The console already shows each pot on its own page (reserve on the deduction
 * page, the emergency fund on its own, awards on theirs). What it could not
 * answer is the question a bank's balance sheet answers: how much of the coin
 * exists, how much of it the bank itself holds, and whether the reserve is
 * actually funded. This assembles that from the same rows those pages read, so
 * the numbers here and the numbers there cannot disagree.
 *
 * Every figure is derived, never stored: there is no "bank balance" column to
 * drift out of step with the ledger.
 */
export async function coinBank() {
  const st = await getSettings();
  const summary = await adminSummary();

  // What the scheme has created, by stream — the liability side.
  const issuedByKind = await db
    .select({ kind: s.ledger.kind, total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(inArray(s.ledger.kind, ["living", "plantation", "salary", "pension", "award"]))
    .groupBy(s.ledger.kind);

  const issued: Record<string, number> = {};
  for (const r of issuedByKind) issued[r.kind] = num(r.total);

  // What the bank holds, by pot — the asset side. The reserve is the admin's
  // own wallet balance tagged `reserve` in the ledger; the other three are
  // running balances on the settings row.
  const [reserveHeld] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(eq(s.ledger.kind, "reserve"));

  const [feesTaken] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(eq(s.ledger.kind, "fee"));

  const [swept] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(eq(s.ledger.kind, "deduction"));

  // What the scheme has taken back. Every fake-deleted account has the coin the
  // system issued to it reversed, and each reversal is a negative ledger row
  // marked `Admin reversal`. Summing those rows is the reversed total — derived
  // from the ledger like every other figure on this page, never stored.
  const [reversedRow] = await db
    .select({
      total: sql<string>`coalesce(sum(-${s.ledger.amount}), 0)`,
      entries: sql<string>`count(*)`,
      accounts: sql<string>`count(distinct ${s.ledger.userId})`,
    })
    .from(s.ledger)
    .where(and(eq(s.ledger.counterparty, REVERSAL_COUNTERPARTY), sql`${s.ledger.amount} < 0`));

  const [fakeDeletedRow] = await db
    .select({ n: sql<string>`count(*)` })
    .from(s.profiles)
    .where(sql`${s.profiles.deletedAt} is not null`);

  const pots = {
    reserve: num(reserveHeld?.total),
    deduction: num(st.deductionBalance),
    emergency: num(st.emergencyBalance),
    award: num(st.awardBalance),
  };

  // Only the reserve and the deduction account hold coin that actually exists.
  // The emergency and award balances are POLICY FUND SIZES — the ceiling a
  // release may draw on (390 trillion GCC for emergency, 1 trillion for awards)
  // — not coin the scheme has issued. Adding them to the bank's holdings would
  // report a treasury many orders of magnitude larger than the coin itself, so
  // they are reported separately as headroom, never as holdings.
  const bankHeld = round4(pots.reserve + pots.deduction);
  const inWallets = summary.totalHeld;
  const totalIssued = summary.totalIssued;

  // The reserve is the one pot with a stated target, so it is the one that can
  // be "short". A negative shortfall means the reserve is over-funded.
  const reserveTarget = summary.reserve;
  const reserveShortfall = round4(Math.max(0, reserveTarget - pots.reserve));

  // Recent treasury movement: only the kinds that touch a bank pot, so this
  // reads as the bank's own statement rather than a copy of the admin ledger.
  const movements = await db
    .select({
      id: s.ledger.id,
      kind: s.ledger.kind,
      amount: s.ledger.amount,
      balanceAfter: s.ledger.balanceAfter,
      counterparty: s.ledger.counterparty,
      note: s.ledger.note,
      status: s.ledger.status,
      createdAt: s.ledger.createdAt,
    })
    .from(s.ledger)
    .where(inArray(s.ledger.kind, ["reserve", "deduction", "emergency", "award", "fee"]))
    .orderBy(desc(s.ledger.createdAt))
    .limit(40);

  // Where the coin is held, by country — the bank's exposure map.
  const byCountry = await db
    .select({
      countryCode: s.profiles.countryCode,
      accounts: sql<string>`count(*)`,
      coins: sql<string>`coalesce(sum(${s.wallets.balance}), 0)`,
    })
    .from(s.profiles)
    .innerJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .groupBy(s.profiles.countryCode)
    .orderBy(desc(sql`coalesce(sum(${s.wallets.balance}), 0)`));

  return {
    /** The coin's price in USD, so the bank can be read in money as well. */
    coinUsd: num(st.coinUsd),
    reservePercent: num(st.reservePercent),
    /** Everything the scheme has ever created. */
    totalIssued,
    issuedByKind: issued,
    /** The four pots, as the settings row and the ledger hold them. */
    pots,
    /**
     * Coin the bank actually holds: the reserve plus the deduction account.
     * The emergency and award balances are fund CEILINGS, not holdings — see
     * `fundCeilings`.
     */
    bankHeld,
    /** What consumers hold between them. */
    inWallets,
    /** bankHeld + inWallets — the whole coin, accounted for. */
    accountedFor: round4(bankHeld + inWallets),
    /**
     * The emergency and award balances are the most a release may draw on, not
     * coin in the bank. Reported apart so they are never read as holdings.
     */
    fundCeilings: {
      emergency: pots.emergency,
      award: pots.award,
    },
    /** The reserve's stated target and how far short of it the bank is. */
    reserveTarget,
    reserveShortfall,
    reserveFunded: reserveShortfall <= 0.0001,
    /** Fees and cap sweeps that fed the deduction pot. */
    feesTaken: num(feesTaken?.total),
    swept: num(swept?.total),
    /**
     * Coin the scheme has taken back from fake-deleted accounts.
     *
     * Reported apart from the holdings above rather than as a fifth pot: a
     * reversal debits the consumer and credits the bank's current account, so
     * the coin is already inside `bankHeld` — this is the running total of what
     * was reversed, not coin sitting somewhere else.
     */
    reversed: {
      total: num(reversedRow?.total),
      entries: num(reversedRow?.entries),
      accounts: num(reversedRow?.accounts),
    },
    /** How many accounts are currently hidden by a fake delete. */
    fakeDeletedAccounts: num(fakeDeletedRow?.n),
    accountCount: summary.accountCount,
    movements,
    byCountry: byCountry.map((c) => ({
      countryCode: c.countryCode,
      accounts: num(c.accounts),
      coins: num(c.coins),
    })),
  };
}

/**
 * How much of the current account belongs to each scheme fund.
 *
 * The account is one pot, so its balance alone cannot answer "how much of this
 * is the emergency fund?". This sums the movements per `fund` and returns the
 * streams that actually hold something, largest first. A stream that has been
 * fully paid out drops off rather than showing a zero row.
 *
 * Rows written before `fund` existed carry null and are reported as the bank's
 * own funds, which is what they were.
 */
export async function bankFundBreakdown(accountId: string) {
  const rows = await db
    .select({
      fund: s.bankAccountMovements.fund,
      total: sql<string>`sum(${s.bankAccountMovements.amount})`,
    })
    .from(s.bankAccountMovements)
    .where(eq(s.bankAccountMovements.accountId, accountId))
    .groupBy(s.bankAccountMovements.fund);

  return rows
    .map((r) => ({ fund: r.fund ?? "other", amount: round4(num(r.total)) }))
    .filter((r) => Math.abs(r.amount) > 0.00005)
    .sort((a, b) => b.amount - a.amount);
}

/**
 * §2.8 — answering a support request.
 *
 * A support request is closed by an answer, not by a decision: there is no money
 * to uphold or reject, so reusing `decideComplaint` would have recorded a
 * question as "rejected" and put it in the same count as a refused refund. This
 * sets `status = 'answered'` and stores the reply in `decisionNote`, which is the
 * field the consumer's "Your messages" panel reads.
 *
 * Guarded on `status = 'open'` and on the row being a support request, so a
 * dispute can never be closed through this path and lose its refund.
 */
export async function answerSupportRequest(input: { id: string; reply: string }) {
  const reply = input.reply?.trim();
  if (!reply || reply.length < 5) {
    throw new AppError("Write a reply of at least 5 characters — the consumer sees this as the answer.");
  }
  if (reply.length > 2000) throw new AppError("Keep the reply under 2000 characters.");

  const [c] = await db.select().from(s.complaints).where(eq(s.complaints.id, input.id)).limit(1);
  if (!c) throw new AppError("That request was not found.", "NOT_FOUND");
  if (c.category !== "support") {
    throw new AppError("That is a payment dispute, not a support request — decide it with a refund or a rejection.", "CONFLICT");
  }
  if (c.status !== "open") throw new AppError("This request was already answered.", "CONFLICT");

  const [row] = await db
    .update(s.complaints)
    .set({ status: "answered", decisionNote: reply, decidedAt: new Date() })
    .where(and(eq(s.complaints.id, input.id), eq(s.complaints.status, "open")))
    .returning();
  if (!row) throw new AppError("This request was already answered.", "CONFLICT");
  return row;
}

// ── the bank's own current account (§2.8) ──────────────────────────────────────
// The account the bank pays out of. Everything below is the bank acting on its
// own money, not a user's: no wallet row is touched, no cap sweep applies, and
// nothing here can be reached with a consumer session — routers.ts puts every
// one of these behind adminProcedure.

/**
 * The current account's number.
 *
 * Derived from the count of accounts already opened, so the first one is
 * `GCC-BANK-000001` and the number reads as the bank's own series rather than a
 * consumer wallet ID (`GCC-IN-MP-14442-56003`). The unique index on the column
 * is the real guard: if two administrators opened one at once, the loser gets a
 * constraint violation and is told to retry, not a second account.
 */
async function nextBankAccountNumber(): Promise<string> {
  const [row] = await db.select({ n: sql<string>`count(*)` }).from(s.bankAccounts);
  return `GCC-BANK-${String(num(row?.n) + 1).padStart(6, "0")}`;
}

/** Every bank account, newest first, with its movement count. */
export async function listBankAccounts() {
  const accounts = await db.select().from(s.bankAccounts).orderBy(desc(s.bankAccounts.openedAt));
  const ids = accounts.map((a) => a.id);
  const movementCounts = ids.length
    ? await db
        .select({ accountId: s.bankAccountMovements.accountId, n: sql<string>`count(*)` })
        .from(s.bankAccountMovements)
        .where(inArray(s.bankAccountMovements.accountId, ids))
        .groupBy(s.bankAccountMovements.accountId)
    : [];
  const counts: Record<string, number> = {};
  for (const m of movementCounts) counts[m.accountId] = num(m.n);
  return accounts.map((a) => ({ ...a, movements: counts[a.id] ?? 0 }));
}

/**
 * Opens the bank's current account.
 *
 * "Fully operated" is `status = 'open'`, set on the row as it is created — there
 * is no pending state and nothing to approve afterwards. The account starts at
 * zero and is funded separately (`fundCurrentAccount`), because opening an
 * account and moving money into it are two different decisions and combining
 * them would credit a balance nobody chose.
 *
 * Opening a second current account while one is open is refused rather than
 * silently allowed: two operating accounts would split the bank's payout cash
 * across them and make "the bank's balance" ambiguous.
 */
export async function openCurrentAccount(input: {
  adminUserId: string;
  holderName?: string;
  swiftCode?: string;
  note?: string;
}) {
  const [existing] = await db
    .select()
    .from(s.bankAccounts)
    .where(and(eq(s.bankAccounts.kind, "current"), eq(s.bankAccounts.status, "open")))
    .limit(1);
  if (existing) {
    throw new AppError(
      `The bank already has an open current account (${existing.accountNumber}). Fund that one, or close it first.`,
      "CONFLICT",
    );
  }

  const holderName = input.holderName?.trim() || "Global Consumer Coin Bank";
  const accountNumber = await nextBankAccountNumber();
  const swiftCode = input.swiftCode ? normalizeSwift(input.swiftCode) : null;

  try {
    const [row] = await db
      .insert(s.bankAccounts)
      .values({
        kind: "current",
        accountNumber,
        holderName,
        swiftCode,
        status: "open",
        openedBy: input.adminUserId,
        note: input.note?.trim() || null,
      })
      .returning();
    // §6.9 — the first credit: the scheme's emergency and award funds are
    // credited into the account the moment it opens, so a release has coin
    // behind it. Idempotent, so re-opening after a close does not double it.
    await ensureGenesisFunding();
    return row;
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new AppError("That account number was taken while opening — please try again.", "CONFLICT");
    }
    throw e;
  }
}

/**
 * A SWIFT/BIC code, normalised and checked.
 *
 * The shape is fixed by ISO 9362: four letters of bank code, two of country,
 * two of location, then an optional three-character branch — 8 or 11 characters,
 * all letters and digits, no spaces. Checked rather than stored as typed because
 * a wrong code sends a wire to an account that does not exist, and the sender
 * only finds out days later.
 */
export function normalizeSwift(raw: string): string {
  const code = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(code)) {
    throw new AppError(
      "That is not a SWIFT/BIC code. It is 8 or 11 characters: four letters of bank code, two of country, two of location, then an optional three-character branch.",
    );
  }
  return code;
}

/** Sets the current account's SWIFT/BIC. */
export async function setBankSwiftCode(input: { accountId: string; swiftCode: string }) {
  const code = input.swiftCode.trim() ? normalizeSwift(input.swiftCode) : null;
  const [row] = await db
    .update(s.bankAccounts)
    .set({ swiftCode: code })
    .where(eq(s.bankAccounts.id, input.accountId))
    .returning();
  if (!row) throw new AppError("That bank account was not found.", "NOT_FOUND");
  return row;
}

/** The open current account, or null. */
export async function getCurrentAccount() {
  const [row] = await db
    .select()
    .from(s.bankAccounts)
    .where(and(eq(s.bankAccounts.kind, "current"), eq(s.bankAccounts.status, "open")))
    .limit(1);
  return row ?? null;
}

/**
 * §6.9 — the first credit: the scheme's two big funds are credited INTO the
 * bank's current account before anything is distributed out of it.
 *
 * The emergency fund (390 trillion GCC — 2 trillion for each of the 195
 * countries) and the award fund (1 trillion GCC) are the scheme's own money, and
 * the scheme says they are credited to the current account first and then
 * transferred out country by country / award by award. Until this runs, those
 * two figures exist only as `settings` ceilings with no coin behind them in the
 * account, so a release would have nothing to draw on.
 *
 * Idempotent: it looks for the two genesis movements by their `note` marker and
 * credits only what is missing. The award figure is reduced by whatever the
 * award fund has already paid out (`awardBalance` is the remaining ceiling), so
 * a scheme that has already granted awards is not credited for money it has
 * already spent.
 */
export async function ensureGenesisFunding() {
  const account = await getCurrentAccount();
  if (!account) return { credited: 0, skipped: true as const };

  const st = await getSettings();
  const existing = await db
    .select({ note: s.bankAccountMovements.note, amount: s.bankAccountMovements.amount })
    .from(s.bankAccountMovements)
    .where(and(eq(s.bankAccountMovements.accountId, account.id), eq(s.bankAccountMovements.kind, "funding")));

  const hasEmergency = existing.some((m) => (m.note ?? "").includes("Genesis — emergency fund"));
  const hasAward = existing.some((m) => (m.note ?? "").includes("Genesis — award fund"));

  const emergencyTarget = num(st.emergencyFund); // 390 trillion
  const awardTarget = num(st.awardFund); // 1 trillion
  const awardRemaining = num(st.awardBalance); // what is left of the award ceiling
  const awardToCredit = round4(Math.max(0, awardTarget - awardRemaining));

  const credits: { fund: string; amount: number; note: string }[] = [];
  if (!hasEmergency && emergencyTarget > 0) {
    credits.push({
      fund: "emergency",
      amount: emergencyTarget,
      note: "Genesis — emergency fund credited to the current account (390 trillion GCC, 2 trillion per country)",
    });
  }
  if (!hasAward && awardToCredit > 0) {
    credits.push({
      fund: "award",
      amount: awardToCredit,
      note: "Genesis — award fund credited to the current account (1 trillion GCC)",
    });
  }
  if (credits.length === 0) return { credited: 0, skipped: true as const };

  const total = round4(credits.reduce((a, c) => a + c.amount, 0));
  const balanceAfter = round4(num(account.balance) + total);

  await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} + ${total}` })
      .where(eq(s.bankAccounts.id, account.id)),
    ...credits.map((c) =>
      d.insert(s.bankAccountMovements).values({
        accountId: account.id,
        kind: "funding",
        fund: c.fund,
        amount: c.amount,
        balanceAfter,
        counterparty: "Global Consumer Coin scheme",
        note: c.note,
      }),
    ),
  ]);

  return { credited: total, skipped: false as const, balanceAfter };
}

/**
 * §6.11 — what the current account must hold for the scheme's population, and
 * what it actually holds.
 *
 * The plan itself is pure arithmetic in `shared/funding.ts`; this only supplies
 * the live inputs (the rates the administrator has set, the two reserves) and
 * the account's balance, so the console and the server cannot disagree about the
 * figure.
 */
export async function fundingPosition() {
  const account = await getCurrentAccount();
  const st = await getSettings();
  const plan = fundingPlan({
    hourlyRate: num(st.hourlyRate),
    dailyPlantation: num(st.dailyPlantation),
    emergencyFund: num(st.emergencyFund),
    awardFund: num(st.awardFund),
    years: num(st.fundingHorizonYears) || undefined,
  });
  const balance = account ? num(account.balance) : 0;
  return {
    account: account
      ? { id: account.id, accountNumber: account.accountNumber, balance }
      : null,
    plan,
    balance,
    shortfall: fundingShortfall(plan, balance),
    covered: balance >= plan.required,
  };
}

/**
 * §6.11 — top the current account up to the funding plan.
 *
 * It credits the SHORTFALL, not the whole plan: an account that already holds
 * part of the money is topped up by the difference, so pressing the button twice
 * does not double the bank's balance. When the account already covers the plan
 * it credits nothing and says so.
 *
 * The movement is recorded as `funding` with a note naming the population, so
 * the statement explains where the money came from rather than showing an
 * unexplained jump.
 */
export async function fundToSchemePlan(_input: { adminUserId: string }) {
  const account = await getCurrentAccount();
  if (!account) {
    throw new AppError(
      "There is no open current account to fund. Open it first.",
      "NOT_FOUND",
    );
  }

  const st = await getSettings();
  const plan = fundingPlan({
    hourlyRate: num(st.hourlyRate),
    dailyPlantation: num(st.dailyPlantation),
    emergencyFund: num(st.emergencyFund),
    awardFund: num(st.awardFund),
    years: num(st.fundingHorizonYears) || undefined,
  });

  const balance = num(account.balance);
  // `fundingShortfall` is balance − required, so a NEGATIVE value means the
  // account is short. Reading it the other way round is what made this return
  // "already covered" on an account that was quadrillions short.
  const shortfall = fundingShortfall(plan, balance);
  if (shortfall >= 0) {
    return {
      credited: 0,
      alreadyCovered: true as const,
      required: plan.required,
      balance,
    };
  }

  const amount = round4(-shortfall);
  const balanceAfter = round4(balance + amount);

  await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} + ${amount}` })
      .where(eq(s.bankAccounts.id, account.id)),
    d.insert(s.bankAccountMovements).values({
      accountId: account.id,
      kind: "funding",
      fund: "other",
      amount,
      balanceAfter,
      counterparty: "Global Consumer Coin scheme",
      note: `Scheme funding — ${plan.population.toLocaleString("en-US")} consumers × the scheme's rates, plus the emergency and award reserves`,
    }),
  ]);

  return {
    credited: amount,
    alreadyCovered: false as const,
    required: plan.required,
    balance: balanceAfter,
  };
}

/**
 * §6.9 — the automatic distribution: on the interval the administrator sets,
 * every wallet (consumers AND administrators) is accrued, and each credit is
 * paid out of the current account by `creditStream`.
 *
 * The interval is a floor. `runDistribution` returns early when less than
 * `distributionIntervalMinutes` has passed since `lastDistributionAt`, so a
 * frequent tick (the server's own timer) does not distribute more often than the
 * administrator chose. `force` skips the gate for the "Run now" button.
 *
 * It is safe to call concurrently: `creditStream` guards both the bank debit and
 * the wallet credit on the values it read, so a double pass credits once.
 */
export async function runDistribution(opts: { force?: boolean } = {}) {
  const st = await getSettings();
  const intervalMs = Math.max(1, num(st.distributionIntervalMinutes)) * 60_000;
  const now = Date.now();
  const last = st.lastDistributionAt ? st.lastDistributionAt.getTime() : 0;
  if (!opts.force && last > 0 && now - last < intervalMs) {
    return { ran: false as const, reason: "interval-not-elapsed" as const, nextDueAt: new Date(last + intervalMs) };
  }

  const rows = await db.select({ userId: s.wallets.userId }).from(s.wallets);
  let credited = 0;
  let accounts = 0;
  for (const r of rows) {
    const before = await db
      .select({ b: s.wallets.balance })
      .from(s.wallets)
      .where(eq(s.wallets.userId, r.userId))
      .limit(1);
    await accrue(r.userId);
    const after = await db
      .select({ b: s.wallets.balance })
      .from(s.wallets)
      .where(eq(s.wallets.userId, r.userId))
      .limit(1);
    const delta = round4(num(after[0]?.b) - num(before[0]?.b));
    if (delta > 0) {
      credited = round4(credited + delta);
      accounts += 1;
    }
  }

  await db
    .update(s.settings)
    .set({ lastDistributionAt: new Date() })
    .where(eq(s.settings.id, "global"));

  return { ran: true as const, accounts, credited, wallets: rows.length };
}

/** §6.9 — the administrator sets how often distribution runs, in minutes. */
export async function setDistributionInterval(minutes: number) {
  const m = Math.round(minutes);
  if (!Number.isFinite(m) || m < 1) throw new AppError("The interval must be at least 1 minute.");
  if (m > 60 * 24 * 31) throw new AppError("The interval cannot be longer than 31 days.");
  const [row] = await db
    .update(s.settings)
    .set({ distributionIntervalMinutes: m, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"))
    .returning();
  return row;
}

/**
 * §6.11 — the horizon the account is funded for, in years.
 *
 * The recurring streams are multiplied by this; the two reserves are not, because
 * they are ceilings held once. It is a policy decision, so it is validated here
 * as well as in the form: a horizon of 0 would fund nothing, and a horizon of a
 * million years would produce a figure that overflows the money column and reads
 * as a typo rather than a plan.
 */
export async function setFundingHorizon(years: number) {
  const y = Math.round(years);
  if (!Number.isFinite(y) || y < 1) throw new AppError("The horizon must be at least 1 year.");
  if (y > 10_000) throw new AppError("The horizon cannot be longer than 10,000 years.");
  const [row] = await db
    .update(s.settings)
    .set({ fundingHorizonYears: y, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"))
    .returning();
  return { years: row.fundingHorizonYears };
}

/**
 * §6.9 — the pension each post would pay, for the console's preview.
 *
 * It reads the salary fixed for each post and converts it to a monthly figure
 * before taking 50 %, because the scheme pays a pension monthly whatever
 * frequency the salary was paid on. The arithmetic lives in `shared/pension.ts`
 * so the preview and the accrual cannot disagree.
 */
export async function pensionPreviewByPost() {
  const [rows, st] = await Promise.all([listSalaryPosts(), getSettings()]);
  const set = new Map(rows.map((r) => [r.post, r]));

  const preview = pensionPreview(
    POSTS.map((post) =>
      pensionPreviewForPost({
        post,
        salaryAmount: set.get(post)?.salaryAmount ?? null,
        frequency: set.get(post)?.frequency ?? null,
        activeAppointments: set.get(post)?.activeAppointments ?? 0,
      }),
    ),
  );

  return {
    ...preview,
    /** The share the scheme pays, so the page can state it rather than hardcode it. */
    share: PENSION_SHARE,
    defaultFrequency: st.salaryFrequency,
  };
}

/**
 * §6.11 — the account's balance against the funding plan, over time.
 *
 * The balance series is REAL: every movement stores the balance it left behind,
 * so each day's closing figure is the last movement of that day, not a
 * reconstruction. A day with no movement carries the previous day's balance
 * forward, because the account did not change — a gap would read as missing data.
 *
 * The plan line is the plan **as it stands today**, drawn flat across the window.
 * That is a deliberate limitation and the page says so: the plan is derived from
 * the rates and the horizon, and nothing records what those were on a past day.
 * A line that pretended to be historical would be a fabrication; a flat line
 * labelled "today's plan" is the truth, and it still answers the question the
 * chart exists for — is the account gaining on the plan or falling behind it?
 */
export async function balanceVsPlanHistory(accountId: string, days = 90) {
  const span = Math.max(1, Math.min(365, Math.round(days)));
  const st = await getSettings();
  const plan = fundingPlan({
    hourlyRate: num(st.hourlyRate),
    dailyPlantation: num(st.dailyPlantation),
    emergencyFund: num(st.emergencyFund),
    awardFund: num(st.awardFund),
    years: num(st.fundingHorizonYears) || undefined,
  });

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (span - 1));

  const rows = await db
    .select({
      day: sql<string>`to_char(${s.bankAccountMovements.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      balanceAfter: s.bankAccountMovements.balanceAfter,
      createdAt: s.bankAccountMovements.createdAt,
    })
    .from(s.bankAccountMovements)
    .where(
      and(
        eq(s.bankAccountMovements.accountId, accountId),
        gte(s.bankAccountMovements.createdAt, since),
      ),
    )
    .orderBy(asc(s.bankAccountMovements.createdAt));

  // The closing balance of each day: the last movement that day.
  const closing = new Map<string, number>();
  for (const r of rows) closing.set(r.day, num(r.balanceAfter));

  // The balance the window opens with — the last movement BEFORE it, so the
  // first day is not drawn as zero.
  const [before] = await db
    .select({ balanceAfter: s.bankAccountMovements.balanceAfter })
    .from(s.bankAccountMovements)
    .where(
      and(
        eq(s.bankAccountMovements.accountId, accountId),
        sql`${s.bankAccountMovements.createdAt} < ${since}`,
      ),
    )
    .orderBy(desc(s.bankAccountMovements.createdAt))
    .limit(1);

  let running = before ? num(before.balanceAfter) : 0;
  const series: { day: string; balance: number; plan: number; moved: boolean }[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const moved = closing.has(key);
    if (moved) running = closing.get(key) as number;
    series.push({ day: key, balance: round4(running), plan: plan.required, moved });
  }

  const first = series[0]?.balance ?? 0;
  const last = series[series.length - 1]?.balance ?? 0;

  return {
    days: span,
    series,
    plan: {
      required: plan.required,
      years: plan.years,
      population: plan.population,
    },
    /** How the balance moved across the window, and whether it gained on the plan. */
    opening: first,
    closing: last,
    change: round4(last - first),
    /** Positive means the account is closer to the plan than it was. */
    gapNow: round4(last - plan.required),
    gapThen: round4(first - plan.required),
    covered: last >= plan.required,
    /** Days in the window with at least one movement. */
    activeDays: series.filter((p) => p.moved).length,
  };
}

/**
 * §6.9 — the pension register: every resigned account and what it is paid.
 *
 * The scheme pays a resigned account 50 % of its last appointment's salary once
 * a month, for as long as the administrator keeps the resignation accepted. The
 * console could show the *preview* (what a post would pay) but not the *register*
 * (who is actually being paid, how much, and when the next payment falls due) —
 * which is the question an administrator asks when the bank's balance has to
 * cover a monthly bill.
 *
 * Three things it is careful about:
 *
 * 1. **The pension follows the appointment, not the post.** It is 50 % of the
 *    salary the last appointment was ISSUED with, converted to a month. A post's
 *    salary can be changed afterwards; an issued appointment's pension must not
 *    move with it, so the figure is read from the appointment row.
 *
 * 2. **"Approved" is the resignation's status, not a separate flag.** A pension
 *    is paid only while the resignation is `accepted`. A `pending` resignation
 *    pays nothing yet, and a `removed` one pays nothing at all — both are shown
 *    with that state rather than as a zero pension.
 *
 * 3. **The next payment date is derived from the clock, not guessed.** The
 *    server pays whole elapsed months from `lastPensionAt`, so the next payment
 *    falls due one month after that clock — which is what the register shows.
 */
export async function pensionRegister() {
  const rows = await db
    .select({
      userId: s.wallets.userId,
      walletId: s.wallets.walletId,
      status: s.wallets.status,
      balance: s.wallets.balance,
      pensionBalance: s.wallets.pensionBalance,
      lastPensionAt: s.wallets.lastPensionAt,
      activatedAt: s.wallets.activatedAt,
      fullName: s.profiles.fullName,
      email: s.profiles.email,
      countryCode: s.profiles.countryCode,
    })
    .from(s.wallets)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.wallets.userId))
    .where(eq(s.wallets.status, "resigned"))
    .orderBy(asc(s.profiles.fullName));

  if (rows.length === 0) {
    return {
      rows: [] as {
        userId: string;
        walletId: string;
        fullName: string | null;
        email: string | null;
        countryCode: string | null;
        post: string | null;
        salaryAmount: number | null;
        frequency: string | null;
        monthlyPension: number | null;
        resignationStatus: string | null;
        approved: boolean;
        monthsPaid: number;
        totalPaid: number;
        lastPaidAt: string | null;
        nextDueAt: string | null;
        dueNow: boolean;
        pensionPot: number;
      }[],
      count: 0,
      approvedCount: 0,
      monthlyBill: 0,
      yearlyBill: 0,
      totalPaid: 0,
      dueNowCount: 0,
      unpriced: 0,
    };
  }

  const userIds = rows.map((r) => r.userId);

  // Every appointment for these accounts, newest first, so the LAST one per
  // account is the one the pension follows.
  const appts = await db
    .select({
      userId: s.appointments.userId,
      post: s.appointments.post,
      salaryAmount: s.appointments.salaryAmount,
      frequency: s.appointments.frequency,
      createdAt: s.appointments.createdAt,
    })
    .from(s.appointments)
    .where(inArray(s.appointments.userId, userIds))
    .orderBy(desc(s.appointments.createdAt));

  const lastAppt = new Map<string, (typeof appts)[number]>();
  for (const a of appts) if (!lastAppt.has(a.userId)) lastAppt.set(a.userId, a);

  // The resignation that governs each account: the most recent one.
  const resigns = await db
    .select({
      userId: s.resignations.userId,
      status: s.resignations.status,
      createdAt: s.resignations.createdAt,
    })
    .from(s.resignations)
    .where(inArray(s.resignations.userId, userIds))
    .orderBy(desc(s.resignations.createdAt));

  const lastResign = new Map<string, (typeof resigns)[number]>();
  for (const r of resigns) if (!lastResign.has(r.userId)) lastResign.set(r.userId, r);

  // What each account has actually been paid in pension, from the ledger.
  const paid = await db
    .select({
      userId: s.ledger.userId,
      total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)`,
      n: sql<string>`count(*)`,
      last: sql<string | null>`max(${s.ledger.createdAt})`,
    })
    .from(s.ledger)
    .where(and(inArray(s.ledger.userId, userIds), eq(s.ledger.kind, "pension")))
    .groupBy(s.ledger.userId);

  const paidBy = new Map(paid.map((p) => [p.userId, p]));

  const now = new Date();
  const out = rows.map((r) => {
    const a = lastAppt.get(r.userId);
    const res = lastResign.get(r.userId);
    const approved = res?.status === "accepted";

    // The pension is 50 % of the appointment's salary, expressed monthly. A post
    // with no appointment (or an appointment with no salary) has no pension to
    // pay, and says so rather than showing 0.00.
    const monthly =
      a && num(a.salaryAmount) > 0 ? monthlyPension(num(a.salaryAmount), a.frequency) : null;

    const p = paidBy.get(r.userId);
    const totalPaid = num(p?.total);

    // The next payment falls due one month after the clock the server pays from.
    const next = new Date(r.lastPensionAt);
    next.setMonth(next.getMonth() + 1);
    const dueNow = approved && monthly !== null && monthly > 0 && next.getTime() <= now.getTime();

    return {
      userId: r.userId,
      walletId: r.walletId,
      fullName: r.fullName,
      email: r.email,
      countryCode: r.countryCode,
      post: a?.post ?? null,
      salaryAmount: a ? num(a.salaryAmount) : null,
      frequency: a?.frequency ?? null,
      monthlyPension: monthly,
      resignationStatus: res?.status ?? null,
      approved,
      monthsPaid: num(p?.n),
      totalPaid,
      lastPaidAt: p?.last ?? null,
      nextDueAt: monthly !== null && monthly > 0 ? next.toISOString() : null,
      dueNow,
      pensionPot: num(r.pensionBalance),
    };
  });

  const approvedRows = out.filter((r) => r.approved && r.monthlyPension !== null);
  const monthlyBill = round4(approvedRows.reduce((a, r) => a + (r.monthlyPension ?? 0), 0));

  return {
    rows: out,
    count: out.length,
    approvedCount: out.filter((r) => r.approved).length,
    monthlyBill,
    yearlyBill: round4(monthlyBill * 12),
    totalPaid: round4(out.reduce((a, r) => a + r.totalPaid, 0)),
    dueNowCount: out.filter((r) => r.dueNow).length,
    unpriced: out.filter((r) => r.monthlyPension === null).length,
  };
}

/**
 * §6.9 — the pension register as a CSV, for the administrator's own records.
 *
 * It is built from `pensionRegister()` itself rather than from a second query,
 * so the file and the page can never disagree: whatever the register says a
 * pension is, the file says the same. That is the whole point of an export — a
 * spreadsheet that quietly prices a pension differently from the screen is worse
 * than no export at all.
 *
 * Two things the file is careful about:
 *
 * 1. **A missing figure is empty, not zero.** A post with no salary has no
 *    pension; writing `0` would read as "this person is paid nothing", which is
 *    a different and wrong statement. The column is left blank and the Status
 *    column says why.
 * 2. **The status is spelled out.** `approved` / `pending` / `removed` /
 *    `no resignation` is what decides whether money moves, so it is a column of
 *    its own rather than something the reader has to infer from a blank pension.
 */
export async function pensionRegisterCsv() {
  const reg = await pensionRegister();

  const rows = reg.rows.map((r) => ({
    walletId: r.walletId,
    fullName: r.fullName,
    email: r.email,
    countryCode: r.countryCode,
    post: r.post,
    salaryAmount: r.salaryAmount,
    frequency: r.frequency,
    monthlyPension: r.monthlyPension,
    status: r.approved
      ? "approved"
      : r.resignationStatus === "pending"
        ? "pending"
        : r.resignationStatus === "removed"
          ? "removed"
          : "no resignation",
    monthsPaid: r.monthsPaid,
    totalPaid: r.totalPaid,
    lastPaidAt: r.lastPaidAt,
    nextDueAt: r.nextDueAt,
    dueNow: r.dueNow ? "yes" : "no",
  }));

  const csv = toCsv(rows as unknown as Record<string, unknown>[], [
    { key: "walletId", label: "Wallet ID" },
    { key: "fullName", label: "Account holder" },
    { key: "email", label: "Email" },
    { key: "countryCode", label: "Country" },
    { key: "post", label: "Post" },
    { key: "salaryAmount", label: "Salary (as issued)" },
    { key: "frequency", label: "Salary frequency" },
    { key: "monthlyPension", label: "Pension per month (GCC)" },
    { key: "status", label: "Resignation status" },
    { key: "monthsPaid", label: "Payments made" },
    { key: "totalPaid", label: "Pension paid to date (GCC)" },
    { key: "lastPaidAt", label: "Last paid at (UTC)" },
    { key: "nextDueAt", label: "Next due at (UTC)" },
    { key: "dueNow", label: "Due now" },
  ]);

  return {
    csv,
    rows: rows.length,
    // The summary the page shows, so the file can be reconciled against it.
    monthlyBill: reg.monthlyBill,
    yearlyBill: reg.yearlyBill,
    totalPaid: reg.totalPaid,
    approvedCount: reg.approvedCount,
    dueNowCount: reg.dueNowCount,
    unpriced: reg.unpriced,
  };
}

/**
 * §6.9 — the pension bill against the bank's balance, over time.
 *
 * The chart this feeds answers one question: can the account keep paying the
 * pension it has committed to? Three lines, and each is honest about what it is:
 *
 * 1. **The balance is real.** Every movement stores the balance it left behind,
 *    so each day's close is read, not reconstructed; a day with no movement
 *    carries the previous balance forward.
 *
 * 2. **The pension actually paid is real.** It is the sum of the day's
 *    `distribution` movements whose fund is `pension` — money that left the
 *    account, not a projection.
 *
 * 3. **The monthly bill is today's bill, drawn flat.** It is what the register
 *    says the account owes a month at the salaries and resignations as they stand
 *    now. Nothing records what the bill was on a past day, so a historical bill
 *    line would be invented; a flat line labelled "today's bill" is the truth.
 *
 * `monthsCovered` is the figure the page leads with: how many months of the
 * current bill the balance could pay if nothing else moved.
 */
export async function pensionBillVsBalance(accountId: string, days = 90) {
  const span = Math.max(1, Math.min(365, Math.round(days)));

  const register = await pensionRegister();
  const monthlyBill = register.monthlyBill;

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (span - 1));

  const rows = await db
    .select({
      day: sql<string>`to_char(${s.bankAccountMovements.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      balanceAfter: s.bankAccountMovements.balanceAfter,
      fund: s.bankAccountMovements.fund,
      kind: s.bankAccountMovements.kind,
      amount: s.bankAccountMovements.amount,
      createdAt: s.bankAccountMovements.createdAt,
    })
    .from(s.bankAccountMovements)
    .where(
      and(
        eq(s.bankAccountMovements.accountId, accountId),
        gte(s.bankAccountMovements.createdAt, since),
      ),
    )
    .orderBy(asc(s.bankAccountMovements.createdAt));

  const closing = new Map<string, number>();
  const pensionPaid = new Map<string, number>();
  for (const r of rows) {
    closing.set(r.day, num(r.balanceAfter));
    if (r.kind === "distribution" && r.fund === "pension") {
      // Movements are stored negative (a debit); the chart shows money PAID.
      pensionPaid.set(r.day, round4((pensionPaid.get(r.day) ?? 0) + Math.abs(num(r.amount))));
    }
  }

  const [before] = await db
    .select({ balanceAfter: s.bankAccountMovements.balanceAfter })
    .from(s.bankAccountMovements)
    .where(
      and(
        eq(s.bankAccountMovements.accountId, accountId),
        sql`${s.bankAccountMovements.createdAt} < ${since}`,
      ),
    )
    .orderBy(desc(s.bankAccountMovements.createdAt))
    .limit(1);

  let running = before ? num(before.balanceAfter) : 0;
  const series: { day: string; balance: number; paid: number; bill: number; moved: boolean }[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const moved = closing.has(key);
    if (moved) running = closing.get(key) as number;
    series.push({
      day: key,
      balance: round4(running),
      paid: pensionPaid.get(key) ?? 0,
      bill: monthlyBill,
      moved,
    });
  }

  const closingBalance = series[series.length - 1]?.balance ?? 0;
  const paidInWindow = round4(series.reduce((a, p) => a + p.paid, 0));

  return {
    days: span,
    series,
    monthlyBill,
    yearlyBill: round4(monthlyBill * 12),
    closingBalance,
    paidInWindow,
    /** How many months of the current bill the balance could pay, if nothing else moved. */
    monthsCovered: monthlyBill > 0 ? round4(closingBalance / monthlyBill) : null,
    /** True when the balance covers a full year of the bill. */
    coveredYear: monthlyBill > 0 ? closingBalance >= monthlyBill * 12 : null,
    pensioners: register.approvedCount,
    activeDays: series.filter((p) => p.moved).length,
  };
}

/** That account's statement, newest first. */
export async function listBankAccountMovements(accountId: string, limit = 50) {
  return db
    .select()
    .from(s.bankAccountMovements)
    .where(eq(s.bankAccountMovements.accountId, accountId))
    .orderBy(desc(s.bankAccountMovements.createdAt))
    .limit(limit);
}

/**
 * §6.9 — the distribution history, bucketed by day, for the chart.
 *
 * The chart answers one question: how much has the bank paid out of this account
 * over time, and in which streams. So it reads the `distribution` movements only
 * — funding and manual payouts are the bank moving its own money, not the scheme
 * paying a consumer, and mixing them would make a big funding day look like a
 * big payout day.
 *
 * Buckets are UTC days, because that is what the timestamps are stored in and a
 * chart that silently shifted them into the viewer's zone would disagree with
 * the statement below it. `days` is clamped so a caller cannot ask for a decade
 * of rows in one response.
 *
 * A day with no distribution is returned as a zero bucket rather than omitted:
 * a gap in a bar chart reads as missing data, and the truth is that nothing was
 * paid that day.
 */
export async function distributionHistory(accountId: string, days = 30) {
  const span = Math.max(1, Math.min(180, Math.round(days)));
  const since = new Date(Date.now() - span * 86_400_000);

  const rows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${s.bankAccountMovements.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
      fund: s.bankAccountMovements.fund,
      total: sql<string>`sum(${s.bankAccountMovements.amount})`,
      n: sql<string>`count(*)`,
    })
    .from(s.bankAccountMovements)
    .where(
      and(
        eq(s.bankAccountMovements.accountId, accountId),
        eq(s.bankAccountMovements.kind, "distribution"),
        gte(s.bankAccountMovements.createdAt, since),
      ),
    )
    .groupBy(
      sql`date_trunc('day', ${s.bankAccountMovements.createdAt} AT TIME ZONE 'UTC')`,
      s.bankAccountMovements.fund,
    );

  // Every day in the window, oldest first, so the chart has a continuous axis.
  const byDay = new Map<string, { day: string; total: number; count: number; byFund: Record<string, number> }>();
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    byDay.set(d, { day: d, total: 0, count: 0, byFund: {} });
  }

  for (const r of rows) {
    const bucket = byDay.get(r.day);
    if (!bucket) continue;
    // Movements are stored negative (a debit from the account); the chart shows
    // money PAID OUT, so the sign is flipped once, here, and nowhere else.
    const paid = round4(Math.abs(num(r.total)));
    bucket.total = round4(bucket.total + paid);
    bucket.count += num(r.n);
    const fund = r.fund ?? "other";
    bucket.byFund[fund] = round4((bucket.byFund[fund] ?? 0) + paid);
  }

  const series = [...byDay.values()];
  const total = round4(series.reduce((a, d) => a + d.total, 0));
  const count = series.reduce((a, d) => a + d.count, 0);

  // Per-stream totals over the window, largest first — the legend under the chart.
  const fundTotals: Record<string, number> = {};
  for (const d of series) {
    for (const [fund, amount] of Object.entries(d.byFund)) {
      fundTotals[fund] = round4((fundTotals[fund] ?? 0) + amount);
    }
  }

  return {
    days: span,
    series,
    total,
    count,
    byFund: Object.entries(fundTotals)
      .map(([fund, amount]) => ({ fund, amount }))
      .sort((a, b) => b.amount - a.amount),
    /** The busiest day in the window, for the "peak" line. */
    peak: series.reduce<{ day: string; total: number } | null>(
      (best, d) => (d.total > (best?.total ?? 0) ? { day: d.day, total: d.total } : best),
      null,
    ),
  };
}

/**
 * Credits the account — money the bank puts in to pay out with.
 *
 * The balance is raised by an atomic `+=` guarded on the balance read, so two
 * concurrent credits cannot overwrite each other, and the movement row records
 * the balance it left behind. This does NOT touch a wallet or the ledger: the
 * bank's operating cash is the bank's own, and writing a user-facing ledger row
 * for it would show a consumer a credit they never received.
 */
export async function fundCurrentAccount(input: {
  accountId: string;
  amount: number;
  fund?: string;
  source?: string;
  note?: string;
}) {
  const amount = round4(input.amount);
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
  const fund = input.fund?.trim() || "other";
  if (!BANK_FUND_VALUES.includes(fund as never)) {
    throw new AppError("Choose which scheme fund this money belongs to.");
  }

  const [acct] = await db.select().from(s.bankAccounts).where(eq(s.bankAccounts.id, input.accountId)).limit(1);
  if (!acct) throw new AppError("That bank account was not found.", "NOT_FOUND");
  if (acct.status !== "open") throw new AppError("This account is closed — open the current account first.");

  const balanceAfter = round4(num(acct.balance) + amount);
  const [updated] = await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} + ${amount}` })
      .where(and(eq(s.bankAccounts.id, input.accountId), eq(s.bankAccounts.balance, acct.balance)))
      .returning(),
    d.insert(s.bankAccountMovements).values({
      accountId: input.accountId,
      kind: "funding",
      fund,
      amount,
      balanceAfter,
      counterparty: input.source?.trim() || "Bank funding",
      note: input.note?.trim() || null,
    }),
  ]);
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new AppError("The bank balance changed while funding — please retry.");
  }
  return { accountId: input.accountId, amount, balanceAfter };
}

/**
 * Debits the account to pay someone out.
 *
 * The debit is immediate and final — `status = 'open'` on the account is what
 * makes that safe to promise, because there is no approval step that could fail
 * afterwards. The balance is guarded two ways: the update only matches while the
 * balance still equals what was read, AND the new balance cannot go below zero
 * (checked before the write, so the message names the shortfall rather than
 * failing on a constraint).
 *
 * A payout is recorded against a destination and a reference so a bank
 * statement can be reconciled; it is the bank's own money leaving, which is why
 * it writes to `bank_account_movements` and not to a consumer's ledger.
 */
export async function payoutFromCurrentAccount(input: {
  accountId: string;
  amount: number;
  destination: string;
  rail?: string;
  fund?: string;
  reference?: string;
  note?: string;
}) {
  const amount = round4(input.amount);
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");

  const rail = input.rail?.trim() || "bank";
  if (!PAYOUT_RAIL_VALUES.includes(rail as never)) {
    throw new AppError("Choose how the money should be paid out.");
  }
  const fund = input.fund?.trim() || "other";
  if (!BANK_FUND_VALUES.includes(fund as never)) {
    throw new AppError("Choose which scheme fund this payout draws on.");
  }

  const destination = input.destination?.trim();
  if (!destination) {
    throw new AppError("Say where the payout goes — a wallet ID, a bank account or a UPI handle.");
  }

  const [acct] = await db.select().from(s.bankAccounts).where(eq(s.bankAccounts.id, input.accountId)).limit(1);
  if (!acct) throw new AppError("That bank account was not found.", "NOT_FOUND");
  if (acct.status !== "open") throw new AppError("This account is closed and cannot pay out.");

  const held = num(acct.balance);
  if (held < amount) {
    throw new AppError(
      `The current account holds ${fmtNum(held)} GCC — fund it before paying out ${fmtNum(amount)} GCC.`,
    );
  }

  const balanceAfter = round4(held - amount);
  const [updated] = await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} - ${amount}` })
      .where(and(eq(s.bankAccounts.id, input.accountId), eq(s.bankAccounts.balance, acct.balance)))
      .returning(),
    d.insert(s.bankAccountMovements).values({
      accountId: input.accountId,
      kind: "payout",
      fund,
      rail,
      amount: -amount,
      balanceAfter,
      counterparty: destination,
      note: [input.reference?.trim(), input.note?.trim()].filter(Boolean).join(" · ") || null,
    }),
  ]);
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new AppError("The bank balance changed while paying out — please retry.");
  }
  return { accountId: input.accountId, amount, balanceAfter, destination };
}

/**
 * Closes the account.
 *
 * Refused while it still holds coin: closing it would leave money in a pot that
 * no longer appears on any page, which is the one outcome worth blocking. Pay it
 * out (or fund a new one) first.
 */
export async function closeCurrentAccount(input: { accountId: string }) {
  const [acct] = await db.select().from(s.bankAccounts).where(eq(s.bankAccounts.id, input.accountId)).limit(1);
  if (!acct) throw new AppError("That bank account was not found.", "NOT_FOUND");
  if (acct.status !== "open") throw new AppError("This account is already closed.", "CONFLICT");
  if (num(acct.balance) > 0.0001) {
    throw new AppError(
      `The account still holds ${fmtNum(num(acct.balance))} GCC. Pay it out first — closing an account with a balance would hide that coin.`,
    );
  }
  const [row] = await db
    .update(s.bankAccounts)
    .set({ status: "closed" })
    .where(and(eq(s.bankAccounts.id, input.accountId), eq(s.bankAccounts.status, "open")))
    .returning();
  if (!row) throw new AppError("This account was already closed.", "CONFLICT");
  return row;
}

/**
 * §1.3 / §3.1 / §5.7 — map the reserve: 51% of every coin issued is credited to
 * the admin account as a reserve. Idempotent per admin: it credits only the
 * shortfall between the target reserve and what has already been reserved.
 */
export async function mapReserve(adminUserId: string) {
  const st = await getSettings();
  const [issued] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(inArray(s.ledger.kind, ["living", "plantation", "salary", "award"]));
  const totalIssued = num(issued?.total);
  const target = Math.round(((totalIssued * num(st.reservePercent)) / 100) * 10000) / 10000;

  const [already] = await db
    .select({ total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(and(eq(s.ledger.userId, adminUserId), eq(s.ledger.kind, "reserve")));
  const reserved = num(already?.total);

  const delta = Math.round((target - reserved) * 10000) / 10000;
  if (delta <= 0) return { credited: 0, target, reserved };

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, adminUserId)).limit(1);
  if (!w) throw new AppError("The admin has no wallet yet — open the admin wallet first.", "NOT_FOUND");

  await atomic((d) => [
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${delta}` })
      .where(eq(s.wallets.userId, adminUserId)),
    d.insert(s.ledger).values({
      userId: adminUserId,
      kind: "reserve",
      amount: delta,
      balanceAfter: num(w.balance) + delta,
      counterparty: "GCC reserve",
      note: `${num(st.reservePercent)}% of ${totalIssued.toFixed(2)} GCC issued, mapped to the admin account`,
    }),
  ]);

  return { credited: delta, target, reserved: target };
}

/** §5.7 — the admin may withdraw from the reserve. */
export async function withdrawReserve(input: { adminUserId: string; amount: number; destination: string }) {
  const amount = Math.round(input.amount * 10000) / 10000;
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.adminUserId)).limit(1);
  if (!w) throw new AppError("The admin has no wallet yet.", "NOT_FOUND");
  if (num(w.balance) < amount) throw new AppError("The admin balance is below that amount.");

  const after = num(w.balance) - amount;
  const [updated] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({ balance: after })
      .where(and(eq(s.wallets.userId, input.adminUserId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId: input.adminUserId,
      kind: "withdrawal",
      amount: -amount,
      balanceAfter: after,
      counterparty: input.destination,
      note: "Reserve withdrawal",
      status: "pending",
    }),
  ]);
  if (updated.length === 0) throw new AppError("The balance changed while withdrawing — please retry.");
  return { amount, status: "pending" as const };
}

export async function listAccounts(opts: { search?: string; countryCode?: string; limit?: number } = {}) {
  const where = [];
  // A fake-deleted account is hidden from the register, not removed: the row
  // and every ledger entry it owns stay exactly as they were.
  where.push(isNull(s.profiles.deletedAt));
  if (opts.countryCode) where.push(eq(s.profiles.countryCode, opts.countryCode));
  if (opts.search) {
    const q = `%${opts.search.toLowerCase()}%`;
    where.push(
      or(
        sql`lower(${s.profiles.fullName}) like ${q}`,
        sql`lower(${s.profiles.email}) like ${q}`,
        sql`lower(${s.wallets.walletId}) like ${q}`,
        sql`lower(coalesce(${s.profiles.state}, '')) like ${q}`,
      ),
    );
  }

  const rows = await db
    .select({
      userId: s.profiles.userId,
      fullName: s.profiles.fullName,
      email: s.profiles.email,
      gender: s.profiles.gender,
      age: s.profiles.age,
      // ── the rest of the submitted registration record ──
      // The administrator's register used to return only the fields its table
      // happened to print, so the details a consumer filled in on the
      // registration form were stored but never read back for the admin. They
      // are selected here so the console can show exactly what was submitted.
      occupation: s.profiles.occupation,
      mobile: s.profiles.mobile,
      address: s.profiles.address,
      city: s.profiles.city,
      countryCode: s.profiles.countryCode,
      state: s.profiles.state,
      pinCode: s.profiles.pinCode,
      nomineeName: s.profiles.nomineeName,
      nomineeRelation: s.profiles.nomineeRelation,
      nomineeContact: s.profiles.nomineeContact,
      language: s.profiles.language,
      // ── health detail and photograph supplied at registration ──
      // Read back for the same reason as the fields above: the administrator
      // issues the card from this record, and a value stored but never returned
      // is a value the card prints as a dash.
      bloodGroup: s.profiles.bloodGroup,
      photoKey: s.profiles.photoKey,
      photoUpdatedAt: s.profiles.photoUpdatedAt,
      // ── wallet ──
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
      status: s.wallets.status,
      activatedAt: s.wallets.activatedAt,
      /**
       * This account's own plantation rate, or null for the scheme rate. The
       * register shows it and the administrator can set it here, which is the
       * only place a rate may be raised above the scheme's.
       */
      plantationDailyOverride: s.wallets.plantationDailyOverride,
      createdAt: s.profiles.createdAt,
    })
    .from(s.profiles)
    // A LEFT join on purpose. With an inner join, a consumer who registered but
    // whose wallet row is missing vanished from the administrator's register
    // entirely — the one account most worth seeing. The row is kept, and the
    // page reports the missing wallet rather than hiding the person.
    .leftJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.wallets.balance))
    .limit(opts.limit ?? 300);

  // "Registration complete" is measured by the same shared rule the forms and
  // `completeRegistration` enforce, so the badge on this page cannot disagree
  // with the incomplete-records list or with what the form accepted.
  return rows.map((r) => ({
    ...r,
    missing: missingStoredRegistrationFields(r),
  }));
}

/**
 * §1.2 — every account whose registration record is not complete.
 *
 * The rule is the SAME one the two registration forms and `completeRegistration`
 * enforce (`shared/registration.ts`), run here against the stored row. The
 * password is left out of the check because a saved row holds a hash, never the
 * password — see `missingStoredRegistrationFields`.
 *
 * The check runs in JS rather than SQL on purpose: the rule lives in one place,
 * so a field added to the form is picked up here without a second query to keep
 * in step. That means the whole profile table is read; at this app's size (a
 * few thousand rows) that is one cheap query, and the alternative — a second
 * copy of the rule written as SQL — is exactly how the two views drift apart.
 */
export async function listIncompleteRegistrations(opts: { search?: string } = {}) {
  const rows = await db
    .select({
      userId: s.profiles.userId,
      fullName: s.profiles.fullName,
      email: s.profiles.email,
      gender: s.profiles.gender,
      age: s.profiles.age,
      occupation: s.profiles.occupation,
      mobile: s.profiles.mobile,
      address: s.profiles.address,
      city: s.profiles.city,
      state: s.profiles.state,
      countryCode: s.profiles.countryCode,
      pinCode: s.profiles.pinCode,
      nomineeName: s.profiles.nomineeName,
      nomineeRelation: s.profiles.nomineeRelation,
      nomineeContact: s.profiles.nomineeContact,
      language: s.profiles.language,
      // The administrator's incomplete-records view needs the same fields as the
      // register, because it runs the SAME completeness rule — a field selected
      // in one view but not the other would report a complete record as missing.
      bloodGroup: s.profiles.bloodGroup,
      photoKey: s.profiles.photoKey,
      photoUpdatedAt: s.profiles.photoUpdatedAt,
      createdAt: s.profiles.createdAt,
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
      activatedAt: s.wallets.activatedAt,
    })
    .from(s.profiles)
    .leftJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    // A fake-deleted account is hidden from the register, so it is hidden from
    // this list too — otherwise the administrator would keep chasing a record
    // they deliberately put away.
    .where(isNull(s.profiles.deletedAt))
    .orderBy(asc(s.profiles.createdAt));

  const search = opts.search?.trim().toLowerCase();

  const incomplete = rows
    .map((r) => ({ ...r, missing: missingStoredRegistrationFields(r) }))
    .filter((r) => r.missing.length > 0)
    .filter((r) => {
      if (!search) return true;
      return (
        r.fullName.toLowerCase().includes(search) ||
        r.email.toLowerCase().includes(search) ||
        (r.walletId ?? "").toLowerCase().includes(search) ||
        (r.state ?? "").toLowerCase().includes(search)
      );
    });

  return {
    rows: incomplete,
    /** How many accounts have at least one field outstanding. */
    incompleteCount: incomplete.length,
    /** How many accounts were examined — the denominator for the count. */
    totalAccounts: rows.length,
    /**
     * Which fields are outstanding across the whole register, most common first.
     * This is the useful summary: "41 accounts are missing a nominee contact"
     * says what to chase, where a per-account list alone does not.
     */
    byField: (() => {
      const counts = new Map<string, number>();
      for (const r of incomplete) {
        for (const f of r.missing) counts.set(f, (counts.get(f) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([field, accounts]) => ({ field, accounts }))
        .sort((a, b) => b.accounts - a.accounts || a.field.localeCompare(b.field));
    })(),
    /**
     * The same records, grouped by country, joined to the plan's own consumer
     * counts. This is what the fund-allocation page renders: it answers "which
     * countries have records to chase, and how big is each country's planned
     * share" in one table, without a second query or a second copy of the
     * grouping rule.
     */
    byCountry: incompleteByCountry(incomplete),
  };
}

/**
 * §2.2–2.5 — the administrator activates an account. Benefits (living support,
 * plantation, salary, pension) start from this moment: every accrual clock is
 * re-based to now, so the consumer is never credited for the time they spent
 * pending, and the activation is written to the ledger so it is auditable.
 */
export async function activateAccount(input: { userId: string; adminUserId: string }) {
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("That account has no wallet yet.", "NOT_FOUND");

  // Activation is the administrator's decision, not a consequence of the form.
  // An account whose registration is still short of a field is opened and stays
  // pending like any other; the administrator may activate it anyway, and this
  // returns what the record is missing so the console can say so plainly rather
  // than refusing on the administrator's behalf.
  //
  // It is the same `missingStoredRegistrationFields` the incomplete-records page
  // uses, so the two can never disagree about what "complete" means.
  const [profile] = await db.select().from(s.profiles).where(eq(s.profiles.userId, input.userId)).limit(1);
  if (profile?.deletedAt) {
    throw new AppError("That account is fake-deleted — restore it before activating.", "CONFLICT");
  }
  const missing = profile ? missingStoredRegistrationFields(profile) : [];

  if (w.activatedAt) {
    return { activated: false, activatedAt: w.activatedAt, missing, registrationComplete: missing.length === 0 };
  }

  const now = new Date();
  const [row] = await db
    .update(s.wallets)
    .set({
      activatedAt: now,
      activatedBy: input.adminUserId,
      lastLivingAt: now,
      lastPlantationAt: now,
      lastSalaryAt: now,
    })
    .where(and(eq(s.wallets.userId, input.userId), isNull(s.wallets.activatedAt)))
    .returning();

  if (!row) {
    const [again] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
    return {
      activated: false,
      activatedAt: again?.activatedAt ?? null,
      missing,
      registrationComplete: missing.length === 0,
    };
  }

  await db.insert(s.ledger).values({
    userId: input.userId,
    kind: "activation",
    amount: 0,
    balanceAfter: num(w.balance),
    counterparty: "Ex Site Quality Manager",
    note:
      missing.length === 0
        ? "Account activated — living support, plantation, salary and pension start from this moment"
        : `Account activated with an incomplete registration (${missing.join(", ")} still missing) — benefits start from this moment`,
  });

  return { activated: true, activatedAt: now, missing, registrationComplete: missing.length === 0 };
}

/** §2.2–2.5 — the administrator can also suspend benefits again. */
export async function deactivateAccount(input: { userId: string }) {
  const [row] = await db
    .update(s.wallets)
    .set({ activatedAt: null, activatedBy: null })
    .where(eq(s.wallets.userId, input.userId))
    .returning();
  if (!row) throw new AppError("That account has no wallet yet.", "NOT_FOUND");
  return { activated: false };
}

/**
 * "Fake delete" — the administrator's reversible hide.
 *
 * It stamps `deleted_at` on the registration record and touches nothing else:
 * no row is removed, the wallet balance, ledger history, and everything the
 * consumer filed stay exactly as they were. The register stops listing the
 * account because `listAccounts` filters on `deleted_at IS NULL`, and clearing
 * the stamp brings it back.
 */
export async function fakeDeleteAccount(input: { userId: string }) {
  const now = new Date();
  const [row] = await db
    .update(s.profiles)
    .set({ deletedAt: now })
    .where(and(eq(s.profiles.userId, input.userId), isNull(s.profiles.deletedAt)))
    .returning();
  if (!row) {
    const [existing] = await db.select().from(s.profiles).where(eq(s.profiles.userId, input.userId)).limit(1);
    if (!existing) throw new AppError("That account has no registration record.", "NOT_FOUND");
    return { deleted: false as const, deletedAt: existing.deletedAt, reversal: null };
  }
  // Fake delete reverses every coin the system issued to the account, in the
  // same operation, so a hidden account never keeps scheme coin.
  const reversal = await reverseSystemCoinsForAccount({ userId: input.userId });
  return { deleted: true as const, deletedAt: now, reversal };
}

/**
 * The streams the SYSTEM issues to a consumer. A deposit, a transfer in, a
 * complaint refund or an advance is not system-issued coin — it is the
 * consumer's own money or a loan — so a reversal leaves those alone.
 */
const SYSTEM_ISSUED_KINDS = [
  "living",
  "plantation",
  "salary",
  "pension",
  "award",
  "referral",
  "emergency",
] as const;

/**
 * The counterparty stamped on every reversal row.
 *
 * It is the marker that makes a reversal findable afterwards: the negative
 * ledger rows carrying it are exactly the coin the scheme has taken back, so
 * the reversed total is a sum over the ledger rather than a stored counter that
 * could drift.
 */
const REVERSAL_COUNTERPARTY = "Admin reversal";

/**
 * Reverses every coin the system issued to one fake-deleted account.
 *
 * What it does, in one transaction:
 *   • sums the positive system-issued ledger rows (living, plantation, salary,
 *     pension, award, referral, emergency) and writes a matching negative row
 *     of the SAME kind for each, so every derived total (issued, reserve,
 *     coin bank, pension register) nets to zero without special-casing;
 *   • marks the original positive rows `reversed`;
 *   • debits the wallet by what it still holds (clamped at zero — coin already
 *     spent cannot be taken back, and the shortfall is stated in the note);
 *   • credits the recovered coin back to the bank's current account, with a
 *     `refund_credit` movement, because the issuance had debited it;
 *   • stops the account: wallet suspended, benefits deactivated, active
 *     appointments ended, paid referrals voided, issued awards reversed;
 *   • stamps `coins_reversed_at` so a second pass is a no-op.
 */
export async function reverseSystemCoinsForAccount(input: { userId: string }) {
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.userId, input.userId)).limit(1);
  if (!p) throw new AppError("That account has no registration record.", "NOT_FOUND");
  if (!p.deletedAt) {
    throw new AppError("Only a fake-deleted account can have its coins reversed.", "CONFLICT");
  }
  if (p.coinsReversedAt) {
    return { reversed: false as const, alreadyReversedAt: p.coinsReversedAt, total: 0, recovered: 0, shortfall: 0, byKind: {} as Record<string, number> };
  }

  // Claim the idempotency marker BEFORE reading the ledger, guarded on it being
  // null, so two concurrent passes cannot both reverse the same coin. A failure
  // below clears the marker again so the sweep can retry.
  const claimed = await db
    .update(s.profiles)
    .set({ coinsReversedAt: new Date() })
    .where(and(eq(s.profiles.userId, input.userId), isNull(s.profiles.coinsReversedAt)))
    .returning({ userId: s.profiles.userId });
  if (claimed.length === 0) {
    const [again] = await db
      .select({ coinsReversedAt: s.profiles.coinsReversedAt })
      .from(s.profiles)
      .where(eq(s.profiles.userId, input.userId))
      .limit(1);
    return { reversed: false as const, alreadyReversedAt: again?.coinsReversedAt ?? null, total: 0, recovered: 0, shortfall: 0, byKind: {} as Record<string, number> };
  }

  // Only rows that have NOT already been reversed count. A restored account
  // keeps its old positive rows marked `reversed`; a second fake delete must
  // reverse only the coin it accrued since, never the same coin twice.
  const rows = await db
    .select({ kind: s.ledger.kind, total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)` })
    .from(s.ledger)
    .where(
      and(
        eq(s.ledger.userId, input.userId),
        inArray(s.ledger.kind, [...SYSTEM_ISSUED_KINDS]),
        sql`${s.ledger.amount} > 0`,
        sql`${s.ledger.status} <> 'reversed'`,
      ),
    )
    .groupBy(s.ledger.kind);

  const byKind: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    const v = round4(num(r.total));
    if (v > 0) {
      byKind[r.kind] = v;
      total = round4(total + v);
    }
  }

  const now = new Date();
  if (total <= 0) {
    await db.update(s.profiles).set({ coinsReversedAt: now }).where(eq(s.profiles.userId, input.userId));
    return { reversed: false as const, alreadyReversedAt: null, total: 0, recovered: 0, shortfall: 0, byKind: {} as Record<string, number> };
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  const balance = num(w?.balance);
  const recovered = round4(Math.min(balance, total));
  const shortfall = round4(total - recovered);
  const after = round4(balance - recovered);
  const account = await getCurrentAccount();

  try {
  await atomic((d) => {
  const stmts: BatchItem<"pg">[] = [];
  if (w) {
    stmts.push(
      d
        .update(s.wallets)
        .set({ balance: after, status: "suspended", activatedAt: null, activatedBy: null })
        .where(eq(s.wallets.userId, input.userId)),
    );
  }
  for (const [kind, amount] of Object.entries(byKind)) {
    stmts.push(
      d.insert(s.ledger).values({
        userId: input.userId,
        kind,
        amount: -amount,
        balanceAfter: after,
        counterparty: REVERSAL_COUNTERPARTY,
        note: `Reversed — account fake-deleted by admin${shortfall > 0 ? ` (${fmtNum(shortfall)} GCC already spent, not recovered)` : ""}`,
        status: "completed",
      }),
    );
  }
  stmts.push(
    d
      .update(s.ledger)
      .set({ status: "reversed" })
      .where(
        and(
          eq(s.ledger.userId, input.userId),
          inArray(s.ledger.kind, [...SYSTEM_ISSUED_KINDS]),
          sql`${s.ledger.amount} > 0`,
          sql`${s.ledger.status} <> 'reversed'`,
        ),
      ),
  );
  stmts.push(
    d
      .update(s.appointments)
      .set({ status: "ended" })
      .where(and(eq(s.appointments.userId, input.userId), eq(s.appointments.status, "active"))),
  );
  stmts.push(
    d
      .update(s.referrals)
      .set({ status: "void", note: "Reversed — account fake-deleted by admin" })
      .where(and(eq(s.referrals.referrerUserId, input.userId), eq(s.referrals.status, "paid"))),
  );
  stmts.push(
    d
      .update(s.referrals)
      .set({ status: "void", note: "Reversed — account fake-deleted by admin" })
      .where(and(eq(s.referrals.refereeUserId, input.userId), eq(s.referrals.status, "pending"))),
  );
  stmts.push(
    d
      .update(s.awards)
      .set({ status: "reversed" })
      .where(and(eq(s.awards.userId, input.userId), eq(s.awards.status, "issued"))),
  );
  stmts.push(
    d.update(s.profiles).set({ coinsReversedAt: now }).where(eq(s.profiles.userId, input.userId)),
  );
  if (account && recovered > 0) {
    stmts.push(
      d
        .update(s.bankAccounts)
        .set({ balance: sql`${s.bankAccounts.balance} + ${recovered}` })
        .where(eq(s.bankAccounts.id, account.id)),
    );
    stmts.push(
      d.insert(s.bankAccountMovements).values({
        accountId: account.id,
        kind: "refund_credit",
        fund: "other",
        amount: recovered,
        balanceAfter: round4(num(account.balance) + recovered),
        counterparty: input.userId,
        note: "Reversal of system-issued coins — account fake-deleted by admin",
      }),
    );
  }

  return stmts as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });
  } catch (e) {
    // The reversal did not land: release the marker so a retry can run.
    await db
      .update(s.profiles)
      .set({ coinsReversedAt: null })
      .where(eq(s.profiles.userId, input.userId));
    throw e;
  }
  return { reversed: true as const, alreadyReversedAt: null, total, recovered, shortfall, byKind };
}

/**
 * Sweeps every fake-deleted account that has not yet had its coins reversed.
 * Idempotent: an account already stamped `coins_reversed_at` is skipped.
 */
export async function reverseFakeDeletedAccounts() {
  const rows = await db
    .select({ userId: s.profiles.userId })
    .from(s.profiles)
    .where(and(sql`${s.profiles.deletedAt} is not null`, isNull(s.profiles.coinsReversedAt)));
  const results: Array<{ userId: string; reversed: boolean; total: number; recovered: number; shortfall: number }> = [];
  for (const r of rows) {
    const res = await reverseSystemCoinsForAccount({ userId: r.userId });
    results.push({ userId: r.userId, reversed: res.reversed, total: res.total, recovered: res.recovered, shortfall: res.shortfall });
  }
  return {
    accounts: results.length,
    reversed: results.filter((r) => r.reversed).length,
    total: round4(results.reduce((a, r) => a + r.total, 0)),
    recovered: round4(results.reduce((a, r) => a + r.recovered, 0)),
    results,
  };
}

/**
 * The register's hidden side: every account the administrator fake-deleted.
 *
 * `listAccounts` filters these out, which is the point of a fake delete — but
 * a hidden account the administrator cannot see is a hidden account they cannot
 * bring back. This is the list behind the toggle, with what each one still
 * holds and how much of its coin was reversed, so the decision to restore is
 * made on the numbers rather than on a name.
 */
export async function listFakeDeletedAccounts() {
  const rows = await db
    .select({
      userId: s.profiles.userId,
      fullName: s.profiles.fullName,
      email: s.profiles.email,
      countryCode: s.profiles.countryCode,
      state: s.profiles.state,
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
      walletStatus: s.wallets.status,
      activatedAt: s.wallets.activatedAt,
      deletedAt: s.profiles.deletedAt,
      coinsReversedAt: s.profiles.coinsReversedAt,
    })
    .from(s.profiles)
    .leftJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .where(sql`${s.profiles.deletedAt} is not null`)
    .orderBy(desc(s.profiles.deletedAt));

  // How much coin was taken back from each one, read from the reversal rows
  // themselves rather than from a stored total.
  const reversedRows = await db
    .select({
      userId: s.ledger.userId,
      total: sql<string>`coalesce(sum(-${s.ledger.amount}), 0)`,
    })
    .from(s.ledger)
    .where(and(eq(s.ledger.counterparty, REVERSAL_COUNTERPARTY), sql`${s.ledger.amount} < 0`))
    .groupBy(s.ledger.userId);

  const reversedByUser = new Map<string, number>();
  for (const r of reversedRows) reversedByUser.set(r.userId, round4(num(r.total)));

  return rows.map((r) => ({
    ...r,
    reversedTotal: reversedByUser.get(r.userId) ?? 0,
  }));
}

/**
 * Brings a fake-deleted account back into the register.
 *
 * What it does, and what it deliberately does not:
 *   • clears `deleted_at`, so the account is listed again;
 *   • clears `coins_reversed_at`, so a LATER fake delete reverses the coin the
 *     account accrues in the meantime instead of being skipped as "already
 *     reversed";
 *   • lifts the wallet's `suspended` status back to `active`.
 *
 * It does NOT re-issue the reversed coin. A reversal is a completed ledger fact
 * — the coin went back to the bank's current account — and writing it back
 * would be minting coin the bank has not funded. It also does not re-activate
 * benefits: `activated_at` stays null, so the administrator clicks Activate in
 * the register, which is the visible control for that decision.
 */
export async function restoreAccount(input: { userId: string }) {
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.userId, input.userId)).limit(1);
  if (!p) throw new AppError("That account has no registration record.", "NOT_FOUND");
  if (!p.deletedAt) throw new AppError("That account is not fake-deleted.", "CONFLICT");

  await atomic((d) => [
    d
      .update(s.profiles)
      .set({ deletedAt: null, coinsReversedAt: null })
      .where(eq(s.profiles.userId, input.userId)),
    d
      .update(s.wallets)
      .set({ status: "active" })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.status, "suspended"))),
  ]);

  return { restored: true as const, coinsReversedAt: p.coinsReversedAt };
}

// ── §6.10 the appreciation coin for bringing someone in ──────────────────────
// The scheme pays 1 GCC to the account that brought a new consumer in. Three
// rules make that a real payment rather than a number on a screen:
//
//   1. The coin comes OUT OF the bank's current account, like every other scheme
//      credit. A referral that credited a wallet without a matching debit would
//      be minting coin the bank never held.
//   2. One referral per new account, enforced by a UNIQUE column. The same new
//      consumer cannot be claimed twice, by anyone.
//   3. A referral is `pending` until the coin actually lands. If the bank cannot
//      cover it, the row stays pending with a note saying so — it never reads as
//      paid.

/** The code a consumer shares. Derived from the wallet ID, so it is stable. */
export function referralCodeFor(walletId: string): string {
  // GCC-IN-MH-12345-67890 → GCC1234567890. Short enough to type, long enough
  // that guessing one is not a way to claim someone else's referral.
  const digits = walletId.replace(/[^0-9]/g, "");
  return `GCC${digits}`;
}

/** This account's referral code, and what it has earned so far. */
export async function myReferrals(userId: string) {
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");
  const code = referralCodeFor(w.walletId);

  const rows = await db
    .select({
      id: s.referrals.id,
      status: s.referrals.status,
      amount: s.referrals.amount,
      note: s.referrals.note,
      paidAt: s.referrals.paidAt,
      createdAt: s.referrals.createdAt,
      refereeName: s.profiles.fullName,
      refereeCountry: s.profiles.countryCode,
    })
    .from(s.referrals)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.referrals.refereeUserId))
    .where(eq(s.referrals.referrerUserId, userId))
    .orderBy(desc(s.referrals.createdAt));

  const paid = rows.filter((r) => r.status === "paid");
  return {
    code,
    /** The link to share. The app reads `?ref=` on the register page. */
    link: `/register?ref=${code}`,
    total: rows.length,
    paidCount: paid.length,
    pendingCount: rows.filter((r) => r.status === "pending").length,
    earned: round4(paid.reduce((a, r) => a + num(r.amount), 0)),
    pending: round4(
      rows.filter((r) => r.status === "pending").reduce((a, r) => a + num(r.amount), 0),
    ),
    rows,
  };
}

/**
 * Record that `refereeUserId` was brought in by the holder of `code`, and pay the
 * appreciation if the bank can cover it.
 *
 * Called from the register flow, so it must never be the reason a signup fails:
 * a bad code, a self-referral or a bank that cannot pay all leave the account
 * created and the referral unrecorded or pending. The caller decides what to say.
 *
 * Returns what happened, so the register page can tell the new consumer the
 * truth — "your referrer will be credited" is only said when a row exists.
 */
export async function recordReferral(input: {
  code: string;
  refereeUserId: string;
}): Promise<
  | { recorded: false; reason: "unknown-code" | "self" | "already-claimed" | "no-wallet" }
  | { recorded: true; status: "paid" | "pending"; amount: number; referrerUserId: string }
> {
  const code = input.code?.trim().toUpperCase();
  if (!code) return { recorded: false, reason: "unknown-code" };

  // Find the referrer by their wallet's derived code. The code is not stored on
  // the wallet, so this scans the wallets — which is fine at this size and keeps
  // the code derivable rather than a second thing to keep in sync.
  // A fake-deleted account is hidden and its coin reversed, so its code must
  // not earn new appreciation either.
  const wallets = await db
    .select({ userId: s.wallets.userId, walletId: s.wallets.walletId })
    .from(s.wallets)
    .innerJoin(s.profiles, eq(s.profiles.userId, s.wallets.userId))
    .where(isNull(s.profiles.deletedAt));
  const referrer = wallets.find((w) => referralCodeFor(w.walletId) === code);
  if (!referrer) return { recorded: false, reason: "unknown-code" };

  if (referrer.userId === input.refereeUserId) return { recorded: false, reason: "self" };

  // The referee must have a wallet of their own — a referral to an account that
  // does not exist yet is not a referral.
  const [refereeWallet] = await db
    .select()
    .from(s.wallets)
    .where(eq(s.wallets.userId, input.refereeUserId))
    .limit(1);
  if (!refereeWallet) return { recorded: false, reason: "no-wallet" };

  const st = await getSettings();
  const amount = round4(num(st.referralBonus));

  // Insert first, so the UNIQUE on referee_user_id is what decides a duplicate
  // claim — not a read-then-write that two concurrent signups could both pass.
  let row: typeof s.referrals.$inferSelect | undefined;
  try {
    [row] = await db
      .insert(s.referrals)
      .values({
        referrerUserId: referrer.userId,
        refereeUserId: input.refereeUserId,
        code,
        amount,
        status: "pending",
      })
      .returning();
  } catch (e) {
    if (isUniqueViolation(e)) return { recorded: false, reason: "already-claimed" };
    throw e;
  }
  if (!row) return { recorded: false, reason: "unknown-code" };

  // Pay it. The bank is debited first; only if that lands does the wallet get
  // the coin. A bank that cannot cover it leaves the referral pending, with a
  // note that says why — never silently paid.
  const paid = await payReferral(row.id);
  return {
    recorded: true,
    status: paid.paid ? "paid" : "pending",
    amount,
    referrerUserId: referrer.userId,
  };
}

/**
 * Pay one pending referral out of the current account.
 *
 * Idempotent: it only acts on a row that is still `pending`, and the UPDATE that
 * flips it to `paid` is guarded on that status, so two concurrent passes cannot
 * both pay the same referral.
 */
export async function payReferral(referralId: string): Promise<{ paid: boolean; reason?: string }> {
  const [row] = await db.select().from(s.referrals).where(eq(s.referrals.id, referralId)).limit(1);
  if (!row) return { paid: false, reason: "not-found" };
  if (row.status !== "pending") return { paid: false, reason: `already-${row.status}` };

  // A fake-deleted referrer must not be paid: its coin was reversed and the
  // account is hidden. Void the pending row rather than leaving it to be paid
  // by a later sweep.
  const [referrerProfile] = await db
    .select({ deletedAt: s.profiles.deletedAt })
    .from(s.profiles)
    .where(eq(s.profiles.userId, row.referrerUserId))
    .limit(1);
  if (referrerProfile?.deletedAt) {
    await db
      .update(s.referrals)
      .set({ status: "void", note: "Reversed — account fake-deleted by admin" })
      .where(and(eq(s.referrals.id, referralId), eq(s.referrals.status, "pending")));
    return { paid: false, reason: "referrer-deleted" };
  }

  const amount = round4(num(row.amount));
  if (!(amount > 0)) return { paid: false, reason: "zero-amount" };

  const account = await getCurrentAccount();
  if (!account) return { paid: false, reason: "no-account" };
  const held = num(account.balance);
  if (held < amount) {
    await db
      .update(s.referrals)
      .set({ note: "The current account could not cover the appreciation — it will be paid when it can." })
      .where(and(eq(s.referrals.id, referralId), eq(s.referrals.status, "pending")));
    return { paid: false, reason: "insufficient-bank" };
  }

  const balanceAfterBank = round4(held - amount);

  // Debit the bank, guarded on the balance we read.
  const [debited] = await atomic((d) => [
    d
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} - ${amount}` })
      .where(and(eq(s.bankAccounts.id, account.id), gte(s.bankAccounts.balance, amount)))
      .returning(),
    d.insert(s.bankAccountMovements).values({
      accountId: account.id,
      kind: "distribution",
      fund: "other",
      amount: -amount,
      balanceAfter: balanceAfterBank,
      counterparty: row.referrerUserId,
      note: "Referral appreciation",
    }),
  ]);
  if (!Array.isArray(debited) || debited.length === 0) return { paid: false, reason: "insufficient-bank" };

  // Credit the referrer and write the ledger row that proves it.
  const [credited] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${amount}` })
      .where(eq(s.wallets.userId, row.referrerUserId))
      .returning(),
    d.insert(s.ledger).select((qb) =>
      qb
        .select({
          id: sql`gen_random_uuid()`.as("id"),
          userId: sql`${row.referrerUserId}::uuid`.as("user_id"),
          kind: sql`'referral'`.as("kind"),
          amount: sql`${amount}::numeric`.as("amount"),
          balanceAfter: sql`${s.wallets.balance}`.as("balance_after"),
          counterparty: sql`null`.as("counterparty"),
          note: sql`'Appreciation for bringing a new consumer in'`.as("note"),
          status: sql`'completed'`.as("status"),
          createdAt: sql`now()`.as("created_at"),
        })
        .from(s.wallets)
        .where(eq(s.wallets.userId, row.referrerUserId)),
    ),
  ]);
  if (!Array.isArray(credited) || credited.length === 0) {
    // The bank was debited but the wallet could not be credited. Put the money
    // back rather than leaving it in limbo.
    await db
      .update(s.bankAccounts)
      .set({ balance: sql`${s.bankAccounts.balance} + ${amount}` })
      .where(eq(s.bankAccounts.id, account.id));
    return { paid: false, reason: "credit-failed" };
  }

  const ledgerRow = await db
    .select({ id: s.ledger.id })
    .from(s.ledger)
    .where(and(eq(s.ledger.userId, row.referrerUserId), eq(s.ledger.kind, "referral")))
    .orderBy(desc(s.ledger.createdAt))
    .limit(1);

  // Flip to paid, guarded on `pending` so a concurrent pass cannot pay twice.
  const [flipped] = await db
    .update(s.referrals)
    .set({ status: "paid", paidAt: new Date(), ledgerId: ledgerRow[0]?.id ?? null, note: null })
    .where(and(eq(s.referrals.id, referralId), eq(s.referrals.status, "pending")))
    .returning();
  if (!flipped) return { paid: false, reason: "already-paid" };

  return { paid: true };
}

/** §6.10 — the administrator's view: every referral, and the ones still pending. */
export async function listReferrals(opts: { status?: string; limit?: number } = {}) {
  const where = opts.status && opts.status !== "all" ? [eq(s.referrals.status, opts.status)] : [];
  const rows = await db
    .select({
      id: s.referrals.id,
      code: s.referrals.code,
      amount: s.referrals.amount,
      status: s.referrals.status,
      note: s.referrals.note,
      paidAt: s.referrals.paidAt,
      createdAt: s.referrals.createdAt,
      referrerUserId: s.referrals.referrerUserId,
      refereeUserId: s.referrals.refereeUserId,
    })
    .from(s.referrals)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.referrals.createdAt))
    .limit(Math.min(500, opts.limit ?? 200));

  // Names for both sides, in one query rather than N.
  const ids = [...new Set(rows.flatMap((r) => [r.referrerUserId, r.refereeUserId]))];
  const people = ids.length
    ? await db
        .select({ userId: s.profiles.userId, fullName: s.profiles.fullName, email: s.profiles.email })
        .from(s.profiles)
        .where(inArray(s.profiles.userId, ids))
    : [];
  const byId = new Map(people.map((p) => [p.userId, p]));

  const all = await db.select({ status: s.referrals.status, amount: s.referrals.amount }).from(s.referrals);
  const paidRows = all.filter((r) => r.status === "paid");
  const pendingRows = all.filter((r) => r.status === "pending");

  return {
    rows: rows.map((r) => ({
      ...r,
      referrerName: byId.get(r.referrerUserId)?.fullName ?? "—",
      referrerEmail: byId.get(r.referrerUserId)?.email ?? "—",
      refereeName: byId.get(r.refereeUserId)?.fullName ?? "—",
      refereeEmail: byId.get(r.refereeUserId)?.email ?? "—",
    })),
    total: all.length,
    paidCount: paidRows.length,
    pendingCount: pendingRows.length,
    paidTotal: round4(paidRows.reduce((a, r) => a + num(r.amount), 0)),
    pendingTotal: round4(pendingRows.reduce((a, r) => a + num(r.amount), 0)),
  };
}

/** §6.10 — pay every pending referral the bank can now cover. */
export async function payPendingReferrals() {
  const pending = await db
    .select({ id: s.referrals.id })
    .from(s.referrals)
    .where(eq(s.referrals.status, "pending"))
    .orderBy(asc(s.referrals.createdAt));

  let paid = 0;
  let failed = 0;
  for (const p of pending) {
    const r = await payReferral(p.id);
    if (r.paid) paid++;
    else failed++;
  }
  return { attempted: pending.length, paid, failed };
}

// ── §6.9 the salary fixed for each post ──────────────────────────────────────
// "Salary fixed by admin" is a property of the POST, not of one appointment. The
// table below is that decision, and `appoint` reads it so an appointment cannot
// quietly carry a figure nobody set.

/** Every post that has a salary fixed, with how many appointments it covers. */
export async function listSalaryPosts() {
  const rows = await db.select().from(s.salaryPosts).orderBy(asc(s.salaryPosts.post));
  const counts = await db
    .select({ post: s.appointments.post, n: sql<string>`count(*)` })
    .from(s.appointments)
    .where(eq(s.appointments.status, "active"))
    .groupBy(s.appointments.post);
  const active: Record<string, number> = {};
  for (const c of counts) active[c.post] = num(c.n);
  return rows.map((r) => ({ ...r, activeAppointments: active[r.post] ?? 0 }));
}

/** The salary fixed for one post, or null when the administrator has not set one. */
export async function salaryForPost(post: string) {
  const [row] = await db.select().from(s.salaryPosts).where(eq(s.salaryPosts.post, post)).limit(1);
  return row ?? null;
}

/**
 * Fix (or change) the salary for a post.
 *
 * This is an upsert on `post`, because a post has ONE salary: setting it again
 * replaces the figure rather than adding a second competing one. It does not
 * touch appointments already issued — an appointment is a contract at the salary
 * it was issued with, and rewriting it would change what someone was promised.
 * The page says so, and the next appointment picks up the new figure.
 */
export async function setSalaryForPost(input: {
  post: string;
  salaryAmount: number;
  frequency: string;
  note?: string;
  adminUserId: string;
}) {
  const post = input.post?.trim();
  if (!post) throw new AppError("Choose the post this salary belongs to.");
  if (post.length > 80) throw new AppError("Keep the post name under 80 characters.");

  const amount = round4(input.salaryAmount);
  if (!(amount > 0)) throw new AppError("Enter a salary greater than zero.");
  if (amount > 1_000_000_000) throw new AppError("That salary is larger than the scheme allows for one post.");

  const frequency = input.frequency?.trim() || "weekly";
  if (!SALARY_FREQUENCIES.some((f) => f.value === frequency)) {
    throw new AppError("Choose a salary frequency from the list.");
  }

  const [row] = await db
    .insert(s.salaryPosts)
    .values({
      post,
      salaryAmount: amount,
      frequency,
      note: input.note?.trim() || null,
      updatedBy: input.adminUserId,
    })
    .onConflictDoUpdate({
      target: s.salaryPosts.post,
      set: {
        salaryAmount: amount,
        frequency,
        note: input.note?.trim() || null,
        updatedBy: input.adminUserId,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row;
}

/** Remove a post's fixed salary. Appointments already issued keep theirs. */
export async function clearSalaryForPost(post: string) {
  const [row] = await db.delete(s.salaryPosts).where(eq(s.salaryPosts.post, post)).returning();
  if (!row) throw new AppError("That post has no salary fixed.", "NOT_FOUND");
  return { ok: true, post: row.post };
}

export async function appoint(input: {
  userId: string;
  post: string;
  salaryAmount: number;
  frequency: string;
}) {
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  const serial = `GCC/APPT/${new Date().getFullYear()}/${random5()}`;
  const [row] = await db
    .insert(s.appointments)
    .values({
      userId: input.userId,
      post: input.post,
      salaryAmount: input.salaryAmount,
      frequency: input.frequency,
      serial,
    })
    .returning();
  return row;
}

/**
 * §5.2 — the administrator appoints their OWN account in one step: the wallet is
 * created if it does not exist yet, the account is activated (benefits only start
 * after activation), and the appointment is issued with its letter serial.
 */
export async function appointSelf(input: {
  adminUserId: string;
  email: string;
  name: string | null;
  post: string;
  salaryAmount: number;
  frequency: string;
}) {
  const { wallet } = await ensureAccount(input.adminUserId, input.email, input.name);

  let activated = false;
  if (!wallet.activatedAt) {
    await activateAccount({ userId: input.adminUserId, adminUserId: input.adminUserId });
    activated = true;
  }

  const row = await appoint({
    userId: input.adminUserId,
    post: input.post,
    salaryAmount: input.salaryAmount,
    frequency: input.frequency,
  });

  return { ...row, activated, walletId: wallet.walletId };
}

export async function listAppointments() {
  return db
    .select({
      id: s.appointments.id,
      userId: s.appointments.userId,
      post: s.appointments.post,
      salaryAmount: s.appointments.salaryAmount,
      frequency: s.appointments.frequency,
      serial: s.appointments.serial,
      letterIssuedAt: s.appointments.letterIssuedAt,
      status: s.appointments.status,
      fullName: s.profiles.fullName,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
    })
    .from(s.appointments)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.appointments.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.appointments.userId))
    .orderBy(desc(s.appointments.createdAt))
    .limit(200);
}

export async function endAppointment(id: string) {
  const [row] = await db
    .update(s.appointments)
    .set({ status: "ended" })
    .where(eq(s.appointments.id, id))
    .returning();
  return row;
}

export async function listResignations() {
  return db
    .select({
      id: s.resignations.id,
      userId: s.resignations.userId,
      reason: s.resignations.reason,
      status: s.resignations.status,
      decidedAt: s.resignations.decidedAt,
      note: s.resignations.note,
      createdAt: s.resignations.createdAt,
      fullName: s.profiles.fullName,
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
    })
    .from(s.resignations)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.resignations.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.resignations.userId))
    .orderBy(desc(s.resignations.createdAt))
    .limit(200);
}

/** §3.6 — accepting a resignation moves 50% of the balance into pension. */
export async function decideResignation(input: {
  id: string;
  decision: "accepted" | "removed";
  note?: string;
}) {
  const [r] = await db.select().from(s.resignations).where(eq(s.resignations.id, input.id)).limit(1);
  if (!r) throw new AppError("Resignation not found.", "NOT_FOUND");
  if (r.status !== "pending") throw new AppError("This resignation was already decided.", "CONFLICT");

  if (input.decision === "removed") {
    const [row] = await db
      .update(s.resignations)
      .set({ status: "removed", decidedAt: new Date(), note: input.note ?? null })
      .where(and(eq(s.resignations.id, input.id), eq(s.resignations.status, "pending")))
      .returning();
    if (!row) throw new AppError("This resignation was already decided.", "CONFLICT");
    return { status: "removed" as const, pension: 0 };
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, r.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  const pension = Math.round(w.balance * 0.5 * 10000) / 10000;
  const remaining = w.balance - pension;

  const [row] = await atomic((d) => [
    d
      .update(s.resignations)
      .set({ status: "accepted", decidedAt: new Date(), note: input.note ?? null })
      .where(and(eq(s.resignations.id, input.id), eq(s.resignations.status, "pending")))
      .returning(),
    d
      .update(s.wallets)
      .set({
        balance: remaining,
        pensionBalance: sql`${s.wallets.pensionBalance} + ${pension}`,
        status: "resigned",
        // §6.9 — the pension clock starts at the resignation, so the first
        // monthly payment is a month of pension, not a month of employment.
        lastPensionAt: sql`now()`,
      })
      .where(and(eq(s.wallets.userId, r.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
    d.insert(s.ledger).values({
      userId: r.userId,
      kind: "pension",
      amount: pension,
      balanceAfter: remaining,
      counterparty: "GCC pension account",
      note: "50% of balance converted to pension on resignation",
    }),
    d
      .update(s.appointments)
      .set({ status: "ended" })
      .where(and(eq(s.appointments.userId, r.userId), eq(s.appointments.status, "active"))),
  ]);

  if (row.length === 0) throw new AppError("This resignation was already decided.", "CONFLICT");
  return { status: "accepted" as const, pension };
}

export async function issueAward(input: {
  userId?: string;
  recipientName: string;
  field: string;
  amount: number;
  signature?: string;
}) {
  if (input.userId) {
    const [awardProfile] = await db
      .select({ deletedAt: s.profiles.deletedAt })
      .from(s.profiles)
      .where(eq(s.profiles.userId, input.userId))
      .limit(1);
    if (awardProfile?.deletedAt) {
      throw new AppError("That account is fake-deleted — restore it before issuing an award.", "CONFLICT");
    }
  }
  const st = await getSettings();
  if (input.amount > num(st.awardBalance)) {
    throw new AppError(`The award fund holds ${num(st.awardBalance).toFixed(2)} GCC — that award exceeds it.`);
  }
  const serial = `GCC/AWARD/${new Date().getFullYear()}/${random5()}`;
  const coinNumber = `C-${random5()}-${random5()}`;

  // The award fund is the serialisation point. Decrement it FIRST, guarded on
  // the balance we read, and only go on if that write actually landed. In this
  // order a failure can at worst leave the fund short and the award unissued —
  // recoverable by re-issuing — never an award paid out of a fund that was not
  // debited, which is money from nowhere.
  const [fund] = await atomic((d) => [
    d
      .update(s.settings)
      .set({ awardBalance: sql`${s.settings.awardBalance} - ${input.amount}` })
      .where(and(eq(s.settings.id, "global"), gte(s.settings.awardBalance, input.amount)))
      .returning({ awardBalance: s.settings.awardBalance }),
  ]);
  if (!fund) {
    throw new AppError(
      `The award fund no longer holds ${input.amount.toFixed(2)} GCC — it was drawn down while you were issuing. Try a smaller award.`,
      "CONFLICT",
    );
  }

  const [row] = await db
    .insert(s.awards)
    .values({
      userId: input.userId ?? null,
      recipientName: input.recipientName,
      field: input.field,
      amount: input.amount,
      serial,
      coinNumber,
      signature: input.signature ?? "Ex Site Quality Manager",
    })
    .returning();

  // §6.9 — the award fund lives in the current account, so granting an award is
  // a debit from it. Guarded on the balance so it can never overdraw.
  const bankAccount = await getCurrentAccount();
  if (bankAccount && num(bankAccount.balance) >= input.amount) {
    await atomic((d) => [
      d
        .update(s.bankAccounts)
        .set({ balance: sql`${s.bankAccounts.balance} - ${input.amount}` })
        .where(and(eq(s.bankAccounts.id, bankAccount.id), gte(s.bankAccounts.balance, input.amount))),
      d.insert(s.bankAccountMovements).values({
        accountId: bankAccount.id,
        kind: "payout",
        fund: "award",
        amount: -input.amount,
        balanceAfter: round4(num(bankAccount.balance) - input.amount),
        counterparty: input.recipientName,
        note: `${input.field} award — ${serial}`,
      }),
    ]);
  }

  if (input.userId) {
    const awardUserId = input.userId;
    const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, awardUserId)).limit(1);
    if (w) {
      await atomic((d) => [
        d
          .update(s.wallets)
          .set({ balance: sql`${s.wallets.balance} + ${input.amount}` })
          .where(eq(s.wallets.userId, awardUserId)),
        d.insert(s.ledger).values({
          userId: awardUserId,
          kind: "award",
          amount: input.amount,
          balanceAfter: w.balance + input.amount,
          counterparty: "GCC annual awards",
          note: `${input.field} award — ${serial}`,
        }),
      ]);
    }
  }
  return row;
}

export async function listAwards() {
  return db.select().from(s.awards).orderBy(desc(s.awards.awardedAt)).limit(200);
}

export async function listBanknotes() {
  const rows = await db.select().from(s.banknotes).orderBy(asc(s.banknotes.denomination));
  return rows;
}

export async function listQuality(countryCode?: string) {
  return db
    .select()
    .from(s.qualityIndex)
    .where(countryCode ? eq(s.qualityIndex.countryCode, countryCode) : undefined)
    .orderBy(asc(s.qualityIndex.countryCode), asc(s.qualityIndex.parameterNo))
    .limit(600);
}

export async function setQuality(input: { countryCode: string; parameterNo: number; score: number }) {
  const parameter = QUALITY_PARAMETERS[input.parameterNo - 1] ?? `Parameter ${input.parameterNo}`;
  const [existing] = await db
    .select()
    .from(s.qualityIndex)
    .where(
      and(
        eq(s.qualityIndex.countryCode, input.countryCode),
        eq(s.qualityIndex.parameterNo, input.parameterNo),
      ),
    )
    .limit(1);
  if (existing) {
    const [row] = await db
      .update(s.qualityIndex)
      .set({ score: input.score, updatedAt: new Date() })
      .where(eq(s.qualityIndex.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await db
    .insert(s.qualityIndex)
    .values({ countryCode: input.countryCode, parameterNo: input.parameterNo, parameter, score: input.score })
    .returning();
  return row;
}

export async function listPartners() {
  return db.select().from(s.partners).orderBy(asc(s.partners.sector), asc(s.partners.name)).limit(400);
}

export async function addPartner(input: {
  name: string;
  sector: string;
  countryCode: string;
  acceptsGcc: boolean;
}) {
  const [row] = await db.insert(s.partners).values(input).returning();
  return row;
}

export async function removePartner(id: string) {
  await db.delete(s.partners).where(eq(s.partners.id, id));
  return { ok: true };
}

export async function listEmergency() {
  return db
    .select()
    .from(s.emergencyAllocations)
    .orderBy(desc(s.emergencyAllocations.year), asc(s.emergencyAllocations.countryCode))
    .limit(400);
}

/** §6.1 — the per-country annual ceiling. Enforced here, not only in the UI. */
export const EMERGENCY_PER_COUNTRY_CAP = 2_000_000_000_000;

/**
 * How many accounts one release may credit. Each recipient costs two statements
 * in the atomic batch, so this is a payload bound, not a policy one — a country
 * with more accounts is released in several clicks.
 */
export const EMERGENCY_MAX_RECIPIENTS = 200;

/** What a country has already been released this year, and what it can still take. */
async function countryReleased(countryCode: string, year: number) {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${s.emergencyAllocations.amount}), 0)` })
    .from(s.emergencyAllocations)
    .where(and(eq(s.emergencyAllocations.countryCode, countryCode), eq(s.emergencyAllocations.year, year)));
  return round4(num(row?.total));
}

/**
 * The one-click panel's numbers: who is in the country, how much room their
 * wallets have under the per-account cap, and what is left of the annual
 * allocation. Everything the button needs, so the click itself is one call.
 */
export async function emergencyCountry(input: { countryCode: string; year: number }) {
  const st = await getSettings();
  const released = await countryReleased(input.countryCode, input.year);
  const cap = num(st.accountCap);

  const rows = await db
    .select({ balance: s.wallets.balance })
    .from(s.wallets)
    .innerJoin(s.profiles, eq(s.profiles.userId, s.wallets.userId))
    .where(and(eq(s.profiles.countryCode, input.countryCode), eq(s.wallets.status, "active")));

  const coinsHeld = round4(rows.reduce((a, r) => a + num(r.balance), 0));
  const headroom = round4(rows.reduce((a, r) => a + Math.max(0, cap - num(r.balance)), 0));
  const remaining = round4(Math.max(0, EMERGENCY_PER_COUNTRY_CAP - released));
  const fundBalance = round4(num(st.emergencyBalance));

  return {
    countryCode: input.countryCode,
    year: input.year,
    accounts: rows.length,
    coinsHeld,
    headroom,
    released,
    remaining,
    fundBalance,
    accountCap: cap,
    /** The most one click can actually place: the tightest of the three limits. */
    maxReleasable: round4(Math.min(remaining, fundBalance, headroom)),
    maxRecipients: EMERGENCY_MAX_RECIPIENTS,
  };
}

/**
 * §6.1 — the emergency fund reserved for the signed-in consumer's own country.
 *
 * The scheme holds 390 trillion GCC for the 195 countries, a maximum of 2
 * trillion per country per year. A consumer is shown THEIR country's figure: the
 * annual ceiling, what has already been released this year, and what is left.
 *
 * This is the country's RESERVED ALLOCATION, not money in the consumer's wallet
 * — the wallet balance is a separate figure and the two are never added. A
 * country with no allocation released yet reports the full 2 trillion remaining,
 * which is the truth: the reserve is there, unreleased.
 */
export async function myEmergencyFund(userId: string) {
  const st = await getSettings();
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  const countryCode = p?.countryCode ?? null;
  const year = new Date().getFullYear();
  const released = countryCode ? await countryReleased(countryCode, year) : 0;
  return {
    countryCode,
    countryName: countryCode ? COUNTRY_BY_CODE[countryCode]?.name ?? countryCode : null,
    year,
    capPerYear: EMERGENCY_PER_COUNTRY_CAP,
    released,
    remaining: round4(Math.max(0, EMERGENCY_PER_COUNTRY_CAP - released)),
    fundBalance: round4(num(st.emergencyBalance)),
  };
}

/**
 * The bank's acceptance board — every channel it can receive value on.
 *
 * A channel is ACTIVE when the bank has somewhere to receive on it: a crypto
 * address published by an administrator for that network, or an exchange rate on
 * file for that currency. That is a configuration fact and nothing more — it is
 * not a claim that money can move, which still needs the gateway's keys and, for
 * crypto, the sender actually sending. The console shows the two apart.
 *
 * The crypto side counts only ADMINISTRATOR addresses: a consumer's own address
 * is where the consumer receives, not where the bank does.
 */
export async function acceptanceBoardData() {
  const st = await getSettings();
  const [cryptoRows, fxRows] = await Promise.all([
    db
      .select({ network: s.cryptoAddresses.network })
      .from(s.cryptoAddresses)
      .innerJoin(s.users, eq(s.users.id, s.cryptoAddresses.userId))
      .where(eq(s.users.role, "admin")),
    db.select({ currency: s.fxRates.currency }).from(s.fxRates),
  ]);
  return acceptanceBoard({
    cryptoNetworks: cryptoRows.map((r) => r.network),
    currencies: fxRows.map((r) => r.currency),
    coinUsd: num(st.coinUsd),
  });
}

/**
 * §6.1 — every country's emergency allocation for a year, side by side.
 *
 * The one-click panel answers "what happens if I release for India?". This
 * answers the question an administrator actually has to plan with: which of the
 * 195 countries have drawn on their 2-trillion ceiling, how much is left, and
 * who is there to receive it. Without it the ceiling is only visible one country
 * at a time, which is how a country quietly runs out.
 *
 * Every country in the register is returned, including the ones with nothing
 * released — a country missing from the list would read as "no ceiling", and the
 * ceiling is the same 2 trillion for all of them.
 */
export async function emergencyByCountry(year: number) {
  const st = await getSettings();
  const cap = num(st.accountCap);

  const [released, holders] = await Promise.all([
    db
      .select({
        countryCode: s.emergencyAllocations.countryCode,
        total: sql<string>`sum(${s.emergencyAllocations.amount})`,
        n: sql<string>`count(*)`,
        lastAt: sql<string>`max(${s.emergencyAllocations.createdAt})`,
      })
      .from(s.emergencyAllocations)
      .where(eq(s.emergencyAllocations.year, year))
      .groupBy(s.emergencyAllocations.countryCode),
    db
      .select({
        countryCode: s.profiles.countryCode,
        accounts: sql<string>`count(*)`,
        coins: sql<string>`coalesce(sum(${s.wallets.balance}), 0)`,
      })
      .from(s.wallets)
      .innerJoin(s.profiles, eq(s.profiles.userId, s.wallets.userId))
      .where(eq(s.wallets.status, "active"))
      .groupBy(s.profiles.countryCode),
  ]);

  const releasedBy: Record<string, { total: number; n: number; lastAt: string | null }> = {};
  for (const r of released) {
    if (!r.countryCode) continue;
    releasedBy[r.countryCode] = { total: round4(num(r.total)), n: num(r.n), lastAt: r.lastAt ?? null };
  }
  const holdersBy: Record<string, { accounts: number; coins: number }> = {};
  for (const h of holders) {
    if (!h.countryCode) continue;
    holdersBy[h.countryCode] = { accounts: num(h.accounts), coins: round4(num(h.coins)) };
  }

  const rows = COUNTRIES.map((c) => {
    const rel = releasedBy[c.code];
    const held = holdersBy[c.code];
    const used = rel?.total ?? 0;
    return {
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      capPerYear: EMERGENCY_PER_COUNTRY_CAP,
      released: used,
      remaining: round4(Math.max(0, EMERGENCY_PER_COUNTRY_CAP - used)),
      releases: rel?.n ?? 0,
      lastReleasedAt: rel?.lastAt ?? null,
      accounts: held?.accounts ?? 0,
      coinsHeld: held?.coins ?? 0,
      /** How much of the ceiling has been drawn, 0–100. */
      usedPercent: round4((used / EMERGENCY_PER_COUNTRY_CAP) * 100),
    };
  });

  const totalReleased = round4(rows.reduce((a, r) => a + r.released, 0));
  const countriesTouched = rows.filter((r) => r.released > 0).length;

  return {
    year,
    capPerYear: EMERGENCY_PER_COUNTRY_CAP,
    fundBalance: round4(num(st.emergencyBalance)),
    accountCap: cap,
    countries: rows.length,
    countriesTouched,
    totalReleased,
    totalRemaining: round4(EMERGENCY_PER_COUNTRY_CAP * rows.length - totalReleased),
    rows,
  };
}

/**
 * §6.1 — the per-country emergency register as a CSV, for the administrator's
 * own records.
 *
 * Built from `emergencyByCountry()` itself rather than from a second query, so
 * the file and the page can never disagree: whatever the register says a
 * country's ceiling, released and remaining are, the file says the same. That is
 * the whole point of an export — a spreadsheet that quietly reports a different
 * ceiling from the screen is worse than no export at all.
 *
 * Two things the file is careful about:
 *
 * 1. **Every country is a row, including the ones with nothing released.** A
 *    country missing from the file would read as "no ceiling", and the ceiling
 *    is the same 2 trillion for all of them. A zero is written as `0` here, not
 *    left blank, because zero released is a real and meaningful figure — unlike
 *    a pension, which is genuinely absent when a post has no salary.
 * 2. **The ceiling is a column of its own.** The 2 trillion is a policy figure,
 *    not money in anyone's wallet, so it sits beside Released and Remaining
 *    rather than being folded into them.
 */
export async function emergencyByCountryCsv(year: number) {
  const reg = await emergencyByCountry(year);

  const rows = reg.rows.map((r) => ({
    countryCode: r.countryCode,
    countryName: r.countryName,
    region: r.region,
    currency: r.currency,
    capPerYear: r.capPerYear,
    released: r.released,
    remaining: r.remaining,
    usedPercent: r.usedPercent,
    releases: r.releases,
    accounts: r.accounts,
    coinsHeld: r.coinsHeld,
    lastReleasedAt: r.lastReleasedAt,
  }));

  const csv = toCsv(rows as unknown as Record<string, unknown>[], [
    { key: "countryName", label: "Country" },
    { key: "countryCode", label: "Code" },
    { key: "region", label: "Region" },
    { key: "currency", label: "Currency" },
    { key: "capPerYear", label: "Ceiling per year (GCC)" },
    { key: "released", label: "Released (GCC)" },
    { key: "remaining", label: "Remaining (GCC)" },
    { key: "usedPercent", label: "Ceiling used (%)" },
    { key: "releases", label: "Releases" },
    { key: "accounts", label: "Active accounts" },
    { key: "coinsHeld", label: "Coins held (GCC)" },
    { key: "lastReleasedAt", label: "Last released at (UTC)" },
  ]);

  return {
    csv,
    year: reg.year,
    rows: rows.length,
    // The summary the page shows, so the file can be reconciled against it.
    capPerYear: reg.capPerYear,
    fundBalance: reg.fundBalance,
    countries: reg.countries,
    countriesTouched: reg.countriesTouched,
    totalReleased: reg.totalReleased,
    totalRemaining: reg.totalRemaining,
  };
}

/** §6.1 — record an allocation without crediting anyone (kept for the API). */
export async function allocateEmergency(input: { countryCode: string; year: number; amount: number; note?: string }) {
  const amount = round4(input.amount);
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");

  const st = await getSettings();
  if (amount > num(st.emergencyBalance) + 0.0001) {
    throw new AppError(`The emergency fund holds ${fmtNum(num(st.emergencyBalance))} GCC — that exceeds it.`);
  }

  const remaining = round4(Math.max(0, EMERGENCY_PER_COUNTRY_CAP - (await countryReleased(input.countryCode, input.year))));
  if (amount > remaining + 0.0001) {
    throw new AppError(
      `${COUNTRY_BY_CODE[input.countryCode]?.name ?? input.countryCode} has ${fmtNum(remaining)} GCC left of its 2-trillion annual allocation for ${input.year}.`,
    );
  }

  const results = await atomic((d) => [
    d.insert(s.emergencyAllocations).values({
      countryCode: input.countryCode,
      year: input.year,
      amount,
      note: input.note ?? null,
    }).returning(),
    // Guarded on the balance we read: two allocations racing must not both
    // succeed and drive the fund negative. If the guard matches no row the
    // whole batch is rolled back by the check below.
    d
      .update(s.settings)
      .set({ emergencyBalance: sql`${s.settings.emergencyBalance} - ${amount}` })
      .where(and(eq(s.settings.id, "global"), gte(s.settings.emergencyBalance, amount)))
      .returning({ emergencyBalance: s.settings.emergencyBalance }),
  ]);
  const debited = results[1] as unknown as unknown[];
  if (!Array.isArray(debited) || debited.length === 0) {
    throw new AppError("The emergency fund changed while allocating — please retry.");
  }
  return (results[0] as unknown as Record<string, unknown>[])[0];
}

/**
 * §6.1 — one click: release emergency funds for a country and credit every
 * active account mapped to it, in one atomic batch.
 *
 * The split is equal, then re-split among the accounts that still have room
 * under the per-account cap, so an account already at its cap never swallows
 * another's share. Whatever cannot be placed stays in the fund and is reported
 * back rather than silently dropped.
 *
 * Each credit is a guarded UPDATE (balance must still be the value we read) and
 * its ledger row is derived from the wallet row at the NEW balance, so a credit
 * that lost a race writes no ledger row either. The fund is decremented by the
 * amount we intended to place; a lost race can therefore leave the fund a few
 * ten-thousandths short of the sum of the credits, which is the safe direction.
 */
export async function transferEmergency(input: {
  countryCode: string;
  year: number;
  amount: number;
  note?: string;
}) {
  const amount = round4(input.amount);
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");

  const st = await getSettings();
  const fund = num(st.emergencyBalance);
  if (amount > fund + 0.0001) {
    throw new AppError(`The emergency fund holds ${fmtNum(fund)} GCC — that exceeds it.`);
  }

  const remaining = round4(Math.max(0, EMERGENCY_PER_COUNTRY_CAP - (await countryReleased(input.countryCode, input.year))));
  if (amount > remaining + 0.0001) {
    throw new AppError(
      `${COUNTRY_BY_CODE[input.countryCode]?.name ?? input.countryCode} has ${fmtNum(remaining)} GCC left of its 2-trillion annual allocation for ${input.year}.`,
    );
  }

  const rows = await db
    .select({ userId: s.wallets.userId, walletId: s.wallets.walletId, balance: s.wallets.balance })
    .from(s.wallets)
    .innerJoin(s.profiles, eq(s.profiles.userId, s.wallets.userId))
    .where(and(eq(s.profiles.countryCode, input.countryCode), eq(s.wallets.status, "active")))
    .orderBy(asc(s.wallets.walletId));

  if (rows.length === 0) {
    throw new AppError("No active account is mapped to that country yet — there is nobody to transfer to.");
  }
  if (rows.length > EMERGENCY_MAX_RECIPIENTS) {
    throw new AppError(
      `That country has ${rows.length} active accounts; one release covers at most ${EMERGENCY_MAX_RECIPIENTS}. Split it into smaller releases.`,
    );
  }

  const cap = num(st.accountCap);
  const credits = rows.map((r) => ({
    userId: r.userId,
    walletId: r.walletId,
    balance: num(r.balance),
    credit: 0,
  }));

  // Equal split, re-split while some accounts are capped. Converges in one pass
  // when nobody is capped; the guard bounds a pathological case.
  let toGive = amount;
  for (let pass = 0; pass < 50 && toGive > 0.00005; pass++) {
    const open = credits.filter((c) => c.balance + c.credit < cap - 0.00005);
    if (open.length === 0) break;
    const each = round4(toGive / open.length);
    if (!(each > 0)) break;
    let given = 0;
    for (const c of open) {
      const room = round4(cap - c.balance - c.credit);
      const add = round4(Math.min(each, room));
      if (add > 0) {
        c.credit = round4(c.credit + add);
        given = round4(given + add);
      }
    }
    if (!(given > 0)) break;
    toGive = round4(toGive - given);
  }

  const paying = credits.filter((c) => c.credit > 0);
  if (paying.length === 0) {
    throw new AppError(
      "Every active account in that country is already at its balance cap — nothing could be credited.",
    );
  }

  const credited = round4(paying.reduce((a, c) => a + c.credit, 0));
  const unplaced = round4(amount - credited);
  const countryName = COUNTRY_BY_CODE[input.countryCode]?.name ?? input.countryCode;
  const note = input.note?.trim() || `Emergency relief — ${countryName} ${input.year}`;
  const bankAccount = await getCurrentAccount();

  const results = await atomic((d) => {
    const built: BatchItem<"pg">[] = [
      // Guarded on the fund balance we read, so two releases racing cannot both
      // debit the fund and drive it negative. The check below rolls the batch
      // back if the guard matched nothing.
      d
        .update(s.settings)
        .set({ emergencyBalance: sql`${s.settings.emergencyBalance} - ${credited}` })
        .where(and(eq(s.settings.id, "global"), gte(s.settings.emergencyBalance, credited)))
        .returning({ emergencyBalance: s.settings.emergencyBalance }),
      d
        .insert(s.emergencyAllocations)
        .values({ countryCode: input.countryCode, year: input.year, amount: credited, note })
        .returning(),
    ];
    // §6.9 — the emergency fund lives in the current account, so a country
    // release is a debit from it. Guarded on the balance so it can never overdraw.
    if (bankAccount) {
      built.push(
        d
          .update(s.bankAccounts)
          .set({ balance: sql`${s.bankAccounts.balance} - ${credited}` })
          .where(and(eq(s.bankAccounts.id, bankAccount.id), gte(s.bankAccounts.balance, credited))),
        d.insert(s.bankAccountMovements).values({
          accountId: bankAccount.id,
          kind: "payout",
          fund: "emergency",
          amount: -credited,
          balanceAfter: round4(num(bankAccount.balance) - credited),
          counterparty: `${countryName} — ${input.year}`,
          note,
        }),
      );
    }
    for (const c of paying) {
      built.push(
        d
          .update(s.wallets)
          .set({ balance: sql`${s.wallets.balance} + ${c.credit}` })
          .where(and(eq(s.wallets.userId, c.userId), eq(s.wallets.balance, c.balance)))
          .returning(),
        d
          .insert(s.ledger)
          .select((qb) =>
            qb
              .select({
                id: sql`gen_random_uuid()`.as("id"),
                userId: sql`${c.userId}::uuid`.as("user_id"),
                kind: sql`'emergency'`.as("kind"),
                amount: sql`${c.credit}::numeric`.as("amount"),
                balanceAfter: sql`${s.wallets.balance}`.as("balance_after"),
                counterparty: sql`'Emergency fund'`.as("counterparty"),
                note: sql`${note}`.as("note"),
                status: sql`'completed'`.as("status"),
                createdAt: sql`now()`.as("created_at"),
              })
              .from(s.wallets)
              .where(and(eq(s.wallets.userId, c.userId), eq(s.wallets.balance, c.balance + c.credit))),
          ),
      );
    }
    return built as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  // Count the wallet updates that actually matched, so the report is the truth.
  const fundDebited = results[0] as unknown as unknown[];
  if (!Array.isArray(fundDebited) || fundDebited.length === 0) {
    throw new AppError("The emergency fund changed while releasing \u2014 please retry.");
  }
  let creditedAccounts = 0;
  for (let i = 2; i < results.length; i += 2) {
    const updated = results[i] as unknown as unknown[];
    if (Array.isArray(updated) && updated.length > 0) creditedAccounts += 1;
  }

  return {
    countryCode: input.countryCode,
    year: input.year,
    requested: amount,
    credited,
    creditedAccounts,
    unplaced,
    note,
  };
}

/**
 * The complaint queue. `adminUserId` is only used to mark a complaint the
 * administrator filed against their OWN ledger: the administrator can file like
 * any account holder, and a complaint they both file and decide should be
 * visible as such rather than quietly self-approved.
 */
export async function listComplaintsAdmin(adminUserId: string) {
  return db
    .select({
      id: s.complaints.id,
      userId: s.complaints.userId,
      selfFiled: sql<boolean>`${s.complaints.userId} = ${adminUserId}`,
      ledgerId: s.complaints.ledgerId,
      category: s.complaints.category,
      subject: s.complaints.subject,
      topic: s.complaints.topic,
      reason: s.complaints.reason,
      status: s.complaints.status,
      refundAmount: s.complaints.refundAmount,
      decisionNote: s.complaints.decisionNote,
      decidedAt: s.complaints.decidedAt,
      createdAt: s.complaints.createdAt,
      fullName: s.profiles.fullName,
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
      /** What the disputed ledger row actually took out of the wallet. */
      disputedAmount: s.ledger.amount,
      disputedKind: s.ledger.kind,
      disputedNote: s.ledger.note,
      disputedCounterparty: s.ledger.counterparty,
    })
    .from(s.complaints)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.complaints.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.complaints.userId))
    .leftJoin(s.ledger, eq(s.ledger.id, s.complaints.ledgerId))
    .orderBy(desc(s.complaints.createdAt))
    .limit(200);
}

/**
 * §2.7 — upholding a complaint returns the disputed amount to the complainant.
 *
 * The refund is ONE atomic batch: the complaint is flipped to `upheld` guarded
 * on its still being `open`, the wallet is credited, and the ledger gets a
 * `refund` row. If the guard matches nothing (a second administrator clicked
 * first) the wallet is not credited twice.
 *
 * The amount refunded is the absolute value of the disputed ledger row, capped
 * at what that row took — so a partial transfer is returned in full, and a
 * withdrawal fee (0.01) is not refunded as if it were the whole withdrawal.
 * `override` lets the administrator return a different figure, and is what the
 * consumer sees in `refundAmount`.
 */
export async function decideComplaint(input: {
  id: string;
  decision: "upheld" | "rejected";
  note?: string;
  override?: number;
}) {
  const [c] = await db.select().from(s.complaints).where(eq(s.complaints.id, input.id)).limit(1);
  if (!c) throw new AppError("Complaint not found.", "NOT_FOUND");
  if (c.status !== "open") throw new AppError("This complaint was already decided.", "CONFLICT");

  if (input.decision === "rejected") {
    const [row] = await db
      .update(s.complaints)
      .set({
        status: "rejected",
        decidedAt: new Date(),
        decisionNote: input.note?.trim() || null,
        refundAmount: 0,
      })
      .where(and(eq(s.complaints.id, input.id), eq(s.complaints.status, "open")))
      .returning();
    if (!row) throw new AppError("This complaint was already decided.", "CONFLICT");
    return { status: "rejected" as const, refunded: 0, balanceAfter: null as number | null };
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, c.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  // What the disputed row took out of the wallet.
  let disputed = 0;
  if (c.ledgerId) {
    const [l] = await db.select().from(s.ledger).where(eq(s.ledger.id, c.ledgerId)).limit(1);
    if (l && num(l.amount) < 0) disputed = Math.abs(num(l.amount));
  }
  if (disputed <= 0) {
    throw new AppError(
      "There is no disputed amount to return — the complaint is not linked to a debit.",
      "CONFLICT",
    );
  }

  const requested = input.override === undefined ? disputed : round4(input.override);
  if (!(requested > 0)) throw new AppError("The refund amount must be greater than zero.");
  if (requested > disputed + 0.0001) {
    throw new AppError(
      `You cannot return more than the ${fmtNum(disputed)} GCC the transaction took.`,
    );
  }

  const ledgerId = crypto.randomUUID();
  const balanceAfter = num(w.balance) + requested;

  const results = await atomic((d) => [
    // Guarded: only the administrator who wins the race records the refund.
    d
      .update(s.complaints)
      .set({
        status: "upheld",
        decidedAt: sql`now()`,
        refundAmount: requested,
        refundLedgerId: ledgerId,
        decisionNote: input.note?.trim() || null,
      })
      .where(and(eq(s.complaints.id, input.id), eq(s.complaints.status, "open")))
      .returning(),
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${requested}` })
      .where(eq(s.wallets.userId, c.userId))
      .returning(),
    d.insert(s.ledger).values({
      id: ledgerId,
      userId: c.userId,
      kind: "refund",
      amount: requested,
      balanceAfter,
      counterparty: "Complaint refund",
      note: `Disputed transaction refunded${input.note ? ` — ${input.note.trim()}` : ""}`,
      status: "completed",
    }),
  ]);

  const decided = results[0] as unknown as unknown[];
  if (!Array.isArray(decided) || decided.length === 0) {
    throw new AppError("This complaint was already decided.", "CONFLICT");
  }
  return { status: "upheld" as const, refunded: requested, balanceAfter };
}

// ── analytics (§5.3, §5.4) ──────────────────────────────────────────────────
export async function analytics() {
  const byCountry = await db
    .select({
      countryCode: s.profiles.countryCode,
      accounts: sql<string>`count(*)`,
      coins: sql<string>`coalesce(sum(${s.wallets.balance}), 0)`,
    })
    .from(s.profiles)
    .innerJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .groupBy(s.profiles.countryCode)
    .orderBy(desc(sql`coalesce(sum(${s.wallets.balance}), 0)`));

  // §5.3 — every country's accounts split by gender, and by state within it.
  const byCountryGender = await db
    .select({
      countryCode: s.profiles.countryCode,
      gender: s.profiles.gender,
      accounts: sql<string>`count(*)`,
    })
    .from(s.profiles)
    .groupBy(s.profiles.countryCode, s.profiles.gender);

  const byCountryState = await db
    .select({
      countryCode: s.profiles.countryCode,
      state: s.profiles.state,
      gender: s.profiles.gender,
      accounts: sql<string>`count(*)`,
      coins: sql<string>`coalesce(sum(${s.wallets.balance}), 0)`,
    })
    .from(s.profiles)
    .innerJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .groupBy(s.profiles.countryCode, s.profiles.state, s.profiles.gender);

  const byState = await db
    .select({
      state: s.profiles.state,
      countryCode: s.profiles.countryCode,
      accounts: sql<string>`count(*)`,
      coins: sql<string>`coalesce(sum(${s.wallets.balance}), 0)`,
    })
    .from(s.profiles)
    .innerJoin(s.wallets, eq(s.wallets.userId, s.profiles.userId))
    .where(sql`${s.profiles.state} is not null and ${s.profiles.state} <> ''`)
    .groupBy(s.profiles.state, s.profiles.countryCode)
    .orderBy(desc(sql`count(*)`))
    .limit(25);

  const byGender = await db
    .select({ gender: s.profiles.gender, accounts: sql<string>`count(*)` })
    .from(s.profiles)
    .groupBy(s.profiles.gender);

  const ages = await db.select({ age: s.profiles.age }).from(s.profiles);
  const ageBuckets = AGE_BUCKETS.map((b) => ({
    label: b.label,
    accounts: ages.filter((r) => r.age != null && r.age >= b.min && r.age <= b.max).length,
  }));

  const balances = await db.select({ balance: s.wallets.balance }).from(s.wallets);
  const balanceBuckets = BALANCE_BUCKETS.map((b) => ({
    label: b.label,
    accounts: balances.filter((r) => num(r.balance) >= b.min && num(r.balance) <= b.max).length,
  }));

  const totalCoins = balances.reduce((a, r) => a + num(r.balance), 0);

  // ── cross-border payments, by destination country ──────────────────────────
  // Where the coins actually leave to. Grouped on the transfer's own
  // `destCountry`, which is the country the money was sent TO — not the
  // account holder's country, which is what `byCountry` above measures. A
  // transfer with no destination country is a domestic one and is excluded.
  const crossBorderByCountry = await db
    .select({
      countryCode: s.transfers.destCountry,
      transfers: sql<string>`count(*)`,
      gcc: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
      local: sql<string>`coalesce(sum(${s.transfers.localAmount}), 0)`,
      currency: sql<string>`min(${s.transfers.destCurrency})`,
    })
    .from(s.transfers)
    .where(sql`${s.transfers.rail} is not null and ${s.transfers.destCountry} is not null`)
    .groupBy(s.transfers.destCountry)
    .orderBy(desc(sql`coalesce(sum(${s.transfers.amount}), 0)`));

  // The same payments split by rail, so the console can show which channel the
  // money leaves on as well as where it goes.
  const crossBorderByRail = await db
    .select({
      rail: s.transfers.rail,
      transfers: sql<string>`count(*)`,
      gcc: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
    })
    .from(s.transfers)
    .where(sql`${s.transfers.rail} is not null`)
    .groupBy(s.transfers.rail)
    .orderBy(desc(sql`coalesce(sum(${s.transfers.amount}), 0)`));

  const [crossBorderTotals] = await db
    .select({
      transfers: sql<string>`count(*)`,
      gcc: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
      pending: sql<string>`count(*) filter (where ${s.transfers.status} = 'pending')`,
      completed: sql<string>`count(*) filter (where ${s.transfers.status} = 'completed')`,
    })
    .from(s.transfers)
    .where(sql`${s.transfers.rail} is not null`);

  const crossBorderGcc = num(crossBorderTotals?.gcc);

  // ── cross-border payments, by month ────────────────────────────────────────
  // The same payments over time, so the console can see whether cross-border
  // volume is growing. Grouped on the transfer's own `createdAt`, over the last
  // 12 months, oldest first so the chart reads left to right.
  const crossBorderByMonth = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${s.transfers.createdAt}), 'YYYY-MM')`,
      transfers: sql<string>`count(*)`,
      gcc: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
      pending: sql<string>`count(*) filter (where ${s.transfers.status} = 'pending')`,
      completed: sql<string>`count(*) filter (where ${s.transfers.status} = 'completed')`,
    })
    .from(s.transfers)
    .where(
      and(
        sql`${s.transfers.rail} is not null`,
        gte(s.transfers.createdAt, sql`now() - interval '12 months'`),
      ),
    )
    .groupBy(sql`date_trunc('month', ${s.transfers.createdAt})`)
    .orderBy(asc(sql`date_trunc('month', ${s.transfers.createdAt})`));

  // The same months split by destination country, so a month can be read as
  // "where did it go" and not only "how much". Capped to the busiest 12
  // country-months so the panel stays readable.
  const crossBorderByMonthCountry = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${s.transfers.createdAt}), 'YYYY-MM')`,
      countryCode: s.transfers.destCountry,
      transfers: sql<string>`count(*)`,
      gcc: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
    })
    .from(s.transfers)
    .where(
      and(
        sql`${s.transfers.rail} is not null and ${s.transfers.destCountry} is not null`,
        gte(s.transfers.createdAt, sql`now() - interval '12 months'`),
      ),
    )
    .groupBy(sql`date_trunc('month', ${s.transfers.createdAt})`, s.transfers.destCountry)
    .orderBy(desc(sql`coalesce(sum(${s.transfers.amount}), 0)`))
    .limit(12);

  const periods = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${s.ledger.createdAt}), 'YYYY-MM')`,
      total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)`,
    })
    .from(s.ledger)
    .where(gte(s.ledger.createdAt, sql`now() - interval '12 months'`))
    .groupBy(sql`date_trunc('month', ${s.ledger.createdAt})`)
    .orderBy(asc(sql`date_trunc('month', ${s.ledger.createdAt})`));

  const quarterly = await db
    .select({
      period: sql<string>`to_char(date_trunc('quarter', ${s.ledger.createdAt}), 'YYYY-"Q"Q')`,
      total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)`,
    })
    .from(s.ledger)
    .groupBy(sql`date_trunc('quarter', ${s.ledger.createdAt})`)
    .orderBy(asc(sql`date_trunc('quarter', ${s.ledger.createdAt})`))
    .limit(8);

  const halfYearly = await db
    .select({
      period: sql<string>`to_char(${s.ledger.createdAt}, 'YYYY-"H"') || case when extract(month from ${s.ledger.createdAt}) <= 6 then '1' else '2' end`,
      total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)`,
    })
    .from(s.ledger)
    .groupBy(
      sql`to_char(${s.ledger.createdAt}, 'YYYY-"H"') || case when extract(month from ${s.ledger.createdAt}) <= 6 then '1' else '2' end`,
    )
    .orderBy(
      asc(
        sql`to_char(${s.ledger.createdAt}, 'YYYY-"H"') || case when extract(month from ${s.ledger.createdAt}) <= 6 then '1' else '2' end`,
      ),
    )
    .limit(8);

  const yearly = await db
    .select({
      period: sql<string>`to_char(date_trunc('year', ${s.ledger.createdAt}), 'YYYY')`,
      total: sql<string>`coalesce(sum(${s.ledger.amount}), 0)`,
    })
    .from(s.ledger)
    .groupBy(sql`date_trunc('year', ${s.ledger.createdAt})`)
    .orderBy(asc(sql`date_trunc('year', ${s.ledger.createdAt})`))
    .limit(8);

  const [accountCount] = await db.select({ n: sql<string>`count(*)` }).from(s.wallets);

  type Gender = "male" | "female" | "other";
  const genderOf = (g: string | null): Gender =>
    g === "male" || g === "female" ? g : "other";

  const countryGender = new Map<string, Record<Gender, number>>();
  for (const r of byCountryGender) {
    const cur = countryGender.get(r.countryCode) ?? { male: 0, female: 0, other: 0 };
    cur[genderOf(r.gender)] += num(r.accounts);
    countryGender.set(r.countryCode, cur);
  }

  type StateRow = { state: string; accounts: number; coins: number } & Record<Gender, number>;
  const countryStates = new Map<string, Map<string, StateRow>>();
  for (const r of byCountryState) {
    const states = countryStates.get(r.countryCode) ?? new Map<string, StateRow>();
    const key = r.state?.trim() || "\u2014";
    const cur = states.get(key) ?? { state: key, accounts: 0, coins: 0, male: 0, female: 0, other: 0 };
    cur.accounts += num(r.accounts);
    cur.coins += num(r.coins);
    cur[genderOf(r.gender)] += num(r.accounts);
    states.set(key, cur);
    countryStates.set(r.countryCode, states);
  }

  return {
    totalCoins,
    accountCount: num(accountCount?.n),
    byCountry: byCountry.map((r) => ({
      countryCode: r.countryCode,
      countryName: COUNTRY_BY_CODE[r.countryCode]?.name ?? r.countryCode,
      accounts: num(r.accounts),
      coins: num(r.coins),
      share: totalCoins > 0 ? (num(r.coins) / totalCoins) * 100 : 0,
      gender: countryGender.get(r.countryCode) ?? { male: 0, female: 0, other: 0 },
      states: [...(countryStates.get(r.countryCode)?.values() ?? [])].sort(
        (a, b) => b.accounts - a.accounts,
      ),
    })),
    byState: byState.map((r) => ({
      state: r.state ?? "—",
      countryCode: r.countryCode,
      accounts: num(r.accounts),
      coins: num(r.coins),
    })),
    byGender: byGender.map((r) => ({ gender: r.gender, accounts: num(r.accounts) })),
    ageBuckets,
    balanceBuckets,
    crossBorder: {
      transfers: num(crossBorderTotals?.transfers),
      gcc: crossBorderGcc,
      pending: num(crossBorderTotals?.pending),
      completed: num(crossBorderTotals?.completed),
      byCountry: crossBorderByCountry.map((r) => ({
        countryCode: r.countryCode ?? "—",
        countryName: COUNTRY_BY_CODE[r.countryCode ?? ""]?.name ?? r.countryCode ?? "—",
        currency: r.currency ?? "—",
        transfers: num(r.transfers),
        gcc: num(r.gcc),
        local: num(r.local),
        share: crossBorderGcc > 0 ? (num(r.gcc) / crossBorderGcc) * 100 : 0,
      })),
      byRail: crossBorderByRail.map((r) => ({
        rail: r.rail ?? "—",
        transfers: num(r.transfers),
        gcc: num(r.gcc),
      })),
      byMonth: crossBorderByMonth.map((r) => ({
        month: r.month,
        transfers: num(r.transfers),
        gcc: num(r.gcc),
        pending: num(r.pending),
        completed: num(r.completed),
      })),
      byMonthCountry: crossBorderByMonthCountry.map((r) => ({
        month: r.month,
        countryCode: r.countryCode ?? "—",
        countryName: COUNTRY_BY_CODE[r.countryCode ?? ""]?.name ?? r.countryCode ?? "—",
        transfers: num(r.transfers),
        gcc: num(r.gcc),
      })),
    },
    monthly: periods.map((r) => ({ period: r.month, total: num(r.total) })),
    quarterly: quarterly.map((r) => ({ period: r.period, total: num(r.total) })),
    halfYearly: halfYearly.map((r) => ({ period: r.period, total: num(r.total) })),
    yearly: yearly.map((r) => ({ period: r.period, total: num(r.total) })),
  };
}

// ── reference data (seeded through apply_migrations) ────────────────────────
export function banknoteSeedSql(): string {
  return BANKNOTE_SPECS.map(
    (b) =>
      `INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (${b.denomination}, '${b.color}', 'GCC-BN-${String(b.denomination).padStart(3, "0")}-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;`,
  ).join("\n--> statement-breakpoint\n");
}

// ── password recovery ────────────────────────────────────────────────────────
// The platform has no email or SMS sender, so this is a real two-step handshake
// instead of a message that never leaves: the user files a request, the
// administrator issues a one-time code, the user redeems it. Nothing on screen
// claims a message was sent, because none is.

/** Wrong-code attempts allowed on a single issued reset code before it is void. */
export const RESET_MAX_ATTEMPTS = 5;

function resetCode(): string {
  // 8 characters, unambiguous alphabet (no 0/O, 1/I/L). Uses the CSPRNG, not
  // Math.random(): a reset code is a credential, and Math.random() is
  // predictable enough that a determined attacker could narrow the search.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[randomInt(alphabet.length)];
  return out;
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

function phoneNumbersMatch(a: string, b: string): boolean {
  const da = normalizePhoneDigits(a);
  const dbDigits = normalizePhoneDigits(b);
  if (!da || !dbDigits) return false;
  if (da === dbDigits) return true;
  if (da.length >= 10 && dbDigits.length >= 10) {
    return da.slice(-10) === dbDigits.slice(-10);
  }
  return false;
}

/** §login — a consumer or the admin asks for a password reset. */
export async function requestPasswordReset(input: {
  email: string;
  channel: "email" | "mobile";
  contact: string;
}) {
  const email = input.email.trim().toLowerCase();
  const [user] = await db.select().from(s.users).where(eq(s.users.email, email)).limit(1);
  // Always answer the same way: never reveal whether an address is registered.
  if (!user) return { filed: true, reference: null as string | null };

  const [profile] = await db.select().from(s.profiles).where(eq(s.profiles.userId, user.id)).limit(1);
  const contact = input.contact.trim();
  if (input.channel === "email") {
    const entered = contact.toLowerCase();
    const loginEmail = user.email.trim().toLowerCase();
    const recoveryEmail = (profile?.recoveryEmail ?? "").trim().toLowerCase();
    if (entered !== loginEmail && (!recoveryEmail || entered !== recoveryEmail)) {
      throw new AppError(
        "That email does not match the recovery email connected to this account.",
        "BAD_REQUEST",
      );
    }
  } else {
    const storedMobile = (profile?.mobile ?? "").trim();
    if (!storedMobile) {
      throw new AppError(
        "No mobile number is connected to this account. Use your connected recovery email instead.",
        "BAD_REQUEST",
      );
    }
    if (!phoneNumbersMatch(contact, storedMobile)) {
      throw new AppError(
        "That mobile number does not match the mobile number connected to this account.",
        "BAD_REQUEST",
      );
    }
  }

  const [open] = await db
    .select()
    .from(s.passwordResets)
    .where(and(eq(s.passwordResets.userId, user.id), inArray(s.passwordResets.status, ["pending", "issued"])))
    .limit(1);
  if (open) return { filed: true, reference: open.id };

  const [row] = await db
    .insert(s.passwordResets)
    .values({ userId: user.id, channel: input.channel, contact })
    .returning();
  return { filed: true, reference: row.id };
}

/** Admin console — every reset request, newest first. */
export async function listPasswordResets() {
  return db
    .select({
      id: s.passwordResets.id,
      userId: s.passwordResets.userId,
      channel: s.passwordResets.channel,
      contact: s.passwordResets.contact,
      status: s.passwordResets.status,
      code: s.passwordResets.code,
      issuedAt: s.passwordResets.issuedAt,
      expiresAt: s.passwordResets.expiresAt,
      usedAt: s.passwordResets.usedAt,
      createdAt: s.passwordResets.createdAt,
      email: s.users.email,
      name: s.users.name,
      role: s.users.role,
      connectedMobile: s.profiles.mobile,
      connectedRecoveryEmail: s.profiles.recoveryEmail,
    })
    .from(s.passwordResets)
    .innerJoin(s.users, eq(s.users.id, s.passwordResets.userId))
    .leftJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .orderBy(desc(s.passwordResets.createdAt))
    .limit(200);
}

/** Admin console — issue a one-time code, valid for 24 hours. */
export async function issuePasswordReset(input: { id: string }) {
  const [r] = await db.select().from(s.passwordResets).where(eq(s.passwordResets.id, input.id)).limit(1);
  if (!r) throw new AppError("That reset request no longer exists.", "NOT_FOUND");
  if (r.status === "used") throw new AppError("That code has already been used.", "CONFLICT");

  const code = resetCode();
  const expiresAt = new Date(Date.now() + 24 * 3_600_000);
  // A fresh code resets the guess counter. Without this, a request that once hit
  // the cap stayed permanently unusable: `consumePasswordReset` refuses at
  // `failCount >= RESET_MAX_ATTEMPTS`, so issuing a new code could never be
  // redeemed — the account was locked out of recovery for good.
  const [row] = await db
    .update(s.passwordResets)
    .set({ code, status: "issued", issuedAt: new Date(), expiresAt, failCount: 0 })
    .where(eq(s.passwordResets.id, input.id))
    .returning();
  return { code: row.code, expiresAt: row.expiresAt };
}

export async function rejectPasswordReset(input: { id: string; note?: string }) {
  const [row] = await db
    .update(s.passwordResets)
    .set({ status: "rejected", note: input.note ?? null })
    .where(eq(s.passwordResets.id, input.id))
    .returning();
  if (!row) throw new AppError("That reset request no longer exists.", "NOT_FOUND");
  return { status: "rejected" as const };
}

/**
 * The user redeems the code and sets a new password. The hash is produced by
 * the caller (it owns bcrypt), so this function only validates and consumes.
 */
export async function consumePasswordReset(input: {
  email: string;
  code: string;
  applyNewPassword: (userId: string) => Promise<void>;
}) {
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim().toUpperCase();
  const [user] = await db.select().from(s.users).where(eq(s.users.email, email)).limit(1);
  if (!user) throw new AppError("That code is not valid.", "BAD_REQUEST");

  const [r] = await db
    .select()
    .from(s.passwordResets)
    .where(and(eq(s.passwordResets.userId, user.id), eq(s.passwordResets.status, "issued")))
    .orderBy(desc(s.passwordResets.issuedAt))
    .limit(1);
  if (!r || !r.code) throw new AppError("No reset code has been issued for that account.", "BAD_REQUEST");
  if (r.expiresAt && r.expiresAt.getTime() < Date.now()) {
    throw new AppError("That code has expired — ask the administrator for a new one.", "BAD_REQUEST");
  }
  // Cap wrong guesses on a single issued code. The code is 8 characters from a
  // 32-symbol alphabet, so brute force is already impractical; this stops a
  // single request being hammered and invalidates it once the cap is passed.
  if (r.failCount >= RESET_MAX_ATTEMPTS) {
    throw new AppError(
      "Too many incorrect codes for this request — ask the administrator for a new one.",
      "TOO_MANY_REQUESTS",
    );
  }
  if (r.code !== code) {
    const next = r.failCount + 1;
    await db
      .update(s.passwordResets)
      .set({ failCount: next, ...(next >= RESET_MAX_ATTEMPTS ? { status: "rejected" as const } : {}) })
      .where(eq(s.passwordResets.id, r.id));
    throw new AppError("That code is not valid.", "BAD_REQUEST");
  }

  await input.applyNewPassword(user.id);

  await db
    .update(s.passwordResets)
    .set({ status: "used", usedAt: new Date() })
    .where(eq(s.passwordResets.id, r.id));

  // A password reset must kill every session the account already holds. A
  // stolen cookie would otherwise survive the very change meant to lock the
  // thief out. The caller mints a fresh cookie for the person who just reset.
  await revokeAllSessions(user.id);

  return { ok: true as const };
}

// ── login brute-force protection ─────────────────────────────────────────────
// A failed login is counted per (email, ip) pair. Past the limit the pair is
// locked for a cooldown, and further attempts are refused before the password
// is compared. A successful login clears the pair. The email dimension stops an
// attacker hammering one account from many IPs; the ip dimension stops one
// source spraying many accounts. Both are checked, so neither alone is enough
// to get round it.

/** Failures allowed before a lockout, and how long the lockout lasts. */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000; // 15 minutes
/** A failure older than this no longer counts toward the limit. */
export const LOGIN_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * Throws TOO_MANY_REQUESTS if this (email, ip) pair is currently locked out.
 * Called BEFORE the password is compared, so a locked account cannot be probed.
 *
 * The lock is keyed on the PAIR, matching `recordLoginFailure`. It used to match
 * on email OR ip, which let anyone lock a victim out of their own account by
 * failing five times against the victim's address from any machine — a denial
 * of service against a person who did nothing. A failure only counts against
 * the address it came from.
 */
export async function assertLoginAllowed(email: string, ip: string): Promise<void> {
  const e = email.trim().toLowerCase();
  const now = Date.now();
  const rows = await db
    .select()
    .from(s.authAttempts)
    .where(and(eq(s.authAttempts.email, e), eq(s.authAttempts.ip, ip)));
  for (const r of rows) {
    if (r.lockedUntil && r.lockedUntil.getTime() > now) {
      const mins = Math.max(1, Math.ceil((r.lockedUntil.getTime() - now) / 60000));
      throw new AppError(
        `Too many failed sign-in attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`,
        "TOO_MANY_REQUESTS",
      );
    }
  }
}

/**
 * Records a failed login for this (email, ip) pair and locks it once the limit
 * is passed. Prunes a stale row first so an old failure does not count forever.
 */
export async function recordLoginFailure(email: string, ip: string): Promise<void> {
  const e = email.trim().toLowerCase();
  const now = new Date();
  const windowStart = new Date(now.getTime() - LOGIN_WINDOW_MS);

  await db
    .delete(s.authAttempts)
    .where(
      and(
        eq(s.authAttempts.email, e),
        eq(s.authAttempts.ip, ip),
        sql`${s.authAttempts.lastFailedAt} < ${windowStart}`,
      ),
    );

  const [existing] = await db
    .select()
    .from(s.authAttempts)
    .where(and(eq(s.authAttempts.email, e), eq(s.authAttempts.ip, ip)))
    .limit(1);

  if (!existing) {
    await db.insert(s.authAttempts).values({ email: e, ip, failCount: 1, lastFailedAt: now });
    return;
  }

  const nextCount = existing.failCount + 1;
  const lockedUntil =
    nextCount >= LOGIN_MAX_FAILURES ? new Date(now.getTime() + LOGIN_LOCK_MS) : existing.lockedUntil;
  await db
    .update(s.authAttempts)
    .set({ failCount: nextCount, lockedUntil, lastFailedAt: now })
    .where(eq(s.authAttempts.id, existing.id));
}

/** Clears the failure record for this (email, ip) pair after a successful login. */
export async function clearLoginFailures(email: string, ip: string): Promise<void> {
  const e = email.trim().toLowerCase();
  await db.delete(s.authAttempts).where(and(eq(s.authAttempts.email, e), eq(s.authAttempts.ip, ip)));
}

// ─────────────────────────────────────────────────────────────────────────────
// Member Photo ID cards
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A card number: `GCC-ID-<country>-<5 digits>-<5 digits>`.
 *
 * Built from the same shape as a wallet ID so a card reads as the scheme's own
 * document, but it is a separate number — see the `idCards` table comment for
 * why a card must be re-issuable without touching the wallet.
 */
function buildCardNumber(countryCode: string): string {
  return `GCC-ID-${(countryCode || "IN").toUpperCase()}-${random5()}-${random5()}`;
}

/** Every issued card, newest first, with the member it belongs to. */
export async function listIdCards() {
  const rows = await db
    .select({
      id: s.idCards.id,
      userId: s.idCards.userId,
      cardNumber: s.idCards.cardNumber,
      photoKey: s.idCards.photoKey,
      photoUpdatedAt: s.idCards.photoUpdatedAt,
      printedName: s.idCards.printedName,
      designation: s.idCards.designation,
      status: s.idCards.status,
      issuedAt: s.idCards.issuedAt,
      expiresAt: s.idCards.expiresAt,
      revision: s.idCards.revision,
      fatherName: s.idCards.fatherName,
      age: s.idCards.age,
      sex: s.idCards.sex,
      bloodGroup: s.idCards.bloodGroup,
      address: s.idCards.address,
      city: s.idCards.city,
      state: s.idCards.state,
      cardCountryCode: s.idCards.countryCode,
      email: s.profiles.email,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
      mobile: s.profiles.mobile,
      profileAge: s.profiles.age,
      profileGender: s.profiles.gender,
      profileBloodGroup: s.profiles.bloodGroup,
      profileAddress: s.profiles.address,
      profileCity: s.profiles.city,
      profileState: s.profiles.state,
    })
    .from(s.idCards)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.idCards.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.idCards.userId))
    .orderBy(desc(s.idCards.issuedAt))
    .limit(500);

  return rows.map(({ profileAge, profileGender, profileBloodGroup, profileAddress, profileCity, profileState, ...r }) => ({
    ...r,
    age: r.age ?? profileAge ?? null,
    sex: r.sex || profileGender || null,
    bloodGroup: r.bloodGroup || profileBloodGroup || null,
    address: r.address || profileAddress || null,
    city: r.city || profileCity || null,
    state: r.state || profileState || null,
  }));
}

/** One card by its row id, with the member's details for the printed card. */
export async function getIdCard(id: string) {
  const [row] = await db
    .select({
      id: s.idCards.id,
      userId: s.idCards.userId,
      cardNumber: s.idCards.cardNumber,
      photoKey: s.idCards.photoKey,
      photoUpdatedAt: s.idCards.photoUpdatedAt,
      printedName: s.idCards.printedName,
      designation: s.idCards.designation,
      status: s.idCards.status,
      issuedAt: s.idCards.issuedAt,
      expiresAt: s.idCards.expiresAt,
      revision: s.idCards.revision,
      fatherName: s.idCards.fatherName,
      age: s.idCards.age,
      sex: s.idCards.sex,
      bloodGroup: s.idCards.bloodGroup,
      address: s.idCards.address,
      city: s.idCards.city,
      state: s.idCards.state,
      cardCountryCode: s.idCards.countryCode,
      email: s.profiles.email,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
      mobile: s.profiles.mobile,
      occupation: s.profiles.occupation,
      profileAge: s.profiles.age,
      profileGender: s.profiles.gender,
      profileBloodGroup: s.profiles.bloodGroup,
      profileAddress: s.profiles.address,
      profileCity: s.profiles.city,
      profileState: s.profiles.state,
    })
    .from(s.idCards)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.idCards.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.idCards.userId))
    .where(eq(s.idCards.id, id))
    .limit(1);
  if (!row) return null;
  const { profileAge, profileGender, profileBloodGroup, profileAddress, profileCity, profileState, ...rest } = row;
  return {
    ...rest,
    age: rest.age ?? profileAge ?? null,
    sex: rest.sex || profileGender || null,
    bloodGroup: rest.bloodGroup || profileBloodGroup || null,
    address: rest.address || profileAddress || null,
    city: rest.city || profileCity || null,
    state: rest.state || profileState || null,
  };
}

/**
 * The public verification lookup: a card number in, a verdict out.
 *
 * Deliberately narrow. A stranger scanning a card's QR code learns whether the
 * card is genuine and, if so, the name and member number printed on it — the
 * same facts already visible on the card in their hand. It returns NO email, NO
 * mobile, NO address and NO balance: a verification page that leaks the holder's
 * contact details is a worse privacy hole than the forgery it prevents.
 */
export async function verifyIdCard(cardNumber: string) {
  const [row] = await db
    .select({
      cardNumber: s.idCards.cardNumber,
      printedName: s.idCards.printedName,
      designation: s.idCards.designation,
      status: s.idCards.status,
      issuedAt: s.idCards.issuedAt,
      expiresAt: s.idCards.expiresAt,
      photoUpdatedAt: s.idCards.photoUpdatedAt,
      revision: s.idCards.revision,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
    })
    .from(s.idCards)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.idCards.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.idCards.userId))
    .where(eq(s.idCards.cardNumber, cardNumber.trim().toUpperCase()))
    .limit(1);
  return row ?? null;
}

/**
 * A member's OWN card, for the member-facing page.
 *
 * Scoped by `userId` and nothing else: the caller passes `ctx.user.id`, so a
 * member can only ever read the card issued to them. It returns the same fields
 * the printed card needs, plus the member's own wallet and country so the page
 * can render the card without a second lookup.
 */
export async function getMyIdCard(userId: string) {
  const [row] = await db
    .select({
      id: s.idCards.id,
      cardNumber: s.idCards.cardNumber,
      photoKey: s.idCards.photoKey,
      photoUpdatedAt: s.idCards.photoUpdatedAt,
      printedName: s.idCards.printedName,
      designation: s.idCards.designation,
      status: s.idCards.status,
      issuedAt: s.idCards.issuedAt,
      expiresAt: s.idCards.expiresAt,
      revision: s.idCards.revision,
      fatherName: s.idCards.fatherName,
      age: s.idCards.age,
      sex: s.idCards.sex,
      bloodGroup: s.idCards.bloodGroup,
      address: s.idCards.address,
      city: s.idCards.city,
      state: s.idCards.state,
      cardCountryCode: s.idCards.countryCode,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
      profileAge: s.profiles.age,
      profileGender: s.profiles.gender,
      profileBloodGroup: s.profiles.bloodGroup,
      profileAddress: s.profiles.address,
      profileCity: s.profiles.city,
      profileState: s.profiles.state,
    })
    .from(s.idCards)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.idCards.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.idCards.userId))
    .where(eq(s.idCards.userId, userId))
    .limit(1);
  if (!row) return null;
  const { profileAge, profileGender, profileBloodGroup, profileAddress, profileCity, profileState, ...rest } = row;
  return {
    ...rest,
    age: rest.age ?? profileAge ?? null,
    sex: rest.sex || profileGender || null,
    bloodGroup: rest.bloodGroup || profileBloodGroup || null,
    address: rest.address || profileAddress || null,
    city: rest.city || profileCity || null,
    state: rest.state || profileState || null,
  };
}

/**
 * Issue (or re-issue) a member's card.
 *
 * One row per member, so this is an upsert on `userId`: a second issue keeps the
 * card number and bumps `revision`, which is what makes a reprint traceable. The
 * card number is only generated the first time — a re-issue must not silently
 * invalidate a card already in the member's hand.
 */
export async function issueIdCard(input: {
  userId: string;
  printedName: string;
  designation?: string | null;
  photoKey?: string | null;
  fatherName?: string | null;
  age?: number | null;
  sex?: string | null;
  bloodGroup?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  countryCode?: string | null;
  issuedBy: string;
}) {
  const [profile] = await db
    .select({
      countryCode: s.profiles.countryCode,
      age: s.profiles.age,
      gender: s.profiles.gender,
      address: s.profiles.address,
      city: s.profiles.city,
      state: s.profiles.state,
      bloodGroup: s.profiles.bloodGroup,
      photoKey: s.profiles.photoKey,
      photoUpdatedAt: s.profiles.photoUpdatedAt,
    })
    .from(s.profiles)
    .where(eq(s.profiles.userId, input.userId))
    .limit(1);
  if (!profile) throw new AppError("That member has no registration record yet.", "NOT_FOUND");

  // The personal details are prefilled from the registration record where it has
  // them, and an explicit value from the form always wins. `fatherName` is not on
  // the registration record, so it comes only from the form — a card with no
  // value prints a dash rather than a guess. `bloodGroup` and the photograph ARE
  // on the record now, so a member who gave them at registration does not have
  // to give them a second time to have a card.
  const details = {
    fatherName: input.fatherName ?? null,
    age: input.age ?? profile.age ?? null,
    sex: input.sex ?? profile.gender ?? null,
    bloodGroup: input.bloodGroup ?? profile.bloodGroup ?? null,
    address: input.address ?? profile.address ?? null,
    city: input.city ?? profile.city ?? null,
    state: input.state ?? profile.state ?? null,
    countryCode: input.countryCode ?? profile.countryCode ?? null,
  };

  // Where the photograph comes from, and — just as important — WHEN it is from.
  // A photo the administrator uploads now is stamped now. A photo the member
  // uploaded at registration carries the date THEY uploaded it, because that is
  // when the picture was taken and it is what the five-year clock measures. Using
  // `new Date()` there would make a two-year-old photograph look brand new on
  // every reprint.
  const newPhoto = input.photoKey
    ? { photoKey: input.photoKey, photoUpdatedAt: new Date() }
    : null;
  const profilePhoto = profile.photoKey
    ? { photoKey: profile.photoKey, photoUpdatedAt: profile.photoUpdatedAt ?? null }
    : null;

  const [existing] = await db
    .select({ id: s.idCards.id, cardNumber: s.idCards.cardNumber, revision: s.idCards.revision })
    .from(s.idCards)
    .where(eq(s.idCards.userId, input.userId))
    .limit(1);

  if (existing) {
    const [card] = await db
      .select({ photoKey: s.idCards.photoKey })
      .from(s.idCards)
      .where(eq(s.idCards.id, existing.id))
      .limit(1);
    // Priority: a photo uploaded for THIS issue, then the one already on the
    // card (unchanged, clock included), then — only if the card has none — the
    // member's registration photograph.
    const photo = newPhoto ?? (card?.photoKey ? null : profilePhoto);
    // A photo ID card without a photograph is not a photo ID. The photograph is
    // compulsory on the registration record, so this only fires for a member
    // whose upload failed or who registered before the rule — and it says what to
    // do rather than issuing a card that prints a dash.
    if (!newPhoto && !card?.photoKey && !profilePhoto) {
      throw new AppError(
        "This member has no photograph on file, so a photo ID card cannot be issued. Ask them to add one in Settings, or upload one here.",
        "BAD_REQUEST",
      );
    }
    const [row] = await db
      .update(s.idCards)
      .set({
        printedName: input.printedName,
        designation: input.designation ?? null,
        ...details,
        ...(photo ?? {}),
        status: "active",
        issuedBy: input.issuedBy,
        issuedAt: new Date(),
        // A re-issue is a renewal: the term starts again from today.
        expiresAt: idCardExpiry(new Date()),
        revision: existing.revision + 1,
      })
      .where(eq(s.idCards.id, existing.id))
      .returning();
    // A re-issue answers the member's open renewal request, if they made one.
    await closeOpenRenewal(input.userId, input.issuedBy);
    return row;
  }

  // The same rule as the re-issue path above: no photograph, no card.
  if (!newPhoto && !profilePhoto) {
    throw new AppError(
      "This member has no photograph on file, so a photo ID card cannot be issued. Ask them to add one in Settings, or upload one here.",
      "BAD_REQUEST",
    );
  }

  const [row] = await db
    .insert(s.idCards)
    .values({
      userId: input.userId,
      cardNumber: buildCardNumber(profile.countryCode),
      printedName: input.printedName,
      designation: input.designation ?? null,
      ...details,
      ...(newPhoto ?? profilePhoto ?? { photoKey: null, photoUpdatedAt: null }),
      issuedBy: input.issuedBy,
      expiresAt: idCardExpiry(new Date()),
    })
    .returning();
  return row;
}

/** Revoke a card. The row is kept, so a revoked number stays revoked. */
export async function revokeIdCard(id: string) {
  const [row] = await db
    .update(s.idCards)
    .set({ status: "revoked" })
    .where(eq(s.idCards.id, id))
    .returning();
  if (!row) throw new AppError("That card does not exist.", "NOT_FOUND");
  return row;
}

// ── Member renewal requests ──────────────────────────────────────────────────
//
// A member cannot issue a card — that is the administrator's act, and it is held
// by the approval gate. What a member CAN do is ask, and this is the ask. The
// request carries the reason and, when the photograph is what lapsed, the new
// photograph's key, so the administrator can re-issue without a second round
// trip.

/** The member's own open request, if they have one. */
export async function getMyIdCardRenewal(userId: string) {
  const [row] = await db
    .select()
    .from(s.idCardRenewalRequests)
    .where(
      and(
        eq(s.idCardRenewalRequests.userId, userId),
        eq(s.idCardRenewalRequests.status, "pending"),
      ),
    )
    .orderBy(desc(s.idCardRenewalRequests.createdAt))
    .limit(1);
  return row ?? null;
}

/**
 * A member asks for their card to be renewed.
 *
 * Refused when the member has no card (there is nothing to renew — the
 * administrator issues the first one) and when they already have an open
 * request (a second ask would just be a duplicate in the administrator's queue).
 */
export async function requestIdCardRenewal(input: {
  userId: string;
  reason: string;
  note?: string | null;
  photoKey?: string | null;
}) {
  const [card] = await db
    .select({ id: s.idCards.id })
    .from(s.idCards)
    .where(eq(s.idCards.userId, input.userId))
    .limit(1);
  if (!card) {
    throw new AppError(
      "You have no card to renew yet — the administrator issues your first card.",
      "NOT_FOUND",
    );
  }

  const open = await getMyIdCardRenewal(input.userId);
  if (open) throw new AppError("You already have a renewal request under review.", "CONFLICT");

  const [row] = await db
    .insert(s.idCardRenewalRequests)
    .values({
      userId: input.userId,
      reason: input.reason,
      note: input.note ?? null,
      photoKey: input.photoKey ?? null,
    })
    .returning();
  return row;
}

/** Every renewal request, newest first, with the member it belongs to. */
export async function listIdCardRenewals() {
  return db
    .select({
      id: s.idCardRenewalRequests.id,
      userId: s.idCardRenewalRequests.userId,
      reason: s.idCardRenewalRequests.reason,
      note: s.idCardRenewalRequests.note,
      photoKey: s.idCardRenewalRequests.photoKey,
      status: s.idCardRenewalRequests.status,
      decidedAt: s.idCardRenewalRequests.decidedAt,
      decisionNote: s.idCardRenewalRequests.decisionNote,
      createdAt: s.idCardRenewalRequests.createdAt,
      fullName: s.profiles.fullName,
      email: s.profiles.email,
      walletId: s.wallets.walletId,
      cardNumber: s.idCards.cardNumber,
      cardExpiresAt: s.idCards.expiresAt,
      cardPhotoUpdatedAt: s.idCards.photoUpdatedAt,
    })
    .from(s.idCardRenewalRequests)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.idCardRenewalRequests.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.idCardRenewalRequests.userId))
    .leftJoin(s.idCards, eq(s.idCards.userId, s.idCardRenewalRequests.userId))
    .orderBy(desc(s.idCardRenewalRequests.createdAt))
    .limit(300);
}

/**
 * Close a renewal request.
 *
 * `issued` is written by the issue path itself (see `issueIdCard`), so a card
 * that is re-issued closes the member's open request without the administrator
 * having to remember to. `declined` is the administrator's own decision and
 * carries a note.
 */
export async function resolveIdCardRenewal(input: {
  id: string;
  status: "issued" | "declined";
  decidedBy?: string | null;
  note?: string | null;
}) {
  const [row] = await db
    .update(s.idCardRenewalRequests)
    .set({
      status: input.status,
      decidedBy: input.decidedBy ?? null,
      decidedAt: new Date(),
      decisionNote: input.note ?? null,
    })
    .where(
      and(
        eq(s.idCardRenewalRequests.id, input.id),
        eq(s.idCardRenewalRequests.status, "pending"),
      ),
    )
    .returning();
  if (!row) throw new AppError("That request was already decided.", "CONFLICT");
  return row;
}

/** Close a member's open request when their card is issued or re-issued. */
async function closeOpenRenewal(userId: string, decidedBy: string) {
  await db
    .update(s.idCardRenewalRequests)
    .set({ status: "issued", decidedBy, decidedAt: new Date() })
    .where(
      and(
        eq(s.idCardRenewalRequests.userId, userId),
        eq(s.idCardRenewalRequests.status, "pending"),
      ),
    );
}