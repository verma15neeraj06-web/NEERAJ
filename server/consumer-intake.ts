// ── AGENT-OWNED: receiving a consumer's shared export from another GCC Wallet site ──
//
// The wallet's "Export data" page assembles the signed-in consumer's own live
// data into one JSON document (`server/consumer-export.ts`) and its "Share to
// site" button POSTs that document to another GCC Wallet deployment. This module
// is the receiving half: it validates the document's shape, records who it is
// about and where it came from, and stores the whole document as received.
//
// What this module does NOT do: it does not merge the document into this site's
// accounts, wallets or ledger. The document describes an account on the SENDING
// site; this site has no way to verify it and no account here it belongs to. It
// is kept as a record for a person to read, and nothing in the app treats it as
// authoritative for money or identity.
import { desc } from "drizzle-orm";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";

export const EXPORT_FORMAT = "gcc-wallet-consumer-export";
export const EXPORT_VERSION = 1;

/** The largest document this endpoint will accept, in bytes. */
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;

export class IntakeError extends Error {
  code: "BAD_REQUEST" | "PAYLOAD_TOO_LARGE";
  constructor(message: string, code: "BAD_REQUEST" | "PAYLOAD_TOO_LARGE" = "BAD_REQUEST") {
    super(message);
    this.code = code;
  }
}

type IncomingDocument = {
  format?: unknown;
  version?: unknown;
  generatedAt?: unknown;
  account?: { userId?: unknown; email?: unknown } | null;
  profile?: { fullName?: unknown; email?: unknown } | null;
  wallet?: { walletId?: unknown } | null;
  [key: string]: unknown;
};

function str(v: unknown, max = 300): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  return t.slice(0, max);
}

function parseDate(v: unknown): Date | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Validates and stores one received document. Returns the row's id and size.
 * Throws IntakeError for a document that is not a GCC Wallet consumer export.
 */
export async function receiveConsumerData(
  document: unknown,
  meta: { receivedFrom?: string | null } = {},
): Promise<{ id: string; bytes: number; receivedAt: Date }> {
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new IntakeError("The body must be a JSON object — the consumer export document.");
  }
  const doc = document as IncomingDocument;
  if (doc.format !== EXPORT_FORMAT) {
    throw new IntakeError(
      `Not a GCC Wallet consumer export: expected format "${EXPORT_FORMAT}".`,
    );
  }
  const version = typeof doc.version === "number" ? doc.version : Number(doc.version);
  if (!Number.isInteger(version) || version < 1) {
    throw new IntakeError("The document has no valid version number.");
  }
  if (version > EXPORT_VERSION) {
    throw new IntakeError(
      `This site understands export version ${EXPORT_VERSION}; the document is version ${version}.`,
    );
  }

  let bytes: number;
  try {
    bytes = Buffer.byteLength(JSON.stringify(document), "utf8");
  } catch {
    throw new IntakeError("The document could not be serialised.");
  }
  if (bytes > MAX_DOCUMENT_BYTES) {
    throw new IntakeError(
      `The document is ${bytes} bytes; this endpoint accepts at most ${MAX_DOCUMENT_BYTES}.`,
      "PAYLOAD_TOO_LARGE",
    );
  }

  const sourceUserId = str(doc.account?.userId, 100);
  const sourceEmail = str(doc.profile?.email, 200) ?? str(doc.account?.email, 200);
  const sourceName = str(doc.profile?.fullName, 200);
  const sourceWalletId = str(doc.wallet?.walletId, 100);
  const generatedAt = parseDate(doc.generatedAt);

  const [row] = await db
    .insert(s.consumerDataIntake)
    .values({
      format: EXPORT_FORMAT,
      version,
      sourceUserId,
      sourceName,
      sourceEmail,
      sourceWalletId,
      generatedAt,
      receivedFrom: str(meta.receivedFrom, 100),
      document: document as Record<string, unknown>,
      bytes,
    })
    .returning({ id: s.consumerDataIntake.id, receivedAt: s.consumerDataIntake.receivedAt });

  return { id: row.id, bytes, receivedAt: row.receivedAt };
}

/** Every received document, newest first, without the full payload. */
export async function listConsumerIntake(limit = 100) {
  const rows = await db
    .select({
      id: s.consumerDataIntake.id,
      format: s.consumerDataIntake.format,
      version: s.consumerDataIntake.version,
      sourceUserId: s.consumerDataIntake.sourceUserId,
      sourceName: s.consumerDataIntake.sourceName,
      sourceEmail: s.consumerDataIntake.sourceEmail,
      sourceWalletId: s.consumerDataIntake.sourceWalletId,
      generatedAt: s.consumerDataIntake.generatedAt,
      receivedAt: s.consumerDataIntake.receivedAt,
      receivedFrom: s.consumerDataIntake.receivedFrom,
      bytes: s.consumerDataIntake.bytes,
    })
    .from(s.consumerDataIntake)
    .orderBy(desc(s.consumerDataIntake.receivedAt))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows;
}

/** One received document, with its full payload. */
export async function getConsumerIntake(id: string) {
  const rows = await db
    .select()
    .from(s.consumerDataIntake)
    .where((await import("drizzle-orm")).eq(s.consumerDataIntake.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/** The largest chunk text accepted in one request (well under the 128 KB cap). */
export const MAX_CHUNK_CHARS = 60_000;
/** The most chunks one upload may have. */
export const MAX_CHUNKS = 64;

/**
 * Stores one chunk of a large export. Chunks are keyed by the sender's upload
 * id and their index; re-sending the same index replaces it, so a retried
 * request is harmless.
 */
export async function storeConsumerChunk(
  uploadId: string,
  idx: number,
  data: string,
): Promise<{ stored: true; idx: number }> {
  if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_CHUNKS) {
    throw new IntakeError(`Chunk index must be between 0 and ${MAX_CHUNKS - 1}.`);
  }
  if (typeof data !== "string" || data.length === 0) {
    throw new IntakeError("Chunk data is empty.");
  }
  if (data.length > MAX_CHUNK_CHARS) {
    throw new IntakeError(
      `Chunk is ${data.length} characters; the limit is ${MAX_CHUNK_CHARS}.`,
      "PAYLOAD_TOO_LARGE",
    );
  }
  const { eq, and } = await import("drizzle-orm");
  const existing = await db
    .select({ id: s.consumerDataChunks.id })
    .from(s.consumerDataChunks)
    .where(and(eq(s.consumerDataChunks.uploadId, uploadId), eq(s.consumerDataChunks.idx, idx)))
    .limit(1);
  if (existing[0]) {
    await db
      .update(s.consumerDataChunks)
      .set({ data })
      .where(eq(s.consumerDataChunks.id, existing[0].id));
  } else {
    await db.insert(s.consumerDataChunks).values({ uploadId, idx, data });
  }
  return { stored: true, idx };
}

/**
 * Joins the chunks of one upload, parses the document and stores it. The
 * chunks are deleted afterwards whether or not the document was valid.
 */
export async function completeConsumerUpload(
  uploadId: string,
  meta: { receivedFrom?: string | null } = {},
): Promise<{ id: string; bytes: number; receivedAt: Date }> {
  const { asc, eq } = await import("drizzle-orm");
  const chunks = await db
    .select({ idx: s.consumerDataChunks.idx, data: s.consumerDataChunks.data })
    .from(s.consumerDataChunks)
    .where(eq(s.consumerDataChunks.uploadId, uploadId))
    .orderBy(asc(s.consumerDataChunks.idx));

  if (chunks.length === 0) {
    throw new IntakeError("No chunks were received for this upload.");
  }
  // Every index from 0 to the highest must be present — a gap means a chunk
  // never arrived, and joining what is there would produce a corrupt document.
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].idx !== i) {
      throw new IntakeError(`Chunk ${i} is missing; the upload is incomplete.`);
    }
  }
  const text = chunks.map((c) => c.data).join("");
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    throw new IntakeError("The joined chunks were not valid JSON.");
  }
  try {
    return await receiveConsumerData(document, meta);
  } finally {
    await db.delete(s.consumerDataChunks).where(eq(s.consumerDataChunks.uploadId, uploadId));
  }
}
