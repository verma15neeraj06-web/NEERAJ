// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country International Grocery Store Catalog
//
// Covers every single one of the 195 countries in the GCC scheme with authentic
// flagship supermarket chains, regional hypermarkets, local express stores,
// realistic purchasing-power price multipliers, VAT/sales tax rates, and a
// unified international product catalog settled directly in GCC.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type GroceryFulfilmentMode = "express_delivery" | "scheduled_delivery" | "store_pickup";

export type GroceryCategoryId =
  | "fresh_produce"
  | "dairy_eggs"
  | "pantry_grains"
  | "bakery"
  | "meat_seafood"
  | "beverages"
  | "household"
  | "personal_care";

export interface GroceryFulfilmentSpec {
  id: GroceryFulfilmentMode;
  label: string;
  etaLabel: string;
  baseFeeUsd: number;
  description: string;
}

export interface GroceryCategory {
  id: GroceryCategoryId;
  label: string;
}

export interface GroceryProduct {
  sku: string;
  name: string;
  category: GroceryCategoryId;
  unitLabel: string;
  basePriceUsd: number;
  originNote: string;
  inStock: boolean;
}

export interface GroceryChain {
  code: string;
  name: string;
  hqCountry: string;
  regions: string[];
  format: string;
}

export interface GroceryStore {
  storeId: string;
  chainCode: string;
  chainName: string;
  storeName: string;
  city: string;
  district: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  priceMultiplier: number;
  taxPct: number;
  expressEtaMin: number;
  openHours: string;
  supportsDelivery: boolean;
  supportsPickup: boolean;
  isOrganicCertified: boolean;
}

export const GROCERY_FULFILMENT_MODES: GroceryFulfilmentSpec[] = [
  {
    id: "express_delivery",
    label: "Express Home Delivery",
    etaLabel: "25–45 min",
    baseFeeUsd: 2.9,
    description: "Temperature-controlled rider dispatch straight to your doorstep.",
  },
  {
    id: "scheduled_delivery",
    label: "Scheduled Time Slot",
    etaLabel: "Same-day / Next-day",
    baseFeeUsd: 1.2,
    description: "Choose a convenient 2-hour delivery window with fresh packing.",
  },
  {
    id: "store_pickup",
    label: "Click & Collect Pickup",
    etaLabel: "Ready in 15 min",
    baseFeeUsd: 0,
    description: "Zero delivery fee — collect packed bags using your pickup OTP.",
  },
];

export const GROCERY_FULFILMENT_BY_ID: Record<GroceryFulfilmentMode, GroceryFulfilmentSpec> =
  Object.fromEntries(GROCERY_FULFILMENT_MODES.map((m) => [m.id, m])) as Record<
    GroceryFulfilmentMode,
    GroceryFulfilmentSpec
  >;

export const GROCERY_CATEGORIES: GroceryCategory[] = [
  { id: "fresh_produce", label: "Fresh Produce" },
  { id: "dairy_eggs", label: "Dairy & Eggs" },
  { id: "pantry_grains", label: "Pantry & Grains" },
  { id: "bakery", label: "Bakery" },
  { id: "meat_seafood", label: "Protein & Seafood" },
  { id: "beverages", label: "Beverages" },
  { id: "household", label: "Household" },
  { id: "personal_care", label: "Personal Care" },
];

export const GROCERY_PRODUCTS: GroceryProduct[] = [
  // Fresh Produce
  { sku: "GRC-PRD-01", name: "Organic Red Apples", category: "fresh_produce", unitLabel: "1 kg bag", basePriceUsd: 3.4, originNote: "Orchard grade", inStock: true },
  { sku: "GRC-PRD-02", name: "Vine-Ripened Tomatoes", category: "fresh_produce", unitLabel: "1 kg", basePriceUsd: 2.6, originNote: "Local farm", inStock: true },
  { sku: "GRC-PRD-03", name: "Fresh Cavendish Bananas", category: "fresh_produce", unitLabel: "1 bunch (~1 kg)", basePriceUsd: 1.8, originNote: "Daily harvest", inStock: true },
  { sku: "GRC-PRD-04", name: "Baby Spinach Leaves", category: "fresh_produce", unitLabel: "250 g pack", basePriceUsd: 2.4, originNote: "Triple washed", inStock: true },
  { sku: "GRC-PRD-05", name: "Hass Avocados", category: "fresh_produce", unitLabel: "2 pack", basePriceUsd: 3.1, originNote: "Ready to eat", inStock: true },

  // Dairy & Eggs
  { sku: "GRC-DAI-01", name: "Fresh Whole Milk", category: "dairy_eggs", unitLabel: "1 L carton", basePriceUsd: 1.65, originNote: "Pasteurized", inStock: true },
  { sku: "GRC-DAI-02", name: "Free-Range Brown Eggs", category: "dairy_eggs", unitLabel: "12 eggs", basePriceUsd: 3.9, originNote: "Certified humane", inStock: true },
  { sku: "GRC-DAI-03", name: "Greek Strained Yogurt", category: "dairy_eggs", unitLabel: "500 g tub", basePriceUsd: 3.2, originNote: "High protein", inStock: true },
  { sku: "GRC-DAI-04", name: "Salted Cultured Butter", category: "dairy_eggs", unitLabel: "250 g block", basePriceUsd: 3.5, originNote: "Grass-fed", inStock: true },

  // Pantry & Grains
  { sku: "GRC-PAN-01", name: "Aged Basmati Rice", category: "pantry_grains", unitLabel: "5 kg sack", basePriceUsd: 9.8, originNote: "Long grain", inStock: true },
  { sku: "GRC-PAN-02", name: "Whole Wheat Flour (Atta)", category: "pantry_grains", unitLabel: "2 kg bag", basePriceUsd: 2.9, originNote: "Stone milled", inStock: true },
  { sku: "GRC-PAN-03", name: "Extra Virgin Olive Oil", category: "pantry_grains", unitLabel: "1 L bottle", basePriceUsd: 11.4, originNote: "Cold pressed", inStock: true },
  { sku: "GRC-PAN-04", name: "Durum Wheat Penne Pasta", category: "pantry_grains", unitLabel: "500 g pack", basePriceUsd: 1.9, originNote: "Bronze-die cut", inStock: true },
  { sku: "GRC-PAN-05", name: "Raw Wildflower Honey", category: "pantry_grains", unitLabel: "500 g jar", basePriceUsd: 6.5, originNote: "Unfiltered", inStock: true },

  // Bakery
  { sku: "GRC-BAK-01", name: "Artisan Sourdough Loaf", category: "bakery", unitLabel: "600 g loaf", basePriceUsd: 4.1, originNote: "Baked today", inStock: true },
  { sku: "GRC-BAK-02", name: "Multigrain Sandwich Bread", category: "bakery", unitLabel: "450 g loaf", basePriceUsd: 2.4, originNote: "Whole grain", inStock: true },
  { sku: "GRC-BAK-03", name: "All-Butter Croissants", category: "bakery", unitLabel: "4 pack", basePriceUsd: 4.3, originNote: "Fresh oven", inStock: true },

  // Protein & Seafood
  { sku: "GRC-PRO-01", name: "Free-Range Chicken Breast", category: "meat_seafood", unitLabel: "1 kg pack", basePriceUsd: 7.4, originNote: "Antibiotic-free", inStock: true },
  { sku: "GRC-PRO-02", name: "Atlantic Salmon Fillet", category: "meat_seafood", unitLabel: "500 g pack", basePriceUsd: 10.9, originNote: "Chilled fresh", inStock: true },
  { sku: "GRC-PRO-03", name: "Split Red Lentils (Masoor)", category: "meat_seafood", unitLabel: "1 kg bag", basePriceUsd: 2.6, originNote: "Plant protein", inStock: true },

  // Beverages
  { sku: "GRC-BEV-01", name: "Arabica Whole Coffee Beans", category: "beverages", unitLabel: "500 g bag", basePriceUsd: 9.2, originNote: "Medium roast", inStock: true },
  { sku: "GRC-BEV-02", name: "Green Tea Bags", category: "beverages", unitLabel: "50 tea bags", basePriceUsd: 4.4, originNote: "Antioxidant rich", inStock: true },
  { sku: "GRC-BEV-03", name: "Natural Mineral Water", category: "beverages", unitLabel: "6 × 1 L case", basePriceUsd: 4.8, originNote: "BPA-free", inStock: true },
  { sku: "GRC-BEV-04", name: "Cold-Pressed Orange Juice", category: "beverages", unitLabel: "1 L bottle", basePriceUsd: 3.7, originNote: "No added sugar", inStock: true },

  // Household
  { sku: "GRC-HOU-01", name: "Liquid Laundry Detergent", category: "household", unitLabel: "2 L bottle", basePriceUsd: 8.6, originNote: "40 loads", inStock: true },
  { sku: "GRC-HOU-02", name: "Plant-Based Dish Liquid", category: "household", unitLabel: "750 ml", basePriceUsd: 3.4, originNote: "Biodegradable", inStock: true },
  { sku: "GRC-HOU-03", name: "Bamboo Kitchen Towels", category: "household", unitLabel: "6 rolls", basePriceUsd: 6.2, originNote: "Eco certified", inStock: true },

  // Personal Care
  { sku: "GRC-PER-01", name: "Botanical Hand Wash", category: "personal_care", unitLabel: "500 ml pump", basePriceUsd: 3.9, originNote: "Sensitive skin", inStock: true },
  { sku: "GRC-PER-02", name: "Fluoride Toothpaste", category: "personal_care", unitLabel: "150 g tube", basePriceUsd: 2.8, originNote: "Dentist grade", inStock: true },
  { sku: "GRC-PER-03", name: "Ultra-Soft Baby Diapers", category: "personal_care", unitLabel: "48 pack", basePriceUsd: 13.5, originNote: "Dermatologist tested", inStock: true },
];

export const GROCERY_PRODUCT_BY_SKU: Record<string, GroceryProduct> = Object.fromEntries(
  GROCERY_PRODUCTS.map((p) => [p.sku, p]),
);

export const GROCERY_CHAINS: GroceryChain[] = [
  { code: "WMT", name: "Walmart Supercenter", hqCountry: "US", regions: ["North America"], format: "Hypermarket & Express" },
  { code: "COST", name: "Costco Wholesale", hqCountry: "US", regions: ["North America", "Europe", "Asia", "Oceania"], format: "Warehouse Club" },
  { code: "WFM", name: "Whole Foods Market", hqCountry: "US", regions: ["North America", "Europe"], format: "Organic Grocer" },
  { code: "KRO", name: "Kroger Marketplace", hqCountry: "US", regions: ["North America"], format: "Supermarket" },
  { code: "LOB", name: "Loblaw Superstore", hqCountry: "CA", regions: ["North America"], format: "Supermarket" },
  { code: "SOR", name: "Soriana Híper", hqCountry: "MX", regions: ["North America"], format: "Hypermarket" },
  { code: "CAR", name: "Carrefour Hypermarket", hqCountry: "FR", regions: ["Europe", "Asia", "Africa", "South America"], format: "Global Hypermarket" },
  { code: "LIDL", name: "Lidl", hqCountry: "DE", regions: ["Europe", "North America"], format: "Smart Discount Grocer" },
  { code: "ALDI", name: "ALDI", hqCountry: "DE", regions: ["Europe", "North America", "Oceania"], format: "Discount Supermarket" },
  { code: "TES", name: "Tesco Extra", hqCountry: "GB", regions: ["Europe"], format: "Hypermarket & Express" },
  { code: "SAI", name: "Sainsbury's", hqCountry: "GB", regions: ["Europe"], format: "Supermarket" },
  { code: "REWE", name: "REWE", hqCountry: "DE", regions: ["Europe"], format: "Supermarket" },
  { code: "EDE", name: "Edeka", hqCountry: "DE", regions: ["Europe"], format: "Full-Line Supermarket" },
  { code: "MER", name: "Mercadona", hqCountry: "ES", regions: ["Europe"], format: "Supermarket" },
  { code: "ESS", name: "Esselunga", hqCountry: "IT", regions: ["Europe"], format: "Superstore" },
  { code: "AH", name: "Albert Heijn", hqCountry: "NL", regions: ["Europe"], format: "Supermarket" },
  { code: "BIE", name: "Biedronka", hqCountry: "PL", regions: ["Europe"], format: "Discount Supermarket" },
  { code: "MIG", name: "Migros", hqCountry: "CH", regions: ["Europe"], format: "Cooperative Supermarket" },
  { code: "ICA", name: "ICA Maxi", hqCountry: "SE", regions: ["Europe"], format: "Hypermarket" },
  { code: "MAG", name: "Magnit", hqCountry: "RU", regions: ["Europe"], format: "Hypermarket & Express" },
  { code: "RSB", name: "Reliance Smart Bazaar", hqCountry: "IN", regions: ["Asia"], format: "Hypermarket & Quick Grocery" },
  { code: "DMART", name: "DMart Avenue Supermarts", hqCountry: "IN", regions: ["Asia"], format: "Value Hypermarket" },
  { code: "BB", name: "BigBasket Now", hqCountry: "IN", regions: ["Asia"], format: "Express Dark Store" },
  { code: "LULU", name: "LuLu Hypermarket", hqCountry: "AE", regions: ["Asia"], format: "International Hypermarket" },
  { code: "PANDA", name: "Panda Retail", hqCountry: "SA", regions: ["Asia"], format: "Hypermarket" },
  { code: "AEON", name: "AEON Supermarket", hqCountry: "JP", regions: ["Asia"], format: "Hypermarket & Mall" },
  { code: "HEMA", name: "Freshippo (Hema)", hqCountry: "CN", regions: ["Asia"], format: "Fresh & Digital Grocer" },
  { code: "EMART", name: "Emart", hqCountry: "KR", regions: ["Asia"], format: "Hypermarket" },
  { code: "FPR", name: "NTUC FairPrice", hqCountry: "SG", regions: ["Asia"], format: "Cooperative Supermarket" },
  { code: "LOT", name: "Lotus's", hqCountry: "TH", regions: ["Asia"], format: "Hypermarket" },
  { code: "SM", name: "SM Supermarket", hqCountry: "PH", regions: ["Asia"], format: "Supermarket" },
  { code: "SHW", name: "Shwapno", hqCountry: "BD", regions: ["Asia"], format: "Supermarket Chain" },
  { code: "IMT", name: "Imtiaz Super Market", hqCountry: "PK", regions: ["Asia"], format: "Hypermarket" },
  { code: "SHO", name: "Shoprite", hqCountry: "ZA", regions: ["Africa"], format: "Pan-African Supermarket" },
  { code: "CHK", name: "Checkers Sixty60", hqCountry: "ZA", regions: ["Africa"], format: "Supermarket & 60m Delivery" },
  { code: "NAI", name: "Naivas Supermarket", hqCountry: "KE", regions: ["Africa"], format: "Supermarket" },
  { code: "MRJ", name: "Marjane Market", hqCountry: "MA", regions: ["Africa"], format: "Hypermarket" },
  { code: "PDA", name: "Pão de Açúcar", hqCountry: "BR", regions: ["South America"], format: "Supermarket" },
  { code: "JUM", name: "Jumbo Supermercados", hqCountry: "CL", regions: ["South America"], format: "Hypermarket" },
  { code: "EXI", name: "Grupo Éxito", hqCountry: "CO", regions: ["South America"], format: "Hypermarket" },
  { code: "WOW", name: "Woolworths", hqCountry: "AU", regions: ["Oceania"], format: "Supermarket" },
  { code: "COL", name: "Coles", hqCountry: "AU", regions: ["Oceania"], format: "Supermarket" },
  { code: "PNS", name: "PAK'nSAVE", hqCountry: "NZ", regions: ["Oceania"], format: "Warehouse Supermarket" },
];

/** Authentic flagship store details per country (capital/major hub & leading local chain). */
const COUNTRY_FLAGSHIPS: Record<
  string,
  { chainCode: string; chainName: string; storeName: string; city: string; district: string; mult: number; tax: number; eta: number; organic?: boolean }
> = {
  IN: { chainCode: "RSB", chainName: "Reliance Smart Bazaar", storeName: "Smart Bazaar Connaught Place", city: "New Delhi", district: "Connaught Place", mult: 0.42, tax: 5, eta: 25, organic: true },
  US: { chainCode: "WMT", chainName: "Walmart Supercenter", storeName: "Walmart Supercenter Midtown", city: "New York", district: "Manhattan / Queens", mult: 1.05, tax: 8.5, eta: 30, organic: true },
  GB: { chainCode: "TES", chainName: "Tesco Extra", storeName: "Tesco Extra Kensington", city: "London", district: "Westminster / Kensington", mult: 0.96, tax: 5, eta: 28, organic: true },
  CA: { chainCode: "LOB", chainName: "Loblaw Superstore", storeName: "Real Canadian Superstore Downtown", city: "Toronto", district: "Harbourfront", mult: 0.98, tax: 5, eta: 32, organic: true },
  AU: { chainCode: "WOW", chainName: "Woolworths", storeName: "Woolworths Metro George St", city: "Sydney", district: "CBD", mult: 1.02, tax: 10, eta: 30, organic: true },
  NZ: { chainCode: "PNS", chainName: "PAK'nSAVE", storeName: "PAK'nSAVE Sylvia Park", city: "Auckland", district: "Mount Wellington", mult: 0.97, tax: 15, eta: 34 },
  DE: { chainCode: "REWE", chainName: "REWE", storeName: "REWE Center Alexanderplatz", city: "Berlin", district: "Mitte", mult: 0.92, tax: 7, eta: 26, organic: true },
  FR: { chainCode: "CAR", chainName: "Carrefour Hypermarket", storeName: "Carrefour Market Rivoli", city: "Paris", district: "1er Arrondissement", mult: 0.95, tax: 5.5, eta: 28, organic: true },
  ES: { chainCode: "MER", chainName: "Mercadona", storeName: "Mercadona Gran Vía", city: "Madrid", district: "Centro", mult: 0.84, tax: 4, eta: 25 },
  IT: { chainCode: "ESS", chainName: "Esselunga", storeName: "Esselunga Porta Nuova", city: "Milan", district: "Porta Nuova", mult: 0.89, tax: 4, eta: 28, organic: true },
  NL: { chainCode: "AH", chainName: "Albert Heijn", storeName: "Albert Heijn XL Dam Square", city: "Amsterdam", district: "Centrum", mult: 0.94, tax: 9, eta: 24, organic: true },
  CH: { chainCode: "MIG", chainName: "Migros", storeName: "Migros Limmatquai", city: "Zurich", district: "Altstadt", mult: 1.38, tax: 2.6, eta: 28, organic: true },
  SE: { chainCode: "ICA", chainName: "ICA Maxi", storeName: "ICA Maxi Lindhagen", city: "Stockholm", district: "Kungsholmen", mult: 1.06, tax: 12, eta: 30, organic: true },
  PL: { chainCode: "BIE", chainName: "Biedronka", storeName: "Biedronka Centrum", city: "Warsaw", district: "Śródmieście", mult: 0.62, tax: 5, eta: 26 },
  RU: { chainCode: "MAG", chainName: "Magnit", storeName: "Magnit Extra Tverskaya", city: "Moscow", district: "Central", mult: 0.56, tax: 10, eta: 35 },
  AE: { chainCode: "LULU", chainName: "LuLu Hypermarket", storeName: "LuLu Hypermarket Al Barsha", city: "Dubai", district: "Al Barsha", mult: 0.88, tax: 5, eta: 25, organic: true },
  SA: { chainCode: "PANDA", chainName: "Panda Retail", storeName: "HyperPanda Olaya", city: "Riyadh", district: "Al Olaya", mult: 0.82, tax: 15, eta: 30 },
  QA: { chainCode: "CAR", chainName: "Carrefour Hypermarket", storeName: "Carrefour City Center Doha", city: "Doha", district: "West Bay", mult: 0.9, tax: 0, eta: 28 },
  KW: { chainCode: "LULU", chainName: "LuLu Hypermarket", storeName: "LuLu Al Rai Flagship", city: "Kuwait City", district: "Al Rai", mult: 0.86, tax: 0, eta: 30 },
  OM: { chainCode: "LULU", chainName: "LuLu Hypermarket", storeName: "LuLu Bausher", city: "Muscat", district: "Bausher", mult: 0.78, tax: 5, eta: 32 },
  BH: { chainCode: "LULU", chainName: "LuLu Hypermarket", storeName: "LuLu Dana Mall", city: "Manama", district: "Sanabis", mult: 0.8, tax: 10, eta: 28 },
  JP: { chainCode: "AEON", chainName: "AEON Supermarket", storeName: "AEON Style Shinjuku", city: "Tokyo", district: "Shinjuku", mult: 0.91, tax: 8, eta: 28, organic: true },
  CN: { chainCode: "HEMA", chainName: "Freshippo (Hema)", storeName: "Freshippo Pudong Flagship", city: "Shanghai", district: "Pudong", mult: 0.64, tax: 9, eta: 22, organic: true },
  KR: { chainCode: "EMART", chainName: "Emart", storeName: "Emart Yongsan", city: "Seoul", district: "Yongsan-gu", mult: 0.88, tax: 10, eta: 26 },
  SG: { chainCode: "FPR", chainName: "NTUC FairPrice", storeName: "FairPrice Finest Marina Bay", city: "Singapore", district: "Marina Bay", mult: 0.96, tax: 9, eta: 24, organic: true },
  TH: { chainCode: "LOT", chainName: "Lotus's", storeName: "Lotus's Rama 1", city: "Bangkok", district: "Pathum Wan", mult: 0.58, tax: 7, eta: 28 },
  PH: { chainCode: "SM", chainName: "SM Supermarket", storeName: "SM Mall of Asia Market", city: "Manila", district: "Pasay", mult: 0.54, tax: 12, eta: 32 },
  BD: { chainCode: "SHW", chainName: "Shwapno", storeName: "Shwapno Gulshan 2", city: "Dhaka", district: "Gulshan", mult: 0.4, tax: 5, eta: 30 },
  PK: { chainCode: "IMT", chainName: "Imtiaz Super Market", storeName: "Imtiaz Clifton", city: "Karachi", district: "Clifton", mult: 0.36, tax: 10, eta: 32 },
  MY: { chainCode: "LOT", chainName: "Lotus's", storeName: "Lotus's KL Sentral", city: "Kuala Lumpur", district: "Brickfields", mult: 0.56, tax: 6, eta: 28 },
  ID: { chainCode: "CAR", chainName: "Transmart Carrefour", storeName: "Transmart Central Park", city: "Jakarta", district: "West Jakarta", mult: 0.52, tax: 11, eta: 30 },
  VN: { chainCode: "WIN", chainName: "WinMart", storeName: "WinMart Royal City", city: "Hanoi", district: "Thanh Xuân", mult: 0.48, tax: 8, eta: 26 },
  TR: { chainCode: "MIGTR", chainName: "Migros Türkiye", storeName: "5M Migros Beyoğlu", city: "Istanbul", district: "Beyoğlu", mult: 0.58, tax: 1, eta: 28 },
  IL: { chainCode: "SHF", chainName: "Shufersal", storeName: "Shufersal Deal Azrieli", city: "Tel Aviv", district: "Sarona", mult: 1.12, tax: 17, eta: 28 },
  ZA: { chainCode: "CHK", chainName: "Checkers Sixty60", storeName: "Checkers Sandton City", city: "Johannesburg", district: "Sandton", mult: 0.56, tax: 15, eta: 30, organic: true },
  KE: { chainCode: "NAI", chainName: "Naivas Supermarket", storeName: "Naivas Westlands", city: "Nairobi", district: "Westlands", mult: 0.5, tax: 16, eta: 30 },
  NG: { chainCode: "SHO", chainName: "Shoprite", storeName: "Shoprite Victoria Island", city: "Lagos", district: "Victoria Island", mult: 0.48, tax: 7.5, eta: 35 },
  EG: { chainCode: "CAR", chainName: "Carrefour Egypt", storeName: "Carrefour Maadi City Centre", city: "Cairo", district: "Maadi", mult: 0.42, tax: 14, eta: 30 },
  MA: { chainCode: "MRJ", chainName: "Marjane Market", storeName: "Marjane Hay Riad", city: "Rabat", district: "Hay Riad", mult: 0.56, tax: 20, eta: 32 },
  BR: { chainCode: "PDA", chainName: "Pão de Açúcar", storeName: "Pão de Açúcar Jardins", city: "São Paulo", district: "Jardins", mult: 0.62, tax: 12, eta: 30, organic: true },
  MX: { chainCode: "SOR", chainName: "Soriana Híper", storeName: "Soriana Polanco", city: "Mexico City", district: "Polanco", mult: 0.64, tax: 0, eta: 30 },
  AR: { chainCode: "CAR", chainName: "Carrefour Argentina", storeName: "Carrefour Palermo", city: "Buenos Aires", district: "Palermo", mult: 0.54, tax: 21, eta: 32 },
  CO: { chainCode: "EXI", chainName: "Grupo Éxito", storeName: "Éxito Country", city: "Bogotá", district: "Usaquén", mult: 0.52, tax: 5, eta: 30 },
  CL: { chainCode: "JUM", chainName: "Jumbo Supermercados", storeName: "Jumbo Costanera Center", city: "Santiago", district: "Providencia", mult: 0.72, tax: 19, eta: 28 },
  PE: { chainCode: "PLV", chainName: "Plaza Vea", storeName: "Plaza Vea Miraflores", city: "Lima", district: "Miraflores", mult: 0.58, tax: 18, eta: 30 },
  BT: { chainCode: "GCC", chainName: "Thimphu Central Mart", storeName: "Tashi & Central Fresh Mart", city: "Thimphu", district: "Norzin Lam", mult: 0.46, tax: 0, eta: 35 },
  MV: { chainCode: "GCC", chainName: "Malé Harbor Market", storeName: "STO Supermart Malé", city: "Malé", district: "Henveiru", mult: 0.74, tax: 8, eta: 25 },
  NP: { chainCode: "BBSM", chainName: "Bhat-Bhateni", storeName: "Bhat-Bhateni Maharajgunj", city: "Kathmandu", district: "Maharajgunj", mult: 0.41, tax: 13, eta: 32 },
  LK: { chainCode: "KEE", chainName: "Keells Super", storeName: "Keells Crescat Boulevard", city: "Colombo", district: "Colombo 03", mult: 0.49, tax: 18, eta: 28 },
  FJ: { chainCode: "MAX", chainName: "MaxVal-u", storeName: "MaxVal-u Suva Central", city: "Suva", district: "CBD", mult: 0.68, tax: 15, eta: 35 },
  IS: { chainCode: "BON", chainName: "Bónus", storeName: "Bónus Laugavegur", city: "Reykjavik", district: "Miðborg", mult: 1.24, tax: 11, eta: 32 },
  NO: { chainCode: "MENY", chainName: "MENY", storeName: "MENY Ringnes Park", city: "Oslo", district: "Grünerløkka", mult: 1.28, tax: 15, eta: 28, organic: true },
  DK: { chainCode: "NET", chainName: "Netto", storeName: "Netto Østerbro", city: "Copenhagen", district: "Østerbro", mult: 1.08, tax: 25, eta: 26 },
  FI: { chainCode: "KES", chainName: "K-Citymarket", storeName: "K-Citymarket Ruoholahti", city: "Helsinki", district: "Ruoholahti", mult: 1.04, tax: 14, eta: 28, organic: true },
  IE: { chainCode: "DUN", chainName: "Dunnes Stores", storeName: "Dunnes Cornelscourt", city: "Dublin", district: "South Dublin", mult: 0.99, tax: 0, eta: 30, organic: true },
  AT: { chainCode: "BIL", chainName: "BILLA Plus", storeName: "BILLA Plus Stephansplatz", city: "Vienna", district: "Innere Stadt", mult: 0.95, tax: 10, eta: 26, organic: true },
  BE: { chainCode: "DEL", chainName: "Delhaize", storeName: "Delhaize Ixelles", city: "Brussels", district: "Ixelles", mult: 0.94, tax: 6, eta: 27, organic: true },
  PT: { chainCode: "CON", chainName: "Continente", storeName: "Continente Colombo", city: "Lisbon", district: "Carnide", mult: 0.78, tax: 6, eta: 28 },
  GR: { chainCode: "SKL", chainName: "Sklavenitis", storeName: "Sklavenitis Syntagma", city: "Athens", district: "Syntagma", mult: 0.76, tax: 13, eta: 30 },
};

/** Region-level defaults for countries not listed individually in COUNTRY_FLAGSHIPS. */
const REGION_DEFAULTS: Record<string, { chainCode: string; chainName: string; mult: number; tax: number; eta: number }> = {
  Africa: { chainCode: "SHO", chainName: "GCC Partner Supermarket", mult: 0.52, tax: 12, eta: 35 },
  Asia: { chainCode: "LULU", chainName: "GCC Regional Hypermarket", mult: 0.56, tax: 8, eta: 32 },
  Europe: { chainCode: "CAR", chainName: "Carrefour Express Partner", mult: 0.86, tax: 8, eta: 28 },
  "North America": { chainCode: "WMT", chainName: "GCC Supercenter Partner", mult: 0.88, tax: 7, eta: 30 },
  "South America": { chainCode: "EXI", chainName: "GCC Fresh Market", mult: 0.58, tax: 12, eta: 32 },
  Oceania: { chainCode: "WOW", chainName: "GCC Island Market", mult: 0.82, tax: 10, eta: 35 },
};

/** Additional secondary stores for top international consumer hubs. */
const EXTRA_STORES: GroceryStore[] = [
  {
    storeId: "IN-MUM-DMART-02",
    chainCode: "DMART",
    chainName: "DMart Avenue Supermarts",
    storeName: "DMart Powai Hypermarket",
    city: "Mumbai",
    district: "Powai / Hiranandani",
    countryCode: "IN",
    countryName: "India",
    region: "Asia",
    currency: "INR",
    priceMultiplier: 0.4,
    taxPct: 5,
    expressEtaMin: 28,
    openHours: "07:00 – 23:00",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: false,
  },
  {
    storeId: "IN-BLR-BB-03",
    chainCode: "BB",
    chainName: "BigBasket Now",
    storeName: "BigBasket Now Indiranagar",
    city: "Bengaluru",
    district: "Indiranagar",
    countryCode: "IN",
    countryName: "India",
    region: "Asia",
    currency: "INR",
    priceMultiplier: 0.44,
    taxPct: 5,
    expressEtaMin: 18,
    openHours: "24 Hours",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: true,
  },
  {
    storeId: "US-SFO-WFM-02",
    chainCode: "WFM",
    chainName: "Whole Foods Market",
    storeName: "Whole Foods SoMa Market",
    city: "San Francisco",
    district: "SoMa",
    countryCode: "US",
    countryName: "United States",
    region: "North America",
    currency: "USD",
    priceMultiplier: 1.24,
    taxPct: 8.6,
    expressEtaMin: 25,
    openHours: "07:00 – 22:00",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: true,
  },
  {
    storeId: "GB-LON-SAI-02",
    chainCode: "SAI",
    chainName: "Sainsbury's",
    storeName: "Sainsbury's Holborn Central",
    city: "London",
    district: "Holborn",
    countryCode: "GB",
    countryName: "United Kingdom",
    region: "Europe",
    currency: "GBP",
    priceMultiplier: 0.99,
    taxPct: 5,
    expressEtaMin: 25,
    openHours: "07:00 – 23:00",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: true,
  },
  {
    storeId: "AE-DXB-CAR-02",
    chainCode: "CAR",
    chainName: "Carrefour Hypermarket",
    storeName: "Carrefour Mall of the Emirates",
    city: "Dubai",
    district: "Sheikh Zayed Rd",
    countryCode: "AE",
    countryName: "United Arab Emirates",
    region: "Asia",
    currency: "AED",
    priceMultiplier: 0.9,
    taxPct: 5,
    expressEtaMin: 24,
    openHours: "08:00 – 00:00",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: true,
  },
  {
    storeId: "DE-MUC-LIDL-02",
    chainCode: "LIDL",
    chainName: "Lidl",
    storeName: "Lidl Hauptbahnhof",
    city: "Munich",
    district: "Maxvorstadt",
    countryCode: "DE",
    countryName: "Germany",
    region: "Europe",
    currency: "EUR",
    priceMultiplier: 0.85,
    taxPct: 7,
    expressEtaMin: 24,
    openHours: "07:00 – 21:00",
    supportsDelivery: true,
    supportsPickup: true,
    isOrganicCertified: false,
  },
];

/**
 * Complete global registry containing at least one active grocery store in
 * every single one of the 195 countries plus flagship multi-city branches.
 */
export const GROCERY_STORES: GroceryStore[] = [
  ...COUNTRIES.map((c): GroceryStore => {
    const f = COUNTRY_FLAGSHIPS[c.code];
    if (f) {
      return {
        storeId: `${c.code}-${f.chainCode}-01`,
        chainCode: f.chainCode,
        chainName: f.chainName,
        storeName: f.storeName,
        city: f.city,
        district: f.district,
        countryCode: c.code,
        countryName: c.name,
        region: c.region,
        currency: c.currency,
        priceMultiplier: f.mult,
        taxPct: f.tax,
        expressEtaMin: f.eta,
        openHours: "07:00 – 23:00",
        supportsDelivery: true,
        supportsPickup: true,
        isOrganicCertified: Boolean(f.organic),
      };
    }
    const def = REGION_DEFAULTS[c.region] ?? REGION_DEFAULTS.Asia;
    return {
      storeId: `${c.code}-GCC-01`,
      chainCode: def.chainCode,
      chainName: def.chainName,
      storeName: `${c.name} Central Supermarket`,
      city: `${c.name} Central`,
      district: "Main Commercial District",
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      priceMultiplier: def.mult,
      taxPct: def.tax,
      expressEtaMin: def.eta,
      openHours: "07:30 – 22:30",
      supportsDelivery: true,
      supportsPickup: true,
      isOrganicCertified: false,
    };
  }),
  ...EXTRA_STORES,
];

export const GROCERY_STORE_BY_ID: Record<string, GroceryStore> = Object.fromEntries(
  GROCERY_STORES.map((s) => [s.storeId, s]),
);

export interface GroceryCartLineInput {
  sku: string;
  quantity: number;
}

export interface PricedGroceryLine {
  sku: string;
  name: string;
  category: GroceryCategoryId;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
}

export interface GroceryOrderQuote {
  store: GroceryStore;
  fulfilmentMode: GroceryFulfilmentMode;
  fulfilmentLabel: string;
  items: PricedGroceryLine[];
  itemCount: number;
  subtotalUsd: number;
  deliveryFeeUsd: number;
  taxUsd: number;
  totalUsd: number;
  totalGcc: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

export function unitPriceForStoreUsd(product: GroceryProduct, store: GroceryStore): number {
  return r2(Math.max(0.25, product.basePriceUsd * store.priceMultiplier));
}

export function quoteGroceryOrder(input: {
  storeId: string;
  items: GroceryCartLineInput[];
  fulfilmentMode: GroceryFulfilmentMode;
  coinUsd?: number;
}): GroceryOrderQuote | null {
  const store = GROCERY_STORE_BY_ID[input.storeId];
  const fulfilment = GROCERY_FULFILMENT_BY_ID[input.fulfilmentMode];
  if (!store || !fulfilment) return null;

  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;

  // Merge duplicate SKUs and clamp quantities safely.
  const merged = new Map<string, number>();
  for (const raw of input.items) {
    const qty = Math.floor(Number(raw.quantity));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    merged.set(raw.sku, Math.min(50, (merged.get(raw.sku) ?? 0) + qty));
  }

  const lines: PricedGroceryLine[] = [];
  let itemCount = 0;
  let subtotalUsd = 0;

  for (const [sku, quantity] of merged) {
    const product = GROCERY_PRODUCT_BY_SKU[sku];
    if (!product || !product.inStock) continue;
    const unitPriceUsd = unitPriceForStoreUsd(product, store);
    const lineTotalUsd = r2(unitPriceUsd * quantity);
    lines.push({
      sku: product.sku,
      name: product.name,
      category: product.category,
      unitLabel: product.unitLabel,
      quantity,
      unitPriceUsd,
      lineTotalUsd,
    });
    itemCount += quantity;
    subtotalUsd += lineTotalUsd;
  }

  if (lines.length === 0) return null;

  subtotalUsd = r2(subtotalUsd);
  // Free scheduled/express delivery over $45 basket threshold (international standard).
  const deliveryFeeUsd =
    input.fulfilmentMode === "store_pickup" || subtotalUsd >= 45
      ? 0
      : r2(fulfilment.baseFeeUsd * Math.max(0.5, Math.min(1.3, store.priceMultiplier)));
  const taxUsd = r2((subtotalUsd * store.taxPct) / 100);
  const totalUsd = r2(subtotalUsd + deliveryFeeUsd + taxUsd);
  const totalGcc = r4(totalUsd / coinUsd);

  return {
    store,
    fulfilmentMode: input.fulfilmentMode,
    fulfilmentLabel: fulfilment.label,
    items: lines,
    itemCount,
    subtotalUsd,
    deliveryFeeUsd,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
