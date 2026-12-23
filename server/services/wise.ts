// ──────────────────────────────────────────────────────────────────────────────
// Wise Platform — real international payouts (money out to any currency).
//
// The two domestic aggregators (Razorpay X and Paytm Payouts) settle INR only.
// A cross-border payment to any other country is sent through Wise Platform:
// the platform's own Wise balance is debited in USD (the coin is pegged at
// 2.5 USD) and Wise pays the beneficiary in their local currency.
//
// KEYS ARE THE OWNER'S, NEVER OURS. Everything below reads them with
// `env.secret(...)` / `env.config(...)`. `wiseStatus()` catches a missing key
// and reports `configured: false` instead, so the UI can say "Wise is not
// connected" rather than pretending a payment happened. Nothing in this file
// ever fabricates a successful transfer.
//
// Flow (Wise Platform API v1/v3):
//   1. POST /v1/accounts            create the recipient (beneficiary)
//   2. POST /v3/quotes              price the transfer (USD → local currency)
//   3. POST /v1/transfers           create the transfer against the quote
//   4. POST /v3/transfers/{id}/payments   fund it from the Wise balance
//   5. GET  /v1/transfers/{id}      read the status back
// ──────────────────────────────────────────────────────────────────────────────
import { createRequire } from "node:module";
import type { env as EnvType } from "../_core/env";
import { outboundFetch } from "../_core/fetch";

const localRequire = createRequire(import.meta.url);
let cachedEnv: typeof EnvType | null = null;
function env(): typeof EnvType {
  if (!cachedEnv) {
    cachedEnv = (localRequire("./../_core/env") as { env: typeof EnvType }).env;
  }
  return cachedEnv;
}

export class WiseError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "rejected" | "network" = "rejected",
    readonly detail?: string,
  ) {
    super(message);
    this.name = "WiseError";
  }
}

export type WiseStatus = {
  configured: boolean;
  canPayout: boolean;
  hasToken: boolean;
  hasProfileId: boolean;
  mode: "live" | "sandbox";
  baseUrl: string;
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

export function wiseToken(): string | undefined {
  return safeSecret("WISE_API_TOKEN");
}

export function wiseProfileId(): string | undefined {
  return safeSecret("WISE_PROFILE_ID") ?? safeConfig("WISE_PROFILE_ID");
}

export function wiseIsSandbox(): boolean {
  return (safeConfig("WISE_ENVIRONMENT") ?? "").trim().toLowerCase() === "sandbox";
}

export function wiseBaseUrl(): string {
  return (safeConfig("WISE_API_BASE") ?? "https://api.transferwise.com").replace(/\/+$/, "");
}

export function wiseStatus(): WiseStatus {
  const token = wiseToken();
  const profile = wiseProfileId();
  return {
    configured: Boolean(token),
    canPayout: Boolean(token && profile),
    hasToken: Boolean(token),
    hasProfileId: Boolean(profile),
    mode: wiseIsSandbox() ? "sandbox" : "live",
    baseUrl: wiseBaseUrl(),
  };
}

async function call<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = wiseToken();
  if (!token) {
    throw new WiseError(
      "Wise is not connected. Add WISE_API_TOKEN and WISE_PROFILE_ID in AI Studio → Settings → Secrets (or runtime .env) to send real international payouts.",
      "not_configured",
    );
  }
  let res: Response;
  try {
    res = await outboundFetch(`${wiseBaseUrl()}${path}`, {
      method: init.method ?? "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      timeoutMs: 20_000,
    });
  } catch (e) {
    throw new WiseError(
      "Could not reach Wise. Check the sandbox's network access and retry.",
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
    const err = parsed as { message?: string; error?: string; errors?: { message?: string }[] } | null;
    const description =
      err?.errors?.[0]?.message ?? err?.message ?? err?.error ?? `Wise answered ${res.status}.`;
    throw new WiseError(description, "rejected", text.slice(0, 500));
  }
  return parsed as T;
}

export type WisePayoutInput = {
  referenceId: string;
  /** GCC amount being sent; converted to USD at the 2.5 USD peg. */
  gccAmount: number;
  targetCurrency: string;
  holderName: string;
  email: string;
  /** Bank account number / IBAN. */
  accountNumber: string;
  /** SWIFT / BIC of the beneficiary bank. */
  swiftCode?: string | null;
  /** ISO-2 country of the beneficiary bank. */
  countryCode: string;
  narration?: string;
};

export type WisePayout = {
  id: string;
  status: string;
  /** Wise's own transfer status, e.g. incoming_payment_waiting / processing. */
  wiseStatus: string;
};

/**
 * Creates and funds a real Wise transfer.
 *
 * The recipient is created per transfer (Wise deduplicates by details), then a
 * quote is taken for the exact USD amount, the transfer is created against it
 * and funded from the platform's Wise balance. The returned id is the Wise
 * transfer id, which `fetchWiseTransfer` polls for the final status.
 */
export async function createWisePayout(input: WisePayoutInput): Promise<WisePayout> {
  const profile = wiseProfileId();
  if (!wiseToken() || !profile) {
    throw new WiseError(
      "Wise is not connected. Add WISE_API_TOKEN and WISE_PROFILE_ID in AI Studio → Settings → Secrets (or runtime .env) to send real international payouts.",
      "not_configured",
    );
  }

  const currency = input.targetCurrency.trim().toUpperCase();
  const accountNumber = (input.accountNumber || "").trim();
  if (!accountNumber) throw new WiseError("A beneficiary account number is required.", "rejected");

  // 1. recipient
  const recipient = await call<{ id: number }>("/v1/accounts", {
    body: {
      currency,
      type: "swift_code",
      profile,
      accountHolderName: input.holderName || "GCC beneficiary",
      ownedByCustomer: false,
      details: {
        legalType: "PRIVATE",
        accountNumber,
        ...(input.swiftCode ? { swiftCode: input.swiftCode.trim().toUpperCase() } : {}),
        ...(input.countryCode ? { countryCode: input.countryCode.trim().toUpperCase() } : {}),
      },
    },
  });

  // 2. quote — source is USD (the coin's peg), target is the local currency
  const sourceAmount = Math.round(input.gccAmount * 2.5 * 100) / 100;
  const quote = await call<{ id: string }>("/v3/quotes", {
    body: {
      sourceCurrency: "USD",
      targetCurrency: currency,
      sourceAmount,
      profile,
      payOut: "BANK_TRANSFER",
    },
  });

  // 3. transfer
  const transfer = await call<{ id: number; status: string }>("/v1/transfers", {
    body: {
      targetAccount: recipient.id,
      quoteUuid: quote.id,
      customerTransactionId: input.referenceId,
      details: { reference: (input.narration ?? "GCC payout").slice(0, 100) },
    },
  });

  // 4. fund from the Wise balance
  await call(`/v3/transfers/${transfer.id}/payments`, {
    body: { type: "BALANCE" },
  });

  return {
    id: String(transfer.id),
    status: transfer.status,
    wiseStatus: transfer.status,
  };
}

export async function fetchWiseTransfer(transferId: string): Promise<WisePayout> {
  const t = await call<{ id: number; status: string }>(`/v1/transfers/${encodeURIComponent(transferId)}`, {
    method: "GET",
  });
  return { id: String(t.id), status: t.status, wiseStatus: t.status };
}

/** Wise's transfer status → the app's transfer status. */
export function mapWiseStatus(status: string): "completed" | "failed" | "pending" {
  const s = (status || "").toLowerCase();
  if (["outgoing_payment_sent", "funds_converted", "completed"].includes(s)) return "completed";
  if (["cancelled", "funds_refunded", "rejected", "failed"].includes(s)) return "failed";
  return "pending";
}
