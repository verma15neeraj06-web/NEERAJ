// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Mobile Phone, DTH / Satellite TV,
// Fiber Broadband, Global Travel eSIM / Data Packs & VoIP Recharge Platform
//
// Covers all 195 countries with accurate ITU-T E.164 dialing codes, local
// telecom regulators (TRAI, FCC, Ofcom, BNetzA, ARCEP, MIC, TDRA, ICASA, NCC,
// ACMA, CRTC, Anatel, etc.), VAT/GST/telecom tax rates, 30+ global telecom &
// DTH operators, 30+ curated recharge & bill-pay plans, optional custom top-up
// amounts, and add-on boosters.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type RechargeCategoryId =
  | "mobile_prepaid"
  | "mobile_postpaid"
  | "dth_tv"
  | "broadband"
  | "data_esim"
  | "landline_voip";

export interface RechargeCategorySpec {
  id: RechargeCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  targetLabel: string;
  targetPlaceholder: string;
}

export interface TelecomOperator {
  operatorId: string;
  operatorCode: string;
  operatorName: string;
  categories: RechargeCategoryId[];
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  dialCode: string;
  regulatorStd: string;
  taxPct: number;
  convenienceFeeUsd: number;
  priceMultiplier: number;
  isFlagship: boolean;
}

export interface RechargePlan {
  sku: string;
  name: string;
  category: RechargeCategoryId;
  validityLabel: string;
  dataLabel: string;
  voiceLabel: string;
  basePriceUsd: number;
  highlights: string;
  popular?: boolean;
}

export interface RechargeAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perMonth: boolean;
}

export interface RechargeAddonInput {
  sku: string;
  quantity: number;
}

export const RECHARGE_CATEGORIES: RechargeCategorySpec[] = [
  {
    id: "mobile_prepaid",
    label: "Mobile Prepaid Recharge",
    shortLabel: "Mobile Prepaid",
    description: "Instant-queue 5G/4G unlimited voice, SMS & daily data top-ups",
    targetLabel: "Mobile number",
    targetPlaceholder: "9876543210",
  },
  {
    id: "mobile_postpaid",
    label: "Mobile Postpaid Bill Pay",
    shortLabel: "Postpaid Bill",
    description: "Individual, family & corporate postpaid bill settlement",
    targetLabel: "Postpaid mobile number",
    targetPlaceholder: "9876543210",
  },
  {
    id: "dth_tv",
    label: "DTH, Satellite & Cable TV",
    shortLabel: "DTH / TV",
    description: "Tata Play, Dish TV, Sky, DirecTV, OSN & regional HD/4K packs",
    targetLabel: "Subscriber / VC / Smartcard ID",
    targetPlaceholder: "1029384756",
  },
  {
    id: "broadband",
    label: "Fiber Broadband & Wi-Fi",
    shortLabel: "Broadband",
    description: "High-speed FTTH home fiber & office leased-line renewals",
    targetLabel: "Account / landline / customer ID",
    targetPlaceholder: "BB-8840219",
  },
  {
    id: "data_esim",
    label: "Global Data & Travel eSIM",
    shortLabel: "Data & eSIM",
    description: "Borderless roaming data packs & international travel eSIMs",
    targetLabel: "Mobile number or eSIM IMEI",
    targetPlaceholder: "9876543210 or 354809...",
  },
  {
    id: "landline_voip",
    label: "Landline, ISD & VoIP Credits",
    shortLabel: "Landline / ISD",
    description: "Fixed-line bills, ISD minutes & SIP/VoIP calling credit",
    targetLabel: "Landline or VoIP account",
    targetPlaceholder: "01123456789",
  },
];

export const RECHARGE_CATEGORY_BY_ID: Record<RechargeCategoryId, RechargeCategorySpec> = Object.fromEntries(
  RECHARGE_CATEGORIES.map((c) => [c.id, c]),
) as Record<RechargeCategoryId, RechargeCategorySpec>;

export const DIAL_CODES: Record<string, string> = {
  // Africa (54)
  DZ: "+213", AO: "+244", BJ: "+229", BW: "+267", BF: "+226", BI: "+257", CV: "+238", CM: "+237", CF: "+236", TD: "+235",
  KM: "+269", CG: "+242", CD: "+243", CI: "+225", DJ: "+253", EG: "+20", GQ: "+240", ER: "+291", SZ: "+268", ET: "+251",
  GA: "+241", GM: "+220", GH: "+233", GN: "+224", GW: "+245", KE: "+254", LS: "+266", LR: "+231", LY: "+218", MG: "+261",
  MW: "+265", ML: "+223", MR: "+222", MU: "+230", MA: "+212", MZ: "+258", NA: "+264", NE: "+227", NG: "+234", RW: "+250",
  ST: "+239", SN: "+221", SC: "+248", SL: "+232", SO: "+252", ZA: "+27", SS: "+211", SD: "+249", TZ: "+255", TG: "+228",
  TN: "+216", UG: "+256", ZM: "+260", ZW: "+263",
  // Asia (48)
  AF: "+93", AM: "+374", AZ: "+994", BH: "+973", BD: "+880", BT: "+975", BN: "+673", KH: "+855", CN: "+86", CY: "+357",
  GE: "+995", IN: "+91", ID: "+62", IR: "+98", IQ: "+964", IL: "+972", JP: "+81", JO: "+962", KZ: "+7", KW: "+965",
  KG: "+996", LA: "+856", LB: "+961", MY: "+60", MV: "+960", MN: "+976", MM: "+95", NP: "+977", KP: "+850", OM: "+968",
  PK: "+92", PS: "+970", PH: "+63", QA: "+974", SA: "+966", SG: "+65", KR: "+82", LK: "+94", SY: "+963", TJ: "+992",
  TH: "+66", TL: "+670", TR: "+90", TM: "+993", AE: "+971", UZ: "+998", VN: "+84", YE: "+967",
  // Europe (44)
  AL: "+355", AD: "+376", AT: "+43", BY: "+375", BE: "+32", BA: "+387", BG: "+359", HR: "+385", CZ: "+420", DK: "+45",
  EE: "+372", FI: "+358", FR: "+33", DE: "+49", GR: "+30", HU: "+36", IS: "+354", IE: "+353", IT: "+39", LV: "+371",
  LI: "+423", LT: "+370", LU: "+352", MT: "+356", MD: "+373", MC: "+377", ME: "+382", NL: "+31", MK: "+389", NO: "+47",
  PL: "+48", PT: "+351", RO: "+40", RU: "+7", SM: "+378", RS: "+381", SK: "+421", SI: "+386", ES: "+34", SE: "+46",
  CH: "+41", UA: "+380", GB: "+44", VA: "+39",
  // North America (23)
  AG: "+1-268", BS: "+1-242", BB: "+1-246", BZ: "+501", CA: "+1", CR: "+506", CU: "+53", DM: "+1-767", DO: "+1-809",
  SV: "+503", GD: "+1-473", GT: "+502", HT: "+509", HN: "+504", JM: "+1-876", MX: "+52", NI: "+505", PA: "+507",
  KN: "+1-869", LC: "+1-758", VC: "+1-784", TT: "+1-868", US: "+1",
  // South America (12)
  AR: "+54", BO: "+591", BR: "+55", CL: "+56", CO: "+57", EC: "+593", GY: "+592", PY: "+595", PE: "+51", SR: "+597",
  UY: "+598", VE: "+58",
  // Oceania (14)
  AU: "+61", FJ: "+679", KI: "+686", MH: "+692", FM: "+691", NR: "+674", NZ: "+64", PW: "+680", PG: "+675", WS: "+685",
  SB: "+677", TO: "+676", TV: "+688", VU: "+678",
};

export const RECHARGE_PLANS: RechargePlan[] = [
  // Mobile Prepaid (8)
  { sku: "RCH-PRE-01", name: "Mini Talktime & Daily Saver", category: "mobile_prepaid", validityLabel: "14 days", dataLabel: "1 GB / day", voiceLabel: "Unlimited local", basePriceUsd: 3.5, highlights: "Entry prepaid pack with voice, 100 SMS/day & 4G data" },
  { sku: "RCH-PRE-02", name: "Monthly Unlimited 5G Starter", category: "mobile_prepaid", validityLabel: "28 days", dataLabel: "1.5 GB / day", voiceLabel: "Unlimited", basePriceUsd: 6.5, highlights: "Best-value monthly prepaid with nationwide roaming", popular: true },
  { sku: "RCH-PRE-03", name: "Power 5G Unlimited Pro", category: "mobile_prepaid", validityLabel: "28 days", dataLabel: "2.5 GB / day", voiceLabel: "Unlimited + 5G", basePriceUsd: 10.5, highlights: "True 5G speeds where covered + streaming bundle", popular: true },
  { sku: "RCH-PRE-04", name: "Heavy Streamer Max Pack", category: "mobile_prepaid", validityLabel: "30 days", dataLabel: "4 GB / day", voiceLabel: "Unlimited + SMS", basePriceUsd: 15, highlights: "High-cap mobile hotspot & HD video streaming" },
  { sku: "RCH-PRE-05", name: "Quarterly 84-Day Unlimited", category: "mobile_prepaid", validityLabel: "84 days", dataLabel: "2 GB / day", voiceLabel: "Unlimited", basePriceUsd: 24, highlights: "3-month uninterrupted 5G/4G talk & data savings", popular: true },
  { sku: "RCH-PRE-06", name: "Semi-Annual 180-Day Freedom", category: "mobile_prepaid", validityLabel: "180 days", dataLabel: "2 GB / day", voiceLabel: "Unlimited", basePriceUsd: 46, highlights: "Half-year prepaid value with priority data" },
  { sku: "RCH-PRE-07", name: "Annual 365-Day Flagship", category: "mobile_prepaid", validityLabel: "365 days", dataLabel: "2.5 GB / day", voiceLabel: "Unlimited", basePriceUsd: 82, highlights: "Full-year recharge — zero monthly renewal hassle" },
  { sku: "RCH-PRE-08", name: "Emergency Talktime Top-Up", category: "mobile_prepaid", validityLabel: "Unlimited", dataLabel: "Balance credit", voiceLabel: "Core talktime", basePriceUsd: 5, highlights: "Classic prepaid balance top-up for voice/SMS/ISD" },

  // Mobile Postpaid (4)
  { sku: "RCH-PST-01", name: "Essential Postpaid Bill", category: "mobile_postpaid", validityLabel: "1 billing cycle", dataLabel: "40 GB rollover", voiceLabel: "Unlimited", basePriceUsd: 12, highlights: "Standard individual postpaid monthly bill payment" },
  { sku: "RCH-PST-02", name: "Prime Plus Postpaid Bill", category: "mobile_postpaid", validityLabel: "1 billing cycle", dataLabel: "100 GB rollover", voiceLabel: "Unlimited + OTT", basePriceUsd: 22, highlights: "High-data individual plan with international SMS", popular: true },
  { sku: "RCH-PST-03", name: "Family Shared Postpaid (4 SIMs)", category: "mobile_postpaid", validityLabel: "1 billing cycle", dataLabel: "250 GB shared", voiceLabel: "Unlimited x4", basePriceUsd: 42, highlights: "Covers primary + 3 family add-on postpaid lines" },
  { sku: "RCH-PST-04", name: "Executive Business Postpaid", category: "mobile_postpaid", validityLabel: "1 billing cycle", dataLabel: "Unlimited 5G", voiceLabel: "Global + Roam", basePriceUsd: 68, highlights: "Enterprise SLA bill pay with GST/VAT tax invoice" },

  // DTH / Satellite / Cable TV (6)
  { sku: "RCH-DTH-01", name: "Value Family SD Bouquet", category: "dth_tv", validityLabel: "30 days", dataLabel: "180+ channels", voiceLabel: "News, Kids & Drama", basePriceUsd: 6, highlights: "Essential regional & national family TV pack" },
  { sku: "RCH-DTH-02", name: "Super HD Entertainment Pack", category: "dth_tv", validityLabel: "30 days", dataLabel: "260+ HD channels", voiceLabel: "Movies & Shows", basePriceUsd: 11, highlights: "Crisp 1080p HD cinema, kids & general entertainment", popular: true },
  { sku: "RCH-DTH-03", name: "Sports, Cricket & Cinema 4K", category: "dth_tv", validityLabel: "30 days", dataLabel: "320+ HD/4K", voiceLabel: "Live Sports + PPV", basePriceUsd: 16, highlights: "Live football, cricket, F1, tennis & premium movie networks", popular: true },
  { sku: "RCH-DTH-04", name: "Quarterly HD All-In-One", category: "dth_tv", validityLabel: "90 days", dataLabel: "300+ HD channels", voiceLabel: "Full bouquet", basePriceUsd: 29, highlights: "3-month uninterrupted DTH satellite TV subscription" },
  { sku: "RCH-DTH-05", name: "Annual Platinum 4K DTH", category: "dth_tv", validityLabel: "365 days", dataLabel: "380+ HD/4K", voiceLabel: "All regional + sports", basePriceUsd: 105, highlights: "Best annual savings with zero monthly blackouts" },
  { sku: "RCH-DTH-06", name: "Kids, Education & Doc Add-Pack", category: "dth_tv", validityLabel: "30 days", dataLabel: "55+ HD channels", voiceLabel: "Discovery & Kids", basePriceUsd: 4.5, highlights: "Cartoons, science, wildlife & learning channels" },

  // Broadband / Fiber (4)
  { sku: "RCH-FBR-01", name: "Home Fiber 100 Mbps Unlimited", category: "broadband", validityLabel: "30 days", dataLabel: "Unlimited @100 Mbps", voiceLabel: "Free landline", basePriceUsd: 14, highlights: "Reliable FTTH for streaming, study & WFH" },
  { sku: "RCH-FBR-02", name: "Turbo Fiber 300 Mbps Pro", category: "broadband", validityLabel: "30 days", dataLabel: "Unlimited @300 Mbps", voiceLabel: "Free landline + OTT", basePriceUsd: 24, highlights: "Low-latency gaming, 4K TV & multi-device family Wi-Fi", popular: true },
  { sku: "RCH-FBR-03", name: "Gigabit Fiber 1 Gbps Ultra", category: "broadband", validityLabel: "30 days", dataLabel: "Unlimited @1 Gbps", voiceLabel: "Dual-band mesh", basePriceUsd: 42, highlights: "Ultra-fast studio, creator & smart-home connectivity" },
  { sku: "RCH-FBR-04", name: "Business Leased Static-IP", category: "broadband", validityLabel: "30 days", dataLabel: "500 Mbps sym.", voiceLabel: "Static IPv4 + SLA", basePriceUsd: 78, highlights: "Symmetrical office fiber with dedicated static IP" },

  // Global Data & Travel eSIM (5)
  { sku: "RCH-ESM-01", name: "Short Trip eSIM — 1 GB", category: "data_esim", validityLabel: "7 days", dataLabel: "1 GB high-speed", voiceLabel: "Data-only eSIM", basePriceUsd: 5.5, highlights: "Instant QR profile queue for quick regional hops" },
  { sku: "RCH-ESM-02", name: "Explorer eSIM — 5 GB", category: "data_esim", validityLabel: "15 days", dataLabel: "5 GB 5G/LTE", voiceLabel: "Hotspot enabled", basePriceUsd: 16, highlights: "Ideal for two-week international business or holidays", popular: true },
  { sku: "RCH-ESM-03", name: "Global Nomad eSIM — 10 GB", category: "data_esim", validityLabel: "30 days", dataLabel: "10 GB worldwide", voiceLabel: "Multi-country", basePriceUsd: 28, highlights: "Seamless border handoff across major roaming partners" },
  { sku: "RCH-ESM-04", name: "195-Country Passport — 20 GB", category: "data_esim", validityLabel: "30 days", dataLabel: "20 GB global", voiceLabel: "Data + Wi-Fi call", basePriceUsd: 49, highlights: "Single GCC travel pack covering global destinations", popular: true },
  { sku: "RCH-ESM-05", name: "High-Speed Data Booster — 12 GB", category: "data_esim", validityLabel: "Existing plan", dataLabel: "12 GB add-on", voiceLabel: "No voice", basePriceUsd: 7, highlights: "Top up exhausted daily/monthly cellular data instantly" },

  // Landline / ISD / VoIP (3)
  { sku: "RCH-VIP-01", name: "Landline Monthly Rental & Bill", category: "landline_voip", validityLabel: "30 days", dataLabel: "Fixed line", voiceLabel: "Unlimited local", basePriceUsd: 8, highlights: "Monthly domestic fixed-line copper/fiber bill" },
  { sku: "RCH-VIP-02", name: "Global ISD 120-Minute Bundle", category: "landline_voip", validityLabel: "30 days", dataLabel: "120 ISD mins", voiceLabel: "100+ countries", basePriceUsd: 11, highlights: "Crystal-clear international calling minutes" },
  { sku: "RCH-VIP-03", name: "Corporate VoIP / SIP Credit", category: "landline_voip", validityLabel: "90 days", dataLabel: "SIP trunk pool", voiceLabel: "HD VoIP credit", basePriceUsd: 32, highlights: "Cloud PBX & international desk-phone calling credit" },
];

export const RECHARGE_PLAN_BY_SKU: Record<string, RechargePlan> = Object.fromEntries(
  RECHARGE_PLANS.map((p) => [p.sku, p]),
);

export const RECHARGE_ADDONS: RechargeAddon[] = [
  { sku: "RCH-ADD-01", name: "Priority Dispatch & Status SMS Alert", unitLabel: "per order", basePriceUsd: 0.75, perMonth: false },
  { sku: "RCH-ADD-02", name: "Weekend & Night Unlimited 5G Booster", unitLabel: "per cycle", basePriceUsd: 2.0, perMonth: true },
  { sku: "RCH-ADD-03", name: "Caller Tune / Ringback Tone Pack", unitLabel: "per cycle", basePriceUsd: 1.0, perMonth: true },
  { sku: "RCH-ADD-04", name: "DTH Multi-Room Mirror Connection", unitLabel: "per cycle", basePriceUsd: 3.5, perMonth: true },
  { sku: "RCH-ADD-05", name: "International Roaming Voice Pass (60m)", unitLabel: "per order", basePriceUsd: 6.5, perMonth: false },
  { sku: "RCH-ADD-06", name: "GST / VAT Corporate Expense Invoice Pack", unitLabel: "per order", basePriceUsd: 1.0, perMonth: false },
];

export const RECHARGE_ADDON_BY_SKU: Record<string, RechargeAddon> = Object.fromEntries(
  RECHARGE_ADDONS.map((a) => [a.sku, a]),
);

const ALL_CATS: RechargeCategoryId[] = [
  "mobile_prepaid",
  "mobile_postpaid",
  "dth_tv",
  "broadband",
  "data_esim",
  "landline_voip",
];

interface FlagshipOpOverride {
  code: string;
  name: string;
  cats: RechargeCategoryId[];
  std: string;
  taxPct: number;
  fee: number;
  mult: number;
}

const FLAGSHIP_OPERATORS: Record<string, FlagshipOpOverride> = {
  IN: { code: "JIO", name: "Reliance Jio", cats: ALL_CATS, std: "TRAI / DoT India", taxPct: 18, fee: 0.25, mult: 0.65 },
  US: { code: "TMO", name: "T-Mobile US", cats: ALL_CATS, std: "FCC (United States)", taxPct: 8.5, fee: 0.99, mult: 1.25 },
  GB: { code: "VODUK", name: "Vodafone UK", cats: ALL_CATS, std: "Ofcom UK", taxPct: 20, fee: 0.75, mult: 1.12 },
  CA: { code: "RGCA", name: "Rogers Wireless", cats: ALL_CATS, std: "CRTC Canada", taxPct: 13, fee: 0.85, mult: 1.15 },
  AU: { code: "TLST", name: "Telstra", cats: ALL_CATS, std: "ACMA Australia", taxPct: 10, fee: 0.8, mult: 1.1 },
  DE: { code: "DTDE", name: "Deutsche Telekom", cats: ALL_CATS, std: "BNetzA Germany", taxPct: 19, fee: 0.7, mult: 1.08 },
  FR: { code: "ORFR", name: "Orange France", cats: ALL_CATS, std: "ARCEP France", taxPct: 20, fee: 0.7, mult: 1.06 },
  ES: { code: "MVES", name: "Movistar / Telefónica", cats: ALL_CATS, std: "CNMC Spain", taxPct: 21, fee: 0.65, mult: 1.02 },
  IT: { code: "TIMI", name: "TIM Italia", cats: ALL_CATS, std: "AGCOM Italy", taxPct: 22, fee: 0.65, mult: 1.0 },
  CH: { code: "SWCH", name: "Swisscom", cats: ALL_CATS, std: "BAKOM / OFCOM CH", taxPct: 8.1, fee: 1.0, mult: 1.32 },
  JP: { code: "DOCO", name: "NTT Docomo", cats: ALL_CATS, std: "MIC Japan", taxPct: 10, fee: 0.75, mult: 1.08 },
  KR: { code: "SKTK", name: "SK Telecom", cats: ALL_CATS, std: "MSIT Korea", taxPct: 10, fee: 0.65, mult: 1.0 },
  CN: { code: "CMCC", name: "China Mobile", cats: ALL_CATS, std: "MIIT China", taxPct: 6, fee: 0.4, mult: 0.78 },
  SG: { code: "SGTE", name: "Singtel", cats: ALL_CATS, std: "IMDA Singapore", taxPct: 9, fee: 0.6, mult: 1.02 },
  AE: { code: "EAND", name: "e& (Etisalat)", cats: ALL_CATS, std: "TDRA UAE", taxPct: 5, fee: 0.6, mult: 1.05 },
  SA: { code: "STCSA", name: "stc (Saudi Telecom)", cats: ALL_CATS, std: "CST Saudi Arabia", taxPct: 15, fee: 0.6, mult: 1.0 },
  QA: { code: "OORD", name: "Ooredoo Qatar", cats: ALL_CATS, std: "CRA Qatar", taxPct: 0, fee: 0.6, mult: 1.02 },
  BR: { code: "VIVO", name: "Vivo / Telefônica", cats: ALL_CATS, std: "Anatel Brazil", taxPct: 17, fee: 0.5, mult: 0.85 },
  MX: { code: "TLCL", name: "Telcel América Móvil", cats: ALL_CATS, std: "IFT Mexico", taxPct: 16, fee: 0.5, mult: 0.86 },
  ZA: { code: "VDCZ", name: "Vodacom South Africa", cats: ALL_CATS, std: "ICASA South Africa", taxPct: 15, fee: 0.45, mult: 0.82 },
  NG: { code: "MTNN", name: "MTN Nigeria", cats: ALL_CATS, std: "NCC Nigeria", taxPct: 7.5, fee: 0.35, mult: 0.7 },
  KE: { code: "SAFK", name: "Safaricom Kenya", cats: ALL_CATS, std: "CA Kenya", taxPct: 16, fee: 0.35, mult: 0.72 },
  ID: { code: "TLKM", name: "Telkomsel", cats: ALL_CATS, std: "Kominfo Indonesia", taxPct: 11, fee: 0.35, mult: 0.72 },
  MY: { code: "CLCM", name: "CelcomDigi", cats: ALL_CATS, std: "MCMC Malaysia", taxPct: 8, fee: 0.4, mult: 0.78 },
  TH: { code: "AIST", name: "AIS Thailand", cats: ALL_CATS, std: "NBTC Thailand", taxPct: 7, fee: 0.35, mult: 0.75 },
  PH: { code: "GLBE", name: "Globe Telecom", cats: ALL_CATS, std: "NTC Philippines", taxPct: 12, fee: 0.35, mult: 0.72 },
  PK: { code: "JAZZ", name: "Jazz Pakistan", cats: ALL_CATS, std: "PTA Pakistan", taxPct: 15, fee: 0.25, mult: 0.62 },
  BD: { code: "GRMP", name: "Grameenphone", cats: ALL_CATS, std: "BTRC Bangladesh", taxPct: 15, fee: 0.25, mult: 0.62 },
  LK: { code: "DLGL", name: "Dialog Axiata", cats: ALL_CATS, std: "TRCSL Sri Lanka", taxPct: 18, fee: 0.3, mult: 0.66 },
  NP: { code: "NTCP", name: "Nepal Telecom (NTC)", cats: ALL_CATS, std: "NTA Nepal", taxPct: 13, fee: 0.25, mult: 0.64 },
  TR: { code: "TRKL", name: "Turkcell", cats: ALL_CATS, std: "BTK Turkey", taxPct: 20, fee: 0.4, mult: 0.78 },
  EG: { code: "VODE", name: "Vodafone Egypt", cats: ALL_CATS, std: "NTRA Egypt", taxPct: 14, fee: 0.35, mult: 0.68 },
};

const REGION_DEFAULTS: Record<string, { std: string; taxPct: number; fee: number; mult: number }> = {
  Europe: { std: "BEREC / ITU-T E.164", taxPct: 19, fee: 0.65, mult: 1.02 },
  Asia: { std: "APT / ITU-T E.164", taxPct: 11, fee: 0.4, mult: 0.76 },
  Africa: { std: "ATU / ITU-T E.164", taxPct: 14, fee: 0.35, mult: 0.72 },
  "North America": { std: "CITEL / ITU-T E.164", taxPct: 10, fee: 0.75, mult: 1.08 },
  "South America": { std: "CITEL / ITU-T E.164", taxPct: 16, fee: 0.5, mult: 0.84 },
  Oceania: { std: "ITU-T E.164 / Regional", taxPct: 10, fee: 0.7, mult: 1.0 },
};

const PRIMARY_OPERATORS: TelecomOperator[] = COUNTRIES.map((c) => {
  const ov = FLAGSHIP_OPERATORS[c.code];
  const dialCode = DIAL_CODES[c.code] ?? "+1";
  if (ov) {
    return {
      operatorId: `${c.code}-${ov.code}-01`,
      operatorCode: ov.code,
      operatorName: ov.name,
      categories: ov.cats,
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      dialCode,
      regulatorStd: ov.std,
      taxPct: ov.taxPct,
      convenienceFeeUsd: ov.fee,
      priceMultiplier: ov.mult,
      isFlagship: true,
    };
  }
  const rd = REGION_DEFAULTS[c.region] ?? REGION_DEFAULTS.Europe;
  return {
    operatorId: `${c.code}-GCC-01`,
    operatorCode: "GCCTEL",
    operatorName: `GCC Global Telecom & DTH — ${c.name}`,
    categories: ALL_CATS,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    dialCode,
    regulatorStd: rd.std,
    taxPct: rd.taxPct,
    convenienceFeeUsd: rd.fee,
    priceMultiplier: rd.mult,
    isFlagship: false,
  };
});

// Additional major operators so flagship countries offer real operator choice across Mobile, DTH & Broadband
const EXTRA_OPERATORS: TelecomOperator[] = [
  // India
  { operatorId: "IN-AIRT-02", operatorCode: "AIRTEL", operatorName: "Bharti Airtel (Mobile & Fiber)", categories: ALL_CATS, countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI / DoT India", taxPct: 18, convenienceFeeUsd: 0.25, priceMultiplier: 0.66, isFlagship: true },
  { operatorId: "IN-VI-03", operatorCode: "VI", operatorName: "Vi (Vodafone Idea)", categories: ["mobile_prepaid", "mobile_postpaid", "data_esim"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI / DoT India", taxPct: 18, convenienceFeeUsd: 0.25, priceMultiplier: 0.64, isFlagship: true },
  { operatorId: "IN-BSNL-04", operatorCode: "BSNL", operatorName: "BSNL (Mobile, FTTH & Landline)", categories: ["mobile_prepaid", "mobile_postpaid", "broadband", "landline_voip"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI / DoT India", taxPct: 18, convenienceFeeUsd: 0.2, priceMultiplier: 0.6, isFlagship: true },
  { operatorId: "IN-TPL-05", operatorCode: "TATAPLAY", operatorName: "Tata Play DTH", categories: ["dth_tv", "broadband"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI Broadcasting", taxPct: 18, convenienceFeeUsd: 0.25, priceMultiplier: 0.64, isFlagship: true },
  { operatorId: "IN-DSH-06", operatorCode: "DISHTV", operatorName: "Dish TV India", categories: ["dth_tv"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI Broadcasting", taxPct: 18, convenienceFeeUsd: 0.25, priceMultiplier: 0.62, isFlagship: true },
  { operatorId: "IN-SUN-07", operatorCode: "SUNDIRECT", operatorName: "Sun Direct DTH", categories: ["dth_tv"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI Broadcasting", taxPct: 18, convenienceFeeUsd: 0.2, priceMultiplier: 0.61, isFlagship: true },
  { operatorId: "IN-ADTV-08", operatorCode: "AIRTELDTH", operatorName: "Airtel Digital TV (DTH)", categories: ["dth_tv"], countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", dialCode: "+91", regulatorStd: "TRAI Broadcasting", taxPct: 18, convenienceFeeUsd: 0.25, priceMultiplier: 0.64, isFlagship: true },
  // US
  { operatorId: "US-ATT-02", operatorCode: "ATT", operatorName: "AT&T Wireless & Fiber", categories: ALL_CATS, countryCode: "US", countryName: "United States", region: "North America", currency: "USD", dialCode: "+1", regulatorStd: "FCC (United States)", taxPct: 8.5, convenienceFeeUsd: 0.99, priceMultiplier: 1.28, isFlagship: true },
  { operatorId: "US-VZW-03", operatorCode: "VERIZON", operatorName: "Verizon Wireless & Fios", categories: ALL_CATS, countryCode: "US", countryName: "United States", region: "North America", currency: "USD", dialCode: "+1", regulatorStd: "FCC (United States)", taxPct: 8.5, convenienceFeeUsd: 0.99, priceMultiplier: 1.3, isFlagship: true },
  { operatorId: "US-DTV-04", operatorCode: "DIRECTV", operatorName: "DIRECTV Satellite", categories: ["dth_tv"], countryCode: "US", countryName: "United States", region: "North America", currency: "USD", dialCode: "+1", regulatorStd: "FCC Media", taxPct: 8.5, convenienceFeeUsd: 0.99, priceMultiplier: 1.25, isFlagship: true },
  { operatorId: "US-DISH-05", operatorCode: "DISH", operatorName: "DISH Network US", categories: ["dth_tv"], countryCode: "US", countryName: "United States", region: "North America", currency: "USD", dialCode: "+1", regulatorStd: "FCC Media", taxPct: 8.5, convenienceFeeUsd: 0.99, priceMultiplier: 1.22, isFlagship: true },
  // UK
  { operatorId: "GB-EE-02", operatorCode: "EE", operatorName: "EE (BT Group)", categories: ALL_CATS, countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", dialCode: "+44", regulatorStd: "Ofcom UK", taxPct: 20, convenienceFeeUsd: 0.75, priceMultiplier: 1.14, isFlagship: true },
  { operatorId: "GB-SKY-03", operatorCode: "SKYTV", operatorName: "Sky TV & Broadband UK", categories: ["dth_tv", "broadband"], countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", dialCode: "+44", regulatorStd: "Ofcom UK", taxPct: 20, convenienceFeeUsd: 0.75, priceMultiplier: 1.15, isFlagship: true },
  { operatorId: "GB-O2-04", operatorCode: "O2UK", operatorName: "O2 UK", categories: ["mobile_prepaid", "mobile_postpaid", "data_esim"], countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", dialCode: "+44", regulatorStd: "Ofcom UK", taxPct: 20, convenienceFeeUsd: 0.75, priceMultiplier: 1.1, isFlagship: true },
  // UAE
  { operatorId: "AE-DU-02", operatorCode: "DU", operatorName: "du (Emirates Integrated)", categories: ALL_CATS, countryCode: "AE", countryName: "United Arab Emirates", region: "Asia", currency: "AED", dialCode: "+971", regulatorStd: "TDRA UAE", taxPct: 5, convenienceFeeUsd: 0.6, priceMultiplier: 1.04, isFlagship: true },
  { operatorId: "AE-OSN-03", operatorCode: "OSN", operatorName: "OSN Satellite DTH", categories: ["dth_tv"], countryCode: "AE", countryName: "United Arab Emirates", region: "Asia", currency: "AED", dialCode: "+971", regulatorStd: "TDRA / GCAM", taxPct: 5, convenienceFeeUsd: 0.6, priceMultiplier: 1.08, isFlagship: true },
  // Japan / Europe / Africa / Americas
  { operatorId: "JP-SBK-02", operatorCode: "SOFTBANK", operatorName: "SoftBank Japan", categories: ALL_CATS, countryCode: "JP", countryName: "Japan", region: "Asia", currency: "JPY", dialCode: "+81", regulatorStd: "MIC Japan", taxPct: 10, convenienceFeeUsd: 0.75, priceMultiplier: 1.06, isFlagship: true },
  { operatorId: "FR-CNL-02", operatorCode: "CANALPLUS", operatorName: "CANAL+ Satellite TV", categories: ["dth_tv"], countryCode: "FR", countryName: "France", region: "Europe", currency: "EUR", dialCode: "+33", regulatorStd: "ARCOM France", taxPct: 20, convenienceFeeUsd: 0.7, priceMultiplier: 1.08, isFlagship: true },
  { operatorId: "ZA-DSTV-02", operatorCode: "DSTV", operatorName: "DStv MultiChoice Africa", categories: ["dth_tv"], countryCode: "ZA", countryName: "South Africa", region: "Africa", currency: "ZAR", dialCode: "+27", regulatorStd: "ICASA South Africa", taxPct: 15, convenienceFeeUsd: 0.45, priceMultiplier: 0.85, isFlagship: true },
  { operatorId: "NG-AIRT-02", operatorCode: "AIRTELNG", operatorName: "Airtel Nigeria", categories: ["mobile_prepaid", "mobile_postpaid", "data_esim", "broadband"], countryCode: "NG", countryName: "Nigeria", region: "Africa", currency: "NGN", dialCode: "+234", regulatorStd: "NCC Nigeria", taxPct: 7.5, convenienceFeeUsd: 0.35, priceMultiplier: 0.68, isFlagship: true },
  { operatorId: "BR-CLRO-02", operatorCode: "CLARO", operatorName: "Claro Brasil", categories: ALL_CATS, countryCode: "BR", countryName: "Brazil", region: "South America", currency: "BRL", dialCode: "+55", regulatorStd: "Anatel Brazil", taxPct: 17, convenienceFeeUsd: 0.5, priceMultiplier: 0.84, isFlagship: true },
];

export const ALL_TELECOM_OPERATORS: TelecomOperator[] = [...PRIMARY_OPERATORS, ...EXTRA_OPERATORS];

export const TELECOM_OPERATOR_BY_ID: Record<string, TelecomOperator> = Object.fromEntries(
  ALL_TELECOM_OPERATORS.map((o) => [o.operatorId, o]),
);

export const UNIQUE_OPERATOR_BRANDS = Array.from(
  new Map(ALL_TELECOM_OPERATORS.map((o) => [o.operatorCode, { code: o.operatorCode, name: o.operatorName }])).values(),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteRechargeOrder(input: {
  operatorId: string;
  planSku: string;
  monthsQty?: number;
  customAmountUsd?: number;
  addons?: RechargeAddonInput[];
  coinUsd?: number;
}) {
  const operator = TELECOM_OPERATOR_BY_ID[input.operatorId];
  const plan = RECHARGE_PLAN_BY_SKU[input.planSku];
  if (!operator || !plan) return null;

  const monthsQty = Math.min(12, Math.max(1, Math.floor(input.monthsQty ?? 1)));
  const useCustom =
    typeof input.customAmountUsd === "number" &&
    Number.isFinite(input.customAmountUsd) &&
    input.customAmountUsd >= 1 &&
    input.customAmountUsd <= 500;

  const unitUsd = useCustom
    ? round2(input.customAmountUsd!)
    : round2(plan.basePriceUsd * operator.priceMultiplier);
  const subtotalUsd = round2(unitUsd * monthsQty);

  const addonLines: {
    sku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const a of input.addons ?? []) {
    const spec = RECHARGE_ADDON_BY_SKU[a.sku];
    if (!spec) continue;
    const qty = spec.perMonth ? monthsQty : Math.min(5, Math.max(1, Math.floor(a.quantity || 1)));
    const price = round2(spec.basePriceUsd * operator.priceMultiplier);
    addonLines.push({
      sku: spec.sku,
      name: spec.name,
      unitLabel: spec.unitLabel,
      quantity: qty,
      unitPriceUsd: price,
      lineTotalUsd: round2(price * qty),
    });
  }

  const addonsSubtotalUsd = round2(addonLines.reduce((s, l) => s + l.lineTotalUsd, 0));
  const convenienceFeeUsd = round2(operator.convenienceFeeUsd);
  const taxableBase = subtotalUsd + addonsSubtotalUsd + convenienceFeeUsd;
  const taxPct = operator.taxPct;
  const taxUsd = round2((taxableBase * taxPct) / 100);
  const totalUsd = round2(taxableBase + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    operator,
    plan,
    useCustom,
    monthsQty,
    unitUsd,
    addons: addonLines,
    subtotalUsd,
    addonsSubtotalUsd,
    convenienceFeeUsd,
    taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
