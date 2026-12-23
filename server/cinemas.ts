import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  CINEMA_CHAINS,
  CINEMA_FORMATS,
  CINEMA_MOVIES,
  CINEMA_SHOWTIMES,
  CINEMA_SNACKS,
  CINEMA_THEATERS,
  CINEMA_THEATER_BY_ID,
  SEAT_TIERS,
  deterministicOccupiedSeats,
  isValidSeatCode,
  quoteCinemaBooking,
  type CinemaFormatId,
  type CinemaSnackLineInput,
} from "../shared/cinemas";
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
  return `CIN-${out}`;
}

function generateEntryCode(): string {
  return String(randomInt(100000, 999999));
}

function pickScreenName(formatId: CinemaFormatId, theaterScreens: number, movieId: string): string {
  const digit = Math.max(1, (Number(movieId.replace(/\D/g, "")) || 1) % Math.max(1, theaterScreens) || 1);
  if (formatId === "imax_laser") return `IMAX Laser · Audi ${digit}`;
  if (formatId === "4dx") return `4DX Motion · Audi ${digit}`;
  if (formatId === "dolby_atmos") return `Dolby Atmos · Audi ${digit}`;
  if (formatId === "screenx") return `ScreenX 270° · Audi ${digit}`;
  if (formatId === "vip_lounge") return `VIP Lounge · Hall ${digit}`;
  if (formatId === "3d") return `RealD 3D · Audi ${digit}`;
  return `Audi ${digit}`;
}

function parseSeatsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map((v) => String(v).trim().toUpperCase()) : [];
  } catch {
    return [];
  }
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getCinemaCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    chains: CINEMA_CHAINS,
    formats: CINEMA_FORMATS,
    seatTiers: SEAT_TIERS,
    showtimes: CINEMA_SHOWTIMES,
    movies: CINEMA_MOVIES,
    snacks: CINEMA_SNACKS,
    theaters: CINEMA_THEATERS,
    cinepolisCount: CINEMA_THEATERS.filter((t) => t.chainCode === "CNPL").length,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listCinemaTheaters(input: {
  countryCode?: string;
  region?: string;
  chainCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const ch = input.chainCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return CINEMA_THEATERS.filter((t) => {
    if (cc && t.countryCode !== cc) return false;
    if (reg && reg !== "all" && t.region.toLowerCase() !== reg) return false;
    if (ch && ch !== "ALL" && t.chainCode !== ch) return false;
    if (!qText) return true;
    return `${t.theaterName} ${t.chainName} ${t.city} ${t.district} ${t.countryName} ${t.countryCode}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getOccupiedSeats(input: {
  theaterId: string;
  movieId: string;
  showDate: string;
  showtime: string;
}) {
  const baseline = deterministicOccupiedSeats(input.theaterId, input.movieId, input.showDate, input.showtime);
  const existing = await db
    .select({ seatsJson: s.cinemaBookings.seatsJson })
    .from(s.cinemaBookings)
    .where(
      and(
        eq(s.cinemaBookings.theaterId, input.theaterId),
        eq(s.cinemaBookings.movieId, input.movieId),
        eq(s.cinemaBookings.showDate, input.showDate),
        eq(s.cinemaBookings.showtime, input.showtime),
        inArray(s.cinemaBookings.status, ["confirmed", "checked_in"]),
      ),
    );

  const booked = new Set<string>(baseline);
  for (const row of existing) {
    for (const code of parseSeatsJson(row.seatsJson)) {
      booked.add(code);
    }
  }
  return Array.from(booked).sort();
}

export async function getCinemaQuote(input: {
  theaterId: string;
  movieId: string;
  formatId: CinemaFormatId;
  seats: string[];
  snacks?: CinemaSnackLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteCinemaBooking({
    theaterId: input.theaterId,
    movieId: input.movieId,
    formatId: input.formatId,
    seats: input.seats,
    snacks: input.snacks,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Select a valid cinema, movie, and 1–10 seats (A1–F10).");
  }

  const requestedCurrency = (input.currency || quote.theater.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    coinUsd,
    currency,
    fxRate,
    ticketSubtotalLocal: round2(quote.ticketSubtotalUsd * fxRate),
    snacksSubtotalLocal: round2(quote.snacksSubtotalUsd * fxRate),
    bookingFeeLocal: round2(quote.bookingFeeUsd * fxRate),
    taxLocal: round2(quote.taxUsd * fxRate),
    totalLocal: round2(quote.totalUsd * fxRate),
  };
}

export async function bookCinemaTickets(input: {
  userId: string;
  theaterId: string;
  movieId: string;
  language: string;
  formatId: CinemaFormatId;
  showDate: string;
  showtime: string;
  seats: string[];
  snacks?: CinemaSnackLineInput[];
  currency?: string;
}) {
  const theater = CINEMA_THEATER_BY_ID[input.theaterId];
  if (!theater) {
    throw new AppError("Selected cinema theater was not found in the 195-country directory.", "NOT_FOUND");
  }

  const cleanSeats = Array.from(
    new Set(input.seats.map((x) => x.trim().toUpperCase()).filter(isValidSeatCode)),
  ).sort();
  if (cleanSeats.length === 0 || cleanSeats.length > 10) {
    throw new AppError("Choose between 1 and 10 valid seats (A1–F10).");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.showDate)) {
    throw new AppError("Pick a valid show date (YYYY-MM-DD).");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  // Always recompute canonical prices server-side.
  const quote = quoteCinemaBooking({
    theaterId: input.theaterId,
    movieId: input.movieId,
    formatId: input.formatId,
    seats: cleanSeats,
    snacks: input.snacks,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Could not calculate ticket price for the selected show.");
  }

  const requestedCurrency = (input.currency || theater.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const bookingRef = generateBookingRef();
  const entryCode = generateEntryCode();
  const screenName = pickScreenName(quote.format.id, theater.screens, quote.movie.movieId);
  const seatsJson = JSON.stringify(cleanSeats);
  const snacksJson = JSON.stringify(quote.snacks);
  const baselineOccupied = new Set(
    deterministicOccupiedSeats(input.theaterId, input.movieId, input.showDate, input.showtime),
  );

  return pgDb.transaction(async (tx) => {
    // Reject seats already taken in the baseline map or existing confirmed bookings.
    const existingShowBookings = await tx
      .select({ seatsJson: s.cinemaBookings.seatsJson })
      .from(s.cinemaBookings)
      .where(
        and(
          eq(s.cinemaBookings.theaterId, input.theaterId),
          eq(s.cinemaBookings.movieId, input.movieId),
          eq(s.cinemaBookings.showDate, input.showDate),
          eq(s.cinemaBookings.showtime, input.showtime),
          inArray(s.cinemaBookings.status, ["confirmed", "checked_in"]),
        ),
      );

    for (const row of existingShowBookings) {
      for (const taken of parseSeatsJson(row.seatsJson)) {
        baselineOccupied.add(taken);
      }
    }

    const clashes = cleanSeats.filter((seat) => baselineOccupied.has(seat));
    if (clashes.length > 0) {
      throw new AppError(
        `Seat(s) ${clashes.join(", ")} are already reserved. Please pick available seats.`,
        "CONFLICT",
      );
    }

    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking cinema tickets.", "BAD_REQUEST");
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
      throw new AppError("Wallet balance changed during booking — please retry.", "CONFLICT");
    }

    const balanceAfter = round4(num(updatedWallets[0].balance));

    await tx.insert(s.ledger).values({
      userId: input.userId,
      kind: "cinema_booking",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${theater.chainName} · ${theater.city}`,
      note: `${quote.movie.title} (${quote.format.shortLabel}) · Seats ${cleanSeats.join(", ")} · Ref ${bookingRef}`,
      status: "completed",
    });

    const [booking] = await tx
      .insert(s.cinemaBookings)
      .values({
        userId: input.userId,
        bookingRef,
        entryCode,
        theaterId: theater.theaterId,
        chainCode: theater.chainCode,
        chainName: theater.chainName,
        theaterName: theater.theaterName,
        city: theater.city,
        countryCode: theater.countryCode,
        countryName: theater.countryName,
        movieId: quote.movie.movieId,
        movieTitle: quote.movie.title,
        movieRating: quote.movie.rating,
        language: input.language.trim() || quote.movie.languages[0] || "English",
        formatId: quote.format.id,
        formatLabel: quote.format.label,
        showDate: input.showDate,
        showtime: input.showtime,
        screenName,
        seatsJson,
        seatCount: cleanSeats.length,
        snacksJson,
        ticketSubtotalUsd: quote.ticketSubtotalUsd,
        snacksSubtotalUsd: quote.snacksSubtotalUsd,
        bookingFeeUsd: quote.bookingFeeUsd,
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

export async function listUserCinemaBookings(userId: string) {
  return db
    .select()
    .from(s.cinemaBookings)
    .where(eq(s.cinemaBookings.userId, userId))
    .orderBy(desc(s.cinemaBookings.createdAt));
}

export async function checkInCinemaBooking(input: { userId: string; bookingId: string }) {
  const [updated] = await db
    .update(s.cinemaBookings)
    .set({ status: "checked_in", checkedInAt: new Date() })
    .where(
      and(
        eq(s.cinemaBookings.id, input.bookingId),
        eq(s.cinemaBookings.userId, input.userId),
        eq(s.cinemaBookings.status, "confirmed"),
      ),
    )
    .returning();
  if (!updated) throw new AppError("Ticket is already checked in or cancelled.", "CONFLICT");
  return updated;
}

export async function cancelCinemaBooking(input: { userId: string; bookingId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cinemaBookings)
      .where(and(eq(s.cinemaBookings.id, input.bookingId), eq(s.cinemaBookings.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Cinema booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed tickets before check-in can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cinemaBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.cinemaBookings.id, input.bookingId),
          eq(s.cinemaBookings.userId, input.userId),
          eq(s.cinemaBookings.status, "confirmed"),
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
      counterparty: `${existing.chainName} · ${existing.city}`,
      note: `100% cinema ticket cancellation refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllCinemaBookings() {
  const rows = await db
    .select({
      booking: s.cinemaBookings,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.cinemaBookings)
    .leftJoin(s.users, eq(s.cinemaBookings.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.cinemaBookings.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.cinemaBookings.userId, s.wallets.userId))
    .orderBy(desc(s.cinemaBookings.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.booking,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateCinemaBooking(input: {
  bookingId: string;
  action: "check_in" | "refund";
}) {
  if (input.action === "check_in") {
    const [updated] = await db
      .update(s.cinemaBookings)
      .set({ status: "checked_in", checkedInAt: new Date() })
      .where(and(eq(s.cinemaBookings.id, input.bookingId), eq(s.cinemaBookings.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed tickets can be checked in.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.cinemaBookings)
      .where(eq(s.cinemaBookings.id, input.bookingId))
      .limit(1);

    if (!existing) throw new AppError("Cinema booking not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Ticket is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.cinemaBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.cinemaBookings.id, input.bookingId),
          inArray(s.cinemaBookings.status, ["confirmed", "checked_in"]),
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
      counterparty: `${existing.chainName} · ${existing.city}`,
      note: `100% admin cinema refund · ${existing.bookingRef}`,
      status: "completed",
    });

    return flipped[0];
  });
}
