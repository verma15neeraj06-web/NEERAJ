import { COIN_USD } from "./gcc";

export type Airport = {
  iata: string;
  icao: string;
  name: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: "Asia" | "Middle East" | "Europe" | "North America" | "South America" | "Africa" | "Oceania";
  lat: number;
  lon: number;
  terminals: string[];
};

export type Airline = {
  code: string;
  icao: string;
  name: string;
  countryCode: string;
  region: Airport["region"];
  alliance: "Star Alliance" | "Oneworld" | "SkyTeam" | "Independent" | "Low-Cost";
  hubs: string[];
};

export type AircraftSpec = {
  id: string;
  model: string;
  manufacturer: "Airbus" | "Boeing" | "Embraer" | "ATR" | "De Havilland" | "Bombardier" | "COMAC";
  category: "Regional" | "Narrowbody" | "Widebody";
  rangeKm: number;
  cruiseKmh: number;
  seatsTypical: number;
  hasFirstClass: boolean;
  hasLieFlatBusiness: boolean;
  wifi: boolean;
};

export const CABIN_CLASSES = [
  { value: "economy", label: "Economy", multiplier: 1.0, baggage: "23 kg checked · 7 kg cabin" },
  { value: "premium_economy", label: "Premium Economy", multiplier: 1.55, baggage: "2 x 23 kg checked · 10 kg cabin" },
  { value: "business", label: "Business", multiplier: 2.85, baggage: "2 x 32 kg checked · Lounge access" },
  { value: "first", label: "First Class", multiplier: 4.6, baggage: "3 x 32 kg checked · Chauffeur & Suite" },
] as const;

export type CabinClass = (typeof CABIN_CLASSES)[number]["value"];

export const AIRCRAFT_FLEET: AircraftSpec[] = [
  { id: "a380-800", model: "Airbus A380-800", manufacturer: "Airbus", category: "Widebody", rangeKm: 15200, cruiseKmh: 903, seatsTypical: 525, hasFirstClass: true, hasLieFlatBusiness: true, wifi: true },
  { id: "a350-1000", model: "Airbus A350-1000", manufacturer: "Airbus", category: "Widebody", rangeKm: 16100, cruiseKmh: 910, seatsTypical: 380, hasFirstClass: true, hasLieFlatBusiness: true, wifi: true },
  { id: "a350-900", model: "Airbus A350-900", manufacturer: "Airbus", category: "Widebody", rangeKm: 15000, cruiseKmh: 905, seatsTypical: 325, hasFirstClass: false, hasLieFlatBusiness: true, wifi: true },
  { id: "a330-900", model: "Airbus A330-900neo", manufacturer: "Airbus", category: "Widebody", rangeKm: 13334, cruiseKmh: 871, seatsTypical: 287, hasFirstClass: false, hasLieFlatBusiness: true, wifi: true },
  { id: "b777-300er", model: "Boeing 777-300ER", manufacturer: "Boeing", category: "Widebody", rangeKm: 13649, cruiseKmh: 905, seatsTypical: 365, hasFirstClass: true, hasLieFlatBusiness: true, wifi: true },
  { id: "b777-9", model: "Boeing 777-9", manufacturer: "Boeing", category: "Widebody", rangeKm: 13500, cruiseKmh: 905, seatsTypical: 426, hasFirstClass: true, hasLieFlatBusiness: true, wifi: true },
  { id: "b787-9", model: "Boeing 787-9 Dreamliner", manufacturer: "Boeing", category: "Widebody", rangeKm: 14010, cruiseKmh: 903, seatsTypical: 290, hasFirstClass: false, hasLieFlatBusiness: true, wifi: true },
  { id: "b787-8", model: "Boeing 787-8 Dreamliner", manufacturer: "Boeing", category: "Widebody", rangeKm: 13530, cruiseKmh: 903, seatsTypical: 242, hasFirstClass: false, hasLieFlatBusiness: true, wifi: true },
  { id: "b747-8", model: "Boeing 747-8 Intercontinental", manufacturer: "Boeing", category: "Widebody", rangeKm: 14320, cruiseKmh: 917, seatsTypical: 410, hasFirstClass: true, hasLieFlatBusiness: true, wifi: true },
  { id: "a321xlr", model: "Airbus A321XLR", manufacturer: "Airbus", category: "Narrowbody", rangeKm: 8700, cruiseKmh: 839, seatsTypical: 206, hasFirstClass: false, hasLieFlatBusiness: true, wifi: true },
  { id: "a321neo", model: "Airbus A321neo", manufacturer: "Airbus", category: "Narrowbody", rangeKm: 7400, cruiseKmh: 839, seatsTypical: 220, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "a320neo", model: "Airbus A320neo", manufacturer: "Airbus", category: "Narrowbody", rangeKm: 6300, cruiseKmh: 833, seatsTypical: 180, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "b737-max8", model: "Boeing 737 MAX 8", manufacturer: "Boeing", category: "Narrowbody", rangeKm: 6570, cruiseKmh: 839, seatsTypical: 178, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "b737-800", model: "Boeing 737-800", manufacturer: "Boeing", category: "Narrowbody", rangeKm: 5436, cruiseKmh: 842, seatsTypical: 186, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "a220-300", model: "Airbus A220-300", manufacturer: "Airbus", category: "Narrowbody", rangeKm: 6297, cruiseKmh: 829, seatsTypical: 145, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "c919", model: "COMAC C919", manufacturer: "COMAC", category: "Narrowbody", rangeKm: 5555, cruiseKmh: 834, seatsTypical: 168, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "e195-e2", model: "Embraer E195-E2", manufacturer: "Embraer", category: "Regional", rangeKm: 4815, cruiseKmh: 870, seatsTypical: 132, hasFirstClass: false, hasLieFlatBusiness: false, wifi: true },
  { id: "crj-900", model: "Bombardier CRJ-900", manufacturer: "Bombardier", category: "Regional", rangeKm: 2876, cruiseKmh: 829, seatsTypical: 88, hasFirstClass: false, hasLieFlatBusiness: false, wifi: false },
  { id: "atr-72", model: "ATR 72-600", manufacturer: "ATR", category: "Regional", rangeKm: 1370, cruiseKmh: 510, seatsTypical: 72, hasFirstClass: false, hasLieFlatBusiness: false, wifi: false },
  { id: "dhc8-q400", model: "De Havilland Dash 8 Q400", manufacturer: "De Havilland", category: "Regional", rangeKm: 2040, cruiseKmh: 667, seatsTypical: 78, hasFirstClass: false, hasLieFlatBusiness: false, wifi: false },
];

export const AIRLINES: Airline[] = [
  // India & South Asia
  { code: "AI", icao: "AIC", name: "Air India", countryCode: "IN", region: "Asia", alliance: "Star Alliance", hubs: ["DEL", "BOM", "BLR"] },
  { code: "6E", icao: "IGO", name: "IndiGo", countryCode: "IN", region: "Asia", alliance: "Low-Cost", hubs: ["DEL", "BOM", "BLR", "MAA", "HYD"] },
  { code: "IX", icao: "AXB", name: "Air India Express", countryCode: "IN", region: "Asia", alliance: "Low-Cost", hubs: ["COK", "DEL", "BOM"] },
  { code: "QP", icao: "AKJ", name: "Akasa Air", countryCode: "IN", region: "Asia", alliance: "Low-Cost", hubs: ["BOM", "BLR", "DEL"] },
  // Middle East
  { code: "EK", icao: "UAE", name: "Emirates", countryCode: "AE", region: "Middle East", alliance: "Independent", hubs: ["DXB"] },
  { code: "QR", icao: "QTR", name: "Qatar Airways", countryCode: "QA", region: "Middle East", alliance: "Oneworld", hubs: ["DOH"] },
  { code: "EY", icao: "ETD", name: "Etihad Airways", countryCode: "AE", region: "Middle East", alliance: "Independent", hubs: ["AUH"] },
  { code: "SV", icao: "SVA", name: "Saudia", countryCode: "SA", region: "Middle East", alliance: "SkyTeam", hubs: ["RUH", "JED"] },
  { code: "FZ", icao: "FDB", name: "flydubai", countryCode: "AE", region: "Middle East", alliance: "Low-Cost", hubs: ["DXB"] },
  // Asia-Pacific & Oceania
  { code: "SQ", icao: "SIA", name: "Singapore Airlines", countryCode: "SG", region: "Asia", alliance: "Star Alliance", hubs: ["SIN"] },
  { code: "NH", icao: "ANA", name: "All Nippon Airways (ANA)", countryCode: "JP", region: "Asia", alliance: "Star Alliance", hubs: ["HND", "NRT"] },
  { code: "JL", icao: "JAL", name: "Japan Airlines", countryCode: "JP", region: "Asia", alliance: "Oneworld", hubs: ["HND", "NRT"] },
  { code: "CX", icao: "CPA", name: "Cathay Pacific", countryCode: "CN", region: "Asia", alliance: "Oneworld", hubs: ["HKG"] },
  { code: "KE", icao: "KAL", name: "Korean Air", countryCode: "KR", region: "Asia", alliance: "SkyTeam", hubs: ["ICN"] },
  { code: "TG", icao: "THA", name: "Thai Airways", countryCode: "TH", region: "Asia", alliance: "Star Alliance", hubs: ["BKK"] },
  { code: "MH", icao: "MAS", name: "Malaysia Airlines", countryCode: "MY", region: "Asia", alliance: "Oneworld", hubs: ["KUL"] },
  { code: "CA", icao: "CCA", name: "Air China", countryCode: "CN", region: "Asia", alliance: "Star Alliance", hubs: ["PEK", "PVG"] },
  { code: "QF", icao: "QFA", name: "Qantas", countryCode: "AU", region: "Oceania", alliance: "Oneworld", hubs: ["SYD", "MEL"] },
  { code: "NZ", icao: "ANZ", name: "Air New Zealand", countryCode: "NZ", region: "Oceania", alliance: "Star Alliance", hubs: ["AKL"] },
  // Europe
  { code: "BA", icao: "BAW", name: "British Airways", countryCode: "GB", region: "Europe", alliance: "Oneworld", hubs: ["LHR", "LGW"] },
  { code: "LH", icao: "DLH", name: "Lufthansa", countryCode: "DE", region: "Europe", alliance: "Star Alliance", hubs: ["FRA", "MUC"] },
  { code: "AF", icao: "AFR", name: "Air France", countryCode: "FR", region: "Europe", alliance: "SkyTeam", hubs: ["CDG"] },
  { code: "KL", icao: "KLM", name: "KLM Royal Dutch Airlines", countryCode: "NL", region: "Europe", alliance: "SkyTeam", hubs: ["AMS"] },
  { code: "LX", icao: "SWR", name: "SWISS International", countryCode: "CH", region: "Europe", alliance: "Star Alliance", hubs: ["ZRH"] },
  { code: "TK", icao: "THY", name: "Turkish Airlines", countryCode: "TR", region: "Europe", alliance: "Star Alliance", hubs: ["IST"] },
  { code: "IB", icao: "IBE", name: "Iberia", countryCode: "ES", region: "Europe", alliance: "Oneworld", hubs: ["MAD"] },
  { code: "AZ", icao: "ITY", name: "ITA Airways", countryCode: "IT", region: "Europe", alliance: "SkyTeam", hubs: ["FCO"] },
  { code: "FR", icao: "RYR", name: "Ryanair", countryCode: "IE", region: "Europe", alliance: "Low-Cost", hubs: ["STN", "DUB", "MAD"] },
  { code: "U2", icao: "EZY", name: "easyJet", countryCode: "GB", region: "Europe", alliance: "Low-Cost", hubs: ["LGW", "CDG", "AMS"] },
  // North & South America
  { code: "UA", icao: "UAL", name: "United Airlines", countryCode: "US", region: "North America", alliance: "Star Alliance", hubs: ["ORD", "SFO", "EWR", "IAD"] },
  { code: "DL", icao: "DAL", name: "Delta Air Lines", countryCode: "US", region: "North America", alliance: "SkyTeam", hubs: ["ATL", "JFK", "LAX"] },
  { code: "AA", icao: "AAL", name: "American Airlines", countryCode: "US", region: "North America", alliance: "Oneworld", hubs: ["DFW", "MIA", "JFK", "LAX"] },
  { code: "WN", icao: "SWA", name: "Southwest Airlines", countryCode: "US", region: "North America", alliance: "Low-Cost", hubs: ["DEN", "LAS", "DFW"] },
  { code: "AC", icao: "ACA", name: "Air Canada", countryCode: "CA", region: "North America", alliance: "Star Alliance", hubs: ["YYZ", "YVR"] },
  { code: "LA", icao: "LAN", name: "LATAM Airlines", countryCode: "CL", region: "South America", alliance: "Independent", hubs: ["SCL", "GRU", "BOG"] },
  { code: "AM", icao: "AMX", name: "Aeromexico", countryCode: "MX", region: "North America", alliance: "SkyTeam", hubs: ["MEX"] },
  // Africa
  { code: "ET", icao: "ETH", name: "Ethiopian Airlines", countryCode: "ET", region: "Africa", alliance: "Star Alliance", hubs: ["ADD"] },
  { code: "MS", icao: "MSR", name: "EgyptAir", countryCode: "EG", region: "Africa", alliance: "Star Alliance", hubs: ["CAI"] },
  { code: "KQ", icao: "KQA", name: "Kenya Airways", countryCode: "KE", region: "Africa", alliance: "SkyTeam", hubs: ["NBO"] },
  { code: "SA", icao: "SAA", name: "South African Airways", countryCode: "ZA", region: "Africa", alliance: "Star Alliance", hubs: ["JNB"] },
  { code: "AT", icao: "RAM", name: "Royal Air Maroc", countryCode: "MA", region: "Africa", alliance: "Oneworld", hubs: ["CMN"] },
];

export const AIRPORTS: Airport[] = [
  // India
  { iata: "DEL", icao: "VIDP", name: "Indira Gandhi International", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", lat: 28.5562, lon: 77.1, terminals: ["T1", "T2", "T3"] },
  { iata: "BOM", icao: "VABB", name: "Chhatrapati Shivaji Maharaj International", city: "Mumbai", countryCode: "IN", countryName: "India", region: "Asia", lat: 19.0896, lon: 72.8656, terminals: ["T1", "T2"] },
  { iata: "BLR", icao: "VOBL", name: "Kempegowda International", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", lat: 13.1986, lon: 77.7066, terminals: ["T1", "T2"] },
  { iata: "MAA", icao: "VOMM", name: "Chennai International", city: "Chennai", countryCode: "IN", countryName: "India", region: "Asia", lat: 12.9941, lon: 80.1709, terminals: ["T1", "T2", "T4"] },
  { iata: "HYD", icao: "VOHS", name: "Rajiv Gandhi International", city: "Hyderabad", countryCode: "IN", countryName: "India", region: "Asia", lat: 17.2403, lon: 78.4294, terminals: ["T1"] },
  { iata: "CCU", icao: "VECC", name: "Netaji Subhas Chandra Bose International", city: "Kolkata", countryCode: "IN", countryName: "India", region: "Asia", lat: 22.652, lon: 88.4463, terminals: ["T2"] },
  { iata: "COK", icao: "VOCI", name: "Cochin International", city: "Kochi", countryCode: "IN", countryName: "India", region: "Asia", lat: 10.152, lon: 76.4019, terminals: ["T1", "T3"] },
  { iata: "AMD", icao: "VAAH", name: "Sardar Vallabhbhai Patel International", city: "Ahmedabad", countryCode: "IN", countryName: "India", region: "Asia", lat: 23.0772, lon: 72.6347, terminals: ["T1", "T2"] },
  { iata: "GOI", icao: "VOGO", name: "Goa Dabolim / Mopa", city: "Goa", countryCode: "IN", countryName: "India", region: "Asia", lat: 15.3808, lon: 73.8314, terminals: ["T1"] },
  { iata: "PNQ", icao: "VAPO", name: "Pune Airport", city: "Pune", countryCode: "IN", countryName: "India", region: "Asia", lat: 18.5821, lon: 73.9197, terminals: ["T1", "T2"] },
  { iata: "JAI", icao: "VIJP", name: "Jaipur International", city: "Jaipur", countryCode: "IN", countryName: "India", region: "Asia", lat: 26.8242, lon: 75.8122, terminals: ["T2"] },
  { iata: "LKO", icao: "VILK", name: "Chaudhary Charan Singh International", city: "Lucknow", countryCode: "IN", countryName: "India", region: "Asia", lat: 26.7606, lon: 80.8893, terminals: ["T3"] },
  // Middle East
  { iata: "DXB", icao: "OMDB", name: "Dubai International", city: "Dubai", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", lat: 25.2532, lon: 55.3657, terminals: ["T1", "T2", "T3"] },
  { iata: "AUH", icao: "OMAA", name: "Zayed International", city: "Abu Dhabi", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", lat: 24.433, lon: 54.6511, terminals: ["TA"] },
  { iata: "DOH", icao: "OTHH", name: "Hamad International", city: "Doha", countryCode: "QA", countryName: "Qatar", region: "Middle East", lat: 25.2731, lon: 51.6081, terminals: ["T1"] },
  { iata: "RUH", icao: "OERK", name: "King Khalid International", city: "Riyadh", countryCode: "SA", countryName: "Saudi Arabia", region: "Middle East", lat: 24.9576, lon: 46.6988, terminals: ["T1", "T3", "T5"] },
  { iata: "JED", icao: "OEJN", name: "King Abdulaziz International", city: "Jeddah", countryCode: "SA", countryName: "Saudi Arabia", region: "Middle East", lat: 21.6796, lon: 39.1565, terminals: ["T1"] },
  // Asia-Pacific & Oceania
  { iata: "SIN", icao: "WSSS", name: "Singapore Changi", city: "Singapore", countryCode: "SG", countryName: "Singapore", region: "Asia", lat: 1.3644, lon: 103.9915, terminals: ["T1", "T2", "T3", "T4"] },
  { iata: "KUL", icao: "WMKK", name: "Kuala Lumpur International", city: "Kuala Lumpur", countryCode: "MY", countryName: "Malaysia", region: "Asia", lat: 2.7456, lon: 101.7072, terminals: ["T1", "T2"] },
  { iata: "BKK", icao: "VTBS", name: "Suvarnabhumi Airport", city: "Bangkok", countryCode: "TH", countryName: "Thailand", region: "Asia", lat: 13.69, lon: 100.7501, terminals: ["Main", "SAT-1"] },
  { iata: "HKG", icao: "VHHH", name: "Hong Kong International", city: "Hong Kong", countryCode: "CN", countryName: "China", region: "Asia", lat: 22.308, lon: 113.9185, terminals: ["T1"] },
  { iata: "HND", icao: "RJTT", name: "Tokyo Haneda", city: "Tokyo", countryCode: "JP", countryName: "Japan", region: "Asia", lat: 35.5494, lon: 139.7798, terminals: ["T1", "T2", "T3"] },
  { iata: "NRT", icao: "RJAA", name: "Narita International", city: "Tokyo", countryCode: "JP", countryName: "Japan", region: "Asia", lat: 35.772, lon: 140.3929, terminals: ["T1", "T2", "T3"] },
  { iata: "ICN", icao: "RKSI", name: "Incheon International", city: "Seoul", countryCode: "KR", countryName: "South Korea", region: "Asia", lat: 37.4602, lon: 126.4407, terminals: ["T1", "T2"] },
  { iata: "PEK", icao: "ZBAA", name: "Beijing Capital", city: "Beijing", countryCode: "CN", countryName: "China", region: "Asia", lat: 40.0799, lon: 116.6031, terminals: ["T2", "T3"] },
  { iata: "PVG", icao: "ZSPD", name: "Shanghai Pudong", city: "Shanghai", countryCode: "CN", countryName: "China", region: "Asia", lat: 31.1443, lon: 121.8083, terminals: ["T1", "T2"] },
  { iata: "SYD", icao: "YSSY", name: "Sydney Kingsford Smith", city: "Sydney", countryCode: "AU", countryName: "Australia", region: "Oceania", lat: -33.9399, lon: 151.1753, terminals: ["T1", "T2", "T3"] },
  { iata: "MEL", icao: "YMML", name: "Melbourne Tullamarine", city: "Melbourne", countryCode: "AU", countryName: "Australia", region: "Oceania", lat: -37.669, lon: 144.841, terminals: ["T1", "T2", "T3", "T4"] },
  { iata: "AKL", icao: "NZAA", name: "Auckland Airport", city: "Auckland", countryCode: "NZ", countryName: "New Zealand", region: "Oceania", lat: -37.0082, lon: 174.785, terminals: ["INTL", "DOM"] },
  // Europe
  { iata: "LHR", icao: "EGLL", name: "London Heathrow", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", lat: 51.47, lon: -0.4543, terminals: ["T2", "T3", "T4", "T5"] },
  { iata: "LGW", icao: "EGKK", name: "London Gatwick", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", lat: 51.1537, lon: -0.1821, terminals: ["North", "South"] },
  { iata: "MAN", icao: "EGCC", name: "Manchester Airport", city: "Manchester", countryCode: "GB", countryName: "United Kingdom", region: "Europe", lat: 53.3537, lon: -2.275, terminals: ["T1", "T2", "T3"] },
  { iata: "CDG", icao: "LFPG", name: "Paris Charles de Gaulle", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", lat: 49.0097, lon: 2.5479, terminals: ["T1", "T2E", "T2F", "T3"] },
  { iata: "FRA", icao: "EDDF", name: "Frankfurt Airport", city: "Frankfurt", countryCode: "DE", countryName: "Germany", region: "Europe", lat: 50.0379, lon: 8.5622, terminals: ["T1", "T2"] },
  { iata: "MUC", icao: "EDDM", name: "Munich Airport", city: "Munich", countryCode: "DE", countryName: "Germany", region: "Europe", lat: 48.3537, lon: 11.775, terminals: ["T1", "T2"] },
  { iata: "AMS", icao: "EHAM", name: "Amsterdam Schiphol", city: "Amsterdam", countryCode: "NL", countryName: "Netherlands", region: "Europe", lat: 52.3105, lon: 4.7683, terminals: ["1", "2", "3"] },
  { iata: "ZRH", icao: "LSZH", name: "Zurich Airport", city: "Zurich", countryCode: "CH", countryName: "Switzerland", region: "Europe", lat: 47.4582, lon: 8.5555, terminals: ["A", "B", "E"] },
  { iata: "MAD", icao: "LEMD", name: "Adolfo Suarez Madrid-Barajas", city: "Madrid", countryCode: "ES", countryName: "Spain", region: "Europe", lat: 40.4983, lon: -3.5676, terminals: ["T1", "T4", "T4S"] },
  { iata: "FCO", icao: "LIRF", name: "Rome Fiumicino", city: "Rome", countryCode: "IT", countryName: "Italy", region: "Europe", lat: 41.8003, lon: 12.2389, terminals: ["T1", "T3"] },
  { iata: "IST", icao: "LTFM", name: "Istanbul Airport", city: "Istanbul", countryCode: "TR", countryName: "Turkey", region: "Europe", lat: 41.2753, lon: 28.7519, terminals: ["Main"] },
  { iata: "DUB", icao: "EIDW", name: "Dublin Airport", city: "Dublin", countryCode: "IE", countryName: "Ireland", region: "Europe", lat: 53.4264, lon: -6.2499, terminals: ["T1", "T2"] },
  // North America
  { iata: "JFK", icao: "KJFK", name: "John F. Kennedy International", city: "New York", countryCode: "US", countryName: "United States", region: "North America", lat: 40.6413, lon: -73.7781, terminals: ["T1", "T4", "T5", "T7", "T8"] },
  { iata: "EWR", icao: "KEWR", name: "Newark Liberty International", city: "Newark", countryCode: "US", countryName: "United States", region: "North America", lat: 40.6895, lon: -74.1745, terminals: ["TA", "TB", "TC"] },
  { iata: "LAX", icao: "KLAX", name: "Los Angeles International", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", lat: 33.9416, lon: -118.4085, terminals: ["T1", "T4", "TBIT"] },
  { iata: "ORD", icao: "KORD", name: "Chicago O'Hare International", city: "Chicago", countryCode: "US", countryName: "United States", region: "North America", lat: 41.9742, lon: -87.9073, terminals: ["T1", "T2", "T3", "T5"] },
  { iata: "ATL", icao: "KATL", name: "Hartsfield-Jackson Atlanta International", city: "Atlanta", countryCode: "US", countryName: "United States", region: "North America", lat: 33.6407, lon: -84.4277, terminals: ["Domestic", "INTL"] },
  { iata: "SFO", icao: "KSFO", name: "San Francisco International", city: "San Francisco", countryCode: "US", countryName: "United States", region: "North America", lat: 37.6213, lon: -122.379, terminals: ["T1", "T2", "T3", "INTL"] },
  { iata: "DFW", icao: "KDFW", name: "Dallas Fort Worth International", city: "Dallas", countryCode: "US", countryName: "United States", region: "North America", lat: 32.8998, lon: -97.0403, terminals: ["A", "B", "C", "D", "E"] },
  { iata: "MIA", icao: "KMIA", name: "Miami International", city: "Miami", countryCode: "US", countryName: "United States", region: "North America", lat: 25.7959, lon: -80.287, terminals: ["North", "Central", "South"] },
  { iata: "YYZ", icao: "CYYZ", name: "Toronto Pearson International", city: "Toronto", countryCode: "CA", countryName: "Canada", region: "North America", lat: 43.6777, lon: -79.6248, terminals: ["T1", "T3"] },
  { iata: "YVR", icao: "CYVR", name: "Vancouver International", city: "Vancouver", countryCode: "CA", countryName: "Canada", region: "North America", lat: 49.1967, lon: -123.1815, terminals: ["Main", "South"] },
  { iata: "MEX", icao: "MMMX", name: "Benito Juarez International", city: "Mexico City", countryCode: "MX", countryName: "Mexico", region: "North America", lat: 19.4363, lon: -99.0721, terminals: ["T1", "T2"] },
  // South America
  { iata: "GRU", icao: "SBGR", name: "Sao Paulo Guarulhos International", city: "Sao Paulo", countryCode: "BR", countryName: "Brazil", region: "South America", lat: -23.4356, lon: -46.4731, terminals: ["T1", "T2", "T3"] },
  { iata: "BOG", icao: "SKBO", name: "El Dorado International", city: "Bogota", countryCode: "CO", countryName: "Colombia", region: "South America", lat: 4.7016, lon: -74.1469, terminals: ["T1", "T2"] },
  { iata: "SCL", icao: "SCEL", name: "Arturo Merino Benitez", city: "Santiago", countryCode: "CL", countryName: "Chile", region: "South America", lat: -33.393, lon: -70.7858, terminals: ["T1", "T2"] },
  { iata: "EZE", icao: "SAEZ", name: "Ministro Pistarini International", city: "Buenos Aires", countryCode: "AR", countryName: "Argentina", region: "South America", lat: -34.8222, lon: -58.5358, terminals: ["TA", "TB", "TC"] },
  // Africa
  { iata: "JNB", icao: "FAOR", name: "O.R. Tambo International", city: "Johannesburg", countryCode: "ZA", countryName: "South Africa", region: "Africa", lat: -26.1367, lon: 28.2411, terminals: ["TA", "TB"] },
  { iata: "CAI", icao: "HECA", name: "Cairo International", city: "Cairo", countryCode: "EG", countryName: "Egypt", region: "Africa", lat: 30.1219, lon: 31.4056, terminals: ["T1", "T2", "T3"] },
  { iata: "ADD", icao: "HAAB", name: "Bole International", city: "Addis Ababa", countryCode: "ET", countryName: "Ethiopia", region: "Africa", lat: 8.9779, lon: 38.7993, terminals: ["T1", "T2"] },
  { iata: "NBO", icao: "HKJK", name: "Jomo Kenyatta International", city: "Nairobi", countryCode: "KE", countryName: "Kenya", region: "Africa", lat: -1.3192, lon: 36.9278, terminals: ["T1A", "T1B", "T2"] },
  { iata: "CMN", icao: "GMMN", name: "Mohammed V International", city: "Casablanca", countryCode: "MA", countryName: "Morocco", region: "Africa", lat: 33.3675, lon: -7.5899, terminals: ["T1", "T2"] },
  { iata: "LOS", icao: "DNMM", name: "Murtala Muhammed International", city: "Lagos", countryCode: "NG", countryName: "Nigeria", region: "Africa", lat: 6.5774, lon: 3.3212, terminals: ["INTL", "MMA2"] },
];

export const AIRPORT_BY_IATA: Record<string, Airport> = Object.fromEntries(AIRPORTS.map((a) => [a.iata, a]));
export const AIRLINE_BY_CODE: Record<string, Airline> = Object.fromEntries(AIRLINES.map((a) => [a.code, a]));
export const AIRCRAFT_BY_ID: Record<string, AircraftSpec> = Object.fromEntries(AIRCRAFT_FLEET.map((a) => [a.id, a]));

/** Great-circle distance between two airports in whole km. */
export function haversineKm(a: Airport, b: Airport): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.max(120, Math.round(2 * R * Math.asin(Math.sqrt(h))));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export type FlightOffer = {
  offerId: string;
  bookingType: "domestic" | "international";
  airlineCode: string;
  airlineName: string;
  alliance: Airline["alliance"];
  flightNumber: string;
  aircraftId: string;
  aircraftModel: string;
  aircraftCategory: AircraftSpec["category"];
  originIata: string;
  originCity: string;
  originCountry: string;
  destIata: string;
  destCity: string;
  destCountry: string;
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  nextDayArrival: boolean;
  durationMinutes: number;
  distanceKm: number;
  stops: number;
  viaAirport: string | null;
  terminal: string;
  gate: string;
  cabinClass: CabinClass;
  baggageAllowance: string;
  seatsLeft: number;
  usdPerPassenger: number;
  gccPerPassenger: number;
  wifi: boolean;
  refundable: boolean;
};

export type SearchFlightsParams = {
  originIata: string;
  destIata: string;
  departureDate: string;
  cabinClass: CabinClass;
  passengers?: number;
  airlineCode?: string;
  aircraftId?: string;
  scope?: "all" | "domestic" | "international";
  nonStopOnly?: boolean;
  coinUsd?: number;
};

/**
 * Generates realistic, deterministic global & domestic commercial flight schedules
 * for any airport pair worldwide, including narrowbody, widebody, and regional fleets.
 */
export function searchWorldFlights(params: SearchFlightsParams): FlightOffer[] {
  const origin = AIRPORT_BY_IATA[params.originIata.toUpperCase()];
  const dest = AIRPORT_BY_IATA[params.destIata.toUpperCase()];
  if (!origin || !dest || origin.iata === dest.iata) return [];

  const isDomestic = origin.countryCode === dest.countryCode;
  const bookingType: "domestic" | "international" = isDomestic ? "domestic" : "international";
  if (params.scope && params.scope !== "all" && params.scope !== bookingType) return [];

  const coinUsd = params.coinUsd && params.coinUsd > 0 ? params.coinUsd : COIN_USD;
  const distKm = haversineKm(origin, dest);
  const cabinSpec = CABIN_CLASSES.find((c) => c.value === params.cabinClass) ?? CABIN_CLASSES[0];

  // Pick candidate airlines relevant to origin/destination regions + global mega-carriers.
  let carriers = AIRLINES.filter((al) => {
    if (isDomestic) {
      return al.countryCode === origin.countryCode || al.hubs.includes(origin.iata) || al.hubs.includes(dest.iata);
    }
    return (
      al.region === origin.region ||
      al.region === dest.region ||
      ["EK", "QR", "SQ", "LH", "BA", "AF", "UA", "DL", "TK"].includes(al.code)
    );
  });
  if (carriers.length === 0) carriers = AIRLINES.slice(0, 6);
  const filterAirline = params.airlineCode?.trim().toUpperCase();
  if (filterAirline) {
    carriers = AIRLINES.filter((a) => a.code === filterAirline);
  }

  // Filter eligible aircraft that can cover the distance or handle the corridor cleanly.
  const eligibleAircraft = AIRCRAFT_FLEET.filter((ac) => {
    if (params.aircraftId && ac.id !== params.aircraftId) return false;
    if (distKm > 4800 && ac.category === "Regional") return false;
    if (distKm > 7500 && ac.category === "Narrowbody" && ac.id !== "a321xlr") return false;
    if (distKm < 600 && ac.category === "Widebody" && !params.aircraftId) return false;
    return ac.rangeKm >= Math.min(distKm * 0.9, 14000);
  });
  const aircraftPool =
    eligibleAircraft.length > 0
      ? eligibleAircraft
      : params.aircraftId && AIRCRAFT_BY_ID[params.aircraftId]
        ? [AIRCRAFT_BY_ID[params.aircraftId]]
        : AIRCRAFT_FLEET.filter((a) => a.category === "Widebody");

  const departureSlots = ["05:45", "08:20", "11:15", "14:40", "17:55", "21:10", "23:30"];
  const connectingHubs = ["DXB", "DOH", "SIN", "LHR", "FRA", "IST", "ORD", "ADD"].filter(
    (h) => h !== origin.iata && h !== dest.iata,
  );

  const offers: FlightOffer[] = [];
  const slotCount = params.airlineCode || params.aircraftId ? Math.max(4, carriers.length * 2) : 8;

  for (let i = 0; i < slotCount; i++) {
    const carrier = carriers[i % carriers.length];
    const ac = aircraftPool[(i + hashSeed(origin.iata + dest.iata + carrier.code)) % aircraftPool.length];
    const seed = hashSeed(`${origin.iata}-${dest.iata}-${params.departureDate}-${carrier.code}-${ac.id}-${i}`);

    const canFlyDirect = ac.rangeKm >= distKm * 1.05 || isDomestic || distKm <= 12500;
    const stops = canFlyDirect ? (i % 4 === 3 && !isDomestic ? 1 : 0) : 1;
    if (params.nonStopOnly && stops > 0) continue;

    const viaAirport = stops > 0 ? connectingHubs[seed % connectingHubs.length] ?? "DXB" : null;
    const cruise = ac.cruiseKmh || 840;
    const flightMins = Math.round((distKm / cruise) * 60 + (isDomestic ? 32 : 48) + (stops > 0 ? 115 : 0));

    const depStr = departureSlots[(i + (seed % 3)) % departureSlots.length];
    const [depH, depM] = depStr.split(":").map(Number);
    const totalDepMins = depH * 60 + depM;
    const totalArrMins = totalDepMins + flightMins;
    const arrH = Math.floor(totalArrMins / 60) % 24;
    const arrM = totalArrMins % 60;
    const nextDayArrival = totalArrMins >= 24 * 60;

    // Economically grounded fare formula in USD (domestic & international bands)
    const baseUsd = isDomestic ? 48 + distKm * 0.085 : 135 + distKm * 0.095;
    const lowCostFactor = carrier.alliance === "Low-Cost" ? 0.84 : 1.06;
    const directFactor = stops === 0 ? 1.08 : 0.88;
    const timeSpread = 0.92 + ((seed % 19) * 0.01);
    const usdPerPassenger = Math.round(baseUsd * lowCostFactor * directFactor * timeSpread * cabinSpec.multiplier * 100) / 100;
    const gccPerPassenger = Math.round((usdPerPassenger / coinUsd) * 10000) / 10000;

    const flightNumDigits = 100 + (seed % 899);
    const flightNumber = `${carrier.code}${flightNumDigits}`;
    const terminal = origin.terminals[seed % origin.terminals.length] ?? "T1";
    const gate = `${String.fromCharCode(65 + (seed % 6))}${1 + (seed % 28)}`;

    offers.push({
      offerId: `${flightNumber}-${ac.id}-${params.departureDate}-${i}`,
      bookingType,
      airlineCode: carrier.code,
      airlineName: carrier.name,
      alliance: carrier.alliance,
      flightNumber,
      aircraftId: ac.id,
      aircraftModel: ac.model,
      aircraftCategory: ac.category,
      originIata: origin.iata,
      originCity: origin.city,
      originCountry: origin.countryName,
      destIata: dest.iata,
      destCity: dest.city,
      destCountry: dest.countryName,
      departureDate: params.departureDate,
      departureTime: depStr,
      arrivalTime: `${pad2(arrH)}:${pad2(arrM)}`,
      nextDayArrival,
      durationMinutes: flightMins,
      distanceKm: distKm,
      stops,
      viaAirport,
      terminal,
      gate,
      cabinClass: params.cabinClass,
      baggageAllowance: cabinSpec.baggage,
      seatsLeft: 4 + (seed % 24),
      usdPerPassenger,
      gccPerPassenger,
      wifi: ac.wifi,
      refundable: true,
    });
  }

  return offers;
}

export function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}
