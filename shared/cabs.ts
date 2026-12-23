import { COIN_USD } from "./gcc";

export type CabRideType = "city_cab" | "airport_transfer" | "outstation" | "hourly_rental";

export type CabVehicleClass =
  | "auto_tuk"
  | "moto_bike"
  | "hatchback_mini"
  | "sedan_prime"
  | "suv_xl"
  | "ev_green"
  | "luxury_chauffeur";

export const CAB_RIDE_TYPES: {
  value: CabRideType;
  label: string;
  multiplier: number;
  minKm: number;
  defaultKm: number;
}[] = [
  { value: "city_cab", label: "City Ride / Metered Taxi", multiplier: 1.0, minKm: 2, defaultKm: 12 },
  { value: "airport_transfer", label: "Airport Pickup & Drop", multiplier: 1.18, minKm: 8, defaultKm: 28 },
  { value: "outstation", label: "Intercity & Outstation", multiplier: 0.94, minKm: 30, defaultKm: 145 },
  { value: "hourly_rental", label: "Hourly Chauffeur Package", multiplier: 1.25, minKm: 20, defaultKm: 40 },
];

export const CAB_VEHICLE_CLASSES: {
  value: CabVehicleClass;
  label: string;
  maxPax: number;
  luggageBags: number;
  rateMultiplier: number;
  baseAddonUsd: number;
}[] = [
  { value: "auto_tuk", label: "Auto-Rickshaw / Tuk-Tuk", maxPax: 3, luggageBags: 1, rateMultiplier: 0.55, baseAddonUsd: 0 },
  { value: "moto_bike", label: "Moto / Bike Taxi", maxPax: 1, luggageBags: 1, rateMultiplier: 0.42, baseAddonUsd: 0 },
  { value: "hatchback_mini", label: "Mini / Economy Hatchback", maxPax: 4, luggageBags: 2, rateMultiplier: 0.88, baseAddonUsd: 1.2 },
  { value: "sedan_prime", label: "Prime Sedan / Comfort", maxPax: 4, luggageBags: 3, rateMultiplier: 1.0, baseAddonUsd: 2.2 },
  { value: "suv_xl", label: "XL SUV / 6-Seater MPV", maxPax: 6, luggageBags: 5, rateMultiplier: 1.48, baseAddonUsd: 4.5 },
  { value: "ev_green", label: "Electric Zero-Emission EV", maxPax: 4, luggageBags: 3, rateMultiplier: 1.06, baseAddonUsd: 2.0 },
  { value: "luxury_chauffeur", label: "Executive Black / Chauffeur", maxPax: 3, luggageBags: 3, rateMultiplier: 2.35, baseAddonUsd: 12.0 },
];

export type CabOperator = {
  code: string;
  name: string;
  coverageRegion: string;
  hqCountry: string;
  activeCities: number;
  dispatchChannel: string;
};

export const CAB_OPERATORS: CabOperator[] = [
  { code: "OLA", name: "Ola Cabs & Ola Electric", coverageRegion: "India, UK, Australia, New Zealand", hqCountry: "IN", activeCities: 250, dispatchChannel: "PIN OTP + Live Dispatch" },
  { code: "UBER", name: "Uber Global Ride-Hailing", coverageRegion: "70+ Countries Worldwide", hqCountry: "US", activeCities: 10500, dispatchChannel: "PIN OTP + App/Voucher Sync" },
  { code: "LYFT", name: "Lyft Mobility", coverageRegion: "United States & Canada", hqCountry: "US", activeCities: 650, dispatchChannel: "Lyft Pass + PIN Dispatch" },
  { code: "GRAB", name: "GrabCar & JustGrab", coverageRegion: "Southeast Asia (SG, MY, TH, ID, VN, PH)", hqCountry: "SG", activeCities: 500, dispatchChannel: "Grab PIN + QR Boarding" },
  { code: "DIDI", name: "DiDi Chuxing Global", coverageRegion: "China, LatAm, Australia & Japan", hqCountry: "CN", activeCities: 4000, dispatchChannel: "DiDi PIN Dispatch" },
  { code: "BOLT", name: "Bolt Rides", coverageRegion: "Europe, UK & Africa (45+ Countries)", hqCountry: "EE", activeCities: 500, dispatchChannel: "Bolt PIN + Taxi Integration" },
  { code: "CAREEM", name: "Careem / Hala Rides", coverageRegion: "Middle East & North Africa", hqCountry: "AE", activeCities: 100, dispatchChannel: "Careem PIN + RTA Dispatch" },
  { code: "FREENOW", name: "FREENOW European Taxi", coverageRegion: "UK, Germany, France, Italy, Spain, Ireland", hqCountry: "DE", activeCities: 150, dispatchChannel: "Licensed Metered Taxi" },
  { code: "BLU", name: "BluSmart EV Cabs", coverageRegion: "Delhi NCR, Bengaluru & Mumbai", hqCountry: "IN", activeCities: 12, dispatchChannel: "Zero-Surge Scheduled EV" },
  { code: "RAPIDO", name: "Rapido Cab & Auto", coverageRegion: "Pan-India Cities & Highways", hqCountry: "IN", activeCities: 120, dispatchChannel: "4-Digit PIN Immediate" },
  { code: "MERU", name: "Meru & Savaari Outstation", coverageRegion: "India Airports & Intercity", hqCountry: "IN", activeCities: 98, dispatchChannel: "Airport Kiosk & Highway" },
  { code: "LBC", name: "London Black Cab / Addison Lee", coverageRegion: "Greater London & Heathrow/Gatwick", hqCountry: "GB", activeCities: 18, dispatchChannel: "TX Electric & Executive Fleet" },
  { code: "CURB", name: "NYC Yellow Cab / Curb", coverageRegion: "New York & 65+ US Metro Taxis", hqCountry: "US", activeCities: 65, dispatchChannel: "Pair & Pay Medallion Taxi" },
  { code: "G7", name: "G7 Taxi Paris", coverageRegion: "Paris & Ile-de-France / CDG / Orly", hqCountry: "FR", activeCities: 15, dispatchChannel: "Priority Bus-Lane Dispatch" },
  { code: "DTC", name: "Dubai Taxi Corporation (RTA)", coverageRegion: "Dubai DXB / DWC & UAE Emirates", hqCountry: "AE", activeCities: 7, dispatchChannel: "RTA Airport & Limo Fleet" },
  { code: "GOJEK", name: "Gojek GoCar & Bluebird", coverageRegion: "Indonesia & Singapore", hqCountry: "ID", activeCities: 170, dispatchChannel: "GoCar Instant PIN" },
  { code: "KAKAOT", name: "Kakao T Mobility", coverageRegion: "Seoul, Busan & South Korea", hqCountry: "KR", activeCities: 85, dispatchChannel: "Venti & Blue Taxi" },
  { code: "GOTAXI", name: "GO Taxi Japan", coverageRegion: "Tokyo, Osaka, Kyoto & 45 Prefectures", hqCountry: "JP", activeCities: 190, dispatchChannel: "JapanTaxi Automated Dispatch" },
  { code: "CABIFY", name: "Cabify Corporate & Taxi", coverageRegion: "Spain, Mexico, Colombia, Chile, Argentina", hqCountry: "ES", activeCities: 90, dispatchChannel: "Verified Driver & VTC" },
  { code: "99TAXI", name: "99Pop & 99Taxi", coverageRegion: "Brazil Nationwide", hqCountry: "BR", activeCities: 1600, dispatchChannel: "Instant Municipal Taxi & Pop" },
  { code: "13CABS", name: "13cabs Australia", coverageRegion: "Sydney, Melbourne, Brisbane & Perth", hqCountry: "AU", activeCities: 45, dispatchChannel: "Flat-Price Airport & City" },
  { code: "YANDEX", name: "Yandex Go Mobility", coverageRegion: "CIS, Caucasus & Central Asia", hqCountry: "KZ", activeCities: 300, dispatchChannel: "Comfort+ & Premier" },
  { code: "INDRIVE", name: "inDrive Global City & Intercity", coverageRegion: "46 Countries (Asia, LatAm, Africa)", hqCountry: "US", activeCities: 700, dispatchChannel: "Direct Fare Settlement" },
  { code: "BLACKLANE", name: "Blacklane Global Chauffeur", coverageRegion: "50+ Countries Airports & Financial Hubs", hqCountry: "DE", activeCities: 300, dispatchChannel: "Meet-and-Greet 60m Wait" },
  { code: "SIXT", name: "SIXT Ride Worldwide", coverageRegion: "Europe, US & Global Airports", hqCountry: "DE", activeCities: 250, dispatchChannel: "Flight-Tracked Chauffeur" },
  { code: "LOCAL", name: "City Official Metered Taxi", coverageRegion: "All Domestic & International Hubs", hqCountry: "GL", activeCities: 5000, dispatchChannel: "Municipal Rank & Stand" },
];

export type CabFleetListing = {
  fleetId: string;
  operatorCode: string;
  operatorName: string;
  city: string;
  zoneOrAirport: string;
  countryCode: string;
  countryName: string;
  region: "Asia" | "Middle East" | "Europe" | "North America" | "South America" | "Africa" | "Oceania";
  baseFareUsd: number;
  perKmUsd: number;
  etaMinutes: number;
  supportsAirport: boolean;
  supportsOutstation: boolean;
  availableVehicles: CabVehicleClass[];
};

export const CAB_FLEETS: CabFleetListing[] = [
  // India Domestic & Intercity
  { fleetId: "IN-DEL-OLA-01", operatorCode: "OLA", operatorName: "Ola Cabs & Ola Electric", city: "New Delhi", zoneOrAirport: "Connaught Place / IGI Terminal 3", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.2, perKmUsd: 0.24, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "moto_bike", "hatchback_mini", "sedan_prime", "suv_xl", "ev_green"] },
  { fleetId: "IN-DEL-BLU-02", operatorCode: "BLU", operatorName: "BluSmart EV Cabs", city: "New Delhi", zoneOrAirport: "Delhi NCR / Gurugram / Noida", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.6, perKmUsd: 0.28, etaMinutes: 6, supportsAirport: true, supportsOutstation: false, availableVehicles: ["ev_green", "sedan_prime", "suv_xl"] },
  { fleetId: "IN-DEL-UBER-03", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "New Delhi", zoneOrAirport: "IGI Airport & NCR", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.35, perKmUsd: 0.26, etaMinutes: 3, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "moto_bike", "hatchback_mini", "sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "IN-BOM-OLA-01", operatorCode: "OLA", operatorName: "Ola Cabs & Ola Electric", city: "Mumbai", zoneOrAirport: "BKC / South Mumbai / CSMIA T2", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.25, perKmUsd: 0.25, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "IN-BOM-MERU-02", operatorCode: "MERU", operatorName: "Meru & Savaari Outstation", city: "Mumbai", zoneOrAirport: "CSMIA Airport / Mumbai-Pune Expy", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.8, perKmUsd: 0.27, etaMinutes: 7, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "IN-BLR-OLA-01", operatorCode: "OLA", operatorName: "Ola Cabs & Ola Electric", city: "Bengaluru", zoneOrAirport: "MG Road / Whitefield / KIA Airport", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.2, perKmUsd: 0.26, etaMinutes: 5, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "moto_bike", "hatchback_mini", "sedan_prime", "suv_xl", "ev_green"] },
  { fleetId: "IN-BLR-RAP-02", operatorCode: "RAPIDO", operatorName: "Rapido Cab & Auto", city: "Bengaluru", zoneOrAirport: "Electronic City / Indiranagar / Koramangala", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 0.9, perKmUsd: 0.21, etaMinutes: 3, supportsAirport: true, supportsOutstation: false, availableVehicles: ["auto_tuk", "moto_bike", "hatchback_mini", "sedan_prime"] },
  { fleetId: "IN-HYD-UBER-01", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "Hyderabad", zoneOrAirport: "HITEC City / RGIA Shamshabad", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.15, perKmUsd: 0.23, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "moto_bike", "hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "IN-MAA-OLA-01", operatorCode: "OLA", operatorName: "Ola Cabs & Ola Electric", city: "Chennai", zoneOrAirport: "Guindy / OMR / MAA Airport", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.1, perKmUsd: 0.22, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "IN-JAI-INDV-01", operatorCode: "INDRIVE", operatorName: "inDrive Global City & Intercity", city: "Jaipur", zoneOrAirport: "Pink City / NH-48 Jaipur-Delhi", countryCode: "IN", countryName: "India", region: "Asia", baseFareUsd: 1.0, perKmUsd: 0.2, etaMinutes: 5, supportsAirport: true, supportsOutstation: true, availableVehicles: ["auto_tuk", "hatchback_mini", "sedan_prime", "suv_xl"] },
  // Middle East
  { fleetId: "AE-DXB-CAREEM-01", operatorCode: "CAREEM", operatorName: "Careem / Hala Rides", city: "Dubai", zoneOrAirport: "Downtown / DXB Terminal 1-3 / Marina", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseFareUsd: 3.4, perKmUsd: 0.72, etaMinutes: 3, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "AE-DXB-DTC-02", operatorCode: "DTC", operatorName: "Dubai Taxi Corporation (RTA)", city: "Dubai", zoneOrAirport: "RTA Hala / Emirates DXB / Abu Dhabi Intercity", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseFareUsd: 3.25, perKmUsd: 0.65, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "AE-AUH-UBER-01", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "Abu Dhabi", zoneOrAirport: "Corniche / Yas Island / AUH Terminal A", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseFareUsd: 3.5, perKmUsd: 0.75, etaMinutes: 5, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "QA-DOH-CAREEM-01", operatorCode: "CAREEM", operatorName: "Careem / Hala Rides", city: "Doha", zoneOrAirport: "West Bay / Hamad Intl DOH", countryCode: "QA", countryName: "Qatar", region: "Middle East", baseFareUsd: 3.0, perKmUsd: 0.68, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "SA-RUH-UBER-01", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "Riyadh", zoneOrAirport: "KAFD / King Khalid Airport RUH", countryCode: "SA", countryName: "Saudi Arabia", region: "Middle East", baseFareUsd: 3.1, perKmUsd: 0.62, etaMinutes: 5, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "luxury_chauffeur"] },
  // Europe & UK
  { fleetId: "GB-LON-LBC-01", operatorCode: "LBC", operatorName: "London Black Cab / Addison Lee", city: "London", zoneOrAirport: "Westminster / Canary Wharf / Heathrow LHR", countryCode: "GB", countryName: "United Kingdom", region: "Europe", baseFareUsd: 5.8, perKmUsd: 2.15, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "GB-LON-BOLT-02", operatorCode: "BOLT", operatorName: "Bolt Rides", city: "London", zoneOrAirport: "Central Zones 1-4 / Gatwick / Stansted", countryCode: "GB", countryName: "United Kingdom", region: "Europe", baseFareUsd: 4.5, perKmUsd: 1.75, etaMinutes: 3, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "GB-LON-OLA-03", operatorCode: "OLA", operatorName: "Ola Cabs & Ola Electric", city: "London", zoneOrAirport: "London Metro & Birmingham", countryCode: "GB", countryName: "United Kingdom", region: "Europe", baseFareUsd: 4.6, perKmUsd: 1.78, etaMinutes: 5, supportsAirport: true, supportsOutstation: false, availableVehicles: ["hatchback_mini", "sedan_prime", "ev_green"] },
  { fleetId: "FR-PAR-G7-01", operatorCode: "G7", operatorName: "G7 Taxi Paris", city: "Paris", zoneOrAirport: "Champs-Elysees / La Defense / CDG & Orly", countryCode: "FR", countryName: "France", region: "Europe", baseFareUsd: 5.2, perKmUsd: 1.85, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "FR-PAR-BOLT-02", operatorCode: "BOLT", operatorName: "Bolt Rides", city: "Paris", zoneOrAirport: "Central Paris / Versailles / CDG", countryCode: "FR", countryName: "France", region: "Europe", baseFareUsd: 4.2, perKmUsd: 1.65, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "ev_green", "suv_xl"] },
  { fleetId: "DE-FRA-FREE-01", operatorCode: "FREENOW", operatorName: "FREENOW European Taxi", city: "Frankfurt", zoneOrAirport: "Bankenviertel / Messe / FRA Terminal 1-2", countryCode: "DE", countryName: "Germany", region: "Europe", baseFareUsd: 4.9, perKmUsd: 2.05, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "NL-AMS-UBER-01", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "Amsterdam", zoneOrAirport: "Centraal / Zuidas / Schiphol AMS", countryCode: "NL", countryName: "Netherlands", region: "Europe", baseFareUsd: 4.8, perKmUsd: 2.1, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "ES-MAD-CAB-01", operatorCode: "CABIFY", operatorName: "Cabify Corporate & Taxi", city: "Madrid", zoneOrAirport: "Salamanca / Atocha / Barajas MAD", countryCode: "ES", countryName: "Spain", region: "Europe", baseFareUsd: 3.6, perKmUsd: 1.4, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "ev_green", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "CH-ZRH-BLK-01", operatorCode: "BLACKLANE", operatorName: "Blacklane Global Chauffeur", city: "Zurich", zoneOrAirport: "Paradeplatz / Zurich ZRH / Geneva", countryCode: "CH", countryName: "Switzerland", region: "Europe", baseFareUsd: 12.0, perKmUsd: 3.4, etaMinutes: 8, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "ev_green", "suv_xl", "luxury_chauffeur"] },
  // North & South America
  { fleetId: "US-NYC-CURB-01", operatorCode: "CURB", operatorName: "NYC Yellow Cab / Curb", city: "New York", zoneOrAirport: "Manhattan / JFK / LaGuardia / Newark", countryCode: "US", countryName: "United States", region: "North America", baseFareUsd: 4.5, perKmUsd: 1.95, etaMinutes: 3, supportsAirport: true, supportsOutstation: false, availableVehicles: ["sedan_prime", "suv_xl", "ev_green"] },
  { fleetId: "US-NYC-UBER-02", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "New York", zoneOrAirport: "All 5 Boroughs / JFK / EWR / LGA", countryCode: "US", countryName: "United States", region: "North America", baseFareUsd: 4.8, perKmUsd: 2.05, etaMinutes: 3, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "US-LAX-LYFT-01", operatorCode: "LYFT", operatorName: "Lyft Mobility", city: "Los Angeles", zoneOrAirport: "Downtown / Santa Monica / LAX", countryCode: "US", countryName: "United States", region: "North America", baseFareUsd: 3.9, perKmUsd: 1.72, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "US-DFW-UBER-01", operatorCode: "UBER", operatorName: "Uber Global Ride-Hailing", city: "Dallas", zoneOrAirport: "Uptown / DFW Airport / Fort Worth", countryCode: "US", countryName: "United States", region: "North America", baseFareUsd: 3.2, perKmUsd: 1.38, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "CA-YYZ-LYFT-01", operatorCode: "LYFT", operatorName: "Lyft Mobility", city: "Toronto", zoneOrAirport: "Financial District / Pearson YYZ", countryCode: "CA", countryName: "Canada", region: "North America", baseFareUsd: 3.6, perKmUsd: 1.45, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "ev_green"] },
  { fleetId: "MX-MEX-DIDI-01", operatorCode: "DIDI", operatorName: "DiDi Chuxing Global", city: "Mexico City", zoneOrAirport: "Polanco / Reforma / AICM MEX", countryCode: "MX", countryName: "Mexico", region: "North America", baseFareUsd: 1.75, perKmUsd: 0.48, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "BR-GRU-99-01", operatorCode: "99TAXI", operatorName: "99Pop & 99Taxi", city: "Sao Paulo", zoneOrAirport: "Faria Lima / Paulista / Guarulhos GRU", countryCode: "BR", countryName: "Brazil", region: "South America", baseFareUsd: 1.65, perKmUsd: 0.52, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["moto_bike", "hatchback_mini", "sedan_prime", "suv_xl"] },
  // Asia-Pacific, Oceania & Africa
  { fleetId: "SG-SIN-GRAB-01", operatorCode: "GRAB", operatorName: "GrabCar & JustGrab", city: "Singapore", zoneOrAirport: "Marina Bay / Orchard / Changi Airport", countryCode: "SG", countryName: "Singapore", region: "Asia", baseFareUsd: 3.6, perKmUsd: 0.95, etaMinutes: 3, supportsAirport: true, supportsOutstation: false, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "JP-TYO-GO-01", operatorCode: "GOTAXI", operatorName: "GO Taxi Japan", city: "Tokyo", zoneOrAirport: "Shinjuku / Ginza / Haneda & Narita", countryCode: "JP", countryName: "Japan", region: "Asia", baseFareUsd: 4.1, perKmUsd: 2.25, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "KR-SEL-KKO-01", operatorCode: "KAKAOT", operatorName: "Kakao T Mobility", city: "Seoul", zoneOrAirport: "Gangnam / Myeongdong / Incheon ICN", countryCode: "KR", countryName: "South Korea", region: "Asia", baseFareUsd: 3.4, perKmUsd: 0.92, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "CN-SHA-DIDI-01", operatorCode: "DIDI", operatorName: "DiDi Chuxing Global", city: "Shanghai", zoneOrAirport: "Lujiazui / Hongqiao / Pudong PVG", countryCode: "CN", countryName: "China", region: "Asia", baseFareUsd: 2.1, perKmUsd: 0.56, etaMinutes: 3, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "ev_green", "suv_xl", "luxury_chauffeur"] },
  { fleetId: "TH-BKK-GRAB-01", operatorCode: "GRAB", operatorName: "GrabCar & JustGrab", city: "Bangkok", zoneOrAirport: "Sukhumvit / Silom / Suvarnabhumi BKK", countryCode: "TH", countryName: "Thailand", region: "Asia", baseFareUsd: 1.5, perKmUsd: 0.34, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["moto_bike", "auto_tuk", "hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "ID-JKT-GOJ-01", operatorCode: "GOJEK", operatorName: "Gojek GoCar & Bluebird", city: "Jakarta", zoneOrAirport: "SCBD / Sudirman / CGK Airport", countryCode: "ID", countryName: "Indonesia", region: "Asia", baseFareUsd: 1.3, perKmUsd: 0.32, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["moto_bike", "hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "AU-SYD-13C-01", operatorCode: "13CABS", operatorName: "13cabs Australia", city: "Sydney", zoneOrAirport: "Sydney CBD / Bondi / Kingsford Smith SYD", countryCode: "AU", countryName: "Australia", region: "Oceania", baseFareUsd: 3.9, perKmUsd: 1.55, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["sedan_prime", "suv_xl", "ev_green", "luxury_chauffeur"] },
  { fleetId: "ZA-JNB-BOLT-01", operatorCode: "BOLT", operatorName: "Bolt Rides", city: "Johannesburg", zoneOrAirport: "Sandton / Rosebank / OR Tambo JNB", countryCode: "ZA", countryName: "South Africa", region: "Africa", baseFareUsd: 1.9, perKmUsd: 0.58, etaMinutes: 4, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl"] },
  { fleetId: "EG-CAI-CAREEM-01", operatorCode: "CAREEM", operatorName: "Careem / Hala Rides", city: "Cairo", zoneOrAirport: "Zamalek / Giza / Cairo Intl CAI", countryCode: "EG", countryName: "Egypt", region: "Africa", baseFareUsd: 1.25, perKmUsd: 0.28, etaMinutes: 5, supportsAirport: true, supportsOutstation: true, availableVehicles: ["hatchback_mini", "sedan_prime", "suv_xl"] },
];

export const CAB_FLEET_BY_ID: Record<string, CabFleetListing> = Object.fromEntries(
  CAB_FLEETS.map((f) => [f.fleetId, f]),
);

export type CabQuote = CabFleetListing & {
  bookingScope: "domestic" | "international";
  rideType: CabRideType;
  rideTypeLabel: string;
  vehicleClass: CabVehicleClass;
  vehicleLabel: string;
  maxPax: number;
  luggageBags: number;
  distanceKm: number;
  estimatedDurationMin: number;
  totalUsd: number;
  totalGcc: number;
};

export function quoteCabRides(params: {
  rideType: CabRideType;
  vehicleClass: CabVehicleClass;
  distanceKm: number;
  passengersCount: number;
  userCountryCode?: string | null;
  scope?: "all" | "domestic" | "international";
  countryCode?: string;
  operatorCode?: string;
  query?: string;
  coinUsd?: number;
}): CabQuote[] {
  const coinUsd = params.coinUsd && params.coinUsd > 0 ? params.coinUsd : COIN_USD;
  const homeCc = (params.userCountryCode || "IN").trim().toUpperCase();
  const filterCc = params.countryCode?.trim().toUpperCase() || "";
  const filterOp = params.operatorCode?.trim().toUpperCase() || "";
  const searchQ = (params.query ?? "").trim().toLowerCase();

  const rideSpec = CAB_RIDE_TYPES.find((r) => r.value === params.rideType) ?? CAB_RIDE_TYPES[0];
  const requestedVehicle = CAB_VEHICLE_CLASSES.find((v) => v.value === params.vehicleClass) ?? CAB_VEHICLE_CLASSES[3];
  const km = Math.max(rideSpec.minKm, Math.min(1200, Number(params.distanceKm) || rideSpec.defaultKm));
  const pax = Math.max(1, Math.min(6, Math.floor(params.passengersCount || 1)));

  const out: CabQuote[] = [];
  for (const fleet of CAB_FLEETS) {
    if (params.rideType === "airport_transfer" && !fleet.supportsAirport) continue;
    if (params.rideType === "outstation" && !fleet.supportsOutstation) continue;

    const matchingVehicle = fleet.availableVehicles.includes(requestedVehicle.value)
      ? requestedVehicle
      : CAB_VEHICLE_CLASSES.find((v) => v.value === fleet.availableVehicles[0]) ?? requestedVehicle;

    if (matchingVehicle.maxPax < pax) {
      const larger = fleet.availableVehicles
        .map((code) => CAB_VEHICLE_CLASSES.find((v) => v.value === code))
        .find((v) => v && v.maxPax >= pax);
      if (!larger) continue;
    }

    const effectiveVehicle =
      matchingVehicle.maxPax >= pax
        ? matchingVehicle
        : fleet.availableVehicles
            .map((code) => CAB_VEHICLE_CLASSES.find((v) => v.value === code))
            .find((v) => v && v.maxPax >= pax) ?? matchingVehicle;

    const isDomestic = fleet.countryCode === homeCc;
    const bookingScope: "domestic" | "international" = isDomestic ? "domestic" : "international";
    if (params.scope && params.scope !== "all" && params.scope !== bookingScope) continue;
    if (filterCc && fleet.countryCode !== filterCc) continue;
    if (filterOp && fleet.operatorCode !== filterOp) continue;
    if (searchQ) {
      const hay = `${fleet.operatorName} ${fleet.operatorCode} ${fleet.city} ${fleet.zoneOrAirport} ${fleet.countryName}`.toLowerCase();
      if (!hay.includes(searchQ)) continue;
    }

    const rawUsd =
      (fleet.baseFareUsd + effectiveVehicle.baseAddonUsd + km * fleet.perKmUsd * effectiveVehicle.rateMultiplier) *
      rideSpec.multiplier;
    const totalUsd = Math.round(rawUsd * 100) / 100;
    const totalGcc = Math.round((totalUsd / coinUsd) * 10000) / 10000;
    const speedKmh = params.rideType === "outstation" ? 58 : 28;
    const estimatedDurationMin = Math.max(8, Math.round((km / speedKmh) * 60));

    out.push({
      ...fleet,
      bookingScope,
      rideType: rideSpec.value,
      rideTypeLabel: rideSpec.label,
      vehicleClass: effectiveVehicle.value,
      vehicleLabel: effectiveVehicle.label,
      maxPax: effectiveVehicle.maxPax,
      luggageBags: effectiveVehicle.luggageBags,
      distanceKm: Math.round(km * 10) / 10,
      estimatedDurationMin,
      totalUsd,
      totalGcc,
    });
  }

  return out;
}
