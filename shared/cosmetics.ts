// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Cosmetics, Skincare, Grooming,
// Children's Care, Fragrance & Beauty Salon Booking Platform
//
// Covers all 195 countries with authentic cosmetic flagships, national safety &
// GMP authorities (EU 1223/2009, FDA MoCRA, CDSCO, MHLW, MFDS, NMPA, ISO 22716),
// local VAT/GST rates, 28 global brands, 30 items across Male, Female, Children
// & Other/Unisex care, shade/scent & volume selection, and delivery/pickup/salon.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type CosmeticCategoryId =
  | "skincare"
  | "makeup"
  | "haircare"
  | "fragrance"
  | "mens_grooming"
  | "baby_personal_care";

export type CosmeticAudience = "male" | "female" | "child" | "other";

export type CosmeticFulfillmentMode =
  | "home_delivery"
  | "store_pickup"
  | "salon_booking";

export interface CosmeticBrand {
  code: string;
  name: string;
  hqCountry: string;
  specialty: string;
}

export interface CosmeticCategorySpec {
  id: CosmeticCategoryId;
  label: string;
  description: string;
}

export interface CosmeticItem {
  sku: string;
  name: string;
  category: CosmeticCategoryId;
  audience: CosmeticAudience;
  brandCode: string;
  brandName: string;
  keyActives: string;
  variants: string[];
  volumes: string[];
  safetyStandard: string;
  basePriceUsd: number;
  originNote: string;
}

export interface CosmeticAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perItem: boolean;
}

export interface CosmeticStore {
  storeId: string;
  brandCode: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  regulatoryStd: string;
  taxPct: number;
  deliveryFeeUsd: number;
  priceMultiplier: number;
  openHours: string;
  isFlagship: boolean;
}

export interface CosmeticLineInput {
  sku: string;
  quantity: number;
  selectedVariant?: string;
  selectedVolume?: string;
}

export interface CosmeticAddonLineInput {
  sku: string;
  quantity: number;
}

export const COSMETIC_CATEGORIES: CosmeticCategorySpec[] = [
  { id: "skincare", label: "Skincare & Dermocosmetics", description: "Serums, moisturizers, SPF sunscreens & barrier care" },
  { id: "makeup", label: "Makeup & Color", description: "Foundations, lipsticks, mascaras, palettes & tints" },
  { id: "haircare", label: "Haircare & Scalp", description: "Shampoos, oils, keratin masks & scalp treatments" },
  { id: "fragrance", label: "Fine Fragrance & Oud", description: "Eau de Parfum, cologne, attars & botanical mists" },
  { id: "mens_grooming", label: "Men's Grooming", description: "Shaving systems, beard oils, clays & aftershave care" },
  { id: "baby_personal_care", label: "Children & Other Care", description: "Tear-free baby washes, gentle lotions, oral & spa kits" },
];

export const COSMETIC_AUDIENCES: { id: CosmeticAudience | "all"; label: string }[] = [
  { id: "all", label: "All segments" },
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "child", label: "Children" },
  { id: "other", label: "Other & Unisex" },
];

export const COSMETIC_BRANDS: CosmeticBrand[] = [
  { code: "LORE", name: "L'Oréal Paris", hqCountry: "FR", specialty: "Global Skincare, Haircare & Color Cosmetics" },
  { code: "ESTE", name: "Estée Lauder", hqCountry: "US", specialty: "Luxury Skincare, Serums & Foundations" },
  { code: "SEPH", name: "Sephora Collection", hqCountry: "FR", specialty: "Multi-Brand Beauty & Clean Color Essentials" },
  { code: "MAC", name: "MAC Cosmetics", hqCountry: "US", specialty: "Pro Artist Lipsticks, Foundations & Brushes" },
  { code: "DIOR", name: "Dior Beauty", hqCountry: "FR", specialty: "Haute Couture Fragrance & Color Makeup" },
  { code: "CHAN", name: "Chanel Beauty", hqCountry: "FR", specialty: "Timeless Perfumery & Precision Skincare" },
  { code: "LANC", name: "Lancôme", hqCountry: "FR", specialty: "Advanced Botanical Serums & Mascaras" },
  { code: "LRP", name: "La Roche-Posay", hqCountry: "FR", specialty: "Dermatologist-Tested SPF & Sensitive Care" },
  { code: "CERA", name: "CeraVe", hqCountry: "US", specialty: "Ceramide Barrier Cleansers & Lotions" },
  { code: "ORDI", name: "The Ordinary", hqCountry: "CA", specialty: "Clinical-Grade Active Skincare Serums" },
  { code: "SHIS", name: "Shiseido", hqCountry: "JP", specialty: "Japanese J-Beauty Skincare & UV Protection" },
  { code: "SKII", name: "SK-II", hqCountry: "JP", specialty: "Fermented Pitera Essence & Radiance Care" },
  { code: "LANE", name: "Laneige", hqCountry: "KR", specialty: "K-Beauty Hydration Masks & Lip Care" },
  { code: "GILL", name: "Gillette", hqCountry: "US", specialty: "Precision Men's Shaving & Grooming Systems" },
  { code: "KHL", name: "Kiehl's", hqCountry: "US", specialty: "Apothecary Men's & Unisex Skincare" },
  { code: "CLIN", name: "Clinique", hqCountry: "US", specialty: "Allergy-Tested, Fragrance-Free Formulas" },
  { code: "JOHN", name: "Johnson's Baby", hqCountry: "US", specialty: "Pediatrician-Tested Infant & Child Care" },
  { code: "MUST", name: "Mustela", hqCountry: "FR", specialty: "Natural Organic Baby & Maternity Skincare" },
  { code: "AVEE", name: "Aveeno Baby", hqCountry: "US", specialty: "Colloidal Oatmeal Soothing Kids Care" },
  { code: "NIVE", name: "Nivea", hqCountry: "DE", specialty: "Family Moisturizers, Lip Balms & Body Care" },
  { code: "DOVE", name: "Dove", hqCountry: "GB", specialty: "Gentle Cleansing Bars, Hair & Body Wash" },
  { code: "NYKA", name: "Nykaa", hqCountry: "IN", specialty: "South Asia Multi-Brand Beauty & Wellness" },
  { code: "FRST", name: "Forest Essentials", hqCountry: "IN", specialty: "Luxury Ayurvedic Skincare & Hair Elixirs" },
  { code: "KAMA", name: "Kama Ayurveda", hqCountry: "IN", specialty: "Pure Herbal Oils, Kumkumadi & Rose Waters" },
  { code: "BIOT", name: "Biotique", hqCountry: "IN", specialty: "Botanical Family Grooming & Herbal Extracts" },
  { code: "AJML", name: "Ajmal Perfumes", hqCountry: "AE", specialty: "Pure Arabian Oud, Attars & Fine Extrait" },
  { code: "DYSR", name: "Dyson Beauty", hqCountry: "GB", specialty: "Precision Haircare & Scalp Wellness Kits" },
  { code: "GCCB", name: "GCC Global Beauty", hqCountry: "SG", specialty: "195-Country Certified Cosmetics & Spa House" },
];

export const COSMETIC_ITEMS: CosmeticItem[] = [
  // Female Beauty & Cosmetics (9)
  { sku: "COS-FML-01", name: "Double Wear Stay-in-Place Liquid Foundation", category: "makeup", audience: "female", brandCode: "ESTE", brandName: "Estée Lauder", keyActives: "Oil-free SPF 10 mineral pigments", variants: ["Ivory Nude", "Warm Sand", "Golden Honey", "Rich Espresso"], volumes: ["30 ml"], safetyStandard: "FDA MoCRA / Dermatologist", basePriceUsd: 52, originNote: "24-hour transfer-resistant matte" },
  { sku: "COS-FML-02", name: "Matte Velvet Iconic Lipstick", category: "makeup", audience: "female", brandCode: "MAC", brandName: "MAC Cosmetics", keyActives: "Vitamin E & Shea Butter complex", variants: ["Ruby Red", "Nude Velvet", "Dusty Rose", "Deep Plum"], volumes: ["3 g"], safetyStandard: "EU 1223/2009", basePriceUsd: 26, originNote: "Full-pigment creamy matte" },
  { sku: "COS-FML-03", name: "Water Sleeping Hydration Mask", category: "skincare", audience: "female", brandCode: "LANE", brandName: "Laneige", keyActives: "Probiotic Complex & Squalane", variants: ["Original Blue", "Lavender Calm", "Cica Repair"], volumes: ["70 ml", "100 ml"], safetyStandard: "MFDS K-Beauty", basePriceUsd: 34, originNote: "Overnight barrier moisture boost" },
  { sku: "COS-FML-04", name: "Hyaluronic Acid & Pitera Radiance Essence", category: "skincare", audience: "female", brandCode: "SKII", brandName: "SK-II", keyActives: "90% Bio-Ferment Filtrate", variants: ["Clear Essence", "Sensitive Mild"], volumes: ["75 ml", "160 ml"], safetyStandard: "MHLW Japan GMP", basePriceUsd: 98, originNote: "Luminous glass-skin toning treatment" },
  { sku: "COS-FML-05", name: "La Vie Est Belle Eau de Parfum", category: "fragrance", audience: "female", brandCode: "LANC", brandName: "Lancôme", keyActives: "Iris, Jasmine & Vanilla gourmand", variants: ["Classic EDP", "Rose Extraordinaire"], volumes: ["50 ml", "100 ml"], safetyStandard: "IFRA Certified", basePriceUsd: 112, originNote: "Long-lasting floral amber sillage" },
  { sku: "COS-FML-06", name: "Lash Paradise Volumizing Mascara", category: "makeup", audience: "female", brandCode: "LORE", brandName: "L'Oréal Paris", keyActives: "Castor Oil & Wavy Fiber Brush", variants: ["Blackest Black", "Waterproof Black", "Soft Brown"], volumes: ["8.5 ml"], safetyStandard: "Ophthalmologist Tested", basePriceUsd: 15, originNote: "Feathery lift without clumping" },
  { sku: "COS-FML-07", name: "Kumkumadi Illuminating Ayurvedic Night Serum", category: "skincare", audience: "female", brandCode: "KAMA", brandName: "Kama Ayurveda", keyActives: "Kashmiri Saffron & Lotus Stamen", variants: ["Pure Saffron Elixir", "Rose Blend"], volumes: ["12 ml", "30 ml"], safetyStandard: "CDSCO / 100% Natural", basePriceUsd: 48, originNote: "Traditional cold-processed oil" },
  { sku: "COS-FML-08", name: "12-Shade Pro Eyeshadow Palette", category: "makeup", audience: "female", brandCode: "SEPH", brandName: "Sephora Collection", keyActives: "Silky Talc-Free Mineral Pigments", variants: ["Warm Neutrals", "Smoky Rose", "Golden Bronze"], volumes: ["14.4 g"], safetyStandard: "EU 1223/2009 Clean", basePriceUsd: 38, originNote: "Matte, satin & shimmer finishes" },
  { sku: "COS-FML-09", name: "Bhringraj & Amla Intensive Hair Repair Mask", category: "haircare", audience: "female", brandCode: "FRST", brandName: "Forest Essentials", keyActives: "Bhringraj, Amla & Sweet Almond", variants: ["Deep Repair", "Gloss & Volume"], volumes: ["200 g", "400 g"], safetyStandard: "AYUSH / ISO 22716", basePriceUsd: 42, originNote: "Weekly salon-grade scalp therapy" },

  // Male Grooming & Skincare (7)
  { sku: "COS-MLE-01", name: "Bleu Luxe Woody Eau de Parfum", category: "fragrance", audience: "male", brandCode: "CHAN", brandName: "Chanel Beauty", keyActives: "Cedarwood, Citrus & Sandalwood", variants: ["Classic EDP", "Parfum Intense"], volumes: ["50 ml", "100 ml"], safetyStandard: "IFRA Certified", basePriceUsd: 128, originNote: "Crisp executive day-to-night scent" },
  { sku: "COS-MLE-02", name: "ProGlide 5-Blade Shaving & Trimmer Kit", category: "mens_grooming", audience: "male", brandCode: "GILL", brandName: "Gillette", keyActives: "Lubrastrip Aloe + FlexBall Handle", variants: ["Handle + 4 Blades", "Handle + 8 Blades"], volumes: ["Gift Box Set"], safetyStandard: "ISO 9001 Precision", basePriceUsd: 32, originNote: "Zero-irritation close shave system" },
  { sku: "COS-MLE-03", name: "Facial Fuel Energizing Gel Cleanser & Cream", category: "mens_grooming", audience: "male", brandCode: "KHL", brandName: "Kiehl's", keyActives: "Caffeine, Menthol & Vitamin C", variants: ["Normal / Oily", "Sensitive Calm"], volumes: ["150 ml Duo"], safetyStandard: "Dermatologist Tested", basePriceUsd: 46, originNote: "Wakes up tired skin & controls oil" },
  { sku: "COS-MLE-04", name: "Botanical Cedar & Argan Beard Oil", category: "mens_grooming", audience: "male", brandCode: "NYKA", brandName: "Nykaa", keyActives: "Argan, Jojoba & Atlas Cedarwood", variants: ["Smoky Cedar", "Citrus Vetiver", "Unscented"], volumes: ["30 ml", "50 ml"], safetyStandard: "CDSCO / Paraben-Free", basePriceUsd: 18, originNote: "Softens beard & hydrates skin" },
  { sku: "COS-MLE-05", name: "Matte Hold Hair Styling Clay", category: "haircare", audience: "male", brandCode: "LORE", brandName: "L'Oréal Paris", keyActives: "Kaolin Clay & Beeswax Blend", variants: ["Strong Matte", "Natural Flexible"], volumes: ["75 g", "150 g"], safetyStandard: "EU 1223/2009", basePriceUsd: 16, originNote: "Zero-shine all-day texture hold" },
  { sku: "COS-MLE-06", name: "Cooling Aloe Aftershave Soothing Balm", category: "mens_grooming", audience: "male", brandCode: "NIVE", brandName: "Nivea", keyActives: "Chamomile, Vitamin E & Pro-Vitamin B5", variants: ["Sensitive Zero-Alcohol", "Cool Menthol"], volumes: ["100 ml", "200 ml"], safetyStandard: "German Dermatest", basePriceUsd: 14, originNote: "Instant razor-burn relief" },
  { sku: "COS-MLE-07", name: "Sauvage Inspired Men's Travel Grooming Coffret", category: "fragrance", audience: "male", brandCode: "DIOR", brandName: "Dior Beauty", keyActives: "Bergamot, Ambroxan & Pepper", variants: ["EDP + Shower Gel", "EDP + Deodorant Stick"], volumes: ["2-Piece Set"], safetyStandard: "IFRA / EU 1223/2009", basePriceUsd: 118, originNote: "Cabin-ready luxury gift box" },

  // Children & Baby Safe Care (6)
  { sku: "COS-CHD-01", name: "Tear-Free Gentle Baby Cleansing Gel", category: "baby_personal_care", audience: "child", brandCode: "MUST", brandName: "Mustela", keyActives: "93% Natural Avocado Perseose", variants: ["Lightly Scented", "Fragrance-Free"], volumes: ["200 ml", "500 ml"], safetyStandard: "Pediatric & EU Tested", basePriceUsd: 19, originNote: "Safe from newborn day one" },
  { sku: "COS-CHD-02", name: "Bedtime Soothing Baby Lotion & Wash Duo", category: "baby_personal_care", audience: "child", brandCode: "JOHN", brandName: "Johnson's Baby", keyActives: "NaturalCalm Hypoallergenic Formula", variants: ["Bedtime Lavender", "Classic Mild"], volumes: ["2x 300 ml"], safetyStandard: "Pediatrician Approved", basePriceUsd: 14, originNote: "Dye-free, phthalate-free, tear-free" },
  { sku: "COS-CHD-03", name: "Eczema Therapy Colloidal Oatmeal Baby Balm", category: "baby_personal_care", audience: "child", brandCode: "AVEE", brandName: "Aveeno Baby", keyActives: "Colloidal Oatmeal & Ceramides", variants: ["Daily Moisture", "Nighttime Balm"], volumes: ["140 g", "312 g"], safetyStandard: "NEA Accepted / Steroid-Free", basePriceUsd: 18, originNote: "Calms dry & sensitive child skin" },
  { sku: "COS-CHD-04", name: "Kids Mineral Sunscreen SPF 50+ Stick", category: "skincare", audience: "child", brandCode: "LRP", brandName: "La Roche-Posay", keyActives: "100% Zinc Oxide & Thermal Water", variants: ["Unscented Invisible", "Water-Resistant"], volumes: ["40 g", "2x 40 g"], safetyStandard: "Pediatric Dermatologist", basePriceUsd: 24, originNote: "No-sting outdoor play protection" },
  { sku: "COS-CHD-05", name: "Gentle Oat Milk Kids Hair Detangling Spray", category: "haircare", audience: "child", brandCode: "BIOT", brandName: "Biotique", keyActives: "Oat Milk, Chamomile & Hibiscus", variants: ["Fresh Apple", "Mild Chamomile"], volumes: ["150 ml", "250 ml"], safetyStandard: "Sulfate & Silicone-Free", basePriceUsd: 12, originNote: "Pain-free brushing for curls & waves" },
  { sku: "COS-CHD-06", name: "Sensitive Baby & Child Oral Care Starter Kit", category: "baby_personal_care", audience: "child", brandCode: "GCCB", brandName: "GCC Global Beauty", keyActives: "Soft BPA-Free Bristles + Mild Gel", variants: ["Ages 0–3Y (Mint-Free)", "Ages 4–10Y (Berry)"], volumes: ["4-Piece Kit"], safetyStandard: "ISO 22716 / BPA-Free", basePriceUsd: 11, originNote: "Includes travel hygienic cap" },

  // Other / Unisex / Dermocosmetic / Specialty (8)
  { sku: "COS-OTH-01", name: "Anthelios Invisible Fluid Sunscreen SPF 50+", category: "skincare", audience: "other", brandCode: "LRP", brandName: "La Roche-Posay", keyActives: "Mexoryl 400 + Thermal Spring Water", variants: ["Invisible Untinted", "Light Tint"], volumes: ["50 ml", "100 ml"], safetyStandard: "EU Broad-Spectrum UVA/UVB", basePriceUsd: 36, originNote: "Ultra-light non-greasy daily shield" },
  { sku: "COS-OTH-02", name: "Hydrating Facial Cleanser (Ceramides + HA)", category: "skincare", audience: "other", brandCode: "CERA", brandName: "CeraVe", keyActives: "3 Essential Ceramides & Hyaluronic Acid", variants: ["Dry to Normal", "Foaming Oily Skin"], volumes: ["236 ml", "473 ml"], safetyStandard: "Non-Comedogenic", basePriceUsd: 19, originNote: "Fragrance-free daily barrier wash" },
  { sku: "COS-OTH-03", name: "Niacinamide 10% + Zinc 1% Clarifying Serum", category: "skincare", audience: "other", brandCode: "ORDI", brandName: "The Ordinary", keyActives: "Vitamin B3 + Zinc PCA", variants: ["Standard Serum", "Duo Pack"], volumes: ["30 ml", "60 ml"], safetyStandard: "Vegan & Cruelty-Free", basePriceUsd: 13, originNote: "Balances sebum & refines texture" },
  { sku: "COS-OTH-04", name: "Royal Dehn Al Oud Pure Attar Extrait", category: "fragrance", audience: "other", brandCode: "AJML", brandName: "Ajmal Perfumes", keyActives: "Aged Assam Agarwood Oil (Alcohol-Free)", variants: ["Amber Oud", "Musk Rose Oud", "Classic Woody"], volumes: ["6 ml", "12 ml"], safetyStandard: "IFRA Alcohol-Free", basePriceUsd: 68, originNote: "Crystal roll-on flacon" },
  { sku: "COS-OTH-05", name: "Deep Moisture Nourishing Body & Hair Duo", category: "haircare", audience: "other", brandCode: "DOVE", brandName: "Dove", keyActives: "MicroMoisture & Keratin Actives", variants: ["Original Milk", "Shea & Vanilla"], volumes: ["2x 500 ml"], safetyStandard: "Sulfate-Free pH Neutral", basePriceUsd: 17, originNote: "Everyday family value set" },
  { sku: "COS-OTH-06", name: "Ultimune Power Infusing Immunity Serum", category: "skincare", audience: "other", brandCode: "SHIS", brandName: "Shiseido", keyActives: "ImuGenerationRED Botanical Complex", variants: ["All Skin Types", "Refill Cartridge"], volumes: ["50 ml", "75 ml"], safetyStandard: "MHLW Japan GMP", basePriceUsd: 88, originNote: "Strengthens resilience against stress" },
  { sku: "COS-OTH-07", name: "Moisture Surge 100H Auto-Replenishing Gel", category: "skincare", audience: "other", brandCode: "CLIN", brandName: "Clinique", keyActives: "Aloe Bio-Ferment & Hyaluronic Acid", variants: ["Classic Gel Cream", "Rich Intense"], volumes: ["50 ml", "125 ml"], safetyStandard: "100% Fragrance-Free", basePriceUsd: 44, originNote: "Allergy-tested universal hydration" },
  { sku: "COS-OTH-08", name: "Aromatherapy Spa & Scalp Wellness Travel Kit", category: "baby_personal_care", audience: "other", brandCode: "DYSR", brandName: "Dyson Beauty", keyActives: "Botanical Comb, Oil Mist & Silk Bonnet", variants: ["Calm Lavender", "Eucalyptus Reset"], volumes: ["5-Piece Kit"], safetyStandard: "ISO 22716 GMP", basePriceUsd: 59, originNote: "Unisex luxury travel self-care set" },
];

export const COSMETIC_ITEM_BY_SKU: Record<string, CosmeticItem> = Object.fromEntries(
  COSMETIC_ITEMS.map((i) => [i.sku, i]),
);

export const COSMETIC_ADDONS: CosmeticAddon[] = [
  { sku: "COS-GFT-01", name: "Luxury Beauty Gift Box & Ribbon Card", unitLabel: "per order", basePriceUsd: 12, perItem: false },
  { sku: "COS-CON-01", name: "Skin-Type & Patch-Test Consultation", unitLabel: "per order", basePriceUsd: 15, perItem: false },
  { sku: "COS-MNI-01", name: "TSA Travel-Size Discovery Mini Pack", unitLabel: "per order", basePriceUsd: 14, perItem: false },
  { sku: "COS-TMP-01", name: "Tamper-Proof Hygienic Foil Seal Pouch", unitLabel: "per item", basePriceUsd: 4, perItem: true },
  { sku: "COS-ENG-01", name: "Custom Name Engraving on Perfume Bottle", unitLabel: "per item", basePriceUsd: 16, perItem: true },
  { sku: "COS-CLD-01", name: "Cooling Gel Insulated Transit Pack", unitLabel: "per order", basePriceUsd: 9, perItem: false },
];

export const COSMETIC_ADDON_BY_SKU: Record<string, CosmeticAddon> = Object.fromEntries(
  COSMETIC_ADDONS.map((a) => [a.sku, a]),
);

interface FlagshipCosmeticOverride {
  brandCode: string;
  brandName: string;
  storeName: string;
  city: string;
  std: string;
  taxPct: number;
  deliveryFee: number;
  mult: number;
  hours: string;
}

const FLAGSHIP_STORES: Record<string, FlagshipCosmeticOverride> = {
  IN: { brandCode: "NYKA", brandName: "Nykaa", storeName: "Nykaa Luxe & Forest Essentials — Mumbai", city: "Mumbai", std: "CDSCO Cosmetics Rules 2020", taxPct: 18, deliveryFee: 4, mult: 0.74, hours: "10:00–21:30" },
  US: { brandCode: "ESTE", brandName: "Estée Lauder", storeName: "Fifth Avenue Beauty & Skin Flagship", city: "New York", std: "FDA MoCRA (US Cosmetics)", taxPct: 8.875, deliveryFee: 9, mult: 1.0, hours: "10:00–20:00" },
  FR: { brandCode: "SEPH", brandName: "Sephora Collection", storeName: "Sephora Champs-Élysées Maison", city: "Paris", std: "EU Reg (EC) 1223/2009", taxPct: 20, deliveryFee: 8, mult: 1.02, hours: "10:00–22:00" },
  GB: { brandCode: "DOVE", brandName: "Dove", storeName: "Covent Garden Beauty & Grooming House", city: "London", std: "UK OPSS Cosmetics Reg.", taxPct: 20, deliveryFee: 8, mult: 1.01, hours: "09:30–20:30" },
  DE: { brandCode: "NIVE", brandName: "Nivea", storeName: "Berlin Kurfürstendamm Skin & Hair Hub", city: "Berlin", std: "EU 1223/2009 · Dermatest", taxPct: 19, deliveryFee: 7, mult: 0.98, hours: "10:00–20:00" },
  IT: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Milan Brera Fragrance & Color Salon", city: "Milan", std: "EU 1223/2009 / ISO 22716", taxPct: 22, deliveryFee: 8, mult: 1.0, hours: "10:00–20:00" },
  JP: { brandCode: "SHIS", brandName: "Shiseido", storeName: "Shiseido Global Flagship — Ginza", city: "Tokyo", std: "MHLW Japan GMP", taxPct: 10, deliveryFee: 7, mult: 0.95, hours: "11:00–20:00" },
  KR: { brandCode: "LANE", brandName: "Laneige", storeName: "Seoul Myeongdong K-Beauty Atelier", city: "Seoul", std: "MFDS K-Beauty Act", taxPct: 10, deliveryFee: 5, mult: 0.88, hours: "10:30–22:00" },
  CN: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Shanghai Jing'an Cosmetics Galleria", city: "Shanghai", std: "NMPA CSAR Cosmetics", taxPct: 13, deliveryFee: 5, mult: 0.86, hours: "10:00–22:00" },
  AE: { brandCode: "AJML", brandName: "Ajmal Perfumes", storeName: "Dubai Mall Perfumery & Beauty Boulevard", city: "Dubai", std: "ESMA / GSO 1943", taxPct: 5, deliveryFee: 6, mult: 0.96, hours: "10:00–23:00" },
  SA: { brandCode: "AJML", brandName: "Ajmal Perfumes", storeName: "Riyadh Boulevard Oud & Skincare Hub", city: "Riyadh", std: "SFDA Cosmetic Safety", taxPct: 15, deliveryFee: 6, mult: 0.95, hours: "10:00–23:00" },
  SG: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Orchard Road Global Beauty & Spa", city: "Singapore", std: "HSA ASEAN Cosmetic Dir.", taxPct: 9, deliveryFee: 6, mult: 0.97, hours: "10:00–22:00" },
  AU: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Sydney George Street Beauty Emporium", city: "Sydney", std: "AICIS / TGA Sunscreen Std.", taxPct: 10, deliveryFee: 8, mult: 0.99, hours: "09:30–20:00" },
  CA: { brandCode: "ORDI", brandName: "The Ordinary", storeName: "Toronto Queen West Dermocosmetics", city: "Toronto", std: "Health Canada Cosmetic Reg.", taxPct: 13, deliveryFee: 8, mult: 0.97, hours: "10:00–20:00" },
  BR: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "São Paulo Oscar Freire Beauty House", city: "São Paulo", std: "ANVISA RDC 752", taxPct: 17, deliveryFee: 6, mult: 0.85, hours: "10:00–21:00" },
  MX: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Mexico City Polanco Cosmetics Gallery", city: "Mexico City", std: "COFEPRIS NOM-141", taxPct: 16, deliveryFee: 5, mult: 0.86, hours: "10:00–21:00" },
  CH: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Geneva Rue du Rhône Skin & Scent Salon", city: "Geneva", std: "Swiss FSVO / ISO 22716", taxPct: 8.1, deliveryFee: 10, mult: 1.07, hours: "09:30–19:00" },
  TR: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Istanbul Nişantaşı Fragrance & Care", city: "Istanbul", std: "TİTCK Cosmetic Reg.", taxPct: 20, deliveryFee: 5, mult: 0.79, hours: "10:00–22:00" },
  ZA: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Sandton Beauty, Hair & Grooming Hub", city: "Johannesburg", std: "SABS / CTFA South Africa", taxPct: 15, deliveryFee: 6, mult: 0.84, hours: "09:00–20:00" },
  TH: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Bangkok Siam Paragon Beauty Hall", city: "Bangkok", std: "Thai FDA Cosmetic Act", taxPct: 7, deliveryFee: 5, mult: 0.83, hours: "10:00–22:00" },
  ES: { brandCode: "SEPH", brandName: "Sephora Collection", storeName: "Madrid Gran Vía Beauty & Spa Store", city: "Madrid", std: "EU Reg (EC) 1223/2009", taxPct: 21, deliveryFee: 7, mult: 0.97, hours: "10:00–22:00" },
  NG: { brandCode: "GCCB", brandName: "GCC Global Beauty", storeName: "Lagos Lekki Family Beauty & Care", city: "Lagos", std: "NAFDAC Cosmetic Reg.", taxPct: 7.5, deliveryFee: 5, mult: 0.76, hours: "09:00–20:00" },
};

const REGION_STORE_DEFAULTS: Record<string, { std: string; taxPct: number; deliveryFee: number; mult: number }> = {
  Europe: { std: "EU 1223/2009 / ISO 22716", taxPct: 19, deliveryFee: 8, mult: 0.97 },
  Asia: { std: "ASEAN / ISO 22716 GMP", taxPct: 10, deliveryFee: 5, mult: 0.8 },
  Africa: { std: "ISO 22716 GMP / Regional Std.", taxPct: 14, deliveryFee: 6, mult: 0.77 },
  "North America": { std: "FDA MoCRA / ISO 22716", taxPct: 9, deliveryFee: 8, mult: 0.96 },
  "South America": { std: "Regional Cosmetic GMP", taxPct: 16, deliveryFee: 6, mult: 0.84 },
  Oceania: { std: "AICIS / ISO 22716 GMP", taxPct: 10, deliveryFee: 8, mult: 0.98 },
};

export const COSMETIC_STORES: CosmeticStore[] = COUNTRIES.map((c) => {
  const ov = FLAGSHIP_STORES[c.code];
  if (ov) {
    return {
      storeId: `${c.code}-COS-01`,
      brandCode: ov.brandCode,
      brandName: ov.brandName,
      storeName: ov.storeName,
      city: ov.city,
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      regulatoryStd: ov.std,
      taxPct: ov.taxPct,
      deliveryFeeUsd: ov.deliveryFee,
      priceMultiplier: ov.mult,
      openHours: ov.hours,
      isFlagship: true,
    };
  }
  const rd = REGION_STORE_DEFAULTS[c.region] ?? REGION_STORE_DEFAULTS.Europe;
  return {
    storeId: `${c.code}-COS-01`,
    brandCode: "GCCB",
    brandName: "GCC Global Beauty",
    storeName: `GCC Cosmetics & Personal Care — ${c.name}`,
    city: c.name,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    regulatoryStd: rd.std,
    taxPct: rd.taxPct,
    deliveryFeeUsd: rd.deliveryFee,
    priceMultiplier: rd.mult,
    openHours: "10:00–21:00",
    isFlagship: false,
  };
});

const EXTRA_STORES: CosmeticStore[] = [
  { storeId: "IN-FRST-02", brandCode: "FRST", brandName: "Forest Essentials", storeName: "Forest Essentials Sanctuary — New Delhi", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", regulatoryStd: "AYUSH / ISO 22716", taxPct: 18, deliveryFeeUsd: 4, priceMultiplier: 0.76, openHours: "10:30–21:00", isFlagship: true },
  { storeId: "IN-KAMA-03", brandCode: "KAMA", brandName: "Kama Ayurveda", storeName: "Kama Ayurveda Boutique — Bengaluru", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", regulatoryStd: "CDSCO Cosmetics Rules", taxPct: 18, deliveryFeeUsd: 4, priceMultiplier: 0.75, openHours: "10:30–21:00", isFlagship: true },
  { storeId: "IN-BIOT-04", brandCode: "BIOT", brandName: "Biotique", storeName: "Biotique Botanical Hub — Jaipur", city: "Jaipur", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", regulatoryStd: "CDSCO / Herbal GMP", taxPct: 12, deliveryFeeUsd: 3, priceMultiplier: 0.72, openHours: "10:00–21:00", isFlagship: true },
  { storeId: "US-MAC-02", brandCode: "MAC", brandName: "MAC Cosmetics", storeName: "MAC Pro Studio — Los Angeles", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", regulatoryStd: "FDA MoCRA", taxPct: 9.5, deliveryFeeUsd: 9, priceMultiplier: 1.0, openHours: "10:00–20:00", isFlagship: true },
  { storeId: "FR-CHAN-02", brandCode: "CHAN", brandName: "Chanel Beauty", storeName: "Chanel Beauté — Le Marais", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", currency: "EUR", regulatoryStd: "EU Reg (EC) 1223/2009", taxPct: 20, deliveryFeeUsd: 8, priceMultiplier: 1.03, openHours: "10:30–19:30", isFlagship: true },
  { storeId: "AE-SEPH-02", brandCode: "SEPH", brandName: "Sephora Collection", storeName: "Sephora Flagship — Abu Dhabi Galleria", city: "Abu Dhabi", countryCode: "AE", countryName: "United Arab Emirates", region: "Asia", currency: "AED", regulatoryStd: "ESMA / GSO 1943", taxPct: 5, deliveryFeeUsd: 6, priceMultiplier: 0.96, openHours: "10:00–22:30", isFlagship: true },
];

export const ALL_COSMETIC_STORES: CosmeticStore[] = [...COSMETIC_STORES, ...EXTRA_STORES];

export const COSMETIC_STORE_BY_ID: Record<string, CosmeticStore> = Object.fromEntries(
  ALL_COSMETIC_STORES.map((s) => [s.storeId, s]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteCosmeticOrder(input: {
  storeId: string;
  fulfillmentMode: CosmeticFulfillmentMode;
  items: CosmeticLineInput[];
  addons?: CosmeticAddonLineInput[];
  coinUsd?: number;
}) {
  const store = COSMETIC_STORE_BY_ID[input.storeId];
  if (!store) return null;

  const lineItems: {
    sku: string;
    name: string;
    brandName: string;
    audience: CosmeticAudience;
    selectedVariant: string;
    selectedVolume: string;
    safetyStandard: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.items) {
    const item = COSMETIC_ITEM_BY_SKU[line.sku];
    if (!item) continue;
    const qty = Math.min(30, Math.max(1, Math.floor(line.quantity)));
    const selectedVariant =
      line.selectedVariant && item.variants.includes(line.selectedVariant)
        ? line.selectedVariant
        : item.variants[0];
    const selectedVolume =
      line.selectedVolume && item.volumes.includes(line.selectedVolume)
        ? line.selectedVolume
        : item.volumes[0];
    const volumeIndex = Math.max(0, item.volumes.indexOf(selectedVolume));
    const volumeMult = volumeIndex === 0 ? 1 : 1.38;
    const unitPriceUsd = round2(item.basePriceUsd * volumeMult * store.priceMultiplier);
    lineItems.push({
      sku: item.sku,
      name: item.name,
      brandName: item.brandName,
      audience: item.audience,
      selectedVariant,
      selectedVolume,
      safetyStandard: item.safetyStandard,
      quantity: qty,
      unitPriceUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  if (lineItems.length === 0) return null;

  const subtotalUsd = round2(lineItems.reduce((s, l) => s + l.lineTotalUsd, 0));
  const itemCount = lineItems.reduce((s, l) => s + l.quantity, 0);

  const addonLines: {
    sku: string;
    name: string;
    unitLabel: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.addons ?? []) {
    const addon = COSMETIC_ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const qty = addon.perItem ? itemCount : Math.min(10, Math.max(1, Math.floor(line.quantity)));
    const unitPriceUsd = round2(addon.basePriceUsd * store.priceMultiplier);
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
    input.fulfillmentMode === "home_delivery"
      ? round2(store.deliveryFeeUsd)
      : input.fulfillmentMode === "salon_booking"
        ? 12
        : 0;

  const taxableBase = subtotalUsd + addonsSubtotalUsd + shippingFeeUsd;
  const taxPct = store.taxPct;
  const taxUsd = round2((taxableBase * taxPct) / 100);
  const totalUsd = round2(taxableBase + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    store,
    fulfillmentMode: input.fulfillmentMode,
    items: lineItems,
    itemCount,
    addons: addonLines,
    subtotalUsd,
    addonsSubtotalUsd,
    shippingFeeUsd,
    taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
