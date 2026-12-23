import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { db as pgDb } from "../src/db/index.ts";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import * as q from "./db";
import * as fx from "./services/fx";
import { emitBridgeEvent } from "./services/teamilyBridge";
import {
  ALL_HEALTHCARE_FACILITIES,
  HEALTHCARE_ADDONS,
  HEALTHCARE_CATEGORIES,
  HEALTHCARE_FACILITY_TYPES,
  HEALTHCARE_GROUPS,
  HEALTHCARE_ITEMS,
  quoteHealthcareOrder,
  type HealthcareAddonLineInput,
  type HealthcareFacilityType,
  type HealthcareFulfillmentMode,
  type HealthcareLineInput,
} from "../shared/healthcare";
import { COIN_USD, COUNTRIES } from "../shared/gcc";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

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
  return `HLT-${randomCode(6)}`;
}

function generateAuthCode(): string {
  return `MED-${randomCode(4)}-${randomCode(4)}`;
}

function generateHandoverOtp(): string {
  return String(randomInt(100000, 999999));
}

async function resolveUserCountryCode(userId: string | null | undefined): Promise<string> {
  if (!userId) return "IN";
  const [prof] = await db.select().from(s.profiles).where(eq(s.profiles.userId, userId)).limit(1);
  return (prof?.countryCode || "IN").trim().toUpperCase();
}

export async function getHealthcareCatalog(userId?: string | null) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;
  const market = await fx.coinMarketValue(coinUsd);
  const userCountryCode = await resolveUserCountryCode(userId);
  return {
    totalCountries: COUNTRIES.length,
    totalFacilities: ALL_HEALTHCARE_FACILITIES.length,
    facilityTypes: HEALTHCARE_FACILITY_TYPES,
    groups: HEALTHCARE_GROUPS,
    categories: HEALTHCARE_CATEGORIES,
    items: HEALTHCARE_ITEMS,
    addons: HEALTHCARE_ADDONS,
    facilities: ALL_HEALTHCARE_FACILITIES,
    coinUsd,
    market,
    userCountryCode,
  };
}

export async function listHealthcareFacilities(input: {
  countryCode?: string;
  region?: string;
  facilityType?: HealthcareFacilityType | "all";
  groupCode?: string;
  query?: string;
}) {
  const cc = input.countryCode?.trim().toUpperCase() || "";
  const reg = input.region?.trim().toLowerCase() || "";
  const fType = input.facilityType && input.facilityType !== "all" ? input.facilityType : null;
  const gr = input.groupCode?.trim().toUpperCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  return ALL_HEALTHCARE_FACILITIES.filter((f) => {
    if (cc && cc !== "ALL" && f.countryCode !== cc) return false;
    if (reg && reg !== "all" && f.region.toLowerCase() !== reg) return false;
    if (fType && f.facilityType !== fType) return false;
    if (gr && gr !== "ALL" && f.groupCode !== gr) return false;
    if (!qText) return true;
    return `${f.facilityName} ${f.groupName} ${f.city} ${f.countryName} ${f.countryCode} ${f.regulatorStd}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function getHealthcareQuote(input: {
  facilityId: string;
  fulfillmentMode: HealthcareFulfillmentMode;
  items: HealthcareLineInput[];
  addons?: HealthcareAddonLineInput[];
  currency?: string;
}) {
  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteHealthcareOrder({ ...input, coinUsd });
  if (!quote) {
    throw new AppError("Select a valid hospital, clinic, medical store, or wholesale agency and add at least one item.");
  }

  const requestedCurrency = (input.currency || quote.facility.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  return {
    ...quote,
    currency,
    fxRate: round4(fxRate),
    totalLocal: round4(quote.totalUsd * fxRate),
  };
}

export async function placeHealthcareOrder(input: {
  userId: string;
  facilityId: string;
  fulfillmentMode: HealthcareFulfillmentMode;
  appointmentDate?: string;
  prescriptionRef?: string;
  items: HealthcareLineInput[];
  addons?: HealthcareAddonLineInput[];
  patientOrBuyerName: string;
  recipientPhone: string;
  shippingAddress?: string;
  clinicalNote?: string;
  currency?: string;
}) {
  if (!input.patientOrBuyerName.trim() || input.patientOrBuyerName.trim().length < 2) {
    throw new AppError("Enter the patient or authorized wholesale buyer name.");
  }
  if (!input.recipientPhone.trim() || input.recipientPhone.trim().length < 6) {
    throw new AppError("Enter a valid contact phone number.");
  }
  if (
    (input.fulfillmentMode === "home_delivery" || input.fulfillmentMode === "wholesale_freight") &&
    (!input.shippingAddress || input.shippingAddress.trim().length < 6)
  ) {
    throw new AppError("Enter a full delivery or warehouse receiving address.");
  }

  const st = await q.getSettings();
  const coinUsd = num(st.coinUsd) > 0 ? num(st.coinUsd) : COIN_USD;

  const quote = quoteHealthcareOrder({
    facilityId: input.facilityId,
    fulfillmentMode: input.fulfillmentMode,
    items: input.items,
    addons: input.addons,
    coinUsd,
  });
  if (!quote) {
    throw new AppError("Selected healthcare facility or items are invalid.");
  }

  const requestedCurrency = (input.currency || quote.facility.currency || "USD").trim().toUpperCase();
  const lookedUpRate = requestedCurrency === "USD" ? 1 : await fx.getFxRate(requestedCurrency);
  const currency = lookedUpRate && lookedUpRate > 0 ? requestedCurrency : "USD";
  const fxRate = lookedUpRate && lookedUpRate > 0 ? lookedUpRate : 1;

  const totalUsd = round4(quote.totalUsd);
  const totalGcc = round4(totalUsd / coinUsd);
  const totalLocal = round4(totalUsd * fxRate);

  const orderRef = generateOrderRef();
  const authCode = generateAuthCode();
  const handoverOtp = generateHandoverOtp();

  return pgDb.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(s.wallets)
      .where(eq(s.wallets.userId, input.userId))
      .limit(1);

    if (!wallet) {
      throw new AppError("Open your GCC wallet before booking healthcare or medical orders.", "BAD_REQUEST");
    }
    if (wallet.status !== "active") {
      throw new AppError(`Your wallet is ${wallet.status} and cannot complete payments right now.`, "FORBIDDEN");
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
      kind: "healthcare_purchase",
      amount: -totalGcc,
      balanceAfter,
      counterparty: `${quote.facility.groupName} · ${quote.facility.city}`,
      note: `${quote.facility.facilityType.replace(/_/g, " ")} · ${quote.itemCount} item(s) · Ref ${orderRef}`,
      status: "completed",
    });

    const [order] = await tx
      .insert(s.healthcareOrders)
      .values({
        userId: input.userId,
        orderRef,
        authCode,
        handoverOtp,
        facilityId: quote.facility.facilityId,
        facilityName: quote.facility.facilityName,
        facilityType: quote.facility.facilityType,
        groupName: quote.facility.groupName,
        city: quote.facility.city,
        countryCode: quote.facility.countryCode,
        countryName: quote.facility.countryName,
        regulatorStd: quote.facility.regulatorStd,
        fulfillmentMode: input.fulfillmentMode,
        appointmentDate: input.appointmentDate?.trim() || null,
        prescriptionRef: input.prescriptionRef?.trim() || null,
        requiresPrescription: quote.requiresPrescription ? 1 : 0,
        coldChainRequired: quote.hasColdChain ? 1 : 0,
        itemsJson: JSON.stringify(quote.items),
        addonsJson: JSON.stringify(quote.addons),
        itemCount: quote.itemCount,
        patientOrBuyerName: input.patientOrBuyerName.trim(),
        recipientPhone: input.recipientPhone.trim(),
        shippingAddress:
          input.fulfillmentMode === "home_delivery" || input.fulfillmentMode === "wholesale_freight"
            ? input.shippingAddress?.trim() || null
            : null,
        clinicalNote: input.clinicalNote?.trim() || null,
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
  }).then((order) => {
    void emitBridgeEvent({
      eventType: "healthcare.order.created",
      module: "healthcare",
      entityRef: order.orderRef,
      payload: {
        orderRef: order.orderRef,
        facilityType: order.facilityType,
        countryCode: order.countryCode,
        itemCount: order.itemCount,
        totalGcc: num(order.totalGcc),
        totalUsd: num(order.totalUsd),
        status: order.status,
      },
    });
    return order;
  });
}

export async function listUserHealthcareOrders(userId: string) {
  return db
    .select()
    .from(s.healthcareOrders)
    .where(eq(s.healthcareOrders.userId, userId))
    .orderBy(desc(s.healthcareOrders.createdAt));
}

export async function cancelHealthcareOrder(input: { userId: string; orderId: string }) {
  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.healthcareOrders)
      .where(and(eq(s.healthcareOrders.id, input.orderId), eq(s.healthcareOrders.userId, input.userId)))
      .limit(1);

    if (!existing) throw new AppError("Healthcare order not found.", "NOT_FOUND");
    if (existing.status !== "confirmed") {
      throw new AppError("Only confirmed orders prior to verification or dispatch can be cancelled for a 100% refund.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.healthcareOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.healthcareOrders.id, input.orderId),
          eq(s.healthcareOrders.userId, input.userId),
          eq(s.healthcareOrders.status, "confirmed"),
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
      counterparty: `${existing.groupName} · ${existing.city}`,
      note: `100% healthcare cancellation refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  }).then((cancelled) => {
    void emitBridgeEvent({
      eventType: "healthcare.order.cancelled",
      module: "healthcare",
      entityRef: cancelled.orderRef,
      payload: {
        orderRef: cancelled.orderRef,
        facilityType: cancelled.facilityType,
        countryCode: cancelled.countryCode,
        refundedGcc: num(cancelled.refundedGcc),
        status: cancelled.status,
      },
    });
    return cancelled;
  });
}

export async function listAllHealthcareOrders() {
  const rows = await db
    .select({
      order: s.healthcareOrders,
      userEmail: s.users.email,
      userName: s.profiles.fullName,
      walletId: s.wallets.walletId,
    })
    .from(s.healthcareOrders)
    .leftJoin(s.users, eq(s.healthcareOrders.userId, s.users.id))
    .leftJoin(s.profiles, eq(s.healthcareOrders.userId, s.profiles.userId))
    .leftJoin(s.wallets, eq(s.healthcareOrders.userId, s.wallets.userId))
    .orderBy(desc(s.healthcareOrders.createdAt))
    .limit(250);

  return rows.map((r) => ({
    ...r.order,
    userEmail: r.userEmail ?? "",
    userName: r.userName ?? "",
    walletId: r.walletId ?? "",
  }));
}

export async function adminUpdateHealthcareOrder(input: {
  orderId: string;
  action: "verify" | "dispatch" | "complete" | "refund";
}) {
  if (input.action === "verify") {
    const [updated] = await db
      .update(s.healthcareOrders)
      .set({ status: "verified" })
      .where(and(eq(s.healthcareOrders.id, input.orderId), eq(s.healthcareOrders.status, "confirmed")))
      .returning();
    if (!updated) throw new AppError("Only confirmed orders can be marked verified.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "healthcare.order.verified",
      module: "healthcare",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, facilityType: updated.facilityType, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  if (input.action === "dispatch") {
    const [updated] = await db
      .update(s.healthcareOrders)
      .set({ status: "dispatched", dispatchedAt: new Date() })
      .where(
        and(
          eq(s.healthcareOrders.id, input.orderId),
          inArray(s.healthcareOrders.status, ["confirmed", "verified"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be dispatched from its current status.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "healthcare.order.dispatched",
      module: "healthcare",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, facilityType: updated.facilityType, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  if (input.action === "complete") {
    const [updated] = await db
      .update(s.healthcareOrders)
      .set({ status: "completed" })
      .where(
        and(
          eq(s.healthcareOrders.id, input.orderId),
          inArray(s.healthcareOrders.status, ["confirmed", "verified", "dispatched"]),
        ),
      )
      .returning();
    if (!updated) throw new AppError("Order cannot be completed from its current status.", "CONFLICT");
    void emitBridgeEvent({
      eventType: "healthcare.order.completed",
      module: "healthcare",
      entityRef: updated.orderRef,
      payload: { orderRef: updated.orderRef, facilityType: updated.facilityType, countryCode: updated.countryCode, status: updated.status },
    });
    return updated;
  }

  return pgDb.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.healthcareOrders)
      .where(eq(s.healthcareOrders.id, input.orderId))
      .limit(1);

    if (!existing) throw new AppError("Healthcare order not found.", "NOT_FOUND");
    if (existing.status === "cancelled") {
      throw new AppError("Order is already cancelled and refunded.", "CONFLICT");
    }

    const refundGcc = round4(num(existing.totalGcc));
    const flipped = await tx
      .update(s.healthcareOrders)
      .set({ status: "cancelled", refundedGcc: refundGcc, cancelledAt: new Date() })
      .where(
        and(
          eq(s.healthcareOrders.id, input.orderId),
          inArray(s.healthcareOrders.status, ["confirmed", "verified", "dispatched", "completed"]),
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
      counterparty: `${existing.groupName} · ${existing.city}`,
      note: `100% admin healthcare refund · ${existing.orderRef}`,
      status: "completed",
    });

    return flipped[0];
  }).then((refunded) => {
    void emitBridgeEvent({
      eventType: "healthcare.order.refunded",
      module: "healthcare",
      entityRef: refunded.orderRef,
      payload: {
        orderRef: refunded.orderRef,
        facilityType: refunded.facilityType,
        countryCode: refunded.countryCode,
        refundedGcc: num(refunded.refundedGcc),
        status: refunded.status,
      },
    });
    return refunded;
  });
}
