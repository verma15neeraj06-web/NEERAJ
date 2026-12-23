import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  ALL_APPAREL_STORES,
  APPAREL_ADDONS,
  APPAREL_AUDIENCES,
  APPAREL_BRANDS,
  APPAREL_CATEGORIES,
  APPAREL_ITEMS,
  quoteApparelOrder,
  type ApparelAddonLineInput,
  type ApparelFulfillmentMode,
  type ApparelLineInput,
} from "../shared/apparel";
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
  return `APP-${randomCode(6)}`;
}

function generateHandoverOtp(): string {
  return String(randomInt(100000, 999999));
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getApparelCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    totalStores: ALL_APPAREL_STORES.length,
    brands: APPAREL_BRANDS,
    categories: APPAREL_CATEGORIES,
    audiences: APPAREL_AUDIENCES,
    items: APPAREL_ITEMS,
    addons: APPAREL_ADDONS,
    stores: ALL_APPAREL_STORES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listApparelStores(input: {
  countryCode?: string;
  region?: string;
  brandCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const br = input.brandCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_APPAREL_STORES.filter((st) => {
    if (cc && st.countryCode !== cc) return false;
    if (reg && reg !== "all" && st.region.toLowerCase() !== reg) return false;
    if (br && br !== "ALL" && st.brandCode !== br) return false;
    if (!qText) return true;
    return `${st.storeName} ${st.brandName} ${st.city} ${st.countryName} ${st.countryCode} ${st.textileStandard}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getApparelQuote(input: {
  storeId: string;
  fulfillmentMode: ApparelFulfillmentMode;
  items: ApparelLineInput[];
  addons?: ApparelAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteApparelOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid store and add at least one garment, hosiery, or bag item.");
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

export async function placeApparelOrder(input: {
  userId: string;
  storeId: string;
  fulfillmentMode: ApparelFulfillmentMode;
  preferredDate?: string;
  items: ApparelLineInput[];
  addons?: ApparelAddonLineInput[];
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string;
  tailoringNote?: string;
  currency?: string;
}) {
  if (input.recipientName.trim().length < 2) {
    throw new AppError("Enter the recipient's full name for dispatch and receipt verification.");
  }
  if (input.recipientPhone.trim().length < 6) {
    throw new AppError("Enter a valid contact phone number.");
  }
  if (
    (input.fulfillmentMode === "home_delivery" || input.fulfillmentMode === "express_fitting") &&
    (!input.shippingAddress || input.shippingAddress.trim().length < 6)
  ) {
    throw new AppError("Enter a full delivery or fitting address.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteApparelOrder({
    storeId: input.storeId,
    fulfillmentMode: input.fulfillmentMode,
    items: input.items,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected store or apparel items are invalid.");
  }

  const requestedCurrency = (input.currency || quote.store.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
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
      throw new AppError("Open your GCC wallet before purchasing clothes, hosiery, or bags.", "BAD_REQUEST");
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
      kind: "apparel_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.store.brandName} · ${quote.store.city}`,
      note: `${quote.itemCount} apparel/bag item(s) · ${input.fulfillmentMode.replace(/_/g, " ")} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.apparelOrders)
      .values({
        userId: input.userId,
        orderRef,
        handoverOtp,
        storeId: quote.store.storeId,
        storeName: quote.store.storeName,
        brandName: quote.store.brandName,
        city: quote.store.city,
        countryCode: quote.store.countryCode,
        countryName: quote.store.countryName,
        textileStandard: quote.store.textileStandard,
        fulfillmentMode: input.fulfillmentMode,
        preferredDate: input.preferredDate?.trim() || null,
        itemsJson,
        addonsJson,
        itemCount: quote.itemCount,
        recipientName: input.recipientName.trim(),
        recipientPhone: input.recipientPhone.trim(),
        shippingAddress: input.fulfillmentMode === "store_pickup" ? null : input.shippingAddress?.trim() || null,
        tailoringNote: input.tailoringNote?.trim() || null,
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
  });
}

export async function listUserApparelOrders(userId: string) {
  return db
    .select()
    .from(s.apparelOrders)
    .where(eq(s.apparelOrders.userId, userId))
    .orderBy(desc(s.apparelOrders.createdAt));
}

export async function cancelApparelOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.apparelOrders)
      .where(and(eq(s.apparelOrders.id, input.orderId), eq(s.apparelOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Apparel order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed orders prior to packing can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.apparelOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.apparelOrders.id, input.orderId),
          eq(s.apparelOrders.userId, input.userId),
          eq(s.apparelOrders.status, "confirmed"),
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
      note: `100% clothes & bags cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllApparelOrders() {
  const rows = await db
    .select({
      order: s.apparelOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.apparelOrders)
    .leftJoin(s.users, eq(s.apparelOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.apparelOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.apparelOrders.userId, s.wallets.userId))
    .orderBy(desc(s.apparelOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateApparelOrder(input: {
  orderId: string;
  action: "pack" | "dispatch" | "deliver" | "refund";
}) {
  if (input.action === "pack") {
    const [updated] = await db
      .update(s.apparelOrders)
      .set({ status: "packed" })
      .where(and(eq(s.apparelOrders.id, input.orderId), eq(s.apparelOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked packed.", "CONFLICT");
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.apparelOrders)
      .set({ status: "dispatched", dispatchedAt: new Date() })
      .where(
        and(
          eq(s.apparelOrders.id, input.orderId),
          inArray(s.apparelOrders.status, ["confirmed", "packed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    return updated;
  }

  if (input.action === "deliver") {
    const [updated] = await db
      .update(s.apparelOrders)
      .set({ status: "delivered" })
      .where(
        and(
          eq(s.apparelOrders.id, input.orderId),
          inArray(s.apparelOrders.status, ["packed", "dispatched"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order must be packed or dispatched before delivery.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.apparelOrders)
      .where(eq(s.apparelOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Apparel order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.apparelOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.apparelOrders.id, input.orderId),
          inArray(s.apparelOrders.status, ["confirmed", "packed", "dispatched", "delivered"]),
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
      note: `100% admin clothes & bags refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
