import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  CABIN_CLASSES,
  MARITIME_ADDONS,
  MARITIME_OPERATORS,
  MARITIME_PORTS,
  MARITIME_VOYAGES,
  VESSEL_TYPES,
  quoteMaritimeBooking,
  type CabinClassId,
  type MaritimeAddonLineInput,
  type MaritimePassengerInput,
  type VesselTypeId,
} from "../shared/maritime";
import { COIN_USD, COUNTRIES } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateBookingRef(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
  }
  return `SEA-${out}`;
}

function generateBoardingPassNo(): string {
  return `IMO-${randomInt(100000, 999999)}`;
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getShipCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    operators: MARITIME_OPERATORS,
    vesselTypes: VESSEL_TYPES,
    cabinClasses: CABIN_CLASSES,
    addons: MARITIME_ADDONS,
    ports: MARITIME_PORTS,
    voyages: MARITIME_VOYAGES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listShipPorts(input: {
  countryCode?: string;
  region?: string;
  kind?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const k = input.kind?.trim().toLowerCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return MARITIME_PORTS.filter((p) => {
    if (cc && p.countryCode !== cc) return false;
    if (reg && reg !== "all" && p.region.toLowerCase() !== reg) return false;
    if (k && k !== "all" && p.kind.toLowerCase() !== k) return false;
    if (!qText) return true;
    return `${p.portName} ${p.portCode} ${p.city} ${p.countryName} ${p.countryCode} ${p.defaultOperatorName}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getShipQuote(input: {
  voyageMode: "scheduled" | "custom_route";
  voyageId?: string;
  originPortId?: string;
  destPortId?: string;
  vesselType?: VesselTypeId;
  cabinClass: CabinClassId;
  tripType: "one_way" | "round_trip";
  passengersCount: number;
  addons?: MaritimeAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteMaritimeBooking({
    ...input,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Select a valid scheduled voyage or two distinct ports.");
  }

  const requestedCurrency = (input.currency || quote.originPort.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    coinUsd,
    currency,
    fxRate,
    baseFareLocal: round2(quote.baseFareUsd * fxRate),
    addonsSubtotalLocal: round2(quote.addonsSubtotalUsd * fxRate),
    portFeeLocal: round2(quote.portFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function bookShipVoyage(input: {
  userId: string;
  voyageMode: "scheduled" | "custom_route";
  voyageId?: string;
  originPortId?: string;
  destPortId?: string;
  vesselType?: VesselTypeId;
  cabinClass: CabinClassId;
  tripType: "one_way" | "round_trip";
  departureDate: string;
  returnDate?: string;
  passengers: MaritimePassengerInput[];
  addons?: MaritimeAddonLineInput[];
  currency?: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.departureDate)) {
    throw new AppError("Pick a valid departure date (YYYY-MM-DD).");
  }
  const cleanPassengers = input.passengers
    .map((p) => ({
      fullName: p.fullName.trim(),
      passportOrId: p.passportOrId.trim().toUpperCase(),
      nationality: p.nationality.trim() || "Global",
    }))
    .filter((p) => p.fullName.length >= 2 && p.passportOrId.length >= 3);

  if (cleanPassengers.length === 0 || cleanPassengers.length > 20) {
    throw new AppError("Enter full name and passport/ID for 1–20 passengers.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical fares server-side.
  const quote = quoteMaritimeBooking({
    voyageMode: input.voyageMode,
    voyageId: input.voyageId,
    originPortId: input.originPortId,
    destPortId: input.destPortId,
    vesselType: input.vesselType,
    cabinClass: input.cabinClass,
    tripType: input.tripType,
    passengersCount: cleanPassengers.length,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected voyage or port pair is invalid.");
  }

  const requestedCurrency = (input.currency || quote.originPort.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const bookingRef = generateBookingRef();
  const boardingPassNo = generateBoardingPassNo();
  const passengersJson = JSON.stringify(cleanPassengers);
  const addonsJson = JSON.stringify(quote.addons);

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking sea voyages.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot make bookings right now.`, "FORBIDDEN");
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
      kind: "ship_booking",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.operatorName} · ${quote.originPort.city}`,
      note: `${quote.voyageName} · ${cleanPassengers.length} pax · ${quote.cabin.label} · Ref ${bookingRef}`,
      status: "completed",
    });

    const [booking] = await tx
      .insert(s.shipBookings)
      .values({
        userId: input.userId,
        bookingRef,
        boardingPassNo,
        voyageMode: input.voyageMode,
        voyageId: input.voyageMode === "scheduled" ? input.voyageId ?? null : null,
        voyageName: quote.voyageName,
        operatorCode: quote.operatorCode,
        operatorName: quote.operatorName,
        vesselType: quote.vesselType,
        vesselName: quote.vesselName,
        originPortId: quote.originPort.portId,
        originPortName: quote.originPort.portName,
        originCountryCode: quote.originPort.countryCode,
        destPortId: quote.destPort.portId,
        destPortName: quote.destPort.portName,
        destCountryCode: quote.destPort.countryCode,
        departureDate: input.departureDate,
        returnDate: input.tripType === "round_trip" && input.returnDate ? input.returnDate : null,
        tripType: input.tripType,
        cabinClass: quote.cabin.id,
        cabinLabel: quote.cabin.label,
        distanceNm: quote.distanceNm,
        durationLabel: quote.durationLabel,
        passengersCount: cleanPassengers.length,
        passengersJson,
        addonsJson,
        baseFareUsd: quote.baseFareUsd,
        addonsSubtotalUsd: quote.addonsSubtotalUsd,
        portFeeUsd: quote.portFeeUsd,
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

    return booking;
  });
}

export async function listUserShipBookings(userId: string) {
  return db
    .select()
    .from(s.shipBookings)
    .where(eq(s.shipBookings.userId, userId))
    .orderBy(desc(s.shipBookings.createdAt));
}

export async function checkInShipBooking(input: { userId: string; bookingId: string }) {
  const [updated] = await db
    .update(s.shipBookings)
    .set({ status: "checked_in", checkedInAt: new Date() })
    .where(
      and(
        eq(s.shipBookings.id, input.bookingId),
        eq(s.shipBookings.userId, input.userId),
        eq(s.shipBookings.status, "confirmed"),
      ),
    )
    .returning();
  if (!updated) throw new AppError("Voyage is already checked in, boarded, or cancelled.", "CONFLICT");
  return updated;
}

export async function cancelShipBooking(input: { userId: string; bookingId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.shipBookings)
      .where(and(eq(s.shipBookings.id, input.bookingId), eq(s.shipBookings.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Ship booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed voyages before check-in can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.shipBookings)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.shipBookings.id, input.bookingId),
          eq(s.shipBookings.userId, input.userId),
          eq(s.shipBookings.status, "confirmed"),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Booking status changed — please refresh.", "CONFLICT");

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
      counterparty: `${existing.operatorName} · ${existing.originPortName}`,
      note: `100% sea voyage cancellation refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllShipBookings() {
  const rows = await db
    .select({
      booking: s.shipBookings,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.shipBookings)
    .leftJoin(s.users, eq(s.shipBookings.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.shipBookings.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.shipBookings.userId, s.wallets.userId))
    .orderBy(desc(s.shipBookings.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.booking,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateShipBooking(input: {
  bookingId: string;
  action: "check_in" | "board" | "refund";
}) {
  if (input.action === "check_in") {
    const [updated] = await db
      .update(s.shipBookings)
      .set({ status: "checked_in", checkedInAt: new Date() })
      .where(and(eq(s.shipBookings.id, input.bookingId), eq(s.shipBookings.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed bookings can be checked in.", "CONFLICT");
    return updated;
  }

  if (input.action === "board") {
    const [updated] = await db
      .update(s.shipBookings)
      .set({ status: "boarded", checkedInAt: new Date() })
      .where(
        and(
          eq(s.shipBookings.id, input.bookingId),
          inArray(s.shipBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Booking cannot be marked boarded from its current status.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.shipBookings)
      .where(eq(s.shipBookings.id, input.bookingId))
      .limit(1);

    if (!existing) throw new AppError("Ship booking not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Booking is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.shipBookings)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.shipBookings.id, input.bookingId),
          inArray(s.shipBookings.status, ["confirmed", "checked_in", "boarded"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Booking status changed — please refresh.", "CONFLICT");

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
      counterparty: `${existing.operatorName} · ${existing.originPortName}`,
      note: `100% admin sea voyage refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
