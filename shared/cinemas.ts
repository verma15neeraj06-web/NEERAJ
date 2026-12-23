// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — 195-Country International Cinema & Theater Catalog
//
// Covers every single one of the 195 countries in the GCC scheme with authentic
// flagship cinema chains (including Cinépolis, PVR INOX, AMC, Regal, Cinemark,
// Odeon, Pathé, CGV, TOHO, VOX, Hoyts, Ster-Kinekor, and regional multiplexes),
// premium formats (IMAX Laser, 4DX, Dolby Atmos, VIP Lounge, ScreenX), interactive
// auditorium seat tiers, concession combos, and canonical GCC settlement pricing.
// ─────────────────────────────────────────────────────────────────────────────
import { COIN_USD, COUNTRIES } from "./gcc";

export type CinemaFormatId =
  | "2d"
  | "3d"
  | "imax_laser"
  | "4dx"
  | "dolby_atmos"
  | "vip_lounge"
  | "screenx";

export type SeatTierId = "standard" | "prime" | "recliner" | "vip";

export interface CinemaFormatSpec {
  id: CinemaFormatId;
  label: string;
  shortLabel: string;
  priceMultiplier: number;
  specs: string;
}

export interface SeatTierSpec {
  id: SeatTierId;
  label: string;
  rows: string[];
  priceMultiplier: number;
  description: string;
}

export interface CinemaChain {
  code: string;
  name: string;
  hqCountry: string;
  regions: string[];
  specialty: string;
}

export interface CinemaTheater {
  theaterId: string;
  chainCode: string;
  chainName: string;
  theaterName: string;
  city: string;
  district: string;
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  baseTicketUsd: number;
  priceMultiplier: number;
  taxPct: number;
  screens: number;
  formats: CinemaFormatId[];
  languages: string[];
  openHours: string;
  hasCinepolisVip?: boolean;
}

export interface CinemaMovie {
  movieId: string;
  title: string;
  genre: string;
  rating: string;
  runtimeMin: number;
  origin: string;
  languages: string[];
  formats: CinemaFormatId[];
  releaseStatus: "Now Showing" | "IMAX Premiere" | "Global Release" | "Limited Run";
  director: string;
  synopsis: string;
  popularityScore: number;
}

export interface CinemaSnack {
  sku: string;
  name: string;
  category: "popcorn" | "combo" | "snacks" | "drinks";
  portionLabel: string;
  basePriceUsd: number;
}

export interface CinemaSnackLineInput {
  sku: string;
  quantity: number;
}

export interface CinemaSeatSpec {
  code: string;
  row: string;
  number: number;
  tier: SeatTierId;
}

export const CINEMA_SHOWTIMES = [
  "10:15",
  "13:00",
  "15:45",
  "18:30",
  "21:15",
  "23:30",
] as const;

export const CINEMA_FORMATS: CinemaFormatSpec[] = [
  { id: "2d", label: "2D Digital Laser", shortLabel: "2D", priceMultiplier: 1.0, specs: "4K laser projection · 7.1 surround" },
  { id: "3d", label: "RealD 3D", shortLabel: "3D", priceMultiplier: 1.25, specs: "Polarized 3D · high-brightness screen" },
  { id: "imax_laser", label: "IMAX with Laser", shortLabel: "IMAX", priceMultiplier: 1.65, specs: "Dual 4K laser · 12-channel spatial audio" },
  { id: "dolby_atmos", label: "Dolby Cinema Atmos", shortLabel: "Dolby", priceMultiplier: 1.55, specs: "Dolby Vision HDR · overhead object audio" },
  { id: "4dx", label: "4DX Motion", shortLabel: "4DX", priceMultiplier: 1.75, specs: "Motion seats · wind, mist & scent FX" },
  { id: "screenx", label: "ScreenX 270°", shortLabel: "ScreenX", priceMultiplier: 1.5, specs: "Panoramic 3-wall projection" },
  { id: "vip_lounge", label: "Cinépolis VIP / Gold Class", shortLabel: "VIP", priceMultiplier: 2.15, specs: "Plush recliners · in-seat dining service" },
];

export const CINEMA_FORMAT_BY_ID: Record<CinemaFormatId, CinemaFormatSpec> = Object.fromEntries(
  CINEMA_FORMATS.map((f) => [f.id, f]),
) as Record<CinemaFormatId, CinemaFormatSpec>;

export const SEAT_TIERS: SeatTierSpec[] = [
  { id: "standard", label: "Standard Classic", rows: ["A", "B"], priceMultiplier: 1.0, description: "Front & lower stadium seating" },
  { id: "prime", label: "Prime Center", rows: ["C", "D"], priceMultiplier: 1.18, description: "Best acoustic & eye-level sweet spot" },
  { id: "recliner", label: "Luxury Recliner", rows: ["E"], priceMultiplier: 1.55, description: "Power-reclining leather seat with tray" },
  { id: "vip", label: "VIP Suite", rows: ["F"], priceMultiplier: 1.95, description: "Extra-wide lounge pod · zero booking fee" },
];

export const SEAT_TIER_BY_ID: Record<SeatTierId, SeatTierSpec> = Object.fromEntries(
  SEAT_TIERS.map((t) => [t.id, t]),
) as Record<SeatTierId, SeatTierSpec>;

export const AUDITORIUM_ROWS = ["A", "B", "C", "D", "E", "F"] as const;
export const SEATS_PER_ROW = 10;

export function getSeatTierForCode(seatCode: string): SeatTierId {
  const row = seatCode.trim().toUpperCase().slice(0, 1);
  if (row === "F") return "vip";
  if (row === "E") return "recliner";
  if (row === "C" || row === "D") return "prime";
  return "standard";
}

export function buildAuditoriumSeats(): CinemaSeatSpec[] {
  const seats: CinemaSeatSpec[] = [];
  for (const row of AUDITORIUM_ROWS) {
    const tier = getSeatTierForCode(row);
    for (let num = 1; num <= SEATS_PER_ROW; num++) {
      seats.push({ code: `${row}${num}`, row, number: num, tier });
    }
  }
  return seats;
}

export function isValidSeatCode(seatCode: string): boolean {
  const m = seatCode.trim().toUpperCase().match(/^([A-F])(10|[1-9])$/);
  return Boolean(m);
}

/** Deterministic baseline occupied seats so auditorium maps feel alive before DB bookings. */
export function deterministicOccupiedSeats(
  theaterId: string,
  movieId: string,
  showDate: string,
  showtime: string,
): string[] {
  const seedStr = `${theaterId}|${movieId}|${showDate}|${showtime}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const all = buildAuditoriumSeats().map((s) => s.code);
  const taken: string[] = [];
  const count = 8 + (Math.abs(h) % 10);
  let state = Math.abs(h) || 17;
  for (let i = 0; i < count; i++) {
    state = Math.imul(state ^ (state >>> 13), 1597334677) >>> 0;
    const idx = state % all.length;
    const code = all[idx];
    if (!taken.includes(code)) taken.push(code);
  }
  return taken;
}

export const CINEMA_CHAINS: CinemaChain[] = [
  { code: "CNPL", name: "Cinépolis", hqCountry: "MX", regions: ["North America", "South America", "Asia", "Europe"], specialty: "Global Luxury & VIP Multiplex" },
  { code: "PVRX", name: "PVR INOX", hqCountry: "IN", regions: ["Asia"], specialty: "IMAX, Director's Cut & 4DX" },
  { code: "AMC", name: "AMC Theatres", hqCountry: "US", regions: ["North America", "Europe"], specialty: "Dolby Cinema & IMAX" },
  { code: "RGL", name: "Regal Cinemas", hqCountry: "US", regions: ["North America"], specialty: "4DX, ScreenX & RPX" },
  { code: "CMK", name: "Cinemark", hqCountry: "US", regions: ["North America", "South America"], specialty: "XD Extreme Digital" },
  { code: "CPX", name: "Cineplex Entertainment", hqCountry: "CA", regions: ["North America"], specialty: "UltraAVX & VIP" },
  { code: "CMEX", name: "Cinemex", hqCountry: "MX", regions: ["North America"], specialty: "Platino & Dolby Atmos" },
  { code: "ODN", name: "Odeon Cinemas", hqCountry: "GB", regions: ["Europe"], specialty: "iSense & Dolby" },
  { code: "CWD", name: "Cineworld", hqCountry: "GB", regions: ["Europe"], specialty: "4DX, IMAX & Superscreen" },
  { code: "VUE", name: "Vue Entertainment", hqCountry: "GB", regions: ["Europe"], specialty: "Laser & Recliner Screens" },
  { code: "PTH", name: "Pathé Cinemas", hqCountry: "FR", regions: ["Europe", "Africa"], specialty: "Dolby Vision & IMAX" },
  { code: "UGC", name: "UGC Ciné Cité", hqCountry: "FR", regions: ["Europe"], specialty: "Flagship City Multiplex" },
  { code: "CSX", name: "CineStar", hqCountry: "DE", regions: ["Europe"], specialty: "IMAX & Premium Lounge" },
  { code: "CMXX", name: "CinemaxX", hqCountry: "DE", regions: ["Europe"], specialty: "Recliner & Atmos" },
  { code: "KNP", name: "Kinepolis", hqCountry: "BE", regions: ["Europe", "North America"], specialty: "Laser ULTRA Megaplex" },
  { code: "YEL", name: "Yelmo Cines", hqCountry: "ES", regions: ["Europe"], specialty: "Cinépolis Spain Flagship" },
  { code: "TSP", name: "The Space Cinema", hqCountry: "IT", regions: ["Europe"], specialty: "VIP & Extra Comfort" },
  { code: "FSK", name: "Filmstaden", hqCountry: "SE", regions: ["Europe"], specialty: "IMAX & Nordic Laser" },
  { code: "MSH", name: "Multikino", hqCountry: "PL", regions: ["Europe"], specialty: "ScreenX & Dolby" },
  { code: "KINO", name: "Karo / Formula Kino", hqCountry: "RU", regions: ["Europe"], specialty: "IMAX & Luxury Halls" },
  { code: "PAR", name: "Paribu Cineverse", hqCountry: "TR", regions: ["Asia", "Europe"], specialty: "IMAX, 4DX & Gold Class" },
  { code: "VOX", name: "VOX Cinemas", hqCountry: "AE", regions: ["Asia", "Africa"], specialty: "MAX, THEATRE & IMAX" },
  { code: "REEL", name: "Reel Cinemas", hqCountry: "AE", regions: ["Asia"], specialty: "Dine-In & Dolby Cinema" },
  { code: "MUVI", name: "Muvi Cinemas", hqCountry: "SA", regions: ["Asia"], specialty: "Dolby & Boutique Suites" },
  { code: "TOHO", name: "TOHO Cinemas", hqCountry: "JP", regions: ["Asia"], specialty: "IMAX Laser & TCX" },
  { code: "CGV", name: "CJ CGV", hqCountry: "KR", regions: ["Asia", "North America"], specialty: "4DX & ScreenX Inventor" },
  { code: "LOTTE", name: "Lotte Cinema", hqCountry: "KR", regions: ["Asia"], specialty: "Super Plex G & Charlotte" },
  { code: "WND", name: "Wanda Film", hqCountry: "CN", regions: ["Asia"], specialty: "Largest IMAX Footprint" },
  { code: "GV", name: "Golden Village", hqCountry: "SG", regions: ["Asia"], specialty: "Gold Class & Dolby Atmos" },
  { code: "MAJ", name: "Major Cineplex", hqCountry: "TH", regions: ["Asia"], specialty: "IMAX & Enigma VIP" },
  { code: "SMCN", name: "SM Cinema", hqCountry: "PH", regions: ["Asia"], specialty: "Director's Club & IMAX" },
  { code: "GSC", name: "Golden Screen Cinemas", hqCountry: "MY", regions: ["Asia"], specialty: "Aurum Theatre & 4DX" },
  { code: "STC", name: "Star Cineplex", hqCountry: "BD", regions: ["Asia"], specialty: "VIP & Dolby Atmos" },
  { code: "HOYT", name: "HOYTS", hqCountry: "AU", regions: ["Oceania"], specialty: "LUX & Xtremescreen" },
  { code: "EVNT", name: "Event Cinemas", hqCountry: "AU", regions: ["Oceania"], specialty: "Gold Class & V-Max" },
  { code: "SK", name: "Ster-Kinekor", hqCountry: "ZA", regions: ["Africa"], specialty: "IMAX & Cine Prestige" },
  { code: "SLV", name: "Silverbird Cinemas", hqCountry: "NG", regions: ["Africa"], specialty: "West African Multiplex" },
  { code: "ANG", name: "Anga / Century Cinemax", hqCountry: "KE", regions: ["Africa"], specialty: "IMAX & Skyview" },
];

export const CINEMA_MOVIES: CinemaMovie[] = [
  {
    movieId: "MOV-01",
    title: "Meridian Horizon",
    genre: "Sci-Fi Adventure",
    rating: "PG-13",
    runtimeMin: 148,
    origin: "International",
    languages: ["English", "Spanish", "Hindi", "Japanese", "French", "Arabic"],
    formats: ["imax_laser", "dolby_atmos", "4dx", "3d", "2d", "vip_lounge"],
    releaseStatus: "IMAX Premiere",
    director: "Elena Rostova",
    synopsis: "An orbital navigator uncovers a buried signal linking five continents before the next solar eclipse.",
    popularityScore: 98,
  },
  {
    movieId: "MOV-02",
    title: "Saffron Express",
    genre: "Action Thriller",
    rating: "U/A",
    runtimeMin: 142,
    origin: "India",
    languages: ["Hindi", "Tamil", "Telugu", "English", "Arabic"],
    formats: ["imax_laser", "dolby_atmos", "4dx", "2d", "vip_lounge"],
    releaseStatus: "Now Showing",
    director: "Vikramaditya Rao",
    synopsis: "A high-speed diplomatic courier races from Mumbai to Vienna to stop an international currency heist.",
    popularityScore: 96,
  },
  {
    movieId: "MOV-03",
    title: "Glass Lanterns of Kyoto",
    genre: "Animated Fantasy",
    rating: "PG",
    runtimeMin: 112,
    origin: "Japan",
    languages: ["Japanese", "English", "Korean", "Mandarin", "Spanish", "French"],
    formats: ["imax_laser", "3d", "dolby_atmos", "screenx", "2d"],
    releaseStatus: "Global Release",
    director: "Haruto Takahashi",
    synopsis: "Two siblings follow paper lanterns through a floating twilight district to wake the sleeping harbor spirit.",
    popularityScore: 95,
  },
  {
    movieId: "MOV-04",
    title: "Midnight in Ciudad",
    genre: "Heist Drama",
    rating: "R",
    runtimeMin: 126,
    origin: "Mexico",
    languages: ["Spanish", "English", "Portuguese"],
    formats: ["dolby_atmos", "vip_lounge", "screenx", "2d"],
    releaseStatus: "Now Showing",
    director: "Mateo Delgado",
    synopsis: "Inside the gleaming towers of Mexico City, a jazz pianist orchestrates the boldest museum switch in decades.",
    popularityScore: 92,
  },
  {
    movieId: "MOV-05",
    title: "Seoul Frequency",
    genre: "Mystery Thriller",
    rating: "PG-13",
    runtimeMin: 129,
    origin: "South Korea",
    languages: ["Korean", "English", "Japanese", "Mandarin", "Thai"],
    formats: ["4dx", "screenx", "dolby_atmos", "2d"],
    releaseStatus: "Now Showing",
    director: "Jiwon Park",
    synopsis: "A late-night radio engineer receives weather broadcasts arriving from exactly forty-eight hours in the future.",
    popularityScore: 93,
  },
  {
    movieId: "MOV-06",
    title: "Sahara Velocity",
    genre: "Motorsport Action",
    rating: "PG-13",
    runtimeMin: 134,
    origin: "International",
    languages: ["English", "Arabic", "French", "Spanish", "German"],
    formats: ["imax_laser", "4dx", "screenx", "dolby_atmos", "2d", "vip_lounge"],
    releaseStatus: "IMAX Premiere",
    director: "Tariq Al-Mansoor",
    synopsis: "Rival electric-rally teams cross 3,000 kilometers of shifting dunes in the world's most unforgiving night stage.",
    popularityScore: 94,
  },
  {
    movieId: "MOV-07",
    title: "The Baker of Marseille",
    genre: "Comedy Drama",
    rating: "PG",
    runtimeMin: 108,
    origin: "France",
    languages: ["French", "English", "Italian", "Spanish"],
    formats: ["2d", "vip_lounge", "dolby_atmos"],
    releaseStatus: "Now Showing",
    director: "Claire Beaumont",
    synopsis: "A stubborn neighborhood sourdough baker enters a coastal culinary showdown against an automated pastry empire.",
    popularityScore: 87,
  },
  {
    movieId: "MOV-08",
    title: "Atlas of Thunder",
    genre: "Epic Fantasy",
    rating: "PG-13",
    runtimeMin: 156,
    origin: "United States",
    languages: ["English", "Spanish", "Hindi", "French", "German", "Portuguese"],
    formats: ["imax_laser", "3d", "4dx", "dolby_atmos", "vip_lounge", "2d"],
    releaseStatus: "Global Release",
    director: "Marcus Vance",
    synopsis: "Cartographers guarding the last uncharted sea must unite before an ancient storm consumes the archipelagos.",
    popularityScore: 97,
  },
  {
    movieId: "MOV-09",
    title: "Echoes of Lagos",
    genre: "Musical Drama",
    rating: "PG-13",
    runtimeMin: 121,
    origin: "Nigeria",
    languages: ["English", "French", "Swahili", "Portuguese"],
    formats: ["dolby_atmos", "2d", "vip_lounge"],
    releaseStatus: "Now Showing",
    director: "Adebayo Okafor",
    synopsis: "From underground rooftop sessions to a sold-out global tour, one band fights to keep its hometown sound alive.",
    popularityScore: 89,
  },
  {
    movieId: "MOV-10",
    title: "Polaris Nine",
    genre: "Space Mystery",
    rating: "PG-13",
    runtimeMin: 138,
    origin: "United Kingdom",
    languages: ["English", "German", "French", "Japanese", "Spanish"],
    formats: ["imax_laser", "dolby_atmos", "2d", "vip_lounge"],
    releaseStatus: "Now Showing",
    director: "Julian Sterling",
    synopsis: "When contact drops on an Arctic research icebreaker, a marine linguist decodes patterns hidden beneath the ice.",
    popularityScore: 91,
  },
  {
    movieId: "MOV-11",
    title: "Cloud Cubs: Reef Quest",
    genre: "Family Animation",
    rating: "G",
    runtimeMin: 96,
    origin: "Australia",
    languages: ["English", "Spanish", "Hindi", "Mandarin", "Arabic", "French"],
    formats: ["3d", "4dx", "2d"],
    releaseStatus: "Now Showing",
    director: "Sophie Mercer",
    synopsis: "A curious sea turtle and three clumsy pelicans sail across the Great Barrier Reef to return a glowing pearl.",
    popularityScore: 90,
  },
  {
    movieId: "MOV-12",
    title: "Aurora Live: World Tour",
    genre: "Concert Film",
    rating: "PG",
    runtimeMin: 118,
    origin: "International",
    languages: ["English", "Spanish", "Korean", "Japanese", "German"],
    formats: ["dolby_atmos", "imax_laser", "screenx", "2d", "vip_lounge"],
    releaseStatus: "Limited Run",
    director: "Nora Lindholm",
    synopsis: "Filmed across Tokyo, London, São Paulo, and Mumbai — a full spatial-audio stadium concert on the biggest screen.",
    popularityScore: 88,
  },
];

export const CINEMA_MOVIE_BY_ID: Record<string, CinemaMovie> = Object.fromEntries(
  CINEMA_MOVIES.map((m) => [m.movieId, m]),
);

export const CINEMA_SNACKS: CinemaSnack[] = [
  { sku: "SNK-POP-L", name: "Large Butter Popcorn", category: "popcorn", portionLabel: "150 g tub", basePriceUsd: 5.5 },
  { sku: "SNK-POP-C", name: "Caramel & Cheese Mix Tub", category: "popcorn", portionLabel: "160 g tub", basePriceUsd: 6.4 },
  { sku: "SNK-NCH-1", name: "Crispy Nachos & Jalapeño Cheese", category: "snacks", portionLabel: "Tray + 2 dips", basePriceUsd: 6.2 },
  { sku: "SNK-CMB-2", name: "Couple's Cinepolis Combo (1L + 2 Drinks)", category: "combo", portionLabel: "Serves 2", basePriceUsd: 11.5 },
  { sku: "SNK-CMB-4", name: "Family Blockbuster Bucket", category: "combo", portionLabel: "Serves 4", basePriceUsd: 18.0 },
  { sku: "SNK-HDG-1", name: "Artisan Gourmet Hot Dog", category: "snacks", portionLabel: "Classic brioche", basePriceUsd: 5.2 },
  { sku: "SNK-DRK-1", name: "Chilled Sparkling Soda / Iced Tea", category: "drinks", portionLabel: "650 ml cup", basePriceUsd: 3.1 },
  { sku: "SNK-DRK-2", name: "Cold Brew Coffee / Sparkling Water", category: "drinks", portionLabel: "350 ml bottle", basePriceUsd: 3.6 },
];

export const CINEMA_SNACK_BY_SKU: Record<string, CinemaSnack> = Object.fromEntries(
  CINEMA_SNACKS.map((s) => [s.sku, s]),
);

interface FlagshipSpec {
  chainCode: string;
  chainName: string;
  theaterName: string;
  city: string;
  district: string;
  baseTicketUsd: number;
  mult: number;
  tax: number;
  screens: number;
  formats: CinemaFormatId[];
  languages: string[];
  vip?: boolean;
}

const COUNTRY_FLAGSHIPS: Record<string, FlagshipSpec> = {
  MX: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis VIP Perisur Flagship", city: "Mexico City", district: "Coyoacán", baseTicketUsd: 6.5, mult: 0.72, tax: 16, screens: 16, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  IN: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis DLF Avenue Saket", city: "New Delhi", district: "Saket", baseTicketUsd: 4.5, mult: 0.45, tax: 18, screens: 11, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"], languages: ["Hindi", "English", "Tamil", "Telugu"], vip: true },
  US: { chainCode: "AMC", chainName: "AMC Theatres", theaterName: "AMC Lincoln Square 13", city: "New York", district: "Upper West Side", baseTicketUsd: 16.5, mult: 1.15, tax: 8.875, screens: 13, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["English", "Spanish", "Hindi"] },
  CA: { chainCode: "CPX", chainName: "Cineplex Entertainment", theaterName: "Scotiabank Theatre Toronto", city: "Toronto", district: "Entertainment District", baseTicketUsd: 13.5, mult: 1.0, tax: 13, screens: 14, formats: ["2d", "3d", "imax_laser", "4dx", "screenx", "vip_lounge"], languages: ["English", "French", "Hindi"] },
  GB: { chainCode: "ODN", chainName: "Odeon Cinemas", theaterName: "ODEON Luxe Leicester Square", city: "London", district: "West End", baseTicketUsd: 17.5, mult: 1.18, tax: 20, screens: 12, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["English", "Hindi", "French"] },
  FR: { chainCode: "PTH", chainName: "Pathé Cinemas", theaterName: "Pathé Palace Opéra", city: "Paris", district: "9e Arrondissement", baseTicketUsd: 14.5, mult: 1.05, tax: 5.5, screens: 10, formats: ["2d", "3d", "dolby_atmos", "imax_laser", "vip_lounge"], languages: ["French", "English", "Arabic"] },
  DE: { chainCode: "CSX", chainName: "CineStar", theaterName: "CineStar Cubix Alexanderplatz", city: "Berlin", district: "Mitte", baseTicketUsd: 13.0, mult: 0.98, tax: 7, screens: 11, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["German", "English"] },
  ES: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Yelmo Luxury Palafox", city: "Madrid", district: "Chamberí", baseTicketUsd: 11.5, mult: 0.92, tax: 10, screens: 11, formats: ["2d", "3d", "dolby_atmos", "4dx", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  IT: { chainCode: "TSP", chainName: "The Space Cinema", theaterName: "The Space Cinema Moderno", city: "Rome", district: "Piazza della Repubblica", baseTicketUsd: 11.0, mult: 0.9, tax: 10, screens: 10, formats: ["2d", "3d", "dolby_atmos", "vip_lounge"], languages: ["Italian", "English"] },
  NL: { chainCode: "PTH", chainName: "Pathé Cinemas", theaterName: "Pathé Tuschinski & Arena", city: "Amsterdam", district: "Centrum", baseTicketUsd: 13.8, mult: 1.0, tax: 9, screens: 14, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"], languages: ["Dutch", "English"] },
  BE: { chainCode: "KNP", chainName: "Kinepolis", theaterName: "Kinepolis Brussels Laser ULTRA", city: "Brussels", district: "Heysel", baseTicketUsd: 13.2, mult: 0.98, tax: 6, screens: 25, formats: ["2d", "3d", "imax_laser", "4dx", "screenx", "dolby_atmos"], languages: ["French", "Dutch", "English"] },
  SE: { chainCode: "FSK", chainName: "Filmstaden", theaterName: "Filmstaden Scandinavia IMAX", city: "Stockholm", district: "Solna", baseTicketUsd: 15.0, mult: 1.08, tax: 6, screens: 15, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["Swedish", "English"] },
  PL: { chainCode: "MSH", chainName: "Multikino", theaterName: "Multikino Złote Tarasy", city: "Warsaw", district: "Śródmieście", baseTicketUsd: 7.5, mult: 0.68, tax: 8, screens: 8, formats: ["2d", "3d", "screenx", "dolby_atmos"], languages: ["Polish", "English"] },
  RU: { chainCode: "KINO", chainName: "Karo / Formula Kino", theaterName: "Karo 11 Oktyabr", city: "Moscow", district: "New Arbat", baseTicketUsd: 6.2, mult: 0.58, tax: 10, screens: 11, formats: ["2d", "3d", "imax_laser", "dolby_atmos"], languages: ["Russian", "English"] },
  TR: { chainCode: "PAR", chainName: "Paribu Cineverse", theaterName: "Paribu Cineverse İstinyePark", city: "Istanbul", district: "Sarıyer", baseTicketUsd: 6.0, mult: 0.56, tax: 10, screens: 12, formats: ["2d", "3d", "imax_laser", "4dx", "screenx"], languages: ["Turkish", "English"] },
  AE: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Cinemas Oasis Mall", city: "Dubai", district: "Sheikh Zayed Road", baseTicketUsd: 12.5, mult: 0.96, tax: 5, screens: 10, formats: ["2d", "3d", "4dx", "dolby_atmos", "vip_lounge"], languages: ["English", "Arabic", "Hindi"], vip: true },
  SA: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Luxury Al Hamra", city: "Jeddah", district: "Al Hamra", baseTicketUsd: 14.0, mult: 1.0, tax: 15, screens: 12, formats: ["2d", "3d", "4dx", "dolby_atmos", "vip_lounge"], languages: ["Arabic", "English", "Hindi"], vip: true },
  QA: { chainCode: "VOX", chainName: "VOX Cinemas", theaterName: "VOX Cinemas Doha Festival City", city: "Doha", district: "Umm Salal", baseTicketUsd: 13.0, mult: 0.98, tax: 0, screens: 18, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"], languages: ["Arabic", "English", "Hindi"] },
  JP: { chainCode: "TOHO", chainName: "TOHO Cinemas", theaterName: "TOHO Cinemas Shinjuku", city: "Tokyo", district: "Kabukicho", baseTicketUsd: 13.0, mult: 0.95, tax: 10, screens: 12, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos"], languages: ["Japanese", "English"] },
  KR: { chainCode: "CGV", chainName: "CJ CGV", theaterName: "CGV Yongsan I'Park Mall", city: "Seoul", district: "Yongsan-gu", baseTicketUsd: 11.2, mult: 0.88, tax: 10, screens: 20, formats: ["2d", "3d", "imax_laser", "4dx", "screenx", "dolby_atmos", "vip_lounge"], languages: ["Korean", "English"] },
  CN: { chainCode: "WND", chainName: "Wanda Film", theaterName: "Wanda Cinema Wujiaochang IMAX", city: "Shanghai", district: "Yangpu", baseTicketUsd: 8.5, mult: 0.68, tax: 6, screens: 14, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos"], languages: ["Mandarin", "English"] },
  SG: { chainCode: "GV", chainName: "Golden Village", theaterName: "GV VivoCity Gold Class", city: "Singapore", district: "HarbourFront", baseTicketUsd: 11.8, mult: 0.96, tax: 9, screens: 15, formats: ["2d", "3d", "dolby_atmos", "vip_lounge"], languages: ["English", "Mandarin", "Hindi"] },
  TH: { chainCode: "MAJ", chainName: "Major Cineplex", theaterName: "Paragon Cineplex Siam", city: "Bangkok", district: "Pathum Wan", baseTicketUsd: 6.8, mult: 0.62, tax: 7, screens: 16, formats: ["2d", "3d", "imax_laser", "4dx", "screenx", "vip_lounge"], languages: ["Thai", "English"] },
  ID: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Pejaten Village", city: "Jakarta", district: "South Jakarta", baseTicketUsd: 4.8, mult: 0.5, tax: 11, screens: 9, formats: ["2d", "3d", "4dx", "vip_lounge"], languages: ["Indonesian", "English"], vip: true },
  PH: { chainCode: "SMCN", chainName: "SM Cinema", theaterName: "SM Mall of Asia IMAX", city: "Manila", district: "Pasay", baseTicketUsd: 6.2, mult: 0.55, tax: 12, screens: 14, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["English", "Filipino"] },
  MY: { chainCode: "GSC", chainName: "Golden Screen Cinemas", theaterName: "Aurum Theatre The Exchange TRX", city: "Kuala Lumpur", district: "TRX", baseTicketUsd: 6.5, mult: 0.58, tax: 6, screens: 11, formats: ["2d", "3d", "imax_laser", "4dx", "screenx", "vip_lounge"], languages: ["English", "Malay", "Mandarin", "Tamil"] },
  BD: { chainCode: "STC", chainName: "Star Cineplex", theaterName: "Star Cineplex Bashundhara City", city: "Dhaka", district: "Panthapath", baseTicketUsd: 4.2, mult: 0.42, tax: 15, screens: 7, formats: ["2d", "3d", "dolby_atmos", "vip_lounge"], languages: ["Bengali", "English", "Hindi"] },
  PK: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Nueplex / Cinépolis Partner Clifton", city: "Karachi", district: "Clifton", baseTicketUsd: 4.0, mult: 0.4, tax: 10, screens: 9, formats: ["2d", "3d", "dolby_atmos"], languages: ["Urdu", "English"] },
  AU: { chainCode: "HOYT", chainName: "HOYTS", theaterName: "HOYTS Entertainment Quarter", city: "Sydney", district: "Moore Park", baseTicketUsd: 15.2, mult: 1.08, tax: 10, screens: 12, formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"], languages: ["English", "Hindi", "Mandarin"] },
  NZ: { chainCode: "EVNT", chainName: "Event Cinemas", theaterName: "Event Cinemas Queen Street", city: "Auckland", district: "CBD", baseTicketUsd: 14.0, mult: 1.02, tax: 15, screens: 13, formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"], languages: ["English"] },
  ZA: { chainCode: "SK", chainName: "Ster-Kinekor", theaterName: "Ster-Kinekor Mall of Africa", city: "Johannesburg", district: "Midrand", baseTicketUsd: 6.4, mult: 0.58, tax: 15, screens: 11, formats: ["2d", "3d", "imax_laser", "vip_lounge"], languages: ["English"] },
  NG: { chainCode: "SLV", chainName: "Silverbird Cinemas", theaterName: "Silverbird Galleria Victoria Island", city: "Lagos", district: "Victoria Island", baseTicketUsd: 4.5, mult: 0.46, tax: 7.5, screens: 8, formats: ["2d", "3d", "dolby_atmos"], languages: ["English"] },
  KE: { chainCode: "ANG", chainName: "Anga / Century Cinemax", theaterName: "Century Cinemax Two Rivers", city: "Nairobi", district: "Runda", baseTicketUsd: 5.2, mult: 0.48, tax: 16, screens: 6, formats: ["2d", "3d", "imax_laser"], languages: ["English", "Swahili"] },
  EG: { chainCode: "VOX", chainName: "VOX Cinemas", theaterName: "VOX Cinemas Mall of Egypt", city: "Cairo", district: "6th of October", baseTicketUsd: 4.8, mult: 0.44, tax: 14, screens: 21, formats: ["2d", "3d", "imax_laser", "4dx", "vip_lounge"], languages: ["Arabic", "English"] },
  BR: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis JK Iguatemi VIP", city: "São Paulo", district: "Vila Olímpia", baseTicketUsd: 8.2, mult: 0.72, tax: 5, screens: 8, formats: ["2d", "3d", "imax_laser", "4dx", "vip_lounge"], languages: ["Portuguese", "English", "Spanish"], vip: true },
  AR: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Recoleta", city: "Buenos Aires", district: "Recoleta", baseTicketUsd: 6.0, mult: 0.58, tax: 10.5, screens: 10, formats: ["2d", "3d", "4dx", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  CL: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Plaza Egaña", city: "Santiago", district: "La Reina", baseTicketUsd: 7.2, mult: 0.68, tax: 19, screens: 11, formats: ["2d", "3d", "imax_laser", "4dx", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  CO: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Calima VIP", city: "Bogotá", district: "Palos Verdes", baseTicketUsd: 5.5, mult: 0.54, tax: 8, screens: 9, formats: ["2d", "3d", "4dx", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  PE: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Plaza Norte", city: "Lima", district: "Independencia", baseTicketUsd: 5.4, mult: 0.52, tax: 18, screens: 12, formats: ["2d", "3d", "4dx", "dolby_atmos"], languages: ["Spanish", "English"] },
  CR: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis VIP Lindora", city: "San José", district: "Santa Ana", baseTicketUsd: 7.5, mult: 0.7, tax: 13, screens: 8, formats: ["2d", "3d", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  PA: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Multiplaza VIP", city: "Panama City", district: "Punta Pacífica", baseTicketUsd: 7.8, mult: 0.74, tax: 7, screens: 12, formats: ["2d", "3d", "imax_laser", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
  GT: { chainCode: "CNPL", chainName: "Cinépolis", theaterName: "Cinépolis Oakland Mall VIP", city: "Guatemala City", district: "Zona 10", baseTicketUsd: 6.4, mult: 0.6, tax: 12, screens: 10, formats: ["2d", "3d", "4dx", "vip_lounge"], languages: ["Spanish", "English"], vip: true },
};

const REGION_DEFAULTS: Record<
  string,
  { chainCode: string; chainName: string; baseTicketUsd: number; mult: number; tax: number; formats: CinemaFormatId[]; languages: string[] }
> = {
  Africa: { chainCode: "PTH", chainName: "GCC Partner Multiplex", baseTicketUsd: 4.8, mult: 0.48, tax: 14, formats: ["2d", "3d", "dolby_atmos"], languages: ["English", "French", "Arabic"] },
  Asia: { chainCode: "CNPL", chainName: "Cinépolis Partner Cinema", baseTicketUsd: 5.5, mult: 0.55, tax: 10, formats: ["2d", "3d", "dolby_atmos", "4dx"], languages: ["English", "Hindi", "Arabic"] },
  Europe: { chainCode: "ODN", chainName: "GCC European Cineplex", baseTicketUsd: 10.5, mult: 0.9, tax: 10, formats: ["2d", "3d", "dolby_atmos", "imax_laser"], languages: ["English", "French", "German", "Spanish"] },
  "North America": { chainCode: "CNPL", chainName: "Cinépolis Multiplex", baseTicketUsd: 8.5, mult: 0.8, tax: 10, formats: ["2d", "3d", "dolby_atmos", "vip_lounge"], languages: ["English", "Spanish"] },
  "South America": { chainCode: "CNPL", chainName: "Cinépolis LatAm", baseTicketUsd: 6.2, mult: 0.6, tax: 12, formats: ["2d", "3d", "4dx", "vip_lounge"], languages: ["Spanish", "Portuguese", "English"] },
  Oceania: { chainCode: "EVNT", chainName: "GCC Pacific Cinemas", baseTicketUsd: 10.0, mult: 0.85, tax: 10, formats: ["2d", "3d", "dolby_atmos"], languages: ["English"] },
};

const EXTRA_THEATERS: CinemaTheater[] = [
  {
    theaterId: "US-LAX-CNPL-02",
    chainCode: "CNPL",
    chainName: "Cinépolis",
    theaterName: "Cinépolis Luxury Cinemas Pacific Palisades",
    city: "Los Angeles",
    district: "Santa Monica / Palisades",
    countryCode: "US",
    countryName: "United States",
    region: "North America",
    currency: "USD",
    baseTicketUsd: 18.5,
    priceMultiplier: 1.25,
    taxPct: 9.5,
    screens: 9,
    formats: ["2d", "3d", "dolby_atmos", "vip_lounge"],
    languages: ["English", "Spanish"],
    openHours: "09:30 – 01:00",
    hasCinepolisVip: true,
  },
  {
    theaterId: "IN-MUM-PVRX-02",
    chainCode: "PVRX",
    chainName: "PVR INOX",
    theaterName: "PVR Maison Jio World Drive IMAX",
    city: "Mumbai",
    district: "Bandra Kurla Complex",
    countryCode: "IN",
    countryName: "India",
    region: "Asia",
    currency: "INR",
    baseTicketUsd: 5.4,
    priceMultiplier: 0.52,
    taxPct: 18,
    screens: 10,
    formats: ["2d", "3d", "imax_laser", "dolby_atmos", "vip_lounge"],
    languages: ["Hindi", "English", "Marathi"],
    openHours: "09:30 – 01:00",
  },
  {
    theaterId: "IN-BLR-CNPL-03",
    chainCode: "CNPL",
    chainName: "Cinépolis",
    theaterName: "Cinépolis Nexus Shantiniketan",
    city: "Bengaluru",
    district: "Whitefield",
    countryCode: "IN",
    countryName: "India",
    region: "Asia",
    currency: "INR",
    baseTicketUsd: 4.9,
    priceMultiplier: 0.48,
    taxPct: 18,
    screens: 11,
    formats: ["2d", "3d", "imax_laser", "4dx", "vip_lounge"],
    languages: ["English", "Hindi", "Kannada", "Tamil", "Telugu"],
    openHours: "09:30 – 01:00",
    hasCinepolisVip: true,
  },
  {
    theaterId: "AE-DXB-VOX-02",
    chainCode: "VOX",
    chainName: "VOX Cinemas",
    theaterName: "VOX Cinemas Mall of the Emirates",
    city: "Dubai",
    district: "Al Barsha",
    countryCode: "AE",
    countryName: "United Arab Emirates",
    region: "Asia",
    currency: "AED",
    baseTicketUsd: 13.8,
    priceMultiplier: 1.05,
    taxPct: 5,
    screens: 24,
    formats: ["2d", "3d", "imax_laser", "4dx", "dolby_atmos", "vip_lounge"],
    languages: ["English", "Arabic", "Hindi"],
    openHours: "10:00 – 02:00",
  },
  {
    theaterId: "MX-GDL-CNPL-02",
    chainCode: "CNPL",
    chainName: "Cinépolis",
    theaterName: "Cinépolis Galerías Guadalajara",
    city: "Guadalajara",
    district: "Zapopan",
    countryCode: "MX",
    countryName: "Mexico",
    region: "North America",
    currency: "MXN",
    baseTicketUsd: 5.9,
    priceMultiplier: 0.68,
    taxPct: 16,
    screens: 14,
    formats: ["2d", "3d", "imax_laser", "4dx", "vip_lounge"],
    languages: ["Spanish", "English"],
    openHours: "10:00 – 01:00",
    hasCinepolisVip: true,
  },
  {
    theaterId: "GB-LON-CWD-02",
    chainCode: "CWD",
    chainName: "Cineworld",
    theaterName: "Cineworld Leicester Square IMAX",
    city: "London",
    district: "Soho",
    countryCode: "GB",
    countryName: "United Kingdom",
    region: "Europe",
    currency: "GBP",
    baseTicketUsd: 16.2,
    priceMultiplier: 1.12,
    taxPct: 20,
    screens: 9,
    formats: ["2d", "3d", "imax_laser", "4dx", "screenx"],
    languages: ["English", "Hindi"],
    openHours: "10:00 – 00:30",
  },
  {
    theaterId: "US-MIA-CNPL-03",
    chainCode: "CNPL",
    chainName: "Cinépolis",
    theaterName: "Cinépolis Coconut Grove VIP",
    city: "Miami",
    district: "Coconut Grove",
    countryCode: "US",
    countryName: "United States",
    region: "North America",
    currency: "USD",
    baseTicketUsd: 17.5,
    priceMultiplier: 1.2,
    taxPct: 7,
    screens: 10,
    formats: ["2d", "3d", "dolby_atmos", "vip_lounge"],
    languages: ["English", "Spanish"],
    openHours: "10:00 – 01:00",
    hasCinepolisVip: true,
  },
  {
    theaterId: "US-DAL-CMK-04",
    chainCode: "CMK",
    chainName: "Cinemark",
    theaterName: "Cinemark Dallas XD & IMAX",
    city: "Dallas",
    district: "North Dallas",
    countryCode: "US",
    countryName: "United States",
    region: "North America",
    currency: "USD",
    baseTicketUsd: 13.8,
    priceMultiplier: 1.0,
    taxPct: 8.25,
    screens: 17,
    formats: ["2d", "3d", "imax_laser", "dolby_atmos"],
    languages: ["English", "Spanish", "Hindi"],
    openHours: "09:30 – 01:00",
  },
  {
    theaterId: "JP-OSA-TOHO-02",
    chainCode: "TOHO",
    chainName: "TOHO Cinemas",
    theaterName: "TOHO Cinemas Umeda",
    city: "Osaka",
    district: "Kita-ku",
    countryCode: "JP",
    countryName: "Japan",
    region: "Asia",
    currency: "JPY",
    baseTicketUsd: 12.6,
    priceMultiplier: 0.92,
    taxPct: 10,
    screens: 10,
    formats: ["2d", "3d", "imax_laser", "dolby_atmos"],
    languages: ["Japanese", "English"],
    openHours: "09:00 – 00:30",
  },
  {
    theaterId: "BR-RIO-CNPL-02",
    chainCode: "CNPL",
    chainName: "Cinépolis",
    theaterName: "Cinépolis Lagoon Barra VIP",
    city: "Rio de Janeiro",
    district: "Lagoa",
    countryCode: "BR",
    countryName: "Brazil",
    region: "South America",
    currency: "BRL",
    baseTicketUsd: 7.8,
    priceMultiplier: 0.68,
    taxPct: 5,
    screens: 8,
    formats: ["2d", "3d", "dolby_atmos", "vip_lounge"],
    languages: ["Portuguese", "English"],
    openHours: "10:00 – 01:00",
    hasCinepolisVip: true,
  },
];

// Guarantee EVERY SINGLE ONE of the 195 countries in GCC has at least one flagship theater.
const BASE_THEATERS: CinemaTheater[] = COUNTRIES.map((country) => {
  const f = COUNTRY_FLAGSHIPS[country.code];
  if (f) {
    return {
      theaterId: `${country.code}-${f.chainCode}-01`,
      chainCode: f.chainCode,
      chainName: f.chainName,
      theaterName: f.theaterName,
      city: f.city,
      district: f.district,
      countryCode: country.code,
      countryName: country.name,
      region: country.region,
      currency: country.currency,
      baseTicketUsd: f.baseTicketUsd,
      priceMultiplier: f.mult,
      taxPct: f.tax,
      screens: f.screens,
      formats: f.formats,
      languages: f.languages,
      openHours: "09:30 – 01:30",
      hasCinepolisVip: Boolean(f.vip),
    };
  }
  const d = REGION_DEFAULTS[country.region] ?? REGION_DEFAULTS.Asia;
  return {
    theaterId: `${country.code}-${d.chainCode}-01`,
    chainCode: d.chainCode,
    chainName: d.chainName,
    theaterName: `${d.chainName} — ${country.name} Flagship`,
    city: `${country.name} Central`,
    district: "City Center Mall",
    countryCode: country.code,
    countryName: country.name,
    region: country.region,
    currency: country.currency,
    baseTicketUsd: d.baseTicketUsd,
    priceMultiplier: d.mult,
    taxPct: d.tax,
    screens: 8,
    formats: d.formats,
    languages: d.languages,
    openHours: "10:00 – 00:30",
    hasCinepolisVip: d.formats.includes("vip_lounge"),
  };
});

export const CINEMA_THEATERS: CinemaTheater[] = [...BASE_THEATERS, ...EXTRA_THEATERS];

export const CINEMA_THEATER_BY_ID: Record<string, CinemaTheater> = Object.fromEntries(
  CINEMA_THEATERS.map((t) => [t.theaterId, t]),
);

const round2 = (v: number): number => Math.round(v * 100) / 100;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function snackPriceForTheaterUsd(snack: CinemaSnack, theater: CinemaTheater): number {
  return round2(Math.max(0.75, snack.basePriceUsd * theater.priceMultiplier));
}

export function seatPriceForTheaterUsd(
  theater: CinemaTheater,
  formatId: CinemaFormatId,
  seatCode: string,
): number {
  const fmt = CINEMA_FORMAT_BY_ID[formatId] ?? CINEMA_FORMAT_BY_ID["2d"];
  const tier = SEAT_TIER_BY_ID[getSeatTierForCode(seatCode)];
  return round2(theater.baseTicketUsd * fmt.priceMultiplier * tier.priceMultiplier);
}

export function quoteCinemaBooking(input: {
  theaterId: string;
  movieId: string;
  formatId: CinemaFormatId;
  seats: string[];
  snacks?: CinemaSnackLineInput[];
  coinUsd?: number;
}) {
  const theater = CINEMA_THEATER_BY_ID[input.theaterId];
  const movie = CINEMA_MOVIE_BY_ID[input.movieId];
  if (!theater || !movie) return null;

  const format = CINEMA_FORMAT_BY_ID[input.formatId] ?? CINEMA_FORMAT_BY_ID["2d"];
  const uniqueSeats = Array.from(
    new Set(input.seats.map((s) => s.trim().toUpperCase()).filter(isValidSeatCode)),
  ).sort();
  if (uniqueSeats.length === 0 || uniqueSeats.length > 10) return null;

  const seatDetails = uniqueSeats.map((code) => {
    const tier = getSeatTierForCode(code);
    const priceUsd = seatPriceForTheaterUsd(theater, format.id, code);
    return { code, tier, priceUsd };
  });

  const ticketSubtotalUsd = round2(seatDetails.reduce((s, d) => s + d.priceUsd, 0));

  const snackLines: { sku: string; name: string; portionLabel: string; quantity: number; unitPriceUsd: number; lineTotalUsd: number }[] = [];
  for (const line of input.snacks ?? []) {
    const snack = CINEMA_SNACK_BY_SKU[line.sku];
    if (!snack) continue;
    const qty = Math.min(20, Math.max(1, Math.floor(line.quantity)));
    const unitPriceUsd = snackPriceForTheaterUsd(snack, theater);
    snackLines.push({
      sku: snack.sku,
      name: snack.name,
      portionLabel: snack.portionLabel,
      quantity: qty,
      unitPriceUsd,
      lineTotalUsd: round2(unitPriceUsd * qty),
    });
  }

  const snacksSubtotalUsd = round2(snackLines.reduce((s, l) => s + l.lineTotalUsd, 0));

  const hasVipSeat = seatDetails.some((d) => d.tier === "vip") || format.id === "vip_lounge";
  const bookingFeeUsd =
    hasVipSeat || seatDetails.length >= 4 ? 0 : round2(0.85 * theater.priceMultiplier * seatDetails.length);

  const taxUsd = round2(((ticketSubtotalUsd + snacksSubtotalUsd) * theater.taxPct) / 100);
  const totalUsd = round2(ticketSubtotalUsd + snacksSubtotalUsd + bookingFeeUsd + taxUsd);
  const coinUsd = input.coinUsd && input.coinUsd > 0 ? input.coinUsd : COIN_USD;
  const totalGcc = round4(totalUsd / coinUsd);

  return {
    theater,
    movie,
    format,
    seatDetails,
    seatCount: seatDetails.length,
    snacks: snackLines,
    ticketSubtotalUsd,
    snacksSubtotalUsd,
    bookingFeeUsd,
    taxUsd,
    totalUsd,
    totalGcc,
  };
}
