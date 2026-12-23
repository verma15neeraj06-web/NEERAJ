import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { env } from "../_core/env";

// Application-level encryption & tamper-evident blind indexing for consumer
// registration data and GCC-CC-SS-00000-00001 account IDs.
//
// Cipher:    AES-256-GCM (authenticated encryption, 12-byte random IV, 16-byte tag)
// Integrity: HMAC-SHA256 blind index for constant-time tamper verification
// Keying:    Uses DATA_ENCRYPTION_KEY (if configured in server env/Secrets) or
//            HKDF-SHA256 derived 256-bit key from runtime JWT_SECRET. Zero
//            hardcoded keys exist in source control.

const ENVELOPE_PREFIX = "enc:v1:";
const IV_BYTES = 12;

function loadMasterMaterial(): { bytes: Buffer; source: "DATA_ENCRYPTION_KEY" | "HKDF(JWT_SECRET)" } {
  try {
    const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
    if (raw && raw.length >= 32) {
      return { bytes: Buffer.from(raw, "utf8"), source: "DATA_ENCRYPTION_KEY" };
    }
  } catch {
    // Fall through to HKDF-derived runtime key.
  }
  return { bytes: Buffer.from(env.jwtSecret, "utf8"), source: "HKDF(JWT_SECRET)" };
}

function deriveKey(info: string): Buffer {
  const { bytes } = loadMasterMaterial();
  const out = hkdfSync("sha256", bytes, Buffer.from("gcc-vault-salt-v1", "utf8"), Buffer.from(info, "utf8"), 32);
  return Buffer.from(out);
}

/** Encrypts a UTF-8 string using AES-256-GCM into an `enc:v1:<iv>:<tag>:<ct>` envelope. */
export function encryptText(plaintext: string): string {
  const key = deriveKey("gcc-aes-256-gcm-v1");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENVELOPE_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/** Decrypts an `enc:v1:<iv>:<tag>:<ct>` AES-256-GCM envelope. Returns null if malformed or tampered. */
export function decryptText(envelope: string | null | undefined): string | null {
  if (!envelope || !envelope.startsWith(ENVELOPE_PREFIX)) return null;
  const parts = envelope.slice(ENVELOPE_PREFIX.length).split(":");
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, ctHex] = parts;
  try {
    const key = deriveKey("gcc-aes-256-gcm-v1");
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const ct = Buffer.from(ctHex, "hex");
    if (iv.length !== IV_BYTES || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function encryptJson(value: unknown): string {
  return encryptText(JSON.stringify(value));
}

export function decryptJson<T = Record<string, unknown>>(envelope: string | null | undefined): T | null {
  const raw = decryptText(envelope);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Produces a deterministic HMAC-SHA256 blind index for integrity checks & lookup without plaintext leaks. */
export function hashBlindIndex(domain: string, value: string): string {
  const key = deriveKey(`gcc-blind-index:${domain}`);
  return createHmac("sha256", key).update(value.trim().toLowerCase(), "utf8").digest("hex");
}

/** Constant-time verification of a stored blind index digest. */
export function verifyBlindIndex(domain: string, value: string, storedHex: string | null | undefined): boolean {
  if (!storedHex) return false;
  try {
    const expected = Buffer.from(hashBlindIndex(domain, value), "hex");
    const actual = Buffer.from(storedHex, "hex");
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function vaultStatus() {
  const { source } = loadMasterMaterial();
  return {
    active: true,
    cipher: "AES-256-GCM",
    integrityHash: "HMAC-SHA256",
    envelopeVersion: "v1",
    keySource: source,
    usesCustomEnvKey: source === "DATA_ENCRYPTION_KEY",
  };
}
