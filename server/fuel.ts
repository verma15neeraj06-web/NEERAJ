import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  FUEL_BRANDS,
  FUEL_GRADES,
  FUEL_GRADE_BY_ID,
  FUEL_STATIONS,
  FUEL_STATION_BY_ID,
  quoteFuelStations,
  type FuelGrade,
} from "../shared/fuel";
import { COIN_USD } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

const RCPT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateReceiptNumber(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += RCPT_ALPHABET[randomInt(0, RCPT_ALPHABET.length)];
  }
  return `FUEL-${code}`;
}

function generateAuthCode(): string {
  return `${randomInt(1000, 9999)}-${randomInt(1000, 9999)}`;
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getFuelCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    brands: FUEL_BRANDS,
    grades: FUEL_GRADES,
    stations: FUEL_STATIONS,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function searchFuelQuotes(input: {
  userId?: string | null;
  gradeId: FuelGrade["id"];
  quantityUnits: number;
  scope?: "all" | "domestic" | "international";
  countryCode?: string;
  brandCode?: string;
  query?: string;
  currency?: string;
}) {
  const qty = Number(input.quantityUnits);
  if (!Number.isFinite(qty) || qty < 1 || qty > 5000) {
    throw new AppError("Enter a fuel quantity between 1 and 5,000 units.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const quotes = quoteFuelStations({
    gradeId: input.gradeId,
    quantityUnits: qty,
    userCountryCode,
    scope: input.scope ?? "all",
    countryCode: input.countryCode,
    brandCode: input.brandCode,
    query: input.query,
    coinUsd,
  }).map((item) => ({
    ...item,
    currency,
    fxRate,
    totalLocal: round2(item.totalUsd * fxRate),
    unitPriceLocal: round2(item.unitPriceUsd * fxRate),
  }));

  return {
    quotes,
    coinUsd,
    currency,
    fxRate,
    userCountryCode,
  };
}

export async function purchaseFuel(input: {
  userId: string;
  stationId: string;
  gradeId: FuelGrade["id"];
  quantityUnits: number;
  pumpNumber: string;
  vehiclePlate?: string | null;
  currency?: string;
}) {
  const station = FUEL_STATION_BY_ID[input.stationId.trim()];
  if (!station) throw new AppError("Selected petrol/gas station was not found.", "NOT_FOUND");
  const grade = FUEL_GRADE_BY_ID[input.gradeId];
  if (!grade || !station.availableGrades.includes(grade.id)) {
    throw new AppError(`${grade?.label ?? input.gradeId} is not available at ${station.stationName}.`);
  }

  const qty = round2(Number(input.quantityUnits));
  if (!Number.isFinite(qty) || qty < 1 || qty > 5000) {
    throw new AppError("Enter a valid fuel quantity between 1 and 5,000 units.");
  }

  const pumpNum = input.pumpNumber.trim().slice(0, 24) || "Bay 01";
  const plate = input.vehiclePlate?.trim().toUpperCase().slice(0, 24) || null;

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);
  const purchaseScope = station.countryCode === userCountryCode ? "domestic" : "international";

  const [canonicalQuote] = quoteFuelStations({
    gradeId: grade.id,
    quantityUnits: qty,
    userCountryCode,
    scope: "all",
    countryCode: station.countryCode,
    brandCode: station.brandCode,
    coinUsd,
  }).filter((qItem) => qItem.stationId === station.stationId);

  if (!canonicalQuote) {
    throw new AppError("Station pump pricing could not be verified. Please refresh.");
  }

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(canonicalQuote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const receiptNumber = generateReceiptNumber();
  const authCode = generateAuthCode();

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before purchasing fuel.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot authorize pump purchases.`, "FORBIDDEN");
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
      kind: "fuel_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${station.brandName} · ${station.stationName}`,
      note: `${purchaseScope === "international" ? "Intl" : "Domestic"} fuel · ${qty} ${grade.unit} ${grade.shortLabel} (${station.city}, ${station.countryCode}) · ${receiptNumber}`,
      status: "completed",
    });

    const [purchase] = await tx
      .insert(s.fuelPurchases)
      .values({
        userId: input.userId,
        receiptNumber,
        authCode,
        purchaseScope,
        brandCode: station.brandCode,
        brandName: station.brandName,
        stationId: station.stationId,
        stationName: station.stationName,
        city: station.city,
        countryCode: station.countryCode,
        countryName: station.countryName,
        fuelGrade: grade.id,
        fuelLabel: grade.label,
        unitLabel: grade.unit,
        pumpNumber: pumpNum,
        vehiclePlate: plate,
        quantityUnits: qty,
        unitPriceUsd: canonicalQuote.unitPriceUsd,
        currency,
        totalGcc,
        totalUsd,
        totalLocal,
        fxRate,
        status: "authorized",
        refundedGcc: 0,
      })
      .returning();

    return purchase;
  });
}

export async function listUserFuelPurchases(userId: string) {
  return db
    .select()
    .from(s.fuelPurchases)
    .where(eq(s.fuelPurchases.userId, userId))
    .orderBy(desc(s.fuelPurchases.createdAt));
}

export async function markFuelDispensed(input: { userId: string; purchaseId: string }) {
  const [updated] = await db
    .update(s.fuelPurchases)
    .set({ status: "dispensed", dispensedAt: new Date() })
    .where(
      and(
        eq(s.fuelPurchases.id, input.purchaseId),
        eq(s.fuelPurchases.userId, input.userId),
        eq(s.fuelPurchases.status, "authorized"),
      ),
    )
    .returning();

  if (!updated) {
    throw new AppError("Only an active unused pump authorization can be marked dispensed.", "CONFLICT");
  }
  return updated;
}

export async function cancelFuelPurchase(input: { userId: string; purchaseId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.fuelPurchases)
      .where(and(eq(s.fuelPurchases.id, input.purchaseId), eq(s.fuelPurchases.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Fuel voucher not found.", "NOT_FOUND");
    if (existing.status !== "authorized") {
      throw new AppError(`Cannot cancel a pump voucher that is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.fuelPurchases)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.fuelPurchases.id, input.purchaseId),
          eq(s.fuelPurchases.userId, input.userId),
          eq(s.fuelPurchases.status, "authorized"),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Voucher status changed — please refresh.", "CONFLICT");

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
      counterparty: `${existing.brandName} · ${existing.stationName}`,
      note: `100% unused pump refund · ${existing.receiptNumber} (${existing.city}, ${existing.countryCode})`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllFuelPurchases() {
  const rows = await db
    .select({
      purchase: s.fuelPurchases,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.fuelPurchases)
    .leftJoin(s.users, eq(s.fuelPurchases.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.fuelPurchases.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.fuelPurchases.userId, s.wallets.userId))
    .orderBy(desc(s.fuelPurchases.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.purchase,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateFuelPurchase(input: {
  purchaseId: string;
  action: "complete" | "refund";
}) {
  if (input.action === "complete") {
    const [updated] = await db
      .update(s.fuelPurchases)
      .set({ status: "completed", dispensedAt: sql`coalesce(${s.fuelPurchases.dispensedAt}, now())` })
      .where(
        and(
          eq(s.fuelPurchases.id, input.purchaseId),
          inArray(s.fuelPurchases.status, ["authorized", "dispensed"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only authorized or dispensed vouchers can be marked settled.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.fuelPurchases)
      .where(eq(s.fuelPurchases.id, input.purchaseId))
      .limit(1);

    if (!existing) throw new AppError("Fuel voucher not found.", "NOT_FOUND");
    if (existing.status !== "authorized" && existing.status !== "dispensed") {
      throw new AppError(`Voucher is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.fuelPurchases)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.fuelPurchases.id, input.purchaseId),
          inArray(s.fuelPurchases.status, ["authorized", "dispensed"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Voucher status changed — refresh.", "CONFLICT");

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
      counterparty: `${existing.brandName} · ${existing.stationName}`,
      note: `100% admin station settlement refund · ${existing.receiptNumber}`,
      status: "completed",
    });

    return flipped[0];
  });
}
