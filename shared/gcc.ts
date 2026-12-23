// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — shared domain constants (client + server).
// Source: RGCC.pdf. 1 GCC = 2.5 USD. 195 countries.
// ─────────────────────────────────────────────────────────────────────────────

export const COIN_USD = 2.5;
export const COIN_NAME = "Global Consumer Coin";
export const COIN_SYMBOL = "GCC";

/**
 * The bank's published SWIFT/BIC code.
 *
 * One constant, because this code appears on the login screen, the deposit
 * instructions and the current-account page, and a wire sent to a code that
 * differs by one character goes to an account that does not exist. Every place
 * that shows the bank's SWIFT reads this value (or the account row, which is
 * migrated to it), so the three cannot drift apart.
 *
 * Shape is ISO 9362: GCCB (bank) IN (country) GW (location) 001 (branch).
 */
export const BANK_SWIFT_CODE = "GCCBINGW001";

/** Computes ISO 7064 Mod 97-10 IBAN check digits for a 2-letter country and BBAN. */
export function computeIbanCheckDigits(countryCode: string, bban: string): string {
  const cc = countryCode.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2).padEnd(2, "X");
  const cleanBban = bban.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const rearranged = `${cleanBban}${cc}00`;
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const ch = rearranged.charCodeAt(i);
    if (ch >= 48 && ch <= 57) {
      remainder = (remainder * 10 + (ch - 48)) % 97;
    } else if (ch >= 65 && ch <= 90) {
      const val = ch - 55; // A=10 .. Z=35
      remainder = (remainder * 10 + Math.floor(val / 10)) % 97;
      remainder = (remainder * 10 + (val % 10)) % 97;
    }
  }
  const check = 98 - remainder;
  return String(check).padStart(2, "0");
}

/**
 * Deterministic ISO 13616 routing reference (IBAN format) for a consumer GCC wallet,
 * derived from the member's country code, bank code (GCCB), and wallet ID digits.
 */
export function walletIban(
  countryCode: string | null | undefined,
  walletId: string | null | undefined,
): string {
  const ccRaw = (countryCode ?? "IN").replace(/[^A-Za-z]/g, "").toUpperCase();
  const cc = ccRaw.length === 2 ? ccRaw : "IN";
  const bankCode = BANK_SWIFT_CODE.slice(0, 4); // GCCB
  const digits = (walletId ?? "").replace(/[^0-9]/g, "").padStart(14, "0").slice(-14);
  const bban = `${bankCode}${digits}`;
  const check = computeIbanCheckDigits(cc, bban);
  return `${cc}${check}${bban}`;
}

/** Formats an IBAN into 4-character banking groups for readability. */
export function formatIban(iban: string): string {
  return iban.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();
}

/**
 * How long a member photo ID card stays valid, in years.
 *
 * One constant, because the expiry is printed on the card, shown on the member's
 * page and used to decide when a renewal reminder appears — three places that
 * must agree, or a card would print one date and warn about another.
 */
export const ID_CARD_VALIDITY_YEARS = 5;

/** How many days before expiry the renewal reminder starts showing. */
export const ID_CARD_RENEWAL_WINDOW_DAYS = 60;

/** The expiry date for a card issued at `issuedAt`: the same day, N years on. */
export function idCardExpiry(issuedAt: Date | string, years = ID_CARD_VALIDITY_YEARS): Date {
  const d = issuedAt instanceof Date ? new Date(issuedAt) : new Date(issuedAt);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

/**
 * Where a card stands relative to its expiry.
 *
 * `expired` and `expiring` are computed from the date, never stored, so a card
 * cannot sit in the database claiming to be valid after its own printed date.
 * A card with no expiry (an older row) is `none` — not silently "valid forever".
 */
export type IdCardValidity = "none" | "valid" | "expiring" | "expired";

export function idCardValidity(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date(),
  windowDays = ID_CARD_RENEWAL_WINDOW_DAYS,
): IdCardValidity {
  if (!expiresAt) return "none";
  const exp = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(exp.getTime())) return "none";
  const msLeft = exp.getTime() - now.getTime();
  if (msLeft <= 0) return "expired";
  if (msLeft <= windowDays * 24 * 60 * 60 * 1000) return "expiring";
  return "valid";
}

/** Whole days from `now` until the card expires; negative once it has. */
export function idCardDaysLeft(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!expiresAt) return null;
  const exp = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(exp.getTime())) return null;
  return Math.ceil((exp.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * How long a member's PHOTOGRAPH stays usable on a card, in years.
 *
 * Deliberately separate from the card's own validity. A card can be re-issued
 * for a lost card or a changed designation without a new photograph — but a
 * photograph that is five years old no longer shows the person holding the
 * card, so the photo has its own clock. A card whose photograph has run out is
 * NOT valid, even when its own expiry date has not yet passed.
 */
export const ID_CARD_PHOTO_VALIDITY_YEARS = 5;

/** When a photograph uploaded at `photoUpdatedAt` stops being usable. */
export function idCardPhotoExpiry(
  photoUpdatedAt: Date | string | null | undefined,
  years = ID_CARD_PHOTO_VALIDITY_YEARS,
): Date | null {
  if (!photoUpdatedAt) return null;
  const d = photoUpdatedAt instanceof Date ? new Date(photoUpdatedAt) : new Date(photoUpdatedAt);
  if (Number.isNaN(d.getTime())) return null;
  d.setFullYear(d.getFullYear() + years);
  return d;
}

/**
 * Where the photograph stands relative to its own five-year clock.
 *
 * `none` means there is no photograph on file at all (the card prints a
 * placeholder) — not "valid forever". `expiring` uses the same renewal window
 * as the card, so the member is warned about the photo and the card together.
 */
export function idCardPhotoValidity(
  photoUpdatedAt: Date | string | null | undefined,
  now: Date = new Date(),
  windowDays = ID_CARD_RENEWAL_WINDOW_DAYS,
): IdCardValidity {
  const exp = idCardPhotoExpiry(photoUpdatedAt);
  if (!exp) return "none";
  return idCardValidity(exp, now, windowDays);
}

/** Whole days until the photograph must be replaced; negative once it is due. */
export function idCardPhotoDaysLeft(
  photoUpdatedAt: Date | string | null | undefined,
  now: Date = new Date(),
): number | null {
  return idCardDaysLeft(idCardPhotoExpiry(photoUpdatedAt), now);
}

/**
 * The date a card ACTUALLY stops being valid: its own expiry, or its
 * photograph's, whichever comes first.
 *
 * One function, because the card, the member's page, the administrator's list
 * and the public verification page must all agree on whether a card is valid.
 * A card that prints "valid until 2031" while its photograph lapsed in 2029 is
 * exactly the disagreement this prevents.
 */
export function idCardEffectiveExpiry(
  expiresAt: Date | string | null | undefined,
  photoUpdatedAt: Date | string | null | undefined,
): Date | null {
  const cardExp = expiresAt ? new Date(expiresAt) : null;
  const photoExp = idCardPhotoExpiry(photoUpdatedAt);
  const valid = (d: Date | null): d is Date => !!d && !Number.isNaN(d.getTime());
  if (valid(cardExp) && valid(photoExp)) return cardExp < photoExp ? cardExp : photoExp;
  if (valid(cardExp)) return cardExp;
  if (valid(photoExp)) return photoExp;
  return null;
}

/** The effective validity of a card, from its own date and its photo's. */
export function idCardEffectiveValidity(
  expiresAt: Date | string | null | undefined,
  photoUpdatedAt: Date | string | null | undefined,
  now: Date = new Date(),
  windowDays = ID_CARD_RENEWAL_WINDOW_DAYS,
): IdCardValidity {
  return idCardValidity(idCardEffectiveExpiry(expiresAt, photoUpdatedAt), now, windowDays);
}

export type Country = { code: string; name: string; region: string; currency: string };

const RAW: [string, string, string, string][] = [
  // Africa (54)
  ["DZ", "Algeria", "Africa", "DZD"], ["AO", "Angola", "Africa", "AOA"],
  ["BJ", "Benin", "Africa", "XOF"], ["BW", "Botswana", "Africa", "BWP"],
  ["BF", "Burkina Faso", "Africa", "XOF"], ["BI", "Burundi", "Africa", "BIF"],
  ["CV", "Cabo Verde", "Africa", "CVE"], ["CM", "Cameroon", "Africa", "XAF"],
  ["CF", "Central African Republic", "Africa", "XAF"], ["TD", "Chad", "Africa", "XAF"],
  ["KM", "Comoros", "Africa", "KMF"], ["CG", "Congo", "Africa", "XAF"],
  ["CD", "DR Congo", "Africa", "CDF"], ["CI", "Cote d'Ivoire", "Africa", "XOF"],
  ["DJ", "Djibouti", "Africa", "DJF"], ["EG", "Egypt", "Africa", "EGP"],
  ["GQ", "Equatorial Guinea", "Africa", "XAF"], ["ER", "Eritrea", "Africa", "ERN"],
  ["SZ", "Eswatini", "Africa", "SZL"], ["ET", "Ethiopia", "Africa", "ETB"],
  ["GA", "Gabon", "Africa", "XAF"], ["GM", "Gambia", "Africa", "GMD"],
  ["GH", "Ghana", "Africa", "GHS"], ["GN", "Guinea", "Africa", "GNF"],
  ["GW", "Guinea-Bissau", "Africa", "XOF"], ["KE", "Kenya", "Africa", "KES"],
  ["LS", "Lesotho", "Africa", "LSL"], ["LR", "Liberia", "Africa", "LRD"],
  ["LY", "Libya", "Africa", "LYD"], ["MG", "Madagascar", "Africa", "MGA"],
  ["MW", "Malawi", "Africa", "MWK"], ["ML", "Mali", "Africa", "XOF"],
  ["MR", "Mauritania", "Africa", "MRU"], ["MU", "Mauritius", "Africa", "MUR"],
  ["MA", "Morocco", "Africa", "MAD"], ["MZ", "Mozambique", "Africa", "MZN"],
  ["NA", "Namibia", "Africa", "NAD"], ["NE", "Niger", "Africa", "XOF"],
  ["NG", "Nigeria", "Africa", "NGN"], ["RW", "Rwanda", "Africa", "RWF"],
  ["ST", "Sao Tome and Principe", "Africa", "STN"], ["SN", "Senegal", "Africa", "XOF"],
  ["SC", "Seychelles", "Africa", "SCR"], ["SL", "Sierra Leone", "Africa", "SLE"],
  ["SO", "Somalia", "Africa", "SOS"], ["ZA", "South Africa", "Africa", "ZAR"],
  ["SS", "South Sudan", "Africa", "SSP"], ["SD", "Sudan", "Africa", "SDG"],
  ["TZ", "Tanzania", "Africa", "TZS"], ["TG", "Togo", "Africa", "XOF"],
  ["TN", "Tunisia", "Africa", "TND"], ["UG", "Uganda", "Africa", "UGX"],
  ["ZM", "Zambia", "Africa", "ZMW"], ["ZW", "Zimbabwe", "Africa", "ZWL"],
  // Asia (48)
  ["AF", "Afghanistan", "Asia", "AFN"], ["AM", "Armenia", "Asia", "AMD"],
  ["AZ", "Azerbaijan", "Asia", "AZN"], ["BH", "Bahrain", "Asia", "BHD"],
  ["BD", "Bangladesh", "Asia", "BDT"], ["BT", "Bhutan", "Asia", "BTN"],
  ["BN", "Brunei", "Asia", "BND"], ["KH", "Cambodia", "Asia", "KHR"],
  ["CN", "China", "Asia", "CNY"], ["CY", "Cyprus", "Asia", "EUR"],
  ["GE", "Georgia", "Asia", "GEL"], ["IN", "India", "Asia", "INR"],
  ["ID", "Indonesia", "Asia", "IDR"], ["IR", "Iran", "Asia", "IRR"],
  ["IQ", "Iraq", "Asia", "IQD"], ["IL", "Israel", "Asia", "ILS"],
  ["JP", "Japan", "Asia", "JPY"], ["JO", "Jordan", "Asia", "JOD"],
  ["KZ", "Kazakhstan", "Asia", "KZT"], ["KW", "Kuwait", "Asia", "KWD"],
  ["KG", "Kyrgyzstan", "Asia", "KGS"], ["LA", "Laos", "Asia", "LAK"],
  ["LB", "Lebanon", "Asia", "LBP"], ["MY", "Malaysia", "Asia", "MYR"],
  ["MV", "Maldives", "Asia", "MVR"], ["MN", "Mongolia", "Asia", "MNT"],
  ["MM", "Myanmar", "Asia", "MMK"], ["NP", "Nepal", "Asia", "NPR"],
  ["KP", "North Korea", "Asia", "KPW"], ["OM", "Oman", "Asia", "OMR"],
  ["PK", "Pakistan", "Asia", "PKR"], ["PS", "Palestine", "Asia", "ILS"],
  ["PH", "Philippines", "Asia", "PHP"], ["QA", "Qatar", "Asia", "QAR"],
  ["SA", "Saudi Arabia", "Asia", "SAR"], ["SG", "Singapore", "Asia", "SGD"],
  ["KR", "South Korea", "Asia", "KRW"], ["LK", "Sri Lanka", "Asia", "LKR"],
  ["SY", "Syria", "Asia", "SYP"], ["TJ", "Tajikistan", "Asia", "TJS"],
  ["TH", "Thailand", "Asia", "THB"], ["TL", "Timor-Leste", "Asia", "USD"],
  ["TR", "Turkey", "Asia", "TRY"], ["TM", "Turkmenistan", "Asia", "TMT"],
  ["AE", "United Arab Emirates", "Asia", "AED"], ["UZ", "Uzbekistan", "Asia", "UZS"],
  ["VN", "Vietnam", "Asia", "VND"], ["YE", "Yemen", "Asia", "YER"],
  // Europe (44)
  ["AL", "Albania", "Europe", "ALL"], ["AD", "Andorra", "Europe", "EUR"],
  ["AT", "Austria", "Europe", "EUR"], ["BY", "Belarus", "Europe", "BYN"],
  ["BE", "Belgium", "Europe", "EUR"], ["BA", "Bosnia and Herzegovina", "Europe", "BAM"],
  ["BG", "Bulgaria", "Europe", "BGN"], ["HR", "Croatia", "Europe", "EUR"],
  ["CZ", "Czechia", "Europe", "CZK"], ["DK", "Denmark", "Europe", "DKK"],
  ["EE", "Estonia", "Europe", "EUR"], ["FI", "Finland", "Europe", "EUR"],
  ["FR", "France", "Europe", "EUR"], ["DE", "Germany", "Europe", "EUR"],
  ["GR", "Greece", "Europe", "EUR"], ["HU", "Hungary", "Europe", "HUF"],
  ["IS", "Iceland", "Europe", "ISK"], ["IE", "Ireland", "Europe", "EUR"],
  ["IT", "Italy", "Europe", "EUR"], ["LV", "Latvia", "Europe", "EUR"],
  ["LI", "Liechtenstein", "Europe", "CHF"], ["LT", "Lithuania", "Europe", "EUR"],
  ["LU", "Luxembourg", "Europe", "EUR"], ["MT", "Malta", "Europe", "EUR"],
  ["MD", "Moldova", "Europe", "MDL"], ["MC", "Monaco", "Europe", "EUR"],
  ["ME", "Montenegro", "Europe", "EUR"], ["NL", "Netherlands", "Europe", "EUR"],
  ["MK", "North Macedonia", "Europe", "MKD"], ["NO", "Norway", "Europe", "NOK"],
  ["PL", "Poland", "Europe", "PLN"], ["PT", "Portugal", "Europe", "EUR"],
  ["RO", "Romania", "Europe", "RON"], ["RU", "Russia", "Europe", "RUB"],
  ["SM", "San Marino", "Europe", "EUR"], ["RS", "Serbia", "Europe", "RSD"],
  ["SK", "Slovakia", "Europe", "EUR"], ["SI", "Slovenia", "Europe", "EUR"],
  ["ES", "Spain", "Europe", "EUR"], ["SE", "Sweden", "Europe", "SEK"],
  ["CH", "Switzerland", "Europe", "CHF"], ["UA", "Ukraine", "Europe", "UAH"],
  ["GB", "United Kingdom", "Europe", "GBP"], ["VA", "Vatican City", "Europe", "EUR"],
  // North America (23)
  ["AG", "Antigua and Barbuda", "North America", "XCD"], ["BS", "Bahamas", "North America", "BSD"],
  ["BB", "Barbados", "North America", "BBD"], ["BZ", "Belize", "North America", "BZD"],
  ["CA", "Canada", "North America", "CAD"], ["CR", "Costa Rica", "North America", "CRC"],
  ["CU", "Cuba", "North America", "CUP"], ["DM", "Dominica", "North America", "XCD"],
  ["DO", "Dominican Republic", "North America", "DOP"], ["SV", "El Salvador", "North America", "USD"],
  ["GD", "Grenada", "North America", "XCD"], ["GT", "Guatemala", "North America", "GTQ"],
  ["HT", "Haiti", "North America", "HTG"], ["HN", "Honduras", "North America", "HNL"],
  ["JM", "Jamaica", "North America", "JMD"], ["MX", "Mexico", "North America", "MXN"],
  ["NI", "Nicaragua", "North America", "NIO"], ["PA", "Panama", "North America", "PAB"],
  ["KN", "Saint Kitts and Nevis", "North America", "XCD"], ["LC", "Saint Lucia", "North America", "XCD"],
  ["VC", "Saint Vincent and the Grenadines", "North America", "XCD"],
  ["TT", "Trinidad and Tobago", "North America", "TTD"], ["US", "United States", "North America", "USD"],
  // South America (12)
  ["AR", "Argentina", "South America", "ARS"], ["BO", "Bolivia", "South America", "BOB"],
  ["BR", "Brazil", "South America", "BRL"], ["CL", "Chile", "South America", "CLP"],
  ["CO", "Colombia", "South America", "COP"], ["EC", "Ecuador", "South America", "USD"],
  ["GY", "Guyana", "South America", "GYD"], ["PY", "Paraguay", "South America", "PYG"],
  ["PE", "Peru", "South America", "PEN"], ["SR", "Suriname", "South America", "SRD"],
  ["UY", "Uruguay", "South America", "UYU"], ["VE", "Venezuela", "South America", "VES"],
  // Oceania (14)
  ["AU", "Australia", "Oceania", "AUD"], ["FJ", "Fiji", "Oceania", "FJD"],
  ["KI", "Kiribati", "Oceania", "AUD"], ["MH", "Marshall Islands", "Oceania", "USD"],
  ["FM", "Micronesia", "Oceania", "USD"], ["NR", "Nauru", "Oceania", "AUD"],
  ["NZ", "New Zealand", "Oceania", "NZD"], ["PW", "Palau", "Oceania", "USD"],
  ["PG", "Papua New Guinea", "Oceania", "PGK"], ["WS", "Samoa", "Oceania", "WST"],
  ["SB", "Solomon Islands", "Oceania", "SBD"], ["TO", "Tonga", "Oceania", "TOP"],
  ["TV", "Tuvalu", "Oceania", "AUD"], ["VU", "Vanuatu", "Oceania", "VUV"],
];

export const COUNTRIES: Country[] = RAW.map(([code, name, region, currency]) => ({
  code,
  name,
  region,
  currency,
}));

export const COUNTRY_BY_CODE: Record<string, Country> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c]),
);

export const REGIONS = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"];

/**
 * The states and union territories as they are offered in a dropdown, with the
 * name written the way a person writes it. The order is the one the registration
 * form shows; the code comes from INDIAN_STATE_CODES below, so the wallet ID is
 * right the first time the state is chosen rather than being corrected later.
 */
export const INDIAN_STATES: string[] = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
  "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

/** The states offered for a country — a list only for India, empty elsewhere. */
export function statesFor(countryCode: string): string[] {
  return countryCode === "IN" ? INDIAN_STATES : [];
}

/**
 * §2.1 — the two-letter state segment of a wallet ID (GCC-CC-SS-00000-00000).
 *
 * The segment is the state's own abbreviation, not the first two letters of its
 * name: "Madhya Pradesh" is MP, not MA. Indian states and union territories use
 * their official ISO 3166-2:IN codes; anywhere else the initials of the words in
 * the name are used ("New South Wales" → NS), and a state that is genuinely
 * unknown falls back to "00".
 */
export const INDIAN_STATE_CODES: Record<string, string> = {
  "andhra pradesh": "AP", "arunachal pradesh": "AR", assam: "AS", bihar: "BR",
  chhattisgarh: "CG", goa: "GA", gujarat: "GJ", haryana: "HR",
  "himachal pradesh": "HP", jharkhand: "JH", karnataka: "KA", kerala: "KL",
  "madhya pradesh": "MP", maharashtra: "MH", manipur: "MN", meghalaya: "ML",
  mizoram: "MZ", nagaland: "NL", odisha: "OD", orissa: "OD", punjab: "PB",
  rajasthan: "RJ", sikkim: "SK", "tamil nadu": "TN", telangana: "TS",
  tripura: "TR", "uttar pradesh": "UP", uttarakhand: "UK", "west bengal": "WB",
  // union territories
  "andaman and nicobar islands": "AN", chandigarh: "CH",
  "dadra and nagar haveli and daman and diu": "DH", delhi: "DL",
  "jammu and kashmir": "JK", ladakh: "LA", lakshadweep: "LD", puducherry: "PY",
};

/** The two-letter state segment for a wallet ID or banknote serial. */
export function stateCode(state: string | null | undefined): string {
  const raw = (state ?? "").trim();
  if (!raw) return "00";

  // An already-abbreviated value ("MP", "mp", "M.P.") is used as given.
  const letters = raw.replace(/[^A-Za-z]/g, "").toUpperCase();
  if (letters.length === 2) return letters;

  const key = raw.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  const known = INDIAN_STATE_CODES[key];
  if (known) return known;

  // Otherwise the initials of the words: "New South Wales" → NS.
  const words = key.split(" ").filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return letters.slice(0, 2) || "00";
}

/** §5.2 posts an admin can appoint. */
export const POSTS = [
  "Personal Assistant", "Helper", "Cleaner", "Housekeeping", "Manager",
  "Ex Site Quality Manager",
  "Assistant Manager", "Supervisor", "Executive", "Coordinator", "Driver",
  "Guard", "Commercial Clerk", "Barber", "Mechanic", "Beauty Parlour",
  "Cook", "Security Guard", "Engineer", "Gardener", "Electrician",
  "Plumber", "Washer", "Care Taker", "Doctor", "Teacher",
  "Professor", "Receptionist", "Nurse", "Computer Operator", "Cashier",
  "Peon", "Farmer", "Shop Keeper", "Medical Shop", "Pilot",
  "Grocery Store", "Accountant", "Technician", "Operator", "Trainer",
];

/** §3.5 service sectors accepting GCC. */
export const SECTORS = [
  "Retail", "Grocery", "Pharmacy", "Transport", "Hospitality",
  "Education", "Healthcare", "Agriculture", "Construction", "Utilities",
  "Telecom", "Banking", "Insurance", "Logistics", "Automotive",
  "Electronics", "Fashion", "Food & Beverage", "Entertainment", "Real Estate",
];

/** Page 8 — the 15-parameter country quality index. */
export const QUALITY_PARAMETERS = [
  "Air quality",
  "Drinking water quality",
  "Food safety",
  "Healthcare access",
  "Education quality",
  "Housing quality",
  "Transport quality",
  "Energy reliability",
  "Digital connectivity",
  "Public safety",
  "Waste management",
  "Green cover",
  "Consumer protection",
  "Labour standards",
  "Governance transparency",
];

/** §6.9 banknote denominations 1–500 with their colours. */
export const BANKNOTE_SPECS: { denomination: number; color: string; hex: string }[] = [
  { denomination: 1, color: "Moss Green", hex: "#4E7A3A" },
  { denomination: 2, color: "Teal", hex: "#1F6F6B" },
  { denomination: 5, color: "Slate Blue", hex: "#3B4E7A" },
  { denomination: 10, color: "Ochre", hex: "#A9762B" },
  { denomination: 20, color: "Terracotta", hex: "#A34A32" },
  { denomination: 50, color: "Deep Plum", hex: "#5B2E52" },
  { denomination: 100, color: "Graphite", hex: "#2E3A38" },
  { denomination: 200, color: "Brushed Gold", hex: "#C9A227" },
  { denomination: 500, color: "Emerald", hex: "#12A150" },
];

/** §1.8 language selector — the 195 languages of the scheme.
 *  The list itself lives in ./languages; re-exported here so existing
 *  imports from "@shared/gcc" keep working. */
export {
  LANGUAGES,
  LANGUAGE_BY_CODE,
  defaultLanguageForCountry,
  isRtl,
  languageLabel,
} from "./languages";
export type { Language } from "./languages";

/** §6.9 banknote identifier: GCN-IN-MP-00000-00001. */
export function banknoteSerial(countryCode: string, state: string, denomination: number, n = 1): string {
  const st = stateCode(state);
  return `GCN-${countryCode}-${st}-${String(denomination).padStart(5, "0")}-${String(n).padStart(5, "0")}`;
}

export const AWARD_FIELDS = [
  "Art", "Literature", "Dance", "Film", "Acting", "Medicine", "Engineering",
  "Agriculture", "Sports", "Industry", "Banking", "Entrepreneurship",
  "Science", "Education", "Public Service", "Exceptional Courage",
  "President", "Governor", "Company", "Organisation",
];

export const LEDGER_KINDS = [
  "living", "plantation", "salary", "pension", "transfer_in", "transfer_out",
  "deposit", "withdrawal", "fee", "advance", "award", "deduction", "reserve",
  "emergency", "refund", "flight_booking", "fuel_purchase", "hotel_booking", "cab_booking", "grocery_purchase", "cinema_booking", "ship_booking", "google_service", "jewelry_purchase", "apparel_purchase", "cosmetic_purchase",
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const LEDGER_LABELS: Record<string, string> = {
  living: "Living Support",
  plantation: "Plantation",
  salary: "Salary",
  pension: "Pension",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  refund: "Refund / Credit",
  fee: "Transfer fee",
  advance: "Advance",
  advance_repayment: "Advance repayment",
  award: "Award",
  deduction: "Deduction",
  reserve: "Reserve",
  emergency: "Emergency fund",
  activation: "Account activated",
  flight_booking: "Flight ticket",
  fuel_purchase: "Petrol / Gas station",
  hotel_booking: "Hotel / Motel stay",
  cab_booking: "Cab / Taxi ride",
  grocery_purchase: "Grocery / Supermarket",
  cinema_booking: "Cinema / Movie tickets",
  ship_booking: "Sea ship / Cruise / Ferry",
  google_service: "Google & Digital Services",
  jewelry_purchase: "Gems, Jewelry & Ornaments",
  apparel_purchase: "Clothes, Hosiery & Bags",
  cosmetic_purchase: "Cosmetics, Beauty & Care",
  telecom_recharge: "Mobile, DTH & Broadband Recharge",
  electronics_purchase: "Phones, Laptops & Computers",
  healthcare_purchase: "Hospital, Clinic & Medical Supply",
};

export const TRANSFER_CHANNELS = [
  { value: "wallet", label: "GCC wallet" },
  { value: "bank", label: "Bank account" },
  { value: "post_office", label: "Post office" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card network" },
] as const;

/** §2.7 / §4.9 — the rails a payout destination can be registered against. */
export const PAYOUT_CHANNELS = [
  { value: "bank", label: "Bank account", needs: "account" },
  { value: "post_office", label: "Post office account", needs: "account" },
  { value: "paytm", label: "Paytm wallet", needs: "vpa" },
  { value: "bhim", label: "BHIM", needs: "vpa" },
  { value: "upi", label: "UPI ID", needs: "vpa" },
  { value: "card", label: "Card network", needs: "account" },
] as const;

/**
 * §2.7 — the rails a CROSS-BORDER payment can leave on.
 *
 * `needs` is the one field the rail cannot work without, so the form can ask for
 * exactly that and nothing else. `countries` restricts a rail to the countries
 * where it exists (Paytm and BHIM are India-only; UPI operates globally via UPI Global); absent means anywhere.
 * `crossBorder: false` marks a rail that does not leave the coin system at all
 * (a GCC wallet to GCC wallet send), which is the one rail with no conversion.
 */
export const CROSS_BORDER_RAILS = [
  {
    value: "gcc_wallet",
    label: "GCC wallet",
    needs: "wallet",
    crossBorder: false,
    hint: "Instant and free of conversion — the coins stay GCC.",
  },
  {
    value: "bank",
    label: "Bank account",
    needs: "account",
    crossBorder: true,
    hint: "Paid in the destination country's own currency across SWIFT, SEPA, Fedwire & local bank rails.",
  },
  {
    value: "post_office",
    label: "Post office",
    needs: "account",
    crossBorder: true,
    hint: "Paid in the destination country's own currency.",
  },
  {
    value: "upi",
    label: "UPI",
    needs: "vpa",
    crossBorder: true,
    hint: "India & UPI International — settled via NPCI / UPI Global.",
  },
  {
    value: "card",
    label: "Card network",
    needs: "account",
    crossBorder: true,
    hint: "Visa, Mastercard, Amex, RuPay, UnionPay, JCB & Discover card rails.",
  },
  {
    value: "paytm",
    label: "Paytm wallet",
    needs: "vpa",
    crossBorder: true,
    countries: ["IN"],
    hint: "India only — paid in INR.",
  },
  {
    value: "bhim",
    label: "BHIM",
    needs: "vpa",
    crossBorder: true,
    countries: ["IN"],
    hint: "India only — paid in INR.",
  },
  {
    value: "crypto",
    label: "Crypto wallet",
    needs: "crypto",
    crossBorder: true,
    hint: "Paid in USDT on the network you choose.",
  },
] as const;

export type CrossBorderRail = (typeof CROSS_BORDER_RAILS)[number]["value"];

/** The networks a crypto payout can be sent on. */
export const CRYPTO_NETWORKS = [
  { value: "trc20", label: "Tron (TRC-20)", asset: "USDT" },
  { value: "erc20", label: "Ethereum (ERC-20)", asset: "USDT" },
  { value: "bep20", label: "BNB Smart Chain (BEP-20)", asset: "USDT" },
  { value: "polygon", label: "Polygon", asset: "USDT" },
] as const;

/**
 * What a receiving address looks like on each network, so a typo is caught
 * before it is saved rather than after an exchange has sent coins to it.
 *
 * These are shape checks, not checksums: a Tron address is base58 and starts
 * with `T`; an EVM address (Ethereum, BNB Smart Chain, Polygon) is `0x` and 40
 * hex characters. A checksum-valid address that is simply the wrong wallet
 * cannot be detected here — only the holder can confirm that.
 */
export const CRYPTO_ADDRESS_RULES: Record<string, { pattern: RegExp; hint: string }> = {
  trc20: {
    pattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    hint: "A Tron address starts with T and is 34 characters.",
  },
  erc20: {
    pattern: /^0x[0-9a-fA-F]{40}$/,
    hint: "An Ethereum address starts with 0x followed by 40 hex characters.",
  },
  bep20: {
    pattern: /^0x[0-9a-fA-F]{40}$/,
    hint: "A BNB Smart Chain address starts with 0x followed by 40 hex characters.",
  },
  polygon: {
    pattern: /^0x[0-9a-fA-F]{40}$/,
    hint: "A Polygon address starts with 0x followed by 40 hex characters.",
  },
};

/** The network spec for a value, or undefined for an unknown network. */
export function cryptoNetwork(value: string) {
  return CRYPTO_NETWORKS.find((n) => n.value === value);
}

/**
 * Whether an address is the right shape for its network. Returns the reason it
 * is not, so the form can say what is wrong instead of "invalid".
 */
export function checkCryptoAddress(network: string, address: string): { ok: true } | { ok: false; reason: string } {
  const trimmed = address.trim();
  if (!trimmed) return { ok: false, reason: "Enter the address." };
  const rule = CRYPTO_ADDRESS_RULES[network];
  if (!rule) return { ok: false, reason: "Choose a network first." };
  if (!rule.pattern.test(trimmed)) return { ok: false, reason: rule.hint };
  return { ok: true };
}

/** The rail definition, or undefined for an unknown value. */
export function crossBorderRail(value: string) {
  return CROSS_BORDER_RAILS.find((r) => r.value === value);
}

/**
 * Whether a rail exists in a country. A rail with no `countries` list is
 * available everywhere; one with a list is available only there. An unknown
 * country is treated as available, because the country list is a restriction on
 * a known rail, not a whitelist of countries.
 */
export function railAvailableForCountry(rail: string, countryCode: string | null | undefined): boolean {
  const spec = crossBorderRail(rail);
  if (!spec) return false;
  const list = (spec as { countries?: readonly string[] }).countries;
  if (!list) return true;
  if (!countryCode) return true;
  return list.includes(countryCode.trim().toUpperCase());
}

/** The rails offered for a given destination country. */
export function railsForCountry(countryCode: string | null | undefined) {
  return CROSS_BORDER_RAILS.filter((r) => railAvailableForCountry(r.value, countryCode));
}

export const SALARY_FREQUENCIES = [
  { value: "weekly", label: "Weekly", months: 0, days: 7 },
  { value: "monthly", label: "Monthly", months: 1, days: 0 },
  { value: "quarterly", label: "Quarterly", months: 3, days: 0 },
  { value: "half_yearly", label: "Half-yearly", months: 6, days: 0 },
  { value: "yearly", label: "Yearly", months: 12, days: 0 },
] as const;

export type SalaryFrequency = (typeof SALARY_FREQUENCIES)[number]["value"];

/**
 * The frequency a new appointment starts on when nothing else is chosen, and
 * the value the settings row is seeded with. Weekly, so the shortest period is
 * the default and a salary starts crediting a week after the appointment.
 */
export const DEFAULT_SALARY_FREQUENCY: SalaryFrequency = "weekly";

/** The label for a frequency value, for a summary line. */
export function frequencyLabel(f: string): string {
  return SALARY_FREQUENCIES.find((x) => x.value === f)?.label ?? f;
}

export function frequencyMonths(f: string): number {
  return SALARY_FREQUENCIES.find((x) => x.value === f)?.months ?? 1;
}

/**
 * Days in one salary period for a day-based frequency (weekly = 7). Returns 0
 * for the month-based frequencies, which are counted in calendar months.
 */
export function frequencyDays(f: string): number {
  return SALARY_FREQUENCIES.find((x) => x.value === f)?.days ?? 0;
}

/** 1 GCC = 2.5 USD (§1.3). */
export function gccToUsd(gcc: number): number {
  return gcc * COIN_USD;
}

/**
 * The per-rail daily ceiling, decided as arithmetic.
 *
 * A cross-border payment is capped per rail per account per rolling 24 hours.
 * This is the one place that decision is made, so the quote and the send cannot
 * disagree about it — and it is pure, so it is tested directly rather than
 * through a database.
 *
 * A `limit` of null or zero means the rail has NO ceiling and nothing is ever
 * refused. That distinction matters: zero is how the console says "remove the
 * ceiling", and reading it as a hard zero would silently block every payment on
 * that rail.
 */
export function limitDecision(
  limit: number | null,
  used: number,
  gccAmount: number,
): { limit: number | null; used: number; remaining: number | null; allowed: boolean } {
  const round4 = (v: number) => Math.round(v * 10000) / 10000;
  if (limit === null || limit <= 0) {
    return { limit: null, used, remaining: null, allowed: true };
  }
  const remaining = round4(Math.max(0, limit - used));
  return { limit, used, remaining, allowed: round4(gccAmount) <= remaining };
}

/**
 * The two cross-border ceilings, combined.
 *
 * A payment must clear BOTH the per-rail ceiling and the account-wide ceiling
 * across every rail. The per-rail one stops a single channel being drained; the
 * account-wide one stops the same money being spread over several rails to get
 * round the per-rail one. Either refusing refuses the payment.
 *
 * Kept here, next to `limitDecision`, so the combination is tested without a
 * database \u2014 the service calls this rather than re-deriving it.
 */
export function combinedLimitDecision(
  rail: { limit: number | null; used: number; remaining: number | null; allowed: boolean },
  account: { limit: number | null; used: number; remaining: number | null; allowed: boolean },
): { allowed: boolean; blockedBy: "rail" | "account" | null } {
  if (!rail.allowed) return { allowed: false, blockedBy: "rail" };
  if (!account.allowed) return { allowed: false, blockedBy: "account" };
  return { allowed: true, blockedBy: null };
}

export function fmtGcc(n: number | null | undefined, digits = 2): string {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v)) return "0.00";
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtUsd(n: number | null | undefined): string {
  return `$${fmtGcc(gccToUsd(Number(n ?? 0)))}`;
}

/** Compact trillions/billions for the analytics panels. */
export function fmtCompact(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  const abs = Math.abs(v);
  if (abs >= 1e12) return `${(v / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(2);
}

export const AGE_BUCKETS = [
  { label: "Under 18", min: 0, max: 17 },
  { label: "18–24", min: 18, max: 24 },
  { label: "25–34", min: 25, max: 34 },
  { label: "35–44", min: 35, max: 44 },
  { label: "45–54", min: 45, max: 54 },
  { label: "55–64", min: 55, max: 64 },
  { label: "65+", min: 65, max: 200 },
];

export const BALANCE_BUCKETS = [
  { label: "0", min: 0, max: 0 },
  { label: "0 – 5,000", min: 0.01, max: 5000 },
  { label: "5,000 – 50,000", min: 5000.01, max: 50000 },
  { label: "50,000 – 100,000", min: 50000.01, max: 100000 },
  { label: "100,000 – 200,000", min: 100000.01, max: 200000 },
  { label: "200,000 – 500,000", min: 200000.01, max: 500000 },
  { label: "500,000 – 1M", min: 500000.01, max: 1000000 },
  { label: "1M – 5M", min: 1000000.01, max: 5000000 },
  { label: "5M – 10M", min: 5000000.01, max: 10000000 },
  { label: "10M – 100M", min: 10000000.01, max: 100000000 },
  { label: "100M – 1T", min: 100000000.01, max: 1000000000000 },
  { label: "1T+", min: 1000000000000.01, max: Number.MAX_SAFE_INTEGER },
];

/**
 * §2.2–2.5 — benefits (living support, plantation, salary, pension) start only
 * after the administrator activates the account. One predicate, used by the
 * server's accrual gate and by the wallet UI, so the two can never disagree.
 */
export function benefitsActive(
  wallet: { activatedAt?: Date | string | null } | null | undefined,
): boolean {
  if (!wallet) return false;
  return Boolean(wallet.activatedAt);
}