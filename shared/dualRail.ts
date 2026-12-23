// Pure shared definitions for the Global Consumer Coin Dual-Rail Payment Stack.
// Combines Rail 1 (Built-in Sovereign Settlement — always active, zero external keys)
// with Rail 2 (External Clearing & Carrier APIs — auto-activates via server env).

export type DualRailService = "deposit" | "payout" | "cross_border" | "telecom_recharge";

export type ActiveExecutionRail = "rail_1_builtin" | "rail_2_live";

export interface DualRailConnectorStatus {
  id: string;
  name: string;
  domain: "payments" | "cross_border" | "telecom";
  capabilities: string[];
  coverage: string;
  configured: boolean;
  mode: "live" | "sandbox" | "test" | "unconfigured";
  requiredEnv: string[];
  fallbackRail: string;
}

export interface DualRailCorridorRow {
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  dialCode: string;
  localScheme: string;
  isoStandard: string;
  depositRail: ActiveExecutionRail;
  depositProvider: string;
  payoutRail: ActiveExecutionRail;
  payoutProvider: string;
  crossBorderRail: ActiveExecutionRail;
  crossBorderProvider: string;
  telecomRail: ActiveExecutionRail;
  telecomProvider: string;
  failoverGuarantee: string;
}

export interface DualRailStandardsItem {
  code: string;
  name: string;
  status: "active";
  scope: string;
}

export const DUAL_RAIL_STANDARDS: DualRailStandardsItem[] = [
  {
    code: "ISO 20022",
    name: "pacs.008 / camt.053 Messaging Format",
    status: "active",
    scope: "Structured end-to-end remittance references & ledger statement exports",
  },
  {
    code: "ISO 4217",
    name: "Global Currency Codes",
    status: "active",
    scope: "Multi-currency FX quoting across all 195 supported jurisdictions",
  },
  {
    code: "ISO 13616",
    name: "IBAN Mod-97 Check Digits",
    status: "active",
    scope: "Deterministic wallet IBAN generation and cross-border validation",
  },
  {
    code: "ISO 9362",
    name: "SWIFT / BIC Routing Identifier",
    status: "active",
    scope: "Institutional bank code embedded on every remittance & QR receipt",
  },
  {
    code: "ITU-T E.164",
    name: "International Telecom Addressing",
    status: "active",
    scope: "Standardized dialing prefixes across 195 countries for mobile & DTH",
  },
  {
    code: "ACID Ledger",
    name: "Atomic Double-Entry Settlement",
    status: "active",
    scope: "PostgreSQL transactional debit + automatic 100% refund-on-failure",
  },
];

const COUNTRY_SCHEME_MAP: Record<string, string> = {
  IN: "UPI / IMPS / NEFT / RTGS / BBPS",
  US: "FedNow / RTP / ACH / Fedwire",
  GB: "Faster Payments / BACS / CHAPS",
  BR: "Pix / TED / Boleto",
  MX: "SPEI / CoDi",
  CA: "Interac e-Transfer / EFT / Lynx",
  AU: "NPP / OSKO / BECS / PayID",
  NZ: "NZ Payments / SCT",
  SG: "PayNow / FAST / MEPS+",
  HK: "FPS / CHATS",
  JP: "Zengin / JBA",
  KR: "Hana / KFTC Open Banking",
  CN: "CNAPS / IBPS / CIPS",
  MY: "DuitNow / IBG / RENTAS",
  TH: "PromptPay / BAHTNET",
  PH: "InstaPay / PESONet",
  ID: "BI-FAST / QRIS / SKN",
  VN: "NAPAS 24/7 / CITAD",
  PK: "Raast / 1Link / IBFT",
  BD: "NPSB / BEFTN / bKash",
  LK: "CEFTS / SLIPS",
  NP: "connectIPS / NCHL",
  AE: "Aani / UAEFTS / IPP",
  SA: "SARIE / mada",
  QA: "QIPS / QMP",
  BH: "Fawri+ / Fawri",
  KW: "KASSIP / KNET",
  OM: "MPCSS / ACH",
  TR: "FAST / EFT",
  CH: "SIC Instant / QR-bill",
  NO: "Vipps / NICS",
  SE: "Swish / RIX",
  DK: "Straksclearing / MobilePay",
  PL: "Express Elixir / BLIK",
  RO: "Transfond Instant",
  HU: "AFR / GIRO Instant",
  NG: "NIP / NIBSS Instant",
  KE: "M-Pesa / PesaLink",
  ZA: "PayShap / RTC / EFT",
  GH: "GhIPSS Instant Pay",
  EG: "InstaPay Egypt / IPN",
  MA: "Maroc Telecompensation / RTGS",
  TZ: "TIPS / M-Pesa",
  UG: "Mobile Money / EFT",
  RW: "RSwitch / MoMo",
  AR: "Transferencias 3.0 / DEBIN",
  CL: "TEF / CCE",
  CO: "Transfiya / ACH Colombia",
  PE: "CCE / Yape / Plin",
  IL: "Zahav / Masav",
  RU: "FPS (SBP) / SPFS",
};

const SEPA_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DE", "EE", "FI", "FR", "GR", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "IS", "LI",
  "AD", "MC", "SM", "VA",
]);

export function localInstantScheme(countryCode: string, region: string): string {
  const cc = countryCode.trim().toUpperCase();
  if (COUNTRY_SCHEME_MAP[cc]) return COUNTRY_SCHEME_MAP[cc];
  if (SEPA_COUNTRIES.has(cc)) return "SEPA Instant / TARGET2";
  if (region === "Africa") return "PAPSS / Mobile Money / SWIFT";
  if (region === "Europe") return "SEPA / Local Clearing / SWIFT";
  if (region === "Asia") return "Local Instant / SWIFT GPI";
  if (region === "South America") return "Local ACH / SWIFT GPI";
  if (region === "North America") return "Local ACH / Wire / SWIFT";
  return "Local Clearing / SWIFT GPI";
}

export function buildIso20022Ref(service: DualRailService, countryCode: string, nonce: string): string {
  const svcCode =
    service === "deposit"
      ? "DEP"
      : service === "payout"
        ? "PAY"
        : service === "cross_border"
          ? "FXB"
          : "TEL";
  const cc = countryCode.replace(/[^A-Z]/gi, "").toUpperCase().slice(0, 2).padEnd(2, "X");
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `GCCB-PACS008-${svcCode}-${cc}-${stamp}-${nonce.toUpperCase()}`;
}
