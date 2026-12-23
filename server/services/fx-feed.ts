// ──────────────────────────────────────────────────────────────────────────────
// The live exchange-rate feed.
//
// WHERE THE NUMBERS COME FROM. `open.er-api.com` is the free, key-less endpoint
// of ExchangeRate-API. It answers one JSON document quoting every currency
// against the US dollar, which is exactly the shape `fx_rates.per_usd` stores —
// so a pull is a straight write, with no cross-rate arithmetic to get wrong.
//
// WHY THIS FILE IS SEPARATE FROM fx.ts. fx.ts owns the RATES (what a currency is
// worth, and which source wins); this file owns the TRANSPORT (asking the
// provider and reading its answer). Keeping the parse in a pure function is what
// makes it testable without a network call.
//
// WHAT IT NEVER DOES. It never invents a rate. A body that is not a success, or
// that carries no usable numbers, raises — the caller then leaves the stored
// rates exactly as they were rather than writing a zero over a good rate.
// ──────────────────────────────────────────────────────────────────────────────
import { outboundFetch } from "../_core/fetch";

export const FX_FEED_URL = "https://open.er-api.com/v6/latest/USD";
export const FX_FEED_NAME = "open.er-api.com (ExchangeRate-API)";

/** Raised for anything the feed refused or could not be asked. */
export class FxFeedError extends Error {
  constructor(
    message: string,
    readonly code: "network" | "bad_response" = "bad_response",
    readonly detail?: string,
  ) {
    super(message);
    this.name = "FxFeedError";
  }
}

export type ParsedFeed = {
  /** Units of each currency per 1 USD. Only well-formed, positive entries. */
  rates: Record<string, number>;
  provider: string;
  /** The provider's own timestamp for the quote, when it reports one. */
  asOf: Date | null;
};

/**
 * Reads the provider's document. Pure — no network, no database — so the
 * acceptance rules below are testable on their own.
 *
 * A rate is kept only when the code is three uppercase letters and the value is
 * a finite number greater than zero. A zero or a negative would pay nothing or
 * take money back, and a non-numeric would poison every later multiplication.
 */
export function parseFeed(body: unknown): ParsedFeed {
  const b = (body ?? {}) as {
    result?: unknown;
    provider?: unknown;
    time_last_update_unix?: unknown;
    rates?: unknown;
  };

  if (b.result !== "success") {
    throw new FxFeedError("The exchange-rate feed did not report success.");
  }
  if (!b.rates || typeof b.rates !== "object") {
    throw new FxFeedError("The exchange-rate feed returned no rates.");
  }

  const rates: Record<string, number> = {};
  for (const [code, value] of Object.entries(b.rates as Record<string, unknown>)) {
    const n = Number(value);
    if (/^[A-Z]{3}$/.test(code) && Number.isFinite(n) && n > 0) rates[code] = n;
  }
  if (Object.keys(rates).length === 0) {
    throw new FxFeedError("The exchange-rate feed returned no usable rates.");
  }

  const provider = typeof b.provider === "string" && b.provider ? b.provider : FX_FEED_NAME;
  const unix = Number(b.time_last_update_unix);
  const asOf = Number.isFinite(unix) && unix > 0 ? new Date(unix * 1000) : null;

  return { rates, provider, asOf };
}

/** Asks the provider and parses the answer. Throws `FxFeedError` on any failure. */
export async function fetchLiveRates(): Promise<ParsedFeed> {
  let res: Response;
  try {
    res = await outboundFetch(FX_FEED_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      timeoutMs: 12_000,
    });
  } catch (e) {
    throw new FxFeedError(
      "Could not reach the exchange-rate feed. Check the app's network access and retry.",
      "network",
      e instanceof Error ? e.message : undefined,
    );
  }

  if (!res.ok) {
    throw new FxFeedError(`The exchange-rate feed answered ${res.status}.`, "bad_response");
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new FxFeedError("The exchange-rate feed did not return JSON.", "bad_response");
  }

  return parseFeed(body);
}
