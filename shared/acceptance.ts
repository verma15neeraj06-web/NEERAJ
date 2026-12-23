// ──────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the bank's acceptance channels.
//
// The bank accepts value on every channel it can: the coin itself, the local
// money of all 195 countries, and cryptocurrency. This module is the ONE list of
// those channels, so the admin console, the consumer's deposit page and any
// future statement cannot disagree about what the bank accepts.
//
// WHAT "ACTIVE" MEANS, and what it does not. A channel is ACTIVE when the bank
// has somewhere to receive on it — a crypto address saved for that network, or
// an exchange rate on file for that currency. That is a configuration fact, and
// it is the only thing this module reports. It is NOT a claim that money can
// move: a deposit still needs the payment gateway's keys, and a crypto deposit
// still needs the sender to actually send. The console shows the two separately
// so a configured channel is never mistaken for a working one.
//
// The currency list is derived from the country table rather than typed again:
// 195 countries use 143 distinct currencies, and a second hand-kept list would
// drift from the first the moment a country was added.
// ──────────────────────────────────────────────────────────────────────────────
import { COUNTRIES, COUNTRY_BY_CODE } from "./gcc";

/** The three kinds of channel the bank accepts value on. */
export const ACCEPTANCE_KINDS = [
  { value: "coin", label: "Global Consumer Coin" },
  { value: "currency", label: "National currency" },
  { value: "crypto", label: "Cryptocurrency" },
] as const;

export type AcceptanceKind = (typeof ACCEPTANCE_KINDS)[number]["value"];

/** The networks the bank can receive crypto on. Mirrors `CRYPTO_NETWORKS`. */
export const ACCEPTANCE_CRYPTO_NETWORKS = ["trc20", "erc20", "bep20", "polygon"] as const;

/**
 * Every distinct currency the 195 countries use, with the countries that use it.
 *
 * Sorted by code so the console's list is stable between loads. A currency used
 * by several countries (EUR, USD, XOF…) carries all of them, which is what lets
 * the console say "EUR — 20 countries" rather than picking one arbitrarily.
 */
export function acceptanceCurrencies(): {
  currency: string;
  countries: { code: string; name: string }[];
}[] {
  const byCurrency = new Map<string, { code: string; name: string }[]>();
  for (const c of COUNTRIES) {
    const list = byCurrency.get(c.currency) ?? [];
    list.push({ code: c.code, name: c.name });
    byCurrency.set(c.currency, list);
  }
  return [...byCurrency.entries()]
    .map(([currency, countries]) => ({
      currency,
      countries: countries.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

/** How many distinct currencies the country table uses. */
export function acceptanceCurrencyCount(): number {
  return acceptanceCurrencies().length;
}

/** The currency of a country code, or null when the code is unknown. */
export function currencyForCountry(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  return COUNTRY_BY_CODE[countryCode.trim().toUpperCase()]?.currency ?? null;
}

/** One row of the acceptance board, as the console renders it. */
export type AcceptanceChannel = {
  kind: AcceptanceKind;
  /** Stable key: `coin`, `crypto:trc20`, `currency:INR`. */
  key: string;
  label: string;
  /** The sub-line: the network, or the countries that use the currency. */
  detail: string;
  /** True when the bank has somewhere to receive on this channel. */
  active: boolean;
  /** Why it is not active, or what makes it active. Never a claim money moves. */
  note: string;
};

/**
 * The whole acceptance board.
 *
 * `cryptoNetworks` is the set of networks with a saved receiving address;
 * `currencies` is the set of currency codes with an exchange rate on file. Both
 * are passed in rather than read here, so this stays a pure function the tests
 * can drive and the server can feed from one query.
 */
export function acceptanceBoard(input: {
  cryptoNetworks: string[];
  currencies: string[];
  coinUsd: number;
}): { channels: AcceptanceChannel[]; active: number; total: number } {
  const networks = new Set(input.cryptoNetworks.map((n) => n.trim().toLowerCase()));
  const rates = new Set(input.currencies.map((c) => c.trim().toUpperCase()));

  const channels: AcceptanceChannel[] = [];

  // The coin itself. Always active: the bank is the coin's issuer, so there is
  // nothing to configure before it can receive its own unit.
  channels.push({
    kind: "coin",
    key: "coin",
    label: "Global Consumer Coin (GCC)",
    detail: `Pegged at ${input.coinUsd} USD per coin`,
    active: true,
    note: "The bank issues the coin, so it can always receive it.",
  });

  // Crypto, one row per network.
  for (const network of ACCEPTANCE_CRYPTO_NETWORKS) {
    const active = networks.has(network);
    channels.push({
      kind: "crypto",
      key: `crypto:${network}`,
      label: `USDT — ${network.toUpperCase()}`,
      detail: "Cryptocurrency wallet",
      active,
      note: active
        ? "A receiving address is saved for this network."
        : "No receiving address saved for this network yet.",
    });
  }

  // Every national currency, one row each.
  for (const { currency, countries } of acceptanceCurrencies()) {
    const active = rates.has(currency);
    const names = countries.map((c) => c.name);
    const detail =
      names.length <= 3
        ? names.join(", ")
        : `${names.slice(0, 3).join(", ")} +${names.length - 3} more`;
    channels.push({
      kind: "currency",
      key: `currency:${currency}`,
      label: currency,
      detail,
      active,
      note: active
        ? "An exchange rate is on file, so this currency can be converted."
        : "No exchange rate on file — set one to accept this currency.",
    });
  }

  return {
    channels,
    active: channels.filter((c) => c.active).length,
    total: channels.length,
  };
}
