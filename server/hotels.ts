import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import {
  BOARD_OPTIONS,
  HOTEL_CHAINS,
  HOTEL_PROPERTY_BY_ID,
  HOSPITALITY_PROPERTIES,
  PROPERTY_TYPES,
  ROOM_TYPES,
  computeNights,
  searchHospitalityProperties,
  type BoardBasis,
  type PropertyCategory,
  type RoomCategory,
} from "../shared/hospitality";
import { COIN_USD } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateConfirmationCode(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return `HTL-${out}`;
}

function generateRoomPin(): string {
  return String(randomInt(100000, 999999));
}

function defaultRoomNumber(propertyType: PropertyCategory, propertyId: string): string {
  const numPart = String(randomInt(101, 489));
  if (propertyType === "motel") return `Bay ${String(randomInt(1, 32)).padStart(2, "0")}`;
  if (propertyType === "hostel") return `Pod ${numPart}`;
  if (propertyType === "resort" || propertyType === "inn") return `Suite ${numPart}`;
  const wing = propertyId.slice(0, 1);
  return `${wing}-${numPart}`;
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getHotelCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    propertyTypes: PROPERTY_TYPES,
    roomTypes: ROOM_TYPES,
    boardOptions: BOARD_OPTIONS,
    chains: HOTEL_CHAINS,
    properties: HOSPITALITY_PROPERTIES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function searchHotels(input: {
  userId?: string | null;
  checkInDate: string;
  checkOutDate: string;
  roomCategory?: RoomCategory;
  boardBasis?: BoardBasis;
  roomsCount?: number;
  guestsCount?: number;
  scope?: "all" | "domestic" | "international";
  propertyType?: PropertyCategory | "all";
  countryCode?: string;
  chainCode?: string;
  minStars?: number;
  freeParkingOnly?: boolean;
  query?: string;
  currency?: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.checkInDate) || !/^\d{4}-\d{2}-\d{2}$/.test(input.checkOutDate)) {
    throw new AppError("Enter valid check-in and check-out dates (YYYY-MM-DD).");
  }
  const nights = computeNights(input.checkInDate, input.checkOutDate);
  if (nights <= 0) {
    throw new AppError("Check-out date must be at least 1 night after check-in (max 60 nights).");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const quotes = searchHospitalityProperties({
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    roomCategory: input.roomCategory ?? "standard",
    boardBasis: input.boardBasis ?? "breakfast",
    roomsCount: input.roomsCount ?? 1,
    guestsCount: input.guestsCount ?? 2,
    userCountryCode,
    scope: input.scope ?? "all",
    propertyType: input.propertyType ?? "all",
    countryCode: input.countryCode,
    chainCode: input.chainCode,
    minStars: input.minStars,
    freeParkingOnly: Boolean(input.freeParkingOnly),
    query: input.query,
    coinUsd,
  }).map((item) => ({
    ...item,
    currency,
    fxRate,
    totalLocal: round2(item.totalUsd * fxRate),
    localPerNightPerRoom: round2(item.usdPerNightPerRoom * fxRate),
  }));

  return {
    quotes,
    nights,
    coinUsd,
    currency,
    fxRate,
    userCountryCode,
  };
}

export async function bookHotel(input: {
  userId: string;
  propertyId: string;
  checkInDate: string;
  checkOutDate: string;
  roomCategory: RoomCategory;
  boardBasis: BoardBasis;
  roomsCount: number;
  guestsCount: number;
  leadGuestName: string;
  guestIdDoc: string;
  contactEmail: string;
  specialRequest?: string | null;
  currency?: string;
}) {
  const prop = HOTEL_PROPERTY_BY_ID[input.propertyId];
  if (!prop) {
    throw new AppError("Selected hotel or motel could not be found in the global register.", "NOT_FOUND");
  }
  const nights = computeNights(input.checkInDate, input.checkOutDate);
  if (nights <= 0) {
    throw new AppError("Check-out date must be at least 1 night after check-in (max 60 nights).");
  }
  const leadGuestName = input.leadGuestName.trim();
  if (leadGuestName.length < 2) {
    throw new AppError("Enter the lead guest's full name.");
  }
  const guestIdDoc = input.guestIdDoc.trim().toUpperCase();
  if (guestIdDoc.length < 4) {
    throw new AppError("Enter a valid passport or government photo ID number.");
  }
  const contactEmail = input.contactEmail.trim();
  if (!contactEmail || !contactEmail.includes("@")) {
    throw new AppError("Enter a valid contact email address for confirmation delivery.");
  }

  const roomsCount = Math.max(1, Math.min(10, Math.floor(input.roomsCount || 1)));
  const guestsCount = Math.max(1, Math.min(20, Math.floor(input.guestsCount || 1)));

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const userCountryCode = await resolveUserCountryCode(input.userId);

  const [quote] = searchHospitalityProperties({
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    roomCategory: input.roomCategory,
    boardBasis: input.boardBasis,
    roomsCount,
    guestsCount,
    userCountryCode,
    coinUsd,
  }).filter((item) => item.propertyId === input.propertyId);

  if (!quote) {
    throw new AppError("Selected accommodation rate could not be verified — please refresh your search.");
  }

  const requestedCurrency = (input.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const usdPerNightPerRoom = round4(quote.usdPerNightPerRoom);
  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const confirmationCode = generateConfirmationCode();
  const pinCode = generateRoomPin();
  const roomNumber = defaultRoomNumber(prop.propertyType, prop.propertyId);

  const created = await pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking accommodation.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot book hotels right now.`, "FORBIDDEN");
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
      kind: "hotel_booking",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${prop.chainName} · ${prop.propertyName}`,
      note: `${quote.bookingScope === "international" ? "Intl" : "Domestic"} ${prop.propertyType} · ${prop.city}, ${prop.countryCode} · ${nights}N x ${roomsCount}R · Ref ${confirmationCode}`,
      status: "completed",
    });

    const [booking] = await tx
      .insert(s.hotelBookings)
      .values({
        userId: input.userId,
        confirmationCode,
        pinCode,
        bookingScope: quote.bookingScope,
        propertyId: prop.propertyId,
        chainCode: prop.chainCode,
        chainName: prop.chainName,
        propertyName: prop.propertyName,
        propertyType: prop.propertyType,
        stars: prop.stars,
        city: prop.city,
        countryCode: prop.countryCode,
        countryName: prop.countryName,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        nights,
        roomsCount,
        guestsCount,
        roomCategory: quote.roomCategory,
        roomLabel: quote.roomLabel,
        boardBasis: quote.boardBasis,
        boardLabel: quote.boardLabel,
        leadGuestName,
        guestIdDoc,
        contactEmail,
        specialRequest: input.specialRequest?.trim() || null,
        roomNumber,
        usdPerNightPerRoom,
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

export async function listUserHotelBookings(userId: string) {
  return db
    .select()
    .from(s.hotelBookings)
    .where(eq(s.hotelBookings.userId, userId))
    .orderBy(desc(s.hotelBookings.createdAt));
}

export async function checkInHotel(input: { userId: string; bookingId: string; roomPreference?: string }) {
  const [existing] = await db
    .select()
    .from(s.hotelBookings)
    .where(and(eq(s.hotelBookings.id, input.bookingId), eq(s.hotelBookings.userId, input.userId)))
    .limit(1);

  if (!existing) throw new AppError("Hotel booking not found.", "NOT_FOUND");
  if (existing.status === "cancelled" || existing.status === "completed") {
    throw new AppError(`Cannot check in for a ${existing.status} stay.`, "CONFLICT");
  }

  const nextRoom =
    input.roomPreference?.trim() ||
    existing.roomNumber ||
    defaultRoomNumber(existing.propertyType as PropertyCategory, existing.propertyId);

  const [updated] = await db
    .update(s.hotelBookings)
    .set({
      status: "checked_in",
      roomNumber: nextRoom,
      checkedInAt: existing.checkedInAt ?? new Date(),
    })
    .where(
      and(
        eq(s.hotelBookings.id, input.bookingId),
        eq(s.hotelBookings.userId, input.userId),
        inArray(s.hotelBookings.status, ["confirmed", "checked_in"]),
      ),
    )
    .returning();

  if (!updated) throw new AppError("Stay status changed — please refresh.", "CONFLICT");
  return updated;
}

export async function cancelHotelBooking(input: { userId: string; bookingId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.hotelBookings)
      .where(and(eq(s.hotelBookings.id, input.bookingId), eq(s.hotelBookings.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Hotel booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed" && existing.status !== "checked_in") {
      throw new AppError(`This stay is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc) * 0.9);
    const flipped = await tx
      .update(s.hotelBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.hotelBookings.id, input.bookingId),
          eq(s.hotelBookings.userId, input.userId),
          inArray(s.hotelBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();

    if (flipped.length === 0) {
      throw new AppError("Stay was already updated — please refresh.", "CONFLICT");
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
      counterparty: `${existing.chainName} · ${existing.propertyName}`,
      note: `90% hotel cancellation refund · ${existing.confirmationCode} (${existing.city}, ${existing.countryCode})`,
      status: "completed",
    });

    return flipped[0];
  });
}

export async function listAllHotelBookings() {
  const rows = await db
    .select({
      booking: s.hotelBookings,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.hotelBookings)
    .leftJoin(s.users, eq(s.hotelBookings.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.hotelBookings.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.hotelBookings.userId, s.wallets.userId))
    .orderBy(desc(s.hotelBookings.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.booking,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateHotelBooking(input: {
  bookingId: string;
  action: "complete" | "refund";
}) {
  if (input.action === "complete") {
    const [updated] = await db
      .update(s.hotelBookings)
      .set({ status: "completed" })
      .where(
        and(
          eq(s.hotelBookings.id, input.bookingId),
          inArray(s.hotelBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Only confirmed or checked-in stays can be marked completed.", "CONFLICT");
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.hotelBookings)
      .where(eq(s.hotelBookings.id, input.bookingId))
      .limit(1);

    if (!existing) throw new AppError("Hotel booking not found.", "NOT_FOUND");
    if (existing.status !== "confirmed" && existing.status !== "checked_in") {
      throw new AppError(`Stay is already ${existing.status}.`, "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.hotelBookings)
      .set({
        status: "cancelled",
        refundedGcc: refundGcc,
        cancelledAt: new Date(),
      })
      .where(
        and(
          eq(s.hotelBookings.id, input.bookingId),
          inArray(s.hotelBookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .returning();

    if (flipped.length === 0) throw new AppError("Stay status changed — refresh.", "CONFLICT");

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
      counterparty: `${existing.chainName} · ${existing.propertyName}`,
      note: `100% admin hospitality refund · ${existing.confirmationCode} (${existing.city}, ${existing.countryCode})`,
      status: "completed",
    });

    return flipped[0];
  });
}
