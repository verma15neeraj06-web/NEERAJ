import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "../_core/db";
import { env } from "../_core/env";
import { outboundFetch } from "../_core/fetch";
import * as s from "../../drizzle/schema";

// ─────────────────────────────────────────────────────────────────────────────
// Teamily Real-Time Sync Bridge
//   Source: https://globalconsumerscoins.ai.studio
//   Target: https://gcc-wallet-t867dh10.teamily.run
//
// Delivers signed non-PII task/order/catalog updates via HTTPS webhook POST
// (HMAC-SHA256) and persists every event in PostgreSQL (`bridge_events`) so
// events can be inspected, retried, or pulled via GET /api/bridge/tasks using
// Bearer auth (`TEAMILY_BRIDGE_SECRET`).
// ─────────────────────────────────────────────────────────────────────────────

export const BRIDGE_SOURCE_ORIGIN = "https://globalconsumerscoins.ai.studio";
export const BRIDGE_TARGET_ORIGIN = "https://gcc-wallet-t867dh10.teamily.run";
export const DEFAULT_BRIDGE_WEBHOOK_URL = `${BRIDGE_TARGET_ORIGIN}/api/gcc-bridge/events`;

const ALLOWED_BRIDGE_HOSTS = new Set(["gcc-wallet-t867dh10.teamily.run"]);
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomEventId(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return `BRG-${code}`;
}

export function resolveBridgeWebhookUrl(): string {
  const configured = process.env.TEAMILY_BRIDGE_URL?.trim();
  if (!configured) return DEFAULT_BRIDGE_WEBHOOK_URL;
  try {
    const parsed = new URL(configured);
    const host = parsed.hostname.toLowerCase();
    const allowed =
      parsed.protocol === "https:" &&
      (ALLOWED_BRIDGE_HOSTS.has(host) || host.endsWith(".teamily.run"));
    if (allowed) {
      return parsed.toString();
    }
  } catch {
    // Fall back safely to default allowlisted target URL
  }
  return DEFAULT_BRIDGE_WEBHOOK_URL;
}

function getBridgeSecret(): string | null {
  const secret = process.env.TEAMILY_BRIDGE_SECRET?.trim();
  return secret && secret.length >= 16 ? secret : null;
}

export function isBridgeSecretConfigured(): boolean {
  return getBridgeSecret() !== null;
}

export function verifyBridgeBearer(authHeader: string | undefined): {
  ok: boolean;
  reason?: "unconfigured" | "unauthorized";
} {
  const secret = getBridgeSecret();
  if (!secret) return { ok: false, reason: "unconfigured" };
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, reason: "unauthorized" };
  }
  const token = authHeader.slice(7).trim();
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return { ok: false, reason: "unauthorized" };
  return timingSafeEqual(a, b) ? { ok: true } : { ok: false, reason: "unauthorized" };
}

function signPayload(secret: string, timestamp: string, rawBody: string): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return `sha256=${digest}`;
}

export type BridgeEventInput = {
  eventType: string;
  module: "healthcare" | "electronics" | "recharges" | "catalog" | "bridge";
  entityRef: string;
  /** Strictly non-PII task metadata (status, ref, counts, totals, countryCode). */
  payload: Record<string, string | number | boolean | null>;
};

async function attemptDelivery(row: typeof s.bridgeEvents.$inferSelect) {
  const targetUrl = resolveBridgeWebhookUrl();
  const secret = getBridgeSecret();
  const now = new Date();

  if (!secret) {
    const [updated] = await db
      .update(s.bridgeEvents)
      .set({
        status: "queued",
        targetUrl,
        lastError: "TEAMILY_BRIDGE_SECRET not configured in Secrets (queued for pull API or retry once set).",
        lastAttemptAt: now,
      })
      .where(eq(s.bridgeEvents.id, row.id))
      .returning();
    return updated ?? row;
  }

  const envelope = JSON.stringify({
    protocol: "gcc-bridge-v1",
    eventId: row.eventId,
    eventType: row.eventType,
    module: row.module,
    entityRef: row.entityRef,
    source: BRIDGE_SOURCE_ORIGIN,
    occurredAt: row.createdAt.toISOString(),
    data: JSON.parse(row.payloadJson) as Record<string, unknown>,
  });

  const ts = String(Math.floor(now.getTime() / 1000));
  const signature = signPayload(secret, ts, envelope);

  try {
    const res = await outboundFetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-GCC-Bridge-Event": row.eventType,
        "X-GCC-Bridge-Id": row.eventId,
        "X-GCC-Bridge-Source": BRIDGE_SOURCE_ORIGIN,
        "X-GCC-Bridge-Timestamp": ts,
        "X-GCC-Bridge-Signature": signature,
      },
      body: envelope,
      timeoutMs: 6_000,
    });

    if (res.ok) {
      const [updated] = await db
        .update(s.bridgeEvents)
        .set({
          status: "delivered",
          targetUrl,
          attempts: row.attempts + 1,
          lastHttpStatus: res.status,
          lastError: null,
          lastAttemptAt: now,
          deliveredAt: now,
        })
        .where(eq(s.bridgeEvents.id, row.id))
        .returning();
      return updated ?? row;
    }

    const [updated] = await db
      .update(s.bridgeEvents)
      .set({
        status: "failed",
        targetUrl,
        attempts: row.attempts + 1,
        lastHttpStatus: res.status,
        lastError: `Target returned HTTP ${res.status}`,
        lastAttemptAt: now,
      })
      .where(eq(s.bridgeEvents.id, row.id))
      .returning();
    return updated ?? row;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error delivering webhook";
    const [updated] = await db
      .update(s.bridgeEvents)
      .set({
        status: "failed",
        targetUrl,
        attempts: row.attempts + 1,
        lastHttpStatus: null,
        lastError: msg.slice(0, 240),
        lastAttemptAt: now,
      })
      .where(eq(s.bridgeEvents.id, row.id))
      .returning();
    return updated ?? row;
  }
}

/**
 * Records a non-PII task update in the outbox and attempts signed delivery to
 * gcc-wallet-t867dh10.teamily.run. Never throws so user transactions are unaffected.
 */
export async function emitBridgeEvent(input: BridgeEventInput): Promise<void> {
  try {
    const targetUrl = resolveBridgeWebhookUrl();
    const [row] = await db
      .insert(s.bridgeEvents)
      .values({
        eventId: randomEventId(),
        eventType: input.eventType.slice(0, 80),
        module: input.module,
        entityRef: input.entityRef.slice(0, 80),
        sourceOrigin: BRIDGE_SOURCE_ORIGIN,
        targetUrl,
        payloadJson: JSON.stringify(input.payload),
        status: "queued",
        attempts: 0,
      })
      .returning();

    if (row) {
      await attemptDelivery(row);
    }
  } catch (err) {
    console.warn("[bridge] emit skipped:", err instanceof Error ? err.message : String(err));
  }
}

/** Sends a live diagnostic test task immediately and returns the saved row. */
export async function sendBridgeTestEvent() {
  const targetUrl = resolveBridgeWebhookUrl();
  const [row] = await db
    .insert(s.bridgeEvents)
    .values({
      eventId: randomEventId(),
      eventType: "bridge.test",
      module: "bridge",
      entityRef: "SYNC-CHECK",
      sourceOrigin: BRIDGE_SOURCE_ORIGIN,
      targetUrl,
      payloadJson: JSON.stringify({
        message: "Live sync bridge check from Global Consumer Coin",
        source: BRIDGE_SOURCE_ORIGIN,
        target: BRIDGE_TARGET_ORIGIN,
        sentAt: new Date().toISOString(),
      }),
      status: "queued",
      attempts: 0,
    })
    .returning();

  if (!row) throw new Error("Could not enqueue bridge test event.");
  return attemptDelivery(row);
}

/** Checks HTTPS reachability of the hardcoded target origin (no user-supplied URLs). */
export async function pingTeamilyTarget(): Promise<{
  targetOrigin: string;
  reachable: boolean;
  httpStatus: number | null;
  latencyMs: number;
  checkedAt: string;
  error: string | null;
}> {
  const started = Date.now();
  try {
    const res = await outboundFetch(BRIDGE_TARGET_ORIGIN, {
      method: "HEAD",
      timeoutMs: 6_000,
    });
    return {
      targetOrigin: BRIDGE_TARGET_ORIGIN,
      reachable: res.status >= 200 && res.status < 500,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      error: null,
    };
  } catch (err) {
    return {
      targetOrigin: BRIDGE_TARGET_ORIGIN,
      reachable: false,
      httpStatus: null,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : "Unreachable",
    };
  }
}

export async function retryBridgeEvent(eventId: string) {
  const [existing] = await db
    .select()
    .from(s.bridgeEvents)
    .where(eq(s.bridgeEvents.id, eventId))
    .limit(1);
  if (!existing) throw new Error("Bridge event not found.");
  return attemptDelivery(existing);
}

export async function retryPendingBridgeEvents(limit = 25): Promise<{ attempted: number; delivered: number }> {
  const pending = await db
    .select()
    .from(s.bridgeEvents)
    .where(inArray(s.bridgeEvents.status, ["queued", "failed"]))
    .orderBy(desc(s.bridgeEvents.createdAt))
    .limit(Math.min(50, Math.max(1, limit)));

  let delivered = 0;
  for (const row of pending) {
    const updated = await attemptDelivery(row);
    if (updated.status === "delivered") delivered += 1;
  }
  return { attempted: pending.length, delivered };
}

export async function listBridgePullTasks(input: { sinceIso?: string; limit?: number }) {
  const maxRows = Math.min(200, Math.max(1, input.limit ?? 100));
  const sinceDate = input.sinceIso ? new Date(input.sinceIso) : null;
  const validSince = sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;

  const rows = validSince
    ? await db
        .select()
        .from(s.bridgeEvents)
        .where(gte(s.bridgeEvents.createdAt, validSince))
        .orderBy(desc(s.bridgeEvents.createdAt))
        .limit(maxRows)
    : await db.select().from(s.bridgeEvents).orderBy(desc(s.bridgeEvents.createdAt)).limit(maxRows);

  return rows.map((r) => ({
    eventId: r.eventId,
    eventType: r.eventType,
    module: r.module,
    entityRef: r.entityRef,
    source: r.sourceOrigin,
    status: r.status,
    occurredAt: r.createdAt.toISOString(),
    data: JSON.parse(r.payloadJson) as Record<string, unknown>,
  }));
}

export async function getBridgeStatus() {
  const events = await db
    .select()
    .from(s.bridgeEvents)
    .orderBy(desc(s.bridgeEvents.createdAt))
    .limit(60);

  let delivered = 0;
  let queued = 0;
  let failed = 0;
  for (const e of events) {
    if (e.status === "delivered") delivered += 1;
    else if (e.status === "failed") failed += 1;
    else queued += 1;
  }

  return {
    sourceOrigin: BRIDGE_SOURCE_ORIGIN,
    targetOrigin: BRIDGE_TARGET_ORIGIN,
    webhookUrl: resolveBridgeWebhookUrl(),
    pullEndpointPath: "/api/bridge/tasks",
    healthEndpointPath: "/api/bridge/health",
    copyEndpointPath: "/api/bridge/copy",
    manifestEndpointPath: "/api/bridge/manifest",
    copyLinkEpoch,
    secretConfigured: isBridgeSecretConfigured(),
    counts: {
      total: events.length,
      delivered,
      queued,
      failed,
    },
    events,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Signed, Expiring, Revocable Full-App Copy & Manifest Links
//   Allows https://gcc-wallet-t867dh10.teamily.run to copy the full app zip
//   or read the structured blueprint manifest without exposing source publicly.
// ─────────────────────────────────────────────────────────────────────────────

export type BridgeCopyScope = "full" | "code-only" | "manifest";

const DEFAULT_PUBLIC_ORIGIN = "https://ais-pre-otxdtn3fvpk7olvi5wu6eu-46712648060.asia-east1.run.app";
const SAFE_HOST_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

// In-memory revocation epoch; incrementing immediately invalidates all issued links.
let copyLinkEpoch = 1;

function getCopyLinkSigningKey(): string {
  const configured = getBridgeSecret();
  if (configured) return configured;
  // Derive a dedicated subkey from the server runtime JWT secret so signed links
  // work securely out of the box without hardcoding any fallback literal secret.
  return createHmac("sha256", env.jwtSecret).update("gcc-bridge-copy-link-v1").digest("hex");
}

function signCopyToken(scope: BridgeCopyScope, exp: number, epoch: number): string {
  return createHmac("sha256", getCopyLinkSigningKey())
    .update(`${epoch}.${scope}.${exp}`)
    .digest("hex");
}

export function resolveTrustedPublicOrigin(opts: {
  forwardedProto?: string;
  forwardedHost?: string;
  host?: string;
}): string {
  const rawHost = (opts.forwardedHost ?? opts.host ?? "").split(",")[0]?.trim() ?? "";
  if (!rawHost || !SAFE_HOST_RE.test(rawHost)) {
    return DEFAULT_PUBLIC_ORIGIN;
  }
  const hostname = rawHost.split(":")[0]?.toLowerCase() ?? "";
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  const rawProto = (opts.forwardedProto ?? "").split(",")[0]?.trim().toLowerCase();
  const proto = isLocal
    ? rawProto === "https"
      ? "https"
      : "http"
    : rawProto === "http" && !hostname.endsWith(".run.app") && !hostname.endsWith(".ai.studio")
      ? "http"
      : "https";
  return `${proto}://${rawHost}`;
}

export function createSignedCopyLinks(opts: { baseOrigin: string; ttlHours: number }) {
  const ttlHours = Math.min(168, Math.max(1, Math.floor(opts.ttlHours || 24)));
  const exp = Math.floor(Date.now() / 1000) + ttlHours * 3600;
  const epoch = copyLinkEpoch;
  const origin = opts.baseOrigin.replace(/\/+$/, "");

  const fullSig = signCopyToken("full", exp, epoch);
  const codeSig = signCopyToken("code-only", exp, epoch);
  const manifestSig = signCopyToken("manifest", exp, epoch);

  return {
    fullZipUrl: `${origin}/api/bridge/copy?mode=full&exp=${exp}&sig=${fullSig}`,
    codeOnlyZipUrl: `${origin}/api/bridge/copy?mode=code-only&exp=${exp}&sig=${codeSig}`,
    manifestUrl: `${origin}/api/bridge/manifest?exp=${exp}&sig=${manifestSig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    ttlHours,
    epoch,
    usesConfiguredBridgeSecret: isBridgeSecretConfigured(),
  };
}

export function verifySignedCopyToken(opts: {
  scope: BridgeCopyScope;
  expRaw?: string;
  sigRaw?: string;
}): { ok: true; exp: number } | { ok: false; reason: "missing" | "expired" | "invalid" } {
  const expStr = opts.expRaw?.trim() ?? "";
  const sigStr = opts.sigRaw?.trim().toLowerCase() ?? "";
  if (!expStr || !sigStr) return { ok: false, reason: "missing" };
  if (!/^\d+$/.test(expStr) || !/^[a-f0-9]{64}$/.test(sigStr)) {
    return { ok: false, reason: "invalid" };
  }

  const exp = Number(expStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(exp) || exp <= nowSec) {
    return { ok: false, reason: "expired" };
  }
  if (exp > nowSec + 169 * 3600) {
    return { ok: false, reason: "invalid" };
  }

  const expected = signCopyToken(opts.scope, exp, copyLinkEpoch);
  const a = Buffer.from(sigStr, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, exp };
}

export function revokeAllCopyLinks() {
  copyLinkEpoch += 1;
  return { epoch: copyLinkEpoch };
}

export function buildAppManifest(copyBaseOrigin: string) {
  const origin = copyBaseOrigin.replace(/\/+$/, "");
  return {
    protocol: "gcc-bridge-v1",
    generatedAt: new Date().toISOString(),
    appName: "Global Consumer Coin",
    sourceOrigin: BRIDGE_SOURCE_ORIGIN,
    targetOrigin: BRIDGE_TARGET_ORIGIN,
    copyBaseOrigin: origin,
    coverage: {
      countriesSupported: 195,
      currenciesSupported: 166,
      liveCategories: 17,
    },
    architecture: {
      frontend: "React 19 + Vite + Tailwind CSS + Wouter + tRPC",
      backend: "Node.js + Hono + tRPC + Drizzle ORM",
      database: "PostgreSQL (Cloud SQL)",
      databaseTables: 52,
    },
    categories: [
      "hotel",
      "aeroplane",
      "mobile",
      "computer",
      "grocery",
      "fuel",
      "cab",
      "cinema",
      "ship",
      "jewelry",
      "apparel",
      "cosmetics",
      "digital",
      "hospital",
      "clinic",
      "pharmacy",
      "medical_wholesale",
    ],
    modules: [
      "Wallet & Ledger",
      "Cross-Border FX & Transfers",
      "195-Country Healthcare (Hospitals, Clinics, Pharmacies, Wholesale Medical)",
      "Electronics & Mobile Recharges",
      "17-Category Live Price & Media Catalog",
      "Digital ID Cards & QR Receipts",
      "Admin Console & Approvals",
      "Teamily Real-Time Sync Bridge",
    ],
    routes: {
      public: ["/", "/login", "/register"],
      wallet: [
        "/wallet",
        "/wallet/healthcare",
        "/wallet/electronics",
        "/wallet/recharges",
        "/wallet/hotels",
        "/wallet/flights",
        "/wallet/groceries",
        "/wallet/fuel",
        "/wallet/cabs",
        "/wallet/cinema",
        "/wallet/ships",
        "/wallet/jewelry",
        "/wallet/apparel",
        "/wallet/cosmetics",
        "/wallet/digital",
      ],
      admin: ["/admin", "/admin/healthcare", "/admin/bridge"],
      bridgeApi: {
        health: `${origin}/api/bridge/health`,
        pullTasks: `${origin}/api/bridge/tasks`,
        copyArchive: `${origin}/api/bridge/copy?mode=full|code-only&exp=...&sig=...`,
        manifest: `${origin}/api/bridge/manifest?exp=...&sig=...`,
        targetWebhook: resolveBridgeWebhookUrl(),
      },
    },
    copyInstructions: [
      "Fetch the signed full or code-only archive URL before it expires.",
      "Unzip into your teamily.run workspace and run npm install.",
      "Copy .env.example to .env and provide DATABASE_URL, JWT_SECRET, and matching TEAMILY_BRIDGE_SECRET.",
      "Run drizzle push to create the 52 PostgreSQL tables, then npm run build && npm start.",
    ],
  };
}

