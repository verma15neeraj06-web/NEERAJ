import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  CAB_FLEETS,
  CAB_FLEET_BY_ID,
  CAB_OPERATORS,
  CAB_RIDE_TYPES,
  CAB_VEHICLE_CLASSES,
  quoteCabRides,
  type CabRideType,
  type CabVehicleClass,
} from "../shared/cabs";
import { COIN_USD } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateBookingRef(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
  }
  return `CAB-${out}`;
}

function generateRideOtp(): string {
  return String(randomInt(1000, 9999));
}

const DRIVER_POOL = [
  "Rajesh Sharma",
  "Vikram Nair",
  "Arjun Mehta",
  "Tariq Al-Mansoor",
  "Mohammed Hassan",
  "Oliver Bennett",
  "Jean-Luc Moreau",
  "Lukas Weber",
  "Carlos Mendoza",
  "Kenji Takahashi",
  "David Miller",
  "Mateus Silva",
];

function assignDriverAndVehicle(countryCode: string, vehicleClass: CabVehicleClass, operatorCode: string) {
  const driverName = DRIVER_POOL[randomInt(0, DRIVER_POOL.length)];
  const numTag = String(randomInt(1000, 9999));
  const vehiclePlate = `${countryCode}-${operatorCode.slice(0, 2)}${randomInt(10, 99)}-${numTag}`;
  const modelMap: Record<CabVehicleClass, string> = {
    auto_tuk: "Bajaj RE CNG / Electric Tuk",
    moto_bike: "Honda Activa / Ather EV",
    hatchback_mini: "Suzuki Swift / VW Polo",
    sedan_prime: "Toyota Camry / Hyundai Dzire",
    suv_xl: "Toyota Innova Hycross / Chrysler Pacifica",
    ev_green: "MG ZS EV / Tesla Model 3",
    luxury_chauffeur: "Mercedes-Benz E-Class / BMW 5 Series",
  };
  return {
    driverName,
    vehiclePlate,
    vehicleModel: modelMap[vehicleClass],
  };
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getCabCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    rideTypes: CAB_RIDE_TYPES,
    vehicleClasses: CAB_VEHICLE_CLASSES,
    operators: CAB_OPERATORS,
    fleets: CAB_FLEETS,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function searchCabQuotes(input: {
  userId?: string | null;
  rideType?: CabRideType;
  vehicleClass?: CabVehicleClass;
  distanceKm?: number;
  passengersCount?: number;
  scope?: "all" | "domestic" | "international";
  countryCode?: string;
  operatorCode?: string;
  query?: string;
  currency?: string;
}) {
  const km = Number(input.distanceKm ?? 12);
  if (!Number.isFinite(km) || km < 1 || km > 1200) {
    throw new AppError("Enter a trip distance between 1 km and 1,200 km.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const quotes = quoteCabRides({
    rideType: input.rideType ?? "city_cab",
    vehicleClass: input.vehicleClass ?? "sedan_prime",
    distanceKm: km,
    passengersCount: input.passengersCount ?? 1,
    userCountryCode,
    scope: input.scope ?? "all",
    countryCode: input.countryCode,
    operatorCode: input.operatorCode,
    query: input.query,
    coinUsd,
  }).map((item) => ({
    ...item,
    currency,
    fxRate,
    totalLocal: round2(item.totalUsd * fxRate),
  }));

  return {
    quotes,
    coinUsd,
    currency,
    fxRate,
    userCountryCode,
  };
}

export async function bookCab(input: {
  userId: string;
  fleetId: string;
  rideType: CabRideType;
  vehicleClass: CabVehicleClass;
  distanceKm: number;
  passengersCount: number;
  pickupAddress: string;
  dropoffAddress: string;
  pickupDateTime: string;
  riderName: string;
  riderPhone: string;
  currency?: string;
}) {
  const fleet = CAB_FLEET_BY_ID[input.fleetId];
  if (!fleet) {
    throw new AppError("Selected cab or taxi fleet was not found in the global register.", "NOT_FOUND");
  }
  const pickupAddress = input.pickupAddress.trim();
  if (pickupAddress.length < 3) {
    throw new AppError("Enter a valid pickup location or terminal.");
  }
  const dropoffAddress = input.dropoffAddress.trim();
  if (dropoffAddress.length < 3) {
    throw new AppError("Enter a valid drop-off destination.");
  }
  const riderName = input.riderName.trim();
  if (riderName.length < 2) {
    throw new AppError("Enter the rider's full name.");
  }
  const riderPhone = input.riderPhone.trim();
  if (riderPhone.length < 6) {
    throw new AppError("Enter a valid mobile number for driver dispatch.");
  }

  const km = Number(input.distanceKm);
  if (!Number.isFinite(km) || km < 1 || km > 1200) {
    throw new AppError("Enter a trip distance between 1 km and 1,200 km.");
  }
  const passengersCount = Math.max(1, Math.min(6, Math.floor(input.passengersCount || 1)));

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);

  const [quote] = quoteCabRides({
    rideType: input.rideType,
    vehicleClass: input.vehicleClass,
    distanceKm: km,
    passengersCount,
    userCountryCode,
    coinUsd,
  }).filter((item) => item.fleetId === input.fleetId);

  if (!quote) {
    throw new AppError("Selected cab fare could not be verified for that ride type or passenger count.");
  }

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const bookingRef = generateBookingRef();
  const rideOtp = generateRideOtp();
  const dispatch = assignDriverAndVehicle(fleet.countryCode, quote.vehicleClass, fleet.operatorCode);

  const created = await pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking rides.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot book rides right now.`, "FORBIDDEN");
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
      kind: "cab_booking",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${fleet.operatorName} · ${fleet.city}`,
      note: `${quote.bookingScope === "international" ? "Intl" : "Domestic"} ${quote.vehicleLabel} · ${quote.distanceKm} km · Ref ${bookingRef}`,
      status: "completed",
    });

    const [booking] = await tx
      .insert(s.cabBookings)
      .values({
        userId: input.userId,
        bookingRef,
        rideOtp,
        bookingScope: quote.bookingScope,
        fleetId: fleet.fleetId,
        operatorCode: fleet.operatorCode,
        operatorName: fleet.operatorName,
        rideType: quote.rideType,
        rideTypeLabel: quote.rideTypeLabel,
        vehicleClass: quote.vehicleClass,
        vehicleLabel: quote.vehicleLabel,
        city: fleet.city,
        countryCode: fleet.countryCode,
        countryName: fleet.countryName,
        pickupAddress,
        dropoffAddress,
        pickupDateTime: input.pickupDateTime.trim() || "Immediate Dispatch",
        distanceKm: quote.distanceKm,
        passengersCount,
        riderName,
        riderPhone,
        driverName: dispatch.driverName,
        vehiclePlate: dispatch.vehiclePlate,
        vehicleModel: dispatch.vehicleModel,
        etaMinutes: fleet.etaMinutes,
        currency,
        totalGcc,
        totalUsd,
        totalLocal,
        fxRate,
        status: "dispatched",
        refundedGcc: 0,
      })
      .returning();

    return booking;
  });

  return created;
}

export async function listUserCabBookings(userId: string) {
  return db
    .select()
    .from(s.cabBookings)
    .where(eq(s.cabBookings.userId, userId))
    .orderBy(desc(s.cabBookings.createdAt));
}

export async function startOrCompleteCabRide(input: {
  userId: string;
  bookingId: string;
  action: "start" | "complete";
}) {
  if (input.action === "start") {
    const [updated] = await db
      .update(s.cabBookings)
      .set({
        status: "on_trip",
        startedAt: new Date(),
      })
      .where(
        and(
          eq(s.cabBookings.id, input.bookingId),
          eq(s.cabBookings.userId, input.userId),
          eq(s.cabBookings.status, "dispatched"),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only dispatched rides can verify OTP and start.", "CONFLICT");
    return updated;
  }

  const [updated] = await db
    .update(s.cabBookings)
    .set({
      status: "completed",
      completedAt: new Date(),
    })
    .where(
      and(
        eq(s.cabBookings.id, input.bookingId),
        eq(s.cabBookings.userId, input.userId),
        inArray(s.cabBookings.status, ["dispatched", "on_trip"]),
      ),
    )
    .returning();

  if (!updated) throw new AppError("Ride status changed — please refresh.", "CONFLICT");
  return updated;
}

export async function cancelCabBooking(input: { userId: string; bookingId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cabBookings)
      .where(and(eq(s.cabBookings.id, input.bookingId), eq(s.cabBookings.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Cab booking not found.", "NOT_FOUND");
    if (existing.status !== "dispatched") {
      throw new AppError("Only dispatched rides before trip start can be self-cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cabBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.cabBookings.id, input.bookingId),
          eq(s.cabBookings.userId, input.userId),
          eq(s.cabBookings.status, "dispatched"),
        ),
      )
      .returning();

    if (flipped.length === 0) {
      throw new AppError("Ride status changed — please refresh.", "CONFLICT");
    }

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
      counterparty: `${existing.operatorName} · ${existing.city}`,
      note: `100% cab ride cancellation refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllCabBookings() {
  const rows = await db
    .select({
      booking: s.cabBookings,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.cabBookings)
    .leftJoin(s.users, eq(s.cabBookings.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.cabBookings.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.cabBookings.userId, s.wallets.userId))
    .orderBy(desc(s.cabBookings.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.booking,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateCabBooking(input: {
  bookingId: string;
  action: "complete" | "refund";
}) {
  if (input.action === "complete") {
    const [updated] = await db
      .update(s.cabBookings)
      .set({ status: "completed", completedAt: new Date() })
      .where(
        and(
          eq(s.cabBookings.id, input.bookingId),
          inArray(s.cabBookings.status, ["dispatched", "on_trip"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only dispatched or on-trip rides can be marked completed.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cabBookings)
      .where(eq(s.cabBookings.id, input.bookingId))
      .limit(1);

    if (!existing) throw new AppError("Cab booking not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Ride is already cancelled.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cabBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.cabBookings.id, input.bookingId),
          inArray(s.cabBookings.status, ["dispatched", "on_trip", "completed"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Ride status changed — refresh.", "CONFLICT");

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
      counterparty: `${existing.operatorName} · ${existing.city}`,
      note: `100% admin ride dispute refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
