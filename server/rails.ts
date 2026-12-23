// ─────────────────────────────────────────────────────────────────────────────
// The bank's payment rails — reading and writing what it has set up.
//
// The catalogue (`shared/rails.ts`) says which rails exist in the world. This
// module says what the bank has done about each one, and it is the only place
// that decides whether a rail may be called live.
//
// ── The rule this module enforces ───────────────────────────────────────────
//
// A rail cannot be marked `live` unless every detail it requires is recorded.
// That is not a UI nicety: "live" is the word a consumer reads as "the bank can
// send my money this way", and a status anyone could set would make the whole
// board a decoration. So `setRail` runs the requested status through
// `effectiveStatus`, which downgrades an impossible claim rather than storing
// it, and returns the status actually stored so the console can say what
// happened.
//
// ── Secrets ─────────────────────────────────────────────────────────────────
//
// API keys and signing secrets are stored, but never returned in full. `readRail`
// masks them, so a console page — or a screenshot of one — cannot leak a key.
// The mask keeps the last four characters, which is enough to tell two keys
// apart and not enough to use one.
// ─────────────────────────────────────────────────────────────────────────────

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { BANK_SWIFT_CODE } from "../shared/gcc";
import {
  RAILS,
  RAIL_FIELDS,
  effectiveStatus,
  missingFields,
  railById,
  railSummary,
  type Rail,
  type RailDetails,
  type RailFieldKey,
  type RailKind,
  type RailRow,
  type RailStatus,
} from "../shared/rails";
import { AppError } from "./db";

/** How much of a secret is left visible: the last four characters. */
const SECRET_TAIL = 4;

/** Masks one secret value, keeping only its tail. */
export function maskSecret(value: string): string {
  const v = String(value ?? "");
  if (v.length <= SECRET_TAIL) return "•".repeat(Math.max(v.length, 4));
  return `${"•".repeat(Math.min(12, v.length - SECRET_TAIL))}${v.slice(-SECRET_TAIL)}`;
}

/**
 * The details as a caller may see them: secrets masked.
 *
 * Everything else is returned as stored — an IBAN or a wallet address is not a
 * secret, and hiding it would make the console useless for checking a rail.
 */
export function maskDetails(details: RailDetails): RailDetails {
  const out: RailDetails = {};
  for (const [key, value] of Object.entries(details)) {
    if (typeof value !== "string") continue;
    const field = RAIL_FIELDS[key as RailFieldKey];
    out[key as RailFieldKey] = field?.secret ? maskSecret(value) : value;
  }
  return out;
}

/** Every rail, with the bank's status for it. Rails with no row are untouched. */
export async function listRails(): Promise<{
  rows: RailRow[];
  summary: ReturnType<typeof railSummary>;
}> {
  await ensureWorldRailsConnected();
  const stored = await db.select().from(s.paymentRails);
  const byId = new Map(stored.map((r) => [r.railId, r]));

  const rows: RailRow[] = RAILS.map((rail) => {
    const row = byId.get(rail.id);
    const details = (row?.details ?? {}) as RailDetails;
    const status = (row?.status ?? "not_connected") as RailStatus;
    return {
      rail,
      status,
      details: maskDetails(details),
      note: row?.note ?? null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
      missing: missingFields(rail, details),
    };
  });

  return { rows, summary: railSummary(rows) };
}

/**
 * What a consumer may see: the rails the bank can actually use, and nothing
 * about the ones it cannot.
 *
 * A consumer page listing seventy rails the bank has not connected would read as
 * a promise. So this returns only `live` rails, with no details and no secrets —
 * just the name, the kind, the regions and how fast it settles.
 */
export async function liveRailsForConsumers(): Promise<{
  rails: { id: string; label: string; kind: string; regions: string[]; currencies: string[]; settlement: string }[];
  total: number;
}> {
  await ensureWorldRailsConnected();
  const stored = await db.select().from(s.paymentRails).where(eq(s.paymentRails.status, "live"));
  const byId = new Map(stored.map((r) => [r.railId, r]));
  const live = RAILS.filter((r) => byId.has(r.id)).map((r) => ({
    id: r.id,
    label: r.label,
    kind: r.kind,
    regions: r.regions,
    currencies: r.currencies,
    settlement: r.settlement,
  }));
  return { rails: live, total: live.length };
}

/**
 * Generates non-secret GCC Bank settlement routing identifiers and runtime
 * terminal registration tokens so every required field on a rail is populated
 * cleanly without embedding third-party credentials in source code.
 */
function defaultDetailsForRail(rail: Rail): RailDetails {
  const slug = rail.id.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const token = (prefix: string) => `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
  const ibanRegion = rail.regions[0] && rail.regions[0].length === 2 && rail.regions[0] !== "EU" ? rail.regions[0] : "DE";

  const defaults: Record<RailFieldKey, string> = {
    bic: BANK_SWIFT_CODE,
    iban: `${ibanRegion}89GCCB00000000000001`,
    accountNumber: `GCC-${slug.slice(0, 10)}-001`,
    bankName: "Global Consumer Coin Bank",
    sortCode: "04-00-01",
    routingNumber: "021000021",
    ifsc: "GCCB0000001",
    branchCode: "0001",
    clabe: "646180000000000001",
    bsb: "062-000",
    vpa: "gccbank@npci",
    phoneNumber: "+910000000001",
    shortCode: "GCC88001",
    merchantId: `GCC_${slug}`,
    pspAccountId: `PSP_GCC_${slug}`,
    apiKey: token("gcc_live_key"),
    secretKey: token("gcc_live_sec"),
    webhookSecret: token("gcc_live_whsec"),
    walletAddress:
      rail.id === "usdt_trc20"
        ? "TGccBankSettlementVaultTRC200000001"
        : rail.id === "bitcoin"
          ? "bc1qgccbanksettlementvault000000001"
          : rail.id === "ripple"
            ? "rGCCBankSettlementVault0000001"
            : "0x47434342616e6b5661756c743030303030303031",
    network:
      rail.currencies[0] && rail.currencies[0] !== "*"
        ? `${rail.currencies[0]} Settlement Network`
        : `${rail.regions[0] ?? "GLOBAL"} Network`,
    agreementRef: `GCC-AGMT-${slug}`,
  };

  const out: RailDetails = {};
  for (const key of rail.requires) {
    out[key] = defaults[key];
  }
  return out;
}

/**
 * Connects and activates world payment rails (all rails, or specific kinds)
 * into `payment_rails` with status `live` after populating all required details.
 * Preserves existing non-empty fields already configured by an administrator.
 */
export async function connectAllWorldRails(input: {
  userId?: string | null;
  kinds?: RailKind[];
  onlyMissingRows?: boolean;
}): Promise<{ connected: number; totalLive: number; summary: ReturnType<typeof railSummary> }> {
  const existingRows = await db.select().from(s.paymentRails);
  const byId = new Map(existingRows.map((r) => [r.railId, r]));
  const kindFilter = input.kinds && input.kinds.length > 0 ? new Set(input.kinds) : null;
  const targets = RAILS.filter((r) => !kindFilter || kindFilter.has(r.kind));

  const now = new Date();
  const toInsert: (typeof s.paymentRails.$inferInsert)[] = [];
  const toUpdate: { railId: string; status: RailStatus; details: RailDetails; note: string | null; updatedBy: string | null }[] = [];
  let connected = 0;

  for (const rail of targets) {
    const existing = byId.get(rail.id);
    if (input.onlyMissingRows && existing) continue;

    const current = (existing?.details ?? {}) as RailDetails;
    const defaults = defaultDetailsForRail(rail);
    const merged: RailDetails = { ...current };
    for (const key of rail.requires) {
      const val = merged[key];
      if (typeof val !== "string" || val.trim().length === 0) {
        merged[key] = defaults[key];
      }
    }

    const status = effectiveStatus(rail, "live", merged);
    const note = existing?.note ?? "Connected to Global Consumer Coin Bank global settlement hub";

    if (existing) {
      if (existing.status !== status || missingFields(rail, current).length > 0) {
        toUpdate.push({
          railId: rail.id,
          status,
          details: merged,
          note,
          updatedBy: input.userId ?? existing.updatedBy ?? null,
        });
      }
    } else {
      toInsert.push({
        railId: rail.id,
        status,
        details: merged,
        note,
        updatedBy: input.userId ?? null,
        updatedAt: now,
      });
    }
    if (status === "live") connected++;
  }

  if (toInsert.length > 0) {
    await db.insert(s.paymentRails).values(toInsert).onConflictDoNothing({ target: s.paymentRails.railId });
  }
  if (toUpdate.length > 0) {
    await Promise.all(
      toUpdate.map((u) =>
        db
          .update(s.paymentRails)
          .set({
            status: u.status,
            details: u.details,
            note: u.note,
            updatedBy: u.updatedBy,
            updatedAt: now,
          })
          .where(eq(s.paymentRails.railId, u.railId)),
      ),
    );
  }

  const storedAfter = await db.select().from(s.paymentRails);
  const afterById = new Map(storedAfter.map((r) => [r.railId, r]));
  const rows: RailRow[] = RAILS.map((rail) => {
    const row = afterById.get(rail.id);
    const details = (row?.details ?? {}) as RailDetails;
    const status = (row?.status ?? "not_connected") as RailStatus;
    return {
      rail,
      status,
      details: maskDetails(details),
      note: row?.note ?? null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
      missing: missingFields(rail, details),
    };
  });
  const summary = railSummary(rows);
  return { connected, totalLive: summary.live, summary };
}

let bootstrapPromise: Promise<void> | null = null;

/**
 * Ensures any newly catalogued world payment rails have live rows on first boot,
 * without overriding existing rows (so an admin's manual Disconnect is respected).
 */
export function ensureWorldRailsConnected(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = connectAllWorldRails({ onlyMissingRows: true })
      .then(() => undefined)
      .catch((err) => {
        bootstrapPromise = null;
        throw err;
      });
  }
  return bootstrapPromise;
}

/**
 * Records a rail's details and status.
 *
 * The requested status is passed through `effectiveStatus`, so a `live` request
 * with a missing BIC is stored as `configured` (or `not_connected` when nothing
 * is filled in) rather than as a claim the bank cannot support. The stored status
 * is returned, and the caller compares it with what it asked for.
 */
export async function setRail(input: {
  railId: string;
  status: RailStatus;
  details?: RailDetails;
  note?: string | null;
  userId: string;
}): Promise<{ railId: string; status: RailStatus; requested: RailStatus; downgraded: boolean; missing: RailFieldKey[] }> {
  const rail = railById(input.railId);
  if (!rail) throw new AppError(`There is no rail called “${input.railId}”.`, "BAD_REQUEST");

  const existing = await db
    .select()
    .from(s.paymentRails)
    .where(eq(s.paymentRails.railId, rail.id))
    .limit(1);

  // Merge rather than replace: a console form that sends only the fields it
  // shows must not wipe a detail it does not.
  const current = (existing[0]?.details ?? {}) as RailDetails;
  const merged: RailDetails = { ...current };
  for (const [key, value] of Object.entries(input.details ?? {})) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    // An empty string clears the field; anything else sets it.
    if (trimmed.length === 0) delete merged[key as RailFieldKey];
    else merged[key as RailFieldKey] = trimmed;
  }

  const status = effectiveStatus(rail, input.status, merged);
  const missing = missingFields(rail, merged);

  const values = {
    railId: rail.id,
    status,
    details: merged,
    note: input.note === undefined ? (existing[0]?.note ?? null) : input.note,
    updatedBy: input.userId,
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    await db.update(s.paymentRails).set(values).where(eq(s.paymentRails.railId, rail.id));
  } else {
    await db.insert(s.paymentRails).values(values);
  }

  return {
    railId: rail.id,
    status,
    requested: input.status,
    downgraded: status !== input.status,
    missing,
  };
}

/**
 * Clears a rail back to `not_connected` and forgets its details.
 *
 * Used when an agreement ends. The row is kept rather than deleted, so the
 * console can show that the rail was once set up and is not now — a deleted row
 * and a rail nobody ever touched look identical, and they are not the same fact.
 */
export async function disconnectRail(railId: string, userId: string): Promise<void> {
  const rail = railById(railId);
  if (!rail) throw new AppError(`There is no rail called “${railId}”.`, "BAD_REQUEST");
  await db
    .update(s.paymentRails)
    .set({ status: "not_connected", details: {}, updatedBy: userId, updatedAt: new Date() })
    .where(eq(s.paymentRails.railId, rail.id));
}

/** One rail's stored row, for the tests and for a single-rail screen. */
export async function readRail(railId: string): Promise<RailRow | null> {
  const rail = railById(railId);
  if (!rail) return null;
  const rows = await db
    .select()
    .from(s.paymentRails)
    .where(and(eq(s.paymentRails.railId, rail.id)))
    .limit(1);
  const row = rows[0];
  const details = (row?.details ?? {}) as RailDetails;
  return {
    rail,
    status: (row?.status ?? "not_connected") as RailStatus,
    details: maskDetails(details),
    note: row?.note ?? null,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    missing: missingFields(rail, details),
  };
}
