import { randomBytes } from "node:crypto";
import { BANK_SWIFT_CODE, COIN_USD, COUNTRIES, COUNTRY_BY_CODE } from "../../shared/gcc";
import {
  DUAL_RAIL_STANDARDS,
  buildIso20022Ref,
  localInstantScheme,
  type ActiveExecutionRail,
  type DualRailConnectorStatus,
  type DualRailCorridorRow,
  type DualRailService,
} from "../../shared/dualRail";
import { DIAL_CODES } from "../../shared/recharges";
import * as q from "../db";
import * as fx from "./fx";
import { gatewayStatus } from "./gateway";
import { wiseStatus } from "./wise";
import { getTelecomProviderStatus, pickLiveProviderForOrder } from "./telecomGateway";

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

function normalizeMode(m: string | undefined, configured: boolean): DualRailConnectorStatus["mode"] {
  if (!configured) return "unconfigured";
  if (m === "live") return "live";
  if (m === "sandbox") return "sandbox";
  if (m === "test") return "test";
  return "live";
}

function buildConnectorList(): DualRailConnectorStatus[] {
  const gw = gatewayStatus();
  const wise = wiseStatus();
  const tel = getTelecomProviderStatus();

  const paytmProv = gw.providers.find((p) => p.provider === "paytm");
  const rzpProv = gw.providers.find((p) => p.provider === "razorpay");

  const connectors: DualRailConnectorStatus[] = [
    {
      id: "paytm",
      name: "Paytm Business & Payouts",
      domain: "payments",
      capabilities: ["INR UPI/Card Deposits", "INR IMPS/UPI Payouts"],
      coverage: "India (INR)",
      configured: Boolean(paytmProv?.canDeposit || paytmProv?.canPayout),
      mode: normalizeMode(paytmProv?.mode, Boolean(paytmProv?.canDeposit || paytmProv?.canPayout)),
      requiredEnv: ["PAYTM_MID", "PAYTM_MERCHANT_KEY", "PAYTM_CLIENT_ID", "PAYTM_CLIENT_SECRET"],
      fallbackRail: "GCC Built-in Settlement Rail (Bank/UPI claim & admin settlement)",
    },
    {
      id: "razorpay",
      name: "Razorpay / Razorpay X",
      domain: "payments",
      capabilities: ["INR Deposits", "INR X Payouts", "Signed Webhooks"],
      coverage: "India (INR)",
      configured: Boolean(rzpProv?.canDeposit || rzpProv?.canPayout),
      mode: normalizeMode(rzpProv?.mode, Boolean(rzpProv?.canDeposit || rzpProv?.canPayout)),
      requiredEnv: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_X_ACCOUNT_NUMBER", "RAZORPAY_WEBHOOK_SECRET"],
      fallbackRail: "GCC Built-in Settlement Rail (instant internal order & admin settle)",
    },
    {
      id: "wise",
      name: "Wise Platform Cross-Border",
      domain: "cross_border",
      capabilities: ["Multi-currency FX Payouts", "Local Bank Clearing"],
      coverage: "160+ countries (SWIFT/SEPA/ACH/FPS)",
      configured: wise.canPayout,
      mode: normalizeMode(wise.mode, wise.canPayout),
      requiredEnv: ["WISE_API_TOKEN", "WISE_PROFILE_ID"],
      fallbackRail: "GCC Built-in Settlement Rail (queued FX remittance advice)",
    },
  ];

  for (const p of tel.providers) {
    connectors.push({
      id: p.id,
      name: p.name,
      domain: "telecom",
      capabilities: p.supportsIndiaBbps
        ? ["Mobile Prepaid/Postpaid", "DTH Satellite TV", "Fiber Broadband"]
        : ["Global Mobile Airtime", "Data & eSIM Bundles"],
      coverage: p.coverage,
      configured: p.configured,
      mode: p.configured ? p.environment : "unconfigured",
      requiredEnv: p.requiredEnv,
      fallbackRail: "GCC Built-in Settlement Rail (queued order + downloadable QR receipt + 100% cancel refund)",
    });
  }

  return connectors;
}

export function getDualRailSnapshot() {
  const gw = gatewayStatus();
  const wise = wiseStatus();
  const tel = getTelecomProviderStatus();
  const connectors = buildConnectorList();
  const activeExternalCount = connectors.filter((c) => c.configured).length;

  return {
    architecture: "GCC Dual-Rail International Settlement Stack",
    swiftBic: BANK_SWIFT_CODE,
    totalCountries: COUNTRIES.length,
    rail1: {
      id: "rail_1_builtin" as const,
      name: "GCC Built-in Sovereign Settlement Rail",
      status: "active" as const,
      requiresExternalSecrets: false,
      capabilities: [
        "Instant atomic double-entry GCC wallet transfers",
        "Bank / UPI / SWIFT deposit claims with admin Confirm & Credit",
        "195-country cross-border FX quoting & queued remittance advice",
        "All 195-country commerce, travel, recharge & electronics checkout",
        "100% automatic refund on failure or self-cancel before dispatch",
        "ISO 20022 pacs.008 refs, ISO 13616 IBAN Mod-97 & printable QR receipts",
      ],
    },
    rail2: {
      id: "rail_2_live" as const,
      name: "External Live Clearing & Carrier API Rail",
      status: activeExternalCount > 0 ? ("active" as const) : ("standby" as const),
      connectedCount: activeExternalCount,
      totalConnectors: connectors.length,
      depositLive: gw.canDeposit,
      payoutLive: gw.canPayout,
      crossBorderLive: wise.canPayout,
      telecomLive: tel.anyLiveConnected,
      autoSwitchBehavior:
        "Zero-code auto-activation: when any provider secret is configured in server runtime environment, traffic routes through Rail 2 automatically and fails over to Rail 1 (or auto-refunds 100% GCC) on rejection.",
    },
    connectors,
    standards: DUAL_RAIL_STANDARDS,
    rates: {
      coinUsd: gw.usdInrRate > 0 ? COIN_USD : COIN_USD,
      usdInrRate: gw.usdInrRate,
      gccInrRate: gw.gccInrRate,
    },
  };
}

export function listDualRailCorridors(input: {
  region?: string;
  query?: string;
  onlyLive?: boolean;
}): DualRailCorridorRow[] {
  const gw = gatewayStatus();
  const wise = wiseStatus();
  const reg = input.region?.trim().toLowerCase() || "";
  const qText = input.query?.trim().toLowerCase() || "";

  const rows: DualRailCorridorRow[] = COUNTRIES.map((c) => {
    const isIndia = c.code === "IN";
    const depLive = isIndia && gw.canDeposit;
    const payLive = isIndia && gw.canPayout;
    const xbLive = wise.canPayout;
    const telProvider = pickLiveProviderForOrder(c.code);

    const scheme = localInstantScheme(c.code, c.region);

    return {
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      dialCode: DIAL_CODES[c.code] ?? "+",
      localScheme: scheme,
      isoStandard: `ISO 20022 · ISO 4217 (${c.currency}) · E.164 (${DIAL_CODES[c.code] ?? "+"})`,
      depositRail: (depLive ? "rail_2_live" : "rail_1_builtin") as ActiveExecutionRail,
      depositProvider: depLive
        ? gw.provider === "paytm"
          ? "Paytm Business (Live)"
          : "Razorpay (Live)"
        : "GCC Built-in Settlement",
      payoutRail: (payLive ? "rail_2_live" : "rail_1_builtin") as ActiveExecutionRail,
      payoutProvider: payLive
        ? gw.provider === "paytm"
          ? "Paytm Payouts (Live)"
          : "Razorpay X (Live)"
        : "GCC Built-in Settlement",
      crossBorderRail: (xbLive ? "rail_2_live" : "rail_1_builtin") as ActiveExecutionRail,
      crossBorderProvider: xbLive ? "Wise Platform (Live)" : "GCC Built-in Settlement",
      telecomRail: (telProvider ? "rail_2_live" : "rail_1_builtin") as ActiveExecutionRail,
      telecomProvider: telProvider ? `${telProvider.toUpperCase()} (Live)` : "GCC Built-in Settlement",
      failoverGuarantee: "Automatic failover to Rail 1 + 100% atomic GCC refund on external failure",
    };
  });

  return rows.filter((row) => {
    if (reg && reg !== "all" && row.region.toLowerCase() !== reg) return false;
    if (
      input.onlyLive &&
      row.depositRail !== "rail_2_live" &&
      row.payoutRail !== "rail_2_live" &&
      row.crossBorderRail !== "rail_2_live" &&
      row.telecomRail !== "rail_2_live"
    ) {
      return false;
    }
    if (!qText) return true;
    return `${row.countryName} ${row.countryCode} ${row.currency} ${row.region} ${row.dialCode} ${row.localScheme}`
      .toLowerCase()
      .includes(qText);
  });
}

export async function quoteDualRailSettlement(input: {
  countryCode: string;
  service: DualRailService;
  amountGcc: number;
}) {
  const cc = input.countryCode.trim().toUpperCase();
  const country = COUNTRY_BY_CODE[cc];
  if (!country) {
    throw new Error(`Unsupported country code: ${cc}`);
  }

  const st = await q.getSettings();
  const coinUsd = Number(st.coinUsd) > 0 ? Number(st.coinUsd) : COIN_USD;
  const amountGcc = Math.max(0.01, Math.min(1_000_000, Number(input.amountGcc) || 0));
  const amountUsd = round2(amountGcc * coinUsd);
  const lookedUp = country.currency === "USD" ? 1 : await fx.getFxRate(country.currency);
  const fxRate = lookedUp && lookedUp > 0 ? lookedUp : 1;
  const currency = lookedUp && lookedUp > 0 ? country.currency : "USD";
  const amountLocal = round2(amountUsd * fxRate);

  const gw = gatewayStatus();
  const wise = wiseStatus();
  const telProvider = pickLiveProviderForOrder(cc);

  let activeRail: ActiveExecutionRail = "rail_1_builtin";
  let providerLabel = "GCC Built-in Sovereign Settlement Rail";
  let fallbackLabel = "Not required — Rail 1 settles directly on the atomic GCC PostgreSQL ledger.";
  let settlementEta = "Instant internal ledger · manual bank/carrier confirmation";

  if (input.service === "deposit" && cc === "IN" && gw.canDeposit) {
    activeRail = "rail_2_live";
    providerLabel = gw.provider === "paytm" ? "Paytm Business (Live Rail 2)" : "Razorpay (Live Rail 2)";
    fallbackLabel = "Falls back to GCC Built-in deposit order if gateway is unavailable.";
    settlementEta = "Seconds (webhook/signature verified)";
  } else if (input.service === "payout" && cc === "IN" && gw.canPayout) {
    activeRail = "rail_2_live";
    providerLabel = gw.provider === "paytm" ? "Paytm Payouts (Live Rail 2)" : "Razorpay X (Live Rail 2)";
    fallbackLabel = "Auto-refunds 100% GCC balance if payout is rejected.";
    settlementEta = "Minutes (IMPS/UPI instant rail)";
  } else if (input.service === "cross_border" && wise.canPayout) {
    activeRail = "rail_2_live";
    providerLabel = "Wise Platform FX (Live Rail 2)";
    fallbackLabel = "Falls back to GCC Built-in remittance queue with 100% refund safety.";
    settlementEta = "Same day to 1 business day (local clearing)";
  } else if (input.service === "telecom_recharge" && telProvider) {
    activeRail = "rail_2_live";
    providerLabel = `${telProvider.toUpperCase()} Telecom API (Live Rail 2)`;
    fallbackLabel = "Auto-refunds 100% GCC balance immediately if carrier rejects.";
    settlementEta = "Seconds (carrier transaction ID recorded)";
  }

  const feeRate = activeRail === "rail_2_live" ? 0.005 : 0.0;
  const networkFeeGcc = round4(amountGcc * feeRate);
  const netGcc = round4(amountGcc - networkFeeGcc);
  const isoRef = buildIso20022Ref(input.service, cc, randomBytes(3).toString("hex"));

  return {
    iso20022Ref: isoRef,
    swiftBic: BANK_SWIFT_CODE,
    countryCode: country.code,
    countryName: country.name,
    region: country.region,
    dialCode: DIAL_CODES[country.code] ?? "+",
    localScheme: localInstantScheme(country.code, country.region),
    service: input.service,
    activeRail,
    providerLabel,
    fallbackLabel,
    settlementEta,
    amountGcc,
    networkFeeGcc,
    netGcc,
    coinUsd,
    amountUsd,
    currency,
    fxRate,
    amountLocal,
  };
}
