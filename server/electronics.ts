import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import { emitBridgeEvent } from "./services/teamilyBridge";
import {
  ALL_ELECTRONICS_STORES,
  ELECTRONICS_ADDONS,
  ELECTRONICS_BRANDS,
  ELECTRONICS_CATEGORIES,
  ELECTRONICS_ITEMS,
  quoteElectronicsOrder,
  type ElectronicsAddonLineInput,
  type ElectronicsFulfillmentMode,
  type ElectronicsLineInput,
} from "../shared/electronics";
import { COIN_USD, COUNTRIES } from "../shared/gcc";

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
  return `ELC-${randomCode(6)}`;
}

function generateWarrantySerial(): string {
  return `WRN-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
}

function generateHandoverOtp(): string {
  return String(randomInt(100000, 999999));
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getElectronicsCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    totalStores: ALL_ELECTRONICS_STORES.length,
    brands: ELECTRONICS_BRANDS,
    categories: ELECTRONICS_CATEGORIES,
    items: ELECTRONICS_ITEMS,
    addons: ELECTRONICS_ADDONS,
    stores: ALL_ELECTRONICS_STORES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listElectronicsStores(input: {
  countryCode?: string;
  region?: string;
  brandCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const br = input.brandCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_ELECTRONICS_STORES.filter((st) => {
    if (cc && st.countryCode !== cc) return false;
    if (reg && reg !== "all" && st.region.toLowerCase() !== reg) return false;
    if (br && br !== "ALL" && st.brandCode !== br) return false;
    if (!qText) return true;
    return `${st.storeName} ${st.brandName} ${st.city} ${st.countryName} ${st.countryCode} ${st.safetyStd}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getElectronicsQuote(input: {
  storeId: string;
  fulfillmentMode: ElectronicsFulfillmentMode;
  items: ElectronicsLineInput[];
  addons?: ElectronicsAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteElectronicsOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid electronics hub and add at least one device.");
  }

  const requestedCurrency = (input.currency || quote.store.currency || "USD").trim().toUpperCase();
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
    shippingFeeLocal: round2(quote.shippingFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function placeElectronicsOrder(input: {
  userId: string;
  storeId: string;
  fulfillmentMode: ElectronicsFulfillmentMode;
  appointmentDate?: string;
  items: ElectronicsLineInput[];
  addons?: ElectronicsAddonLineInput[];
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string;
  deviceNote?: string;
  currency?: string;
}) {
  if (input.recipientName.trim().length < 2) {
    throw new AppError("Enter the recipient's full name for warranty registration and dispatch.");
  }
  if (input.recipientPhone.trim().length < 6) {
    throw new AppError("Enter a valid contact phone number.");
  }
  if (
    input.fulfillmentMode === "home_delivery" &&
    (!input.shippingAddress || input.shippingAddress.trim().length < 6)
  ) {
    throw new AppError("Enter a full delivery address for insured courier shipping.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteElectronicsOrder({
    storeId: input.storeId,
    fulfillmentMode: input.fulfillmentMode,
    items: input.items,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected electronics hub or devices are invalid.");
  }

  const requestedCurrency = (input.currency || quote.store.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const warrantySerial = generateWarrantySerial();
  const handoverOtp = generateHandoverOtp();
  const itemsJson = JSON.stringify(quote.items);
  const addonsJson = JSON.stringify(quote.addons);

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before purchasing phones, laptops, or computers.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot complete purchases right now.`, "FORBIDDEN");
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
      kind: "electronics_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.store.brandName} · ${quote.store.city}`,
      note: `${quote.itemCount} device(s) · ${input.fulfillmentMode.replace(/_/g, " ")} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.electronicsOrders)
      .values({
        userId: input.userId,
        orderRef,
        warrantySerial,
        handoverOtp,
        storeId: quote.store.storeId,
        storeName: quote.store.storeName,
        brandName: quote.store.brandName,
        city: quote.store.city,
        countryCode: quote.store.countryCode,
        countryName: quote.store.countryName,
        safetyStd: quote.store.safetyStd,
        fulfillmentMode: input.fulfillmentMode,
        appointmentDate: input.appointmentDate?.trim() || null,
        itemsJson,
        addonsJson,
        itemCount: quote.itemCount,
        recipientName: input.recipientName.trim(),
        recipientPhone: input.recipientPhone.trim(),
        shippingAddress: input.fulfillmentMode === "home_delivery" ? input.shippingAddress?.trim() || null : null,
        deviceNote: input.deviceNote?.trim() || null,
        subtotalUsd: quote.subtotalUsd,
        addonsSubtotalUsd: quote.addonsSubtotalUsd,
        shippingFeeUsd: quote.shippingFeeUsd,
        taxPct: quote.taxPct,
        taxUsd: quote.taxUsd,
        currency,
        totalGcc,
        totalUsd,
        totalLocal,
        fxRate,
        status: "confirmed",
        refundedGcc: 0,
      })
      .returning();

    return order;
  }).then((order) => {
    void emitBridgeEvent({
      eventType: "electronics.order.created",
      module: "electronics",
      entityRef: order.orderRef,
      payload: {
        orderRef: order.orderRef,
        countryCode: order.countryCode,
        itemCount: order.itemCount,
        totalGcc: num(order.totalGcc),
        totalUsd: num(order.totalUsd),
        status: order.status,
      },
    });
    return order;
  });
}

export async function listUserElectronicsOrders(userId: string) {
  return db
    .select()
    .from(s.electronicsOrders)
    .where(eq(s.electronicsOrders.userId, userId))
    .orderBy(desc(s.electronicsOrders.createdAt));
}

export async function cancelElectronicsOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.electronicsOrders)
      .where(and(eq(s.electronicsOrders.id, input.orderId), eq(s.electronicsOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Electronics order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed orders prior to packing can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.electronicsOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.electronicsOrders.id, input.orderId),
          eq(s.electronicsOrders.userId, input.userId),
          eq(s.electronicsOrders.status, "confirmed"),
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
      counterparty: `${existing.brandName} · ${existing.city}`,
      note: `100% electronics cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  }).then((cancelled) => {
    void emitBridgeEvent({
      eventType: "electronics.order.cancelled",
      module: "electronics",
      entityRef: cancelled.orderRef,
      payload: { orderRef: cancelled.orderRef, countryCode: cancelled.countryCode, refundedGcc: num(cancelled.refundedGcc), status: cancelled.status },
    });
    return cancelled;
  });
}

export async function listAllElectronicsOrders() {
  const rows = await db
    .select({
      order: s.electronicsOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.electronicsOrders)
    .leftJoin(s.users, eq(s.electronicsOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.electronicsOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.electronicsOrders.userId, s.wallets.userId))
    .orderBy(desc(s.electronicsOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateElectronicsOrder(input: {
  orderId: string;
  action: "pack" | "dispatch" | "deliver" | "refund";
}) {
  if (input.action === "pack") {
    const [updated] = await db
      .update(s.electronicsOrders)
      .set({ status: "packed" })
      .where(and(eq(s.electronicsOrders.id, input.orderId), eq(s.electronicsOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked packed.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "electronics.order.packed",
      module: "electronics",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.electronicsOrders)
      .set({ status: "dispatched", dispatchedAt: new Date() })
      .where(
        and(
          eq(s.electronicsOrders.id, input.orderId),
          inArray(s.electronicsOrders.status, ["confirmed", "packed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "electronics.order.dispatched",
      module: "electronics",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  if (input.action === "deliver") {
    const [updated] = await db
      .update(s.electronicsOrders)
      .set({ status: "delivered" })
      .where(
        and(
          eq(s.electronicsOrders.id, input.orderId),
          inArray(s.electronicsOrders.status, ["packed", "dispatched"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order must be packed or dispatched before delivery.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "electronics.order.delivered",
      module: "electronics",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.electronicsOrders)
      .where(eq(s.electronicsOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Electronics order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.electronicsOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.electronicsOrders.id, input.orderId),
          inArray(s.electronicsOrders.status, ["confirmed", "packed", "dispatched", "delivered"]),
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
      counterparty: `${existing.brandName} · ${existing.city}`,
      note: `100% admin electronics refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  }).then((refunded) => {
    void emitBridgeEvent({
      eventType: "electronics.order.refunded",
      module: "electronics",
      entityRef: refunded.orderRef,
      payload: { orderRef: refunded.orderRef, countryCode: refunded.countryCode, refundedGcc: num(refunded.refundedGcc), status: refunded.status },
    });
    return refunded;
  });
}
