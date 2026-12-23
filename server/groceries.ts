import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  GROCERY_CATEGORIES,
  GROCERY_CHAINS,
  GROCERY_FULFILMENT_MODES,
  GROCERY_PRODUCTS,
  GROCERY_STORES,
  GROCERY_STORE_BY_ID,
  quoteGroceryOrder,
  type GroceryCartLineInput,
  type GroceryFulfilmentMode,
} from "../shared/groceries";
import { COIN_USD, COUNTRIES } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateOrderRef(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
  }
  return `GRC-${out}`;
}

function generateDeliveryOtp(): string {
  return String(randomInt(1000, 9999));
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getGroceryCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    categories: GROCERY_CATEGORIES,
    fulfilmentModes: GROCERY_FULFILMENT_MODES,
    chains: GROCERY_CHAINS,
    products: GROCERY_PRODUCTS,
    stores: GROCERY_STORES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listGroceryStores(input: {
  countryCode?: string;
  region?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return GROCERY_STORES.filter((store) => {
    if (cc && store.countryCode !== cc) return false;
    if (reg && reg !== "all" && store.region.toLowerCase() !== reg) return false;
    if (!qText) return true;
    return `${store.storeName} ${store.chainName} ${store.city} ${store.district} ${store.countryName} ${store.countryCode}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getGroceryOrderQuote(input: {
  storeId: string;
  items: GroceryCartLineInput[];
  fulfilmentMode: GroceryFulfilmentMode;
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteGroceryOrder({
    storeId: input.storeId,
    items: input.items,
    fulfilmentMode: input.fulfilmentMode,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Select a valid grocery store and at least one in-stock item.");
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
    deliveryFeeLocal: round2(quote.deliveryFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function placeGroceryOrder(input: {
  userId: string;
  storeId: string;
  items: GroceryCartLineInput[];
  fulfilmentMode: GroceryFulfilmentMode;
  deliveryAddress: string;
  deliveryWindow: string;
  recipientName: string;
  recipientPhone: string;
  currency?: string;
}) {
  const store = GROCERY_STORE_BY_ID[input.storeId];
  if (!store) {
    throw new AppError("Selected grocery store was not found in the 195-country directory.", "NOT_FOUND");
  }
  const recipientName = input.recipientName.trim();
  if (recipientName.length < 2) {
    throw new AppError("Enter the recipient's full name.");
  }
  const recipientPhone = input.recipientPhone.trim();
  if (recipientPhone.length < 6) {
    throw new AppError("Enter a valid contact phone number.");
  }
  const deliveryAddress =
    input.fulfilmentMode === "store_pickup"
      ? `${store.storeName}, ${store.district}, ${store.city}`
      : input.deliveryAddress.trim();
  if (deliveryAddress.length < 4) {
    throw new AppError("Enter a valid delivery address.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical prices and totals server-side.
  const quote = quoteGroceryOrder({
    storeId: input.storeId,
    items: input.items,
    fulfilmentMode: input.fulfilmentMode,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Your basket is empty or contains unavailable items.");
  }

  const requestedCurrency = (input.currency || store.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const deliveryOtp = generateDeliveryOtp();
  const itemsJson = JSON.stringify(quote.items);

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before placing grocery orders.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot make purchases right now.`, "FORBIDDEN");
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
      kind: "grocery_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${store.chainName} · ${store.city}`,
      note: `${quote.itemCount} grocery items · ${quote.fulfilmentLabel} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.groceryOrders)
      .values({
        userId: input.userId,
        orderRef,
        deliveryOtp,
        storeId: store.storeId,
        chainCode: store.chainCode,
        chainName: store.chainName,
        storeName: store.storeName,
        city: store.city,
        countryCode: store.countryCode,
        countryName: store.countryName,
        fulfilmentMode: quote.fulfilmentMode,
        fulfilmentLabel: quote.fulfilmentLabel,
        deliveryAddress,
        deliveryWindow: input.deliveryWindow.trim() || (input.fulfilmentMode === "store_pickup" ? "Ready in 15 min" : "Next available slot"),
        recipientName,
        recipientPhone,
        itemsJson,
        itemCount: quote.itemCount,
        subtotalUsd: quote.subtotalUsd,
        deliveryFeeUsd: quote.deliveryFeeUsd,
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

export async function listUserGroceryOrders(userId: string) {
  return db
    .select()
    .from(s.groceryOrders)
    .where(eq(s.groceryOrders.userId, userId))
    .orderBy(desc(s.groceryOrders.createdAt));
}

export async function confirmGroceryDelivery(input: { userId: string; orderId: string }) {
  const [updated] = await db
    .update(s.groceryOrders)
    .set({
      status: "delivered",
      deliveredAt: new Date(),
    })
    .where(
      and(
        eq(s.groceryOrders.id, input.orderId),
        eq(s.groceryOrders.userId, input.userId),
        inArray(s.groceryOrders.status, ["confirmed", "packed", "out_for_delivery"]),
      ),
    )
    .returning();

  if (!updated) throw new AppError("Order status changed — please refresh.", "CONFLICT");
  return updated;
}

export async function cancelGroceryOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.groceryOrders)
      .where(and(eq(s.groceryOrders.id, input.orderId), eq(s.groceryOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Grocery order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError(
        "Only newly confirmed orders before packing can be self-cancelled for a 100% refund.",
        "CONFLICT",
      );
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.groceryOrders)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.groceryOrders.id, input.orderId),
          eq(s.groceryOrders.userId, input.userId),
          eq(s.groceryOrders.status, "confirmed"),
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
      counterparty: `${existing.chainName} · ${existing.city}`,
      note: `100% grocery order cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllGroceryOrders() {
  const rows = await db
    .select({
      order: s.groceryOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.groceryOrders)
    .leftJoin(s.users, eq(s.groceryOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.groceryOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.groceryOrders.userId, s.wallets.userId))
    .orderBy(desc(s.groceryOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateGroceryOrder(input: {
  orderId: string;
  action: "pack" | "dispatch" | "deliver" | "refund";
}) {
  if (input.action === "pack") {
    const [updated] = await db
      .update(s.groceryOrders)
      .set({ status: "packed" })
      .where(and(eq(s.groceryOrders.id, input.orderId), eq(s.groceryOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked packed.", "CONFLICT");
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.groceryOrders)
      .set({ status: "out_for_delivery" })
      .where(
        and(
          eq(s.groceryOrders.id, input.orderId),
          inArray(s.groceryOrders.status, ["confirmed", "packed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    return updated;
  }

  if (input.action === "deliver") {
    const [updated] = await db
      .update(s.groceryOrders)
      .set({ status: "delivered", deliveredAt: new Date() })
      .where(
        and(
          eq(s.groceryOrders.id, input.orderId),
          inArray(s.groceryOrders.status, ["confirmed", "packed", "out_for_delivery"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order is already delivered or cancelled.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.groceryOrders)
      .where(eq(s.groceryOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Grocery order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.groceryOrders)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.groceryOrders.id, input.orderId),
          inArray(s.groceryOrders.status, ["confirmed", "packed", "out_for_delivery", "delivered"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Order status changed — refresh.", "CONFLICT");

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
      counterparty: `${existing.chainName} · ${existing.city}`,
      note: `100% admin grocery dispute refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
