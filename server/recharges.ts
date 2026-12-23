import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  ALL_TELECOM_OPERATORS,
  RECHARGE_ADDONS,
  RECHARGE_CATEGORIES,
  RECHARGE_PLANS,
  UNIQUE_OPERATOR_BRANDS,
  quoteRechargeOrder,
  type RechargeAddonInput,
  type RechargeCategoryId,
} from "../shared/recharges";
import { COIN_USD, COUNTRIES } from "../shared/gcc";
import {
  dispatchRechargeLive,
  getTelecomProviderStatus,
  pickLiveProviderForOrder,
  type TelecomProviderId,
} from "./services/telecomGateway";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return out;
}

function generateOrderRef(): string {
  return `RCH-${randomCode(6)}`;
}

function generateVoucherPin(): string {
  return `${randomInt(1000, 9999)}-${randomInt(1000, 9999)}-${randomInt(1000, 9999)}`;
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getRechargeCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    totalOperators: ALL_TELECOM_OPERATORS.length,
    totalBrands: UNIQUE_OPERATOR_BRANDS.length,
    categories: RECHARGE_CATEGORIES,
    plans: RECHARGE_PLANS,
    addons: RECHARGE_ADDONS,
    operators: ALL_TELECOM_OPERATORS,
    coinUsd,
    market,
    userCountryCode,
    liveProviders: getTelecomProviderStatus(),
  };
}

export function getLiveProviderStatus() {
  return getTelecomProviderStatus();
}

export async function listTelecomOperators(input: {
  countryCode?: string;
  region?: string;
  category?: RechargeCategoryId | "all";
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const cat = input.category && input.category !== "all" ? input.category : "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_TELECOM_OPERATORS.filter((op) => {
    if (cc && op.countryCode !== cc) return false;
    if (reg && reg !== "all" && op.region.toLowerCase() !== reg) return false;
    if (cat && !op.categories.includes(cat)) return false;
    if (!qText) return true;
    return `${op.operatorName} ${op.operatorCode} ${op.countryName} ${op.countryCode} ${op.dialCode} ${op.regulatorStd}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getRechargeQuote(input: {
  operatorId: string;
  planSku: string;
  monthsQty?: number;
  customAmountUsd?: number;
  addons?: RechargeAddonInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteRechargeOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid operator and recharge plan.");
  }

  const requestedCurrency = (input.currency || quote.operator.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    coinUsd,
    currency,
    fxRate,
    subtotalLocal: round2(quote.subtotalUsd * fxRate),
    addonsSubtotalLocal: round2(quote.addonsSubtotalUsd * fxRate),
    convenienceFeeLocal: round2(quote.convenienceFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function placeRechargeOrder(input: {
  userId: string;
  operatorId: string;
  planSku: string;
  monthsQty?: number;
  customAmountUsd?: number;
  addons?: RechargeAddonInput[];
  targetNumber: string;
  circleOrRegion?: string;
  customerName: string;
  customerEmail?: string;
  note?: string;
  currency?: string;
}) {
  const cleanTarget = input.targetNumber.trim();
  if (cleanTarget.length < 5) {
    throw new AppError("Enter a valid mobile number, DTH subscriber/VC ID, or broadband account.");
  }
  if (input.customerName.trim().length < 2) {
    throw new AppError("Enter the subscriber or account holder name.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteRechargeOrder({
    operatorId: input.operatorId,
    planSku: input.planSku,
    monthsQty: input.monthsQty,
    customAmountUsd: input.customAmountUsd,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected operator or recharge plan is invalid.");
  }

  const requestedCurrency = (input.currency || quote.operator.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const voucherPin = generateVoucherPin();
  const addonsJson = JSON.stringify(quote.addons);

  const createdOrder = await pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before placing a mobile or DTH recharge.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot complete recharges right now.`, "FORBIDDEN");
    }

    const curBal = num(wallet.balance);
    if (curBal < totalGcc) {
      throw new AppError(
        `Insufficient wallet balance: ${totalGcc.toFixed(2)} GCC required, ${curBal.toFixed(2)} GCC available.`,
        "BAD_REQUEST",
      );
    }

    const updatedWallets = await tx
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} - ${totalGcc}` })
      .where(and(eq(s.wallets.userId, input.userId), sql`${s.wallets.balance} >= ${totalGcc}`))
      .returning();

    if (updatedWallets.length === 0) {
      throw new AppError("Wallet balance changed during checkout — please retry.", "CONFLICT");
    }

    const balanceAfter = round4(num(updatedWallets[0].balance));

    await tx.insert(s.ledger).values({
      userId: input.userId,
      kind: "telecom_recharge",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.operator.operatorName} · ${quote.operator.countryCode}`,
      note: `${quote.plan.name} · ${quote.operator.dialCode} ${cleanTarget} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.rechargeOrders)
      .values({
        userId: input.userId,
        orderRef,
        voucherPin,
        operatorId: quote.operator.operatorId,
        operatorName: quote.operator.operatorName,
        operatorCode: quote.operator.operatorCode,
        category: quote.plan.category,
        countryCode: quote.operator.countryCode,
        countryName: quote.operator.countryName,
        dialCode: quote.operator.dialCode,
        regulatorStd: quote.operator.regulatorStd,
        targetNumber: cleanTarget,
        circleOrRegion: input.circleOrRegion?.trim() || null,
        planSku: quote.plan.sku,
        planName: quote.useCustom ? `${quote.plan.name} (Custom Top-Up)` : quote.plan.name,
        validityLabel: quote.plan.validityLabel,
        planDataLabel: quote.plan.dataLabel,
        monthsQty: quote.monthsQty,
        addonsJson,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail?.trim() || null,
        note: input.note?.trim() || null,
        subtotalUsd: quote.subtotalUsd,
        addonsSubtotalUsd: quote.addonsSubtotalUsd,
        convenienceFeeUsd: quote.convenienceFeeUsd,
        taxPct: quote.taxPct,
        taxUsd: quote.taxUsd,
        currency,
        totalGcc,
        totalUsd,
        totalLocal,
        fxRate,
        status: "confirmed",
        deliveryMode: "manual_queue",
        provider: "internal",
        refundedGcc: 0,
      })
      .returning();

    return order;
  });

  // If a live telecom/BBPS carrier API is configured, attempt real dispatch outside the DB transaction.
  const selectedProvider = pickLiveProviderForOrder(quote.operator.countryCode, quote.plan.category);
  if (!selectedProvider) {
    return createdOrder;
  }

  const dispatch = await dispatchRechargeLive(
    {
      orderRef: createdOrder.orderRef,
      operatorCode: createdOrder.operatorCode,
      operatorName: createdOrder.operatorName,
      category: createdOrder.category,
      countryCode: createdOrder.countryCode,
      dialCode: createdOrder.dialCode,
      targetNumber: createdOrder.targetNumber,
      amountUsd: totalUsd,
      amountLocal: totalLocal,
      currency,
      customerName: createdOrder.customerName,
      customerEmail: createdOrder.customerEmail,
    },
    selectedProvider,
  );

  if (dispatch.ok) {
    const [updated] = await db
      .update(s.rechargeOrders)
      .set({
        deliveryMode: "live_api",
        provider: dispatch.provider,
        providerTxnId: dispatch.providerTxnId,
        providerStatus: dispatch.providerStatus,
        providerMessage: dispatch.providerMessage,
        status: dispatch.completed ? "completed" : "processing",
        completedAt: dispatch.completed ? new Date() : null,
      })
      .where(eq(s.rechargeOrders.id, createdOrder.id))
      .returning();
    return updated ?? createdOrder;
  }

  // Live carrier rejected the recharge: automatically restore 100% GCC balance.
  await pgDb.transaction(async (tx) => {
    const flipped = await tx
      .update(s.rechargeOrders)
      .set({
        status: "cancelled",
        deliveryMode: "live_api",
        provider: dispatch.provider,
        providerStatus: dispatch.providerStatus,
        providerMessage: dispatch.providerMessage,
        refundedGcc: totalGcc,
        cancelledAt: new Date(),
      })
      .where(and(eq(s.rechargeOrders.id, createdOrder.id), eq(s.rechargeOrders.status, "confirmed")))
      .returning();

    if (flipped.length > 0) {
      const [restored] = await tx
        .update(s.wallets)
        .set({ balance: sql`${s.wallets.balance} + ${totalGcc}` })
        .where(eq(s.wallets.userId, input.userId))
        .returning();
      await tx.insert(s.ledger).values({
        userId: input.userId,
        kind: "refund",
        amount: totalGcc,
        balanceAfter: round4(num(restored?.balance)),
        counterparty: `${quote.operator.operatorName} · ${dispatch.provider.toUpperCase()}`,
        note: `Auto-refund after live carrier failure · ${orderRef}`,
        status: "completed",
      });
    }
  });

  throw new AppError(
    `Live recharge via ${dispatch.provider.toUpperCase()} failed — your ${totalGcc.toFixed(2)} GCC balance was automatically restored. ${dispatch.providerMessage}`,
    "BAD_REQUEST",
  );
}

export async function listUserRechargeOrders(userId: string) {
  return db
    .select()
    .from(s.rechargeOrders)
    .where(eq(s.rechargeOrders.userId, userId))
    .orderBy(desc(s.rechargeOrders.createdAt));
}

export async function cancelRechargeOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.rechargeOrders)
      .where(and(eq(s.rechargeOrders.id, input.orderId), eq(s.rechargeOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Recharge order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only queued orders prior to operator dispatch can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.rechargeOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.rechargeOrders.id, input.orderId),
          eq(s.rechargeOrders.userId, input.userId),
          eq(s.rechargeOrders.status, "confirmed"),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Order status changed — please refresh.", "CONFLICT");

    const [updatedWallet] = await tx
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${refundGcc}` })
      .where(eq(s.wallets.userId, input.userId))
      .returning();

    const balanceAfter = round4(num(updatedWallet?.balance));
    await tx.insert(s.ledger).values({
      userId: input.userId,
      kind: "refund",
      amount: refundGcc,
      balanceAfter,
      counterparty: `${existing.operatorName} · ${existing.countryCode}`,
      note: `100% recharge cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllRechargeOrders() {
  const rows = await db
    .select({
      order: s.rechargeOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.rechargeOrders)
    .leftJoin(s.users, eq(s.rechargeOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.rechargeOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.rechargeOrders.userId, s.wallets.userId))
    .orderBy(desc(s.rechargeOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateRechargeOrder(input: {
  orderId: string;
  action: "process" | "complete" | "refund";
}) {
  if (input.action === "process") {
    const [updated] = await db
      .update(s.rechargeOrders)
      .set({ status: "processing" })
      .where(and(eq(s.rechargeOrders.id, input.orderId), eq(s.rechargeOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked processing.", "CONFLICT");
    return updated;
  }

  if (input.action === "complete") {
    const [updated] = await db
      .update(s.rechargeOrders)
      .set({ status: "completed", completedAt: new Date() })
      .where(
        and(
          eq(s.rechargeOrders.id, input.orderId),
          inArray(s.rechargeOrders.status, ["confirmed", "processing"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be completed from its current status.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.rechargeOrders)
      .where(eq(s.rechargeOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Recharge order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.rechargeOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.rechargeOrders.id, input.orderId),
          inArray(s.rechargeOrders.status, ["confirmed", "processing", "completed"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Order status changed — please refresh.", "CONFLICT");

    const [updatedWallet] = await tx
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${refundGcc}` })
      .where(eq(s.wallets.userId, existing.userId))
      .returning();

    const balanceAfter = round4(num(updatedWallet?.balance));
    await tx.insert(s.ledger).values({
      userId: existing.userId,
      kind: "refund",
      amount: refundGcc,
      balanceAfter,
      counterparty: `${existing.operatorName} · ${existing.countryCode}`,
      note: `100% admin recharge refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function adminDispatchRechargeLive(input: {
  orderId: string;
  provider?: Exclude<TelecomProviderId, "internal">;
}) {
  const [existing] = await db
    .select()
    .from(s.rechargeOrders)
    .where(eq(s.rechargeOrders.id, input.orderId))
    .limit(1);

  if (!existing) throw new AppError("Recharge order not found.", "NOT_FOUND");
  if (existing.status !== "confirmed") {
    throw new AppError("Only queued orders can be dispatched to a live carrier API.", "CONFLICT");
  }

  const chosen = input.provider ?? pickLiveProviderForOrder(existing.countryCode, existing.category);
  if (!chosen) {
    throw new AppError(
      "No live telecom or BBPS carrier API credentials are configured yet. Add RELOADLY_CLIENT_ID + RELOADLY_CLIENT_SECRET, DING_API_KEY, DTONE_API_KEY + DTONE_API_SECRET, or BBPS_BASE_URL + BBPS_API_KEY + BBPS_AGENT_ID in AI Studio → Settings → Secrets.",
      "BAD_REQUEST",
    );
  }

  const dispatch = await dispatchRechargeLive(
    {
      orderRef: existing.orderRef,
      operatorCode: existing.operatorCode,
      operatorName: existing.operatorName,
      category: existing.category,
      countryCode: existing.countryCode,
      dialCode: existing.dialCode,
      targetNumber: existing.targetNumber,
      amountUsd: num(existing.totalUsd),
      amountLocal: num(existing.totalLocal),
      currency: existing.currency,
      customerName: existing.customerName,
      customerEmail: existing.customerEmail,
    },
    chosen,
  );

  if (!dispatch.ok) {
    await db
      .update(s.rechargeOrders)
      .set({
        provider: dispatch.provider,
        providerStatus: dispatch.providerStatus,
        providerMessage: dispatch.providerMessage,
      })
      .where(eq(s.rechargeOrders.id, existing.id));
    throw new AppError(
      `Live dispatch via ${dispatch.provider.toUpperCase()} failed: ${dispatch.providerMessage}`,
      "BAD_REQUEST",
    );
  }

  const [updated] = await db
    .update(s.rechargeOrders)
    .set({
      deliveryMode: "live_api",
      provider: dispatch.provider,
      providerTxnId: dispatch.providerTxnId,
      providerStatus: dispatch.providerStatus,
      providerMessage: dispatch.providerMessage,
      status: dispatch.completed ? "completed" : "processing",
      completedAt: dispatch.completed ? new Date() : null,
    })
    .where(eq(s.rechargeOrders.id, existing.id))
    .returning();

  return updated;
}
