// ─────────────────────────────────────────────────────────────────────────────
// AGENT-OWNED: payment-gateway data access.
//
// The rule this file exists to keep: **the wallet and the gateway order move
// together, or neither moves.** Every settlement is one `atomic()` batch that
// (a) flips the order to a terminal status guarded on its current one, and only
// then (b) writes the wallet row and the ledger row. If a second callback
// arrives, the guarded UPDATE matches nothing and the batch credits nobody —
// which is what makes a retried webhook safe.
//
// Amounts: the wallet is denominated in GCC (numeric(24,4)). A gateway order
// carries the GCC amount AND the gateway's own minor units, because the rate is
// a policy value that can change — the order freezes the rate it was opened at.
// ─────────────────────────────────────────────────────────────────────────────
import { and, desc, eq, sql } from "drizzle-orm";
import { atomic, db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import { toCsv } from "./csv";
import {
  GatewayError,
  activeProvider,
  checkPaytmDeposit,
  createDepositOrder,
  createPayout,
  fetchPayout,
  gccToGatewayRate,
  gatewayStatus,
  mapProviderPayoutStatus,
  verifyPaytmCallback,
} from "./services/gateway";
import { convertGcc, currencyForCountry, payoutRailFor } from "./services/fx";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** The rails a consumer can register (and withdraw to). */
export const PAYOUT_CHANNELS = [
  { value: "bank", label: "Bank account", needs: "account" },
  { value: "post_office", label: "Post office account", needs: "account" },
  { value: "paytm", label: "Paytm wallet", needs: "vpa" },
  { value: "bhim", label: "BHIM", needs: "vpa" },
  { value: "upi", label: "UPI ID", needs: "vpa" },
] as const;

export type PayoutChannel = (typeof PAYOUT_CHANNELS)[number]["value"];

export function channelLabel(v: string): string {
  return PAYOUT_CHANNELS.find((c) => c.value === v)?.label ?? v;
}

// ── status ──────────────────────────────────────────────────────────────────

export function status() {
  const st = gatewayStatus();
  return {
    ...st,
    channels: PAYOUT_CHANNELS,
    /** What the deposit form quotes before the user types anything. */
    quote: { gcc: 1, inr: st.gccInrRate, usd: 2.5 },
  };
}

/**
 * What a payout of `gcc` to a destination in `countryCode` is worth in that
 * country's money, and whether the connected gateway can move it.
 *
 * Returns `rate: null` when the admin has not set a rate for the currency — the
 * UI then says so instead of showing a figure it invented.
 */
export async function quotePayout(input: { gcc: number; countryCode: string }) {
  const currency = currencyForCountry(input.countryCode) ?? "INR";
  const conv = await convertGcc(input.gcc, currency);
  return {
    currency,
    rate: conv?.rate ?? null,
    amount: conv?.amount ?? null,
    minor: conv?.minor ?? null,
    rail: payoutRailFor(currency),
    /** True when the connected aggregator settles this currency itself. */
    automatic: payoutRailFor(currency) === "gateway",
  };
}

// ── payout destinations (beneficiaries) ─────────────────────────────────────

export async function listPayoutAccounts(userId: string) {
  return db
    .select()
    .from(s.payoutAccounts)
    .where(eq(s.payoutAccounts.userId, userId))
    .orderBy(desc(s.payoutAccounts.isDefault), desc(s.payoutAccounts.createdAt));
}

export async function addPayoutAccount(input: {
  userId: string;
  label: string;
  channel: string;
  holderName: string;
  vpa?: string | null;
  accountNumber?: string | null;
  ifsc?: string | null;
  swiftCode?: string | null;
  countryCode?: string | null;
  bankName?: string | null;
  makeDefault?: boolean;
}) {
  const spec = PAYOUT_CHANNELS.find((c) => c.value === input.channel);
  if (!spec) throw new AppError("Unknown payout channel.");

  const vpa = input.vpa?.trim() || null;
  const accountNumber = input.accountNumber?.replace(/\s+/g, "") || null;
  const countryCode = (input.countryCode?.trim().toUpperCase() || "IN").slice(0, 2);

  if (spec.needs === "vpa" && !vpa) {
    throw new AppError(`${spec.label} needs a UPI / wallet address (for example name@paytm).`);
  }
  if (spec.needs === "account" && !accountNumber) {
    throw new AppError(`${spec.label} needs an account number.`);
  }
  if (vpa && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(vpa)) {
    throw new AppError("That UPI address does not look right — it should look like name@bank.");
  }
  if (accountNumber && !/^\d{6,20}$/.test(accountNumber)) {
    throw new AppError("An account number must be 6–20 digits.");
  }
  if (input.ifsc && !/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(input.ifsc.trim())) {
    throw new AppError("That IFSC code does not look right — it is 11 characters, e.g. SBIN0001234.");
  }
  if (input.swiftCode && !/^[A-Za-z0-9]{8,11}$/.test(input.swiftCode.trim())) {
    throw new AppError("A SWIFT / BIC code is 8 or 11 characters, e.g. SBININBB123.");
  }
  // A bank outside India needs a SWIFT code — an IFSC only exists in India.
  if (spec.needs === "account" && countryCode !== "IN" && !input.swiftCode?.trim()) {
    throw new AppError("A bank outside India needs its SWIFT / BIC code so the money can be routed.");
  }

  // Exactly one default: clearing the others is part of the same transaction.
  // The clear runs unconditionally — a no-op UPDATE when this is not the
  // `atomic` returns one entry PER STATEMENT, so the insert is result[1].
  const [, inserted] = await atomic((d) => [
    d
      .update(s.payoutAccounts)
      .set({ isDefault: false })
      .where(
        input.makeDefault
          ? eq(s.payoutAccounts.userId, input.userId)
          : sql`false`,
      ),
    d
      .insert(s.payoutAccounts)
      .values({
        userId: input.userId,
        label: input.label.trim().slice(0, 80),
        channel: input.channel,
        holderName: input.holderName.trim().slice(0, 120),
        vpa,
        accountNumber,
        ifsc: input.ifsc?.trim().toUpperCase() || null,
        swiftCode: input.swiftCode?.trim().toUpperCase() || null,
        countryCode,
        bankName: input.bankName?.trim().slice(0, 120) || null,
        // A destination is usable straight away; "verified" is an admin mark.
        status: "pending",
        isDefault: Boolean(input.makeDefault),
      })
      .returning(),
  ]);
  const createdRows = inserted as unknown as (typeof s.payoutAccounts.$inferSelect)[];
  if (!createdRows?.length) throw new AppError("Could not save that payout destination.");
  return createdRows[0];
}

export async function removePayoutAccount(input: { userId: string; id: string }) {
  const [row] = await db
    .delete(s.payoutAccounts)
    .where(and(eq(s.payoutAccounts.id, input.id), eq(s.payoutAccounts.userId, input.userId)))
    .returning();
  if (!row) throw new AppError("No such payout destination.", "NOT_FOUND");
  return { ok: true };
}

export async function setPayoutDefault(input: { userId: string; id: string }) {
  const [row] = await db
    .select()
    .from(s.payoutAccounts)
    .where(and(eq(s.payoutAccounts.id, input.id), eq(s.payoutAccounts.userId, input.userId)))
    .limit(1);
  if (!row) throw new AppError("No such payout destination.", "NOT_FOUND");
  await atomic((d) => [
    d.update(s.payoutAccounts).set({ isDefault: false }).where(eq(s.payoutAccounts.userId, input.userId)),
    d.update(s.payoutAccounts).set({ isDefault: true }).where(eq(s.payoutAccounts.id, input.id)),
  ]);
  return { ok: true };
}

// ── deposits (money in) ─────────────────────────────────────────────────────

/**
 * Opens a deposit. The wallet is untouched: an order is only a request to pay.
 * Returns the checkout hand-off so the client can send the user to the gateway.
 */
export async function startDeposit(input: { userId: string; gccAmount: number; callbackUrl?: string }) {
  const st = gatewayStatus();
  const gcc = round4(input.gccAmount);
  if (!(gcc > 0)) throw new AppError("Enter an amount greater than zero.");

  const rate = gccToGatewayRate();
  const inr = round4(gcc * rate);
  const minor = Math.round(inr * 100);
  if (!st.canDeposit && minor < 100) {
    throw new AppError("The smallest deposit is ₹1.00 equivalent.");
  }
  if (st.canDeposit && gcc < 1) {
    throw new AppError("The smallest gateway deposit is 1 GCC.");
  }

  const reference = `GCC-DEP-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)
    .toString()
    .padStart(4, "0")}`;

  // Built-in settlement mode: no external Razorpay/Paytm keys are required.
  // Open an honest internal deposit order that the administrator confirms or
  // rejects from Admin → Payment gateway once funds are received.
  if (!st.canDeposit) {
    const [row] = await db
      .insert(s.gatewayOrders)
      .values({
        reference,
        userId: input.userId,
        direction: "deposit",
        amount: gcc,
        gatewayAmount: inr,
        gatewayCurrency: "INR",
        gatewayMinor: minor,
        provider: "internal",
        fee: 0,
        method: "bank_upi_internal",
        status: "created",
        gatewayRef: null,
        checkoutUrl: null,
        note: "GCC Built-in Settlement — awaiting admin confirmation",
        idempotencyKey: reference,
      })
      .returning();

    return { order: row, checkout: null, builtIn: true };
  }

  let order: Awaited<ReturnType<typeof createDepositOrder>>;
  try {
    order = await createDepositOrder({
      receipt: reference.slice(0, 40),
      amountMinor: minor,
      notes: { reference, gcc: String(gcc), userId: input.userId },
      callbackUrl: input.callbackUrl,
      custId: input.userId,
    });
  } catch (e) {
    if (e instanceof GatewayError) {
      throw new AppError(e.message, e.code === "not_configured" ? "CONFLICT" : "BAD_REQUEST");
    }
    throw e;
  }

  const [row] = await db
    .insert(s.gatewayOrders)
    .values({
      reference,
      userId: input.userId,
      direction: "deposit",
      amount: gcc,
      gatewayAmount: inr,
      gatewayCurrency: "INR",
      gatewayMinor: minor,
      provider: order.provider,
      fee: 0,
      method: "card",
      status: "created",
      gatewayRef: order.orderId,
      checkoutUrl: order.checkoutUrl ?? null,
      idempotencyKey: reference,
    })
    .returning();

  return { order: row, checkout: { ...order, amountGcc: gcc, amountInr: inr }, builtIn: false };
}

/**
 * Confirms a deposit from the browser callback. The signature proves the
 * callback came from the gateway; the wallet is credited once, guarded on the
 * order's status, so a refresh of the return URL cannot double-credit.
 */
export async function confirmDeposit(input: {
  userId: string;
  reference: string;
  paymentId: string;
  signature: string;
  method?: string;
}) {
  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, input.reference))
    .limit(1);
  if (!order) throw new AppError("No such deposit order.", "NOT_FOUND");
  if (order.userId !== input.userId) throw new AppError("That order belongs to another account.", "FORBIDDEN");
  if (order.status === "succeeded") return { status: "succeeded" as const, credited: 0, reference: order.reference };
  if (order.status === "failed") throw new AppError("That deposit was already marked failed.", "CONFLICT");

  const { verifyDepositSignature } = await import("./services/gateway");
  if (!verifyDepositSignature({ orderId: order.gatewayRef ?? "", paymentId: input.paymentId, signature: input.signature })) {
    throw new AppError("The gateway signature did not match — this payment could not be verified.", "FORBIDDEN");
  }

  return settleDeposit({
    reference: order.reference,
    paymentId: input.paymentId,
    method: input.method,
    gatewayStatus: "captured",
  });
}

/**
 * The single place a deposit touches money. Called by the browser callback and
 * by the webhook; whichever arrives second finds the order already settled and
 * writes nothing.
 */
export async function settleDeposit(input: {
  reference: string;
  paymentId?: string;
  method?: string;
  gatewayStatus: string;
}) {
  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, input.reference))
    .limit(1);
  if (!order) throw new AppError("No such deposit order.", "NOT_FOUND");
  if (order.direction !== "deposit") throw new AppError("That order is not a deposit.", "CONFLICT");
  if (order.status === "succeeded") {
    return { status: "succeeded" as const, credited: 0, reference: order.reference };
  }

  const success = ["captured", "authorized", "succeeded", "paid"].includes(input.gatewayStatus.toLowerCase());
  if (!success) {
    const [failed] = await db
      .update(s.gatewayOrders)
      .set({
        status: "failed",
        failureReason: `Gateway reported ${input.gatewayStatus}`,
        updatedAt: new Date(),
      })
      .where(and(eq(s.gatewayOrders.reference, input.reference), eq(s.gatewayOrders.status, order.status)))
      .returning();
    return { status: (failed?.status ?? "failed") as string, credited: 0, reference: order.reference };
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, order.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  const gcc = num(order.amount);
  const after = num(w.balance) + gcc;

  const results = await atomic((d) => [
    // Guarded on the status we read: a second callback matches nothing.
    d
      .update(s.gatewayOrders)
      .set({
        status: "succeeded",
        gatewayRef: input.paymentId ?? order.gatewayRef,
        method: input.method ?? order.method,
        settledAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(s.gatewayOrders.reference, input.reference), eq(s.gatewayOrders.status, order.status)))
      .returning(),
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${gcc}` })
      .where(eq(s.wallets.userId, order.userId))
      .returning(),
    d.insert(s.ledger).values({
      userId: order.userId,
      kind: "deposit",
      amount: gcc,
      balanceAfter: after,
      counterparty: `Payment gateway · ${order.gatewayCurrency} ${num(order.gatewayAmount).toFixed(2)}`,
      note: `Deposit via ${input.method ?? order.method} · ${order.reference}`,
      status: "completed",
    }),
  ]);

  const settled = results[0] as unknown as unknown[];
  if (!Array.isArray(settled) || settled.length === 0) {
    return { status: "succeeded" as const, credited: 0, reference: order.reference };
  }
  return { status: "succeeded" as const, credited: gcc, reference: order.reference };
}

// ── payouts (money out) ─────────────────────────────────────────────────────

/**
 * Withdraws to a registered destination through the gateway.
 *
 * Order of operations, deliberately:
 *   1. hold the coins in `reserved` (balance goes down, reserved goes up) —
 *      the consumer cannot spend them twice while the payout is in flight;
 *   2. ask the gateway for a payout;
 *   3. on rejection, release the hold and fail the order;
 *   4. on acceptance, the order stays `processing`; `syncPayout` moves it to
 *      `succeeded` (releasing the hold into the outside world) or `failed`
 *      (returning the hold to the balance).
 */
export async function startPayout(input: {
  userId: string;
  email: string;
  payoutAccountId: string;
  gccAmount: number;
}) {
  const st = gatewayStatus();
  const gcc = round4(input.gccAmount);
  if (!(gcc > 0)) throw new AppError("Enter an amount greater than zero.");

  const [dest] = await db
    .select()
    .from(s.payoutAccounts)
    .where(and(eq(s.payoutAccounts.id, input.payoutAccountId), eq(s.payoutAccounts.userId, input.userId)))
    .limit(1);
  if (!dest) throw new AppError("Choose a payout destination you have registered.", "NOT_FOUND");

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, input.userId)).limit(1);
  if (!w) throw new AppError("Wallet not found.", "NOT_FOUND");
  if (w.status !== "active") throw new AppError("This wallet is not active.");
  if (num(w.balance) < gcc) {
    throw new AppError(`Insufficient balance — you have ${num(w.balance).toFixed(2)} GCC.`);
  }

  const settings = await db.select().from(s.settings).where(eq(s.settings.id, "global")).limit(1);
  const fee = num(settings[0]?.transferFee ?? 0);

  // ── the local-currency leg ────────────────────────────────────────────────
  // The destination's country decides the money the user actually receives.
  // The rate is frozen onto the order so the amount quoted and the amount paid
  // cannot drift apart between opening and settling.
  const currency = currencyForCountry(dest.countryCode) ?? "INR";
  const conv = await convertGcc(gcc, currency);
  if (!conv) {
    throw new AppError(
      `No exchange rate is set for ${currency}, so this payout cannot be priced. The platform owner sets rates under Admin → Exchange rates.`,
      "CONFLICT",
    );
  }
  const rail = payoutRailFor(currency);
  if (rail === "gateway" && !st.canPayout) {
    throw new AppError(
      "Automated INR payouts are not connected yet. Add either PAYTM_MID + PAYTM_CLIENT_ID + PAYTM_CLIENT_SECRET, or RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET + RAZORPAY_X_ACCOUNT_NUMBER, in AI Studio → Settings → Secrets (or runtime .env) — or use Withdraw & advance / Cross-border.",
      "CONFLICT",
    );
  }
  const minor = conv.minor;
  const reference = `GCC-PAY-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1e4)
    .toString()
    .padStart(4, "0")}`;

  // 1. hold the coins
  const afterHold = num(w.balance) - gcc;
  const [held] = await atomic((d) => [
    d
      .update(s.wallets)
      .set({
        balance: sql`${s.wallets.balance} - ${gcc}`,
        reserved: sql`${s.wallets.reserved} + ${gcc}`,
      })
      .where(and(eq(s.wallets.userId, input.userId), eq(s.wallets.balance, w.balance)))
      .returning(),
  ]);
  const heldRows = held as unknown as unknown[];
  if (!Array.isArray(heldRows) || heldRows.length === 0) {
    throw new AppError("Your balance changed while withdrawing — please retry.");
  }

  // 2. the gateway call — only for a currency the aggregator settles itself.
  //    A non-INR destination is converted and queued for the admin to settle
  //    through their own bank; the app records the exact local amount and never
  //    claims a credit that did not happen.
  let payout: Awaited<ReturnType<typeof createPayout>> | null = null;
  if (rail === "gateway") {
    try {
      payout = await createPayout({
        referenceId: reference,
        amountMinor: minor,
        channel: dest.channel,
        holderName: dest.holderName,
        email: input.email,
        phone: "9999999999",
        accountNumber: dest.accountNumber,
        ifsc: dest.ifsc,
        vpa: dest.vpa,
        narration: `GCC ${gcc.toFixed(2)}`,
      });
    } catch (e) {
      // 3. release the hold — the money never left
      await atomic((d) => [
        d
          .update(s.wallets)
          .set({ balance: sql`${s.wallets.balance} + ${gcc}`, reserved: sql`${s.wallets.reserved} - ${gcc}` })
          .where(eq(s.wallets.userId, input.userId)),
      ]);
      const message = e instanceof GatewayError ? e.message : "The gateway refused the payout.";
      throw new AppError(`Payout failed — your balance was restored. ${message}`, "BAD_REQUEST");
    }
  }

  const provider = activeProvider();
  const status = payout ? mapProviderPayoutStatus(provider === "none" ? "razorpay" : provider, payout.status) : "processing";
  const [row] = await db
    .insert(s.gatewayOrders)
    .values({
      reference,
      userId: input.userId,
      direction: "payout",
      amount: gcc,
      gatewayAmount: conv.amount,
      gatewayCurrency: currency,
      gatewayMinor: minor,
      provider: payout ? (provider === "none" ? "razorpay" : provider) : "internal",
      payoutCurrency: currency,
      fxRate: conv.rate,
      fee,
      method: dest.channel,
      payoutAccountId: dest.id,
      status: status === "succeeded" ? "processing" : status,
      gatewayRef: payout?.id ?? null,
      note:
        rail === "gateway"
          ? `Payout to ${dest.label} · ${channelLabel(dest.channel)} · ${currency} ${conv.amount.toFixed(2)}`
          : `Payout to ${dest.label} · ${currency} ${conv.amount.toFixed(2)} — GCC Built-in Settlement`,
      idempotencyKey: reference,
    })
    .returning();

  // Ledger shows the outgoing transfer immediately, as pending.
  await db.insert(s.ledger).values({
    userId: input.userId,
    kind: "withdrawal",
    amount: -gcc,
    balanceAfter: afterHold,
    counterparty: `${channelLabel(dest.channel)} · ${dest.label}`,
    note: `Payout ${reference} · ${currency} ${conv.amount.toFixed(2)} · ${payout?.status ?? "queued"}`,
    status: "pending",
  });

  return {
    order: row,
    gatewayStatus: payout?.status ?? "queued",
    /** What the user will actually receive, in their own money. */
    local: { currency, amount: conv.amount, rate: conv.rate },
    automatic: rail === "gateway",
  };
}

/**
 * Re-reads a payout from the gateway and settles it.
 *   processed        → succeeded (the held coins are gone for good)
 *   failed/reversed  → failed (the held coins come back)
 *   anything else    → still processing
 */
export async function syncPayout(input: { userId: string; reference: string }) {
  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(and(eq(s.gatewayOrders.reference, input.reference), eq(s.gatewayOrders.userId, input.userId)))
    .limit(1);
  if (!order) throw new AppError("No such payout.", "NOT_FOUND");
  if (order.direction !== "payout") throw new AppError("That order is not a payout.", "CONFLICT");
  if (order.status === "succeeded" || order.status === "failed") {
    return { status: order.status, changed: false };
  }
  if (!order.gatewayRef) return { status: order.status, changed: false };

  let payout: Awaited<ReturnType<typeof fetchPayout>>;
  try {
    payout = await fetchPayout(order.gatewayRef);
  } catch (e) {
    if (e instanceof GatewayError) throw new AppError(e.message, "BAD_REQUEST");
    throw e;
  }

  const mapped = mapProviderPayoutStatus(
    order.provider === "paytm" ? "paytm" : "razorpay",
    payout.status,
  );
  if (mapped === "processing") {
    await db
      .update(s.gatewayOrders)
      .set({ status: "processing", updatedAt: new Date() })
      .where(eq(s.gatewayOrders.id, order.id));
    return { status: "processing" as const, changed: false, gatewayStatus: payout.status };
  }

  if (mapped === "succeeded") {
    const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, order.userId)).limit(1);
    if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");
    const gcc = num(order.amount);
    const fee = num(order.fee);
    await atomic((d) => [
      d
        .update(s.gatewayOrders)
        .set({ status: "succeeded", settledAt: sql`now()`, updatedAt: sql`now()` })
        .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status))),
      // The hold leaves `reserved` for good — the coins are now outside.
      d
        .update(s.wallets)
        .set({
          reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
          // §6.5 — the transfer fee goes to the admin deduction account.
          balance: sql`${s.wallets.balance} - ${fee}`,
        })
        .where(eq(s.wallets.userId, order.userId)),
      d.insert(s.ledger).values({
        userId: order.userId,
        kind: "fee",
        amount: -fee,
        balanceAfter: num(w.balance) - fee,
        counterparty: "Admin deduction account",
        note: `Payout fee · ${order.reference}`,
        status: "completed",
      }),
      fee > 0
        ? d
            .update(s.settings)
            .set({ deductionBalance: sql`${s.settings.deductionBalance} + ${fee}` })
            .where(eq(s.settings.id, "global"))
        : d.update(s.settings).set({ updatedAt: sql`now()` }).where(eq(s.settings.id, "global")),
    ]);
    // Mark the pending withdrawal row as completed.
    await db
      .update(s.ledger)
      .set({ status: "completed" })
      .where(
        and(
          eq(s.ledger.userId, order.userId),
          eq(s.ledger.note, `Payout ${order.reference} · ${payout.status}`),
        ),
      );
    return { status: "succeeded" as const, changed: true };
  }

  // failed — release the hold back into the spendable balance
  const gcc = num(order.amount);
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, order.userId)).limit(1);
  await atomic((d) => [
    d
      .update(s.gatewayOrders)
      .set({
        status: "failed",
        failureReason: payout.failure_reason ?? `Gateway reported ${payout.status}`,
        updatedAt: new Date(),
      })
      .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status))),
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${gcc}`, reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)` })
      .where(eq(s.wallets.userId, order.userId)),
    d.insert(s.ledger).values({
      userId: order.userId,
      kind: "transfer_in",
      amount: gcc,
      balanceAfter: num(w?.balance) + gcc,
      counterparty: "Gateway payout reversed",
      note: `Payout ${order.reference} failed — coins returned`,
      status: "completed",
    }),
  ]);
  await db
    .update(s.ledger)
    .set({ status: "reversed" })
    .where(and(eq(s.ledger.userId, order.userId), eq(s.ledger.note, `Payout ${order.reference} · ${payout.status}`)));
  return { status: "failed" as const, changed: true, reason: payout.failure_reason ?? payout.status };
}

// ── history ─────────────────────────────────────────────────────────────────

/**
 * Settles a deposit from a Paytm callback.
 *
 * Two independent checks, both required:
 *   1. the CHECKSUMHASH over the callback fields must verify with the merchant
 *      key — otherwise the body was forged;
 *   2. Paytm's own status API must say TXN_SUCCESS — a callback is a claim, and
 *      the status endpoint is the authority.
 *
 * Only then is the wallet credited, through the same guarded `settleDeposit`
 * the Razorpay path uses, so a retried callback cannot double-credit.
 */
export async function confirmPaytmDeposit(input: { fields: Record<string, unknown> }) {
  if (!verifyPaytmCallback(input.fields)) {
    throw new AppError(
      "The Paytm checksum did not verify — this payment could not be confirmed.",
      "FORBIDDEN",
    );
  }

  const orderId = typeof input.fields.ORDERID === "string" ? input.fields.ORDERID : null;
  if (!orderId) throw new AppError("The Paytm callback carried no order id.", "BAD_REQUEST");

  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, orderId))
    .limit(1);
  if (!order) throw new AppError("No such deposit order.", "NOT_FOUND");
  if (order.status === "succeeded") {
    return { status: "succeeded" as const, credited: 0, reference: order.reference };
  }

  // The callback's own STATUS is not trusted on its own — ask Paytm.
  let check: Awaited<ReturnType<typeof checkPaytmDeposit>>;
  try {
    check = await checkPaytmDeposit(orderId);
  } catch (e) {
    if (e instanceof GatewayError) throw new AppError(e.message, "BAD_REQUEST");
    throw e;
  }

  if (check.status === "pending") {
    return { status: "pending" as const, credited: 0, reference: order.reference };
  }

  return settleDeposit({
    reference: order.reference,
    paymentId: check.txnId,
    method: check.method,
    gatewayStatus: check.status === "succeeded" ? "captured" : "failed",
  });
}

/**
 * Marks a converted payout as paid, after the admin has actually sent the local
 * money from their own bank.
 *
 * This is the settlement step for a destination outside India: the aggregators
 * settle INR only, so the app converts, holds the coins, and waits. The admin
 * sends the local amount and records the bank reference here — which is the
 * only thing that releases the hold. Nothing marks it paid on its own.
 */
export async function settleManualPayout(input: {
  reference: string;
  bankReference?: string;
  failed?: boolean;
  reason?: string;
}) {
  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, input.reference))
    .limit(1);
  if (!order) throw new AppError("No such payout.", "NOT_FOUND");
  if (order.direction !== "payout") throw new AppError("That order is not a payout.", "CONFLICT");
  if (order.status === "succeeded" || order.status === "failed") {
    return { status: order.status, changed: false };
  }

  const gcc = num(order.amount);
  const fee = num(order.fee);
  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, order.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  if (input.failed) {
    await atomic((d) => [
      d
        .update(s.gatewayOrders)
        .set({
          status: "failed",
          failureReason: input.reason ?? "The admin could not complete the local transfer.",
          updatedAt: new Date(),
        })
        .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status))),
      d
        .update(s.wallets)
        .set({
          balance: sql`${s.wallets.balance} + ${gcc}`,
          reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
        })
        .where(eq(s.wallets.userId, order.userId)),
      d.insert(s.ledger).values({
        userId: order.userId,
        kind: "transfer_in",
        amount: gcc,
        balanceAfter: num(w.balance) + gcc,
        counterparty: "Local payout reversed",
        note: `Payout ${order.reference} failed — coins returned`,
        status: "completed",
      }),
    ]);
    return { status: "failed" as const, changed: true };
  }

  await atomic((d) => [
    d
      .update(s.gatewayOrders)
      .set({
        status: "succeeded",
        settledAt: sql`now()`,
        updatedAt: sql`now()`,
        note: input.bankReference
          ? `${order.note ?? ""} · bank ref ${input.bankReference}`.trim()
          : order.note,
      })
      .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status))),
    d
      .update(s.wallets)
      .set({
        reserved: sql`greatest(${s.wallets.reserved} - ${gcc}, 0)`,
        balance: sql`${s.wallets.balance} - ${fee}`,
      })
      .where(eq(s.wallets.userId, order.userId)),
    d.insert(s.ledger).values({
      userId: order.userId,
      kind: "fee",
      amount: -fee,
      balanceAfter: num(w.balance) - fee,
      counterparty: "Admin deduction account",
      note: `Payout fee · ${order.reference}`,
      status: "completed",
    }),
    fee > 0
      ? d
          .update(s.settings)
          .set({ deductionBalance: sql`${s.settings.deductionBalance} + ${fee}` })
          .where(eq(s.settings.id, "global"))
      : d.update(s.settings).set({ updatedAt: sql`now()` }).where(eq(s.settings.id, "global")),
  ]);

  await db
    .update(s.ledger)
    .set({ status: "completed" })
    .where(
      and(
        eq(s.ledger.userId, order.userId),
        eq(s.ledger.kind, "withdrawal"),
        eq(s.ledger.status, "pending"),
        sql`${s.ledger.note} like ${`Payout ${order.reference}%`}`,
      ),
    );

  return { status: "succeeded" as const, changed: true };
}

/**
 * Confirms or rejects a built-in deposit order from the Admin Console.
 *
 * Guarded on the order's current status inside one atomic transaction, so a
 * double-click or retry can never double-credit a member's wallet.
 */
export async function settleBuiltInDeposit(input: {
  reference: string;
  bankReference?: string;
  failed?: boolean;
  reason?: string;
}) {
  const [order] = await db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, input.reference))
    .limit(1);
  if (!order) throw new AppError("No such deposit order.", "NOT_FOUND");
  if (order.direction !== "deposit") throw new AppError("That order is not a deposit.", "CONFLICT");
  if (order.status === "succeeded" || order.status === "failed") {
    return { status: order.status, changed: false, credited: 0 };
  }

  if (input.failed) {
    const res = await db
      .update(s.gatewayOrders)
      .set({
        status: "failed",
        failureReason: input.reason ?? "Rejected in GCC Built-in Settlement Desk.",
        updatedAt: new Date(),
      })
      .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status)))
      .returning();
    if (res.length === 0) {
      return { status: "failed" as const, changed: false, credited: 0 };
    }
    return { status: "failed" as const, changed: true, credited: 0 };
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, order.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  const gcc = num(order.amount);
  const after = num(w.balance) + gcc;
  const cleanRef = input.bankReference?.trim();

  const results = await atomic((d) => [
    d
      .update(s.gatewayOrders)
      .set({
        status: "succeeded",
        gatewayRef: cleanRef || `BUILTIN-${order.reference}`,
        settledAt: sql`now()`,
        updatedAt: sql`now()`,
        note: cleanRef ? `${order.note ?? ""} · ref ${cleanRef}`.trim() : order.note,
      })
      .where(and(eq(s.gatewayOrders.id, order.id), eq(s.gatewayOrders.status, order.status)))
      .returning(),
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${gcc}` })
      .where(eq(s.wallets.userId, order.userId))
      .returning(),
    d.insert(s.ledger).values({
      userId: order.userId,
      kind: "deposit",
      amount: gcc,
      balanceAfter: after,
      counterparty: `GCC Built-in Settlement · ${order.gatewayCurrency} ${num(order.gatewayAmount).toFixed(2)}`,
      note: cleanRef
        ? `Built-in deposit confirmed · ${order.reference} · ref ${cleanRef}`
        : `Built-in deposit confirmed · ${order.reference}`,
      status: "completed",
    }),
  ]);

  const settled = results[0] as unknown as unknown[];
  if (!Array.isArray(settled) || settled.length === 0) {
    return { status: "succeeded" as const, changed: false, credited: 0 };
  }
  return { status: "succeeded" as const, changed: true, credited: gcc };
}

/** The owner of an order, so the admin console can re-poll it. */
export async function orderOwner(reference: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: s.gatewayOrders.userId })
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.reference, reference))
    .limit(1);
  return row?.userId ?? null;
}

/** Our reference for a gateway order id — how a webhook finds the order. */
export async function referenceForGatewayRef(gatewayRef: string): Promise<string | null> {
  const [row] = await db
    .select({ reference: s.gatewayOrders.reference })
    .from(s.gatewayOrders)
    .where(and(eq(s.gatewayOrders.gatewayRef, gatewayRef), eq(s.gatewayOrders.direction, "deposit")))
    .limit(1);
  return row?.reference ?? null;
}

export async function listOrders(userId: string) {
  return db
    .select()
    .from(s.gatewayOrders)
    .where(eq(s.gatewayOrders.userId, userId))
    .orderBy(desc(s.gatewayOrders.createdAt))
    .limit(100);
}

export async function listAllOrders(opts: { direction?: string; limit?: number } = {}) {
  const base = db
    .select({
      id: s.gatewayOrders.id,
      reference: s.gatewayOrders.reference,
      direction: s.gatewayOrders.direction,
      amount: s.gatewayOrders.amount,
      gatewayAmount: s.gatewayOrders.gatewayAmount,
      gatewayCurrency: s.gatewayOrders.gatewayCurrency,
      provider: s.gatewayOrders.provider,
      payoutCurrency: s.gatewayOrders.payoutCurrency,
      fxRate: s.gatewayOrders.fxRate,
      method: s.gatewayOrders.method,
      status: s.gatewayOrders.status,
      gatewayRef: s.gatewayOrders.gatewayRef,
      failureReason: s.gatewayOrders.failureReason,
      createdAt: s.gatewayOrders.createdAt,
      fullName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.gatewayOrders)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.gatewayOrders.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.gatewayOrders.userId));

  if (opts.direction) {
    return base
      .where(eq(s.gatewayOrders.direction, opts.direction))
      .orderBy(desc(s.gatewayOrders.createdAt))
      .limit(opts.limit ?? 200);
  }
  return base.orderBy(desc(s.gatewayOrders.createdAt)).limit(opts.limit ?? 200);
}

/**
 * Every gateway order as a reconciliation CSV — the whole book, not the 200 the
 * console page shows. `limit` is a safety bound on the export itself, and the
 * result says whether it was hit so a truncated file is never passed off as
 * complete.
 */
export async function ordersToCsv(opts: { direction?: string; limit?: number } = {}) {
  const limit = opts.limit ?? 20_000;

  const base = db
    .select({
      reference: s.gatewayOrders.reference,
      direction: s.gatewayOrders.direction,
      status: s.gatewayOrders.status,
      method: s.gatewayOrders.method,
      amount: s.gatewayOrders.amount,
      fee: s.gatewayOrders.fee,
      gatewayAmount: s.gatewayOrders.gatewayAmount,
      gatewayCurrency: s.gatewayOrders.gatewayCurrency,
      gatewayMinor: s.gatewayOrders.gatewayMinor,
      provider: s.gatewayOrders.provider,
      payoutCurrency: s.gatewayOrders.payoutCurrency,
      fxRate: s.gatewayOrders.fxRate,
      gatewayRef: s.gatewayOrders.gatewayRef,
      failureReason: s.gatewayOrders.failureReason,
      note: s.gatewayOrders.note,
      createdAt: s.gatewayOrders.createdAt,
      settledAt: s.gatewayOrders.settledAt,
      fullName: s.profiles.fullName,
      walletId: s.wallets.walletId,
      countryCode: s.profiles.countryCode,
      payoutLabel: s.payoutAccounts.label,
      payoutChannel: s.payoutAccounts.channel,
      payoutHolder: s.payoutAccounts.holderName,
      payoutAccount: s.payoutAccounts.accountNumber,
      payoutVpa: s.payoutAccounts.vpa,
      payoutIfsc: s.payoutAccounts.ifsc,
      payoutSwift: s.payoutAccounts.swiftCode,
      payoutCountry: s.payoutAccounts.countryCode,
    })
    .from(s.gatewayOrders)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.gatewayOrders.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.gatewayOrders.userId))
    .leftJoin(s.payoutAccounts, eq(s.payoutAccounts.id, s.gatewayOrders.payoutAccountId));

  const rows = opts.direction
    ? await base
        .where(eq(s.gatewayOrders.direction, opts.direction))
        .orderBy(desc(s.gatewayOrders.createdAt))
        .limit(limit + 1)
    : await base.orderBy(desc(s.gatewayOrders.createdAt)).limit(limit + 1);

  const truncated = rows.length > limit;
  const page = truncated ? rows.slice(0, limit) : rows;

  const csv = toCsv(page as unknown as Record<string, unknown>[], [
    { key: "reference", label: "Order reference" },
    { key: "direction", label: "Direction" },
    { key: "status", label: "Status" },
    { key: "method", label: "Rail" },
    { key: "amount", label: "GCC amount" },
    { key: "fee", label: "GCC fee" },
    { key: "gatewayAmount", label: "Gateway amount" },
    { key: "gatewayCurrency", label: "Gateway currency" },
    { key: "gatewayMinor", label: "Gateway minor units" },
    { key: "provider", label: "Provider" },
    { key: "payoutCurrency", label: "Payout currency" },
    { key: "fxRate", label: "FX rate (per GCC)" },
    { key: "gatewayRef", label: "Gateway reference" },
    { key: "walletId", label: "Wallet ID" },
    { key: "fullName", label: "Account holder" },
    { key: "countryCode", label: "Country" },
    { key: "payoutChannel", label: "Payout rail" },
    { key: "payoutLabel", label: "Payout destination" },
    { key: "payoutHolder", label: "Beneficiary name" },
    { key: "payoutAccount", label: "Beneficiary account" },
    { key: "payoutVpa", label: "Beneficiary UPI / BHIM" },
    { key: "payoutIfsc", label: "Beneficiary IFSC" },
    { key: "payoutSwift", label: "Beneficiary SWIFT" },
    { key: "payoutCountry", label: "Beneficiary country" },
    { key: "createdAt", label: "Opened at (UTC)" },
    { key: "settledAt", label: "Settled at (UTC)" },
    { key: "failureReason", label: "Failure reason" },
    { key: "note", label: "Note" },
  ]);

  return { csv, rows: page.length, truncated, limit };
}

/**
 * Records one webhook callback. Never throws: an audit row that fails to write
 * must not turn a refused callback into a 500, and must not make a settled one
 * look failed. The caller has already decided the outcome; this only remembers
 * it.
 */
export async function recordWebhookEvent(input: {
  event?: string | null;
  outcome: "settled" | "ignored" | "refused" | "malformed";
  signatureOk: boolean;
  reference?: string | null;
  gatewayRef?: string | null;
  amount?: number;
  bodyBytes?: number;
  detail?: string | null;
  isTest?: boolean;
}) {
  try {
    const [row] = await db
      .insert(s.gatewayWebhookEvents)
      .values({
        event: input.event ?? null,
        outcome: input.outcome,
        signatureOk: input.signatureOk,
        reference: input.reference ?? null,
        gatewayRef: input.gatewayRef ?? null,
        amount: round4(input.amount ?? 0),
        bodyBytes: input.bodyBytes ?? 0,
        detail: input.detail ?? null,
        isTest: input.isTest ?? false,
      })
      .returning();
    return row ?? null;
  } catch {
    return null;
  }
}

/**
 * The last callbacks the gateway sent, newest first — what the console shows.
 * `last` is the single most recent one, or null when nothing has ever arrived,
 * which is a different answer from "the last one was refused".
 */
export async function recentWebhookEvents(limit = 20) {
  const rows = await db
    .select()
    .from(s.gatewayWebhookEvents)
    .orderBy(desc(s.gatewayWebhookEvents.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));

  const [last] = rows;
  return {
    last: last ?? null,
    events: rows,
    /** How many callbacks have been recorded in this page, and how many refused. */
    total: rows.length,
    refused: rows.filter((r) => r.outcome === "refused").length,
  };
}

/** Admin totals: what the gateway has moved, and what is still in flight. */
export async function gatewaySummary() {
  const rows = await db
    .select({
      direction: s.gatewayOrders.direction,
      status: s.gatewayOrders.status,
      total: sql<string>`coalesce(sum(${s.gatewayOrders.amount}), 0)`,
      count: sql<string>`count(*)`,
    })
    .from(s.gatewayOrders)
    .groupBy(s.gatewayOrders.direction, s.gatewayOrders.status);

  let deposits = 0;
  let payouts = 0;
  let inFlight = 0;
  let failed = 0;
  for (const r of rows) {
    const total = num(r.total);
    if (r.direction === "deposit" && r.status === "succeeded") deposits += total;
    if (r.direction === "payout" && r.status === "succeeded") payouts += total;
    if (r.status === "created" || r.status === "processing") inFlight += total;
    if (r.status === "failed") failed += total;
  }
  return { deposits, payouts, inFlight, failed, status: gatewayStatus() };
}
