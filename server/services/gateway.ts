// ─────────────────────────────────────────────────────────────────────────────
// Payment gateway — deposits (money in) and payouts (money out).
//
// Provider: Razorpay. It is the one aggregator that covers every rail the
// specification asks for in one account: bank accounts and post-office accounts
// through IMPS/NEFT payouts, and Paytm / BHIM / UPI through a VPA payout or a
// UPI collect. Deposits go through Razorpay Orders + Checkout; payouts go
// through Razorpay X (contacts → fund accounts → payouts).
//
// KEYS ARE THE OWNER'S, NEVER OURS. Everything below reads them with
// `env.secret(...)`, which throws when the key is absent. `gatewayStatus()`
// catches that and reports `configured: false` instead, so the UI can say
// "no gateway key is set" rather than pretending a payment happened. Nothing in
// this file ever fabricates a successful transaction.
// ─────────────────────────────────────────────────────────────────────────────
import { createHmac, timingSafeEqual } from "node:crypto";
import { createRequire } from "node:module";
import type { env as EnvType } from "../_core/env";
import { outboundFetch } from "../_core/fetch";
import {
  PaytmError,
  createPaytmDepositOrder,
  createPaytmPayout,
  fetchPaytmPayout,
  fetchPaytmTransactionStatus,
  mapPaytmPayoutStatus,
  mapPaytmTxnStatus,
  paytmMerchantKey,
  paytmStatus,
  verifyPaytmChecksum,
} from "./paytm";

/**
 * `_core/env` validates the platform's own variables at module load, so it is
 * loaded LAZILY through createRequire rather than imported statically. A static
 * import would make every suite that merely touches this module require
 * DATABASE_URL and JWT_SECRET — which broke the platform's own test-caller
 * suite the moment this file started importing it.
 */
const localRequire = createRequire(import.meta.url);
let cachedEnv: typeof EnvType | null = null;
function env(): typeof EnvType {
  if (!cachedEnv) {
    cachedEnv = (localRequire("./../_core/env") as { env: typeof EnvType }).env;
  }
  return cachedEnv;
}

const RAZORPAY_API = "https://api.razorpay.com/v1";

/** Raised for anything the gateway refused or could not be asked. */
export class GatewayError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "rejected" | "network" | "bad_signature" = "rejected",
    readonly detail?: string,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

export type GatewayProvider = "razorpay" | "paytm";

export type GatewayStatus = {
  configured: boolean;
  /** The provider that will actually be used, or "none" when neither is set. */
  provider: GatewayProvider | "none";
  /** Every provider and whether it is ready — the console lists them all. */
  providers: {
    provider: GatewayProvider;
    configured: boolean;
    canDeposit: boolean;
    canPayout: boolean;
    mode: "test" | "live" | "unknown";
  }[];
  /** Which Razorpay credentials are present. Never the values. */
  hasKeyId: boolean;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  /** Payouts (money out) need a separate Razorpay X account number. */
  hasPayoutAccount: boolean;
  /** Detailed Paytm credential readiness flags. Never the values. */
  paytm: {
    hasMid: boolean;
    hasMerchantKey: boolean;
    hasClientId: boolean;
    hasClientSecret: boolean;
    isLive: boolean;
    pgHost: string;
    payoutHost: string;
  };
  canDeposit: boolean;
  canPayout: boolean;
  mode: "test" | "live" | "unknown";
  /** USD→INR used to price 1 GCC; the peg itself is fixed at 2.5 USD. */
  usdInrRate: number;
  /** INR value of one GCC at the configured rate. */
  gccInrRate: number;
};

function safeSecret(name: string): string | undefined {
  try {
    return env().secret(name) || undefined;
  } catch {
    return undefined;
  }
}

function keyId(): string | undefined {
  // A key id is configuration, not a secret, so it may be set either way.
  return safeSecret("RAZORPAY_KEY_ID") ?? (() => {
    try {
      return env().config("RAZORPAY_KEY_ID") || undefined;
    } catch {
      return undefined;
    }
  })();
}

function keySecret(): string | undefined {
  return safeSecret("RAZORPAY_KEY_SECRET");
}

function webhookSecret(): string | undefined {
  return safeSecret("RAZORPAY_WEBHOOK_SECRET");
}

export function payoutAccountNumber(): string | undefined {
  return safeSecret("RAZORPAY_X_ACCOUNT_NUMBER");
}

export function usdInrRate(): number {
  try {
    const v = Number(env().config("USD_INR_RATE", "88"));
    return Number.isFinite(v) && v > 0 ? v : 88;
  } catch {
    return 88;
  }
}

/** 1 GCC = 2.5 USD (§6.6), priced into the gateway's settlement currency. */
export function gccToGatewayRate(): number {
  return 2.5 * usdInrRate();
}

export function gatewayStatus(): GatewayStatus {
  const id = keyId();
  const secret = keySecret();
  const razorpayCanDeposit = Boolean(id && secret);
  const razorpayCanPayout = Boolean(razorpayCanDeposit && payoutAccountNumber());
  const razorpayMode: GatewayStatus["mode"] = id?.startsWith("rzp_live")
    ? "live"
    : id?.startsWith("rzp_test")
      ? "test"
      : "unknown";

  const pt = paytmStatus();

  // Paytm wins when it is ready: it is the provider the owner asked for most
  // recently, and a configured Paytm account is a deliberate choice. Razorpay
  // remains the fallback so an app that already had it keeps working.
  const active: GatewayProvider | "none" = pt.canDeposit
    ? "paytm"
    : razorpayCanDeposit
      ? "razorpay"
      : "none";

  const canDeposit = active === "paytm" ? pt.canDeposit : razorpayCanDeposit;
  const canPayout = active === "paytm" ? pt.canPayout : razorpayCanPayout;
  const mode: GatewayStatus["mode"] = active === "paytm" ? pt.mode : razorpayMode;

  return {
    configured: canDeposit,
    provider: active,
    providers: [
      {
        provider: "paytm",
        configured: pt.configured,
        canDeposit: pt.canDeposit,
        canPayout: pt.canPayout,
        mode: pt.mode,
      },
      {
        provider: "razorpay",
        configured: razorpayCanDeposit,
        canDeposit: razorpayCanDeposit,
        canPayout: razorpayCanPayout,
        mode: razorpayMode,
      },
    ],
    hasKeyId: Boolean(id),
    hasKeySecret: Boolean(secret),
    hasWebhookSecret: Boolean(webhookSecret()),
    hasPayoutAccount: Boolean(payoutAccountNumber()),
    paytm: {
      hasMid: pt.hasMid,
      hasMerchantKey: pt.hasMerchantKey,
      hasClientId: pt.hasClientId,
      hasClientSecret: pt.hasClientSecret,
      isLive: pt.mode === "live",
      pgHost: pt.pgHost,
      payoutHost: pt.payoutHost,
    },
    canDeposit,
    canPayout,
    mode,
    usdInrRate: usdInrRate(),
    gccInrRate: gccToGatewayRate(),
  };
}

/** The provider a new order should go through. */
export function activeProvider(): GatewayProvider | "none" {
  return gatewayStatus().provider;
}

function authHeader(): string {
  const id = keyId();
  const secret = keySecret();
  if (!id || !secret) {
    throw new GatewayError(
      "No payment gateway key is configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in AI Studio → Settings → Secrets (or runtime .env).",
      "not_configured",
    );
  }
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

async function call<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const authorization = authHeader();
  let res: Response;
  try {
    res = await outboundFetch(`${RAZORPAY_API}${path}`, {
      method: init.method ?? "POST",
      headers: {
        authorization,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      timeoutMs: 15_000,
    });
  } catch (e) {
    throw new GatewayError(
      "Could not reach the payment gateway. Check the sandbox's network access and retry.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const error = parsed as { error?: { description?: string; reason?: string } } | null;
    const description =
      error?.error?.description ?? error?.error?.reason ?? `The gateway answered ${res.status}.`;
    throw new GatewayError(description, "rejected", text.slice(0, 500));
  }
  return parsed as T;
}

// ── deposits (money in) ─────────────────────────────────────────────────────

export type DepositOrder = {
  orderId: string;
  amountMinor: number;
  currency: string;
  keyId: string;
  /** Which aggregator opened it. */
  provider: GatewayProvider;
  /** Present when the gateway wants the user handed off to a hosted page. */
  checkoutUrl?: string;
  /** Paytm's transaction token, needed by its checkout page. */
  txnToken?: string;
  /** Paytm's merchant id, which its checkout page also needs. */
  mid?: string;
};

/**
 * Opens a deposit order with whichever provider is configured.
 *
 * The wallet is NOT credited here — money has not moved yet. Credit happens only
 * after the provider confirms the payment (a verified browser callback, a
 * verified webhook, or an authoritative status check).
 */
export async function createDepositOrder(input: {
  receipt: string;
  amountMinor: number;
  notes?: Record<string, string>;
  /** Paytm needs a callback URL and a customer id; Razorpay ignores both. */
  callbackUrl?: string;
  custId?: string;
}): Promise<DepositOrder> {
  const provider = activeProvider();

  if (provider === "paytm") {
    try {
      const order = await createPaytmDepositOrder({
        orderId: input.receipt,
        amountMinor: input.amountMinor,
        callbackUrl: input.callbackUrl ?? "",
        custId: input.custId ?? "gcc-user",
        notes: input.notes,
      });
      return {
        orderId: order.orderId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        keyId: order.mid,
        provider: "paytm",
        checkoutUrl: order.checkoutUrl,
        txnToken: order.txnToken,
        mid: order.mid,
      };
    } catch (e) {
      if (e instanceof PaytmError) {
        throw new GatewayError(e.message, e.code, e.detail);
      }
      throw e;
    }
  }

  if (input.amountMinor < 100) {
    throw new GatewayError("The smallest deposit the gateway accepts is 1.00 in its currency.", "rejected");
  }
  const order = await call<{ id: string; amount: number; currency: string }>("/orders", {
    body: {
      amount: input.amountMinor,
      currency: "INR",
      receipt: input.receipt,
      notes: input.notes ?? {},
      payment_capture: 1,
    },
  });
  return {
    orderId: order.id,
    amountMinor: order.amount,
    currency: order.currency,
    keyId: keyId() ?? "",
    provider: "razorpay",
  };
}

/**
 * Razorpay's checkout signature is HMAC-SHA256 of `${order_id}|${payment_id}`
 * keyed with the API secret. A mismatch means the callback was forged.
 */
export function verifyDepositSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = keySecret();
  if (!secret) throw new GatewayError("No gateway key configured.", "not_configured");
  const expected = createHmac("sha256", secret)
    .update(`${input.orderId}|${input.paymentId}`)
    .digest("hex");
  return safeEqualHex(expected, input.signature);
}

/** Webhook signature: HMAC-SHA256 of the RAW body, keyed with the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string | undefined): boolean {
  const secret = webhookSecret();
  if (!secret) return false;
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

/** True when a signing secret is configured, so a callback can be verified. */
export function webhookSecretConfigured(): boolean {
  return Boolean(webhookSecret());
}

/**
 * Signs a body exactly the way the gateway does. The console's test button uses
 * this so it exercises the REAL endpoint — a test that skipped the signature
 * would prove nothing about the thing that actually breaks.
 */
export function signWebhookBody(rawBody: string): string | undefined {
  const secret = webhookSecret();
  if (!secret) return undefined;
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * This app's own webhook address, for a loopback POST. In dev the API listens on
 * API_PORT (Vite owns PORT); in prod the single process listens on PORT.
 */
export function selfWebhookUrl(): string {
  const e = env();
  const port = e.isProd ? e.port : e.apiPort;
  return `http://127.0.0.1:${port}/trpc/gateway.webhookPost`;
}

/**
 * Verifies a Paytm callback. Paytm does not sign the raw body — it puts a
 * CHECKSUMHASH inside the form fields, which is the AES-encrypted salted hash of
 * those same fields. So the caller passes the parsed fields and the checksum.
 */
export function verifyPaytmCallback(fields: Record<string, unknown>): boolean {
  const checksum = typeof fields.CHECKSUMHASH === "string" ? fields.CHECKSUMHASH : undefined;
  return verifyPaytmChecksum(fields, checksum, paytmMerchantKey());
}

/**
 * Asks Paytm for the authoritative status of a deposit. A browser callback is a
 * claim; this is the check that decides whether the money is real.
 */
export async function checkPaytmDeposit(orderId: string): Promise<{
  status: "succeeded" | "failed" | "pending";
  txnId?: string;
  method?: string;
  raw: string;
}> {
  const st = await fetchPaytmTransactionStatus(orderId);
  return {
    status: mapPaytmTxnStatus(st.status),
    txnId: st.txnId,
    method: st.paymentMode,
    raw: st.status,
  };
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export async function fetchPayment(paymentId: string): Promise<{
  id: string;
  status: string;
  amount: number;
  order_id?: string;
  method?: string;
}> {
  return call(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET" });
}

// ── payouts (money out) ─────────────────────────────────────────────────────

type Contact = { id: string };
type FundAccount = { id: string };
type Payout = { id: string; status: string; utr?: string; failure_reason?: string };

async function ensureContact(input: {
  name: string;
  email: string;
  phone: string;
  referenceId: string;
}): Promise<string> {
  const contact = await call<Contact>("/contacts", {
    body: {
      name: input.name.slice(0, 50),
      email: input.email,
      contact: input.phone.replace(/[^0-9]/g, "").slice(-10) || "9999999999",
      type: "customer",
      reference_id: input.referenceId,
      notes: { source: "gcc-wallet" },
    },
  });
  return contact.id;
}

async function ensureFundAccount(input: {
  contactId: string;
  channel: string;
  holderName: string;
  accountNumber?: string | null;
  ifsc?: string | null;
  vpa?: string | null;
}): Promise<string> {
  if (input.channel === "upi" || input.channel === "bhim" || input.channel === "paytm") {
    if (!input.vpa) throw new GatewayError("A UPI / BHIM / Paytm payout needs a VPA.", "rejected");
    const fa = await call<FundAccount>("/fund_accounts", {
      body: {
        contact_id: input.contactId,
        account_type: "vpa",
        vpa: { address: input.vpa },
      },
    });
    return fa.id;
  }
  if (!input.accountNumber) throw new GatewayError("A bank or post-office payout needs an account number.", "rejected");
  const fa = await call<FundAccount>("/fund_accounts", {
    body: {
      contact_id: input.contactId,
      account_type: "bank_account",
      bank_account: {
        name: input.holderName,
        ...(input.ifsc ? { ifsc: input.ifsc } : {}),
        account_number: input.accountNumber,
      },
    },
  });
  return fa.id;
}

/**
 * Creates a real payout through Razorpay X. The mode follows the rail:
 *   bank / post_office → IMPS (falls back to NEFT at the gateway's discretion)
 *   paytm / bhim / upi → UPI
 *
 * Returns the gateway's payout id and its first status. `pending`/`processing`
 * is normal — the money lands a moment later and the queue status is what the
 * app shows; only a `processed` status credits the wallet debit as final.
 */
export async function createPayout(input: {
  referenceId: string;
  amountMinor: number;
  channel: string;
  holderName: string;
  email: string;
  phone: string;
  accountNumber?: string | null;
  ifsc?: string | null;
  vpa?: string | null;
  narration?: string;
}): Promise<Payout> {
  const provider = activeProvider();

  if (provider === "paytm") {
    try {
      const p = await createPaytmPayout({
        referenceId: input.referenceId,
        amountMinor: input.amountMinor,
        holderName: input.holderName,
        email: input.email,
        phone: input.phone,
        accountNumber: input.accountNumber,
        ifsc: input.ifsc,
        vpa: input.vpa,
        narration: input.narration,
      });
      return { id: p.id, status: p.status, utr: p.utr, failure_reason: p.failureReason };
    } catch (e) {
      if (e instanceof PaytmError) throw new GatewayError(e.message, e.code, e.detail);
      throw e;
    }
  }

  const account = payoutAccountNumber();
  if (!account) {
    throw new GatewayError(
      "No payout account is configured. Add RAZORPAY_X_ACCOUNT_NUMBER (your Razorpay X current account) in AI Studio → Settings → Secrets (or runtime .env).",
      "not_configured",
    );
  }
  if (input.amountMinor < 100) {
    throw new GatewayError("The smallest payout the gateway accepts is 1.00 in its currency.", "rejected");
  }

  const contactId = await ensureContact({
    name: input.holderName,
    email: input.email,
    phone: input.phone,
    referenceId: `${input.referenceId}-c`,
  });
  const fundAccountId = await ensureFundAccount({
    contactId,
    channel: input.channel,
    holderName: input.holderName,
    accountNumber: input.accountNumber,
    ifsc: input.ifsc,
    vpa: input.vpa,
  });

  const isUpi = ["upi", "bhim", "paytm"].includes(input.channel);
  return call<Payout>("/payouts", {
    body: {
      account_number: account,
      fund_account_id: fundAccountId,
      amount: input.amountMinor,
      currency: "INR",
      mode: isUpi ? "UPI" : "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: input.referenceId,
      narration: (input.narration ?? "GCC payout").slice(0, 30),
      notes: { source: "gcc-wallet" },
    },
  });
}

export async function fetchPayout(payoutId: string): Promise<Payout> {
  if (activeProvider() === "paytm") {
    try {
      const p = await fetchPaytmPayout(payoutId);
      return { id: p.id, status: p.status, utr: p.utr, failure_reason: p.failureReason };
    } catch (e) {
      if (e instanceof PaytmError) throw new GatewayError(e.message, e.code, e.detail);
      throw e;
    }
  }
  return call(`/payouts/${encodeURIComponent(payoutId)}`, { method: "GET" });
}

/** The gateway's own status → the app's order status. */
export function mapPayoutStatus(status: string): "processing" | "succeeded" | "failed" {
  const s = status.toLowerCase();
  if (s === "processed") return "succeeded";
  if (["rejected", "failed", "cancelled", "reversed"].includes(s)) return "failed";
  return "processing";
}

/**
 * Maps a payout status from whichever provider produced it. Paytm's vocabulary
 * (SUCCESS / FAILED / PENDING) differs from Razorpay's (processed / rejected).
 */
export function mapProviderPayoutStatus(provider: GatewayProvider, status: string): "processing" | "succeeded" | "failed" {
  return provider === "paytm" ? mapPaytmPayoutStatus(status) : mapPayoutStatus(status);
}
