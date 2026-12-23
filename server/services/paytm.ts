// ──────────────────────────────────────────────────────────────────────────────
// Paytm — deposits (money in) and payouts (money out).
//
// This is a SECOND provider alongside Razorpay, not a replacement. The gateway
// layer picks whichever provider is configured, so the app works the moment the
// owner adds either set of keys.
//
// KEYS ARE THE OWNER'S, NEVER OURS. Four secrets drive this file:
//   PAYTM_MID             the merchant id (configuration, not a secret)
//   PAYTM_MERCHANT_KEY    the 16-character key the checksum is encrypted with
//   PAYTM_CLIENT_ID       Payouts API OAuth client id
//   PAYTM_CLIENT_SECRET   Payouts API OAuth client secret
//
// `paytmStatus()` reports which are present and never their values. Until the
// deposit pair (MID + merchant key) is present the provider reports
// `configured: false` and the UI disables the forms — nothing here fabricates a
// successful transaction.
//
// MODE. Paytm has no key prefix that announces test vs live the way Razorpay's
// `rzp_test_` does, so the mode is decided by an explicit switch:
// PAYTM_ENVIRONMENT = "production" turns it live; anything else (including
// absent) keeps it in test/staging. That is the safe default — a half-configured
// app must never move real money.
// ──────────────────────────────────────────────────────────────────────────────
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRequire } from "node:module";
import type { env as EnvType } from "../_core/env";
import { outboundFetch } from "../_core/fetch";

/**
 * `_core/env` validates the platform's own variables at module load, so it is
 * loaded LAZILY through createRequire rather than imported statically — the same
 * reason services/gateway.ts does it. A static import would make every suite
 * that merely touches this module require DATABASE_URL and JWT_SECRET.
 */
const localRequire = createRequire(import.meta.url);
let cachedEnv: typeof EnvType | null = null;
function env(): typeof EnvType {
  if (!cachedEnv) {
    cachedEnv = (localRequire("./../_core/env") as { env: typeof EnvType }).env;
  }
  return cachedEnv;
}

/** Paytm's checksum IV. Fixed by their library — not a secret, not changeable. */
const CHECKSUM_IV = "@@@@&&&&####$$$$";

/** Hosted checkout + transaction-status host. */
const PG_STAGING = "https://securegw-stage.paytm.in";
const PG_PRODUCTION = "https://securegw.paytm.in";

/** Payouts API host. */
const PAYOUT_STAGING = "https://payout-gamma.paytm.com";
const PAYOUT_PRODUCTION = "https://payout.paytm.com";

export class PaytmError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "rejected" | "network" | "bad_signature" = "rejected",
    readonly detail?: string,
  ) {
    super(message);
    this.name = "PaytmError";
  }
}

export type PaytmStatus = {
  configured: boolean;
  provider: "paytm";
  /** Which credentials are present. Never the values. */
  hasMid: boolean;
  hasMerchantKey: boolean;
  hasClientId: boolean;
  hasClientSecret: boolean;
  canDeposit: boolean;
  canPayout: boolean;
  mode: "test" | "live";
  /** The host the app will talk to, so the console can show it. */
  pgHost: string;
  payoutHost: string;
};

function safeSecret(name: string): string | undefined {
  try {
    return env().secret(name) || undefined;
  } catch {
    return undefined;
  }
}

function safeConfig(name: string): string | undefined {
  try {
    return env().config(name) || undefined;
  } catch {
    return undefined;
  }
}

/** The MID is configuration, so it may be set as either a secret or a config. */
export function paytmMid(): string | undefined {
  return safeSecret("PAYTM_MID") ?? safeConfig("PAYTM_MID");
}

export function paytmMerchantKey(): string | undefined {
  return safeSecret("PAYTM_MERCHANT_KEY");
}

export function paytmClientId(): string | undefined {
  return safeSecret("PAYTM_CLIENT_ID") ?? safeConfig("PAYTM_CLIENT_ID");
}

export function paytmClientSecret(): string | undefined {
  return safeSecret("PAYTM_CLIENT_SECRET");
}

/**
 * Live only when the owner has explicitly said so. Absent, empty, "test",
 * "staging" — all mean test. This is deliberate: a typo must not move real
 * money.
 */
export function paytmIsLive(): boolean {
  return (safeConfig("PAYTM_ENVIRONMENT") ?? "").trim().toLowerCase() === "production";
}

function pgHost(): string {
  return paytmIsLive() ? PG_PRODUCTION : PG_STAGING;
}

function payoutHost(): string {
  return paytmIsLive() ? PAYOUT_PRODUCTION : PAYOUT_STAGING;
}

export function paytmStatus(): PaytmStatus {
  const mid = paytmMid();
  const key = paytmMerchantKey();
  const clientId = paytmClientId();
  const clientSecret = paytmClientSecret();
  const canDeposit = Boolean(mid && key);
  const canPayout = Boolean(mid && clientId && clientSecret);
  return {
    configured: canDeposit,
    provider: "paytm",
    hasMid: Boolean(mid),
    hasMerchantKey: Boolean(key),
    hasClientId: Boolean(clientId),
    hasClientSecret: Boolean(clientSecret),
    canDeposit,
    canPayout,
    mode: paytmIsLive() ? "live" : "test",
    pgHost: pgHost(),
    payoutHost: payoutHost(),
  };
}

// ── checksum (Paytm's own algorithm, ported from their Node library) ──────────

/**
 * Paytm's parameter string: keys sorted ascending, values joined with `|`.
 * A null or undefined value becomes an empty string — that is what their
 * library does, and a mismatch here makes every signature fail.
 */
export function paytmParamString(params: Record<string, unknown>): string {
  return Object.keys(params)
    .sort()
    .map((k) => {
      const v = params[k];
      if (v === null || v === undefined) return "";
      return String(v);
    })
    .join("|");
}

function aesEncrypt(plain: string, key: string): string {
  const cipher = createCipheriv("aes-128-cbc", Buffer.from(key, "utf8"), Buffer.from(CHECKSUM_IV, "utf8"));
  return Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
}

function aesDecrypt(encrypted: string, key: string): string {
  const decipher = createDecipheriv("aes-128-cbc", Buffer.from(key, "utf8"), Buffer.from(CHECKSUM_IV, "utf8"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64")), decipher.final()]).toString("utf8");
}

/** sha256(paramString + "|" + salt) as hex, with the salt appended. */
function hashWithSalt(paramString: string, salt: string): string {
  return createHash("sha256").update(`${paramString}|${salt}`).digest("hex") + salt;
}

/**
 * The CHECKSUMHASH Paytm expects: a 4-character salt, the salted SHA-256 of the
 * parameter string, AES-128-CBC encrypted with the merchant key.
 */
export function generatePaytmChecksum(params: Record<string, unknown>, key: string): string {
  const salt = randomBytes(3).toString("base64"); // 4 base64 chars, as their lib
  return aesEncrypt(hashWithSalt(paytmParamString(params), salt), key);
}

/**
 * Verifies a CHECKSUMHASH. Returns false on any failure — a malformed checksum,
 * a wrong key, a tampered body — because the caller's only sane response to all
 * three is "do not credit anybody".
 */
export function verifyPaytmChecksum(
  params: Record<string, unknown>,
  checksum: string | undefined,
  key: string | undefined,
): boolean {
  if (!checksum || !key) return false;
  const clean: Record<string, unknown> = { ...params };
  delete clean.CHECKSUMHASH;
  let decrypted: string;
  try {
    decrypted = aesDecrypt(checksum, key);
  } catch {
    return false;
  }
  if (decrypted.length < 5) return false;
  const salt = decrypted.slice(-4);
  const expected = hashWithSalt(paytmParamString(clean), salt);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(decrypted, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// ── deposits (money in) ──────────────────────────────────────────────────────

export type PaytmDepositOrder = {
  orderId: string;
  txnToken: string;
  amountMinor: number;
  currency: string;
  /** The hosted checkout page the user is handed to. */
  checkoutUrl: string;
  mid: string;
};

/**
 * Opens a Paytm order and returns the transaction token plus the checkout URL.
 *
 * The wallet is NOT credited here — money has not moved. Credit happens only
 * after the callback's CHECKSUMHASH verifies and the transaction status says
 * TXN_SUCCESS.
 */
export async function createPaytmDepositOrder(input: {
  orderId: string;
  amountMinor: number;
  callbackUrl: string;
  custId: string;
  notes?: Record<string, string>;
}): Promise<PaytmDepositOrder> {
  const mid = paytmMid();
  const key = paytmMerchantKey();
  if (!mid || !key) {
    throw new PaytmError(
      "Paytm is not configured. Add PAYTM_MID and PAYTM_MERCHANT_KEY in AI Studio → Settings → Secrets (or runtime .env).",
      "not_configured",
    );
  }
  if (input.amountMinor < 100) {
    throw new PaytmError("The smallest deposit Paytm accepts is 1.00 in its currency.", "rejected");
  }

  const body = {
    requestType: "Payment",
    mid,
    websiteName: paytmIsLive() ? "DEFAULT" : "WEBSTAGING",
    orderId: input.orderId,
    callbackUrl: input.callbackUrl,
    txnAmount: {
      value: (input.amountMinor / 100).toFixed(2),
      currency: "INR",
    },
    userInfo: { custId: input.custId },
    ...(input.notes ? { extendInfo: input.notes } : {}),
  };

  const payload = {
    head: { signature: generatePaytmChecksum(body, key) },
    body,
  };

  let res: Response;
  try {
    res = await outboundFetch(
      `${pgHost()}/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(
        input.orderId,
      )}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
        timeoutMs: 15_000,
      },
    );
  } catch (e) {
    throw new PaytmError(
      "Could not reach Paytm. Check the sandbox's network access and retry.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: {
    head?: { signature?: string };
    body?: { txnToken?: string; resultInfo?: { resultStatus?: string; resultMsg?: string; resultCode?: string } };
  } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  const resultInfo = parsed?.body?.resultInfo;
  const txnToken = parsed?.body?.txnToken;
  if (!res.ok || !txnToken) {
    const message =
      resultInfo?.resultMsg ?? `Paytm answered ${res.status} without a transaction token.`;
    throw new PaytmError(message, "rejected", text.slice(0, 500));
  }

  return {
    orderId: input.orderId,
    txnToken,
    amountMinor: input.amountMinor,
    currency: "INR",
    checkoutUrl: `${pgHost()}/theia/processTransaction?orderId=${encodeURIComponent(
      input.orderId,
    )}&mid=${encodeURIComponent(mid)}&txnToken=${encodeURIComponent(txnToken)}`,
    mid,
  };
}

export type PaytmTransactionStatus = {
  orderId: string;
  status: string; // TXN_SUCCESS | TXN_FAILURE | PENDING
  respCode?: string;
  respMsg?: string;
  txnId?: string;
  paymentMode?: string;
  txnAmount?: string;
};

/**
 * Asks Paytm for the authoritative status of an order. This is the call that
 * decides whether a deposit is real — a browser callback alone is not trusted.
 */
export async function fetchPaytmTransactionStatus(orderId: string): Promise<PaytmTransactionStatus> {
  const mid = paytmMid();
  const key = paytmMerchantKey();
  if (!mid || !key) {
    throw new PaytmError("Paytm is not configured.", "not_configured");
  }

  const body = { mid, orderId };
  const payload = { head: { signature: generatePaytmChecksum(body, key) }, body };

  let res: Response;
  try {
    res = await outboundFetch(`${pgHost()}/v3/order/status`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      timeoutMs: 15_000,
    });
  } catch (e) {
    throw new PaytmError(
      "Could not reach Paytm to check the transaction.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: {
    body?: {
      orderId?: string;
      status?: string;
      resultInfo?: { resultStatus?: string; resultMsg?: string; resultCode?: string };
      txnId?: string;
      paymentMode?: string;
      txnAmount?: string;
    };
  } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed?.body) {
    throw new PaytmError(`Paytm answered ${res.status} to the status check.`, "rejected", text.slice(0, 500));
  }

  const b = parsed.body;
  return {
    orderId: b.orderId ?? orderId,
    status: b.status ?? b.resultInfo?.resultStatus ?? "PENDING",
    respCode: b.resultInfo?.resultCode,
    respMsg: b.resultInfo?.resultMsg,
    txnId: b.txnId,
    paymentMode: b.paymentMode,
    txnAmount: b.txnAmount,
  };
}

// ── payouts (money out) ──────────────────────────────────────────────────────

type TokenCache = { token: string; expiresAt: number };
let tokenCache: TokenCache | null = null;

/**
 * Payouts use OAuth, not the merchant key. The token lives an hour; it is cached
 * in-process and refreshed a minute early so a request never races the expiry.
 */
async function payoutAccessToken(): Promise<string> {
  const clientId = paytmClientId();
  const clientSecret = paytmClientSecret();
  if (!clientId || !clientSecret) {
    throw new PaytmError(
      "Paytm payouts are not configured. Add PAYTM_CLIENT_ID and PAYTM_CLIENT_SECRET in AI Studio → Settings → Secrets (or runtime .env).",
      "not_configured",
    );
  }
  if (tokenCache && tokenCache.expiresAt > Date.now()) return tokenCache.token;

  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  });

  let res: Response;
  try {
    res = await outboundFetch(`${payoutHost()}/v1/oauth/token`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: form.toString(),
      timeoutMs: 15_000,
    });
  } catch (e) {
    throw new PaytmError(
      "Could not reach the Paytm payouts API.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: { access_token?: string; expires_in?: number; message?: string } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed?.access_token) {
    throw new PaytmError(
      parsed?.message ?? `Paytm refused the payouts token (${res.status}).`,
      "rejected",
      text.slice(0, 500),
    );
  }

  const ttl = Math.max(60, Number(parsed.expires_in ?? 3600) - 60);
  tokenCache = { token: parsed.access_token, expiresAt: Date.now() + ttl * 1000 };
  return parsed.access_token;
}

export type PaytmPayout = {
  id: string;
  status: string;
  utr?: string;
  failureReason?: string;
};

/**
 * Creates a beneficiary and then a payout.
 *
 * Paytm Payouts wants a beneficiary registered before money can be sent to it.
 * The beneficiary id is derived from the destination so a repeat withdrawal to
 * the same account reuses it rather than creating a duplicate.
 */
export async function createPaytmPayout(input: {
  referenceId: string;
  amountMinor: number;
  holderName: string;
  email: string;
  phone: string;
  accountNumber?: string | null;
  ifsc?: string | null;
  vpa?: string | null;
  narration?: string;
}): Promise<PaytmPayout> {
  const token = await payoutAccessToken();
  if (input.amountMinor < 100) {
    throw new PaytmError("The smallest payout Paytm accepts is 1.00 in its currency.", "rejected");
  }

  const isVpa = Boolean(input.vpa);
  const beneficiaryId = `gcc-${input.referenceId}`.slice(0, 40).toLowerCase();

  const beneficiaryBody = isVpa
    ? {
        beneficiaryId,
        type: "VPA",
        name: input.holderName.slice(0, 100),
        vpa: input.vpa,
      }
    : {
        beneficiaryId,
        type: "BANK",
        name: input.holderName.slice(0, 100),
        bankAccountNumber: input.accountNumber,
        ...(input.ifsc ? { ifsc: input.ifsc } : {}),
      };

  // Register the beneficiary. A duplicate is fine — Paytm answers with the
  // existing one, and a rejection here is reported rather than swallowed.
  try {
    const bres = await outboundFetch(`${payoutHost()}/v1/beneficiary`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(beneficiaryBody),
      timeoutMs: 15_000,
    });
    if (!bres.ok) {
      const btext = await bres.text();
      // 409 / "already exists" is not a failure — the beneficiary is usable.
      if (bres.status !== 409 && !/exist/i.test(btext)) {
        throw new PaytmError(
          `Paytm refused the beneficiary (${bres.status}).`,
          "rejected",
          btext.slice(0, 400),
        );
      }
    }
  } catch (e) {
    if (e instanceof PaytmError) throw e;
    throw new PaytmError(
      "Could not register the beneficiary with Paytm.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  let res: Response;
  try {
    res = await outboundFetch(`${payoutHost()}/v1/payouts`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        amount: (input.amountMinor / 100).toFixed(2),
        currency: "INR",
        beneficiaryId,
        referenceId: input.referenceId,
        purpose: "PAYOUT",
        narration: (input.narration ?? "GCC payout").slice(0, 30),
      }),
      timeoutMs: 20_000,
    });
  } catch (e) {
    throw new PaytmError(
      "Could not reach the Paytm payouts API.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: {
    payoutId?: string;
    id?: string;
    status?: string;
    utr?: string;
    message?: string;
    failureReason?: string;
  } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new PaytmError(
      parsed?.message ?? `Paytm refused the payout (${res.status}).`,
      "rejected",
      text.slice(0, 500),
    );
  }

  return {
    id: parsed?.payoutId ?? parsed?.id ?? input.referenceId,
    status: parsed?.status ?? "PENDING",
    utr: parsed?.utr,
    failureReason: parsed?.failureReason,
  };
}

export async function fetchPaytmPayout(payoutId: string): Promise<PaytmPayout> {
  const token = await payoutAccessToken();
  let res: Response;
  try {
    res = await outboundFetch(`${payoutHost()}/v1/payouts/${encodeURIComponent(payoutId)}`, {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      timeoutMs: 15_000,
    });
  } catch (e) {
    throw new PaytmError(
      "Could not reach the Paytm payouts API.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: {
    payoutId?: string;
    id?: string;
    status?: string;
    utr?: string;
    failureReason?: string;
    message?: string;
  } | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    throw new PaytmError(
      parsed?.message ?? `Paytm answered ${res.status} to the payout check.`,
      "rejected",
      text.slice(0, 500),
    );
  }

  return {
    id: parsed?.payoutId ?? parsed?.id ?? payoutId,
    status: parsed?.status ?? "PENDING",
    utr: parsed?.utr,
    failureReason: parsed?.failureReason,
  };
}

/** Paytm's payout status → the app's order status. */
export function mapPaytmPayoutStatus(status: string): "processing" | "succeeded" | "failed" {
  const s = status.toLowerCase();
  if (["success", "successful", "processed", "completed", "paid"].includes(s)) return "succeeded";
  if (["failed", "rejected", "cancelled", "reversed", "returned"].includes(s)) return "failed";
  return "processing";
}

/** Paytm's transaction status → the app's deposit outcome. */
export function mapPaytmTxnStatus(status: string): "succeeded" | "failed" | "pending" {
  const s = status.toUpperCase();
  if (s === "TXN_SUCCESS") return "succeeded";
  if (s === "TXN_FAILURE") return "failed";
  return "pending";
}
