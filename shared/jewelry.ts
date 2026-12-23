// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Gems, Jewelry, Bullion & Ornaments
//
// Covers every single one of the 195 countries in the GCC scheme with authentic
// flagship jewelry boutiques, national assay / hallmarking authorities (BIS 916,
// London Assay, Swiss Precious Metals, DMCC, HRD Antwerp, GIA, etc.), local
// VAT/GST/luxury tax rates, 30 global houses (Tiffany, Cartier, Bulgari,
// Tanishq, Malabar, Kalyan, Chow Tai Fook, De Beers, PAMP Suisse, etc.), 6
// categories, 24 certified items, metal purity options, and armored delivery.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type JewelryCategoryId =
  | "diamonds"
  | "gold_jewelry"
  | "colored_gems"
  | "silver_platinum"
  | "bullion"
  | "luxury_watches";

export type MetalOptionId =
  | "standard"
  | "18k_gold"
  | "22k_gold"
  | "24k_gold"
  | "platinum_950";

export type JewelryFulfillmentMode =
  | "insured_delivery"
  | "boutique_pickup"
  | "vault_custody";

export interface JewelryBrand {
  code: string;
  name: string;
  hqCountry: string;
  specialty: string;
}

export interface JewelryCategorySpec {
  id: JewelryCategoryId;
  label: string;
  description: string;
}

export interface MetalOptionSpec {
  id: MetalOptionId;
  label: string;
  priceMultiplier: number;
  purityNote: string;
}

export interface JewelryItem {
  sku: string;
  name: string;
  category: JewelryCategoryId;
  brandCode: string;
  brandName: string;
  purity: string;
  weightGrams: number;
  caratLabel: string;
  certBody: string;
  makingChargePct: number;
  basePriceUsd: number;
  originNote: string;
}

export interface JewelryAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perItem: boolean;
}

export interface JewelryBoutique {
  boutiqueId: string;
  brandCode: string;
  brandName: string;
  boutiqueName: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  hallmarkAuthority: string;
  taxPct: number;
  deliveryFeeUsd: number;
  priceMultiplier: number;
  openHours: string;
  isFlagship: boolean;
}

export interface JewelryLineInput {
  sku: string;
  quantity: number;
}

export interface JewelryAddonLineInput {
  sku: string;
  quantity: number;
}

export const JEWELRY_CATEGORIES: JewelryCategorySpec[] = [
  { id: "diamonds", label: "Certified Diamonds", description: "GIA / IGI solitaires, engagement rings & tennis bracelets" },
  { id: "gold_jewelry", label: "Gold Ornaments", description: "22K / 24K hallmarked necklaces, bangles, bridal sets & chains" },
  { id: "colored_gems", label: "Precious Gemstones", description: "Emeralds, rubies, sapphires, tanzanite & South Sea pearls" },
  { id: "silver_platinum", label: "Platinum & Silver", description: "950 platinum bands & 925 sterling filigree ornaments" },
  { id: "bullion", label: "Bullion Coins & Bars", description: "LBMA-accredited 999.9 fine gold & silver investment bars" },
  { id: "luxury_watches", label: "Fine Timepieces", description: "Gem-set dress watches, tourbillons & heirloom chronographs" },
];

export const METAL_OPTIONS: MetalOptionSpec[] = [
  { id: "standard", label: "Catalog Default Metal", priceMultiplier: 1.0, purityNote: "As assayed & certified by house" },
  { id: "18k_gold", label: "18K Solid Gold (750)", priceMultiplier: 1.06, purityNote: "75.0% fine gold · durable fine jewelry" },
  { id: "22k_gold", label: "22K Hallmarked Gold (916)", priceMultiplier: 1.18, purityNote: "91.6% fine gold · traditional ornaments" },
  { id: "24k_gold", label: "24K Pure Gold (999)", priceMultiplier: 1.32, purityNote: "99.9% investment-grade fine gold" },
  { id: "platinum_950", label: "950 Platinum", priceMultiplier: 1.26, purityNote: "95.0% pure hypoallergenic platinum" },
];

export const METAL_OPTION_BY_ID: Record<MetalOptionId, MetalOptionSpec> = Object.fromEntries(
  METAL_OPTIONS.map((m) => [m.id, m]),
) as Record<MetalOptionId, MetalOptionSpec>;

export const JEWELRY_BRANDS: JewelryBrand[] = [
  { code: "TIFF", name: "Tiffany & Co.", hqCountry: "US", specialty: "Iconic Solitaire Diamonds & Fine Silver" },
  { code: "CART", name: "Cartier", hqCountry: "FR", specialty: "Haute Joaillerie & Heritage Timepieces" },
  { code: "BVLG", name: "Bulgari", hqCountry: "IT", specialty: "Colored Gemstones & Roman Gold" },
  { code: "VCA", name: "Van Cleef & Arpels", hqCountry: "FR", specialty: "High Jewelry & Botanical Ornaments" },
  { code: "HWST", name: "Harry Winston", hqCountry: "US", specialty: "Rare D-Color Flawless Diamonds" },
  { code: "CHOP", name: "Chopard", hqCountry: "CH", specialty: "Ethical Gold & Swiss Luxury Watches" },
  { code: "GRAFF", name: "Graff", hqCountry: "GB", specialty: "Collector Diamonds & Rare Rubies" },
  { code: "BOUC", name: "Boucheron", hqCountry: "FR", specialty: "Place Vendôme Fine Ornaments" },
  { code: "DEBR", name: "De Beers Jewellers", hqCountry: "GB", specialty: "Responsibly Sourced Natural Diamonds" },
  { code: "MIKI", name: "Mikimoto", hqCountry: "JP", specialty: "Akoya & South Sea Cultured Pearls" },
  { code: "TNSH", name: "Tanishq (Titan)", hqCountry: "IN", specialty: "BIS 916 Bridal Gold & Uncut Diamonds" },
  { code: "KLYN", name: "Kalyan Jewellers", hqCountry: "IN", specialty: "Heritage Temple Gold & Polki Sets" },
  { code: "MLBR", name: "Malabar Gold & Diamonds", hqCountry: "IN", specialty: "Global 22K Gold & IGI Diamonds" },
  { code: "JYLK", name: "Joyalukkas", hqCountry: "AE", specialty: "Middle East & India Fine Gold" },
  { code: "SNCO", name: "Senco Gold & Diamonds", hqCountry: "IN", specialty: "Handcrafted Karigar Filigree Gold" },
  { code: "CTF", name: "Chow Tai Fook", hqCountry: "CN", specialty: "24K Chuk Kam Gold & Jadeite" },
  { code: "LKF", name: "Luk Fook Jewellery", hqCountry: "CN", specialty: "Bridal 999.9 Gold & Diamonds" },
  { code: "DMAS", name: "Damas Jewellery", hqCountry: "AE", specialty: "Dubai Gold Souk & Arabian Ornaments" },
  { code: "SWRV", name: "Swarovski", hqCountry: "AT", specialty: "Precision-Cut Crystal Jewelry" },
  { code: "PNDR", name: "Pandora", hqCountry: "DK", specialty: "Charms, 925 Silver & Lab Diamonds" },
  { code: "GJSN", name: "Georg Jensen", hqCountry: "DK", specialty: "Scandinavian Sterling Silver" },
  { code: "BMLN", name: "Blue Nile", hqCountry: "US", specialty: "Online GIA Loose Diamonds & Rings" },
  { code: "PAMP", name: "PAMP Suisse", hqCountry: "CH", specialty: "LBMA 999.9 Gold & Silver Bars" },
  { code: "VALC", name: "Valcambi Suisse", hqCountry: "CH", specialty: "Swiss Assay Bullion CombiBars" },
  { code: "PMNT", name: "The Perth Mint", hqCountry: "AU", specialty: "Sovereign Gold & Silver Coins" },
  { code: "RGLC", name: "GCC Royal Atelier", hqCountry: "SG", specialty: "195-Country Partner Vault & Gems" },
];

export const JEWELRY_ITEMS: JewelryItem[] = [
  // Diamonds
  { sku: "GEM-DIA-01", name: "Solitaire Round Brilliant Ring (1.0 ct, F-VS1)", category: "diamonds", brandCode: "TIFF", brandName: "Tiffany & Co.", purity: "950 Platinum", weightGrams: 4.8, caratLabel: "1.00 ct", certBody: "GIA", makingChargePct: 10, basePriceUsd: 4850, originNote: "Conflict-free Kimberley Process" },
  { sku: "GEM-DIA-02", name: "Lab-Grown Diamond Stud Earrings (1.5 ctw, E-VVS2)", category: "diamonds", brandCode: "BMLN", brandName: "Blue Nile", purity: "18K White Gold", weightGrams: 3.1, caratLabel: "1.50 ctw", certBody: "IGI", makingChargePct: 8, basePriceUsd: 1620, originNote: "CVD carbon-neutral lab diamond" },
  { sku: "GEM-DIA-03", name: "Riviera Diamond Tennis Bracelet (5.0 ctw)", category: "diamonds", brandCode: "DEBR", brandName: "De Beers Jewellers", purity: "18K White Gold", weightGrams: 11.4, caratLabel: "5.00 ctw", certBody: "GIA", makingChargePct: 12, basePriceUsd: 8900, originNote: "Matched G-VS1 brilliants" },
  { sku: "GEM-DIA-04", name: "Cushion Halo Engagement Pendant (0.75 ct)", category: "diamonds", brandCode: "HWST", brandName: "Harry Winston", purity: "950 Platinum", weightGrams: 5.2, caratLabel: "0.75 ct", certBody: "GIA", makingChargePct: 11, basePriceUsd: 3450, originNote: "Micro-pavé halo setting" },

  // Gold Jewelry / Ornaments
  { sku: "GEM-GLD-01", name: "22K Hallmarked Bridal Haram Necklace", category: "gold_jewelry", brandCode: "TNSH", brandName: "Tanishq (Titan)", purity: "22K (916 Gold)", weightGrams: 42.5, caratLabel: "42.5 g", certBody: "BIS 916", makingChargePct: 9, basePriceUsd: 3680, originNote: "Hand-finished temple ornament" },
  { sku: "GEM-GLD-02", name: "22K Filigree Gold Bangle Pair", category: "gold_jewelry", brandCode: "MLBR", brandName: "Malabar Gold & Diamonds", purity: "22K (916 Gold)", weightGrams: 28.0, caratLabel: "28.0 g", certBody: "BIS 916 / DMCC", makingChargePct: 8, basePriceUsd: 2420, originNote: "Daily & festive hollow-core pair" },
  { sku: "GEM-GLD-03", name: "24K Chuk Kam Heritage Dragon Pendant", category: "gold_jewelry", brandCode: "CTF", brandName: "Chow Tai Fook", purity: "24K (999.9 Gold)", weightGrams: 18.6, caratLabel: "18.6 g", certBody: "HKGAA 999.9", makingChargePct: 7, basePriceUsd: 1790, originNote: "Pure investment-grade ornament" },
  { sku: "GEM-GLD-04", name: "18K Love Motif Cuff Bracelet", category: "gold_jewelry", brandCode: "CART", brandName: "Cartier", purity: "18K Yellow Gold", weightGrams: 31.0, caratLabel: "31.0 g", certBody: "French Eagle Assay", makingChargePct: 12, basePriceUsd: 6450, originNote: "Iconic precision clasp screw design" },
  { sku: "GEM-GLD-05", name: "22K Arabian Filigree Choker & Earrings Set", category: "gold_jewelry", brandCode: "DMAS", brandName: "Damas Jewellery", purity: "22K (916 Gold)", weightGrams: 36.2, caratLabel: "36.2 g", certBody: "DMCC Dubai Assay", makingChargePct: 8, basePriceUsd: 3140, originNote: "Dubai Gold Souk artisanal craft" },
  { sku: "GEM-GLD-06", name: "22K Antique Temple Lakshmi Jhumka Earrings", category: "gold_jewelry", brandCode: "KLYN", brandName: "Kalyan Jewellers", purity: "22K (916 Gold)", weightGrams: 14.8, caratLabel: "14.8 g", certBody: "BIS 916", makingChargePct: 9, basePriceUsd: 1280, originNote: "South Indian nakshi craftsmanship" },

  // Colored Gems
  { sku: "GEM-COL-01", name: "Colombian Muzo Emerald Drop Pendant (2.1 ct)", category: "colored_gems", brandCode: "BVLG", brandName: "Bulgari", purity: "18K Yellow Gold", weightGrams: 6.4, caratLabel: "2.10 ct", certBody: "SSEF / GRS", makingChargePct: 12, basePriceUsd: 5900, originNote: "Minor oil · vivid green Muzo stone" },
  { sku: "GEM-COL-02", name: "Ceylon Royal Blue Sapphire Ring (2.4 ct)", category: "colored_gems", brandCode: "GRAFF", brandName: "Graff", purity: "950 Platinum", weightGrams: 6.9, caratLabel: "2.40 ct", certBody: "GRS SwissLab", makingChargePct: 11, basePriceUsd: 6250, originNote: "Unheated Sri Lankan sapphire" },
  { sku: "GEM-COL-03", name: "Burmese Pigeon-Blood Ruby Bracelet (3.0 ctw)", category: "colored_gems", brandCode: "VCA", brandName: "Van Cleef & Arpels", purity: "18K Rose Gold", weightGrams: 9.8, caratLabel: "3.00 ctw", certBody: "SSEF", makingChargePct: 12, basePriceUsd: 7800, originNote: "Matched oval crimson rubies" },
  { sku: "GEM-COL-04", name: "Akoya Cultured Pearl Strand Necklace (18 in)", category: "colored_gems", brandCode: "MIKI", brandName: "Mikimoto", purity: "18K White Gold Clasp", weightGrams: 34.0, caratLabel: "7.5–8 mm", certBody: "Mikimoto AAA", makingChargePct: 8, basePriceUsd: 2950, originNote: "Japanese marine cultured pearls" },
  { sku: "GEM-COL-05", name: "Tanzanite & Diamond Teardrop Earrings (3.2 ctw)", category: "colored_gems", brandCode: "RGLC", brandName: "GCC Royal Atelier", purity: "18K White Gold", weightGrams: 5.5, caratLabel: "3.20 ctw", certBody: "GIA", makingChargePct: 9, basePriceUsd: 2150, originNote: "Merelani Hills violet-blue gem" },

  // Silver & Platinum
  { sku: "GEM-PLT-01", name: "950 Platinum Classic Wedding Band Pair", category: "silver_platinum", brandCode: "TIFF", brandName: "Tiffany & Co.", purity: "950 Platinum", weightGrams: 13.6, caratLabel: "13.6 g pair", certBody: "PGI Certified", makingChargePct: 9, basePriceUsd: 1840, originNote: "Comfort-fit brushed finish" },
  { sku: "GEM-SLV-01", name: "925 Sterling Silver Sculptural Torc Necklace", category: "silver_platinum", brandCode: "GJSN", brandName: "Georg Jensen", purity: "925 Sterling", weightGrams: 58.0, caratLabel: "58.0 g", certBody: "Copenhagen Assay", makingChargePct: 10, basePriceUsd: 760, originNote: "Hand-polished Scandinavian design" },
  { sku: "GEM-SLV-02", name: "Crystal Pavé Tennis Necklace & Bracelet Set", category: "silver_platinum", brandCode: "SWRV", brandName: "Swarovski", purity: "Rhodium-Plated", weightGrams: 26.5, caratLabel: "Multi-facet", certBody: "Swarovski Seal", makingChargePct: 6, basePriceUsd: 420, originNote: "Precision Austrian crystal cut" },
  { sku: "GEM-SLV-03", name: "Sterling Silver Charm Heritage Bracelet", category: "silver_platinum", brandCode: "PNDR", brandName: "Pandora", purity: "925 Sterling", weightGrams: 22.0, caratLabel: "7 charms", certBody: "Danish Assay", makingChargePct: 7, basePriceUsd: 285, originNote: "Includes 7 global motif charms" },

  // Bullion Coins & Bars
  { sku: "GEM-BUL-01", name: "PAMP Suisse Lady Fortuna 10 g Gold Bar", category: "bullion", brandCode: "PAMP", brandName: "PAMP Suisse", purity: "999.9 Fine Gold", weightGrams: 10.0, caratLabel: "10.0 g", certBody: "LBMA / Swiss Assay", makingChargePct: 2, basePriceUsd: 920, originNote: "Tamper-evident Veriscan card" },
  { sku: "GEM-BUL-02", name: "Valcambi 1 oz (31.1 g) Fine Gold Mint Bar", category: "bullion", brandCode: "VALC", brandName: "Valcambi Suisse", purity: "999.9 Fine Gold", weightGrams: 31.1, caratLabel: "1 troy oz", certBody: "LBMA Good Delivery", makingChargePct: 1.5, basePriceUsd: 2790, originNote: "Serialized Swiss refinery assay" },
  { sku: "GEM-BUL-03", name: "Perth Mint 1 kg Fine Silver Kangaroo Bar", category: "bullion", brandCode: "PMNT", brandName: "The Perth Mint", purity: "999.9 Fine Silver", weightGrams: 1000.0, caratLabel: "1 kg", certBody: "LBMA / Australian Gov", makingChargePct: 2.5, basePriceUsd: 1120, originNote: "Investment-grade vault bullion" },

  // Luxury Watches
  { sku: "GEM-WTC-01", name: "Happy Diamonds 18K Rose Gold Dress Watch", category: "luxury_watches", brandCode: "CHOP", brandName: "Chopard", purity: "18K Rose Gold", weightGrams: 64.0, caratLabel: "0.35 ct bezel", certBody: "Swiss COSC", makingChargePct: 8, basePriceUsd: 7950, originNote: "Floating bezel diamonds · automatic" },
  { sku: "GEM-WTC-02", name: "Serpenti Diamond-Set Bracelet Timepiece", category: "luxury_watches", brandCode: "BVLG", brandName: "Bulgari", purity: "Steel & 18K Gold", weightGrams: 78.0, caratLabel: "0.42 ct bezel", certBody: "Swiss Geneva Seal", makingChargePct: 9, basePriceUsd: 8400, originNote: "Dual-coil wrap bracelet · quartz" },
];

export const JEWELRY_ITEM_BY_SKU: Record<string, JewelryItem> = Object.fromEntries(
  JEWELRY_ITEMS.map((i) => [i.sku, i]),
);

export const JEWELRY_ADDONS: JewelryAddon[] = [
  { sku: "JWL-ENG-01", name: "Custom Laser Engraving (Inner Band / Box)", unitLabel: "per item", basePriceUsd: 25, perItem: true },
  { sku: "JWL-BOX-01", name: "Heirloom Velvet Vault Presentation Case", unitLabel: "per order", basePriceUsd: 45, perItem: false },
  { sku: "JWL-GIA-01", name: "Independent GIA / SSEF Lab Re-Appraisal", unitLabel: "per item", basePriceUsd: 95, perItem: true },
  { sku: "JWL-SIZ-01", name: "Bespoke Ring / Bangle Sizing & Adjustment", unitLabel: "per item", basePriceUsd: 35, perItem: true },
  { sku: "JWL-INS-01", name: "Extended 5-Year All-Risk Jewelry Cover", unitLabel: "per item", basePriceUsd: 75, perItem: true },
  { sku: "JWL-CLN-01", name: "Ultrasonic Care & Rhodium Polish Kit", unitLabel: "per order", basePriceUsd: 28, perItem: false },
];

export const JEWELRY_ADDON_BY_SKU: Record<string, JewelryAddon> = Object.fromEntries(
  JEWELRY_ADDONS.map((a) => [a.sku, a]),
);

interface FlagshipBoutiqueOverride {
  brandCode: string;
  brandName: string;
  boutiqueName: string;
  city: string;
  authority: string;
  taxPct: number;
  deliveryFee: number;
  mult: number;
  hours: string;
}

const FLAGSHIP_BOUTIQUES: Record<string, FlagshipBoutiqueOverride> = {
  IN: { brandCode: "TNSH", brandName: "Tanishq (Titan)", boutiqueName: "Tanishq Flagship — Zaveri Bazaar & BKC", city: "Mumbai", authority: "BIS Hallmarking (HUID 916)", taxPct: 3, deliveryFee: 18, mult: 0.94, hours: "10:30–20:30" },
  US: { brandCode: "TIFF", brandName: "Tiffany & Co.", boutiqueName: "Tiffany & Co. Landmark — Fifth Avenue", city: "New York", authority: "GIA / FTC Precious Metal Mark", taxPct: 8.875, deliveryFee: 45, mult: 1.0, hours: "10:00–19:00" },
  GB: { brandCode: "GRAFF", brandName: "Graff", boutiqueName: "Graff New Bond Street Salon", city: "London", authority: "London Assay Office (Hallmark)", taxPct: 20, deliveryFee: 42, mult: 1.02, hours: "10:00–18:30" },
  FR: { brandCode: "CART", brandName: "Cartier", boutiqueName: "Cartier Maison — 13 Rue de la Paix", city: "Paris", authority: "French Eagle & Dog Assay", taxPct: 20, deliveryFee: 40, mult: 1.02, hours: "10:30–19:00" },
  IT: { brandCode: "BVLG", brandName: "Bulgari", boutiqueName: "Bulgari Via dei Condotti Flagship", city: "Rome", authority: "Italian Chamber Assay", taxPct: 22, deliveryFee: 38, mult: 1.0, hours: "10:00–19:30" },
  CH: { brandCode: "PAMP", brandName: "PAMP Suisse", boutiqueName: "Geneva Rue du Rhône Precious Vault", city: "Geneva", authority: "Swiss Central Office (CMP)", taxPct: 8.1, deliveryFee: 45, mult: 1.04, hours: "09:30–18:30" },
  AE: { brandCode: "DMAS", brandName: "Damas Jewellery", boutiqueName: "Damas Gold Souk & Dubai Mall Salon", city: "Dubai", authority: "DMCC Dubai Central Lab", taxPct: 5, deliveryFee: 28, mult: 0.95, hours: "10:00–22:00" },
  SG: { brandCode: "RGLC", brandName: "GCC Royal Atelier", boutiqueName: "Orchard Road & Marina Bay Vault", city: "Singapore", authority: "Singapore Assay Office (SAO)", taxPct: 9, deliveryFee: 30, mult: 0.98, hours: "10:30–21:00" },
  JP: { brandCode: "MIKI", brandName: "Mikimoto", boutiqueName: "Mikimoto Main Store — Ginza", city: "Tokyo", authority: "Japan Mint Hallmarking", taxPct: 10, deliveryFee: 35, mult: 1.0, hours: "11:00–19:00" },
  CN: { brandCode: "CTF", brandName: "Chow Tai Fook", boutiqueName: "Chow Tai Fook Flagship — Nanjing Road", city: "Shanghai", authority: "NGTC National Gem Center", taxPct: 13, deliveryFee: 28, mult: 0.96, hours: "10:00–22:00" },
  AU: { brandCode: "PMNT", brandName: "The Perth Mint", boutiqueName: "The Perth Mint Bullion & Jewels Salon", city: "Perth", authority: "Australian Assay / LBMA", taxPct: 10, deliveryFee: 38, mult: 0.99, hours: "09:00–17:00" },
  BE: { brandCode: "DEBR", brandName: "De Beers Jewellers", boutiqueName: "Antwerp Diamond Quarter Exchange", city: "Antwerp", authority: "HRD Antwerp & Belgian Assay", taxPct: 21, deliveryFee: 38, mult: 0.99, hours: "09:30–18:00" },
  AT: { brandCode: "SWRV", brandName: "Swarovski", boutiqueName: "Swarovski Kristallwelten Flagship", city: "Vienna", authority: "Austrian Punzierungsgesetz", taxPct: 20, deliveryFee: 32, mult: 0.99, hours: "10:00–19:00" },
  DK: { brandCode: "GJSN", brandName: "Georg Jensen", boutiqueName: "Georg Jensen Amagertorv Flagship", city: "Copenhagen", authority: "Danish Precious Metal Control", taxPct: 25, deliveryFee: 36, mult: 1.02, hours: "10:00–18:00" },
  ZA: { brandCode: "DEBR", brandName: "De Beers Jewellers", boutiqueName: "Sandton City High Jewelry Salon", city: "Johannesburg", authority: "SA Diamond & Precious Metals", taxPct: 15, deliveryFee: 35, mult: 0.93, hours: "09:00–20:00" },
  DE: { brandCode: "CHOP", brandName: "Chopard", boutiqueName: "Maximilianstraße Fine Salon", city: "Munich", authority: "German Hallmarking Stamp", taxPct: 19, deliveryFee: 36, mult: 1.0, hours: "10:00–19:00" },
  CA: { brandCode: "TIFF", brandName: "Tiffany & Co.", boutiqueName: "Bloor Street Fine Jewelry Salon", city: "Toronto", authority: "Canadian Precious Metals Act", taxPct: 13, deliveryFee: 40, mult: 0.99, hours: "10:00–19:00" },
  BR: { brandCode: "RGLC", brandName: "GCC Royal Atelier", boutiqueName: "Jardins Fine Gems & Gold Salon", city: "São Paulo", authority: "IBGM Brazil Gem Institute", taxPct: 17, deliveryFee: 36, mult: 0.94, hours: "10:00–21:00" },
  TR: { brandCode: "MLBR", brandName: "Malabar Gold & Diamonds", boutiqueName: "Grand Bazaar Gold & Solitaire Vault", city: "Istanbul", authority: "Turkish State Mint Assay", taxPct: 20, deliveryFee: 26, mult: 0.91, hours: "09:30–19:30" },
  SA: { brandCode: "JYLK", brandName: "Joyalukkas", boutiqueName: "Riyadh Kingdom Gold & Diamonds", city: "Riyadh", authority: "SASO Precious Metals Lab", taxPct: 15, deliveryFee: 28, mult: 0.95, hours: "10:00–22:00" },
  LK: { brandCode: "RGLC", brandName: "GCC Royal Atelier", boutiqueName: "Colombo Ceylon Sapphire Exchange", city: "Colombo", authority: "NGJA Sri Lanka Gem Authority", taxPct: 15, deliveryFee: 26, mult: 0.91, hours: "10:00–19:00" },
  TH: { brandCode: "RGLC", brandName: "GCC Royal Atelier", boutiqueName: "Bangkok Silom Colored Stone Bourse", city: "Bangkok", authority: "GIT Thailand Gem Institute", taxPct: 7, deliveryFee: 26, mult: 0.93, hours: "10:00–20:00" },
};

const REGION_BOUTIQUE_DEFAULTS: Record<string, { authority: string; taxPct: number; deliveryFee: number; mult: number }> = {
  Europe: { authority: "EU Common Control Mark (Vienna Conv.)", taxPct: 19, deliveryFee: 38, mult: 0.99 },
  Asia: { authority: "APAC Assay & GIA/IGI Partner", taxPct: 10, deliveryFee: 28, mult: 0.94 },
  Africa: { authority: "Kimberley Process & Regional Assay", taxPct: 15, deliveryFee: 34, mult: 0.92 },
  "North America": { authority: "GIA / AGS Certified Assay", taxPct: 8.5, deliveryFee: 40, mult: 0.98 },
  "South America": { authority: "Regional Gemological Assay", taxPct: 16, deliveryFee: 36, mult: 0.94 },
  Oceania: { authority: "LBMA / Pacific Assay Partner", taxPct: 10, deliveryFee: 38, mult: 0.98 },
};

export const JEWELRY_BOUTIQUES: JewelryBoutique[] = COUNTRIES.map((c) => {
  const ov = FLAGSHIP_BOUTIQUES[c.code];
  if (ov) {
    return {
      boutiqueId: `${c.code}-JWL-01`,
      brandCode: ov.brandCode,
      brandName: ov.brandName,
      boutiqueName: ov.boutiqueName,
      city: ov.city,
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      hallmarkAuthority: ov.authority,
      taxPct: ov.taxPct,
      deliveryFeeUsd: ov.deliveryFee,
      priceMultiplier: ov.mult,
      openHours: ov.hours,
      isFlagship: true,
    };
  }
  const rd = REGION_BOUTIQUE_DEFAULTS[c.region] ?? REGION_BOUTIQUE_DEFAULTS.Europe;
  return {
    boutiqueId: `${c.code}-JWL-01`,
    brandCode: "RGLC",
    brandName: "GCC Royal Atelier",
    boutiqueName: `GCC Royal Atelier — ${c.name}`,
    city: c.name,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    hallmarkAuthority: rd.authority,
    taxPct: rd.taxPct,
    deliveryFeeUsd: rd.deliveryFee,
    priceMultiplier: rd.mult,
    openHours: "10:00–20:00",
    isFlagship: false,
  };
});

// Add additional flagship houses for India & UAE & US
const EXTRA_BOUTIQUES: JewelryBoutique[] = [
  { boutiqueId: "IN-KLYN-02", brandCode: "KLYN", brandName: "Kalyan Jewellers", boutiqueName: "Kalyan Heritage Palace — Kochi", city: "Kochi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", hallmarkAuthority: "BIS Hallmarking (HUID 916)", taxPct: 3, deliveryFeeUsd: 16, priceMultiplier: 0.94, openHours: "10:00–20:30", isFlagship: true },
  { boutiqueId: "IN-MLBR-03", brandCode: "MLBR", brandName: "Malabar Gold & Diamonds", boutiqueName: "Malabar Gold — Connaught Place", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", hallmarkAuthority: "BIS Hallmarking (HUID 916)", taxPct: 3, deliveryFeeUsd: 18, priceMultiplier: 0.94, openHours: "10:30–20:30", isFlagship: true },
  { boutiqueId: "IN-SNCO-04", brandCode: "SNCO", brandName: "Senco Gold & Diamonds", boutiqueName: "Senco Karigar Atelier — Kolkata", city: "Kolkata", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", hallmarkAuthority: "BIS Hallmarking (HUID 916)", taxPct: 3, deliveryFeeUsd: 16, priceMultiplier: 0.93, openHours: "10:30–20:00", isFlagship: true },
  { boutiqueId: "AE-JYLK-02", brandCode: "JYLK", brandName: "Joyalukkas", boutiqueName: "Joyalukkas Gold & Diamonds — Sharjah", city: "Sharjah", countryCode: "AE", countryName: "United Arab Emirates", region: "Asia", currency: "AED", hallmarkAuthority: "DMCC Dubai Central Lab", taxPct: 5, deliveryFeeUsd: 26, priceMultiplier: 0.95, openHours: "10:00–22:00", isFlagship: true },
  { boutiqueId: "US-HWST-02", brandCode: "HWST", brandName: "Harry Winston", boutiqueName: "Harry Winston Rodeo Drive Salon", city: "Beverly Hills", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", hallmarkAuthority: "GIA / FTC Precious Metal Mark", taxPct: 9.5, deliveryFeeUsd: 45, priceMultiplier: 1.0, openHours: "10:00–18:00", isFlagship: true },
];

export const ALL_JEWELRY_BOUTIQUES: JewelryBoutique[] = [...JEWELRY_BOUTIQUES, ...EXTRA_BOUTIQUES];

export const JEWELRY_BOUTIQUE_BY_ID: Record<string, JewelryBoutique> = Object.fromEntries(
  ALL_JEWELRY_BOUTIQUES.map((b) => [b.boutiqueId, b]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteJewelryOrder(input: {
  boutiqueId: string;
  metalOption: MetalOptionId;
  fulfillmentMode: JewelryFulfillmentMode;
  items: JewelryLineInput[];
  addons?: JewelryAddonLineInput[];
  coinUsd?: number;
}) {
  const boutique = JEWELRY_BOUTIQUE_BY_ID[input.boutiqueId];
  if (!boutique) return null;

  const metal = METAL_OPTION_BY_ID[input.metalOption] ?? METAL_OPTION_BY_ID.standard;

  const lineItems: {
    sku: string;
    name: string;
    brandName: string;
    purity: string;
    certBody: string;
    weightGrams: number;
    quantity: number;
    unitPriceUsd: number;
    makingFeeUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.items) {
    const item = JEWELRY_ITEM_BY_SKU[line.sku];
    if (!item) continue;
    const qty = Math.min(20, Math.max(1, Math.floor(line.quantity)));
    const unitPriceUsd = round2(item.basePriceUsd * metal.priceMultiplier * boutique.priceMultiplier);
    const makingFeeUsd = round2(((unitPriceUsd * item.makingChargePct) / 100) * qty);
    lineItems.push({
      sku: item.sku,
      name: item.name,
      brandName: item.brandName,
      purity: metal.id === "standard" ? item.purity : metal.label,
      certBody: item.certBody,
      weightGrams: round2(item.weightGrams * qty),
      quantity: qty,
      unitPriceUsd,
      makingFeeUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  if (lineItems.length === 0) return null;

  const subtotalUsd = round2(lineItems.reduce((s, l) => s + l.lineTotalUsd, 0));
  const makingFeeUsd = round2(lineItems.reduce((s, l) => s + l.makingFeeUsd, 0));
  const itemCount = lineItems.reduce((s, l) => s + l.quantity, 0);
  const totalWeightG = round2(lineItems.reduce((s, l) => s + l.weightGrams, 0));

  const addonLines: {
    sku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.addons ?? []) {
    const addon = JEWELRY_ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const qty = addon.perItem ? itemCount : Math.min(5, Math.max(1, Math.floor(line.quantity)));
    const unitPriceUsd = round2(addon.basePriceUsd * boutique.priceMultiplier);
    addonLines.push({
      sku: addon.sku,
      name: addon.name,
      unitLabel: addon.unitLabel,
      quantity: qty,
      unitPriceUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  const addonsSubtotalUsd = round2(addonLines.reduce((s, a) => s + a.lineTotalUsd, 0));
  const shippingFeeUsd =
    input.fulfillmentMode === "insured_delivery"
      ? round2(boutique.deliveryFeeUsd)
      : input.fulfillmentMode === "vault_custody"
        ? 15
        : 0;

  const taxableBase = subtotalUsd + makingFeeUsd + addonsSubtotalUsd + shippingFeeUsd;
  const taxPct = boutique.taxPct;
  const taxUsd = round2((taxableBase * taxPct) / 100);
  const totalUsd = round2(taxableBase + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    boutique,
    metal,
    fulfillmentMode: input.fulfillmentMode,
    items: lineItems,
    itemCount,
    totalWeightG,
    addons: addonLines,
    subtotalUsd,
    makingFeeUsd,
    addonsSubtotalUsd,
    shippingFeeUsd,
    taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
