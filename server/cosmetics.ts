import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  ALL_COSMETIC_STORES,
  COSMETIC_ADDONS,
  COSMETIC_AUDIENCES,
  COSMETIC_BRANDS,
  COSMETIC_CATEGORIES,
  COSMETIC_ITEMS,
  quoteCosmeticOrder,
  type CosmeticAddonLineInput,
  type CosmeticFulfillmentMode,
  type CosmeticLineInput,
} from "../shared/cosmetics";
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
  return `COS-${randomCode(6)}`;
}

function generateHandoverOtp(): string {
  return String(randomInt(100000, 999999));
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getCosmeticCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    totalStores: ALL_COSMETIC_STORES.length,
    brands: COSMETIC_BRANDS,
    categories: COSMETIC_CATEGORIES,
    audiences: COSMETIC_AUDIENCES,
    items: COSMETIC_ITEMS,
    addons: COSMETIC_ADDONS,
    stores: ALL_COSMETIC_STORES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listCosmeticStores(input: {
  countryCode?: string;
  region?: string;
  brandCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const br = input.brandCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_COSMETIC_STORES.filter((st) => {
    if (cc && st.countryCode !== cc) return false;
    if (reg && reg !== "all" && st.region.toLowerCase() !== reg) return false;
    if (br && br !== "ALL" && st.brandCode !== br) return false;
    if (!qText) return true;
    return `${st.storeName} ${st.brandName} ${st.city} ${st.countryName} ${st.countryCode} ${st.regulatoryStd}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getCosmeticQuote(input: {
  storeId: string;
  fulfillmentMode: CosmeticFulfillmentMode;
  items: CosmeticLineInput[];
  addons?: CosmeticAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteCosmeticOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid store and add at least one cosmetic or personal care item.");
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

export async function placeCosmeticOrder(input: {
  userId: string;
  storeId: string;
  fulfillmentMode: CosmeticFulfillmentMode;
  appointmentDate?: string;
  items: CosmeticLineInput[];
  addons?: CosmeticAddonLineInput[];
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string;
  skinNote?: string;
  currency?: string;
}) {
  if (input.recipientName.trim().length < 2) {
    throw new AppError("Enter the recipient's full name for dispatch and invoice verification.");
  }
  if (input.recipientPhone.trim().length < 6) {
    throw new AppError("Enter a valid contact phone number.");
  }
  if (
    input.fulfillmentMode === "home_delivery" &&
    (!input.shippingAddress || input.shippingAddress.trim().length < 6)
  ) {
    throw new AppError("Enter a full delivery address for home shipping.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteCosmeticOrder({
    storeId: input.storeId,
    fulfillmentMode: input.fulfillmentMode,
    items: input.items,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected store or cosmetic items are invalid.");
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
      throw new AppError("Open your GCC wallet before purchasing cosmetics or booking beauty sessions.", "BAD_REQUEST");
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
      kind: "cosmetic_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.store.brandName} · ${quote.store.city}`,
      note: `${quote.itemCount} cosmetic/care item(s) · ${input.fulfillmentMode.replace(/_/g, " ")} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.cosmeticOrders)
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
        regulatoryStd: quote.store.regulatoryStd,
        fulfillmentMode: input.fulfillmentMode,
        appointmentDate: input.appointmentDate?.trim() || null,
        itemsJson,
        addonsJson,
        itemCount: quote.itemCount,
        recipientName: input.recipientName.trim(),
        recipientPhone: input.recipientPhone.trim(),
        shippingAddress: input.fulfillmentMode === "home_delivery" ? input.shippingAddress?.trim() || null : null,
        skinNote: input.skinNote?.trim() || null,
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

export async function listUserCosmeticOrders(userId: string) {
  return db
    .select()
    .from(s.cosmeticOrders)
    .where(eq(s.cosmeticOrders.userId, userId))
    .orderBy(desc(s.cosmeticOrders.createdAt));
}

export async function cancelCosmeticOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cosmeticOrders)
      .where(and(eq(s.cosmeticOrders.id, input.orderId), eq(s.cosmeticOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Cosmetic order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed orders prior to packing can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cosmeticOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.cosmeticOrders.id, input.orderId),
          eq(s.cosmeticOrders.userId, input.userId),
          eq(s.cosmeticOrders.status, "confirmed"),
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
      note: `100% cosmetics cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllCosmeticOrders() {
  const rows = await db
    .select({
      order: s.cosmeticOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.cosmeticOrders)
    .leftJoin(s.users, eq(s.cosmeticOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.cosmeticOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.cosmeticOrders.userId, s.wallets.userId))
    .orderBy(desc(s.cosmeticOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateCosmeticOrder(input: {
  orderId: string;
  action: "pack" | "dispatch" | "deliver" | "refund";
}) {
  if (input.action === "pack") {
    const [updated] = await db
      .update(s.cosmeticOrders)
      .set({ status: "packed" })
      .where(and(eq(s.cosmeticOrders.id, input.orderId), eq(s.cosmeticOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked packed.", "CONFLICT");
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.cosmeticOrders)
      .set({ status: "dispatched", dispatchedAt: new Date() })
      .where(
        and(
          eq(s.cosmeticOrders.id, input.orderId),
          inArray(s.cosmeticOrders.status, ["confirmed", "packed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    return updated;
  }

  if (input.action === "deliver") {
    const [updated] = await db
      .update(s.cosmeticOrders)
      .set({ status: "delivered" })
      .where(
        and(
          eq(s.cosmeticOrders.id, input.orderId),
          inArray(s.cosmeticOrders.status, ["packed", "dispatched"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order must be packed or dispatched before delivery.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cosmeticOrders)
      .where(eq(s.cosmeticOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Cosmetic order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cosmeticOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.cosmeticOrders.id, input.orderId),
          inArray(s.cosmeticOrders.status, ["confirmed", "packed", "dispatched", "delivered"]),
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
      note: `100% admin cosmetics refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
