import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  AIRCRAFT_BY_ID,
  AIRCRAFT_FLEET,
  AIRLINES,
  AIRPORTS,
  CABIN_CLASSES,
  searchWorldFlights,
  type CabinClass,
  type FlightOffer,
} from "../shared/aviation";
import { COIN_USD } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

const PNR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generatePnr(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += PNR_ALPHABET[randomInt(0, PNR_ALPHABET.length)];
  }
  return out;
}

function generateEticketNumber(): string {
  const a = String(randomInt(10000, 99999));
  const b = String(randomInt(10000, 99999));
  return `901-${a}${b}`;
}

function defaultSeatForIndex(idx: number, cabinClass: CabinClass): string {
  const startRow = cabinClass === "first" ? 1 : cabinClass === "business" ? 3 : cabinClass === "premium_economy" ? 10 : 16;
  const cols = cabinClass === "first" ? ["A", "F"] : cabinClass === "business" ? ["A", "D", "F", "K"] : ["A", "B", "C", "D", "E", "F"];
  const row = startRow + Math.floor(idx / cols.length);
  const col = cols[idx % cols.length];
  return `${row}${col}`;
}

export type PassengerInput = {
  fullName: string;
  passportOrId: string;
  nationality: string;
  seat?: string;
};

export type StoredPassenger = {
  fullName: string;
  passportOrId: string;
  nationality: string;
  seat: string;
};

export async function getAviationCatalog() {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  return {
    airports: AIRPORTS,
    airlines: AIRLINES,
    aircraft: AIRCRAFT_FLEET,
    cabinClasses: CABIN_CLASSES,
    coinUsd,
    market,
  };
}

export async function searchFlights(input: {
  originIata: string;
  destIata: string;
  departureDate: string;
  returnDate?: string | null;
  tripType?: "one_way" | "round_trip";
  cabinClass: CabinClass;
  passengers: number;
  airlineCode?: string;
  aircraftId?: string;
  scope?: "all" | "domestic" | "international";
  nonStopOnly?: boolean;
  currency?: string;
}) {
  const originIata = input.originIata.trim().toUpperCase();
  const destIata = input.destIata.trim().toUpperCase();
  if (originIata === destIata) {
    throw new AppError("Origin and destination airports must be different.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.departureDate)) {
    throw new AppError("Enter a valid departure date (YYYY-MM-DD).");
  }
  if (input.tripType === "round_trip" && input.returnDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.returnDate) || input.returnDate < input.departureDate) {
      throw new AppError("Return date must be on or after the departure date.");
    }
  }

  const paxCount = Math.max(1, Math.min(6, Math.floor(input.passengers || 1)));
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const offers: FlightOffer[] = searchWorldFlights({
    originIata,
    destIata,
    departureDate: input.departureDate,
    cabinClass: input.cabinClass,
    passengers: paxCount,
    airlineCode: input.airlineCode?.trim() || undefined,
    aircraftId: input.aircraftId?.trim() || undefined,
    scope: input.scope ?? "all",
    nonStopOnly: Boolean(input.nonStopOnly),
    coinUsd,
  });

  const isRoundTrip = input.tripType === "round_trip" && Boolean(input.returnDate);
  const tripMultiplier = isRoundTrip ? 1.92 : 1;

  const enriched = offers.map((o) => {
    const spec = AIRCRAFT_BY_ID[o.aircraftId];
    const totalUsd = round2(o.usdPerPassenger * paxCount * tripMultiplier);
    const totalGcc = round4(totalUsd / coinUsd);
    const totalLocal = round2(totalUsd * fxRate);
    return {
      ...o,
      tripType: isRoundTrip ? ("round_trip" as const) : ("one_way" as const),
      returnDate: isRoundTrip ? input.returnDate ?? null : null,
      passengersCount: paxCount,
      totalUsd,
      totalGcc,
      totalLocal,
      currency,
      fxRate,
      aircraftSpecs: spec ?? null,
    };
  });

  return {
    offers: enriched,
    coinUsd,
    currency,
    fxRate,
    passengersCount: paxCount,
    tripType: isRoundTrip ? ("round_trip" as const) : ("one_way" as const),
  };
}

export async function bookFlight(input: {
  userId: string;
  offerId: string;
  originIata: string;
  destIata: string;
  departureDate: string;
  returnDate?: string | null;
  tripType: "one_way" | "round_trip";
  cabinClass: CabinClass;
  airlineCode?: string;
  aircraftId?: string;
  scope?: "all" | "domestic" | "international";
  currency?: string;
  passengers: PassengerInput[];
  contactEmail: string;
  contactPhone?: string | null;
}) {
  if (!input.passengers || input.passengers.length < 1 || input.passengers.length > 6) {
    throw new AppError("Enter between 1 and 6 passengers.");
  }
  const email = input.contactEmail.trim();
  if (!email || !email.includes("@")) {
    throw new AppError("Enter a valid contact email address for e-ticket delivery.");
  }

  const sanitizedPassengers: StoredPassenger[] = input.passengers.map((p, idx) => {
    const fullName = p.fullName.trim();
    const passportOrId = p.passportOrId.trim().toUpperCase();
    const nationality = p.nationality.trim().toUpperCase();
    if (!fullName || fullName.length < 2) {
      throw new AppError(`Passenger ${idx + 1} full name is required.`);
    }
    if (!passportOrId || passportOrId.length < 4) {
      throw new AppError(`Passenger ${idx + 1} passport or government ID is required.`);
    }
    if (!nationality || nationality.length < 2) {
      throw new AppError(`Passenger ${idx + 1} nationality is required.`);
    }
    const rawSeat = (p.seat ?? "").trim().toUpperCase();
    const seat = /^[0-9]{1,2}[A-K]$/.test(rawSeat) ? rawSeat : defaultSeatForIndex(idx, input.cabinClass);
    return { fullName, passportOrId, nationality, seat };
  });

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Recompute the canonical offer on the server (never trust client-supplied prices).
  const candidateOffers = searchWorldFlights({
    originIata: input.originIata.trim().toUpperCase(),
    destIata: input.destIata.trim().toUpperCase(),
    departureDate: input.departureDate,
    cabinClass: input.cabinClass,
    passengers: sanitizedPassengers.length,
    airlineCode: input.airlineCode?.trim() || undefined,
    aircraftId: input.aircraftId?.trim() || undefined,
    scope: input.scope ?? "all",
    nonStopOnly: false,
    coinUsd,
  });

  const offer = candidateOffers.find((o) => o.offerId === input.offerId);
  if (!offer) {
    throw new AppError("Selected flight schedule could not be verified. Please refresh your search and try again.");
  }

  const isRoundTrip = input.tripType === "round_trip";
  if (isRoundTrip && (!input.returnDate || input.returnDate < input.departureDate)) {
    throw new AppError("A valid return date on or after the departure date is required for round-trip bookings.");
  }
  const tripMultiplier = isRoundTrip ? 1.92 : 1;
  const paxCount = sanitizedPassengers.length;
  const totalUsd = round4(offer.usdPerPassenger * paxCount * tripMultiplier);
  const totalGcc = round4(totalUsd / coinUsd);

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;
  const totalLocal = round4(totalUsd * fxRate);

  const pnr = generatePnr();
  const eticketNumber = generateEticketNumber();

  const created = await pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking flights.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot book flights right now.`, "FORBIDDEN");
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
    const routeTag = `${offer.originIata} → ${offer.destIata}`;

    await tx.insert(s.ledger).values({
      userId: input.userId,
      kind: "flight_booking",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${offer.airlineName} · ${offer.flightNumber}`,
      note: `${offer.bookingType === "international" ? "Intl" : "Domestic"} flight ${routeTag} · PNR ${pnr} · ${offer.aircraftModel}`,
      status: "completed",
    });

    const [booking] = await tx
      .insert(s.flightBookings)
      .values({
        userId: input.userId,
        pnr,
        eticketNumber,
        bookingType: offer.bookingType,
        tripType: input.tripType,
        airlineCode: offer.airlineCode,
        airlineName: offer.airlineName,
        flightNumber: offer.flightNumber,
        aircraftModel: offer.aircraftModel,
        originIata: offer.originIata,
        originCity: offer.originCity,
        originCountry: offer.originCountry,
        destIata: offer.destIata,
        destCity: offer.destCity,
        destCountry: offer.destCountry,
        departureDate: offer.departureDate,
        returnDate: isRoundTrip ? input.returnDate ?? null : null,
        departureTime: offer.departureTime,
        arrivalTime: offer.arrivalTime,
        nextDayArrival: offer.nextDayArrival,
        durationMinutes: offer.durationMinutes,
        distanceKm: offer.distanceKm,
        stops: offer.stops,
        viaAirport: offer.viaAirport,
        terminal: offer.terminal,
        gate: offer.gate,
        cabinClass: offer.cabinClass,
        baggageAllowance: offer.baggageAllowance,
        passengersCount: paxCount,
        passengers: sanitizedPassengers,
        contactEmail: email,
        contactPhone: input.contactPhone?.trim() || null,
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

  return created;
}

export async function listUserBookings(userId: string) {
  return db
    .select()
    .from(s.flightBookings)
    .where(eq(s.flightBookings.userId, userId))
    .orderBy(desc(s.flightBookings.createdAt));
}

export async function checkInFlight(input: { userId: string; bookingId: string; seats?: string[] }) {
  const [existing] = await db
    .select()
    .from(s.flightBookings)
    .where(and(eq(s.flightBookings.id, input.bookingId), eq(s.flightBookings.userId, input.userId)))
    .limit(1);

  if (!existing) throw new AppError("Flight booking not found.", "NOT_FOUND");
  if (existing.status === "cancelled" || existing.status === "completed") {
    throw new AppError(`Cannot check in for a ${existing.status} flight.`, "CONFLICT");
  }

  const passengers = Array.isArray(existing.passengers) ? (existing.passengers as StoredPassenger[]) : [];
  const nextPassengers = passengers.map((p, idx) => {
    const candidate = input.seats?.[idx]?.trim().toUpperCase() ?? "";
    const seat = /^[0-9]{1,2}[A-K]$/.test(candidate)
      ? candidate
      : p.seat || defaultSeatForIndex(idx, existing.cabinClass as CabinClass);
    return { ...p, seat };
  });

  const [updated] = await db
    .update(s.flightBookings)
    .set({
      status: "checked_in",
      passengers: nextPassengers,
    })
    .where(
      and(
        eq(s.flightBookings.id, input.bookingId),
        eq(s.flightBookings.userId, input.userId),
        inArray(s.flightBookings.status, ["confirmed", "checked_in"]),
      ),
    )
    .returning();

  if (!updated) throw new AppError("Booking status changed — please refresh.", "CONFLICT");
  return updated;
}

export async function cancelFlightBooking(input: { userId: string; bookingId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.flightBookings)
      .where(and(eq(s.flightBookings.id, input.bookingId), eq(s.flightBookings.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Flight booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed" && existing.status !== "checked_in") {
      throw new AppError(`This booking is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc) * 0.9);
    const flipped = await tx
      .update(s.flightBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.flightBookings.id, input.bookingId),
          eq(s.flightBookings.userId, input.userId),
          inArray(s.flightBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();

    if (flipped.length === 0) {
      throw new AppError("Booking was already updated — please refresh.", "CONFLICT");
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
      counterparty: `${existing.airlineName} · ${existing.flightNumber}`,
      note: `90% cancellation refund · PNR ${existing.pnr} (${existing.originIata} → ${existing.destIata})`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllFlightBookings() {
  const rows = await db
    .select({
      booking: s.flightBookings,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.flightBookings)
    .leftJoin(s.users, eq(s.flightBookings.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.flightBookings.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.flightBookings.userId, s.wallets.userId))
    .orderBy(desc(s.flightBookings.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.booking,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateFlightBooking(input: {
  bookingId: string;
  action: "complete" | "refund";
}) {
  if (input.action === "complete") {
    const [updated] = await db
      .update(s.flightBookings)
      .set({ status: "completed" })
      .where(
        and(
          eq(s.flightBookings.id, input.bookingId),
          inArray(s.flightBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only confirmed or checked-in bookings can be marked completed.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.flightBookings)
      .where(eq(s.flightBookings.id, input.bookingId))
      .limit(1);

    if (!existing) throw new AppError("Flight booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed" && existing.status !== "checked_in") {
      throw new AppError(`Booking is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.flightBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.flightBookings.id, input.bookingId),
          inArray(s.flightBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Booking status changed — refresh.", "CONFLICT");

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
      counterparty: `${existing.airlineName} · ${existing.flightNumber}`,
      note: `100% admin disruption refund · PNR ${existing.pnr} (${existing.originIata} → ${existing.destIata})`,
      status: "completed",
    });

    return flipped[0];
  });
}
