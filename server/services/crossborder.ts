// ──────────────────────────────────────────────────────────────────────────────
// AGENT-OWNED: cross-border payments.
//
// A cross-border payment is a transfer that leaves the coin system: the coins
// are converted into the destination country's own money and paid to a bank
// account, a post-office account, a UPI / Paytm / BHIM handle, or a crypto
// wallet — or, on the one rail that does not leave, to another GCC wallet.
//
// THE RULE THIS FILE KEEPS: a rate the user is shown is the rate they are
// charged. A quote is a ROW with an expiry, not a number recomputed at send
// time; the send reads that row, refuses it if it has expired, and copies its
// rate onto the transfer. Nothing here invents a rate: a currency with no rate
// on file cannot be quoted, and the caller is told so.
//
// AND: nothing claims a credit that did not happen. A currency the connected
// aggregator settles (INR) is paid through the gateway. Any other currency is
// converted, the coins are HELD, and the transfer stays `pending` until the
// platform owner records the bank reference that actually released it.
// ──────────────────────────────────────────────────────────────────────────────
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { atomic, db } from "../_core/db";
import * as s from "../../drizzle/schema";
import { AppError } from "../db";
import * as q from "../db";
import { convertGcc, currencyForCountry, payoutRailFor } from "./fx";
import { gatewayStatus as getGatewayStatus } from "./gateway";
import { wiseStatus } from "./wise";
import {
  COIN_USD,
  CROSS_BORDER_RAILS,
  combinedLimitDecision,
  crossBorderRail,
  limitDecision,
  railAvailableForCountry,
} from "../../shared/gcc";
import { refundDecision, refundReasonLabel } from "../../shared/crossborder-refund";
import { RAILS } from "../../shared/rails";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** How long a quote is honoured. Long enough to fill a form, short enough that
 *  a stale rate cannot be used hours later. */
const QUOTE_TTL_MS = 10 * 60 * 1000;

/** USDT is pegged to the US dollar, so one GCC is worth exactly COIN_USD USDT. */
const USDT_PER_GCC = COIN_USD;

/** The window a daily limit is measured over: a rolling 24 hours, not a calendar day. */
const DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Every rail's daily ceiling, keyed by rail.
 *
 * A rail with no row has no ceiling. The migration seeds a row for every rail so
 * that "no limit" is a deliberate choice rather than a missing row, but this
 * function still tolerates a missing one: it simply does not constrain that rail.
 */
export async function limits(): Promise<Record<string, number>> {
  const rows = await db.select().from(s.crossBorderLimits);
  const out: Record<string, number> = {};
  for (const r of rows) out[r.rail] = num(r.dailyLimitGcc);
  return out;
}

/** Sets one rail's daily ceiling. Zero or less removes the ceiling. */
export async function setLimit(input: { rail: string; dailyLimitGcc: number }) {
  const spec = crossBorderRail(input.rail);
  if (!spec) throw new AppError("Unknown payment rail.");
  const limit = round4(input.dailyLimitGcc);
  if (!Number.isFinite(limit) || limit < 0) throw new AppError("Enter a limit of zero or more.");

  await db
    .insert(s.crossBorderLimits)
    .values({ rail: input.rail, dailyLimitGcc: limit, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: s.crossBorderLimits.rail,
      set: { dailyLimitGcc: limit, updatedAt: new Date() },
    });
  return { rail: input.rail, dailyLimitGcc: limit };
}

/**
 * Every rail with its ceiling, for the admin console.
 *
 * Returns one row per rail in the canonical rail order, so a rail with no row in
 * the table still appears (with a null ceiling) rather than silently vanishing
 * from the panel. The account-wide ceiling is returned alongside, because the
 * two are set together and read together.
 */
export async function limitsOverview() {
  const all = await limits();
  const settings = await q.getSettings();
  return {
    accountCap: num(settings.crossBorderDailyCap),
    rails: CROSS_BORDER_RAILS.map((r) => ({
      rail: r.value,
      label: r.label,
      crossBorder: r.crossBorder,
      dailyLimitGcc: all[r.value] ?? null,
    })),
  };
}

/** Sets the account-wide cross-border ceiling across every rail. Zero removes it. */
export async function setAccountCap(dailyCapGcc: number) {
  const cap = round4(dailyCapGcc);
  if (!Number.isFinite(cap) || cap < 0) throw new AppError("Enter a limit of zero or more.");
  await q.updateSettings({ crossBorderDailyCap: cap });
  return { accountCap: cap };
}

/**
 * How much one account has sent on each rail in the last 24 hours.
 *
 * Counts every transfer that is not `returned` — a pending payment has already
 * had its coins held, so it counts against the ceiling; a returned one gave the
 * coins back, so it does not. Measured on the GCC amount, excluding the fee.
 */
export async function usage(userId: string): Promise<Record<string, number>> {
  const since = new Date(Date.now() - DAILY_WINDOW_MS);
  const rows = await db
    .select({
      rail: s.transfers.rail,
      total: sql<string>`coalesce(sum(${s.transfers.amount}), 0)`,
    })
    .from(s.transfers)
    .where(
      and(
        eq(s.transfers.fromUserId, userId),
        sql`${s.transfers.rail} is not null`,
        sql`${s.transfers.status} <> 'returned'`,
        gte(s.transfers.createdAt, since),
      ),
    )
    .groupBy(s.transfers.rail);

  const out: Record<string, number> = {};
  for (const r of rows) if (r.rail) out[r.rail] = num(r.total);
  return out;
}

/**
 * How much one account has sent across EVERY cross-border rail together in the
 * last 24 hours. This is the account-wide figure the per-account ceiling is
 * measured against \u2014 the sum of the per-rail usage, so the two can never
 * disagree about what "sent today" means.
 */
export async function usageTotal(userId: string): Promise<number> {
  const perRail = await usage(userId);
  return round4(Object.values(perRail).reduce((a, n) => a + n, 0));
}

/**
 * The ceiling check, as one function so the quote and the send cannot disagree.
 *
 * Two ceilings are checked, and both must pass:
 *   - the per-rail ceiling, which stops one channel being drained;
 *   - the per-account ceiling across all rails, which stops an account spreading
 *     the same money over several rails to get round the per-rail one.
 *
 * Returns the numbers the caller needs to explain a refusal: each ceiling, what
 * has already gone today, and what is left. A ceiling of zero (or no row) means
 * no ceiling and never refuses. The arithmetic itself lives in `shared/gcc.ts`
 * as `limitDecision`, so it is tested without a database.
 */
export async function checkLimit(input: {
  userId: string;
  rail: string;
  gccAmount: number;
}): Promise<{
  rail: string;
  limit: number | null;
  used: number;
  remaining: number | null;
  allowed: boolean;
  /** The account-wide ceiling across every rail, checked alongside the rail one. */
  account: { limit: number | null; used: number; remaining: number | null; allowed: boolean };
}> {
  const all = await limits();
  const limit = all[input.rail] ?? null;
  const perRail = await usage(input.userId);
  const used = perRail[input.rail] ?? 0;

  const settings = await q.getSettings();
  const accountLimit = num(settings.crossBorderDailyCap);
  const accountUsed = round4(Object.values(perRail).reduce((a, n) => a + n, 0));

  const railDecision = limitDecision(limit, used, input.gccAmount);
  const accountDecision = limitDecision(accountLimit, accountUsed, input.gccAmount);
  const combined = combinedLimitDecision(railDecision, accountDecision);

  return {
    rail: input.rail,
    ...railDecision,
    allowed: combined.allowed,
    account: accountDecision,
  };
}

export type QuoteInput = {
  userId: string;
  rail: string;
  destCountry: string;
  gccAmount: number;
};

/**
 * Prices a cross-border payment and freezes the price.
 *
 * Returns the quote row plus what the form needs to explain it: the currency,
 * the rate, the local amount, and whether the connected gateway can settle that
 * currency itself or whether the platform owner has to send it by hand.
 */
export async function quote(input: QuoteInput) {
  const spec = crossBorderRail(input.rail);
  if (!spec) throw new AppError("Choose a payment rail.");

  const country = (input.destCountry || "").trim().toUpperCase().slice(0, 2);
  if (country.length !== 2) throw new AppError("Choose the destination country.");

  if (!railAvailableForCountry(input.rail, country)) {
    throw new AppError(`${spec.label} is not available for that country.`);
  }

  const gcc = round4(input.gccAmount);
  if (!(gcc > 0)) throw new AppError("Enter an amount greater than zero.");

  const settings = await q.getSettings();
  const fee = num(settings.transferFee);

  // The per-rail daily ceiling, so the form can show what is left before the
  // user commits. The send re-checks it — a quote can sit for ten minutes.
  const limit = await checkLimit({ userId: input.userId, rail: input.rail, gccAmount: gcc });

  // ── the one rail that does not leave the coin system ──────────────────────
  if (!spec.crossBorder) {
    return {
      id: null as string | null,
      rail: input.rail,
      destCountry: country,
      destCurrency: "GCC",
      gccAmount: gcc,
      fee,
      fxRate: 1,
      localAmount: gcc,
      settlement: "internal" as const,
      expiresAt: null as string | null,
      /** True when the gateway settles this currency itself. */
      automatic: true,
      /** False when no rate exists for the currency, so the form can say so. */
      priced: true,
      limit,
    };
  }

  // ── crypto: USDT, pegged to the dollar, so no rate row is needed ──────────
  if (input.rail === "crypto") {
    const localAmount = round4(gcc * USDT_PER_GCC);
    const [row] = await db
      .insert(s.crossBorderQuotes)
      .values({
        userId: input.userId,
        rail: input.rail,
        destCountry: country,
        destCurrency: "USDT",
        gccAmount: gcc,
        fee,
        fxRate: USDT_PER_GCC,
        localAmount,
        settlement: "manual_fx",
        expiresAt: new Date(Date.now() + QUOTE_TTL_MS),
      })
      .returning();
    return {
      id: row.id,
      rail: input.rail,
      destCountry: country,
      destCurrency: "USDT",
      gccAmount: gcc,
      fee,
      fxRate: USDT_PER_GCC,
      localAmount,
      settlement: "manual_fx" as const,
      expiresAt: row.expiresAt.toISOString(),
      automatic: false,
      priced: true,
      limit,
    };
  }

  // ── fiat: the destination country's currency, at the rate on file ─────────
  const currency = currencyForCountry(country);
  if (!currency) {
    throw new AppError(
      `The destination country (${country}) is not in the country list, so its currency is unknown.`,
    );
  }

  const conv = await convertGcc(gcc, currency);
  if (!conv) {
    // No rate on file. Say so — never invent one.
    return {
      id: null as string | null,
      rail: input.rail,
      destCountry: country,
      destCurrency: currency,
      gccAmount: gcc,
      fee,
      fxRate: null as number | null,
      localAmount: null as number | null,
      settlement: payoutRailFor(currency),
      expiresAt: null as string | null,
      automatic: payoutRailFor(currency) === "gateway",
      priced: false,
      limit,
    };
  }

  const settlement = payoutRailFor(currency);
  const [row] = await db
    .insert(s.crossBorderQuotes)
    .values({
      userId: input.userId,
      rail: input.rail,
      destCountry: country,
      destCurrency: currency,
      gccAmount: gcc,
      fee,
      fxRate: conv.rate,
      localAmount: conv.amount,
      settlement,
      expiresAt: new Date(Date.now() + QUOTE_TTL_MS),
    })
    .returning();

  return {
    id: row.id,
    rail: input.rail,
    destCountry: country,
    destCurrency: currency,
    gccAmount: gcc,
    fee,
    fxRate: conv.rate,
    localAmount: conv.amount,
    settlement,
    expiresAt: row.expiresAt.toISOString(),
    automatic: settlement === "gateway",
    priced: true,
    limit,
  };
}

export type SendInput = {
  userId: string;
  email: string;
  quoteId: string;
  /** The beneficiary address on the chosen rail. */
  destAddress: string;
  holderName?: string;
  bankName?: string;
  /** Crypto network (trc20 / erc20 / bep20 / polygon). */
  network?: string;
  note?: string;
};

/**
 * Sends a cross-border payment against a frozen quote.
 *
 * The coins are held first (balance → reserved) in one guarded statement, so a
 * concurrent debit cannot overdraw. Then:
 *   - an INR destination is paid through the connected gateway; a refusal
 *     releases the hold and the coins come back;
 *   - any other currency is converted and left `pending` for the platform owner
 *     to settle from their own bank — the app records the exact local amount and
 *     never claims a credit that did not happen.
 */
export async function send(input: SendInput) {
  const [quoteRow] = await db
    .select()
    .from(s.crossBorderQuotes)
    .where(and(eq(s.crossBorderQuotes.id, input.quoteId), eq(s.crossBorderQuotes.userId, input.userId)))
    .limit(1);
  if (!quoteRow) throw new AppError("That quote was not found — get a fresh one.", "NOT_FOUND");
  if (quoteRow.usedAt) throw new AppError("That quote has already been used. Get a fresh one.", "CONFLICT");
  if (quoteRow.expiresAt.getTime() < Date.now()) {
    throw new AppError("That quote has expired. Get a fresh one so the rate is current.", "CONFLICT");
  }

  const spec = crossBorderRail(quoteRow.rail);
  if (!spec) throw new AppError("Unknown payment rail.");

  const address = (input.destAddress || "").trim();
  if (address.length < 3) throw new AppError("Enter the destination address for this rail.");

  const gcc = num(quoteRow.gccAmount);
  const fee = num(quoteRow.fee);
  const total = round4(gcc + fee);

  // The per-rail daily ceiling, re-checked here rather than trusted from the
  // quote: a quote can sit for ten minutes while other payments go through, so
  // the only moment the ceiling can be enforced honestly is the moment of send.
  const limit = await checkLimit({ userId: input.userId, rail: quoteRow.rail, gccAmount: gcc });
  if (!limit.allowed) {
    // Say which ceiling was hit. The per-rail one and the account-wide one are
    // different problems and the user can act on them differently.
    if (!limit.account.allowed) {
      throw new AppError(
        `This would take you past your daily cross-border limit of ${limit.account.limit?.toFixed(2)} GCC across all rails \u2014 ${limit.account.remaining?.toFixed(2)} GCC is left today. Try a smaller amount, or wait for the 24-hour window to roll.`,
        "CONFLICT",
      );
    }
    throw new AppError(
      `This would take you past the daily limit for ${spec.label} \u2014 ${limit.remaining?.toFixed(2)} GCC of your ${limit.limit?.toFixed(2)} GCC daily allowance is left. Try a smaller amount or another rail.`,
      "CONFLICT",
    );
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");
  if (w.status !== "active") throw new AppError("This wallet is not active.");
  if (num(w.balance) < total) {
    throw new AppError(
      `Insufficient balance — you need ${total.toFixed(2)} GCC including the ${fee.toFixed(2)} GCC fee.`,
    );
  }

  // ── the internal rail: a plain wallet-to-wallet send, no conversion ───────
  if (!spec.crossBorder) {
    const res = await q.createTransfer({
      userId: input.userId,
      toWalletId: address,
      amount: gcc,
      channel: "wallet",
      note: input.note ?? "Cross-border send to a GCC wallet",
    });
    return {
      transferId: res.transferId,
      status: res.status,
      settlement: "internal" as const,
      local: { currency: "GCC", amount: gcc, rate: 1 },
      automatic: true,
    };
  }

  const currency = quoteRow.destCurrency;
  const localAmount = num(quoteRow.localAmount);
  const rate = num(quoteRow.fxRate);
  const rawSettlement = quoteRow.settlement as "gateway" | "wise" | "manual_fx";
  // If a quote was frozen before payout credentials were removed/unconfigured,
  // queue it honestly for manual bank settlement instead of failing and rolling back.
  const settlement: "gateway" | "wise" | "manual_fx" =
    rawSettlement === "gateway" && !getGatewayStatus().canPayout
      ? "manual_fx"
      : rawSettlement === "wise" && !wiseStatus().canPayout
        ? "manual_fx"
        : rawSettlement;

  // 1. hold the coins — guarded on the balance we read
  const afterHold = round4(num(w.balance) - total);
  const held = await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} - ${total}`,
        reserved: sql`${s.wallets.reserved} + ${gcc}`,
      })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
  ]);
  const heldRows = held[0] as unknown as unknown[];
  if (!Array.isArray(heldRows) || heldRows.length === 0) {
    throw new AppError("Your balance changed while sending — please retry.");
  }

  // 2. the payout leg: the domestic gateway for INR, Wise for every other currency
  let gatewayRef: string | null = null;
  let gatewayStatus = "queued";
  if (settlement === "wise") {
    const { createWisePayout, WiseError } = await import("./wise");
    const reference = `GCC-XB-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)
      .toString()
      .padStart(4, "0")}`;
    try {
      const payout = await createWisePayout({
        referenceId: reference,
        gccAmount: gcc,
        targetCurrency: currency,
        holderName: input.holderName || "GCC beneficiary",
        email: input.email,
        accountNumber: address,
        swiftCode: input.bankName || null,
        countryCode: quoteRow.destCountry,
        narration: `GCC ${gcc.toFixed(2)}`,
      });
      gatewayRef = payout.id;
      gatewayStatus = payout.status;
    } catch (e) {
      await atomic((d) => [
        d
          .update(s.wallets)
          .set({
            balance: sql`${s.wallets.balance} + ${total}`,
            reserved: sql`${s.wallets.reserved} - ${gcc}`,
          })
          .where(eq(s.wallets.userId, input.userId)),
      ]);
      const message = e instanceof WiseError ? e.message : "Wise refused the payment.";
      throw new AppError(`Cross-border payment failed \u2014 your balance was restored. ${message}`, "BAD_REQUEST");
    }
  }
  if (settlement === "gateway") {
    const { createPayout, GatewayError } = await import("./gateway");
    const reference = `GCC-XB-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)
      .toString()
      .padStart(4, "0")}`;
    try {
      const payout = await createPayout({
        referenceId: reference,
        amountMinor: Math.round(localAmount * 100),
        channel: quoteRow.rail,
        holderName: input.holderName || "GCC beneficiary",
        email: input.email,
        phone: "9999999999",
        accountNumber: spec.needs === "account" ? address : null,
        vpa: spec.needs === "vpa" ? address : null,
        narration: `GCC ${gcc.toFixed(2)}`,
      });
      gatewayRef = payout.id;
      gatewayStatus = payout.status;
    } catch (e) {
      // release the hold — the money never left
      await atomic((d) => [
        d
          .update(s.wallets)
          .set({
            balance: sql`${s.wallets.balance} + ${total}`,
            reserved: sql`${s.wallets.reserved} - ${gcc}`,
          })
          .where(eq(s.wallets.userId, input.userId)),
      ]);
      const message = e instanceof GatewayError ? e.message : "The gateway refused the payment.";
      throw new AppError(`Cross-border payment failed — your balance was restored. ${message}`, "BAD_REQUEST");
    }
  }

  // 3. record the transfer and the ledger rows
  const transferId = crypto.randomUUID();
  const note =
    settlement === "gateway" || settlement === "wise"
      ? `Cross-border to ${spec.label} · ${currency} ${localAmount.toFixed(2)}`
      : `Cross-border to ${spec.label} · ${currency} ${localAmount.toFixed(2)} — awaiting settlement`;

  await atomic((d) => [
    d.insert(s.transfers).values({
      id: transferId,
      fromUserId: input.userId,
      toWalletId: address,
      amount: gcc,
      fee,
      channel: quoteRow.rail,
      status: "pending",
      note: input.note ?? note,
      destCountry: quoteRow.destCountry,
      destCurrency: currency,
      localAmount,
      fxRate: rate,
      rail: quoteRow.rail,
      destAddress: address,
      settlement,
      gatewayRef,
    }),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "transfer_out",
      amount: -gcc,
      balanceAfter: afterHold,
      counterparty: `${spec.label} · ${quoteRow.destCountry}`,
      note,
      status: "pending",
    }),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "fee",
      amount: -fee,
      balanceAfter: afterHold,
      counterparty: "Admin deduction account",
      note: "Cross-border transfer fee",
    }),
    d
      .update(s.settings)
      .set({ deductionBalance: sql`${s.settings.deductionBalance} + ${fee}` })
      .where(eq(s.settings.id, "global")),
    d
      .update(s.crossBorderQuotes)
      .set({ usedAt: new Date() })
      .where(eq(s.crossBorderQuotes.id, quoteRow.id)),
  ]).catch(async (e) => {
    // The coins were already held in step 1. If recording the transfer fails,
    // release the hold — otherwise the coins sit in `reserved` with no transfer
    // row to ever settle or cancel them, and the consumer's money is gone.
    await atomic((d) => [
      d
        .update(s.wallets)
        .set({
          balance: sql`${s.wallets.balance} + ${total}`,
          reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
        })
        .where(eq(s.wallets.userId, input.userId)),
    ]);
    throw e;
  });

  return {
    transferId,
    status: "pending" as const,
    settlement,
    gatewayRef,
    gatewayStatus,
    local: { currency, amount: localAmount, rate },
    automatic: settlement === "gateway" || settlement === "wise",
  };
}

/** Every cross-border transfer this user has sent, newest first. */
export async function list(userId: string) {
  const rows = await db
    .select()
    .from(s.transfers)
    .where(and(eq(s.transfers.fromUserId, userId), sql`${s.transfers.rail} is not null`))
    .orderBy(desc(s.transfers.createdAt))
    .limit(100);
  return rows;
}

/**
 * Cancels a cross-border transfer that has not been settled yet, returning the
 * held coins. A transfer the gateway has already paid cannot be cancelled here —
 * that is a complaint, not a cancel.
 */
export async function cancel(input: { userId: string; transferId: string }) {
  const [t] = await db
    .select()
    .from(s.transfers)
    .where(and(eq(s.transfers.id, input.transferId), eq(s.transfers.fromUserId, input.userId)))
    .limit(1);
  if (!t) throw new AppError("No such transfer.", "NOT_FOUND");
  if (!t.rail) throw new AppError("That is not a cross-border transfer.", "CONFLICT");
  if (t.status !== "pending") {
    throw new AppError("Only a pending transfer can be cancelled.", "CONFLICT");
  }
  if (t.settlement === "gateway" || t.settlement === "wise") {
    throw new AppError(
      "This payment was already handed to the payment provider, so it cannot be cancelled here. File a complaint from your ledger if it does not arrive.",
      "CONFLICT",
    );
  }

  const gcc = num(t.amount);
  const fee = num(t.fee);
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");

  const after = round4(num(w.balance) + gcc + fee);
  await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} + ${gcc + fee}`,
        reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
      })
      .where(eq(s.wallets.userId, input.userId)),
    d.update(s.transfers).set({ status: "returned" }).where(eq(s.transfers.id, t.id)),
    d.insert(s.ledger).values({
      userId: input.userId,
      kind: "refund",
      amount: gcc + fee,
      balanceAfter: after,
      counterparty: "Cross-border transfer cancelled",
      note: `Cancelled ${t.destCurrency ?? ""} ${num(t.localAmount).toFixed(2)} transfer`,
    }),
  ]);

  return { status: "returned" as const, refunded: round4(gcc + fee) };
}

/**
 * Marks a manual cross-border transfer as actually paid, after the platform
 * owner has sent the local money from their own bank. This is the only thing
 * that releases the hold on a non-INR transfer — nothing marks it paid on its
 * own.
 */
export async function settleManual(input: {
  transferId: string;
  bankReference?: string;
  failed?: boolean;
  reason?: string;
}) {
  const [t] = await db.select().from(s.transfers).where(eq(s.transfers.id, input.transferId)).limit(1);
  if (!t) throw new AppError("No such transfer.", "NOT_FOUND");
  if (!t.rail) throw new AppError("That is not a cross-border transfer.", "CONFLICT");
  if (t.status !== "pending") return { status: t.status, changed: false };

  const gcc = num(t.amount);
  const fee = num(t.fee);

  if (input.failed) {
    const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, t.fromUserId)).limit(1);
    const after = round4(num(w?.balance) + gcc + fee);
    await atomic((d) => [
      d
        .update(s.wallets)
        .set({
          balance: sql`${s.wallets.balance} + ${gcc + fee}`,
          reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
        })
        .where(eq(s.wallets.userId, t.fromUserId)),
      d.update(s.transfers).set({ status: "returned" }).where(eq(s.transfers.id, t.id)),
      d.insert(s.ledger).values({
        userId: t.fromUserId,
        kind: "refund",
        amount: gcc + fee,
        balanceAfter: after,
        counterparty: "Cross-border transfer failed",
        note: input.reason ?? "The payout could not be completed — coins returned",
      }),
    ]);
    return { status: "returned" as const, changed: true };
  }

  await atomic((d) => [
    d
      .update(s.transfers)
      .set({ status: "completed", settledAt: new Date(), bankReference: input.bankReference ?? null })
      .where(eq(s.transfers.id, t.id)),
    d
      .update(s.wallets)
      .set({ reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)` })
      .where(eq(s.wallets.userId, t.fromUserId)),
  ]);
  return { status: "completed" as const, changed: true };
}

/**
 * Refunds every cross-border payment that did not complete.
 *
 * This is the rule from `shared/crossborder-refund.ts` carried out: a payment
 * that failed, whose rail is not activated, or that is still pending after 24
 * hours has its held coins put back in the member's balance — automatically,
 * with nobody having to ask.
 *
 * ── The double-refund guard ──────────────────────────────────────────────────
 * The status flip is a single guarded UPDATE (`WHERE id = ? AND status = ?`). A
 * second sweep, a concurrent tick, or a cancel racing the sweep matches ZERO
 * rows and does nothing. Only the caller that actually flipped the row goes on
 * to credit the wallet, so the coins can be returned exactly once however many
 * times this runs.
 *
 * `returned` is the status used, not a new one: it is the value the rest of the
 * app already understands ("these coins came back"), the daily-limit usage query
 * already excludes it so a refunded payment does not eat the member's ceiling,
 * and the consumer page already renders it. Nothing new has to learn it.
 */
export async function refundStaleCrossBorders(now: Date = new Date()) {
  // The rails the bank can actually settle on, and every rail the catalogue
  // knows about. Both are needed: a payment's `rail` is a SEND rail (`bank`,
  // `upi`, `crypto`), which is a different namespace from the catalogue
  // (`swift_gpi`, `sepa_instant`). "Not activated" can only be said about a
  // catalogue rail — see `refundDecision`.
  const liveRows = await db
    .select({ railId: s.paymentRails.railId })
    .from(s.paymentRails)
    .where(eq(s.paymentRails.status, "live"));
  const liveRailIds = new Set(liveRows.map((r) => r.railId));
  // Catalogue rails, MINUS the send rails. `upi` is the one id that exists in
  // both namespaces, and a send on it must not be read as "the UPI connection is
  // not live" — the send rail's service is the gateway. Subtracting the send
  // rails makes the two namespaces disjoint, so the check can never misfire.
  const sendRailIds = new Set(CROSS_BORDER_RAILS.map((r) => r.value as string));
  const catalogueRailIds = new Set(RAILS.map((r) => r.id).filter((id) => !sendRailIds.has(id)));

  // Candidates: cross-border rows that could be holding coins. `completed` and
  // `returned` are excluded in SQL as well as in the rule — belt and braces, so
  // a bug in the rule cannot reach a settled payment.
  const rows = await db
    .select()
    .from(s.transfers)
    .where(
      and(
        sql`${s.transfers.rail} is not null`,
        sql`${s.transfers.status} in ('pending', 'failed')`,
      ),
    )
    .limit(500);

  const done: { transferId: string; reason: string; refunded: number }[] = [];

  for (const t of rows) {
    const decision = refundDecision(
      {
        status: t.status,
        settlement: t.settlement,
        rail: t.rail,
        createdAt: t.createdAt,
      },
      liveRailIds,
      now,
      catalogueRailIds,
    );
    if (!decision.refund) continue;

    const gcc = num(t.amount);
    const fee = num(t.fee);
    const total = round4(gcc + fee);
    const reason = decision.reason as string;

    // ── the guard: flip the status only if it is still what we read ──────────
    const flipped = await db
      .update(s.transfers)
      .set({
        status: "returned",
        note: `${t.note ?? "Cross-border payment"} — refunded automatically (${reason.replace(/_/g, " ")})`,
      })
      .where(and(eq(s.transfers.id, t.id), eq(s.transfers.status, t.status)))
      .returning({ id: s.transfers.id });

    // Somebody else moved it first (a cancel, a settlement, another sweep).
    if (flipped.length === 0) continue;

    const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, t.fromUserId)).limit(1);
    const after = round4(num(w?.balance) + total);

    await atomic((d) => [
      d
        .update(s.wallets)
        .set({
          balance: sql`${s.wallets.balance} + ${total}`,
          reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
        })
        .where(eq(s.wallets.userId, t.fromUserId)),
      d.insert(s.ledger).values({
        userId: t.fromUserId,
        kind: "refund",
        amount: total,
        balanceAfter: after,
        counterparty: `Cross-border refund · ${t.rail ?? "rail"}`,
        note: refundReasonLabel(decision.reason),
      }),
    ]);

    done.push({ transferId: t.id, reason, refunded: total });
  }

  return { scanned: rows.length, refunded: done.length, transfers: done };
}

/**
 * Every cross-border payment the refund sweep returned automatically, newest
 * first, for the admin console.
 *
 * The sweep is the only writer that stamps `refunded automatically` into the
 * note, so that marker is what separates an automatic refund from a member's own
 * cancel or an administrator's manual "Fail" — both of which also end at
 * `returned`, and neither of which belongs in this list. The reason is parsed
 * back out of the same note so the panel can say WHY each one came back.
 */
export async function listAutoRefunded(limit = 200) {
  const rows = await db
    .select({
      id: s.transfers.id,
      createdAt: s.transfers.createdAt,
      rail: s.transfers.rail,
      destCountry: s.transfers.destCountry,
      destCurrency: s.transfers.destCurrency,
      destAddress: s.transfers.destAddress,
      amount: s.transfers.amount,
      fee: s.transfers.fee,
      localAmount: s.transfers.localAmount,
      note: s.transfers.note,
      walletId: s.wallets.walletId,
      fullName: s.profiles.fullName,
    })
    .from(s.transfers)
    .leftJoin(s.wallets, eq(s.wallets.userId, s.transfers.fromUserId))
    .leftJoin(s.profiles, eq(s.profiles.userId, s.transfers.fromUserId))
    .where(
      and(
        sql`${s.transfers.rail} is not null`,
        eq(s.transfers.status, "returned"),
        sql`${s.transfers.note} like '%refunded automatically%'`,
      ),
    )
    .orderBy(desc(s.transfers.createdAt))
    .limit(limit);

  return rows.map((r) => {
    const m = /refunded automatically \(([^)]+)\)/.exec(r.note ?? "");
    return {
      ...r,
      refunded: round4(num(r.amount) + num(r.fee)),
      reason: m ? m[1] : "unknown",
    };
  });
}

/** Every cross-border transfer across all accounts, for the admin console. */
export async function listAll(limit = 200) {
  return db
    .select({
      id: s.transfers.id,
      createdAt: s.transfers.createdAt,
      fromUserId: s.transfers.fromUserId,
      rail: s.transfers.rail,
      destCountry: s.transfers.destCountry,
      destCurrency: s.transfers.destCurrency,
      destAddress: s.transfers.destAddress,
      amount: s.transfers.amount,
      fee: s.transfers.fee,
      localAmount: s.transfers.localAmount,
      fxRate: s.transfers.fxRate,
      settlement: s.transfers.settlement,
      status: s.transfers.status,
      bankReference: s.transfers.bankReference,
      note: s.transfers.note,
      walletId: s.wallets.walletId,
      fullName: s.profiles.fullName,
    })
    .from(s.transfers)
    .leftJoin(s.wallets, eq(s.wallets.userId, s.transfers.fromUserId))
    .leftJoin(s.profiles, eq(s.profiles.userId, s.transfers.fromUserId))
    .where(sql`${s.transfers.rail} is not null`)
    .orderBy(desc(s.transfers.createdAt))
    .limit(limit);
}
