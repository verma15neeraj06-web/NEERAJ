// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Mobile Phones, Smartphones, Android
// Phones, Feature Phones, Laptops, Desktops, Tablets & Tech Accessories Store
//
// Covers all 195 countries with authorized flagship hubs, national electronics
// safety & radio certifications (BIS CRS, FCC/UL, CE/RoHS/WEEE, UKCA, TELEC/PSE,
// KC, CCC, TDRA, RCM, ISED, ANATEL, ICASA, NCC), local VAT/GST rates, 24 global
// brands, 30 curated devices across 6 categories, storage/color selection,
// extended protection add-ons, and delivery / pickup / trade-in appointments.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type ElectronicsCategoryId =
  | "android_phones"
  | "smartphones"
  | "feature_phones"
  | "laptops"
  | "desktops"
  | "tablets_accessories";

export type ElectronicsFulfillmentMode =
  | "home_delivery"
  | "store_pickup"
  | "trade_in_appointment";

export interface ElectronicsBrand {
  code: string;
  name: string;
  hqCountry: string;
  specialty: string;
}

export interface ElectronicsCategorySpec {
  id: ElectronicsCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ElectronicsItem {
  sku: string;
  name: string;
  category: ElectronicsCategoryId;
  brandCode: string;
  brandName: string;
  processorSpec: string;
  displaySpec: string;
  storageOptions: string[];
  colorOptions: string[];
  connectivity: string;
  safetyStandard: string;
  warrantyMonths: number;
  basePriceUsd: number;
  originNote: string;
}

export interface ElectronicsAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perItem: boolean;
}

export interface ElectronicsStore {
  storeId: string;
  brandCode: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  safetyStd: string;
  taxPct: number;
  deliveryFeeUsd: number;
  priceMultiplier: number;
  openHours: string;
  isFlagship: boolean;
}

export interface ElectronicsLineInput {
  sku: string;
  quantity: number;
  selectedStorage?: string;
  selectedColor?: string;
}

export interface ElectronicsAddonLineInput {
  sku: string;
  quantity: number;
}

export const ELECTRONICS_CATEGORIES: ElectronicsCategorySpec[] = [
  { id: "android_phones", label: "Android Smartphones", shortLabel: "Android Phones", description: "Samsung Galaxy, Google Pixel, OnePlus, Xiaomi, Nothing & foldables" },
  { id: "smartphones", label: "Flagship & iOS Phones", shortLabel: "Smartphones", description: "iPhone Pro series, satellite-ready & creator camera flagships" },
  { id: "feature_phones", label: "Mobile & Rugged Phones", shortLabel: "Feature / Rugged", description: "Classic 4G keypads, long-battery & IP68/MIL-STD rugged phones" },
  { id: "laptops", label: "Laptops & Ultrabooks", shortLabel: "Laptops", description: "MacBook, ThinkPad, Dell XPS, HP Spectre, Surface & ROG gaming" },
  { id: "desktops", label: "Desktops & Workstations", shortLabel: "Computers", description: "iMac, Mac Studio, business towers & creator/AI workstations" },
  { id: "tablets_accessories", label: "Tablets, Monitors & Gear", shortLabel: "Tablets & Gear", description: "iPad Pro, Galaxy Tab, 4K/5K displays, audio & GaN chargers" },
];

export const ELECTRONICS_BRANDS: ElectronicsBrand[] = [
  { code: "APPL", name: "Apple", hqCountry: "US", specialty: "iPhone, MacBook, iMac, Mac Studio & iPad" },
  { code: "SAMS", name: "Samsung", hqCountry: "KR", specialty: "Galaxy S/Z Android, Galaxy Book & Tabs" },
  { code: "GOOG", name: "Google", hqCountry: "US", specialty: "Pixel AI Android Phones & Wearables" },
  { code: "ONPL", name: "OnePlus", hqCountry: "CN", specialty: "Fast-Charge OxygenOS Flagship Android" },
  { code: "XIAO", name: "Xiaomi", hqCountry: "CN", specialty: "Leica Camera Android & Value Smartphones" },
  { code: "VIVO", name: "Vivo", hqCountry: "CN", specialty: "ZEISS Portrait Camera Android Devices" },
  { code: "OPPO", name: "Oppo", hqCountry: "CN", specialty: "Foldable & SuperVOOC Smartphones" },
  { code: "MOTO", name: "Motorola", hqCountry: "US", specialty: "Razr Foldables & Clean Android Phones" },
  { code: "NOKA", name: "Nokia / HMD", hqCountry: "FI", specialty: "Durable 4G Feature Phones & Repairable Android" },
  { code: "NTHG", name: "Nothing", hqCountry: "GB", specialty: "Transparent Glyph Design Android Phones" },
  { code: "SONY", name: "Sony", hqCountry: "JP", specialty: "Xperia Pro Camera & Audio Electronics" },
  { code: "DELL", name: "Dell", hqCountry: "US", specialty: "XPS Laptops, OptiPlex & UltraSharp Monitors" },
  { code: "HP", name: "HP", hqCountry: "US", specialty: "Spectre Ultrabooks, EliteBook & Workstations" },
  { code: "LENV", name: "Lenovo", hqCountry: "CN", specialty: "ThinkPad Business, Yoga & Legion Gaming" },
  { code: "ASUS", name: "Asus", hqCountry: "TW", specialty: "Zenbook OLED & ROG Gaming Laptops" },
  { code: "ACER", name: "Acer", hqCountry: "TW", specialty: "Swift Ultrabooks, Predator & Value PCs" },
  { code: "MSFT", name: "Microsoft", hqCountry: "US", specialty: "Surface Laptop, Pro 2-in-1 & Studio" },
  { code: "MSI", name: "MSI", hqCountry: "TW", specialty: "Creator & Esports Performance Laptops/PCs" },
  { code: "LG", name: "LG Electronics", hqCountry: "KR", specialty: "LG Gram Ultralight Laptops & OLED Monitors" },
  { code: "REAL", name: "Realme", hqCountry: "CN", specialty: "Performance Youth 5G Android Phones" },
  { code: "HONR", name: "Honor", hqCountry: "CN", specialty: "Slim Foldables & Eye-Comfort Displays" },
  { code: "CATR", name: "Bullitt / Rugged", hqCountry: "GB", specialty: "IP68/MIL-STD-810H Field Mobile Phones" },
  { code: "PANA", name: "Panasonic", hqCountry: "JP", specialty: "Toughbook Industrial & Enterprise Computing" },
  { code: "GCCT", name: "GCC Global Tech", hqCountry: "SG", specialty: "195-Country Authorized Multi-Brand Electronics" },
];

export const ELECTRONICS_ITEMS: ElectronicsItem[] = [
  // Android Smartphones (7)
  { sku: "ELC-AND-01", name: "Galaxy S25 Ultra 5G (Titanium)", category: "android_phones", brandCode: "SAMS", brandName: "Samsung", processorSpec: "Snapdragon 8 Elite Octa-Core", displaySpec: '6.9" QHD+ 120Hz AMOLED', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Titanium Black", "Titanium Gray", "Titanium Blue"], connectivity: "5G / Dual eSIM / Wi-Fi 7", safetyStandard: "FCC / CE / BIS CRS", warrantyMonths: 12, basePriceUsd: 1249, originNote: "S-Pen, 200MP quad-camera, Galaxy AI" },
  { sku: "ELC-AND-02", name: "Pixel 9 Pro XL (Unlocked Android)", category: "android_phones", brandCode: "GOOG", brandName: "Google", processorSpec: "Google Tensor G4 + Titan M2", displaySpec: '6.8" LTPO OLED 120Hz', storageOptions: ["128 GB", "256 GB", "512 GB"], colorOptions: ["Obsidian", "Porcelain", "Hazel"], connectivity: "5G / eSIM / Satellite SOS", safetyStandard: "FCC / CE / RoHS", warrantyMonths: 12, basePriceUsd: 1099, originNote: "7 years OS & security updates" },
  { sku: "ELC-AND-03", name: "OnePlus 13 5G Flagship", category: "android_phones", brandCode: "ONPL", brandName: "OnePlus", processorSpec: "Snapdragon 8 Elite · 16GB RAM", displaySpec: '6.82" 2K ProXDR 120Hz', storageOptions: ["256 GB", "512 GB"], colorOptions: ["Midnight Ocean", "Arctic Dawn", "Black Eclipse"], connectivity: "5G / Dual SIM / Wi-Fi 7", safetyStandard: "BIS / CE / TÜV", warrantyMonths: 12, basePriceUsd: 899, originNote: "100W fast charging + Hasselblad triple cam" },
  { sku: "ELC-AND-04", name: "Xiaomi 15 Pro Leica Edition", category: "android_phones", brandCode: "XIAO", brandName: "Xiaomi", processorSpec: "Snapdragon 8 Elite · 12GB RAM", displaySpec: '6.73" 120Hz LTPO AMOLED', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Obsidian Black", "Alpine Silver", "Spruce Green"], connectivity: "5G / NFC / IR Blaster", safetyStandard: "CE / BIS / CCC", warrantyMonths: 12, basePriceUsd: 849, originNote: "Leica Summilux optics, 6100mAh silicon battery" },
  { sku: "ELC-AND-05", name: "Vivo X200 Pro ZEISS Camera", category: "android_phones", brandCode: "VIVO", brandName: "Vivo", processorSpec: "Dimensity 9400 · V3+ ISP", displaySpec: '6.78" 120Hz 1.5K AMOLED', storageOptions: ["256 GB", "512 GB"], colorOptions: ["Cosmos Black", "Titanium Mist"], connectivity: "5G / Dual SIM / Bluetooth 5.4", safetyStandard: "BIS / CE / RoHS", warrantyMonths: 12, basePriceUsd: 879, originNote: "200MP APO telephoto night imaging" },
  { sku: "ELC-AND-06", name: "Galaxy Z Fold6 5G Foldable", category: "android_phones", brandCode: "SAMS", brandName: "Samsung", processorSpec: "Snapdragon 8 Gen 3 · 12GB RAM", displaySpec: '7.6" Inner + 6.3" Cover AMOLED', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Silver Shadow", "Navy", "Crafted Black"], connectivity: "5G / Dual eSIM / DeX", safetyStandard: "FCC / CE / KC", warrantyMonths: 12, basePriceUsd: 1799, originNote: "PC-grade multitasking foldable phone" },
  { sku: "ELC-AND-07", name: "Nothing Phone (2a) Plus 5G", category: "android_phones", brandCode: "NTHG", brandName: "Nothing", processorSpec: "Dimensity 7350 Pro · 12GB RAM", displaySpec: '6.7" FHD+ 120Hz AMOLED', storageOptions: ["128 GB", "256 GB"], colorOptions: ["Metallic Gray", "Charcoal Black"], connectivity: "5G / NFC / Wi-Fi 6", safetyStandard: "UKCA / CE / BIS", warrantyMonths: 12, basePriceUsd: 399, originNote: "Clean Android, Glyph interface, zero bloat" },

  // Flagship & iOS Smartphones (4)
  { sku: "ELC-SMP-01", name: "iPhone 16 Pro Max (Unlocked)", category: "smartphones", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple A18 Pro (3nm)", displaySpec: '6.9" Super Retina XDR 120Hz', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Desert Titanium", "Natural Titanium", "Black Titanium", "White Titanium"], connectivity: "5G / eSIM / Wi-Fi 7 / Satellite", safetyStandard: "FCC / CE / UL / BIS", warrantyMonths: 12, basePriceUsd: 1199, originNote: "Camera Control, 4K120 Dolby Vision" },
  { sku: "ELC-SMP-02", name: "iPhone 16 (Global Dual-eSIM)", category: "smartphones", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple A18 (3nm)", displaySpec: '6.1" Super Retina XDR OLED', storageOptions: ["128 GB", "256 GB", "512 GB"], colorOptions: ["Black", "White", "Ultramarine", "Teal"], connectivity: "5G / Dual eSIM / Wi-Fi 7", safetyStandard: "FCC / CE / BIS / TELEC", warrantyMonths: 12, basePriceUsd: 799, originNote: "Action button, all-day battery, MagSafe" },
  { sku: "ELC-SMP-03", name: "Oppo Find X8 Pro 5G", category: "smartphones", brandCode: "OPPO", brandName: "Oppo", processorSpec: "Dimensity 9400 · 16GB RAM", displaySpec: '6.78" LTPO AMOLED 120Hz', storageOptions: ["256 GB", "512 GB"], colorOptions: ["Pearl White", "Space Black"], connectivity: "5G / Dual SIM / Wi-Fi 7", safetyStandard: "CE / BIS / RoHS", warrantyMonths: 12, basePriceUsd: 929, originNote: "Dual periscope zoom & 80W SuperVOOC" },
  { sku: "ELC-SMP-04", name: "Motorola Razr 50 Ultra Flip", category: "smartphones", brandCode: "MOTO", brandName: "Motorola", processorSpec: "Snapdragon 8s Gen 3 · 12GB RAM", displaySpec: '6.9" pOLED + 4.0" Cover', storageOptions: ["256 GB", "512 GB"], colorOptions: ["Midnight Blue", "Peach Fuzz", "Spring Green"], connectivity: "5G / eSIM / Wi-Fi 7", safetyStandard: "FCC / CE / Anatel", warrantyMonths: 12, basePriceUsd: 899, originNote: "Pocket-sized flip flagship smartphone" },

  // Feature / Mobile / Rugged Phones (4)
  { sku: "ELC-FTR-01", name: "Nokia 3210 4G Classic Mobile", category: "feature_phones", brandCode: "NOKA", brandName: "Nokia / HMD", processorSpec: "Unisoc T107 VoLTE", displaySpec: '2.4" QVGA Color', storageOptions: ["128 MB + microSD"], colorOptions: ["Grunge Black", "Scuba Blue", "Y2K Gold"], connectivity: "4G LTE VoLTE / Dual SIM / FM", safetyStandard: "CE / BIS / FCC", warrantyMonths: 12, basePriceUsd: 69, originNote: "Removable battery, Snake & USB-C" },
  { sku: "ELC-FTR-02", name: "Nokia 105 4G Emergency Keypad", category: "feature_phones", brandCode: "NOKA", brandName: "Nokia / HMD", processorSpec: "Long-Life VoLTE Chip", displaySpec: '1.8" High-Contrast', storageOptions: ["Standard"], colorOptions: ["Charcoal", "Ocean Blue"], connectivity: "4G VoLTE / Dual SIM / Torch", safetyStandard: "CE / BIS / RoHS", warrantyMonths: 12, basePriceUsd: 39, originNote: "14-day standby, crystal voice calls" },
  { sku: "ELC-FTR-03", name: "FieldGuard Rugged 5G Satellite Phone", category: "feature_phones", brandCode: "CATR", brandName: "Bullitt / Rugged", processorSpec: "Dimensity 7050 · 8GB RAM", displaySpec: '6.58" Gorilla Victus Glove-Touch', storageOptions: ["256 GB"], colorOptions: ["Industrial Black", "Safety Orange"], connectivity: "5G / 2-Way Satellite SOS / NFC", safetyStandard: "IP68 / IP69K / MIL-STD-810H", warrantyMonths: 24, basePriceUsd: 549, originNote: "Built for marine, mining & field crews" },
  { sku: "ELC-FTR-04", name: "Realme C67 5G Everyday Phone", category: "feature_phones", brandCode: "REAL", brandName: "Realme", processorSpec: "Dimensity 6100+ · 6GB RAM", displaySpec: '6.72" FHD+ 120Hz', storageOptions: ["128 GB", "256 GB"], colorOptions: ["Dark Purple", "Sunny Oasis"], connectivity: "5G / Dual SIM / 3.5mm Jack", safetyStandard: "BIS / CE / RoHS", warrantyMonths: 12, basePriceUsd: 169, originNote: "Affordable 5G upgrade with 5000mAh battery" },

  // Laptops & Ultrabooks (7)
  { sku: "ELC-LPT-01", name: 'MacBook Air 15" (M3 Chip)', category: "laptops", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple M3 (8-Core CPU / 10-Core GPU)", displaySpec: '15.3" Liquid Retina', storageOptions: ["256 GB SSD", "512 GB SSD", "1 TB SSD"], colorOptions: ["Midnight", "Starlight", "Space Gray", "Silver"], connectivity: "Wi-Fi 6E / Thunderbolt / MagSafe", safetyStandard: "UL / CE / Energy Star", warrantyMonths: 12, basePriceUsd: 1299, originNote: "Silent fanless design, 18-hour battery" },
  { sku: "ELC-LPT-02", name: 'MacBook Pro 16" (M4 Pro)', category: "laptops", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple M4 Pro · 24GB Unified", displaySpec: '16.2" Liquid Retina XDR 120Hz', storageOptions: ["512 GB SSD", "1 TB SSD", "2 TB SSD"], colorOptions: ["Space Black", "Silver"], connectivity: "Wi-Fi 6E / Thunderbolt 5 / HDMI", safetyStandard: "UL / CE / BIS / Energy Star", warrantyMonths: 12, basePriceUsd: 2499, originNote: "Flagship dev, video & 3D studio laptop" },
  { sku: "ELC-LPT-03", name: "Dell XPS 14 OLED Ultrabook", category: "laptops", brandCode: "DELL", brandName: "Dell", processorSpec: "Intel Core Ultra 7 · 32GB RAM", displaySpec: '14.5" 3.2K OLED Touch', storageOptions: ["512 GB SSD", "1 TB SSD", "2 TB SSD"], colorOptions: ["Graphite", "Platinum"], connectivity: "Wi-Fi 7 / 3x Thunderbolt 4", safetyStandard: "UL / CE / EPEAT Gold", warrantyMonths: 12, basePriceUsd: 1699, originNote: "CNC aluminum precision chassis" },
  { sku: "ELC-LPT-04", name: "Lenovo ThinkPad X1 Carbon Gen 12", category: "laptops", brandCode: "LENV", brandName: "Lenovo", processorSpec: "Intel Core Ultra 7 vPro · 32GB", displaySpec: '14" 2.8K OLED Anti-Glare', storageOptions: ["512 GB SSD", "1 TB SSD", "2 TB SSD"], colorOptions: ["Deep Black Carbon"], connectivity: "Wi-Fi 7 / Optional 5G / TB4", safetyStandard: "MIL-STD-810H / CE / UL", warrantyMonths: 36, basePriceUsd: 1849, originNote: "Enterprise keyboard, 1.09 kg featherweight" },
  { sku: "ELC-LPT-05", name: "HP Spectre x360 14 2-in-1", category: "laptops", brandCode: "HP", brandName: "HP", processorSpec: "Intel Core Ultra 7 · 16GB RAM", displaySpec: '14" 2.8K OLED 120Hz Touch', storageOptions: ["512 GB SSD", "1 TB SSD"], colorOptions: ["Nightfall Black", "Slate Blue"], connectivity: "Wi-Fi 7 / TB4 / 9MP Webcam", safetyStandard: "UL / CE / Energy Star", warrantyMonths: 12, basePriceUsd: 1449, originNote: "360° convertible hinge + stylus included" },
  { sku: "ELC-LPT-06", name: "Asus ROG Zephyrus G16 Gaming", category: "laptops", brandCode: "ASUS", brandName: "Asus", processorSpec: "Core Ultra 9 · RTX 4070 · 32GB", displaySpec: '16" 240Hz ROG Nebula OLED', storageOptions: ["1 TB SSD", "2 TB SSD"], colorOptions: ["Eclipse Gray", "Platinum White"], connectivity: "Wi-Fi 6E / TB4 / HDMI 2.1", safetyStandard: "CE / FCC / UL", warrantyMonths: 24, basePriceUsd: 1999, originNote: "Ultra-slim aluminum esports & AI rig" },
  { sku: "ELC-LPT-07", name: "Microsoft Surface Laptop 7 (Copilot+)", category: "laptops", brandCode: "MSFT", brandName: "Microsoft", processorSpec: "Snapdragon X Elite · 16GB RAM", displaySpec: '13.8" PixelSense Flow 120Hz', storageOptions: ["256 GB SSD", "512 GB SSD", "1 TB SSD"], colorOptions: ["Graphite", "Sapphire", "Dune", "Platinum"], connectivity: "Wi-Fi 7 / USB4 / Surface Connect", safetyStandard: "FCC / CE / Energy Star", warrantyMonths: 12, basePriceUsd: 1099, originNote: "20-hour battery with NPU AI acceleration" },

  // Desktops & Workstations (4)
  { sku: "ELC-DSK-01", name: 'iMac 24" 4.5K All-in-One (M4)', category: "desktops", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple M4 · 16GB Unified", displaySpec: '24" 4.5K Retina (500 nits)', storageOptions: ["256 GB SSD", "512 GB SSD", "1 TB SSD"], colorOptions: ["Silver", "Blue", "Green", "Pink"], connectivity: "Wi-Fi 6E / Thunderbolt 4 / Gigabit", safetyStandard: "UL / CE / Energy Star", warrantyMonths: 12, basePriceUsd: 1399, originNote: "Includes color-matched keyboard & mouse" },
  { sku: "ELC-DSK-02", name: "Mac Studio M2 Max Workstation", category: "desktops", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple M2 Max · 32GB Unified", displaySpec: "Supports 5× Pro Displays", storageOptions: ["512 GB SSD", "1 TB SSD", "2 TB SSD"], colorOptions: ["Brushed Silver"], connectivity: "10Gb Ethernet / 4× TB4 / Wi-Fi 6E", safetyStandard: "UL / CE / RoHS", warrantyMonths: 12, basePriceUsd: 1999, originNote: "Compact powerhouse for studios & dev teams" },
  { sku: "ELC-DSK-03", name: "Dell OptiPlex Tower Office Desktop", category: "desktops", brandCode: "DELL", brandName: "Dell", processorSpec: "Intel Core i7-14700 · 32GB DDR5", displaySpec: "DisplayPort × 3 (Monitor opt.)", storageOptions: ["512 GB NVMe", "1 TB NVMe"], colorOptions: ["Matte Charcoal"], connectivity: "2.5Gb LAN / Wi-Fi 6E / USB-C", safetyStandard: "UL / CE / BIS / EPEAT", warrantyMonths: 36, basePriceUsd: 1049, originNote: "Tool-less enterprise upgradeable PC" },
  { sku: "ELC-DSK-04", name: "MSI Creator & AI RTX 4080 Tower", category: "desktops", brandCode: "MSI", brandName: "MSI", processorSpec: "Core i9-14900K · RTX 4080 Super · 64GB", displaySpec: "4× 4K/8K HDMI/DP Outputs", storageOptions: ["2 TB NVMe", "4 TB NVMe"], colorOptions: ["Obsidian Steel"], connectivity: "Wi-Fi 7 / 2.5Gb LAN / USB4", safetyStandard: "CE / FCC / UL 62368", warrantyMonths: 24, basePriceUsd: 2899, originNote: "Liquid-cooled local AI, CAD & 4K edit rig" },

  // Tablets, Monitors & Accessories (4)
  { sku: "ELC-ACC-01", name: 'iPad Pro 13" OLED (M4)', category: "tablets_accessories", brandCode: "APPL", brandName: "Apple", processorSpec: "Apple M4 (9-Core / 10-Core)", displaySpec: '13" Ultra Retina Tandem OLED', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Space Black", "Silver"], connectivity: "Wi-Fi 6E / Optional 5G eSIM", safetyStandard: "FCC / CE / BIS", warrantyMonths: 12, basePriceUsd: 1299, originNote: "5.1mm thin pro tablet & sketching canvas" },
  { sku: "ELC-ACC-02", name: "Galaxy Tab S10 Ultra + S-Pen", category: "tablets_accessories", brandCode: "SAMS", brandName: "Samsung", processorSpec: "Dimensity 9300+ · 12GB RAM", displaySpec: '14.6" Dynamic AMOLED 2X 120Hz', storageOptions: ["256 GB", "512 GB", "1 TB"], colorOptions: ["Moonstone Gray", "Platinum Silver"], connectivity: "Wi-Fi 7 / Optional 5G / DeX", safetyStandard: "IP68 / CE / FCC", warrantyMonths: 12, basePriceUsd: 1149, originNote: "Waterproof laptop-replacement Android tab" },
  { sku: "ELC-ACC-03", name: 'Dell UltraSharp 32" 4K USB-C Hub Monitor', category: "tablets_accessories", brandCode: "DELL", brandName: "Dell", processorSpec: "IPS Black 2000:1 · 98% DCI-P3", displaySpec: '32" 3840×2160 120Hz', storageOptions: ["Standard Stand"], colorOptions: ["Platinum Silver"], connectivity: "90W USB-C PD / RJ45 / KVM", safetyStandard: "Energy Star / TÜV EyeSafe", warrantyMonths: 36, basePriceUsd: 799, originNote: "Single-cable docking display for laptops" },
  { sku: "ELC-ACC-04", name: "Sony WH-1000XM5 ANC Headphones", category: "tablets_accessories", brandCode: "SONY", brandName: "Sony", processorSpec: "Dual QN1 + V1 ANC Processors", displaySpec: "30-Hour Battery · LDAC Hi-Res", storageOptions: ["Carry Case Included"], colorOptions: ["Black", "Platinum Silver", "Midnight Blue"], connectivity: "Bluetooth 5.2 Multipoint / 3.5mm", safetyStandard: "CE / FCC / TELEC", warrantyMonths: 12, basePriceUsd: 349, originNote: "Industry-leading noise cancellation" },
];

export const ELECTRONICS_ITEM_BY_SKU: Record<string, ElectronicsItem> = Object.fromEntries(
  ELECTRONICS_ITEMS.map((i) => [i.sku, i]),
);

export const ELECTRONICS_ADDONS: ElectronicsAddon[] = [
  { sku: "ELC-WAR-01", name: "GCC Global Care+ 2-Year Extended Warranty", unitLabel: "per device", basePriceUsd: 79, perItem: true },
  { sku: "ELC-ACC-DMG", name: "Accidental Drop & Liquid Spill Protection (1Y)", unitLabel: "per device", basePriceUsd: 59, perItem: true },
  { sku: "ELC-CHG-01", name: "100W Universal GaN Travel Charger & Braided Cable", unitLabel: "per device", basePriceUsd: 45, perItem: true },
  { sku: "ELC-CSE-01", name: "Tempered Glass + Shockproof Case / Neoprene Sleeve", unitLabel: "per device", basePriceUsd: 34, perItem: true },
  { sku: "ELC-SET-01", name: "Pre-Setup, OS Update & Secure Data Migration", unitLabel: "per order", basePriceUsd: 29, perItem: false },
  { sku: "ELC-BOX-01", name: "Tamper-Proof Anti-Static Armored Shipping Box", unitLabel: "per order", basePriceUsd: 14, perItem: false },
];

export const ELECTRONICS_ADDON_BY_SKU: Record<string, ElectronicsAddon> = Object.fromEntries(
  ELECTRONICS_ADDONS.map((a) => [a.sku, a]),
);

interface FlagshipStoreOverride {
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

const FLAGSHIP_STORES: Record<string, FlagshipStoreOverride> = {
  IN: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Mumbai BKC Electronics & Mobility Hub", city: "Mumbai", std: "BIS CRS / WPC India", taxPct: 18, deliveryFee: 6, mult: 0.96, hours: "10:00–21:30" },
  US: { brandCode: "APPL", brandName: "Apple", storeName: "Fifth Avenue & Silicon Valley Tech Depot", city: "New York", std: "FCC / UL 62368-1", taxPct: 8.875, deliveryFee: 12, mult: 1.0, hours: "10:00–21:00" },
  GB: { brandCode: "NTHG", brandName: "Nothing", storeName: "London Soho Flagship Electronics House", city: "London", std: "UKCA / RoHS / WEEE", taxPct: 20, deliveryFee: 11, mult: 1.04, hours: "09:30–20:30" },
  DE: { brandCode: "DELL", brandName: "Dell", storeName: "Berlin Alexanderplatz Computing Center", city: "Berlin", std: "CE / RoHS / GS Mark", taxPct: 19, deliveryFee: 10, mult: 1.03, hours: "10:00–20:00" },
  FR: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Paris Opéra Digital & Laptop Gallery", city: "Paris", std: "CE / ANFR / RoHS", taxPct: 20, deliveryFee: 10, mult: 1.04, hours: "10:00–20:30" },
  JP: { brandCode: "SONY", brandName: "Sony", storeName: "Tokyo Akihabara Pro Tech Flagship", city: "Tokyo", std: "PSE / TELEC Japan", taxPct: 10, deliveryFee: 9, mult: 0.97, hours: "10:30–21:00" },
  KR: { brandCode: "SAMS", brandName: "Samsung", storeName: "Seoul Gangnam Galaxy & PC Center", city: "Seoul", std: "KC Radio & Safety", taxPct: 10, deliveryFee: 8, mult: 0.95, hours: "10:00–21:00" },
  CN: { brandCode: "XIAO", brandName: "Xiaomi", storeName: "Shenzhen Huaqiangbei Global Tech Mall", city: "Shenzhen", std: "CCC / SRRC China", taxPct: 13, deliveryFee: 7, mult: 0.9, hours: "10:00–22:00" },
  AE: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Dubai Mall Electronics & Mobility Hub", city: "Dubai", std: "TDRA / ESMA UAE", taxPct: 5, deliveryFee: 9, mult: 0.98, hours: "10:00–23:00" },
  SA: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Riyadh Olaya Digital Superstore", city: "Riyadh", std: "SASO / CST Saudi", taxPct: 15, deliveryFee: 9, mult: 0.99, hours: "10:00–23:00" },
  SG: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Singapore Funan Global Tech Flagship", city: "Singapore", std: "IMDA / Safety Mark SG", taxPct: 9, deliveryFee: 9, mult: 0.99, hours: "10:00–22:00" },
  AU: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Sydney Pitt Street Tech Emporium", city: "Sydney", std: "RCM / ACMA Australia", taxPct: 10, deliveryFee: 12, mult: 1.03, hours: "09:30–20:00" },
  CA: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Toronto Eaton Centre Computing Hub", city: "Toronto", std: "ISED / CSA Canada", taxPct: 13, deliveryFee: 11, mult: 1.01, hours: "10:00–21:00" },
  BR: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "São Paulo Paulista Electronics Plaza", city: "São Paulo", std: "ANATEL / INMETRO", taxPct: 17, deliveryFee: 10, mult: 1.05, hours: "10:00–21:00" },
  ZA: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Johannesburg Sandton Tech & PC Hub", city: "Johannesburg", std: "ICASA / SABS / NRCS", taxPct: 15, deliveryFee: 10, mult: 0.97, hours: "09:00–20:00" },
  NG: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Lagos Ikeja Computer Village Certified", city: "Lagos", std: "NCC / SONCAP Nigeria", taxPct: 7.5, deliveryFee: 9, mult: 0.96, hours: "09:00–19:30" },
  CH: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Zurich Bahnhofstrasse Tech Gallery", city: "Zurich", std: "CE / BAKOM / ESTI", taxPct: 8.1, deliveryFee: 14, mult: 1.08, hours: "09:30–19:00" },
  ES: { brandCode: "GCCT", brandName: "GCC Global Tech", storeName: "Madrid Callao Mobility & PC Store", city: "Madrid", std: "CE / RoHS / WEEE", taxPct: 21, deliveryFee: 10, mult: 1.02, hours: "10:00–21:30" },
};

const REGION_DEFAULTS: Record<string, { std: string; taxPct: number; deliveryFee: number; mult: number }> = {
  Europe: { std: "CE / RoHS / WEEE", taxPct: 19, deliveryFee: 10, mult: 1.03 },
  Asia: { std: "IEC 62368-1 / Regional", taxPct: 11, deliveryFee: 8, mult: 0.95 },
  Africa: { std: "IEC 62368-1 / ITU Radio", taxPct: 14, deliveryFee: 10, mult: 0.96 },
  "North America": { std: "FCC / UL 62368-1", taxPct: 9, deliveryFee: 12, mult: 1.0 },
  "South America": { std: "CITEL / IEC 62368-1", taxPct: 16, deliveryFee: 10, mult: 1.04 },
  Oceania: { std: "RCM / IEC 62368-1", taxPct: 10, deliveryFee: 12, mult: 1.02 },
};

const PRIMARY_STORES: ElectronicsStore[] = COUNTRIES.map((c) => {
  const ov = FLAGSHIP_STORES[c.code];
  if (ov) {
    return {
      storeId: `${c.code}-ELC-01`,
      brandCode: ov.brandCode,
      brandName: ov.brandName,
      storeName: ov.storeName,
      city: ov.city,
      countryCode: c.code,
      countryName: c.name,
      region: c.region,
      currency: c.currency,
      safetyStd: ov.std,
      taxPct: ov.taxPct,
      deliveryFeeUsd: ov.deliveryFee,
      priceMultiplier: ov.mult,
      openHours: ov.hours,
      isFlagship: true,
    };
  }
  const rd = REGION_DEFAULTS[c.region] ?? REGION_DEFAULTS.Europe;
  return {
    storeId: `${c.code}-ELC-01`,
    brandCode: "GCCT",
    brandName: "GCC Global Tech",
    storeName: `GCC Electronics & Computing — ${c.name}`,
    city: c.name,
    countryCode: c.code,
    countryName: c.name,
    region: c.region,
    currency: c.currency,
    safetyStd: rd.std,
    taxPct: rd.taxPct,
    deliveryFeeUsd: rd.deliveryFee,
    priceMultiplier: rd.mult,
    openHours: "10:00–21:00",
    isFlagship: false,
  };
});

const EXTRA_STORES: ElectronicsStore[] = [
  { storeId: "IN-BLR-02", brandCode: "LENV", brandName: "Lenovo", storeName: "Bengaluru Indiranagar Laptop & Workstation Studio", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", safetyStd: "BIS CRS / WPC India", taxPct: 18, deliveryFeeUsd: 5, priceMultiplier: 0.95, openHours: "10:00–21:00", isFlagship: true },
  { storeId: "IN-DEL-03", brandCode: "SAMS", brandName: "Samsung", storeName: "New Delhi Connaught Place Galaxy Experience", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", safetyStd: "BIS CRS / WPC India", taxPct: 18, deliveryFeeUsd: 5, priceMultiplier: 0.96, openHours: "10:30–21:30", isFlagship: true },
  { storeId: "US-SFO-02", brandCode: "GOOG", brandName: "Google", storeName: "San Francisco Bay Area Pixel & Android Hub", city: "San Francisco", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", safetyStd: "FCC / UL 62368-1", taxPct: 8.625, deliveryFeeUsd: 12, priceMultiplier: 1.0, openHours: "10:00–20:00", isFlagship: true },
  { storeId: "AE-AUH-02", brandCode: "APPL", brandName: "Apple", storeName: "Abu Dhabi Yas Mall Mobility & Mac Store", city: "Abu Dhabi", countryCode: "AE", countryName: "United Arab Emirates", region: "Asia", currency: "AED", safetyStd: "TDRA / ESMA UAE", taxPct: 5, deliveryFeeUsd: 9, priceMultiplier: 0.98, openHours: "10:00–22:30", isFlagship: true },
  { storeId: "DE-MUC-02", brandCode: "ASUS", brandName: "Asus", storeName: "Munich Marienplatz Creator & ROG Center", city: "Munich", countryCode: "DE", countryName: "Germany", region: "Europe", currency: "EUR", safetyStd: "CE / RoHS / GS Mark", taxPct: 19, deliveryFeeUsd: 10, priceMultiplier: 1.03, openHours: "10:00–20:00", isFlagship: true },
  { storeId: "GB-MAN-02", brandCode: "MSFT", brandName: "Microsoft", storeName: "Manchester Arndale Surface & PC Hub", city: "Manchester", countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", safetyStd: "UKCA / RoHS / WEEE", taxPct: 20, deliveryFeeUsd: 11, priceMultiplier: 1.03, openHours: "09:30–20:00", isFlagship: true },
];

export const ALL_ELECTRONICS_STORES: ElectronicsStore[] = [...PRIMARY_STORES, ...EXTRA_STORES];

export const ELECTRONICS_STORE_BY_ID: Record<string, ElectronicsStore> = Object.fromEntries(
  ALL_ELECTRONICS_STORES.map((s) => [s.storeId, s]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function quoteElectronicsOrder(input: {
  storeId: string;
  fulfillmentMode: ElectronicsFulfillmentMode;
  items: ElectronicsLineInput[];
  addons?: ElectronicsAddonLineInput[];
  coinUsd?: number;
}) {
  const store = ELECTRONICS_STORE_BY_ID[input.storeId];
  if (!store) return null;

  const lineItems: {
    sku: string;
    name: string;
    brandName: string;
    category: ElectronicsCategoryId;
    selectedStorage: string;
    selectedColor: string;
    warrantyMonths: number;
    safetyStandard: string;
    quantity: number;
    unitPriceUsd: number;
    lineTotalUsd: number;
  }[] = [];

  for (const line of input.items) {
    const item = ELECTRONICS_ITEM_BY_SKU[line.sku];
    if (!item) continue;
    const qty = Math.min(20, Math.max(1, Math.floor(line.quantity)));
    const selectedStorage =
      line.selectedStorage && item.storageOptions.includes(line.selectedStorage)
        ? line.selectedStorage
        : item.storageOptions[0];
    const selectedColor =
      line.selectedColor && item.colorOptions.includes(line.selectedColor)
        ? line.selectedColor
        : item.colorOptions[0];
    const storageIdx = Math.max(0, item.storageOptions.indexOf(selectedStorage));
    const storageMult = storageIdx === 0 ? 1 : storageIdx === 1 ? 1.14 : storageIdx === 2 ? 1.3 : 1.48;
    const unitPriceUsd = round2(item.basePriceUsd * storageMult * store.priceMultiplier);
    lineItems.push({
      sku: item.sku,
      name: item.name,
      brandName: item.brandName,
      category: item.category,
      selectedStorage,
      selectedColor,
      warrantyMonths: item.warrantyMonths,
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
    const addon = ELECTRONICS_ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const qty = addon.perItem ? itemCount : Math.min(5, Math.max(1, Math.floor(line.quantity || 1)));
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
      : input.fulfillmentMode === "trade_in_appointment"
        ? 0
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
