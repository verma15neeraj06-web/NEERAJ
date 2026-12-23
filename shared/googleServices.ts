// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Google Services & Digital Ecosystem
//
// Covers all 195 countries in the GCC scheme with local billing entities,
// regional cloud data-residency hubs, VAT/GST/Digital Services Tax rules, and
// purchasing-power pricing multipliers — plus 26 curated Google Services &
// global cloud/productivity subscriptions (Google Workspace, Google Cloud,
// Google One, YouTube Premium, Google Play, Google Ads, Google Maps Platform,
// Google AI Pro, Google Fi, Google Fiber, Pixel Store, Microsoft 365, AWS,
// Apple One, Adobe CC, Zoom, Slack, Dropbox, Notion, Figma, Cloudflare, etc.).
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type ServiceCategoryId =
  | "workspace"
  | "cloud"
  | "storage"
  | "streaming"
  | "ads_maps"
  | "connectivity"
  | "design_dev";

export type BillingCycleId = "monthly" | "annual" | "one_time";

export interface DigitalProvider {
  code: string;
  name: string;
  hqCountry: string;
  isGoogle: boolean;
  specialty: string;
}

export interface ServiceCategorySpec {
  id: ServiceCategoryId;
  label: string;
  description: string;
}

export interface DigitalServicePlan {
  sku: string;
  providerCode: string;
  providerName: string;
  category: ServiceCategoryId;
  serviceName: string;
  planName: string;
  unitLabel: string;
  baseMonthlyUsd: number;
  oneTimeOnly?: boolean;
  includedQuota: string;
  highlights: string;
  maxQuantity: number;
}

export interface DigitalServiceAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perUnit: boolean;
}

export interface DigitalAddonLineInput {
  sku: string;
  quantity: number;
}

export interface CountryBillingHub {
  hubId: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  billingEntity: string;
  cloudRegion: string;
  taxLabel: string;
  taxPct: number;
  priceMultiplier: number;
  complianceNote: string;
}

export const SERVICE_CATEGORIES: ServiceCategorySpec[] = [
  { id: "workspace", label: "Workspace & Productivity", description: "Email, Docs, Meet, Calendar & collaboration suites" },
  { id: "cloud", label: "Cloud & AI Compute", description: "GCP, AWS, Azure, AI compute credits & APIs" },
  { id: "storage", label: "Cloud Storage & Backup", description: "Google One, iCloud+, Dropbox encrypted drives" },
  { id: "streaming", label: "Video, Music & Play", description: "YouTube Premium, Google Play Pass & media bundles" },
  { id: "ads_maps", label: "Ads & Maps Platform", description: "Google Ads credits, Maps API & marketing tools" },
  { id: "connectivity", label: "Telecom, Fiber & Devices", description: "Google Fi, Fiber broadband & Pixel hardware vouchers" },
  { id: "design_dev", label: "Design, Dev & Security", description: "Adobe CC, Figma, Notion, Slack, Zoom & Cloudflare" },
];

export const DIGITAL_PROVIDERS: DigitalProvider[] = [
  { code: "GOOGLE", name: "Google Services", hqCountry: "US", isGoogle: true, specialty: "Workspace, Cloud, One, YouTube, Ads, Maps, Fi, Fiber & Pixel" },
  { code: "MSFT", name: "Microsoft", hqCountry: "US", isGoogle: false, specialty: "Microsoft 365 & Azure Cloud" },
  { code: "AMZN", name: "Amazon Web Services", hqCountry: "US", isGoogle: false, specialty: "AWS Cloud Compute & Prime" },
  { code: "AAPL", name: "Apple Services", hqCountry: "US", isGoogle: false, specialty: "iCloud+ & Apple One" },
  { code: "ADBE", name: "Adobe", hqCountry: "US", isGoogle: false, specialty: "Creative Cloud & Acrobat Pro" },
  { code: "ZOOM", name: "Zoom Communications", hqCountry: "US", isGoogle: false, specialty: "Zoom Workplace & Webinars" },
  { code: "SLCK", name: "Slack (Salesforce)", hqCountry: "US", isGoogle: false, specialty: "Enterprise Messaging & Huddles" },
  { code: "DROP", name: "Dropbox", hqCountry: "US", isGoogle: false, specialty: "Cloud Sync & eSignature" },
  { code: "NOTN", name: "Notion", hqCountry: "US", isGoogle: false, specialty: "Connected Docs, Wiki & AI" },
  { code: "FIGM", name: "Figma", hqCountry: "US", isGoogle: false, specialty: "Collaborative UI Design & Dev Mode" },
  { code: "CLDF", name: "Cloudflare", hqCountry: "US", isGoogle: false, specialty: "Zero-Trust Security, DNS & CDN" },
  { code: "META", name: "Meta Business", hqCountry: "US", isGoogle: false, specialty: "Meta Verified & Campaign Ad Credits" },
];

export const DIGITAL_SERVICE_PLANS: DigitalServicePlan[] = [
  // ── Google Services (14 flagship offerings) ──────────────────────────────
  {
    sku: "GOOG-WS-BUS",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "workspace",
    serviceName: "Google Workspace",
    planName: "Business Standard",
    unitLabel: "seat",
    baseMonthlyUsd: 12,
    includedQuota: "2 TB pooled storage / user",
    highlights: "Custom domain Gmail, Docs, Sheets, Slides, 150-participant Meet recording & Gemini side panel",
    maxQuantity: 500,
  },
  {
    sku: "GOOG-WS-ENT",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "workspace",
    serviceName: "Google Workspace",
    planName: "Enterprise Plus",
    unitLabel: "seat",
    baseMonthlyUsd: 24,
    includedQuota: "5 TB storage + Vault DLP",
    highlights: "1,000-participant Meet, S/MIME encryption, Context-Aware Access & regional data residency",
    maxQuantity: 500,
  },
  {
    sku: "GOOG-CLD-500",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "cloud",
    serviceName: "Google Cloud Platform (GCP)",
    planName: "Compute & API Credit Pack",
    unitLabel: "pack",
    baseMonthlyUsd: 100,
    oneTimeOnly: false,
    includedQuota: "$100 GCP billing credit",
    highlights: "Cloud Run, GKE, BigQuery, Cloud SQL, Vertex AI & global CDN across 40+ cloud regions",
    maxQuantity: 100,
  },
  {
    sku: "GOOG-AI-PRO",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "cloud",
    serviceName: "Google AI Pro",
    planName: "Creator & Developer Plan",
    unitLabel: "license",
    baseMonthlyUsd: 20,
    includedQuota: "2 TB Drive + AI Studio quota",
    highlights: "Priority access to Google AI models, NotebookLM Plus, Gmail/Docs AI assistance",
    maxQuantity: 50,
  },
  {
    sku: "GOOG-ONE-2TB",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "storage",
    serviceName: "Google One",
    planName: "Premium 2 TB Family",
    unitLabel: "plan",
    baseMonthlyUsd: 9.99,
    includedQuota: "2 TB Drive, Photos & Gmail",
    highlights: "Share storage with up to 5 family members, Photos Magic Editor & automatic phone backup",
    maxQuantity: 20,
  },
  {
    sku: "GOOG-ONE-10TB",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "storage",
    serviceName: "Google One",
    planName: "Archive 10 TB",
    unitLabel: "plan",
    baseMonthlyUsd: 49.99,
    includedQuota: "10 TB encrypted cloud storage",
    highlights: "High-capacity cloud vault for RAW video, studio masters & family/business archives",
    maxQuantity: 10,
  },
  {
    sku: "GOOG-YT-PREM",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "streaming",
    serviceName: "YouTube Premium",
    planName: "Individual / Ad-Free",
    unitLabel: "member",
    baseMonthlyUsd: 13.99,
    includedQuota: "YouTube + YouTube Music",
    highlights: "Ad-free 4K streaming, background play, offline downloads & lossless Music catalog",
    maxQuantity: 25,
  },
  {
    sku: "GOOG-YT-FAM",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "streaming",
    serviceName: "YouTube Premium",
    planName: "Family Plan (6 Accounts)",
    unitLabel: "household",
    baseMonthlyUsd: 22.99,
    includedQuota: "Up to 6 household profiles",
    highlights: "Shared ad-free video and music across TV, mobile, desktop & cars",
    maxQuantity: 10,
  },
  {
    sku: "GOOG-PLAY-PASS",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "streaming",
    serviceName: "Google Play",
    planName: "Play Pass + Global Gift Credit",
    unitLabel: "voucher",
    baseMonthlyUsd: 25,
    oneTimeOnly: true,
    includedQuota: "Play Pass + $20 Store Credit",
    highlights: "1,000+ ad-free games/apps plus redeemable wallet voucher for books, movies & in-app items",
    maxQuantity: 50,
  },
  {
    sku: "GOOG-ADS-PRO",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "ads_maps",
    serviceName: "Google Ads",
    planName: "Search, Display & YouTube Credits",
    unitLabel: "campaign",
    baseMonthlyUsd: 150,
    oneTimeOnly: false,
    includedQuota: "$150 media spend credit",
    highlights: "Global Performance Max, Search, Shopping & YouTube ad spend across 195 markets",
    maxQuantity: 100,
  },
  {
    sku: "GOOG-MAPS-API",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "ads_maps",
    serviceName: "Google Maps Platform",
    planName: "Enterprise API Bundle",
    unitLabel: "pack",
    baseMonthlyUsd: 80,
    includedQuota: "Dynamic Maps, Routes & Places",
    highlights: "Geocoding, turn-by-turn navigation, Street View & real-time traffic API allocation",
    maxQuantity: 50,
  },
  {
    sku: "GOOG-FI-UNL",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "connectivity",
    serviceName: "Google Fi Wireless",
    planName: "Unlimited Plus Global eSIM",
    unitLabel: "line",
    baseMonthlyUsd: 65,
    includedQuota: "Unlimited data in 200+ destinations",
    highlights: "Instant eSIM activation, global hotspot tethering & international roaming calls",
    maxQuantity: 25,
  },
  {
    sku: "GOOG-FIBER-2G",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "connectivity",
    serviceName: "Google Fiber / Partner Broadband",
    planName: "2 Gig Symmetrical Plan",
    unitLabel: "line",
    baseMonthlyUsd: 70,
    includedQuota: "2 Gbps fiber + Wi-Fi 6E router",
    highlights: "Low-latency home/office fiber booking via Google Fiber or local partner ISP",
    maxQuantity: 10,
  },
  {
    sku: "GOOG-STORE-PX",
    providerCode: "GOOGLE",
    providerName: "Google Services",
    category: "connectivity",
    serviceName: "Google Store / Pixel",
    planName: "Hardware & Accessory Voucher",
    unitLabel: "voucher",
    baseMonthlyUsd: 250,
    oneTimeOnly: true,
    includedQuota: "$250 official store voucher",
    highlights: "Redeemable for Pixel phones, Pixel Watch, Buds, Nest smart home & chargers",
    maxQuantity: 20,
  },

  // ── Global Ecosystem Peers (12 offerings) ────────────────────────────────
  {
    sku: "MSFT-365-BUS",
    providerCode: "MSFT",
    providerName: "Microsoft",
    category: "workspace",
    serviceName: "Microsoft 365",
    planName: "Business Standard",
    unitLabel: "seat",
    baseMonthlyUsd: 12.5,
    includedQuota: "1 TB OneDrive + Desktop Apps",
    highlights: "Word, Excel, PowerPoint, Outlook, Teams & SharePoint across Windows, Mac & mobile",
    maxQuantity: 500,
  },
  {
    sku: "MSFT-AZR-100",
    providerCode: "MSFT",
    providerName: "Microsoft",
    category: "cloud",
    serviceName: "Microsoft Azure",
    planName: "Enterprise Cloud Credit",
    unitLabel: "pack",
    baseMonthlyUsd: 100,
    includedQuota: "$100 Azure compute credit",
    highlights: "Virtual machines, AKS, Azure SQL, Entra ID & global edge networks",
    maxQuantity: 100,
  },
  {
    sku: "AMZN-AWS-100",
    providerCode: "AMZN",
    providerName: "Amazon Web Services",
    category: "cloud",
    serviceName: "AWS Cloud",
    planName: "Infrastructure Credit Pack",
    unitLabel: "pack",
    baseMonthlyUsd: 100,
    includedQuota: "$100 AWS billing credit",
    highlights: "EC2, S3, RDS, Lambda, CloudFront & multi-region enterprise hosting",
    maxQuantity: 100,
  },
  {
    sku: "AAPL-ONE-PREM",
    providerCode: "AAPL",
    providerName: "Apple Services",
    category: "storage",
    serviceName: "Apple One",
    planName: "Premier (2 TB iCloud+)",
    unitLabel: "family",
    baseMonthlyUsd: 37.95,
    includedQuota: "2 TB + TV+, Music, Arcade, News",
    highlights: "Private Relay, Hide My Email & six-member family media/cloud bundle",
    maxQuantity: 10,
  },
  {
    sku: "DROP-BUS-STD",
    providerCode: "DROP",
    providerName: "Dropbox",
    category: "storage",
    serviceName: "Dropbox Business",
    planName: "Standard Team Vault",
    unitLabel: "seat",
    baseMonthlyUsd: 15,
    includedQuota: "5 TB shared team space",
    highlights: "Fast LAN sync, 180-day recovery, PDF editing & Replay video review",
    maxQuantity: 200,
  },
  {
    sku: "ADBE-CC-ALL",
    providerCode: "ADBE",
    providerName: "Adobe",
    category: "design_dev",
    serviceName: "Adobe Creative Cloud",
    planName: "All Apps Pro",
    unitLabel: "seat",
    baseMonthlyUsd: 59.99,
    includedQuota: "20+ apps + 100 GB cloud",
    highlights: "Photoshop, Illustrator, Premiere Pro, After Effects, Acrobat Pro & Firefly credits",
    maxQuantity: 100,
  },
  {
    sku: "FIGM-ORG",
    providerCode: "FIGM",
    providerName: "Figma",
    category: "design_dev",
    serviceName: "Figma Organization",
    planName: "Design + Dev Mode Seat",
    unitLabel: "seat",
    baseMonthlyUsd: 45,
    includedQuota: "Shared design systems & libraries",
    highlights: "Branching, variables, interactive prototyping, FigJam & SSO management",
    maxQuantity: 200,
  },
  {
    sku: "ZOOM-WP-BUS",
    providerCode: "ZOOM",
    providerName: "Zoom Communications",
    category: "workspace",
    serviceName: "Zoom Workplace",
    planName: "Business HD Meetings",
    unitLabel: "host",
    baseMonthlyUsd: 19.99,
    includedQuota: "300 participants + AI Companion",
    highlights: "Unlimited meeting length, cloud recordings, scheduler & SSO",
    maxQuantity: 200,
  },
  {
    sku: "SLCK-BUS-PLS",
    providerCode: "SLCK",
    providerName: "Slack (Salesforce)",
    category: "workspace",
    serviceName: "Slack",
    planName: "Business+ Messaging",
    unitLabel: "seat",
    baseMonthlyUsd: 12.5,
    includedQuota: "Unlimited history & Connect",
    highlights: "SAML SSO, compliance exports, huddles, canvas & automated workflows",
    maxQuantity: 500,
  },
  {
    sku: "NOTN-BUS-AI",
    providerCode: "NOTN",
    providerName: "Notion",
    category: "design_dev",
    serviceName: "Notion Business",
    planName: "Workspace + AI Bundle",
    unitLabel: "seat",
    baseMonthlyUsd: 18,
    includedQuota: "Unlimited pages & Q&A AI",
    highlights: "Teamspaces, project databases, SAML SSO, 90-day version history & analytics",
    maxQuantity: 300,
  },
  {
    sku: "CLDF-BIZ",
    providerCode: "CLDF",
    providerName: "Cloudflare",
    category: "design_dev",
    serviceName: "Cloudflare",
    planName: "Business Edge & WAF",
    unitLabel: "domain",
    baseMonthlyUsd: 200,
    includedQuota: "100% uptime SLA + DDoS",
    highlights: "Global CDN across 300+ cities, custom WAF rules, R2/Workers & Zero Trust",
    maxQuantity: 50,
  },
  {
    sku: "META-ADS-100",
    providerCode: "META",
    providerName: "Meta Business",
    category: "ads_maps",
    serviceName: "Meta Ads & Verified",
    planName: "Global Campaign Credit",
    unitLabel: "campaign",
    baseMonthlyUsd: 100,
    includedQuota: "$100 Instagram/Facebook ad spend",
    highlights: "Cross-border social advertising, WhatsApp Business API & verified badge",
    maxQuantity: 100,
  },
];

export const DIGITAL_SERVICE_BY_SKU: Record<string, DigitalServicePlan> = Object.fromEntries(
  DIGITAL_SERVICE_PLANS.map((p) => [p.sku, p]),
);

export const DIGITAL_ADDONS: DigitalServiceAddon[] = [
  { sku: "DSV-BAK-01", name: "Extra 2 TB Geo-Redundant Backup", unitLabel: "per plan", basePriceUsd: 12, perUnit: false },
  { sku: "DSV-SLA-01", name: "24/7 Priority Enterprise Support SLA", unitLabel: "per seat/unit", basePriceUsd: 6, perUnit: true },
  { sku: "DSV-RES-01", name: "Sovereign Data Residency Assurance", unitLabel: "per order", basePriceUsd: 35, perUnit: false },
  { sku: "DSV-DOM-01", name: "Managed Custom Domain & TLS/SSL", unitLabel: "per domain", basePriceUsd: 15, perUnit: false },
  { sku: "DSV-MIG-01", name: "White-Glove Data Migration & Setup", unitLabel: "per order", basePriceUsd: 49, perUnit: false },
  { sku: "DSV-SEC-01", name: "Zero-Trust SSO & Security Key Pack", unitLabel: "per seat/unit", basePriceUsd: 8, perUnit: true },
];

export const DIGITAL_ADDON_BY_SKU: Record<string, DigitalServiceAddon> = Object.fromEntries(
  DIGITAL_ADDONS.map((a) => [a.sku, a]),
);

interface CountryTaxOverride {
  entity: string;
  cloudRegion: string;
  taxLabel: string;
  taxPct: number;
  mult: number;
  compliance: string;
}

const COUNTRY_OVERRIDES: Record<string, CountryTaxOverride> = {
  IN: { entity: "Google India Pvt. Ltd.", cloudRegion: "asia-south1 (Mumbai)", taxLabel: "GST", taxPct: 18, mult: 0.58, compliance: "DPDP Act 2023 & RBI e-Mandate" },
  US: { entity: "Google LLC (Mountain View)", cloudRegion: "us-central1 (Iowa)", taxLabel: "Sales Tax", taxPct: 7.5, mult: 1.0, compliance: "SOC 2 Type II, CCPA & HIPAA BAA" },
  GB: { entity: "Google UK Ltd.", cloudRegion: "europe-west2 (London)", taxLabel: "VAT", taxPct: 20, mult: 1.04, compliance: "UK GDPR & ISO 27001" },
  IE: { entity: "Google Ireland Limited", cloudRegion: "europe-west1 (Belgium)", taxLabel: "VAT", taxPct: 23, mult: 0.98, compliance: "EU GDPR & EU Data Boundary" },
  DE: { entity: "Google Germany GmbH", cloudRegion: "europe-west3 (Frankfurt)", taxLabel: "MwSt", taxPct: 19, mult: 0.99, compliance: "EU GDPR & BSI C5" },
  FR: { entity: "Google France SARL", cloudRegion: "europe-west9 (Paris)", taxLabel: "TVA", taxPct: 20, mult: 0.98, compliance: "EU GDPR & SecNumCloud ready" },
  CH: { entity: "Google Switzerland GmbH", cloudRegion: "europe-west6 (Zurich)", taxLabel: "MWST", taxPct: 8.1, mult: 1.15, compliance: "Swiss FADP & ISO 27018" },
  JP: { entity: "Google Japan G.K.", cloudRegion: "asia-northeast1 (Tokyo)", taxLabel: "JCT", taxPct: 10, mult: 0.92, compliance: "APPI & ISMAP Certified" },
  SG: { entity: "Google Asia Pacific Pte. Ltd.", cloudRegion: "asia-southeast1 (Singapore)", taxLabel: "GST", taxPct: 9, mult: 0.96, compliance: "PDPA & MTCS Tier 3" },
  AU: { entity: "Google Australia Pty Ltd", cloudRegion: "australia-southeast1 (Sydney)", taxLabel: "GST", taxPct: 10, mult: 1.02, compliance: "Privacy Act & IRAP Protected" },
  NZ: { entity: "Google New Zealand Ltd", cloudRegion: "australia-southeast1 (Sydney)", taxLabel: "GST", taxPct: 15, mult: 0.98, compliance: "NZ Privacy Act 2020" },
  CA: { entity: "Google Canada Corp.", cloudRegion: "northamerica-northeast1 (Montreal)", taxLabel: "GST/HST", taxPct: 13, mult: 0.97, compliance: "PIPEDA & Protected B" },
  BR: { entity: "Google Brasil Internet Ltda.", cloudRegion: "southamerica-east1 (São Paulo)", taxLabel: "ISS/PIS", taxPct: 9.25, mult: 0.68, compliance: "LGPD Certified" },
  MX: { entity: "Google México S. de R.L.", cloudRegion: "northamerica-south1 (Querétaro)", taxLabel: "IVA", taxPct: 16, mult: 0.74, compliance: "LFPDPPP Compliance" },
  AE: { entity: "Google Cloud EMEA (Dubai)", cloudRegion: "me-central1 (Doha)", taxLabel: "VAT", taxPct: 5, mult: 0.96, compliance: "UAE PDPL" },
  SA: { entity: "Google Cloud Saudi Arabia", cloudRegion: "me-central2 (Dammam)", taxLabel: "VAT", taxPct: 15, mult: 0.95, compliance: "SDAIA PDPL & CCC" },
  QA: { entity: "Google Cloud Qatar LLC", cloudRegion: "me-central1 (Doha)", taxLabel: "Tax", taxPct: 0, mult: 0.95, compliance: "Qatar PDPPL" },
  ZA: { entity: "Google South Africa (Pty) Ltd", cloudRegion: "africa-south1 (Johannesburg)", taxLabel: "VAT", taxPct: 15, mult: 0.72, compliance: "POPIA Compliance" },
  KR: { entity: "Google Korea LLC", cloudRegion: "asia-northeast3 (Seoul)", taxLabel: "VAT", taxPct: 10, mult: 0.88, compliance: "PIPA & K-ISMS" },
  ID: { entity: "PT Google Indonesia", cloudRegion: "asia-southeast2 (Jakarta)", taxLabel: "PPN", taxPct: 11, mult: 0.56, compliance: "UU PDP Indonesia" },
  NG: { entity: "Google Nigeria Ltd", cloudRegion: "africa-south1 (Johannesburg)", taxLabel: "VAT", taxPct: 7.5, mult: 0.54, compliance: "NDPA 2023" },
  KE: { entity: "Google Kenya Ltd", cloudRegion: "africa-south1 (Johannesburg)", taxLabel: "VAT", taxPct: 16, mult: 0.58, compliance: "Kenya Data Protection Act" },
  EG: { entity: "Google Egypt LLC", cloudRegion: "me-central1 (Doha)", taxLabel: "VAT", taxPct: 14, mult: 0.52, compliance: "Egypt PDPL 151" },
  TR: { entity: "Google Reklamcılık Ltd.", cloudRegion: "europe-west3 (Frankfurt)", taxLabel: "KDV", taxPct: 20, mult: 0.62, compliance: "KVKK Law No. 6698" },
  PH: { entity: "Google Services Philippines", cloudRegion: "asia-southeast1 (Singapore)", taxLabel: "VAT", taxPct: 12, mult: 0.58, compliance: "NPC Data Privacy Act" },
  PK: { entity: "Google Asia Pacific (PK Billing)", cloudRegion: "asia-south1 (Mumbai)", taxLabel: "GST", taxPct: 16, mult: 0.5, compliance: "Cross-border digital settlement" },
  BD: { entity: "Google Asia Pacific (BD Billing)", cloudRegion: "asia-south1 (Mumbai)", taxLabel: "VAT", taxPct: 15, mult: 0.5, compliance: "Bangladesh Digital Billing" },
  NP: { entity: "Google Asia Pacific (NP Billing)", cloudRegion: "asia-south1 (Mumbai)", taxLabel: "VAT", taxPct: 13, mult: 0.52, compliance: "Nepal DST 2% / VAT compliant" },
  BT: { entity: "Google Asia Pacific (BT Billing)", cloudRegion: "asia-south1 (Mumbai)", taxLabel: "GST", taxPct: 7, mult: 0.55, compliance: "Regional cloud gateway" },
};

const REGION_DEFAULTS: Record<string, CountryTaxOverride> = {
  Europe: { entity: "Google Ireland Limited (EMEA)", cloudRegion: "europe-west1 (Belgium)", taxLabel: "VAT", taxPct: 19, mult: 0.94, compliance: "EU GDPR & ISO 27001" },
  Asia: { entity: "Google Asia Pacific Pte. Ltd.", cloudRegion: "asia-southeast1 (Singapore)", taxLabel: "GST/VAT", taxPct: 10, mult: 0.68, compliance: "Regional APAC Data Protection" },
  Africa: { entity: "Google Cloud EMEA / Africa Hub", cloudRegion: "africa-south1 (Johannesburg)", taxLabel: "VAT", taxPct: 15, mult: 0.62, compliance: "ISO 27001 & African Union Malabo ready" },
  "North America": { entity: "Google LLC (Americas)", cloudRegion: "us-east1 (South Carolina)", taxLabel: "Tax", taxPct: 8, mult: 0.92, compliance: "SOC 2 Type II & ISO 27001" },
  "South America": { entity: "Google LatAm Regional Billing", cloudRegion: "southamerica-east1 (São Paulo)", taxLabel: "IVA", taxPct: 16, mult: 0.72, compliance: "Regional LatAm Privacy Standards" },
  Oceania: { entity: "Google Australia / Pacific Hub", cloudRegion: "australia-southeast1 (Sydney)", taxLabel: "GST", taxPct: 10, mult: 0.9, compliance: "Pacific Cross-Border Cloud Framework" },
};

export const GOOGLE_COUNTRY_HUBS: CountryBillingHub[] = COUNTRIES.map((c) => {
  const ov = COUNTRY_OVERRIDES[c.code] ?? REGION_DEFAULTS[c.region] ?? REGION_DEFAULTS.Europe;
  return {
    hubId: `HUB-${c.code}`,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    billingEntity: ov.entity,
    cloudRegion: ov.cloudRegion,
    taxLabel: ov.taxLabel,
    taxPct: ov.taxPct,
    priceMultiplier: ov.mult,
    complianceNote: ov.compliance,
  };
});

export const GOOGLE_HUB_BY_COUNTRY: Record<string, CountryBillingHub> = Object.fromEntries(
  GOOGLE_COUNTRY_HUBS.map((h) => [h.countryCode, h]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteDigitalServiceOrder(input: {
  countryCode: string;
  serviceSku: string;
  billingCycle: BillingCycleId;
  quantity: number;
  addons?: DigitalAddonLineInput[];
  coinUsd?: number;
}) {
  const cc = (input.countryCode || "US").trim().toUpperCase();
  const hub = GOOGLE_HUB_BY_COUNTRY[cc];
  const plan = DIGITAL_SERVICE_BY_SKU[input.serviceSku];
  if (!hub || !plan) return null;

  const qty = Math.min(plan.maxQuantity, Math.max(1, Math.floor(input.quantity || 1)));
  const cycle: BillingCycleId = plan.oneTimeOnly ? "one_time" : input.billingCycle;
  // Annual prepay gives 16% savings vs 12 individual months.
  const cycleMonths = cycle === "annual" ? 12 : 1;
  const cycleDiscount = cycle === "annual" ? 0.84 : 1.0;

  const unitUsd = round2(plan.baseMonthlyUsd * hub.priceMultiplier * cycleMonths * cycleDiscount);
  const planSubtotalUsd = round2(unitUsd * qty);

  const addonLines: {
    sku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.addons ?? []) {
    const addon = DIGITAL_ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const aQty = addon.perUnit ? qty : Math.min(10, Math.max(1, Math.floor(line.quantity)));
    const aUnitUsd = round2(addon.basePriceUsd * hub.priceMultiplier * (cycle === "annual" ? 10 : 1));
    addonLines.push({
      sku: addon.sku,
      name: addon.name,
      unitLabel: addon.unitLabel,
      quantity: aQty,
      unitPriceUsd: aUnitUsd,
      lineTotalUsd: round2(aUnitUsd * aQty),
    });
  }

  const addonsSubtotalUsd = round2(addonLines.reduce((sum, a) => sum + a.lineTotalUsd, 0));
  const taxUsd = round2(((planSubtotalUsd + addonsSubtotalUsd) * hub.taxPct) / 100);
  const totalUsd = round2(planSubtotalUsd + addonsSubtotalUsd + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    hub,
    plan,
    billingCycle: cycle,
    quantity: qty,
    unitUsd,
    planSubtotalUsd,
    addons: addonLines,
    addonsSubtotalUsd,
    taxLabel: hub.taxLabel,
    taxPct: hub.taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
    annualSavingsPct: cycle === "annual" ? 16 : 0,
  };
}
