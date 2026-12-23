import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  DIGITAL_ADDONS,
  DIGITAL_PROVIDERS,
  DIGITAL_SERVICE_PLANS,
  GOOGLE_COUNTRY_HUBS,
  SERVICE_CATEGORIES,
  quoteDigitalServiceOrder,
  type BillingCycleId,
  type DigitalAddonLineInput,
} from "../shared/googleServices";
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
  return `GSV-${randomCode(6)}`;
}

function generateLicenseKey(providerCode: string): string {
  const p = providerCode.replace(/[^A-Z]/g, "").slice(0, 4).padEnd(4, "X");
  return `GCC-${p}-${randomCode(4)}-${randomCode(4)}`;
}

function computeRenewalDate(startDate: string, cycle: BillingCycleId): string | null {
  if (cycle === "one_time") return null;
  const d = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  if (cycle === "annual") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "US";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "US").trim().toUpperCase();
}

export async function getGoogleServicesCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    providers: DIGITAL_PROVIDERS,
    categories: SERVICE_CATEGORIES,
    plans: DIGITAL_SERVICE_PLANS,
    addons: DIGITAL_ADDONS,
    hubs: GOOGLE_COUNTRY_HUBS,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listCountryHubs(input: {
  region?: string;
  countryCode?: string;
  query?: string;
}) {
  const reg = input.region?.trim().toLowerCase() || "";
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return GOOGLE_COUNTRY_HUBS.filter((h) => {
    if (cc && h.countryCode !== cc) return false;
    if (reg && reg !== "all" && h.region.toLowerCase() !== reg) return false;
    if (!qText) return true;
    return `${h.countryName} ${h.countryCode} ${h.region} ${h.billingEntity} ${h.cloudRegion} ${h.taxLabel} ${h.complianceNote}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getGoogleServiceQuote(input: {
  countryCode: string;
  serviceSku: string;
  billingCycle: BillingCycleId;
  quantity: number;
  addons?: DigitalAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteDigitalServiceOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid country and digital service plan.");
  }

  const requestedCurrency = (input.currency || quote.hub.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    coinUsd,
    currency,
    fxRate,
    planSubtotalLocal: round2(quote.planSubtotalUsd * fxRate),
    addonsSubtotalLocal: round2(quote.addonsSubtotalUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function bookDigitalService(input: {
  userId: string;
  countryCode: string;
  serviceSku: string;
  billingCycle: BillingCycleId;
  quantity: number;
  targetAccountEmail: string;
  organizationName?: string;
  domainName?: string;
  startDate: string;
  addons?: DigitalAddonLineInput[];
  currency?: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) {
    throw new AppError("Pick a valid activation date (YYYY-MM-DD).");
  }
  const email = input.targetAccountEmail.trim().toLowerCase();
  if (!email.includes("@") || email.length < 5) {
    throw new AppError("Enter a valid Google or service account email for provisioning.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical pricing server-side.
  const quote = quoteDigitalServiceOrder({
    countryCode: input.countryCode,
    serviceSku: input.serviceSku,
    billingCycle: input.billingCycle,
    quantity: input.quantity,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected country or service plan is invalid.");
  }

  const requestedCurrency = (input.currency || quote.hub.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const licenseKey = generateLicenseKey(quote.plan.providerCode);
  const renewalDate = computeRenewalDate(input.startDate, quote.billingCycle);
  const addonsJson = JSON.stringify(quote.addons);

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking Google or digital services.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot place orders right now.`, "FORBIDDEN");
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
      kind: "google_service",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.plan.providerName} · ${quote.hub.countryName}`,
      note: `${quote.plan.serviceName} (${quote.plan.planName}) × ${quote.quantity} · ${quote.billingCycle} · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.digitalServiceOrders)
      .values({
        userId: input.userId,
        orderRef,
        licenseKey,
        countryCode: quote.hub.countryCode,
        countryName: quote.hub.countryName,
        billingEntity: quote.hub.billingEntity,
        cloudRegion: quote.hub.cloudRegion,
        taxLabel: quote.taxLabel,
        providerCode: quote.plan.providerCode,
        providerName: quote.plan.providerName,
        category: quote.plan.category,
        serviceSku: quote.plan.sku,
        serviceName: quote.plan.serviceName,
        planName: quote.plan.planName,
        billingCycle: quote.billingCycle,
        quantity: quote.quantity,
        targetAccountEmail: email,
        organizationName: input.organizationName?.trim() || null,
        domainName: input.domainName?.trim().toLowerCase() || null,
        startDate: input.startDate,
        renewalDate,
        addonsJson,
        planSubtotalUsd: quote.planSubtotalUsd,
        addonsSubtotalUsd: quote.addonsSubtotalUsd,
        taxPct: quote.taxPct,
        taxUsd: quote.taxUsd,
        currency,
        totalGcc,
        totalUsd,
        totalLocal,
        fxRate,
        status: "active",
        refundedGcc: 0,
      })
      .returning();

    return order;
  });
}

export async function listUserOrders(userId: string) {
  return db
    .select()
    .from(s.digitalServiceOrders)
    .where(eq(s.digitalServiceOrders.userId, userId))
    .orderBy(desc(s.digitalServiceOrders.createdAt));
}

export async function cancelUserOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.digitalServiceOrders)
      .where(and(eq(s.digitalServiceOrders.id, input.orderId), eq(s.digitalServiceOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Service order not found.", "NOT_FOUND");
    if (existing.status !== "active") {
      throw new AppError("Only active orders before provisioning can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.digitalServiceOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.digitalServiceOrders.id, input.orderId),
          eq(s.digitalServiceOrders.userId, input.userId),
          eq(s.digitalServiceOrders.status, "active"),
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
      counterparty: `${existing.providerName} · ${existing.countryName}`,
      note: `100% digital service cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllOrders() {
  const rows = await db
    .select({
      order: s.digitalServiceOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.digitalServiceOrders)
    .leftJoin(s.users, eq(s.digitalServiceOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.digitalServiceOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.digitalServiceOrders.userId, s.wallets.userId))
    .orderBy(desc(s.digitalServiceOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateOrder(input: {
  orderId: string;
  action: "provision" | "suspend" | "refund";
}) {
  if (input.action === "provision") {
    const [updated] = await db
      .update(s.digitalServiceOrders)
      .set({ status: "provisioned", provisionedAt: new Date() })
      .where(
        and(
          eq(s.digitalServiceOrders.id, input.orderId),
          inArray(s.digitalServiceOrders.status, ["active", "suspended"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only active or suspended orders can be provisioned.", "CONFLICT");
    return updated;
  }

  if (input.action === "suspend") {
    const [updated] = await db
      .update(s.digitalServiceOrders)
      .set({ status: "suspended" })
      .where(
        and(
          eq(s.digitalServiceOrders.id, input.orderId),
          inArray(s.digitalServiceOrders.status, ["active", "provisioned"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only active or provisioned orders can be suspended.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.digitalServiceOrders)
      .where(eq(s.digitalServiceOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Service order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.digitalServiceOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.digitalServiceOrders.id, input.orderId),
          inArray(s.digitalServiceOrders.status, ["active", "provisioned", "suspended"]),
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
      counterparty: `${existing.providerName} · ${existing.countryName}`,
      note: `100% admin digital service refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
