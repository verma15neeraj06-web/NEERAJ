import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  ALL_JEWELRY_BOUTIQUES,
  JEWELRY_ADDONS,
  JEWELRY_BRANDS,
  JEWELRY_CATEGORIES,
  JEWELRY_ITEMS,
  METAL_OPTIONS,
  quoteJewelryOrder,
  type JewelryAddonLineInput,
  type JewelryFulfillmentMode,
  type JewelryLineInput,
  type MetalOptionId,
} from "../shared/jewelry";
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
  return `GEM-${randomCode(6)}`;
}

function generateAssayCertNo(): string {
  return `GCC-ASSAY-${randomInt(100000, 999999)}`;
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getJewelryCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    brands: JEWELRY_BRANDS,
    categories: JEWELRY_CATEGORIES,
    metals: METAL_OPTIONS,
    items: JEWELRY_ITEMS,
    addons: JEWELRY_ADDONS,
    boutiques: ALL_JEWELRY_BOUTIQUES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listJewelryBoutiques(input: {
  countryCode?: string;
  region?: string;
  brandCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const br = input.brandCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_JEWELRY_BOUTIQUES.filter((b) => {
    if (cc && b.countryCode !== cc) return false;
    if (reg && reg !== "all" && b.region.toLowerCase() !== reg) return false;
    if (br && br !== "ALL" && b.brandCode !== br) return false;
    if (!qText) return true;
    return `${b.boutiqueName} ${b.brandName} ${b.city} ${b.countryName} ${b.countryCode} ${b.hallmarkAuthority}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getJewelryQuote(input: {
  boutiqueId: string;
  metalOption: MetalOptionId;
  fulfillmentMode: JewelryFulfillmentMode;
  items: JewelryLineInput[];
  addons?: JewelryAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteJewelryOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid boutique and add at least one gem, jewelry, or bullion item.");
  }

  const requestedCurrency = (input.currency || quote.boutique.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    coinUsd,
    currency,
    fxRate,
    subtotalLocal: round2(quote.subtotalUsd * fxRate),
    makingFeeLocal: round2(quote.makingFeeUsd * fxRate),
    addonsSubtotalLocal: round2(quote.addonsSubtotalUsd * fxRate),
    shippingFeeLocal: round2(quote.shippingFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function placeJewelryOrder(input: {
  userId: string;
  boutiqueId: string;
  metalOption: MetalOptionId;
  fulfillmentMode: JewelryFulfillmentMode;
  items: JewelryLineInput[];
  addons?: JewelryAddonLineInput[];
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string;
  engravingNote?: string;
  currency?: string;
}) {
  if (input.recipientName.trim().length < 2) {
    throw new AppError("Enter the recipient's full legal name for assay registration.");
  }
  if (input.recipientPhone.trim().length < 6) {
    throw new AppError("Enter a valid contact phone number for insured dispatch verification.");
  }
  if (input.fulfillmentMode === "insured_delivery" && (!input.shippingAddress || input.shippingAddress.trim().length < 6)) {
    throw new AppError("Enter a full delivery address for armored insured courier dispatch.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteJewelryOrder({
    boutiqueId: input.boutiqueId,
    metalOption: input.metalOption,
    fulfillmentMode: input.fulfillmentMode,
    items: input.items,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected boutique or jewelry items are invalid.");
  }

  const requestedCurrency = (input.currency || quote.boutique.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const assayCertNo = generateAssayCertNo();
  const itemsJson = JSON.stringify(quote.items);
  const addonsJson = JSON.stringify(quote.addons);

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before purchasing gems, jewelry, or bullion.", "BAD_REQUEST");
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
      kind: "jewelry_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.boutique.brandName} · ${quote.boutique.city}`,
      note: `${quote.itemCount} gem/jewelry piece(s) · ${quote.totalWeightG} g · ${quote.metal.label} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.jewelryOrders)
      .values({
        userId: input.userId,
        orderRef,
        assayCertNo,
        boutiqueId: quote.boutique.boutiqueId,
        boutiqueName: quote.boutique.boutiqueName,
        brandName: quote.boutique.brandName,
        city: quote.boutique.city,
        countryCode: quote.boutique.countryCode,
        countryName: quote.boutique.countryName,
        hallmarkAuthority: quote.boutique.hallmarkAuthority,
        fulfillmentMode: input.fulfillmentMode,
        metalOption: quote.metal.id,
        metalLabel: quote.metal.label,
        itemsJson,
        addonsJson,
        itemCount: quote.itemCount,
        totalWeightG: quote.totalWeightG,
        recipientName: input.recipientName.trim(),
        recipientPhone: input.recipientPhone.trim(),
        shippingAddress: input.fulfillmentMode === "insured_delivery" ? input.shippingAddress?.trim() || null : null,
        engravingNote: input.engravingNote?.trim() || null,
        subtotalUsd: quote.subtotalUsd,
        makingFeeUsd: quote.makingFeeUsd,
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

export async function listUserJewelryOrders(userId: string) {
  return db
    .select()
    .from(s.jewelryOrders)
    .where(eq(s.jewelryOrders.userId, userId))
    .orderBy(desc(s.jewelryOrders.createdAt));
}

export async function cancelJewelryOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.jewelryOrders)
      .where(and(eq(s.jewelryOrders.id, input.orderId), eq(s.jewelryOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Jewelry order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed orders prior to assay sealing can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.jewelryOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.jewelryOrders.id, input.orderId),
          eq(s.jewelryOrders.userId, input.userId),
          eq(s.jewelryOrders.status, "confirmed"),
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
      note: `100% gems & jewelry cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllJewelryOrders() {
  const rows = await db
    .select({
      order: s.jewelryOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.jewelryOrders)
    .leftJoin(s.users, eq(s.jewelryOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.jewelryOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.jewelryOrders.userId, s.wallets.userId))
    .orderBy(desc(s.jewelryOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateJewelryOrder(input: {
  orderId: string;
  action: "assay" | "dispatch" | "deliver" | "refund";
}) {
  if (input.action === "assay") {
    const [updated] = await db
      .update(s.jewelryOrders)
      .set({ status: "assayed" })
      .where(and(eq(s.jewelryOrders.id, input.orderId), eq(s.jewelryOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked assayed.", "CONFLICT");
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.jewelryOrders)
      .set({ status: "dispatched", dispatchedAt: new Date() })
      .where(
        and(
          eq(s.jewelryOrders.id, input.orderId),
          inArray(s.jewelryOrders.status, ["confirmed", "assayed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    return updated;
  }

  if (input.action === "deliver") {
    const [updated] = await db
      .update(s.jewelryOrders)
      .set({ status: "delivered" })
      .where(
        and(
          eq(s.jewelryOrders.id, input.orderId),
          inArray(s.jewelryOrders.status, ["assayed", "dispatched"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order must be assayed or dispatched before delivery.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.jewelryOrders)
      .where(eq(s.jewelryOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Jewelry order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.jewelryOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.jewelryOrders.id, input.orderId),
          inArray(s.jewelryOrders.status, ["confirmed", "assayed", "dispatched", "delivered"]),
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
      note: `100% admin gems & jewelry refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
