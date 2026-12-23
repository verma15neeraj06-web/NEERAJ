import { COIN_USD } from "./gcc";

export type FuelBrand = {
  code: string;
  name: string;
  countryCode: string;
  region: "Asia" | "Middle East" | "Europe" | "North America" | "South America" | "Africa" | "Oceania";
  networkType: "National Oil Co." | "Global Major" | "Gas & CNG Utility" | "Regional Forecourt";
  stationsCountGlobal: number;
};

export type FuelGrade = {
  id:
    | "unleaded_91"
    | "super_95"
    | "high_octane_98"
    | "diesel_b7"
    | "premium_diesel"
    | "cng"
    | "lpg_autogas"
    | "lng"
    | "ev_dc_fast"
    | "hydrogen_h2"
    | "cooking_lpg";
  label: string;
  shortLabel: string;
  category: "Petrol / Gasoline" | "Diesel" | "Gaseous Fuel" | "EV & Hydrogen";
  unit: "L" | "kg" | "kWh";
  baseUsdPerUnit: number;
  specNote: string;
};

export type FuelStation = {
  stationId: string;
  brandCode: string;
  brandName: string;
  stationName: string;
  highwayOrDistrict: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: FuelBrand["region"];
  pumpCount: number;
  open24Hours: boolean;
  supportsGccQr: boolean;
  priceMultiplier: number;
  availableGrades: FuelGrade["id"][];
};

export const FUEL_GRADES: FuelGrade[] = [
  {
    id: "unleaded_91",
    label: "Regular Petrol / Unleaded (91 RON / 87 AKI)",
    shortLabel: "Petrol 91",
    category: "Petrol / Gasoline",
    unit: "L",
    baseUsdPerUnit: 1.12,
    specNote: "EN 228 / ASTM D4814 compliant · E10 blend ready",
  },
  {
    id: "super_95",
    label: "Super Euro Petrol (95 RON)",
    shortLabel: "Super 95",
    category: "Petrol / Gasoline",
    unit: "L",
    baseUsdPerUnit: 1.24,
    specNote: "High-detergent additive package · BS-VI / Euro 6",
  },
  {
    id: "high_octane_98",
    label: "Performance Petrol (98–100 RON / V-Power)",
    shortLabel: "Octane 98+",
    category: "Petrol / Gasoline",
    unit: "L",
    baseUsdPerUnit: 1.42,
    specNote: "Friction-modified high-compression gasoline",
  },
  {
    id: "diesel_b7",
    label: "Ultra-Low Sulfur Diesel (ULSD / Euro 6 B7)",
    shortLabel: "Diesel ULSD",
    category: "Diesel",
    unit: "L",
    baseUsdPerUnit: 1.18,
    specNote: "< 10 ppm sulfur · Commercial & passenger diesel",
  },
  {
    id: "premium_diesel",
    label: "Performance / Winterized Diesel",
    shortLabel: "Pro Diesel",
    category: "Diesel",
    unit: "L",
    baseUsdPerUnit: 1.32,
    specNote: "High cetane > 55 · Cold-flow protection",
  },
  {
    id: "cng",
    label: "Compressed Natural Gas (CNG Auto)",
    shortLabel: "CNG Gas",
    category: "Gaseous Fuel",
    unit: "kg",
    baseUsdPerUnit: 0.94,
    specNote: "200–250 bar pipeline methane forecourt dispenser",
  },
  {
    id: "lpg_autogas",
    label: "Autogas LPG (Vehicle Pump)",
    shortLabel: "Autogas LPG",
    category: "Gaseous Fuel",
    unit: "L",
    baseUsdPerUnit: 0.78,
    specNote: "EN 589 automotive propane/butane mix",
  },
  {
    id: "lng",
    label: "Liquefied Natural Gas (LNG Heavy Transport)",
    shortLabel: "Fleet LNG",
    category: "Gaseous Fuel",
    unit: "kg",
    baseUsdPerUnit: 1.05,
    specNote: "Cryogenic corridor dispenser for long-haul freight",
  },
  {
    id: "cooking_lpg",
    label: "Domestic / Commercial LPG Cylinder Refill",
    shortLabel: "LPG Cylinder",
    category: "Gaseous Fuel",
    unit: "kg",
    baseUsdPerUnit: 0.88,
    specNote: "Authorized 14.2 kg / 19 kg safety-sealed cylinder exchange",
  },
  {
    id: "ev_dc_fast",
    label: "Ultra-Fast DC Charging (150–350 kW CCS2)",
    shortLabel: "EV Fast Charge",
    category: "EV & Hydrogen",
    unit: "kWh",
    baseUsdPerUnit: 0.36,
    specNote: "Plug & Charge forecourt bay · 800V architecture",
  },
  {
    id: "hydrogen_h2",
    label: "Compressed Green Hydrogen (700 bar H2)",
    shortLabel: "Hydrogen H2",
    category: "EV & Hydrogen",
    unit: "kg",
    baseUsdPerUnit: 9.8,
    specNote: "SAE J2601 zero-emission fuel-cell nozzle",
  },
];

export const FUEL_BRANDS: FuelBrand[] = [
  // India & South Asia
  { code: "IOCL", name: "IndianOil", countryCode: "IN", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 37500 },
  { code: "BPCL", name: "Bharat Petroleum", countryCode: "IN", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 21800 },
  { code: "HPCL", name: "Hindustan Petroleum", countryCode: "IN", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 22000 },
  { code: "NYRA", name: "Nayara Energy", countryCode: "IN", region: "Asia", networkType: "Regional Forecourt", stationsCountGlobal: 6600 },
  { code: "JIOBP", name: "Jio-bp", countryCode: "IN", region: "Asia", networkType: "Regional Forecourt", stationsCountGlobal: 1850 },
  { code: "IGL", name: "Indraprastha Gas (IGL CNG)", countryCode: "IN", region: "Asia", networkType: "Gas & CNG Utility", stationsCountGlobal: 890 },
  { code: "MGL", name: "Mahanagar Gas (MGL CNG)", countryCode: "IN", region: "Asia", networkType: "Gas & CNG Utility", stationsCountGlobal: 360 },
  { code: "ATGL", name: "Adani Total Gas", countryCode: "IN", region: "Asia", networkType: "Gas & CNG Utility", stationsCountGlobal: 560 },
  // Global Majors & Europe
  { code: "SHEL", name: "Shell", countryCode: "GB", region: "Europe", networkType: "Global Major", stationsCountGlobal: 47000 },
  { code: "BP", name: "bp", countryCode: "GB", region: "Europe", networkType: "Global Major", stationsCountGlobal: 21100 },
  { code: "TTE", name: "TotalEnergies", countryCode: "FR", region: "Europe", networkType: "Global Major", stationsCountGlobal: 14600 },
  { code: "ESSO", name: "Esso / ExxonMobil", countryCode: "US", region: "North America", networkType: "Global Major", stationsCountGlobal: 20500 },
  { code: "ENI", name: "Eni Live / Agip", countryCode: "IT", region: "Europe", networkType: "Global Major", stationsCountGlobal: 5100 },
  { code: "REPS", name: "Repsol", countryCode: "ES", region: "Europe", networkType: "Regional Forecourt", stationsCountGlobal: 4700 },
  { code: "OMV", name: "OMV", countryCode: "DE", region: "Europe", networkType: "Regional Forecourt", stationsCountGlobal: 1700 },
  { code: "CRLK", name: "Circle K", countryCode: "CA", region: "Europe", networkType: "Regional Forecourt", stationsCountGlobal: 14800 },
  { code: "ORLN", name: "PKN Orlen", countryCode: "DE", region: "Europe", networkType: "Regional Forecourt", stationsCountGlobal: 3500 },
  // Middle East & Africa
  { code: "ADNC", name: "ADNOC Distribution", countryCode: "AE", region: "Middle East", networkType: "National Oil Co.", stationsCountGlobal: 840 },
  { code: "ENOC", name: "ENOC / EPPCO", countryCode: "AE", region: "Middle East", networkType: "National Oil Co.", stationsCountGlobal: 220 },
  { code: "ARMC", name: "Aramco / Tas'helat", countryCode: "SA", region: "Middle East", networkType: "National Oil Co.", stationsCountGlobal: 1200 },
  { code: "WOQD", name: "WOQOD", countryCode: "QA", region: "Middle East", networkType: "National Oil Co.", stationsCountGlobal: 130 },
  { code: "SASL", name: "Sasol", countryCode: "ZA", region: "Africa", networkType: "Regional Forecourt", stationsCountGlobal: 410 },
  { code: "ENGN", name: "Engen Petroleum", countryCode: "ZA", region: "Africa", networkType: "Regional Forecourt", stationsCountGlobal: 1300 },
  { code: "NNPC", name: "NNPC Retail", countryCode: "NG", region: "Africa", networkType: "National Oil Co.", stationsCountGlobal: 900 },
  // North & South America
  { code: "CHEV", name: "Chevron / Texaco", countryCode: "US", region: "North America", networkType: "Global Major", stationsCountGlobal: 19500 },
  { code: "MPC", name: "Marathon", countryCode: "US", region: "North America", networkType: "Regional Forecourt", stationsCountGlobal: 7200 },
  { code: "SUN", name: "Sunoco", countryCode: "US", region: "North America", networkType: "Regional Forecourt", stationsCountGlobal: 5300 },
  { code: "PCAN", name: "Petro-Canada", countryCode: "CA", region: "North America", networkType: "National Oil Co.", stationsCountGlobal: 1600 },
  { code: "PEMX", name: "Pemex", countryCode: "MX", region: "North America", networkType: "National Oil Co.", stationsCountGlobal: 7200 },
  { code: "BR", name: "Vibra / Petrobras", countryCode: "BR", region: "South America", networkType: "National Oil Co.", stationsCountGlobal: 8200 },
  // Asia-Pacific & Oceania
  { code: "PETR", name: "Petronas", countryCode: "MY", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 1100 },
  { code: "SNPC", name: "Sinopec", countryCode: "CN", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 30900 },
  { code: "CNPC", name: "PetroChina", countryCode: "CN", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 22600 },
  { code: "ENES", name: "ENEOS", countryCode: "JP", region: "Asia", networkType: "Regional Forecourt", stationsCountGlobal: 12100 },
  { code: "AMPL", name: "Ampol / Caltex", countryCode: "AU", region: "Oceania", networkType: "Regional Forecourt", stationsCountGlobal: 1850 },
  { code: "PRTM", name: "Pertamina", countryCode: "ID", region: "Asia", networkType: "National Oil Co.", stationsCountGlobal: 6800 },
];

export const FUEL_STATIONS: FuelStation[] = [
  // India Domestic & Highway Forecourts
  { stationId: "IN-DEL-IOCL-01", brandCode: "IOCL", brandName: "IndianOil", stationName: "IndianOil Connaught Circus Swagat Plaza", highwayOrDistrict: "Connaught Place / NH-44", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.96, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "ev_dc_fast", "cooking_lpg"] },
  { stationId: "IN-DEL-IGL-02", brandCode: "IGL", brandName: "Indraprastha Gas (IGL CNG)", stationName: "IGL Sarai Kale Khan Mega CNG Hub", highwayOrDistrict: "Ring Road / Delhi-Meerut Expy", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.89, availableGrades: ["cng", "lng", "cooking_lpg"] },
  { stationId: "IN-BOM-BPCL-01", brandCode: "BPCL", brandName: "Bharat Petroleum", stationName: "BPCL BKC Pure for Sure Forecourt", highwayOrDistrict: "Bandra-Kurla Complex", city: "Mumbai", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.98, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "ev_dc_fast"] },
  { stationId: "IN-BOM-MGL-02", brandCode: "MGL", brandName: "Mahanagar Gas (MGL CNG)", stationName: "MGL Eastern Express CNG Terminal", highwayOrDistrict: "Vikhroli East / EEH", city: "Mumbai", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 10, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.88, availableGrades: ["cng", "cooking_lpg"] },
  { stationId: "IN-BLR-SHEL-01", brandCode: "SHEL", brandName: "Shell", stationName: "Shell Hebbal Airport Expressway", highwayOrDistrict: "NH-44 Airport Corridor", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.03, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "premium_diesel", "ev_dc_fast"] },
  { stationId: "IN-HYD-HPCL-01", brandCode: "HPCL", brandName: "Hindustan Petroleum", stationName: "HPCL Madhapur Jubilee Plaza", highwayOrDistrict: "HITEC City Corridor", city: "Hyderabad", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.97, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "lpg_autogas", "ev_dc_fast"] },
  { stationId: "IN-MAA-JIOBP-01", brandCode: "JIOBP", brandName: "Jio-bp", stationName: "Jio-bp Sriperumbudur Mobility Station", highwayOrDistrict: "NH-48 Chennai-Bengaluru Hwy", city: "Chennai", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.95, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "premium_diesel", "cng", "ev_dc_fast"] },
  { stationId: "IN-AMD-ATGL-01", brandCode: "ATGL", brandName: "Adani Total Gas", stationName: "Adani Total SG Highway Energy Hub", highwayOrDistrict: "Sarkhej-Gandhinagar Hwy", city: "Ahmedabad", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.91, availableGrades: ["cng", "lng", "ev_dc_fast", "cooking_lpg"] },
  { stationId: "IN-PNQ-NYRA-01", brandCode: "NYRA", brandName: "Nayara Energy", stationName: "Nayara Mumbai-Pune Expressway Oasis", highwayOrDistrict: "Khalapur Expressway Km 34", city: "Pune", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.96, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "lpg_autogas"] },
  { stationId: "IN-CCU-IOCL-02", brandCode: "IOCL", brandName: "IndianOil", stationName: "IndianOil New Town Airport Link", highwayOrDistrict: "Biswa Bangla Sarani", city: "Kolkata", countryCode: "IN", countryName: "India", region: "Asia", pumpCount: 10, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.97, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "cooking_lpg"] },
  // Middle East Flagship Plazas
  { stationId: "AE-DXB-ENOC-01", brandCode: "ENOC", brandName: "ENOC / EPPCO", stationName: "ENOC Sheikh Zayed Road Service Plaza", highwayOrDistrict: "E11 Sheikh Zayed Rd", city: "Dubai", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", pumpCount: 18, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.68, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "ev_dc_fast"] },
  { stationId: "AE-AUH-ADNC-01", brandCode: "ADNC", brandName: "ADNOC Distribution", stationName: "ADNOC Yas Island Oasis Forecourt", highwayOrDistrict: "Sheikh Khalifa Bin Zayed Hwy", city: "Abu Dhabi", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.67, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "lpg_autogas", "ev_dc_fast"] },
  { stationId: "SA-RUH-ARMC-01", brandCode: "ARMC", brandName: "Aramco / Tas'helat", stationName: "Aramco King Fahd Highway Flagship", highwayOrDistrict: "King Fahd Corridor", city: "Riyadh", countryCode: "SA", countryName: "Saudi Arabia", region: "Middle East", pumpCount: 20, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.58, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "ev_dc_fast"] },
  { stationId: "QA-DOH-WOQD-01", brandCode: "WOQD", brandName: "WOQOD", stationName: "WOQOD Lusail Energy Boulevard", highwayOrDistrict: "Lusail Expressway", city: "Doha", countryCode: "QA", countryName: "Qatar", region: "Middle East", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.56, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "cooking_lpg"] },
  // Europe & UK
  { stationId: "GB-LON-BP-01", brandCode: "BP", brandName: "bp", stationName: "bp M4 Heathrow Gateway Forecourt", highwayOrDistrict: "M4 Junction 4 / Heathrow", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.54, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "premium_diesel", "ev_dc_fast"] },
  { stationId: "GB-LON-SHEL-02", brandCode: "SHEL", brandName: "Shell", stationName: "Shell Fulham Road Recharge & V-Power", highwayOrDistrict: "Fulham SW6", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.56, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "FR-PAR-TTE-01", brandCode: "TTE", brandName: "TotalEnergies", stationName: "TotalEnergies Peripherique Porte Maillot", highwayOrDistrict: "A1 / Boulevard Peripherique", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.49, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "lpg_autogas", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "DE-FRA-OMV-01", brandCode: "OMV", brandName: "OMV", stationName: "OMV A5 Frankfurt Autobahn Raststatte", highwayOrDistrict: "Autobahn A5 Southbound", city: "Frankfurt", countryCode: "DE", countryName: "Germany", region: "Europe", pumpCount: 18, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.48, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "premium_diesel", "cng", "lng", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "NL-AMS-SHEL-01", brandCode: "SHEL", brandName: "Shell", stationName: "Shell Schiphol A4 Transit Hub", highwayOrDistrict: "A4 Motorway Km 9", city: "Amsterdam", countryCode: "NL", countryName: "Netherlands", region: "Europe", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.58, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "lpg_autogas", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "IT-ROM-ENI-01", brandCode: "ENI", brandName: "Eni Live / Agip", stationName: "Eni Live Grande Raccordo Anulare", highwayOrDistrict: "GRA Km 21", city: "Rome", countryCode: "IT", countryName: "Italy", region: "Europe", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.46, availableGrades: ["super_95", "diesel_b7", "cng", "lpg_autogas", "ev_dc_fast"] },
  { stationId: "ES-MAD-REPS-01", brandCode: "REPS", brandName: "Repsol", stationName: "Repsol M-40 Campo de las Naciones", highwayOrDistrict: "M-40 Corridor", city: "Madrid", countryCode: "ES", countryName: "Spain", region: "Europe", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.38, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "lpg_autogas", "cng", "ev_dc_fast"] },
  // North & South America
  { stationId: "US-NYC-ESSO-01", brandCode: "ESSO", brandName: "Esso / ExxonMobil", stationName: "Exxon JFK Belt Parkway Terminal Plaza", highwayOrDistrict: "Belt Pkwy Exit 19", city: "New York", countryCode: "US", countryName: "United States", region: "North America", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.92, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "ev_dc_fast"] },
  { stationId: "US-LAX-CHEV-01", brandCode: "CHEV", brandName: "Chevron / Texaco", stationName: "Chevron Century Blvd LAX Corridor", highwayOrDistrict: "I-405 / Century Blvd", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", pumpCount: 18, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.14, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "US-HOU-MPC-01", brandCode: "MPC", brandName: "Marathon", stationName: "Marathon I-10 Energy Corridor Plaza", highwayOrDistrict: "I-10 Katy Freeway", city: "Houston", countryCode: "US", countryName: "United States", region: "North America", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.84, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "premium_diesel", "cng", "lng"] },
  { stationId: "US-MIA-SUN-01", brandCode: "SUN", brandName: "Sunoco", stationName: "Sunoco Biscayne Turnpike Forecourt", highwayOrDistrict: "US-1 / Florida Turnpike", city: "Miami", countryCode: "US", countryName: "United States", region: "North America", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.89, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7"] },
  { stationId: "CA-YYZ-PCAN-01", brandCode: "PCAN", brandName: "Petro-Canada", stationName: "Petro-Canada Highway 401 Electric Hwy", highwayOrDistrict: "ON-401 Express / Pearson", city: "Toronto", countryCode: "CA", countryName: "Canada", region: "North America", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.06, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "ev_dc_fast"] },
  { stationId: "MX-MEX-PEMX-01", brandCode: "PEMX", brandName: "Pemex", stationName: "Pemex Reforma Periferico Norte", highwayOrDistrict: "Anillo Periferico", city: "Mexico City", countryCode: "MX", countryName: "Mexico", region: "North America", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.02, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "lpg_autogas"] },
  { stationId: "BR-GRU-BR-01", brandCode: "BR", brandName: "Vibra / Petrobras", stationName: "Petrobras Marginal Tiete Flagship", highwayOrDistrict: "Marginal Tiete", city: "Sao Paulo", countryCode: "BR", countryName: "Brazil", region: "South America", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.99, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "ev_dc_fast"] },
  // Asia-Pacific, Oceania & Africa
  { stationId: "SG-SIN-SHEL-01", brandCode: "SHEL", brandName: "Shell", stationName: "Shell ECP Changi Coast Service Hub", highwayOrDistrict: "East Coast Parkway", city: "Singapore", countryCode: "SG", countryName: "Singapore", region: "Asia", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.45, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "ev_dc_fast"] },
  { stationId: "MY-KUL-PETR-01", brandCode: "PETR", brandName: "Petronas", stationName: "Petronas KLCC Mesra Flagship Station", highwayOrDistrict: "Jalan Ampang / AKLEH", city: "Kuala Lumpur", countryCode: "MY", countryName: "Malaysia", region: "Asia", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.54, availableGrades: ["super_95", "high_octane_98", "diesel_b7", "cng", "ev_dc_fast"] },
  { stationId: "CN-SHA-SNPC-01", brandCode: "SNPC", brandName: "Sinopec", stationName: "Sinopec Hongqiao Integrated Energy Hub", highwayOrDistrict: "G2 Expressway / Hongqiao", city: "Shanghai", countryCode: "CN", countryName: "China", region: "Asia", pumpCount: 20, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.98, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "lng", "ev_dc_fast", "hydrogen_h2"] },
  { stationId: "CN-PEK-CNPC-01", brandCode: "CNPC", brandName: "PetroChina", stationName: "PetroChina Chang'an East Plaza", highwayOrDistrict: "East 4th Ring Rd", city: "Beijing", countryCode: "CN", countryName: "China", region: "Asia", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.97, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng", "ev_dc_fast"] },
  { stationId: "JP-TYO-ENES-01", brandCode: "ENES", brandName: "ENEOS", stationName: "ENEOS Haneda Bayfront Drivethru", highwayOrDistrict: "Shuto Expressway Bayshore", city: "Tokyo", countryCode: "JP", countryName: "Japan", region: "Asia", pumpCount: 12, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.09, availableGrades: ["unleaded_91", "high_octane_98", "diesel_b7", "hydrogen_h2", "ev_dc_fast"] },
  { stationId: "ID-JKT-PRTM-01", brandCode: "PRTM", brandName: "Pertamina", stationName: "Pertamina Kuningan Green Energy Hub", highwayOrDistrict: "Jl. HR Rasuna Said", city: "Jakarta", countryCode: "ID", countryName: "Indonesia", region: "Asia", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.81, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "cng", "ev_dc_fast"] },
  { stationId: "AU-SYD-AMPL-01", brandCode: "AMPL", brandName: "Ampol / Caltex", stationName: "Ampol M4 Eastern Creek Travel Centre", highwayOrDistrict: "M4 Western Motorway", city: "Sydney", countryCode: "AU", countryName: "Australia", region: "Oceania", pumpCount: 16, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.15, availableGrades: ["unleaded_91", "super_95", "high_octane_98", "diesel_b7", "premium_diesel", "lpg_autogas", "ev_dc_fast"] },
  { stationId: "ZA-JNB-SASL-01", brandCode: "SASL", brandName: "Sasol", stationName: "Sasol Sandton Rivonia Dual-Fuel Plaza", highwayOrDistrict: "N1 Western Bypass", city: "Johannesburg", countryCode: "ZA", countryName: "South Africa", region: "Africa", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 1.04, availableGrades: ["unleaded_91", "super_95", "diesel_b7", "cng"] },
  { stationId: "NG-LOS-NNPC-01", brandCode: "NNPC", brandName: "NNPC Retail", stationName: "NNPC Victoria Island Express Forecourt", highwayOrDistrict: "Lekki-Epe Expressway", city: "Lagos", countryCode: "NG", countryName: "Nigeria", region: "Africa", pumpCount: 14, open24Hours: true, supportsGccQr: true, priceMultiplier: 0.69, availableGrades: ["unleaded_91", "diesel_b7", "cng", "cooking_lpg"] },
];

export const FUEL_BRAND_BY_CODE: Record<string, FuelBrand> = Object.fromEntries(FUEL_BRANDS.map((b) => [b.code, b]));
export const FUEL_GRADE_BY_ID: Record<string, FuelGrade> = Object.fromEntries(FUEL_GRADES.map((g) => [g.id, g]));
export const FUEL_STATION_BY_ID: Record<string, FuelStation> = Object.fromEntries(FUEL_STATIONS.map((s) => [s.stationId, s]));

export type FuelQuote = {
  stationId: string;
  brandCode: string;
  brandName: string;
  stationName: string;
  highwayOrDistrict: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: FuelBrand["region"];
  purchaseScope: "domestic" | "international";
  gradeId: FuelGrade["id"];
  gradeLabel: string;
  unit: FuelGrade["unit"];
  quantityUnits: number;
  unitPriceUsd: number;
  totalUsd: number;
  totalGcc: number;
  pumpCount: number;
  open24Hours: boolean;
  supportsGccQr: boolean;
};

export function quoteFuelStations(params: {
  gradeId: FuelGrade["id"];
  quantityUnits: number;
  userCountryCode?: string | null;
  scope?: "all" | "domestic" | "international";
  countryCode?: string;
  brandCode?: string;
  query?: string;
  coinUsd?: number;
}): FuelQuote[] {
  const grade = FUEL_GRADE_BY_ID[params.gradeId] ?? FUEL_GRADES[0];
  const qty = Math.max(1, Math.min(5000, Number(params.quantityUnits) || 20));
  const coinUsd = params.coinUsd && params.coinUsd > 0 ? params.coinUsd : COIN_USD;
  const homeCc = (params.userCountryCode || "IN").trim().toUpperCase();
  const filterCc = params.countryCode?.trim().toUpperCase() || "";
  const filterBrand = params.brandCode?.trim().toUpperCase() || "";
  const searchQ = (params.query ?? "").trim().toLowerCase();

  const out: FuelQuote[] = [];
  for (const st of FUEL_STATIONS) {
    if (!st.availableGrades.includes(grade.id)) continue;
    const isDomestic = st.countryCode === homeCc;
    const purchaseScope: "domestic" | "international" = isDomestic ? "domestic" : "international";
    if (params.scope && params.scope !== "all" && params.scope !== purchaseScope) continue;
    if (filterCc && st.countryCode !== filterCc) continue;
    if (filterBrand && st.brandCode !== filterBrand) continue;
    if (searchQ) {
      const hay = `${st.brandName} ${st.stationName} ${st.city} ${st.countryName} ${st.highwayOrDistrict}`.toLowerCase();
      if (!hay.includes(searchQ)) continue;
    }

    const unitPriceUsd = Math.round(grade.baseUsdPerUnit * st.priceMultiplier * 1000) / 1000;
    const totalUsd = Math.round(unitPriceUsd * qty * 100) / 100;
    const totalGcc = Math.round((totalUsd / coinUsd) * 10000) / 10000;

    out.push({
      stationId: st.stationId,
      brandCode: st.brandCode,
      brandName: st.brandName,
      stationName: st.stationName,
      highwayOrDistrict: st.highwayOrDistrict,
      city: st.city,
      countryCode: st.countryCode,
      countryName: st.countryName,
      region: st.region,
      purchaseScope,
      gradeId: grade.id,
      gradeLabel: grade.label,
      unit: grade.unit,
      quantityUnits: qty,
      unitPriceUsd,
      totalUsd,
      totalGcc,
      pumpCount: st.pumpCount,
      open24Hours: st.open24Hours,
      supportsGccQr: st.supportsGccQr,
    });
  }

  return out;
}
