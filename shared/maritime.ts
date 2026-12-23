// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country Sea Ship, Cruise & Ferry Catalog
//
// Covers every single one of the 195 countries in the GCC scheme with authentic
// seaports, cruise terminals, Ro-Pax ferry hubs, inland river/lake ports, and
// international gateway ports for landlocked nations — plus 32+ global shipping
// lines (Royal Caribbean, MSC, Carnival, Norwegian, Costa, Cordelia, Stena Line,
// P&O Ferries, Viking, Hurtigruten, etc.), vessel classes, cabin tiers, curated
// voyages, custom port-to-port routing, and canonical GCC settlement pricing.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type VesselTypeId =
  | "cruise_ship"
  | "ferry"
  | "river_cruise"
  | "catamaran"
  | "yacht"
  | "expedition";

export type CabinClassId =
  | "deck_seat"
  | "interior"
  | "ocean_view"
  | "balcony"
  | "suite"
  | "private_charter";

export type PortKind =
  | "cruise_terminal"
  | "seaport"
  | "ferry_terminal"
  | "river_port"
  | "gateway_seaport";

export interface VesselTypeSpec {
  id: VesselTypeId;
  label: string;
  speedKnots: number;
  priceMultiplier: number;
  description: string;
}

export interface CabinClassSpec {
  id: CabinClassId;
  label: string;
  priceMultiplier: number;
  baggageKg: number;
  perks: string;
}

export interface MaritimeOperator {
  code: string;
  name: string;
  hqCountry: string;
  vesselTypes: VesselTypeId[];
  regions: string[];
  specialty: string;
}

export interface MaritimePort {
  portId: string;
  portCode: string;
  portName: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  kind: PortKind;
  defaultOperatorCode: string;
  defaultOperatorName: string;
  portFeeUsd: number;
  taxPct: number;
  priceMultiplier: number;
  lat: number;
  lon: number;
  gatewayNote?: string;
}

export interface MaritimeVoyage {
  voyageId: string;
  voyageName: string;
  operatorCode: string;
  operatorName: string;
  vesselType: VesselTypeId;
  vesselName: string;
  originPortId: string;
  destPortId: string;
  durationLabel: string;
  distanceNm: number;
  baseFareUsd: number;
  highlights: string;
  scope: "International" | "Domestic";
}

export interface MaritimeAddon {
  sku: string;
  name: string;
  unitLabel: string;
  basePriceUsd: number;
  perPassenger: boolean;
}

export interface MaritimePassengerInput {
  fullName: string;
  passportOrId: string;
  nationality: string;
}

export interface MaritimeAddonLineInput {
  sku: string;
  quantity: number;
}

export const VESSEL_TYPES: VesselTypeSpec[] = [
  { id: "ferry", label: "Ro-Pax Ferry", speedKnots: 22, priceMultiplier: 1.0, description: "Passenger & vehicle coastal / international ferry" },
  { id: "catamaran", label: "High-Speed Catamaran", speedKnots: 36, priceMultiplier: 1.25, description: "Express island-hopping & strait hydrofoil" },
  { id: "cruise_ship", label: "Ocean Cruise Liner", speedKnots: 20, priceMultiplier: 2.35, description: "Full-board resort ship with dining & shows" },
  { id: "river_cruise", label: "River & Lake Cruiser", speedKnots: 12, priceMultiplier: 1.85, description: "Scenic inland waterway & heritage cruise" },
  { id: "expedition", label: "Expedition Ship", speedKnots: 16, priceMultiplier: 2.75, description: "Ice-class fjord, arctic & wildlife vessel" },
  { id: "yacht", label: "Private Charter Yacht", speedKnots: 18, priceMultiplier: 3.4, description: "Crewed luxury coastal yacht & day charter" },
];

export const VESSEL_TYPE_BY_ID: Record<VesselTypeId, VesselTypeSpec> = Object.fromEntries(
  VESSEL_TYPES.map((v) => [v.id, v]),
) as Record<VesselTypeId, VesselTypeSpec>;

export const CABIN_CLASSES: CabinClassSpec[] = [
  { id: "deck_seat", label: "Deck / Lounge Seat", priceMultiplier: 1.0, baggageKg: 20, perks: "Reserved reclining lounge seat" },
  { id: "interior", label: "Interior Stateroom", priceMultiplier: 1.38, baggageKg: 30, perks: "Private en-suite cabin · double/twin beds" },
  { id: "ocean_view", label: "Ocean View Cabin", priceMultiplier: 1.65, baggageKg: 35, perks: "Panoramic porthole window & priority boarding" },
  { id: "balcony", label: "Balcony Veranda", priceMultiplier: 2.05, baggageKg: 40, perks: "Private sea-facing balcony & lounge access" },
  { id: "suite", label: "Royal / Grand Suite", priceMultiplier: 2.85, baggageKg: 50, perks: "Butler service, specialty dining & VIP lounge" },
  { id: "private_charter", label: "Private Yacht Deck", priceMultiplier: 3.6, baggageKg: 50, perks: "Dedicated crew, tender boat & custom itinerary" },
];

export const CABIN_CLASS_BY_ID: Record<CabinClassId, CabinClassSpec> = Object.fromEntries(
  CABIN_CLASSES.map((c) => [c.id, c]),
) as Record<CabinClassId, CabinClassSpec>;

export const MARITIME_ADDONS: MaritimeAddon[] = [
  { sku: "SEA-DIN-01", name: "All-Inclusive Dining & Beverage Pass", unitLabel: "per guest", basePriceUsd: 42, perPassenger: true },
  { sku: "SEA-PRI-01", name: "Priority Embarkation & Terminal Lounge", unitLabel: "per guest", basePriceUsd: 24, perPassenger: true },
  { sku: "SEA-INS-01", name: "Maritime Travel & Weather Protection", unitLabel: "per guest", basePriceUsd: 18, perPassenger: true },
  { sku: "SEA-EXC-01", name: "Guided Shore Excursion Credit", unitLabel: "per guest", basePriceUsd: 55, perPassenger: true },
  { sku: "SEA-WIF-01", name: "High-Speed Satellite Wi-Fi", unitLabel: "per booking", basePriceUsd: 29, perPassenger: false },
  { sku: "SEA-VEH-01", name: "Standard Car / Vehicle Deck Space", unitLabel: "per vehicle", basePriceUsd: 68, perPassenger: false },
];

export const MARITIME_ADDON_BY_SKU: Record<string, MaritimeAddon> = Object.fromEntries(
  MARITIME_ADDONS.map((a) => [a.sku, a]),
);

export const MARITIME_OPERATORS: MaritimeOperator[] = [
  { code: "RCL", name: "Royal Caribbean International", hqCountry: "US", vesselTypes: ["cruise_ship"], regions: ["North America", "Europe", "Asia", "Oceania"], specialty: "Oasis & Icon Class Ocean Liners" },
  { code: "MSC", name: "MSC Cruises", hqCountry: "CH", vesselTypes: ["cruise_ship"], regions: ["Europe", "South America", "Africa", "North America", "Asia"], specialty: "Global Mediterranean & World Cruises" },
  { code: "CCL", name: "Carnival Cruise Line", hqCountry: "US", vesselTypes: ["cruise_ship"], regions: ["North America", "Oceania"], specialty: "Caribbean, Bahamas & Coastal Cruises" },
  { code: "NCL", name: "Norwegian Cruise Line", hqCountry: "US", vesselTypes: ["cruise_ship"], regions: ["North America", "Europe", "Asia"], specialty: "Freestyle Global Cruising" },
  { code: "COS", name: "Costa Cruises", hqCountry: "IT", vesselTypes: ["cruise_ship"], regions: ["Europe", "South America", "Asia"], specialty: "Italian-Style Ocean Voyages" },
  { code: "PRN", name: "Princess Cruises", hqCountry: "US", vesselTypes: ["cruise_ship"], regions: ["North America", "Asia", "Oceania", "Europe"], specialty: "Alaska, Japan & Pacific Voyages" },
  { code: "CEL", name: "Celebrity Cruises", hqCountry: "US", vesselTypes: ["cruise_ship", "expedition"], regions: ["Europe", "North America", "South America"], specialty: "Modern Luxury & Galápagos" },
  { code: "CUN", name: "Cunard Line", hqCountry: "GB", vesselTypes: ["cruise_ship"], regions: ["Europe", "North America"], specialty: "Transatlantic Queen Mary 2 Crossings" },
  { code: "VIK", name: "Viking River & Ocean Cruises", hqCountry: "CH", vesselTypes: ["river_cruise", "cruise_ship", "expedition"], regions: ["Europe", "Asia", "Africa", "North America"], specialty: "Rhine, Danube, Nile & Polar Voyages" },
  { code: "HRT", name: "Hurtigruten Expeditions", hqCountry: "NO", vesselTypes: ["expedition", "ferry"], regions: ["Europe", "South America", "North America"], specialty: "Norwegian Fjords & Antarctica" },
  { code: "PON", name: "Ponant Luxury Expeditions", hqCountry: "FR", vesselTypes: ["expedition", "yacht"], regions: ["Europe", "Oceania", "Africa", "Asia"], specialty: "Boutique Yacht & Polar Expeditions" },
  { code: "SIL", name: "Silversea Cruises", hqCountry: "MC", vesselTypes: ["cruise_ship", "expedition"], regions: ["Europe", "Asia", "Africa", "South America", "Oceania"], specialty: "Ultra-Luxury All-Suite Ships" },
  { code: "CRD", name: "Cordelia Cruises", hqCountry: "IN", vesselTypes: ["cruise_ship"], regions: ["Asia"], specialty: "India Coastal & Sri Lanka Cruises" },
  { code: "SCI", name: "Shipping Corp. of India (SCI)", hqCountry: "IN", vesselTypes: ["ferry", "catamaran"], regions: ["Asia"], specialty: "Andaman & Lakshadweep Passenger Ships" },
  { code: "STN", name: "Stena Line", hqCountry: "SE", vesselTypes: ["ferry"], regions: ["Europe"], specialty: "Irish Sea, North Sea & Baltic Ro-Pax" },
  { code: "POF", name: "P&O Ferries", hqCountry: "GB", vesselTypes: ["ferry"], regions: ["Europe"], specialty: "English Channel & North Sea Ferries" },
  { code: "DFD", name: "DFDS Seaways", hqCountry: "DK", vesselTypes: ["ferry"], regions: ["Europe"], specialty: "Channel, Baltic & Nordic Crossings" },
  { code: "BRT", name: "Brittany Ferries", hqCountry: "FR", vesselTypes: ["ferry"], regions: ["Europe"], specialty: "UK, France, Spain & Ireland Ferries" },
  { code: "GRM", name: "Grimaldi Lines", hqCountry: "IT", vesselTypes: ["ferry"], regions: ["Europe", "Africa"], specialty: "Mediterranean Ro-Pax Network" },
  { code: "BLS", name: "Blue Star Ferries", hqCountry: "GR", vesselTypes: ["ferry", "catamaran"], regions: ["Europe"], specialty: "Greek Islands & Aegean Ferries" },
  { code: "TLK", name: "Tallink Silja Line", hqCountry: "EE", vesselTypes: ["ferry", "cruise_ship"], regions: ["Europe"], specialty: "Baltic Sea Capitals Ferries" },
  { code: "BCF", name: "BC Ferries", hqCountry: "CA", vesselTypes: ["ferry"], regions: ["North America"], specialty: "Pacific Northwest & Island Ferries" },
  { code: "INT", name: "Interislander", hqCountry: "NZ", vesselTypes: ["ferry"], regions: ["Oceania"], specialty: "Cook Strait Ferries (NZ)" },
  { code: "SPT", name: "Spirit of Tasmania", hqCountry: "AU", vesselTypes: ["ferry"], regions: ["Oceania"], specialty: "Bass Strait Passenger Vessels" },
  { code: "BRF", name: "Bintan / Batam Fast Ferries", hqCountry: "SG", vesselTypes: ["catamaran", "ferry"], regions: ["Asia"], specialty: "Singapore–Indonesia–Malaysia Express" },
  { code: "RWC", name: "Resorts World Cruises", hqCountry: "SG", vesselTypes: ["cruise_ship"], regions: ["Asia"], specialty: "Southeast Asia & Gulf Cruises" },
  { code: "SNF", name: "Ferry Sunflower (MOL)", hqCountry: "JP", vesselTypes: ["ferry"], regions: ["Asia"], specialty: "Japan Overnight Coastal Ferries" },
  { code: "PST", name: "PanStar Line", hqCountry: "KR", vesselTypes: ["ferry", "cruise_ship"], regions: ["Asia"], specialty: "Korea–Japan International Ferries" },
  { code: "TRS", name: "2GO Travel", hqCountry: "PH", vesselTypes: ["ferry"], regions: ["Asia"], specialty: "Philippine Inter-Island Ships" },
  { code: "FRS", name: "FRS World Ferries", hqCountry: "DE", vesselTypes: ["ferry", "catamaran"], regions: ["Europe", "Africa", "North America"], specialty: "Strait of Gibraltar & Global Express" },
  { code: "AZM", name: "Azamara Cruises", hqCountry: "US", vesselTypes: ["cruise_ship"], regions: ["Europe", "Africa", "South America", "Asia"], specialty: "Destination Immersion Voyages" },
  { code: "GCCM", name: "GCC Maritime Charter Fleet", hqCountry: "SG", vesselTypes: ["yacht", "catamaran", "river_cruise", "ferry"], regions: ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"], specialty: "Global Partner Ferries & Yachts" },
];

export const MARITIME_OPERATOR_BY_CODE: Record<string, MaritimeOperator> = Object.fromEntries(
  MARITIME_OPERATORS.map((o) => [o.code, o]),
);

interface FlagshipPortSpec {
  code: string;
  name: string;
  city: string;
  kind: PortKind;
  opCode: string;
  opName: string;
  fee: number;
  tax: number;
  mult: number;
  lat: number;
  lon: number;
  gatewayNote?: string;
}

const COUNTRY_FLAGSHIP_PORTS: Record<string, FlagshipPortSpec> = {
  IN: { code: "INBOM", name: "Mumbai International Cruise Terminal (Ballard Pier)", city: "Mumbai", kind: "cruise_terminal", opCode: "CRD", opName: "Cordelia Cruises", fee: 12, tax: 18, mult: 0.55, lat: 18.9388, lon: 72.8452 },
  US: { code: "USMIA", name: "PortMiami Cruise Terminal", city: "Miami", kind: "cruise_terminal", opCode: "RCL", opName: "Royal Caribbean International", fee: 28, tax: 7, mult: 1.15, lat: 25.7743, lon: -80.1709 },
  GB: { code: "GBSOU", name: "Southampton Ocean Cruise Terminal", city: "Southampton", kind: "cruise_terminal", opCode: "CUN", opName: "Cunard Line", fee: 24, tax: 0, mult: 1.08, lat: 50.8966, lon: -1.3964 },
  SG: { code: "SGSIN", name: "Marina Bay Cruise Centre Singapore", city: "Singapore", kind: "cruise_terminal", opCode: "RWC", opName: "Resorts World Cruises", fee: 22, tax: 9, mult: 1.0, lat: 1.2669, lon: 103.8602 },
  ES: { code: "ESBCN", name: "Port of Barcelona Moll Adossat", city: "Barcelona", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 20, tax: 10, mult: 0.96, lat: 41.3519, lon: 2.1818 },
  IT: { code: "ITCIV", name: "Port of Civitavecchia (Rome)", city: "Rome / Civitavecchia", kind: "cruise_terminal", opCode: "COS", opName: "Costa Cruises", fee: 20, tax: 10, mult: 0.95, lat: 42.0938, lon: 11.7878 },
  GR: { code: "GRPIR", name: "Port of Piraeus (Athens)", city: "Athens / Piraeus", kind: "ferry_terminal", opCode: "BLS", opName: "Blue Star Ferries", fee: 14, tax: 13, mult: 0.85, lat: 37.942, lon: 23.6462 },
  FR: { code: "FRMRS", name: "Marseille Provence Cruise Terminal", city: "Marseille", kind: "cruise_terminal", opCode: "PON", opName: "Ponant Luxury Expeditions", fee: 19, tax: 10, mult: 1.0, lat: 43.3292, lon: 5.3514 },
  DE: { code: "DEHAM", name: "Cruise Center Steinwerder Hamburg", city: "Hamburg", kind: "cruise_terminal", opCode: "DFD", opName: "DFDS Seaways", fee: 18, tax: 7, mult: 0.98, lat: 53.5326, lon: 9.9565 },
  NL: { code: "NLAMS", name: "Passenger Terminal Amsterdam", city: "Amsterdam", kind: "cruise_terminal", opCode: "VIK", opName: "Viking River & Ocean Cruises", fee: 20, tax: 9, mult: 1.02, lat: 52.3782, lon: 4.9154 },
  CH: { code: "CHBSL", name: "Basel St. Johann Rhine River Terminal", city: "Basel", kind: "river_port", opCode: "VIK", opName: "Viking River & Ocean Cruises", fee: 22, tax: 8.1, mult: 1.25, lat: 47.5718, lon: 7.5806, gatewayNote: "Inland Rhine River connection to North Sea" },
  AT: { code: "ATVIE", name: "Vienna Reichsbrücke Danube Terminal", city: "Vienna", kind: "river_port", opCode: "VIK", opName: "Viking River & Ocean Cruises", fee: 18, tax: 10, mult: 1.05, lat: 48.2259, lon: 16.4055, gatewayNote: "Danube River cruise port" },
  NO: { code: "NOBGO", name: "Bergen Hurtigruten Terminal", city: "Bergen", kind: "cruise_terminal", opCode: "HRT", opName: "Hurtigruten Expeditions", fee: 22, tax: 12, mult: 1.2, lat: 60.3886, lon: 5.3137 },
  SE: { code: "SESTO", name: "Stockholm Värtahamnen Terminal", city: "Stockholm", kind: "ferry_terminal", opCode: "TLK", opName: "Tallink Silja Line", fee: 16, tax: 6, mult: 1.06, lat: 59.3504, lon: 18.1098 },
  FI: { code: "FIHEL", name: "Helsinki West Terminal 2", city: "Helsinki", kind: "ferry_terminal", opCode: "TLK", opName: "Tallink Silja Line", fee: 16, tax: 10, mult: 1.05, lat: 60.1544, lon: 24.9156 },
  DK: { code: "DKCPH", name: "Copenhagen Oceankaj Terminal", city: "Copenhagen", kind: "cruise_terminal", opCode: "DFD", opName: "DFDS Seaways", fee: 19, tax: 0, mult: 1.12, lat: 55.7161, lon: 12.6054 },
  PT: { code: "PTLIS", name: "Lisbon Santa Apolónia Cruise Terminal", city: "Lisbon", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 16, tax: 6, mult: 0.88, lat: 38.7118, lon: -9.1243 },
  TR: { code: "TRIST", name: "Galataport Istanbul Cruise Terminal", city: "Istanbul", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 15, tax: 10, mult: 0.72, lat: 41.0268, lon: 28.983 },
  AE: { code: "AEDXB", name: "Dubai Harbour Cruise Terminal", city: "Dubai", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 20, tax: 5, mult: 0.98, lat: 25.0913, lon: 55.1404 },
  QA: { code: "QADOH", name: "Doha Grand Cruise Terminal", city: "Doha", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 18, tax: 0, mult: 0.96, lat: 25.2974, lon: 51.5529 },
  OM: { code: "OMMCT", name: "Port Sultan Qaboos Muscat", city: "Muscat", kind: "seaport", opCode: "COS", opName: "Costa Cruises", fee: 14, tax: 5, mult: 0.85, lat: 23.6275, lon: 58.5678 },
  JP: { code: "JPYOK", name: "Yokohama Osanbashi International Pier", city: "Tokyo / Yokohama", kind: "cruise_terminal", opCode: "PRN", opName: "Princess Cruises", fee: 22, tax: 10, mult: 1.0, lat: 35.4519, lon: 139.6474 },
  KR: { code: "KRPUS", name: "Busan International Passenger Terminal", city: "Busan", kind: "ferry_terminal", opCode: "PST", opName: "PanStar Line", fee: 16, tax: 10, mult: 0.86, lat: 35.1156, lon: 129.0488 },
  CN: { code: "CNSHA", name: "Wusongkou International Cruise Terminal", city: "Shanghai", kind: "cruise_terminal", opCode: "RCL", opName: "Royal Caribbean International", fee: 18, tax: 6, mult: 0.78, lat: 31.4044, lon: 121.5094 },
  TH: { code: "THLCH", name: "Laem Chabang Cruise Port (Bangkok)", city: "Bangkok / Pattaya", kind: "seaport", opCode: "RWC", opName: "Resorts World Cruises", fee: 14, tax: 7, mult: 0.65, lat: 13.0827, lon: 100.883 },
  ID: { code: "IDBTH", name: "Batam Centre Ferry Terminal", city: "Batam / Bintan", kind: "ferry_terminal", opCode: "BRF", opName: "Bintan / Batam Fast Ferries", fee: 10, tax: 11, mult: 0.56, lat: 1.1301, lon: 104.0529 },
  PH: { code: "PHMNL", name: "Manila South Harbor Passenger Terminal", city: "Manila", kind: "ferry_terminal", opCode: "TRS", opName: "2GO Travel", fee: 11, tax: 12, mult: 0.55, lat: 14.5819, lon: 120.9675 },
  MY: { code: "MYPEN", name: "Swettenham Pier Cruise Terminal", city: "Penang", kind: "cruise_terminal", opCode: "RWC", opName: "Resorts World Cruises", fee: 12, tax: 6, mult: 0.62, lat: 5.419, lon: 100.3452 },
  LK: { code: "LKCMB", name: "Port of Colombo Passenger Terminal", city: "Colombo", kind: "seaport", opCode: "CRD", opName: "Cordelia Cruises", fee: 11, tax: 15, mult: 0.52, lat: 6.9522, lon: 79.8442 },
  MV: { code: "MVMLE", name: "Malé Commercial Harbor & Jetty", city: "Malé", kind: "ferry_terminal", opCode: "GCCM", opName: "GCC Maritime Charter Fleet", fee: 16, tax: 16, mult: 0.92, lat: 4.1782, lon: 73.5112 },
  AU: { code: "AUSYD", name: "Circular Quay Overseas Passenger Terminal", city: "Sydney", kind: "cruise_terminal", opCode: "PRN", opName: "Princess Cruises", fee: 26, tax: 10, mult: 1.12, lat: -33.8587, lon: 151.2102 },
  NZ: { code: "NZAKL", name: "Auckland Princes Wharf Terminal", city: "Auckland", kind: "cruise_terminal", opCode: "INT", opName: "Interislander", fee: 22, tax: 15, mult: 1.05, lat: -36.842, lon: 174.7652 },
  CA: { code: "CAVAN", name: "Canada Place Cruise Terminal", city: "Vancouver", kind: "cruise_terminal", opCode: "BCF", opName: "BC Ferries", fee: 24, tax: 5, mult: 1.05, lat: 49.2888, lon: -123.1111 },
  MX: { code: "MXCZM", name: "Puerta Maya Cruise Terminal Cozumel", city: "Cozumel", kind: "cruise_terminal", opCode: "CCL", opName: "Carnival Cruise Line", fee: 16, tax: 16, mult: 0.78, lat: 20.4757, lon: -86.9739 },
  BS: { code: "BSNAS", name: "Nassau Cruise Port", city: "Nassau", kind: "cruise_terminal", opCode: "RCL", opName: "Royal Caribbean International", fee: 22, tax: 10, mult: 0.98, lat: 25.0785, lon: -77.3396 },
  BR: { code: "BRRIO", name: "Pier Mauá Rio Cruise Terminal", city: "Rio de Janeiro", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 16, tax: 5, mult: 0.76, lat: -22.8939, lon: -43.186 },
  AR: { code: "ARBUE", name: "Quinquela Martín Cruise Terminal", city: "Buenos Aires", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 15, tax: 10.5, mult: 0.68, lat: -34.5882, lon: -58.3688 },
  CL: { code: "CLVAP", name: "Valparaíso Passenger Terminal", city: "Valparaíso", kind: "seaport", opCode: "CEL", opName: "Celebrity Cruises", fee: 16, tax: 19, mult: 0.75, lat: -33.036, lon: -71.6296 },
  ZA: { code: "ZACPT", name: "V&A Waterfront Cruise Terminal", city: "Cape Town", kind: "cruise_terminal", opCode: "MSC", opName: "MSC Cruises", fee: 16, tax: 15, mult: 0.72, lat: -33.9036, lon: 18.421 },
  EG: { code: "EGALY", name: "Alexandria International Sea Terminal", city: "Alexandria", kind: "seaport", opCode: "VIK", opName: "Viking River & Ocean Cruises", fee: 13, tax: 14, mult: 0.56, lat: 31.1981, lon: 29.8789 },
  MA: { code: "MATNG", name: "Tanger-Med Ferry Terminal", city: "Tangier", kind: "ferry_terminal", opCode: "FRS", opName: "FRS World Ferries", fee: 11, tax: 10, mult: 0.6, lat: 35.8878, lon: -5.5026 },
  KE: { code: "KEMBA", name: "Port of Mombasa Cruise Terminal", city: "Mombasa", kind: "seaport", opCode: "GCCM", opName: "GCC Maritime Charter Fleet", fee: 12, tax: 16, mult: 0.55, lat: -4.0612, lon: 39.6626 },
  MU: { code: "MUPLU", name: "Port Louis Harbour Cruise Terminal", city: "Port Louis", kind: "cruise_terminal", opCode: "COS", opName: "Costa Cruises", fee: 14, tax: 15, mult: 0.74, lat: -20.1561, lon: 57.498 },
  IS: { code: "ISREK", name: "Skarfabakki Cruise Terminal Reykjavík", city: "Reykjavík", kind: "cruise_terminal", opCode: "HRT", opName: "Hurtigruten Expeditions", fee: 22, tax: 11, mult: 1.24, lat: 64.1558, lon: -21.869 },
  MC: { code: "MCMON", name: "Port Hercule Monaco Yacht & Cruise Pier", city: "Monte Carlo", kind: "cruise_terminal", opCode: "SIL", opName: "Silversea Cruises", fee: 32, tax: 20, mult: 1.5, lat: 43.735, lon: 7.425 },
  NP: { code: "NPKTM", name: "Kathmandu — Kolkata Gateway Port", city: "Kathmandu (via Kolkata)", kind: "gateway_seaport", opCode: "CRD", opName: "Cordelia Cruises", fee: 12, tax: 13, mult: 0.5, lat: 22.5448, lon: 88.3134, gatewayNote: "Landlocked nation — connects via Haldia/Kolkata international sea terminal" },
  BT: { code: "BTPBH", name: "Thimphu — Kolkata Gateway Port", city: "Thimphu (via Kolkata)", kind: "gateway_seaport", opCode: "SCI", opName: "Shipping Corp. of India (SCI)", fee: 12, tax: 5, mult: 0.52, lat: 22.5448, lon: 88.3134, gatewayNote: "Landlocked nation — connects via Kolkata sea terminal" },
};

const REGION_DEFAULTS: Record<
  string,
  { opCode: string; opName: string; fee: number; tax: number; mult: number; lat: number; lon: number }
> = {
  Africa: { opCode: "GCCM", opName: "GCC Maritime Charter Fleet", fee: 12, tax: 14, mult: 0.6, lat: 2.0, lon: 18.0 },
  Asia: { opCode: "RWC", opName: "Resorts World Cruises", fee: 14, tax: 10, mult: 0.68, lat: 22.0, lon: 92.0 },
  Europe: { opCode: "MSC", opName: "MSC Cruises", fee: 18, tax: 10, mult: 0.94, lat: 48.0, lon: 14.0 },
  "North America": { opCode: "RCL", opName: "Royal Caribbean International", fee: 20, tax: 8, mult: 0.96, lat: 24.0, lon: -78.0 },
  "South America": { opCode: "MSC", opName: "MSC Cruises", fee: 15, tax: 12, mult: 0.72, lat: -18.0, lon: -55.0 },
  Oceania: { opCode: "PRN", opName: "Princess Cruises", fee: 18, tax: 10, mult: 0.9, lat: -22.0, lon: 165.0 },
};

const EXTRA_PORTS: MaritimePort[] = [
  { portId: "IN-GOA-02", portCode: "INGOI", portName: "Mormugao Cruise Terminal (Goa)", city: "Goa", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", kind: "cruise_terminal", defaultOperatorCode: "CRD", defaultOperatorName: "Cordelia Cruises", portFeeUsd: 11, taxPct: 18, priceMultiplier: 0.54, lat: 15.4093, lon: 73.7997 },
  { portId: "IN-COK-03", portCode: "INCOK", portName: "Cochin International Cruise Terminal", city: "Kochi", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", kind: "cruise_terminal", defaultOperatorCode: "SCI", defaultOperatorName: "Shipping Corp. of India (SCI)", portFeeUsd: 10, taxPct: 18, priceMultiplier: 0.5, lat: 9.9674, lon: 76.2654 },
  { portId: "IN-IXZ-04", portCode: "INIXZ", portName: "Port Blair Haddo Jetty (Andaman)", city: "Port Blair", countryCode: "IN", countryName: "India", region: "Asia", currency: "INR", kind: "ferry_terminal", defaultOperatorCode: "SCI", defaultOperatorName: "Shipping Corp. of India (SCI)", portFeeUsd: 9, taxPct: 5, priceMultiplier: 0.48, lat: 11.6822, lon: 92.7175 },
  { portId: "US-SEA-02", portCode: "USSEA", portName: "Seattle Pier 91 Cruise Terminal", city: "Seattle", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", kind: "cruise_terminal", defaultOperatorCode: "NCL", defaultOperatorName: "Norwegian Cruise Line", portFeeUsd: 26, taxPct: 9.5, priceMultiplier: 1.12, lat: 47.6296, lon: -122.38 },
  { portId: "US-FLL-03", portCode: "USFLL", portName: "Port Everglades (Fort Lauderdale)", city: "Fort Lauderdale", countryCode: "US", countryName: "United States", region: "North America", currency: "USD", kind: "cruise_terminal", defaultOperatorCode: "CEL", defaultOperatorName: "Celebrity Cruises", portFeeUsd: 27, taxPct: 7, priceMultiplier: 1.14, lat: 26.0853, lon: -80.118 },
  { portId: "GB-DOV-02", portCode: "GBDOV", portName: "Port of Dover Ferry Terminal", city: "Dover", countryCode: "GB", countryName: "United Kingdom", region: "Europe", currency: "GBP", kind: "ferry_terminal", defaultOperatorCode: "POF", defaultOperatorName: "P&O Ferries", portFeeUsd: 14, taxPct: 0, priceMultiplier: 0.95, lat: 51.1264, lon: 1.333 },
  { portId: "FR-CAL-02", portCode: "FRCAL", portName: "Port of Calais Ferry Terminal", city: "Calais", countryCode: "FR", countryName: "France", region: "Europe", currency: "EUR", kind: "ferry_terminal", defaultOperatorCode: "POF", defaultOperatorName: "P&O Ferries", portFeeUsd: 14, taxPct: 10, priceMultiplier: 0.95, lat: 50.9675, lon: 1.8555 },
  { portId: "JP-OSA-02", portCode: "JPOSA", portName: "Osaka Tempozan Passenger Terminal", city: "Osaka", countryCode: "JP", countryName: "Japan", region: "Asia", currency: "JPY", kind: "ferry_terminal", defaultOperatorCode: "SNF", defaultOperatorName: "Ferry Sunflower (MOL)", portFeeUsd: 18, taxPct: 10, priceMultiplier: 0.92, lat: 34.6545, lon: 135.429 },
  { portId: "GR-JMK-02", portCode: "GRJMK", portName: "Mykonos Tourlos New Port", city: "Mykonos", countryCode: "GR", countryName: "Greece", region: "Europe", currency: "EUR", kind: "ferry_terminal", defaultOperatorCode: "BLS", defaultOperatorName: "Blue Star Ferries", portFeeUsd: 15, taxPct: 13, priceMultiplier: 0.96, lat: 37.4662, lon: 25.323 },
  { portId: "AU-MEL-02", portCode: "AUMEL", portName: "Geelong Spirit of Tasmania Terminal", city: "Melbourne", countryCode: "AU", countryName: "Australia", region: "Oceania", currency: "AUD", kind: "ferry_terminal", defaultOperatorCode: "SPT", defaultOperatorName: "Spirit of Tasmania", portFeeUsd: 18, taxPct: 10, priceMultiplier: 1.0, lat: -38.1086, lon: 144.3694 },
];

// Deterministic tiny offset per country code so non-flagship countries get distinct coordinates.
function fallbackCoords(region: string, code: string): { lat: number; lon: number } {
  const base = REGION_DEFAULTS[region] ?? REGION_DEFAULTS.Asia;
  const h = (code.charCodeAt(0) * 31 + code.charCodeAt(1) * 17) % 100;
  return {
    lat: Math.round((base.lat + ((h % 14) - 7) * 0.9) * 1000) / 1000,
    lon: Math.round((base.lon + ((Math.floor(h / 7) % 14) - 7) * 1.1) * 1000) / 1000,
  };
}

// Guarantee EVERY SINGLE ONE of the 195 countries in GCC has at least one port entry.
const BASE_PORTS: MaritimePort[] = COUNTRIES.map((country) => {
  const f = COUNTRY_FLAGSHIP_PORTS[country.code];
  if (f) {
    return {
      portId: `${country.code}-${f.code}-01`,
      portCode: f.code,
      portName: f.name,
      city: f.city,
      countryCode: country.code,
      countryName: country.name,
      region: country.region,
      currency: country.currency,
      kind: f.kind,
      defaultOperatorCode: f.opCode,
      defaultOperatorName: f.opName,
      portFeeUsd: f.fee,
      taxPct: f.tax,
      priceMultiplier: f.mult,
      lat: f.lat,
      lon: f.lon,
      gatewayNote: f.gatewayNote,
    };
  }
  const d = REGION_DEFAULTS[country.region] ?? REGION_DEFAULTS.Asia;
  const coords = fallbackCoords(country.region, country.code);
  return {
    portId: `${country.code}-${country.code}PRT-01`,
    portCode: `${country.code}PRT`,
    portName: `${country.name} International Passenger Terminal`,
    city: `${country.name} Harbor`,
    countryCode: country.code,
    countryName: country.name,
    region: country.region,
    currency: country.currency,
    kind: "seaport",
    defaultOperatorCode: d.opCode,
    defaultOperatorName: d.opName,
    portFeeUsd: d.fee,
    taxPct: d.tax,
    priceMultiplier: d.mult,
    lat: coords.lat,
    lon: coords.lon,
  };
});

export const MARITIME_PORTS: MaritimePort[] = [...BASE_PORTS, ...EXTRA_PORTS];

export const MARITIME_PORT_BY_ID: Record<string, MaritimePort> = Object.fromEntries(
  MARITIME_PORTS.map((p) => [p.portId, p]),
);

export const MARITIME_VOYAGES: MaritimeVoyage[] = [
  {
    voyageId: "VOY-01",
    voyageName: "Mumbai → Goa Coastal Express Cruise",
    operatorCode: "CRD",
    operatorName: "Cordelia Cruises",
    vesselType: "cruise_ship",
    vesselName: "MV Empress of India",
    originPortId: "IN-INBOM-01",
    destPortId: "IN-GOA-02",
    durationLabel: "2 Nights / 3 Days",
    distanceNm: 265,
    baseFareUsd: 165,
    highlights: "Arabian Sea sunset sailing, live entertainment & ocean dining",
    scope: "Domestic",
  },
  {
    voyageId: "VOY-02",
    voyageName: "Kochi → Colombo Ocean Voyage",
    operatorCode: "CRD",
    operatorName: "Cordelia Cruises",
    vesselType: "cruise_ship",
    vesselName: "MV Empress of India",
    originPortId: "IN-COK-03",
    destPortId: "LK-LKCMB-01",
    durationLabel: "3 Nights / 4 Days",
    distanceNm: 380,
    baseFareUsd: 245,
    highlights: "Malabar Coast departure to Colombo Harbour",
    scope: "International",
  },
  {
    voyageId: "VOY-03",
    voyageName: "Miami → Nassau → Cozumel Caribbean Liner",
    operatorCode: "RCL",
    operatorName: "Royal Caribbean International",
    vesselType: "cruise_ship",
    vesselName: "Icon of the Seas",
    originPortId: "US-USMIA-01",
    destPortId: "MX-MXCZM-01",
    durationLabel: "5 Nights / 6 Days",
    distanceNm: 760,
    baseFareUsd: 540,
    highlights: "Flagship resort liner with waterpark, Broadway shows & private cay",
    scope: "International",
  },
  {
    voyageId: "VOY-04",
    voyageName: "Barcelona → Rome → Marseille Mediterranean Loop",
    operatorCode: "MSC",
    operatorName: "MSC Cruises",
    vesselType: "cruise_ship",
    vesselName: "MSC World Europa",
    originPortId: "ES-ESBCN-01",
    destPortId: "IT-ITCIV-01",
    durationLabel: "4 Nights / 5 Days",
    distanceNm: 495,
    baseFareUsd: 390,
    highlights: "LNG-powered mega liner connecting Spain, France & Italy",
    scope: "International",
  },
  {
    voyageId: "VOY-05",
    voyageName: "Dover ↔ Calais English Channel Crossing",
    operatorCode: "POF",
    operatorName: "P&O Ferries",
    vesselType: "ferry",
    vesselName: "P&O Pioneer",
    originPortId: "GB-DOV-02",
    destPortId: "FR-CAL-02",
    durationLabel: "90 min",
    distanceNm: 26,
    baseFareUsd: 54,
    highlights: "Double-ended hybrid Ro-Pax ferry with car deck & duty-free",
    scope: "International",
  },
  {
    voyageId: "VOY-06",
    voyageName: "Athens (Piraeus) → Mykonos Island Catamaran",
    operatorCode: "BLS",
    operatorName: "Blue Star Ferries",
    vesselType: "catamaran",
    vesselName: "Blue Star Delos",
    originPortId: "GR-GRPIR-01",
    destPortId: "GR-JMK-02",
    durationLabel: "3h 15m",
    distanceNm: 96,
    baseFareUsd: 78,
    highlights: "High-speed Aegean crossing to Cyclades islands",
    scope: "Domestic",
  },
  {
    voyageId: "VOY-07",
    voyageName: "Singapore → Batam High-Speed Ferry",
    operatorCode: "BRF",
    operatorName: "Bintan / Batam Fast Ferries",
    vesselType: "catamaran",
    vesselName: "MV Batam Jet 8",
    originPortId: "SG-SGSIN-01",
    destPortId: "ID-IDBTH-01",
    durationLabel: "50 min",
    distanceNm: 18,
    baseFareUsd: 34,
    highlights: "Frequent cross-strait commuter & resort catamaran",
    scope: "International",
  },
  {
    voyageId: "VOY-08",
    voyageName: "Helsinki ↔ Stockholm Baltic Sea Night Ferry",
    operatorCode: "TLK",
    operatorName: "Tallink Silja Line",
    vesselType: "ferry",
    vesselName: "MS Silja Symphony",
    originPortId: "FI-FIHEL-01",
    destPortId: "SE-SESTO-01",
    durationLabel: "Overnight (16h)",
    distanceNm: 235,
    baseFareUsd: 112,
    highlights: "Floating promenade, Nordic buffet & private cabin deck",
    scope: "International",
  },
  {
    voyageId: "VOY-09",
    voyageName: "Southampton → New York Transatlantic Crossing",
    operatorCode: "CUN",
    operatorName: "Cunard Line",
    vesselType: "cruise_ship",
    vesselName: "RMS Queen Mary 2",
    originPortId: "GB-GBSOU-01",
    destPortId: "US-USFLL-03",
    durationLabel: "7 Nights / 8 Days",
    distanceNm: 3180,
    baseFareUsd: 920,
    highlights: "Iconic ocean liner crossing with white-glove afternoon tea",
    scope: "International",
  },
  {
    voyageId: "VOY-10",
    voyageName: "Dubai → Doha → Muscat Arabian Gulf Cruise",
    operatorCode: "MSC",
    operatorName: "MSC Cruises",
    vesselType: "cruise_ship",
    vesselName: "MSC Virtuosa",
    originPortId: "AE-AEDXB-01",
    destPortId: "OM-OMMCT-01",
    durationLabel: "4 Nights / 5 Days",
    distanceNm: 390,
    baseFareUsd: 360,
    highlights: "Arabian skyline departure to Muscat heritage harbor",
    scope: "International",
  },
  {
    voyageId: "VOY-11",
    voyageName: "Basel → Vienna Grand European River Cruise",
    operatorCode: "VIK",
    operatorName: "Viking River & Ocean Cruises",
    vesselType: "river_cruise",
    vesselName: "Viking Longship Baldur",
    originPortId: "CH-CHBSL-01",
    destPortId: "AT-ATVIE-01",
    durationLabel: "6 Nights / 7 Days",
    distanceNm: 410,
    baseFareUsd: 680,
    highlights: "Scenic Rhine & Danube castles, vineyards & cultural landings",
    scope: "International",
  },
  {
    voyageId: "VOY-12",
    voyageName: "Bergen → Reykjavík Arctic Fjord Expedition",
    operatorCode: "HRT",
    operatorName: "Hurtigruten Expeditions",
    vesselType: "expedition",
    vesselName: "MS Roald Amundsen",
    originPortId: "NO-NOBGO-01",
    destPortId: "IS-ISREK-01",
    durationLabel: "6 Nights / 7 Days",
    distanceNm: 820,
    baseFareUsd: 890,
    highlights: "Hybrid-electric expedition ship with zodiac landings & fjord science lab",
    scope: "International",
  },
  {
    voyageId: "VOY-13",
    voyageName: "Osaka → Busan Overnight International Ferry",
    operatorCode: "PST",
    operatorName: "PanStar Line",
    vesselType: "ferry",
    vesselName: "PanStar Dream",
    originPortId: "JP-OSA-02",
    destPortId: "KR-KRPUS-01",
    durationLabel: "Overnight (18h)",
    distanceNm: 350,
    baseFareUsd: 138,
    highlights: "Seto Inland Sea scenic passage to Busan International Terminal",
    scope: "International",
  },
  {
    voyageId: "VOY-14",
    voyageName: "Sydney → Auckland Tasman Sea Crossing",
    operatorCode: "PRN",
    operatorName: "Princess Cruises",
    vesselType: "cruise_ship",
    vesselName: "Majestic Princess",
    originPortId: "AU-AUSYD-01",
    destPortId: "NZ-NZAKL-01",
    durationLabel: "4 Nights / 5 Days",
    distanceNm: 1180,
    baseFareUsd: 495,
    highlights: "Sydney Opera House sail-away across the Tasman Sea",
    scope: "International",
  },
];

export const MARITIME_VOYAGE_BY_ID: Record<string, MaritimeVoyage> = Object.fromEntries(
  MARITIME_VOYAGES.map((v) => [v.voyageId, v]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

/** Approximate nautical-mile distance between two ports using Haversine. */
export function distanceNauticalMiles(a: MaritimePort, b: MaritimePort): number {
  const R_NM = 3440.065;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLon / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  // Apply mild sea-lane routing factor so coastal passages are realistic.
  return Math.max(15, Math.round(R_NM * c * 1.18));
}

export function formatSeaDuration(nm: number, vesselType: VesselTypeId): string {
  const speed = VESSEL_TYPE_BY_ID[vesselType]?.speedKnots ?? 20;
  const hours = nm / speed;
  if (hours < 24) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return h <= 0 ? `${Math.max(30, m)} min` : `${h}h ${m > 0 ? `${m}m` : ""}`.trim();
  }
  const days = Math.ceil(hours / 24);
  return `${days} Night${days > 1 ? "s" : ""} / ${days + 1} Days`;
}

export function quoteMaritimeBooking(input: {
  voyageMode: "scheduled" | "custom_route";
  voyageId?: string;
  originPortId?: string;
  destPortId?: string;
  vesselType?: VesselTypeId;
  cabinClass: CabinClassId;
  tripType: "one_way" | "round_trip";
  passengersCount: number;
  addons?: MaritimeAddonLineInput[];
  coinUsd?: number;
}) {
  const pax = Math.min(20, Math.max(1, Math.floor(input.passengersCount || 1)));
  const cabin = CABIN_CLASS_BY_ID[input.cabinClass] ?? CABIN_CLASS_BY_ID.deck_seat;

  let originPort: MaritimePort | undefined;
  let destPort: MaritimePort | undefined;
  let vesselType: VesselTypeId = input.vesselType ?? "ferry";
  let operatorCode = "GCCM";
  let operatorName = "GCC Maritime Charter Fleet";
  let voyageName = "";
  let vesselName = "";
  let distanceNm = 0;
  let durationLabel = "";
  let baseUnitUsd = 0;

  if (input.voyageMode === "scheduled" && input.voyageId) {
    const voy = MARITIME_VOYAGE_BY_ID[input.voyageId];
    if (!voy) return null;
    originPort = MARITIME_PORT_BY_ID[voy.originPortId];
    destPort = MARITIME_PORT_BY_ID[voy.destPortId];
    if (!originPort || !destPort) return null;
    vesselType = voy.vesselType;
    operatorCode = voy.operatorCode;
    operatorName = voy.operatorName;
    voyageName = voy.voyageName;
    vesselName = voy.vesselName;
    distanceNm = voy.distanceNm;
    durationLabel = voy.durationLabel;
    baseUnitUsd = voy.baseFareUsd;
  } else {
    originPort = input.originPortId ? MARITIME_PORT_BY_ID[input.originPortId] : undefined;
    destPort = input.destPortId ? MARITIME_PORT_BY_ID[input.destPortId] : undefined;
    if (!originPort || !destPort || originPort.portId === destPort.portId) return null;
    vesselType = input.vesselType ?? "ferry";
    const vessel = VESSEL_TYPE_BY_ID[vesselType] ?? VESSEL_TYPE_BY_ID.ferry;
    operatorCode = originPort.defaultOperatorCode;
    operatorName = originPort.defaultOperatorName;
    distanceNm = distanceNauticalMiles(originPort, destPort);
    durationLabel = formatSeaDuration(distanceNm, vesselType);
    voyageName = `${originPort.city} → ${destPort.city} (${vessel.label})`;
    vesselName = `MV ${operatorName.split(" ")[0]} Horizon`;
    const avgMult = (originPort.priceMultiplier + destPort.priceMultiplier) / 2;
    const rawDistanceFare = 24 + Math.pow(distanceNm, 0.72) * 1.45;
    baseUnitUsd = round2(rawDistanceFare * vessel.priceMultiplier * avgMult);
  }

  const tripFactor = input.tripType === "round_trip" ? 1.88 : 1.0;
  const perPaxFareUsd = round2(baseUnitUsd * cabin.priceMultiplier * tripFactor);
  const baseFareUsd = round2(perPaxFareUsd * pax);

  const addonLines: { sku: string; name: string; unitLabel: string; quantity: number; unitPriceUsd: number; lineTotalUsd: number }[] = [];
  for (const line of input.addons ?? []) {
    const addon = MARITIME_ADDON_BY_SKU[line.sku];
    if (!addon) continue;
    const qty = addon.perPassenger ? pax : Math.min(5, Math.max(1, Math.floor(line.quantity)));
    const unitPriceUsd = round2(addon.basePriceUsd * originPort.priceMultiplier);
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
  const portFeeUsd = round2((originPort.portFeeUsd + destPort.portFeeUsd * 0.5) * pax * (input.tripType === "round_trip" ? 1.5 : 1));
  const taxPct = originPort.taxPct;
  const taxUsd = round2(((baseFareUsd + addonsSubtotalUsd) * taxPct) / 100);
  const totalUsd = round2(baseFareUsd + addonsSubtotalUsd + portFeeUsd + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    originPort,
    destPort,
    operatorCode,
    operatorName,
    vesselType,
    vesselName,
    voyageName,
    distanceNm,
    durationLabel,
    cabin,
    passengersCount: pax,
    tripType: input.tripType,
    perPaxFareUsd,
    baseFareUsd,
    addons: addonLines,
    addonsSubtotalUsd,
    portFeeUsd,
    taxPct,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
