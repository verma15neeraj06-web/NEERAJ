// ──────────────────────────────────────────────────────────────────────────────
// Currency conversion — GCC into the local money of the user's country.
//
// The coin is pegged at 2.5 USD (§6.6). One GCC is therefore worth
// `2.5 × perUsd` units of any currency, where `perUsd` is how many units of that
// currency one US dollar buys.
//
// WHERE THE RATES COME FROM. Rows in `fx_rates`, each tagged with its source.
// `manual` is a rate the administrator typed; `live` is one pulled from the
// exchange-rate feed (see fx-feed.ts). The feed never overwrites a manual row,
// so a hand-set override survives a refresh. A currency with no row cannot be
// converted, and every caller says so instead of guessing.
//
// WHY THE RATE IS FROZEN ON THE ORDER. A payout is quoted, then settled a moment
// (or a day) later. If the rate moved in between, the amount the user was shown
// and the amount that left their wallet would disagree. So the order stores the
// rate it was opened at, and settlement uses that stored rate — never a fresh
// lookup.
// ──────────────────────────────────────────────────────────────────────────────
import { eq, sql } from "drizzle-orm";
import { db } from "../_core/db";
import * as s from "../../drizzle/schema";
import { COUNTRY_BY_CODE, COIN_USD } from "../../shared/gcc";
import { AppError } from "../db";
import { FX_FEED_NAME, fetchLiveRates } from "./fx-feed";
import { gatewayStatus } from "./gateway";
import { wiseStatus } from "./wise";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round4 = (v: number) => Math.round(v * 10000) / 10000;

export type FxRate = {
  currency: string;
  perUsd: number;
  note: string | null;
  /** "manual" = set by hand; "live" = written by the feed. */
  source: "manual" | "live";
  /** When the feed last wrote it. Null for a hand-set rate. */
  fetchedAt: Date | null;
  updatedAt: Date;
};

/** Every rate on file, by currency. */
export async function listFxRates(): Promise<FxRate[]> {
  const rows = await db.select().from(s.fxRates).orderBy(s.fxRates.currency);
  return rows.map((r: typeof s.fxRates.$inferSelect) => ({
    currency: r.currency,
    perUsd: num(r.perUsd),
    note: r.note,
    source: r.source === "live" ? ("live" as const) : ("manual" as const),
    fetchedAt: r.fetchedAt,
    updatedAt: r.updatedAt,
  }));
}

/**
 * One currency's rate, or null when there is no row for it. Source-agnostic: a
 * rate set by hand and a rate the feed wrote are both a rate.
 */
export async function getFxRate(currency: string): Promise<number | null> {
  const code = currency.trim().toUpperCase();
  if (!code) return null;
  const [row] = await db.select().from(s.fxRates).where(eq(s.fxRates.currency, code)).limit(1);
  if (!row) return null;
  const perUsd = num(row.perUsd);
  return perUsd > 0 ? perUsd : null;
}

/**
 * Upsert a rate. `perUsd` must be positive — a zero rate would pay nothing.
 *
 * A rate set here is `manual` unless the caller says otherwise, which is what
 * makes it an override: the feed will not touch it on its next refresh.
 */
export async function setFxRate(input: {
  currency: string;
  perUsd: number;
  note?: string | null;
  source?: "manual" | "live";
}) {
  const currency = input.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new AppError("A currency code is three letters, e.g. INR or KES.");
  }
  if (!(input.perUsd > 0)) {
    throw new AppError("A rate must be greater than zero.");
  }
  const source: "manual" | "live" = input.source === "live" ? "live" : "manual";
  const now = new Date();
  const [row] = await db
    .insert(s.fxRates)
    .values({
      currency,
      perUsd: round4(input.perUsd),
      note: input.note?.trim() || null,
      source,
      fetchedAt: source === "live" ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: s.fxRates.currency,
      set: {
        perUsd: round4(input.perUsd),
        note: input.note?.trim() || null,
        source,
        fetchedAt: source === "live" ? now : null,
        updatedAt: now,
      },
    })
    .returning();
  return {
    currency: row.currency,
    perUsd: num(row.perUsd),
    note: row.note,
    source: row.source === "live" ? ("live" as const) : ("manual" as const),
    updatedAt: row.updatedAt,
  };
}

export async function deleteFxRate(currency: string) {
  const code = currency.trim().toUpperCase();
  await db.delete(s.fxRates).where(eq(s.fxRates.currency, code));
  return { ok: true };
}

// ── the live feed ────────────────────────────────────────────────────────────

/** Which source the console is in, and whether the feed may write at all. */
export async function fxRateSource(): Promise<"manual" | "live"> {
  const [row] = await db.select().from(s.settings).where(eq(s.settings.id, "global")).limit(1);
  return row?.fxRateSource === "live" ? "live" : "manual";
}

/** Switches the console between hand-set rates and the live feed. */
export async function setFxRateSource(source: "manual" | "live") {
  const [row] = await db
    .update(s.settings)
    .set({ fxRateSource: source, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"))
    .returning();
  if (!row) {
    throw new AppError("The settings row is missing — open the admin console once and retry.", "CONFLICT");
  }
  return { source: row.fxRateSource === "live" ? ("live" as const) : ("manual" as const) };
}

/**
 * Pulls the feed and writes every rate it returns.
 *
 * A `manual` row is left exactly as the administrator set it — the feed is a
 * default, not an override. Everything else is written as `live`. The whole
 * pull is refused while the feed is off, so a stray click cannot quietly change
 * how payouts are priced.
 */
export async function refreshFxRates(): Promise<{
  updated: number;
  fetchedAt: Date;
  provider: string;
  asOf: Date | null;
}> {
  if ((await fxRateSource()) !== "live") {
    throw new AppError("The live feed is off. Turn it on before refreshing.", "CONFLICT");
  }

  const feed = await fetchLiveRates();
  const now = new Date();
  const rows = Object.entries(feed.rates).map(([currency, perUsd]) => ({
    currency,
    perUsd: round4(perUsd),
    source: "live" as const,
    fetchedAt: now,
    updatedAt: now,
  }));

  // One statement per chunk: the provider quotes ~160 currencies, and a single
  // INSERT with that many rows is a large payload for a scale-to-zero database.
  const CHUNK = 200;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db
      .insert(s.fxRates)
      .values(rows.slice(i, i + CHUNK))
      .onConflictDoUpdate({
        target: s.fxRates.currency,
        set: {
          // A hand-set rate wins: the feed only fills in what it owns.
          perUsd: sql`case when ${s.fxRates.source} = 'manual' then ${s.fxRates.perUsd} else excluded.per_usd end`,
          source: sql`case when ${s.fxRates.source} = 'manual' then 'manual' else 'live' end`,
          fetchedAt: sql`case when ${s.fxRates.source} = 'manual' then ${s.fxRates.fetchedAt} else excluded.fetched_at end`,
          updatedAt: sql`case when ${s.fxRates.source} = 'manual' then ${s.fxRates.updatedAt} else excluded.updated_at end`,
        },
      });
  }

  return { updated: rows.length, fetchedAt: now, provider: feed.provider, asOf: feed.asOf };
}

/** What the console shows about the feed: mode, freshness and coverage. */
export async function fxFeedStatus() {
  const source = await fxRateSource();
  const rows = await db.select().from(s.fxRates);
  const live = rows.filter((r) => r.source === "live");
  const manual = rows.filter((r) => r.source === "manual");
  const lastFetchedAt = live.reduce<Date | null>((acc, r) => {
    if (!r.fetchedAt) return acc;
    if (!acc || r.fetchedAt.getTime() > acc.getTime()) return r.fetchedAt;
    return acc;
  }, null);

  return {
    source,
    provider: FX_FEED_NAME,
    liveCount: live.length,
    manualCount: manual.length,
    totalCount: rows.length,
    lastFetchedAt,
    /** True when the feed has never run — the console offers the first pull. */
    neverFetched: live.length === 0,
  };
}

/**
 * The currencies the public "live value" panel quotes. A short, readable list
 * of the world's main currencies rather than all ~160 the feed returns.
 */
export const MAJOR_CURRENCIES = [
  "USD", "EUR", "GBP", "JPY", "CNY", "INR", "AED", "AUD", "CAD", "CHF",
  "SGD", "ZAR", "BRL", "MXN", "KRW", "SAR", "TRY", "IDR", "NGN", "NZD",
] as const;

export type CoinMarketRate = {
  currency: string;
  /** Units of this currency per 1 GCC, at the coin's USD peg. */
  perGcc: number;
  /** Units of this currency per 1 USD, as stored. */
  perUsd: number;
  source: "manual" | "live";
  fetchedAt: Date | null;
};

export type CoinMarketValue = {
  /** The coin's USD peg (settings.coin_usd). */
  coinUsd: number;
  /** Whether the console is on the live feed or hand-set rates. */
  source: "manual" | "live";
  provider: string;
  /** When the feed last wrote a rate, or null if it never has. */
  lastFetchedAt: Date | null;
  rates: CoinMarketRate[];
};

/**
 * The coin's value in the international market: its USD peg, and what one GCC
 * is worth in the main world currencies at the rates on file.
 *
 * The coin is pegged, not traded on an exchange, so the USD figure is the peg
 * and every other figure is `peg x perUsd` from the live feed (or a manual
 * override). A currency with no rate on file is left out rather than guessed.
 */
export async function coinMarketValue(coinUsd: number): Promise<CoinMarketValue> {
  const source = await fxRateSource();
  const rows = await db.select().from(s.fxRates);
  const byCode = new Map(rows.map((r: typeof s.fxRates.$inferSelect) => [r.currency, r]));
  const live = rows.filter((r: typeof s.fxRates.$inferSelect) => r.source === "live");
  const lastFetchedAt = live.reduce<Date | null>((acc: Date | null, r: typeof s.fxRates.$inferSelect) => {
    if (!r.fetchedAt) return acc;
    if (!acc || r.fetchedAt.getTime() > acc.getTime()) return r.fetchedAt;
    return acc;
  }, null);

  const rates: CoinMarketRate[] = [];
  for (const code of MAJOR_CURRENCIES) {
    const row = byCode.get(code);
    if (!row) continue;
    const perUsd = num(row.perUsd);
    if (!(perUsd > 0)) continue;
    rates.push({
      currency: code,
      perGcc: round4(coinUsd * perUsd),
      perUsd,
      source: row.source === "live" ? "live" : "manual",
      fetchedAt: row.fetchedAt,
    });
  }

  return { coinUsd, source, provider: FX_FEED_NAME, lastFetchedAt, rates };
}

/** Units of `currency` per 1 GCC, or null when no rate is set. */
export async function gccToLocalRate(currency: string): Promise<number | null> {
  const perUsd = await getFxRate(currency);
  if (perUsd === null) return null;
  return round4(COIN_USD * perUsd);
}

export type Conversion = {
  gcc: number;
  currency: string;
  /** Units of `currency` per 1 GCC, frozen at this moment. */
  rate: number;
  /** The local-currency amount, rounded to 4 places. */
  amount: number;
  /** Integer minor units (paise / cents / fils) for a gateway that wants them. */
  minor: number;
};

/**
 * Converts a GCC amount into a currency. Returns null when the admin has not set
 * a rate for it — the caller must then say "no rate is set for KES" rather than
 * show a number it made up.
 */
export async function convertGcc(gcc: number, currency: string): Promise<Conversion | null> {
  const code = currency.trim().toUpperCase();
  const rate = await gccToLocalRate(code);
  if (rate === null) return null;
  const amount = round4(gcc * rate);
  return { gcc: round4(gcc), currency: code, rate, amount, minor: Math.round(amount * 100) };
}

/** The currency of a country code, or null when the code is unknown. */
export function currencyForCountry(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  return COUNTRY_BY_CODE[countryCode.trim().toUpperCase()]?.currency ?? null;
}

/**
 * What a payout to this destination is denominated in, and whether a connected
 * provider can actually move it automatically right now.
 *
 * When a provider's payout credentials (e.g., RAZORPAY_X_ACCOUNT_NUMBER / Paytm
 * payouts for INR, or Wise for other currencies) are configured, the transfer
 * runs automatically. When they are not, it returns `manual_fx` so the payment
 * is converted and held safely for the platform owner to settle from their bank
 * instead of failing — and never claims a credit that did not happen.
 */
export function payoutRailFor(currency: string): "gateway" | "wise" | "manual_fx" {
  const code = currency.toUpperCase();
  if (code === "INR") return gatewayStatus().canPayout ? "gateway" : "manual_fx";
  // Every other currency is paid through Wise Platform when it is connected;
  // when it is not, the payment is held for the platform owner to settle by hand.
  return wiseStatus().canPayout ? "wise" : "manual_fx";
}
