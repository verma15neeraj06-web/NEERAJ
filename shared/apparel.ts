// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Clothes, Hosiery, Men, Women,
// Children & Bags Purchasing & Fitting Booking Platform
//
// Covers all 195 countries with authentic retail flagships, textile quality &
// labeling standards (ISO 3758, OEKO-TEX 100, EU 1007/2011, FTC, BIS, JIS),
// local VAT/GST rates, 28 global brands, 28 curated items across Men, Women,
// Children, Hosiery & Bags, size/color selection, and delivery/pickup/fitting.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type ApparelCategoryId =
  | "mens_wear"
  | "womens_wear"
  | "kids_wear"
  | "hosiery_innerwear"
  | "bags_luggage"
  | "accessories";

export type ApparelAudience = "male" | "female" | "child" | "unisex";

export type ApparelFulfillmentMode =
  | "home_delivery"
  | "store_pickup"
  | "express_fitting";

export interface ApparelBrand {
  code: string;
  name: string;
  hqCountry: string;
  specialty: string;
}

export interface ApparelCategorySpec {
  id: ApparelCategoryId;
  label: string;
  description: string;
}

export interface ApparelItem {
  sku: string;
  name: string;
  category: ApparelCategoryId;
  audience: ApparelAudience;
  brandCode: string;
  brandName: string;
  fabric: string;
  sizes: string[];
  colors: string[];
  careStandard: string;
  basePriceUsd: number;
  originNote: string;
}

export interface ApparelAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perItem: boolean;
}

export interface ApparelStore {
  storeId: string;
  brandCode: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  textileStandard: string;
  taxPct: number;
  deliveryFeeUsd: number;
  priceMultiplier: number;
  openHours: string;
  isFlagship: boolean;
}

export interface ApparelLineInput {
  sku: string;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
}

export interface ApparelAddonLineInput {
  sku: string;
  quantity: number;
}

export const APPAREL_CATEGORIES: ApparelCategorySpec[] = [
  { id: "mens_wear", label: "Men's Apparel", description: "Suits, shirts, kurtas, denim, jackets & everyday menswear" },
  { id: "womens_wear", label: "Women's Apparel", description: "Dresses, sarees, blazers, coats, athleisure & eveningwear" },
  { id: "kids_wear", label: "Kids & Children", description: "Organic rompers, school uniforms, partywear & youth essentials" },
  { id: "hosiery_innerwear", label: "Hosiery & Innerwear", description: "Socks, thermals, seamless innerwear, tights & loungewear" },
  { id: "bags_luggage", label: "Bags & Luggage", description: "Handbags, hardshell suitcases, backpacks, totes & duffels" },
  { id: "accessories", label: "Belts & Accessories", description: "Leather belts, cashmere scarves, caps & travel organizers" },
];

export const APPAREL_AUDIENCES: { id: ApparelAudience | "all"; label: string }[] = [
  { id: "all", label: "All segments" },
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "child", label: "Child & Kids" },
  { id: "unisex", label: "Unisex" },
];

export const APPAREL_BRANDS: ApparelBrand[] = [
  { code: "ZARA", name: "Zara (Inditex)", hqCountry: "ES", specialty: "Contemporary Menswear, Womenswear & Kids" },
  { code: "UNIQ", name: "Uniqlo", hqCountry: "JP", specialty: "LifeWear, HEATTECH Hosiery & Merino Basics" },
  { code: "HM", name: "H&M", hqCountry: "SE", specialty: "Family Fashion, Organic Kids & Everyday Wear" },
  { code: "NIKE", name: "Nike", hqCountry: "US", specialty: "Performance Apparel, Compression & Gym Bags" },
  { code: "ADID", name: "Adidas", hqCountry: "DE", specialty: "Sportswear, Youth Kits & Duffel Bags" },
  { code: "MS", name: "Marks & Spencer", hqCountry: "GB", specialty: "British Tailoring, Cotton Hosiery & Uniforms" },
  { code: "LV", name: "Louis Vuitton", hqCountry: "FR", specialty: "Luxury Leather Bags, Trunks & Ready-to-Wear" },
  { code: "GUCC", name: "Gucci", hqCountry: "IT", specialty: "Italian Leather Handbags, Belts & Apparel" },
  { code: "RL", name: "Ralph Lauren", hqCountry: "US", specialty: "Classic Polos, Oxford Shirts & Family Knitwear" },
  { code: "LEVI", name: "Levi's", hqCountry: "US", specialty: "Selvedge Denim, Trucker Jackets & Casuals" },
  { code: "CK", name: "Calvin Klein", hqCountry: "US", specialty: "Signature Cotton Innerwear & Modern Staples" },
  { code: "TH", name: "Tommy Hilfiger", hqCountry: "US", specialty: "Smart Casual Apparel & Travel Backpacks" },
  { code: "PUMA", name: "Puma", hqCountry: "DE", specialty: "Athleisure, Kids Sets & Training Bags" },
  { code: "SAMS", name: "Samsonite", hqCountry: "US", specialty: "Polycarbonate Hardshell Luggage & Spinners" },
  { code: "TUMI", name: "Tumi", hqCountry: "US", specialty: "Ballistic Nylon Business & Laptop Backpacks" },
  { code: "COAC", name: "Coach", hqCountry: "US", specialty: "Glovetanned Leather Totes & Crossbody Bags" },
  { code: "MK", name: "Michael Kors", hqCountry: "US", specialty: "Structured Satchels & Women's Accessories" },
  { code: "CART", name: "Carter's", hqCountry: "US", specialty: "Organic Infant Rompers & Children's Sets" },
  { code: "GAP", name: "Gap", hqCountry: "US", specialty: "Classic Denim, Kids Hoodies & Cotton Basics" },
  { code: "DECA", name: "Decathlon", hqCountry: "FR", specialty: "All-Weather Jackets, Trek Packs & Socks" },
  { code: "RYMD", name: "Raymond", hqCountry: "IN", specialty: "Fine Worsted Wool Suits & Tailored Shirts" },
  { code: "FABI", name: "Fabindia", hqCountry: "IN", specialty: "Handloom Silk Sarees, Kurtas & Artisan Stoles" },
  { code: "MNYV", name: "Manyavar", hqCountry: "IN", specialty: "Festive Kurta Pajama, Sherwani & Ethnic Sets" },
  { code: "JCKY", name: "Jockey", hqCountry: "IN", specialty: "Combed Cotton Hosiery, Thermals & Loungewear" },
  { code: "FALK", name: "Falke", hqCountry: "DE", specialty: "German Merino Dress Socks & Athletic Hosiery" },
  { code: "WOLF", name: "Wolford", hqCountry: "AT", specialty: "Luxury Sheer Tights, Bodysuits & Hosiery" },
  { code: "BRBR", name: "Burberry", hqCountry: "GB", specialty: "Heritage Trench Coats & Cashmere Scarves" },
  { code: "GCCF", name: "GCC Global Fashion", hqCountry: "SG", specialty: "195-Country Partner Apparel & Bag House" },
];

export const APPAREL_ITEMS: ApparelItem[] = [
  // Men's Apparel (male)
  { sku: "APP-MEN-01", name: "Super 120s Tailored Two-Piece Business Suit", category: "mens_wear", audience: "male", brandCode: "RYMD", brandName: "Raymond", fabric: "100% Australian Merino Wool", sizes: ["38", "40", "42", "44", "46"], colors: ["Navy", "Charcoal", "Midnight Black"], careStandard: "ISO 3758 Dry Clean", basePriceUsd: 245, originNote: "Half-canvas structured tailoring" },
  { sku: "APP-MEN-02", name: "Classic Fit Oxford Cotton Button-Down Shirt", category: "mens_wear", audience: "male", brandCode: "RL", brandName: "Ralph Lauren", fabric: "100% Supima Cotton", sizes: ["S", "M", "L", "XL", "XXL"], colors: ["White", "Sky Blue", "Sage Green"], careStandard: "OEKO-TEX 100", basePriceUsd: 88, originNote: "Breathable combed oxford weave" },
  { sku: "APP-MEN-03", name: "501 Original Fit Selvedge Denim Jeans", category: "mens_wear", audience: "male", brandCode: "LEVI", brandName: "Levi's", fabric: "14 oz Organic Cotton Denim", sizes: ["30x32", "32x32", "34x32", "36x32", "38x32"], colors: ["Indigo", "Washed Black", "Vintage Blue"], careStandard: "Water<Less Process", basePriceUsd: 92, originNote: "Reinforced rivets & straight leg" },
  { sku: "APP-MEN-04", name: "Ultra Light Down Packable Jacket", category: "mens_wear", audience: "male", brandCode: "UNIQ", brandName: "Uniqlo", fabric: "90% RDS Down / 10% Feather", sizes: ["S", "M", "L", "XL", "XXL"], colors: ["Olive", "Black", "Slate Navy"], careStandard: "RDS Certified", basePriceUsd: 79, originNote: "Includes compact travel pouch" },
  { sku: "APP-MEN-05", name: "Artisan Silk-Blend Festive Kurta Pajama Set", category: "mens_wear", audience: "male", brandCode: "MNYV", brandName: "Manyavar", fabric: "Jacquard Silk & Cotton", sizes: ["S", "M", "L", "XL", "XXL"], colors: ["Ivory Gold", "Royal Maroon", "Emerald"], careStandard: "Handloom Mark", basePriceUsd: 118, originNote: "Two-piece ceremonial ensemble" },
  { sku: "APP-MEN-06", name: "Waterproof Breathable Shell Utility Parka", category: "mens_wear", audience: "male", brandCode: "ZARA", brandName: "Zara (Inditex)", fabric: "3-Layer Recycled Polyester", sizes: ["S", "M", "L", "XL"], colors: ["Stone", "Carbon Black", "Deep Forest"], careStandard: "GRS Recycled", basePriceUsd: 135, originNote: "Seam-sealed urban commuter cut" },

  // Women's Apparel (female)
  { sku: "APP-WMN-01", name: "Handwoven Banarasi Katan Silk Saree", category: "womens_wear", audience: "female", brandCode: "FABI", brandName: "Fabindia", fabric: "100% Pure Mulberry Silk", sizes: ["Free Size (6.3m)"], colors: ["Crimson Gold", "Peacock Teal", "Emerald"], careStandard: "Silk Mark Certified", basePriceUsd: 210, originNote: "Includes unstitched matching blouse" },
  { sku: "APP-WMN-02", name: "Double-Breasted Heritage Cotton Trench Coat", category: "womens_wear", audience: "female", brandCode: "BRBR", brandName: "Burberry", fabric: "Weatherproof Cotton Gabardine", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Honey Beige", "Black", "Midnight"], careStandard: "ISO 3758 / UK Craft", basePriceUsd: 485, originNote: "Belted storm flap silhouette" },
  { sku: "APP-WMN-03", name: "Tailored Linen-Blend Single-Breasted Blazer", category: "womens_wear", audience: "female", brandCode: "ZARA", brandName: "Zara (Inditex)", fabric: "55% European Linen / 45% Viscose", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Ecru", "Espresso", "Black"], careStandard: "EU 1007/2011", basePriceUsd: 115, originNote: "Breathable lined tailored fit" },
  { sku: "APP-WMN-04", name: "Pleated Chiffon Evening Midi Dress", category: "womens_wear", audience: "female", brandCode: "HM", brandName: "H&M", fabric: "Recycled Georgette Chiffon", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Champagne", "Sapphire", "Obsidian"], careStandard: "OEKO-TEX 100", basePriceUsd: 78, originNote: "Concealed zip & flowing skirt" },
  { sku: "APP-WMN-05", name: "Dri-FIT Sculpt Studio Athleisure Set", category: "womens_wear", audience: "female", brandCode: "NIKE", brandName: "Nike", fabric: "78% Nylon / 22% Elastane", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Forest Green", "Matte Black", "Dusty Rose"], careStandard: "Moisture-Wick Lab", basePriceUsd: 112, originNote: "High-waisted legging & zip top" },
  { sku: "APP-WMN-06", name: "Merino Cashmere-Blend Turtleneck Knit", category: "womens_wear", audience: "female", brandCode: "MS", brandName: "Marks & Spencer", fabric: "85% Fine Merino / 15% Cashmere", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Oatmeal", "Burgundy", "Charcoal"], careStandard: "RWS Wool", basePriceUsd: 96, originNote: "Ultra-soft anti-pill winter knit" },

  // Kids & Children (child)
  { sku: "APP-KID-01", name: "Organic Cotton Baby Romper & Cap Set (3-Pack)", category: "kids_wear", audience: "child", brandCode: "CART", brandName: "Carter's", fabric: "100% GOTS Organic Cotton", sizes: ["0-6M", "6-12M", "12-18M", "18-24M"], colors: ["Cloud Mint", "Soft Cream", "Sky Stripe"], careStandard: "GOTS / CPSIA Safe", basePriceUsd: 38, originNote: "Nickel-free snap closures" },
  { sku: "APP-KID-02", name: "Complete School Uniform Starter Bundle (5 pcs)", category: "kids_wear", audience: "child", brandCode: "MS", brandName: "Marks & Spencer", fabric: "Stain-Release Cotton Blend", sizes: ["4Y-5Y", "6Y-7Y", "8Y-9Y", "10Y-11Y", "12Y-13Y"], colors: ["White & Navy", "White & Grey"], careStandard: "OEKO-TEX 100", basePriceUsd: 64, originNote: "2 shirts, 2 trousers/skirts, 1 cardigan" },
  { sku: "APP-KID-03", name: "Embroidered Cotton Festive Frock / Dress", category: "kids_wear", audience: "child", brandCode: "HM", brandName: "H&M", fabric: "100% Soft Voile Cotton", sizes: ["2Y-3Y", "4Y-5Y", "6Y-7Y", "8Y-9Y", "10Y-12Y"], colors: ["Ivory Floral", "Rose", "Powder Blue"], careStandard: "Hypoallergenic Dye", basePriceUsd: 42, originNote: "Breathable cotton lining" },
  { sku: "APP-KID-04", name: "Youth Fleece Hoodie & Jogger Tracksuit", category: "kids_wear", audience: "child", brandCode: "ADID", brandName: "Adidas", fabric: "70% Better Cotton / 30% Fleece", sizes: ["4Y-6Y", "7Y-8Y", "9Y-10Y", "11Y-13Y"], colors: ["Cobalt Blue", "Black/White", "Forest Green"], careStandard: "Better Cotton", basePriceUsd: 58, originNote: "Brushed interior for daily play" },
  { sku: "APP-KID-05", name: "All-Season Kids Denim Jacket & Tee Duo", category: "kids_wear", audience: "child", brandCode: "GAP", brandName: "Gap", fabric: "Stretch Organic Denim", sizes: ["3Y-4Y", "5Y-6Y", "7Y-8Y", "9Y-10Y"], colors: ["Medium Wash", "Dark Indigo"], careStandard: "CPSIA Certified", basePriceUsd: 54, originNote: "Soft washed seams, zero stiffness" },

  // Hosiery & Innerwear
  { sku: "APP-HOS-01", name: "Combed Cotton Innerwear Pack (3 Briefs + 3 Tees)", category: "hosiery_innerwear", audience: "male", brandCode: "CK", brandName: "Calvin Klein", fabric: "95% Pima Cotton / 5% Elastane", sizes: ["S", "M", "L", "XL", "XXL"], colors: ["Black", "White", "Heather Grey"], careStandard: "OEKO-TEX 100", basePriceUsd: 56, originNote: "Tag-free contoured waistband" },
  { sku: "APP-HOS-02", name: "Merino Wool Ribbed Dress & Crew Socks (5-Pack)", category: "hosiery_innerwear", audience: "unisex", brandCode: "FALK", brandName: "Falke", fabric: "68% Merino Wool / 30% Polyamide", sizes: ["EU 35-38", "EU 39-42", "EU 43-46"], colors: ["Assorted Dark", "Black", "Navy"], careStandard: "OEKO-TEX 100", basePriceUsd: 48, originNote: "Reinforced heel & hand-linked toe" },
  { sku: "APP-HOS-03", name: "HEATTECH Thermal Top & Legging Set", category: "hosiery_innerwear", audience: "female", brandCode: "UNIQ", brandName: "Uniqlo", fabric: "Bio-Warming Micro-Acrylic Blend", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Black", "Natural Beige", "Charcoal"], careStandard: "JIS L 0001", basePriceUsd: 44, originNote: "Thin insulated winter base layer" },
  { sku: "APP-HOS-04", name: "Velvet 66 Denier Opaque Luxury Tights (2-Pack)", category: "hosiery_innerwear", audience: "female", brandCode: "WOLF", brandName: "Wolford", fabric: "Matte Stretch Microfiber", sizes: ["XS", "S", "M", "L", "XL"], colors: ["Black", "Espresso", "Admiral"], careStandard: "Austrian Skin-Safe", basePriceUsd: 62, originNote: "Anti-run flat comfort seam" },
  { sku: "APP-HOS-05", name: "Breathable Bamboo Lounge & Sleepwear Set", category: "hosiery_innerwear", audience: "unisex", brandCode: "JCKY", brandName: "Jockey", fabric: "92% Bamboo Viscose / 8% Spandex", sizes: ["S", "M", "L", "XL", "XXL"], colors: ["Slate Blue", "Sage", "Graphite"], careStandard: "Antibacterial Weave", basePriceUsd: 39, originNote: "Thermoregulating night comfort" },
  { sku: "APP-HOS-06", name: "Kids Cushioned Cotton School & Sports Socks (6-Pack)", category: "hosiery_innerwear", audience: "child", brandCode: "PUMA", brandName: "Puma", fabric: "80% Combed Cotton / Terry Sole", sizes: ["4Y-6Y", "7Y-9Y", "10Y-13Y"], colors: ["White", "Black", "Mixed"], careStandard: "Arch-Support Knit", basePriceUsd: 22, originNote: "Stay-up ribbed cuff" },

  // Bags & Luggage
  { sku: "APP-BAG-01", name: "Curv Polycarbonate Spinner Suitcase (69 cm / 27 in)", category: "bags_luggage", audience: "unisex", brandCode: "SAMS", brandName: "Samsonite", fabric: "Impact-Proof Woven Polycarbonate", sizes: ["69 cm (Check-In)", "55 cm (Cabin)"], colors: ["Matte Black", "Deep Forest", "Champagne"], careStandard: "TSA Lock · 10Y Shell", basePriceUsd: 295, originNote: "360° dual silent spinner wheels" },
  { sku: "APP-BAG-02", name: "Alpha Ballistic Nylon 16\" Business Backpack", category: "bags_luggage", audience: "male", brandCode: "TUMI", brandName: "Tumi", fabric: "FXT Ballistic Nylon & Leather Trim", sizes: ["22L Standard", "26L Expandable"], colors: ["Black", "Anthracite", "Navy"], careStandard: "Add-a-Bag Sleeve", basePriceUsd: 340, originNote: "Padded laptop vault & RFID pocket" },
  { sku: "APP-BAG-03", name: "Full-Grain Glovetanned Leather Tote Bag", category: "bags_luggage", audience: "female", brandCode: "COAC", brandName: "Coach", fabric: "100% Full-Grain Calf Leather", sizes: ["Medium (34 cm)", "Large (41 cm)"], colors: ["Saddle Tan", "Black", "Oxblood"], careStandard: "LWG Gold Tannery", basePriceUsd: 265, originNote: "Magnetic snap & zip laptop divider" },
  { sku: "APP-BAG-04", name: "Monogram Structured Crossbody Shoulder Bag", category: "bags_luggage", audience: "female", brandCode: "GUCC", brandName: "Gucci", fabric: "Coated Canvas & Italian Leather", sizes: ["Small (24 cm)", "Medium (28 cm)"], colors: ["Ebony Beige", "Noir", "Burgundy"], careStandard: "Italian Craft Seal", basePriceUsd: 620, originNote: "Dust bag & serial authenticity card" },
  { sku: "APP-BAG-05", name: "Weekender Leather & Canvas Duffel (42L)", category: "bags_luggage", audience: "unisex", brandCode: "TH", brandName: "Tommy Hilfiger", fabric: "Waxed Canvas & Saddle Leather", sizes: ["42L Cabin Carry"], colors: ["Olive/Tan", "Navy/Brown", "Black"], careStandard: "Overhead Compliant", basePriceUsd: 148, originNote: "Dedicated shoe compartment" },
  { sku: "APP-BAG-06", name: "Ergonomic Water-Resistant School Backpack (20L)", category: "bags_luggage", audience: "child", brandCode: "DECA", brandName: "Decathlon", fabric: "Ripstop Recycled Polyester", sizes: ["20L Primary", "25L Junior"], colors: ["Teal", "Navy", "Coral"], careStandard: "Reflective Safety", basePriceUsd: 36, originNote: "Padded spine & bottle sleeves" },

  // Accessories
  { sku: "APP-ACC-01", name: "Pure Scottish Cashmere Fringe Scarf", category: "accessories", audience: "unisex", brandCode: "BRBR", brandName: "Burberry", fabric: "100% Brushed Cashmere", sizes: ["168 x 30 cm"], colors: ["Camel Check", "Charcoal", "Forest"], careStandard: "Scottish Loom", basePriceUsd: 195, originNote: "Soft brushed heirloom finish" },
  { sku: "APP-ACC-02", name: "Reversible Full-Grain Leather Dress Belt", category: "accessories", audience: "male", brandCode: "CK", brandName: "Calvin Klein", fabric: "Italian Full-Grain Cowhide", sizes: ["32", "34", "36", "38", "40"], colors: ["Black / Dark Brown"], careStandard: "Brushed Buckle", basePriceUsd: 52, originNote: "Rotating silver pin buckle" },
];

export const APPAREL_ITEM_BY_SKU: Record<string, ApparelItem> = Object.fromEntries(
  APPAREL_ITEMS.map((i) => [i.sku, i]),
);

export const APPAREL_ADDONS: ApparelAddon[] = [
  { sku: "APP-GFT-01", name: "Luxury Garment Gift Box & Satin Ribbon", unitLabel: "per order", basePriceUsd: 14, perItem: false },
  { sku: "APP-TLR-01", name: "Precision Tailoring, Hemming & Fitting", unitLabel: "per item", basePriceUsd: 18, perItem: true },
  { sku: "APP-MNG-01", name: "Custom Monogram Embroidery / Foil Stamp", unitLabel: "per item", basePriceUsd: 16, perItem: true },
  { sku: "APP-TSA-01", name: "TSA Luggage Lock & Metal Name Tag", unitLabel: "per order", basePriceUsd: 12, perItem: false },
  { sku: "APP-CRE-01", name: "Leather & Fabric Waterproof Care Kit", unitLabel: "per order", basePriceUsd: 19, perItem: false },
  { sku: "APP-GAR-01", name: "Breathable Cotton Suit / Saree Storage Bag", unitLabel: "per item", basePriceUsd: 9, perItem: true },
];

export const APPAREL_ADDON_BY_SKU: Record<string, ApparelAddon> = Object.fromEntries(
  APPAREL_ADDONS.map((a) => [a.sku, a]),
);

interface FlagshipStoreOverride {
  brandCode: string;
  brandName: string;
  storeName: string;
  city: string;
  standard: string;
  taxPct: number;
  deliveryFee: number;
  mult: number;
  hours: string;
}

const FLAGSHIP_STORES: Record<string, FlagshipStoreOverride> = {
  IN: { brandCode: "FABI", brandName: "Fabindia", storeName: "Fabindia & Raymond Galleria — Mumbai", city: "Mumbai", standard: "BIS / Textiles Committee (India)", taxPct: 12, deliveryFee: 4, mult: 0.72, hours: "10:00–21:30" },
  US: { brandCode: "RL", brandName: "Ralph Lauren", storeName: "SoHo & Fifth Ave Apparel Flagship", city: "New York", standard: "FTC Care & Fiber Labeling", taxPct: 8.875, deliveryFee: 10, mult: 1.0, hours: "10:00–20:00" },
  GB: { brandCode: "MS", brandName: "Marks & Spencer", storeName: "Oxford Street Apparel & Hosiery House", city: "London", standard: "UKCA / ISO 3758 Care Code", taxPct: 20, deliveryFee: 9, mult: 1.02, hours: "09:30–21:00" },
  FR: { brandCode: "LV", brandName: "Louis Vuitton", storeName: "Champs-Élysées Fashion & Leather Maison", city: "Paris", standard: "EU Regulation 1007/2011", taxPct: 20, deliveryFee: 10, mult: 1.04, hours: "10:00–20:00" },
  IT: { brandCode: "GUCC", brandName: "Gucci", storeName: "Via Montenapoleone Atelier & Bags", city: "Milan", standard: "EU 1007/2011 / Made in Italy", taxPct: 22, deliveryFee: 9, mult: 1.02, hours: "10:00–20:00" },
  ES: { brandCode: "ZARA", brandName: "Zara (Inditex)", storeName: "Zara Plaza de España Global Flagship", city: "Madrid", standard: "EU 1007/2011 / OEKO-TEX", taxPct: 21, deliveryFee: 7, mult: 0.96, hours: "10:00–22:00" },
  DE: { brandCode: "ADID", brandName: "Adidas", storeName: "Berlin Mitte Fashion & Hosiery Hub", city: "Berlin", standard: "OEKO-TEX Standard 100", taxPct: 19, deliveryFee: 8, mult: 0.99, hours: "10:00–20:00" },
  SE: { brandCode: "HM", brandName: "H&M", storeName: "Stockholm Drottninggatan Flagship", city: "Stockholm", standard: "EU Ecolabel & ISO 3758", taxPct: 25, deliveryFee: 8, mult: 1.0, hours: "10:00–20:00" },
  AT: { brandCode: "WOLF", brandName: "Wolford", storeName: "Vienna Kärntner Straße Hosiery Salon", city: "Vienna", standard: "OEKO-TEX Class I", taxPct: 20, deliveryFee: 8, mult: 1.0, hours: "10:00–19:30" },
  CH: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Zurich Bahnhofstrasse Department House", city: "Zurich", standard: "Swiss Textile Testing (TESTEX)", taxPct: 8.1, deliveryFee: 11, mult: 1.08, hours: "09:30–19:30" },
  JP: { brandCode: "UNIQ", brandName: "Uniqlo", storeName: "Uniqlo Ginza 12-Floor Global Flagship", city: "Tokyo", standard: "JIS L 0001 Care Labeling", taxPct: 10, deliveryFee: 7, mult: 0.92, hours: "11:00–21:00" },
  KR: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Seoul Myeongdong Style & Bags Center", city: "Seoul", standard: "KC Textile Safety Mark", taxPct: 10, deliveryFee: 6, mult: 0.9, hours: "10:30–22:00" },
  CN: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Shanghai Nanjing West Apparel Plaza", city: "Shanghai", standard: "GB 18401 National Textile", taxPct: 13, deliveryFee: 5, mult: 0.82, hours: "10:00–22:00" },
  AE: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "The Dubai Mall Fashion & Luggage Avenue", city: "Dubai", standard: "ESMA / GSO Textile Standard", taxPct: 5, deliveryFee: 7, mult: 0.96, hours: "10:00–23:00" },
  SA: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Riyadh Park Family Fashion Galleria", city: "Riyadh", standard: "SASO Technical Textile Reg.", taxPct: 15, deliveryFee: 7, mult: 0.94, hours: "10:00–23:00" },
  SG: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Orchard Road Apparel & Travel House", city: "Singapore", standard: "ISO 3758 / CASE Accredited", taxPct: 9, deliveryFee: 6, mult: 0.96, hours: "10:00–22:00" },
  AU: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Sydney Pitt Street Mall Fashion Hub", city: "Sydney", standard: "AS/NZS 1957 Care Labeling", taxPct: 10, deliveryFee: 9, mult: 0.99, hours: "09:30–21:00" },
  CA: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Toronto Eaton Centre Apparel Gallery", city: "Toronto", standard: "Canada Textile Labelling Act", taxPct: 13, deliveryFee: 9, mult: 0.98, hours: "10:00–21:00" },
  BR: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "São Paulo Jardins Fashion & Bags House", city: "São Paulo", standard: "INMETRO Textile Labeling", taxPct: 17, deliveryFee: 7, mult: 0.84, hours: "10:00–22:00" },
  MX: { brandCode: "ZARA", brandName: "Zara (Inditex)", storeName: "Mexico City Polanco Apparel Emporium", city: "Mexico City", standard: "NOM-004-SCFI Labeling", taxPct: 16, deliveryFee: 6, mult: 0.86, hours: "10:30–21:00" },
  TR: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Istanbul İstiklal Cotton & Leather House", city: "Istanbul", standard: "TSE / OEKO-TEX Textile", taxPct: 10, deliveryFee: 5, mult: 0.78, hours: "10:00–22:00" },
  VN: { brandCode: "UNIQ", brandName: "Uniqlo", storeName: "Ho Chi Minh City Dong Khoi Apparel Hub", city: "Ho Chi Minh City", standard: "TCVN Textile Regulation", taxPct: 8, deliveryFee: 4, mult: 0.75, hours: "09:30–22:00" },
  BD: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Dhaka Gulshan Export Cotton Emporium", city: "Dhaka", standard: "BSTI Garment Standard", taxPct: 7.5, deliveryFee: 3, mult: 0.68, hours: "10:00–21:00" },
  PK: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Lahore Gulberg Textile & Family Plaza", city: "Lahore", standard: "PSQCA Apparel Standard", taxPct: 12, deliveryFee: 4, mult: 0.7, hours: "11:00–22:00" },
  TH: { brandCode: "UNIQ", brandName: "Uniqlo", storeName: "Bangkok CentralWorld Apparel Flagship", city: "Bangkok", standard: "TISI Textile Safety", taxPct: 7, deliveryFee: 5, mult: 0.82, hours: "10:00–22:00" },
  ZA: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Johannesburg Sandton City Apparel Hub", city: "Johannesburg", standard: "SABS / NRCS Care Mark", taxPct: 15, deliveryFee: 7, mult: 0.85, hours: "09:00–20:00" },
  NG: { brandCode: "GCCF", brandName: "GCC Global Fashion", storeName: "Lagos Victoria Island Fashion Galleria", city: "Lagos", standard: "SON Textile Conformity", taxPct: 7.5, deliveryFee: 6, mult: 0.76, hours: "09:00–20:30" },
  NL: { brandCode: "TH", brandName: "Tommy Hilfiger", storeName: "Amsterdam Kalverstraat Fashion House", city: "Amsterdam", standard: "EU 1007/2011 / GOTS", taxPct: 21, deliveryFee: 8, mult: 0.99, hours: "10:00–20:00" },
};

const REGION_STORE_DEFAULTS: Record<string, { standard: string; taxPct: number; deliveryFee: number; mult: number }> = {
  Europe: { standard: "EU 1007/2011 & ISO 3758", taxPct: 19, deliveryFee: 8, mult: 0.96 },
  Asia: { standard: "OEKO-TEX 100 & ISO 3758", taxPct: 10, deliveryFee: 5, mult: 0.78 },
  Africa: { standard: "ISO 3758 / Regional Textile Std.", taxPct: 14, deliveryFee: 6, mult: 0.76 },
  "North America": { standard: "FTC / ISO 3758 Care Label", taxPct: 9, deliveryFee: 9, mult: 0.95 },
  "South America": { standard: "Regional Apparel Safety Std.", taxPct: 16, deliveryFee: 7, mult: 0.83 },
  Oceania: { standard: "AS/NZS 1957 Care Labeling", taxPct: 10, deliveryFee: 9, mult: 0.97 },
};

export const APPAREL_STORES: ApparelStore[] = COUNTRIES.map((c) => {
  const ov = FLAGSHIP_STORES[c.code];
  if (ov) {
    return {
      storeId: `${c.code}-APP-01`,
      brandCode: ov.brandCode,
      brandName: ov.brandName,
      storeName: ov.storeName,
      city: ov.city,
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      textileStandard: ov.standard,
      taxPct: ov.taxPct,
      deliveryFeeUsd: ov.deliveryFee,
      priceMultiplier: ov.mult,
      openHours: ov.hours,
      isFlagship: true,
    };
  }
  const rd = REGION_STORE_DEFAULTS[c.region] ?? REGION_STORE_DEFAULTS.Europe;
  return {
    storeId: `${c.code}-APP-01`,
    brandCode: "GCCF",
    brandName: "GCC Global Fashion",
    storeName: `GCC Fashion, Hosiery & Bags — ${c.name}`,
    city: c.name,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    textileStandard: rd.standard,
    taxPct: rd.taxPct,
    deliveryFeeUsd: rd.deliveryFee,
    priceMultiplier: rd.mult,
    openHours: "10:00–21:00",
    isFlagship: false,
  };
});

const EXTRA_STORES: ApparelStore[] = [
  { storeId: "IN-RYMD-02", brandCode: "RYMD", brandName: "Raymond", storeName: "The Raymond Shop — Connaught Place", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", textileStandard: "BIS / Woolmark Certified", taxPct: 12, deliveryFeeUsd: 4, priceMultiplier: 0.74, openHours: "10:30–21:00", isFlagship: true },
  { storeId: "IN-JCKY-03", brandCode: "JCKY", brandName: "Jockey", storeName: "Jockey Comfort & Hosiery — Bengaluru", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", textileStandard: "BIS / OEKO-TEX 100", taxPct: 5, deliveryFeeUsd: 3, priceMultiplier: 0.7, openHours: "10:00–21:30", isFlagship: true },
  { storeId: "IN-MNYV-04", brandCode: "MNYV", brandName: "Manyavar", storeName: "Manyavar & Mohey — Jaipur", city: "Jaipur", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", textileStandard: "Handloom Mark India", taxPct: 12, deliveryFeeUsd: 4, priceMultiplier: 0.72, openHours: "10:30–21:00", isFlagship: true },
  { storeId: "US-SAMS-02", brandCode: "SAMS", brandName: "Samsonite", storeName: "Samsonite & Tumi Travel Hub — LA", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", textileStandard: "TSA / FTC Travel Gear", taxPct: 9.5, deliveryFeeUsd: 10, priceMultiplier: 1.0, openHours: "10:00–20:00", isFlagship: true },
  { storeId: "FR-DECA-02", brandCode: "DECA", brandName: "Decathlon", storeName: "Decathlon Madeleine Activewear", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", currency: "EUR", textileStandard: "EU 1007/2011 / ISO 3758", taxPct: 20, deliveryFeeUsd: 8, priceMultiplier: 0.94, openHours: "09:30–20:30", isFlagship: true },
  { storeId: "GB-BRBR-02", brandCode: "BRBR", brandName: "Burberry", storeName: "Burberry Regent Street Flagship", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", textileStandard: "UKCA / Scottish Cashmere", taxPct: 20, deliveryFeeUsd: 9, priceMultiplier: 1.03, openHours: "10:00–20:00", isFlagship: true },
];

export const ALL_APPAREL_STORES: ApparelStore[] = [...APPAREL_STORES, ...EXTRA_STORES];

export const APPAREL_STORE_BY_ID: Record<string, ApparelStore> = Object.fromEntries(
  ALL_APPAREL_STORES.map((s) => [s.storeId, s]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteApparelOrder(input: {
  storeId: string;
  fulfillmentMode: ApparelFulfillmentMode;
  items: ApparelLineInput[];
  addons?: ApparelAddonLineInput[];
  coinUsd?: number;
}) {
  const store = APPAREL_STORE_BY_ID[input.storeId];
  if (!store) return null;

  const lineItems: {
    sku: string;
    name: string;
    brandName: string;
    audience: ApparelAudience;
    fabric: string;
    selectedSize: string;
    selectedColor: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.items) {
    const item = APPAREL_ITEM_BY_SKU[line.sku];
    if (!item) continue;
    const qty = Math.min(30, Math.max(1, Math.floor(line.quantity)));
    const selectedSize =
      line.selectedSize && item.sizes.includes(line.selectedSize) ? line.selectedSize : item.sizes[0];
    const selectedColor =
      line.selectedColor && item.colors.includes(line.selectedColor) ? line.selectedColor : item.colors[0];
    const unitPriceUsd = round2(item.basePriceUsd * store.priceMultiplier);
    lineItems.push({
      sku: item.sku,
      name: item.name,
      brandName: item.brandName,
      audience: item.audience,
      fabric: item.fabric,
      selectedSize,
      selectedColor,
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
    const addon = APPAREL_ADDON_BY_SKU[line.sku];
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
      : input.fulfillmentMode === "express_fitting"
        ? round2(store.deliveryFeeUsd + 8)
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
