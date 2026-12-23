import { COIN_USD } from "./gcc";

export type PropertyCategory =
  | "hotel"
  | "motel"
  | "resort"
  | "serviced_apartment"
  | "hostel"
  | "inn";

export type RoomCategory =
  | "standard"
  | "twin_motel"
  | "deluxe"
  | "executive_suite"
  | "family_villa"
  | "presidential";

export type BoardBasis = "room_only" | "breakfast" | "half_board" | "all_inclusive";

export const PROPERTY_TYPES: { value: PropertyCategory; label: string }[] = [
  { value: "hotel", label: "Hotel" },
  { value: "motel", label: "Motel & Highway Lodge" },
  { value: "resort", label: "Resort" },
  { value: "serviced_apartment", label: "Serviced Apartment" },
  { value: "hostel", label: "Traveler Hostel" },
  { value: "inn", label: "Heritage Inn & B&B" },
];

export const ROOM_TYPES: {
  value: RoomCategory;
  label: string;
  bedConfig: string;
  maxGuests: number;
  multiplier: number;
}[] = [
  { value: "standard", label: "Standard Classic Room", bedConfig: "1 Queen Bed", maxGuests: 2, multiplier: 1.0 },
  { value: "twin_motel", label: "Twin Double / Motor Court", bedConfig: "2 Double Beds · Parking Access", maxGuests: 4, multiplier: 1.14 },
  { value: "deluxe", label: "Deluxe Panorama Room", bedConfig: "1 King Bed · Work Desk", maxGuests: 3, multiplier: 1.38 },
  { value: "executive_suite", label: "Executive Club Suite", bedConfig: "1 King Bed + Lounge", maxGuests: 4, multiplier: 2.15 },
  { value: "family_villa", label: "Two-Bedroom Family Residence", bedConfig: "1 King + 2 Twins · Kitchenette", maxGuests: 6, multiplier: 2.95 },
  { value: "presidential", label: "Presidential / Penthouse Suite", bedConfig: "Master Suite · Private Terrace", maxGuests: 4, multiplier: 5.1 },
];

export const BOARD_OPTIONS: {
  value: BoardBasis;
  label: string;
  addUsdPerNight: number;
}[] = [
  { value: "room_only", label: "Room Only", addUsdPerNight: 0 },
  { value: "breakfast", label: "Bed & Breakfast", addUsdPerNight: 18 },
  { value: "half_board", label: "Half Board (Breakfast & Dinner)", addUsdPerNight: 42 },
  { value: "all_inclusive", label: "All-Inclusive Dining", addUsdPerNight: 78 },
];

export type HotelChain = {
  code: string;
  name: string;
  segment: "Luxury" | "Upscale" | "Midscale" | "Motel & Economy" | "Extended Stay";
  hqCountry: string;
  propertiesGlobal: number;
};

export const HOTEL_CHAINS: HotelChain[] = [
  { code: "MAR", name: "Marriott International", segment: "Luxury", hqCountry: "US", propertiesGlobal: 8900 },
  { code: "HLT", name: "Hilton Worldwide", segment: "Upscale", hqCountry: "US", propertiesGlobal: 7600 },
  { code: "IHG", name: "IHG Hotels & Resorts", segment: "Upscale", hqCountry: "GB", propertiesGlobal: 6400 },
  { code: "ACC", name: "Accor (Pullman / Novotel / Ibis)", segment: "Midscale", hqCountry: "FR", propertiesGlobal: 5600 },
  { code: "WYN", name: "Wyndham & Super 8 Motels", segment: "Motel & Economy", hqCountry: "US", propertiesGlobal: 9200 },
  { code: "MOT6", name: "Motel 6 / Studio 6", segment: "Motel & Economy", hqCountry: "US", propertiesGlobal: 1450 },
  { code: "CHH", name: "Choice Hotels (Comfort / Quality Inn)", segment: "Motel & Economy", hqCountry: "US", propertiesGlobal: 7500 },
  { code: "BWH", name: "Best Western Hotels & Resorts", segment: "Midscale", hqCountry: "US", propertiesGlobal: 4300 },
  { code: "HYT", name: "Hyatt Hotels Corporation", segment: "Luxury", hqCountry: "US", propertiesGlobal: 1350 },
  { code: "RAD", name: "Radisson Hotel Group", segment: "Upscale", hqCountry: "BE", propertiesGlobal: 1180 },
  { code: "TAJ", name: "Taj Hotels (IHCL) & Ginger", segment: "Luxury", hqCountry: "IN", propertiesGlobal: 310 },
  { code: "OBR", name: "The Oberoi Group", segment: "Luxury", hqCountry: "IN", propertiesGlobal: 34 },
  { code: "ITC", name: "ITC Hotels", segment: "Luxury", hqCountry: "IN", propertiesGlobal: 130 },
  { code: "LEM", name: "Lemon Tree Hotels", segment: "Midscale", hqCountry: "IN", propertiesGlobal: 105 },
  { code: "TRV", name: "Travelodge UK & Europe", segment: "Motel & Economy", hqCountry: "GB", propertiesGlobal: 600 },
  { code: "PRM", name: "Premier Inn", segment: "Midscale", hqCountry: "GB", propertiesGlobal: 850 },
  { code: "JUM", name: "Jumeirah & Rotana Group", segment: "Luxury", hqCountry: "AE", propertiesGlobal: 115 },
  { code: "SHG", name: "Shangri-La & Banyan Tree", segment: "Luxury", hqCountry: "SG", propertiesGlobal: 185 },
  { code: "TYK", name: "Toyoko Inn & APA Hotels", segment: "Motel & Economy", hqCountry: "JP", propertiesGlobal: 680 },
  { code: "HZU", name: "H World (Hanting / Ji Hotel)", segment: "Midscale", hqCountry: "CN", propertiesGlobal: 9800 },
  { code: "FRSN", name: "Four Seasons & Mandarin Oriental", segment: "Luxury", hqCountry: "CA", propertiesGlobal: 170 },
  { code: "ESA", name: "Extended Stay America", segment: "Extended Stay", hqCountry: "US", propertiesGlobal: 720 },
  { code: "NHG", name: "Minor / NH Hotel Group", segment: "Upscale", hqCountry: "ES", propertiesGlobal: 540 },
  { code: "INDP", name: "Independent / Local Motel & Inn", segment: "Motel & Economy", hqCountry: "GL", propertiesGlobal: 25000 },
];

export type HospitalityProperty = {
  propertyId: string;
  chainCode: string;
  chainName: string;
  propertyName: string;
  propertyType: PropertyCategory;
  stars: number;
  districtOrHighway: string;
  city: string;
  countryCode: string;
  countryName: string;
  region: "Asia" | "Middle East" | "Europe" | "North America" | "South America" | "Africa" | "Oceania";
  baseUsdPerNight: number;
  checkInPolicy: string;
  checkOutPolicy: string;
  amenities: string[];
  freeParking: boolean;
  wifi: boolean;
  evCharger: boolean;
  airportShuttle: boolean;
  petFriendly: boolean;
  availableRooms: RoomCategory[];
};

export const HOSPITALITY_PROPERTIES: HospitalityProperty[] = [
  // India Domestic & Highway
  { propertyId: "IN-DEL-TAJ-01", chainCode: "TAJ", chainName: "Taj Hotels (IHCL) & Ginger", propertyName: "The Taj Mahal Hotel New Delhi", propertyType: "hotel", stars: 5, districtOrHighway: "Mansingh Road / Lutyens Delhi", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 215, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Pool", "Spa", "24h Concierge", "Airport Transfer"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "IN-DEL-GNG-02", chainCode: "TAJ", chainName: "Taj Hotels (IHCL) & Ginger", propertyName: "Ginger Aerocity Transit Hotel", propertyType: "hotel", stars: 3, districtOrHighway: "IGI Airport Hospitality District", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 62, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["24h Cafe", "Gym", "Self Check-In"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "twin_motel", "deluxe"] },
  { propertyId: "IN-DEL-MTL-03", chainCode: "INDP", chainName: "Independent / Local Motel & Inn", propertyName: "Yamuna Expressway Highway Motor Lodge", propertyType: "motel", stars: 3, districtOrHighway: "NH-19 / Yamuna Expy Exit 2", city: "New Delhi", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 34, checkInPolicy: "12:00", checkOutPolicy: "11:00", amenities: ["Direct Bay Parking", "24h Diner", "EV Fast Charge"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "IN-BOM-TAJ-01", chainCode: "TAJ", chainName: "Taj Hotels (IHCL) & Ginger", propertyName: "The Taj Mahal Palace Mumbai", propertyType: "hotel", stars: 5, districtOrHighway: "Apollo Bunder / Gateway of India", city: "Mumbai", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 265, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Sea View", "Jiva Spa", "Pool", "Butler"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "IN-BOM-MAR-02", chainCode: "MAR", chainName: "Marriott International", propertyName: "JW Marriott Mumbai Sahar", propertyType: "hotel", stars: 5, districtOrHighway: "Chhatrapati Shivaji Intl Terminal 2", city: "Mumbai", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 168, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Airport Shuttle", "Lagoon Pool", "Club Lounge"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "deluxe", "executive_suite"] },
  { propertyId: "IN-BLR-OBR-01", chainCode: "OBR", chainName: "The Oberoi Group", propertyName: "The Oberoi Bengaluru", propertyType: "hotel", stars: 5, districtOrHighway: "MG Road Tropical Gardens", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 195, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Private Balcony", "Spa", "Pool"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "IN-BLR-LEM-02", chainCode: "LEM", chainName: "Lemon Tree Hotels", propertyName: "Lemon Tree Premier Electronics City", propertyType: "serviced_apartment", stars: 4, districtOrHighway: "Hosur Road / Phase 1", city: "Bengaluru", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 74, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Kitchenette", "Workspace", "Pool", "Laundry"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "IN-GOI-TAJ-01", chainCode: "TAJ", chainName: "Taj Hotels (IHCL) & Ginger", propertyName: "Taj Exotica Resort & Spa Goa", propertyType: "resort", stars: 5, districtOrHighway: "Benaulim Beach / South Goa", city: "Goa", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 230, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Private Beach", "Golf", "Villas", "Kids Club"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["deluxe", "family_villa", "presidential"] },
  { propertyId: "IN-MAA-ITC-01", chainCode: "ITC", chainName: "ITC Hotels", propertyName: "ITC Grand Chola Chennai", propertyType: "hotel", stars: 5, districtOrHighway: "Guindy / Anna Salai", city: "Chennai", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 155, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["LEED Platinum", "3 Pools", "Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "family_villa", "presidential"] },
  { propertyId: "IN-HYD-HYT-01", chainCode: "HYT", chainName: "Hyatt Hotels Corporation", propertyName: "Park Hyatt Hyderabad", propertyType: "serviced_apartment", stars: 5, districtOrHighway: "Banjara Hills Road No. 2", city: "Hyderabad", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 142, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Serviced Residences", "The Manor", "Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["deluxe", "executive_suite", "family_villa"] },
  { propertyId: "IN-JAI-WYN-01", chainCode: "WYN", chainName: "Wyndham & Super 8 Motels", propertyName: "Days Inn Jaipur NH-48 Highway Court", propertyType: "motel", stars: 3, districtOrHighway: "NH-48 Delhi-Jaipur Corridor", city: "Jaipur", countryCode: "IN", countryName: "India", region: "Asia", baseUsdPerNight: 42, checkInPolicy: "13:00", checkOutPolicy: "11:00", amenities: ["Drive-Up Rooms", "Free Breakfast", "Petrol Forecourt Nearby"], freeParking: true, wifi: true, evCharger: false, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  // Middle East
  { propertyId: "AE-DXB-JUM-01", chainCode: "JUM", chainName: "Jumeirah & Rotana Group", propertyName: "Jumeirah Beach Resort Dubai", propertyType: "resort", stars: 5, districtOrHighway: "Umm Suqeim / Jumeirah Beach Rd", city: "Dubai", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseUsdPerNight: 340, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Private Beach", "Waterpark Access", "Marina"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "family_villa", "presidential"] },
  { propertyId: "AE-DXB-PRM-02", chainCode: "PRM", chainName: "Premier Inn", propertyName: "Premier Inn Dubai International Terminal", propertyType: "hotel", stars: 3, districtOrHighway: "DXB Airport Terminal 1 & 3 Link", city: "Dubai", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseUsdPerNight: 88, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["24h Costa & Diner", "Rooftop Pool", "Free Terminal Shuttle"], freeParking: true, wifi: true, evCharger: false, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "AE-AUH-RAD-01", chainCode: "RAD", chainName: "Radisson Hotel Group", propertyName: "Radisson Blu Yas Island Abu Dhabi", propertyType: "resort", stars: 4, districtOrHighway: "Yas Plaza / Marina Circuit", city: "Abu Dhabi", countryCode: "AE", countryName: "United Arab Emirates", region: "Middle East", baseUsdPerNight: 145, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Beach Access", "Pool", "Golf Link"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "deluxe", "family_villa"] },
  { propertyId: "QA-DOH-FRSN-01", chainCode: "FRSN", chainName: "Four Seasons & Mandarin Oriental", propertyName: "Mandarin Oriental Doha", propertyType: "hotel", stars: 5, districtOrHighway: "Msheireb Downtown Doha", city: "Doha", countryCode: "QA", countryName: "Qatar", region: "Middle East", baseUsdPerNight: 290, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Rooftop Pools", "Michelin-Grade Dining", "Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "SA-RUH-HLT-01", chainCode: "HLT", chainName: "Hilton Worldwide", propertyName: "Hilton Riyadh Hotel & Residences", propertyType: "serviced_apartment", stars: 5, districtOrHighway: "Eastern Ring Road / Granada", city: "Riyadh", countryCode: "SA", countryName: "Saudi Arabia", region: "Middle East", baseUsdPerNight: 190, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Indoor Pool", "Residences", "Metro Access"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "deluxe", "executive_suite", "family_villa"] },
  // Europe & UK
  { propertyId: "GB-LON-HLT-01", chainCode: "HLT", chainName: "Hilton Worldwide", propertyName: "Hilton London Paddington", propertyType: "hotel", stars: 4, districtOrHighway: "Praed Street / Heathrow Express", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", baseUsdPerNight: 210, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Direct Station Access", "Executive Lounge", "Gym"], freeParking: false, wifi: true, evCharger: false, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "deluxe", "executive_suite"] },
  { propertyId: "GB-LON-TRV-02", chainCode: "TRV", chainName: "Travelodge UK & Europe", propertyName: "Travelodge M4 Heathrow Central Lodge", propertyType: "motel", stars: 3, districtOrHighway: "Bath Road / M4 Junction 4", city: "London", countryCode: "GB", countryName: "United Kingdom", region: "Europe", baseUsdPerNight: 84, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Highway Access", "24h Bar Cafe", "Family Rooms"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "FR-PAR-ACC-01", chainCode: "ACC", chainName: "Accor (Pullman / Novotel / Ibis)", propertyName: "Pullman Paris Tour Eiffel", propertyType: "hotel", stars: 4, districtOrHighway: "18 Avenue de Suffren / 15th Arr.", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", baseUsdPerNight: 295, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Eiffel Balcony Views", "Fitness Terrace", "Bistro"], freeParking: false, wifi: true, evCharger: false, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "deluxe", "executive_suite"] },
  { propertyId: "FR-PAR-ACC-02", chainCode: "ACC", chainName: "Accor (Pullman / Novotel / Ibis)", propertyName: "ibis budget Paris Porte d'Italie Motor Inn", propertyType: "motel", stars: 2, districtOrHighway: "A6b / Boulevard Peripherique", city: "Paris", countryCode: "FR", countryName: "France", region: "Europe", baseUsdPerNight: 76, checkInPolicy: "14:00", checkOutPolicy: "11:00", amenities: ["Underground Garage", "24h Reception", "EV Charge"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel"] },
  { propertyId: "DE-FRA-BWH-01", chainCode: "BWH", chainName: "Best Western Hotels & Resorts", propertyName: "Best Western Plus Airport Frankfurt", propertyType: "hotel", stars: 4, districtOrHighway: "Gateway Gardens / Terminal 2", city: "Frankfurt", countryCode: "DE", countryName: "Germany", region: "Europe", baseUsdPerNight: 128, checkInPolicy: "15:00", checkOutPolicy: "11:00", amenities: ["Autobahn A3/A5 Link", "Sauna", "Airport Shuttle"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "twin_motel", "deluxe"] },
  { propertyId: "NL-AMS-NHG-01", chainCode: "NHG", chainName: "Minor / NH Hotel Group", propertyName: "NH Amsterdam Schiphol Airport", propertyType: "hotel", stars: 4, districtOrHighway: "Kruisweg / A4 Motorway", city: "Amsterdam", countryCode: "NL", countryName: "Netherlands", region: "Europe", baseUsdPerNight: 148, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Pool & Wellness", "Padel Court", "Shuttle"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "deluxe", "executive_suite"] },
  { propertyId: "IT-ROM-INDP-01", chainCode: "INDP", chainName: "Independent / Local Motel & Inn", propertyName: "Albergo Villa Monti Heritage Inn", propertyType: "inn", stars: 4, districtOrHighway: "Via Cavour / Centro Storico", city: "Rome", countryCode: "IT", countryName: "Italy", region: "Europe", baseUsdPerNight: 158, checkInPolicy: "14:00", checkOutPolicy: "11:00", amenities: ["Rooftop Espresso Terrace", "Historic Suites", "Breakfast Included"], freeParking: false, wifi: true, evCharger: false, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "deluxe", "family_villa"] },
  { propertyId: "CH-ZRH-MAR-01", chainCode: "MAR", chainName: "Marriott International", propertyName: "Zurich Marriott Hotel", propertyType: "hotel", stars: 5, districtOrHighway: "Limmat River / Central Station", city: "Zurich", countryCode: "CH", countryName: "Switzerland", region: "Europe", baseUsdPerNight: 315, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Riverfront", "M Club", "Sauna"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  // North & South America
  { propertyId: "US-NYC-MAR-01", chainCode: "MAR", chainName: "Marriott International", propertyName: "New York Marriott Marquis", propertyType: "hotel", stars: 4, districtOrHighway: "Broadway / Times Square", city: "New York", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 310, checkInPolicy: "16:00", checkOutPolicy: "11:00", amenities: ["Revolving Lounge", "Broadway Hub", "Gym"], freeParking: false, wifi: true, evCharger: false, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "deluxe", "executive_suite", "family_villa"] },
  { propertyId: "US-NYC-HST-02", chainCode: "INDP", chainName: "Independent / Local Motel & Inn", propertyName: "HI New York Midtown Pod Hostel", propertyType: "hostel", stars: 3, districtOrHighway: "Amsterdam Ave / Upper West Side", city: "New York", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 68, checkInPolicy: "15:00", checkOutPolicy: "11:00", amenities: ["Private & Shared Pods", "Courtyard Patio", "Co-working Lounge"], freeParking: false, wifi: true, evCharger: false, airportShuttle: false, petFriendly: false, availableRooms: ["standard", "twin_motel"] },
  { propertyId: "US-LAX-MOT6-01", chainCode: "MOT6", chainName: "Motel 6 / Studio 6", propertyName: "Motel 6 Hollywood Route 66", propertyType: "motel", stars: 2, districtOrHighway: "Hollywood Blvd / US-101", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 89, checkInPolicy: "15:00", checkOutPolicy: "11:00", amenities: ["Direct Courtyard Parking", "Pets Free", "24h Desk"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel"] },
  { propertyId: "US-LAX-HLT-02", chainCode: "HLT", chainName: "Hilton Worldwide", propertyName: "The Beverly Hilton Los Angeles", propertyType: "hotel", stars: 5, districtOrHighway: "Wilshire & Santa Monica Blvd", city: "Los Angeles", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 325, checkInPolicy: "16:00", checkOutPolicy: "12:00", amenities: ["Aqua Star Pool", "Red Carpet Ballroom", "Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "US-DFW-WYN-01", chainCode: "WYN", chainName: "Wyndham & Super 8 Motels", propertyName: "Super 8 by Wyndham DFW I-35E", propertyType: "motel", stars: 2, districtOrHighway: "I-35E Highway / DFW South", city: "Dallas", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 69, checkInPolicy: "14:00", checkOutPolicy: "11:00", amenities: ["Truck & RV Parking", "Continental Breakfast", "Outdoor Pool"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "US-HOU-ESA-01", chainCode: "ESA", chainName: "Extended Stay America", propertyName: "Extended Stay America Energy Corridor", propertyType: "serviced_apartment", stars: 3, districtOrHighway: "I-10 Katy Freeway", city: "Houston", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 86, checkInPolicy: "15:00", checkOutPolicy: "11:00", amenities: ["Full Kitchen", "On-Site Laundry", "Pet Friendly"], freeParking: true, wifi: true, evCharger: false, airportShuttle: false, petFriendly: true, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "US-MIA-CHH-01", chainCode: "CHH", chainName: "Choice Hotels (Comfort / Quality Inn)", propertyName: "Comfort Inn & Suites Miami Turnpike", propertyType: "motel", stars: 3, districtOrHighway: "US-1 / Miami International Hwy", city: "Miami", countryCode: "US", countryName: "United States", region: "North America", baseUsdPerNight: 108, checkInPolicy: "15:00", checkOutPolicy: "11:00", amenities: ["Free Hot Breakfast", "Pool", "Highway Parking"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "CA-YYZ-ACC-01", chainCode: "ACC", chainName: "Accor (Pullman / Novotel / Ibis)", propertyName: "Fairmont Royal York Toronto", propertyType: "hotel", stars: 5, districtOrHighway: "Front Street / Union Station", city: "Toronto", countryCode: "CA", countryName: "Canada", region: "North America", baseUsdPerNight: 245, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Union Pearson Rail", "Skylight Pool", "Heritage Lobby"], freeParking: false, wifi: true, evCharger: true, airportShuttle: false, petFriendly: true, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "MX-MEX-FRSN-01", chainCode: "FRSN", chainName: "Four Seasons & Mandarin Oriental", propertyName: "Four Seasons Hotel Mexico City", propertyType: "hotel", stars: 5, districtOrHighway: "Paseo de la Reforma", city: "Mexico City", countryCode: "MX", countryName: "Mexico", region: "North America", baseUsdPerNight: 360, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Garden Courtyard", "Rooftop Pool", "Fifty Mils Bar"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "BR-GRU-MAR-01", chainCode: "MAR", chainName: "Marriott International", propertyName: "Renaissance Sao Paulo Hotel", propertyType: "hotel", stars: 5, districtOrHighway: "Jardins / Alameda Santos", city: "Sao Paulo", countryCode: "BR", countryName: "Brazil", region: "South America", baseUsdPerNight: 185, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Theater", "Spa", "Helipad Transfer"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: true, availableRooms: ["standard", "deluxe", "executive_suite"] },
  // Asia-Pacific, Oceania & Africa
  { propertyId: "SG-SIN-SHG-01", chainCode: "SHG", chainName: "Shangri-La & Banyan Tree", propertyName: "Shangri-La Singapore Orchard", propertyType: "resort", stars: 5, districtOrHighway: "Orange Grove Rd / Orchard", city: "Singapore", countryCode: "SG", countryName: "Singapore", region: "Asia", baseUsdPerNight: 295, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["15-Acre Gardens", "Buds Play Space", "Chi Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "family_villa", "presidential"] },
  { propertyId: "JP-TYO-TYK-01", chainCode: "TYK", chainName: "Toyoko Inn & APA Hotels", propertyName: "Toyoko Inn Haneda Airport Inn", propertyType: "motel", stars: 3, districtOrHighway: "Otorii Station / Haneda Corridor", city: "Tokyo", countryCode: "JP", countryName: "Japan", region: "Asia", baseUsdPerNight: 78, checkInPolicy: "15:00", checkOutPolicy: "10:00", amenities: ["Free Haneda Shuttle", "Japanese Breakfast", "Compact Smart Rooms"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "twin_motel"] },
  { propertyId: "JP-TYO-HYT-02", chainCode: "HYT", chainName: "Hyatt Hotels Corporation", propertyName: "Park Hyatt Tokyo Shinjuku", propertyType: "hotel", stars: 5, districtOrHighway: "Nishi-Shinjuku Park Tower", city: "Tokyo", countryCode: "JP", countryName: "Japan", region: "Asia", baseUsdPerNight: 420, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Skyline Pool", "New York Grill", "Onsen Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
  { propertyId: "CN-SHA-HZU-01", chainCode: "HZU", chainName: "H World (Hanting / Ji Hotel)", propertyName: "Ji Hotel Shanghai Hongqiao Hub", propertyType: "hotel", stars: 3, districtOrHighway: "Hongqiao Railway & Airport", city: "Shanghai", countryCode: "CN", countryName: "China", region: "Asia", baseUsdPerNight: 68, checkInPolicy: "14:00", checkOutPolicy: "12:00", amenities: ["Robotic Delivery", "Tea Lounge", "Self Check-In"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "twin_motel", "deluxe"] },
  { propertyId: "TH-BKK-SHG-01", chainCode: "SHG", chainName: "Shangri-La & Banyan Tree", propertyName: "Banyan Tree Bangkok Sathorn", propertyType: "hotel", stars: 5, districtOrHighway: "South Sathorn Road", city: "Bangkok", countryCode: "TH", countryName: "Thailand", region: "Asia", baseUsdPerNight: 175, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Vertigo Rooftop Bar", "All-Suite Towers", "Spa"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "family_villa"] },
  { propertyId: "AU-SYD-ACC-01", chainCode: "ACC", chainName: "Accor (Pullman / Novotel / Ibis)", propertyName: "ibis budget Sydney Olympic Park Motor Court", propertyType: "motel", stars: 3, districtOrHighway: "M4 Motorway / Olympic Blvd", city: "Sydney", countryCode: "AU", countryName: "Australia", region: "Oceania", baseUsdPerNight: 96, checkInPolicy: "14:00", checkOutPolicy: "10:00", amenities: ["Motorway Access", "24h Check-In", "Family Bunks"], freeParking: true, wifi: true, evCharger: true, airportShuttle: false, petFriendly: false, availableRooms: ["standard", "twin_motel", "family_villa"] },
  { propertyId: "ZA-JNB-RAD-01", chainCode: "RAD", chainName: "Radisson Hotel Group", propertyName: "Radisson Blu Hotel Sandton", propertyType: "hotel", stars: 5, districtOrHighway: "Rivonia Road / Sandton CBD", city: "Johannesburg", countryCode: "ZA", countryName: "South Africa", region: "Africa", baseUsdPerNight: 138, checkInPolicy: "14:00", checkOutPolicy: "11:00", amenities: ["Gautrain Station", "Outdoor Running Track", "Pool"], freeParking: true, wifi: true, evCharger: true, airportShuttle: true, petFriendly: false, availableRooms: ["standard", "deluxe", "executive_suite"] },
  { propertyId: "EG-CAI-MAR-01", chainCode: "MAR", chainName: "Marriott International", propertyName: "Marriott Mena House Cairo", propertyType: "resort", stars: 5, districtOrHighway: "Pyramids Road / Giza Plateau", city: "Cairo", countryCode: "EG", countryName: "Egypt", region: "Africa", baseUsdPerNight: 240, checkInPolicy: "15:00", checkOutPolicy: "12:00", amenities: ["Great Pyramid Views", "Historic Palace Wing", "Gardens"], freeParking: true, wifi: true, evCharger: false, airportShuttle: true, petFriendly: false, availableRooms: ["deluxe", "executive_suite", "presidential"] },
];

export const HOTEL_PROPERTY_BY_ID: Record<string, HospitalityProperty> = Object.fromEntries(
  HOSPITALITY_PROPERTIES.map((p) => [p.propertyId, p]),
);

export function computeNights(checkInDate: string, checkOutDate: string): number {
  const a = new Date(`${checkInDate}T00:00:00Z`).getTime();
  const b = new Date(`${checkOutDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.min(60, Math.round((b - a) / (24 * 60 * 60 * 1000)));
}

export type HospitalityQuote = HospitalityProperty & {
  bookingScope: "domestic" | "international";
  roomCategory: RoomCategory;
  roomLabel: string;
  bedConfig: string;
  boardBasis: BoardBasis;
  boardLabel: string;
  nights: number;
  roomsCount: number;
  guestsCount: number;
  usdPerNightPerRoom: number;
  totalUsd: number;
  totalGcc: number;
};

export function searchHospitalityProperties(params: {
  checkInDate: string;
  checkOutDate: string;
  roomCategory: RoomCategory;
  boardBasis: BoardBasis;
  roomsCount: number;
  guestsCount: number;
  userCountryCode?: string | null;
  scope?: "all" | "domestic" | "international";
  propertyType?: PropertyCategory | "all";
  countryCode?: string;
  chainCode?: string;
  minStars?: number;
  freeParkingOnly?: boolean;
  query?: string;
  coinUsd?: number;
}): HospitalityQuote[] {
  const nights = computeNights(params.checkInDate, params.checkOutDate);
  if (nights <= 0) return [];

  const coinUsd = params.coinUsd && params.coinUsd > 0 ? params.coinUsd : COIN_USD;
  const homeCc = (params.userCountryCode || "IN").trim().toUpperCase();
  const filterCc = params.countryCode?.trim().toUpperCase() || "";
  const filterChain = params.chainCode?.trim().toUpperCase() || "";
  const searchQ = (params.query ?? "").trim().toLowerCase();

  const roomSpec = ROOM_TYPES.find((r) => r.value === params.roomCategory) ?? ROOM_TYPES[0];
  const boardSpec = BOARD_OPTIONS.find((b) => b.value === params.boardBasis) ?? BOARD_OPTIONS[0];
  const roomsCount = Math.max(1, Math.min(10, Math.floor(params.roomsCount || 1)));
  const guestsCount = Math.max(1, Math.min(20, Math.floor(params.guestsCount || 1)));

  const out: HospitalityQuote[] = [];
  for (const prop of HOSPITALITY_PROPERTIES) {
    const chosenRoom = prop.availableRooms.includes(roomSpec.value)
      ? roomSpec
      : ROOM_TYPES.find((r) => r.value === prop.availableRooms[0]) ?? ROOM_TYPES[0];

    const isDomestic = prop.countryCode === homeCc;
    const bookingScope: "domestic" | "international" = isDomestic ? "domestic" : "international";
    if (params.scope && params.scope !== "all" && params.scope !== bookingScope) continue;
    if (params.propertyType && params.propertyType !== "all" && prop.propertyType !== params.propertyType) continue;
    if (filterCc && prop.countryCode !== filterCc) continue;
    if (filterChain && prop.chainCode !== filterChain) continue;
    if (params.minStars && prop.stars < params.minStars) continue;
    if (params.freeParkingOnly && !prop.freeParking) continue;
    if (searchQ) {
      const hay = `${prop.propertyName} ${prop.chainName} ${prop.city} ${prop.countryName} ${prop.districtOrHighway} ${prop.propertyType}`.toLowerCase();
      if (!hay.includes(searchQ)) continue;
    }

    const usdPerNightPerRoom = Math.round((prop.baseUsdPerNight * chosenRoom.multiplier + boardSpec.addUsdPerNight) * 100) / 100;
    const totalUsd = Math.round(usdPerNightPerRoom * nights * roomsCount * 100) / 100;
    const totalGcc = Math.round((totalUsd / coinUsd) * 10000) / 10000;

    out.push({
      ...prop,
      bookingScope,
      roomCategory: chosenRoom.value,
      roomLabel: chosenRoom.label,
      bedConfig: chosenRoom.bedConfig,
      boardBasis: boardSpec.value,
      boardLabel: boardSpec.label,
      nights,
      roomsCount,
      guestsCount,
      usdPerNightPerRoom,
      totalUsd,
      totalGcc,
    });
  }

  return out;
}
