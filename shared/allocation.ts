// ────────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — how the scheme's funds are apportioned.
//
// The scheme is planned for 195 countries and 10 billion consumers, with a
// 1-trillion-GCC award fund and a 51% reserve. This module is the arithmetic of
// that plan, in one place, so the admin console and any letter or certificate
// that quotes a share cannot disagree.
//
// It is a PLANNING allocation, not a balance. Nothing here moves money: it says
// what each country's share of the plan is, given the plan's own numbers. The
// current account's real balance is a separate figure, and the page that shows
// both must keep them apart — a country's "share of the plan" is not coin the
// bank is holding for it.
// ────────────────────────────────────────────────────────────────────────────────

/** The plan's own constants. Changing the plan means changing these, once. */
export const SCHEME_PLAN = {
  countries: 195,
  consumers: 10_000_000_000,
  awardFund: 1_000_000_000_000,
  reservePercent: 51,
} as const;

/**
 * The 195 countries, with their planned consumer counts.
 *
 * The counts are the plan's own apportionment and sum to exactly 10 billion —
 * `allocationTotals` asserts that, so a typo in this table fails a test rather
 * than quietly changing every country's share. They are ordered by size, which
 * is also the order the console lists them in.
 *
 * A country's share of any fund is its share of the 10 billion consumers, which
 * is the only apportionment basis the plan states.
 */
export const PLAN_COUNTRIES: { code: string; name: string; consumers: number }[] = [
  { code: "IN", name: "India", consumers: 1_619_000_000 },
  { code: "CN", name: "China", consumers: 1_263_000_000 },
  { code: "US", name: "United States", consumers: 482_000_000 },
  { code: "ID", name: "Indonesia", consumers: 379_000_000 },
  { code: "PK", name: "Pakistan", consumers: 344_000_000 },
  { code: "NG", name: "Nigeria", consumers: 321_000_000 },
  { code: "BR", name: "Brazil", consumers: 298_000_000 },
  { code: "BD", name: "Bangladesh", consumers: 253_000_000 },
  { code: "RU", name: "Russia", consumers: 207_000_000 },
  { code: "MX", name: "Mexico", consumers: 195_000_000 },
  { code: "JP", name: "Japan", consumers: 172_000_000 },
  { code: "ET", name: "Ethiopia", consumers: 172_000_000 },
  { code: "PH", name: "Philippines", consumers: 166_000_000 },
  { code: "EG", name: "Egypt", consumers: 161_000_000 },
  { code: "VN", name: "Vietnam", consumers: 149_000_000 },
  { code: "CD", name: "DR Congo", consumers: 143_000_000 },
  { code: "IR", name: "Iran", consumers: 132_000_000 },
  { code: "TR", name: "Türkiye", consumers: 126_000_000 },
  { code: "DE", name: "Germany", consumers: 115_000_000 },
  { code: "TH", name: "Thailand", consumers: 109_000_000 },
  { code: "GB", name: "United Kingdom", consumers: 103_000_000 },
  { code: "FR", name: "France", consumers: 101_000_000 },
  { code: "TZ", name: "Tanzania", consumers: 98_000_000 },
  { code: "ZA", name: "South Africa", consumers: 92_000_000 },
  { code: "IT", name: "Italy", consumers: 90_000_000 },
  { code: "MM", name: "Myanmar", consumers: 86_000_000 },
  { code: "KE", name: "Kenya", consumers: 83_000_000 },
  { code: "KR", name: "South Korea", consumers: 80_000_000 },
  { code: "CO", name: "Colombia", consumers: 78_000_000 },
  { code: "ES", name: "Spain", consumers: 75_000_000 },
  { code: "UG", name: "Uganda", consumers: 71_000_000 },
  { code: "AR", name: "Argentina", consumers: 69_000_000 },
  { code: "DZ", name: "Algeria", consumers: 67_000_000 },
  { code: "SD", name: "Sudan", consumers: 64_000_000 },
  { code: "UA", name: "Ukraine", consumers: 62_000_000 },
  { code: "IQ", name: "Iraq", consumers: 60_000_000 },
  { code: "AF", name: "Afghanistan", consumers: 57_000_000 },
  { code: "PL", name: "Poland", consumers: 55_000_000 },
  { code: "CA", name: "Canada", consumers: 53_000_000 },
  { code: "MA", name: "Morocco", consumers: 52_000_000 },
  { code: "SA", name: "Saudi Arabia", consumers: 51_000_000 },
  { code: "UZ", name: "Uzbekistan", consumers: 49_000_000 },
  { code: "PE", name: "Peru", consumers: 48_000_000 },
  { code: "AO", name: "Angola", consumers: 47_000_000 },
  { code: "MY", name: "Malaysia", consumers: 46_000_000 },
  { code: "MZ", name: "Mozambique", consumers: 45_000_000 },
  { code: "GH", name: "Ghana", consumers: 44_000_000 },
  { code: "YE", name: "Yemen", consumers: 42_000_000 },
  { code: "NP", name: "Nepal", consumers: 41_000_000 },
  { code: "VE", name: "Venezuela", consumers: 40_000_000 },
  { code: "MG", name: "Madagascar", consumers: 39_000_000 },
  { code: "CM", name: "Cameroon", consumers: 38_000_000 },
  { code: "CI", name: "Côte d'Ivoire", consumers: 37_000_000 },
  { code: "KP", name: "North Korea", consumers: 36_000_000 },
  { code: "AU", name: "Australia", consumers: 34_000_000 },
  { code: "NE", name: "Niger", consumers: 33_000_000 },
  { code: "TW", name: "Taiwan", consumers: 32_000_000 },
  { code: "LK", name: "Sri Lanka", consumers: 31_000_000 },
  { code: "BF", name: "Burkina Faso", consumers: 30_000_000 },
  { code: "ML", name: "Mali", consumers: 29_000_000 },
  { code: "RO", name: "Romania", consumers: 28_000_000 },
  { code: "MW", name: "Malawi", consumers: 26_000_000 },
  { code: "CL", name: "Chile", consumers: 25_000_000 },
  { code: "KZ", name: "Kazakhstan", consumers: 24_000_000 },
  { code: "ZM", name: "Zambia", consumers: 23_000_000 },
  { code: "GT", name: "Guatemala", consumers: 22_000_000 },
  { code: "EC", name: "Ecuador", consumers: 21_000_000 },
  { code: "SY", name: "Syria", consumers: 21_000_000 },
  { code: "NL", name: "Netherlands", consumers: 20_000_000 },
  { code: "SN", name: "Senegal", consumers: 20_000_000 },
  { code: "KH", name: "Cambodia", consumers: 18_000_000 },
  { code: "TD", name: "Chad", consumers: 18_000_000 },
  { code: "SO", name: "Somalia", consumers: 17_000_000 },
  { code: "ZW", name: "Zimbabwe", consumers: 17_000_000 },
  { code: "GN", name: "Guinea", consumers: 16_000_000 },
  { code: "RW", name: "Rwanda", consumers: 16_000_000 },
  { code: "BJ", name: "Benin", consumers: 15_000_000 },
  { code: "BI", name: "Burundi", consumers: 15_000_000 },
  { code: "TN", name: "Tunisia", consumers: 14_000_000 },
  { code: "BO", name: "Bolivia", consumers: 14_000_000 },
  { code: "BE", name: "Belgium", consumers: 13_000_000 },
  { code: "HT", name: "Haiti", consumers: 13_000_000 },
  { code: "CU", name: "Cuba", consumers: 13_000_000 },
  { code: "SS", name: "South Sudan", consumers: 13_000_000 },
  { code: "DO", name: "Dominican Republic", consumers: 13_000_000 },
  { code: "CZ", name: "Czechia", consumers: 11_000_000 },
  { code: "GR", name: "Greece", consumers: 11_000_000 },
  { code: "JO", name: "Jordan", consumers: 11_000_000 },
  { code: "PT", name: "Portugal", consumers: 11_000_000 },
  { code: "AZ", name: "Azerbaijan", consumers: 11_000_000 },
  { code: "SE", name: "Sweden", consumers: 11_000_000 },
  { code: "HU", name: "Hungary", consumers: 10_000_000 },
  { code: "AE", name: "United Arab Emirates", consumers: 10_000_000 },
  { code: "BY", name: "Belarus", consumers: 10_000_000 },
  { code: "TJ", name: "Tajikistan", consumers: 10_000_000 },
  { code: "IL", name: "Israel", consumers: 10_000_000 },
  { code: "AT", name: "Austria", consumers: 10_000_000 },
  { code: "CH", name: "Switzerland", consumers: 9_000_000 },
  { code: "PG", name: "Papua New Guinea", consumers: 9_000_000 },
  { code: "TG", name: "Togo", consumers: 9_000_000 },
  { code: "SL", name: "Sierra Leone", consumers: 9_000_000 },
  { code: "HK", name: "Hong Kong", consumers: 8_000_000 },
  { code: "LA", name: "Laos", consumers: 8_000_000 },
  { code: "PY", name: "Paraguay", consumers: 8_000_000 },
  { code: "BG", name: "Bulgaria", consumers: 8_000_000 },
  { code: "LY", name: "Libya", consumers: 8_000_000 },
  { code: "LB", name: "Lebanon", consumers: 8_000_000 },
  { code: "NI", name: "Nicaragua", consumers: 8_000_000 },
  { code: "KG", name: "Kyrgyzstan", consumers: 8_000_000 },
  { code: "SV", name: "El Salvador", consumers: 7_000_000 },
  { code: "TM", name: "Turkmenistan", consumers: 7_000_000 },
  { code: "SG", name: "Singapore", consumers: 7_000_000 },
  { code: "DK", name: "Denmark", consumers: 7_000_000 },
  { code: "FI", name: "Finland", consumers: 7_000_000 },
  { code: "CG", name: "Congo", consumers: 7_000_000 },
  { code: "SK", name: "Slovakia", consumers: 6_000_000 },
  { code: "NO", name: "Norway", consumers: 6_000_000 },
  { code: "OM", name: "Oman", consumers: 6_000_000 },
  { code: "CR", name: "Costa Rica", consumers: 6_000_000 },
  { code: "LR", name: "Liberia", consumers: 6_000_000 },
  { code: "IE", name: "Ireland", consumers: 6_000_000 },
  { code: "CF", name: "Central African Republic", consumers: 6_000_000 },
  { code: "NZ", name: "New Zealand", consumers: 6_000_000 },
  { code: "MR", name: "Mauritania", consumers: 6_000_000 },
  { code: "PS", name: "Palestine", consumers: 6_000_000 },
  { code: "KW", name: "Kuwait", consumers: 5_000_000 },
  { code: "PA", name: "Panama", consumers: 5_000_000 },
  { code: "HR", name: "Croatia", consumers: 5_000_000 },
  { code: "GE", name: "Georgia", consumers: 5_000_000 },
  { code: "ER", name: "Eritrea", consumers: 5_000_000 },
  { code: "MN", name: "Mongolia", consumers: 3_000_000 },
  { code: "UY", name: "Uruguay", consumers: 3_000_000 },
  { code: "BA", name: "Bosnia and Herzegovina", consumers: 3_000_000 },
  { code: "AM", name: "Armenia", consumers: 3_000_000 },
  { code: "JM", name: "Jamaica", consumers: 3_000_000 },
  { code: "QA", name: "Qatar", consumers: 3_000_000 },
  { code: "AL", name: "Albania", consumers: 3_000_000 },
  { code: "LT", name: "Lithuania", consumers: 3_000_000 },
  { code: "MD", name: "Moldova", consumers: 3_000_000 },
  { code: "NA", name: "Namibia", consumers: 3_000_000 },
  { code: "GM", name: "Gambia", consumers: 3_000_000 },
  { code: "BW", name: "Botswana", consumers: 3_000_000 },
  { code: "GA", name: "Gabon", consumers: 2_000_000 },
  { code: "LS", name: "Lesotho", consumers: 2_000_000 },
  { code: "MK", name: "North Macedonia", consumers: 2_000_000 },
  { code: "SI", name: "Slovenia", consumers: 2_000_000 },
  { code: "GW", name: "Guinea-Bissau", consumers: 2_000_000 },
  { code: "LV", name: "Latvia", consumers: 2_000_000 },
  { code: "BH", name: "Bahrain", consumers: 2_000_000 },
  { code: "GQ", name: "Equatorial Guinea", consumers: 2_000_000 },
  { code: "XK", name: "Kosovo", consumers: 2_000_000 },
  { code: "TT", name: "Trinidad and Tobago", consumers: 1_000_000 },
  { code: "EE", name: "Estonia", consumers: 1_000_000 },
  { code: "TL", name: "Timor-Leste", consumers: 1_000_000 },
  { code: "MU", name: "Mauritius", consumers: 1_000_000 },
  { code: "CY", name: "Cyprus", consumers: 1_000_000 },
  { code: "SZ", name: "Eswatini", consumers: 1_000_000 },
  { code: "DJ", name: "Djibouti", consumers: 1_000_000 },
  { code: "FJ", name: "Fiji", consumers: 1_000_000 },
  { code: "RE", name: "Réunion", consumers: 1_000_000 },
  { code: "KM", name: "Comoros", consumers: 1_000_000 },
  { code: "GY", name: "Guyana", consumers: 1_000_000 },
  { code: "BT", name: "Bhutan", consumers: 1_000_000 },
  { code: "SB", name: "Solomon Islands", consumers: 1_000_000 },
  { code: "MO", name: "Macao", consumers: 1_000_000 },
  { code: "ME", name: "Montenegro", consumers: 1_000_000 },
  { code: "LU", name: "Luxembourg", consumers: 1_000_000 },
  { code: "SR", name: "Suriname", consumers: 1_000_000 },
  { code: "CV", name: "Cabo Verde", consumers: 1_000_000 },
  { code: "MT", name: "Malta", consumers: 1_000_000 },
  { code: "BN", name: "Brunei", consumers: 1_000_000 },
  { code: "BZ", name: "Belize", consumers: 1_000_000 },
  { code: "BS", name: "Bahamas", consumers: 1_000_000 },
  { code: "MV", name: "Maldives", consumers: 1_000_000 },
  { code: "IS", name: "Iceland", consumers: 1_000_000 },
  { code: "VU", name: "Vanuatu", consumers: 1_000_000 },
  { code: "BB", name: "Barbados", consumers: 1_000_000 },
  { code: "ST", name: "São Tomé and Príncipe", consumers: 1_000_000 },
  { code: "WS", name: "Samoa", consumers: 1_000_000 },
  { code: "LC", name: "Saint Lucia", consumers: 1_000_000 },
  { code: "KI", name: "Kiribati", consumers: 1_000_000 },
  { code: "SC", name: "Seychelles", consumers: 1_000_000 },
  { code: "GD", name: "Grenada", consumers: 1_000_000 },
  { code: "TO", name: "Tonga", consumers: 1_000_000 },
  { code: "VC", name: "Saint Vincent and the Grenadines", consumers: 1_000_000 },
  { code: "AG", name: "Antigua and Barbuda", consumers: 1_000_000 },
  { code: "AD", name: "Andorra", consumers: 1_000_000 },
  { code: "DM", name: "Dominica", consumers: 1_000_000 },
  { code: "KN", name: "Saint Kitts and Nevis", consumers: 1_000_000 },
  { code: "MH", name: "Marshall Islands", consumers: 1_000_000 },
  { code: "FM", name: "Micronesia", consumers: 1_000_000 },
  { code: "PW", name: "Palau", consumers: 1_000_000 },
  { code: "NR", name: "Nauru", consumers: 1_000_000 },
  { code: "TV", name: "Tuvalu", consumers: 1_000_000 },
  { code: "EH", name: "Western Sahara", consumers: 1_000_000 },
];

/** The plan's totals, and whether the country table actually adds up. */
export function allocationTotals() {
  const consumers = PLAN_COUNTRIES.reduce((sum, c) => sum + c.consumers, 0);
  return {
    countries: PLAN_COUNTRIES.length,
    consumers,
    matchesPlan:
      PLAN_COUNTRIES.length === SCHEME_PLAN.countries && consumers === SCHEME_PLAN.consumers,
  };
}

/**
 * A country's share of a fund, by its share of the 10 billion consumers.
 *
 * Rounded to whole GCC: a share expressed to four decimals of a trillion is
 * noise, and rounding here keeps the table readable. The rounding is per row, so
 * the column will not add to the fund exactly — `allocationTotals` is what
 * asserts the plan's own totals, not the sum of rounded shares.
 */
export function countryShare(consumers: number, fund: number): number {
  if (!(SCHEME_PLAN.consumers > 0)) return 0;
  return Math.round((consumers / SCHEME_PLAN.consumers) * fund);
}

/** The award fund's share for one country. */
export function countryAwardShare(consumers: number): number {
  return countryShare(consumers, SCHEME_PLAN.awardFund);
}

/** The reserve: 51% of the award fund, held back before any country is paid. */
export function reserveOf(fund: number): number {
  return Math.round((fund * SCHEME_PLAN.reservePercent) / 100);
}

/** What is left to apportion once the reserve is set aside. */
export function distributableOf(fund: number): number {
  return fund - reserveOf(fund);
}

/**
 * A country's name from the plan's own table, or the code itself if the plan
 * does not list it. Used where a record carries a country code that the plan
 * may not know (a code typed before the plan existed, or a typo).
 */
export function planCountryName(code: string): string {
  const upper = code.trim().toUpperCase();
  return PLAN_COUNTRIES.find((c) => c.code === upper)?.name ?? upper;
}

/** One row of the incomplete-records-by-country breakdown. */
export type CountryIncomplete = {
  /** ISO code, or "??" for a record whose country was never captured. */
  code: string;
  name: string;
  /** How many accounts in this country are short of at least one field. */
  accounts: number;
  /** How many field gaps those accounts add up to (one account can owe several). */
  missingFields: number;
  /** The country's planned consumers, from the plan's table (0 if unlisted). */
  consumers: number;
  /** The country's planned award share, from the plan's table (0 if unlisted). */
  awardShare: number;
};

/**
 * Group incomplete registration records by country.
 *
 * This is the join between the two halves of the console: the register (who is
 * short of what) and the plan (how many consumers each country is planned for).
 * It is a pure function so the grouping is testable without a database, and so
 * the page and any future export cannot group differently.
 *
 * A record with no country code is grouped under "??" rather than dropped — an
 * account whose country was never captured is exactly the kind of record this
 * view exists to surface, and silently omitting it would understate the total.
 *
 * Sorted by how many accounts are incomplete, most first, then by name, so the
 * countries that need attention are at the top.
 */
export function incompleteByCountry(
  rows: { countryCode?: string | null; missing: string[] }[],
): CountryIncomplete[] {
  const groups = new Map<string, { accounts: number; missingFields: number }>();

  for (const r of rows) {
    const code = (r.countryCode ?? "").trim().toUpperCase() || "??";
    const g = groups.get(code) ?? { accounts: 0, missingFields: 0 };
    g.accounts += 1;
    g.missingFields += r.missing.length;
    groups.set(code, g);
  }

  return [...groups.entries()]
    .map(([code, g]) => {
      const planned = PLAN_COUNTRIES.find((c) => c.code === code);
      return {
        code,
        name: code === "??" ? "Country not recorded" : planCountryName(code),
        accounts: g.accounts,
        missingFields: g.missingFields,
        consumers: planned?.consumers ?? 0,
        awardShare: planned ? countryAwardShare(planned.consumers) : 0,
      };
    })
    .sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name));
}

/** The whole table, ready to render: each country's consumers, share and award. */
export function countryAllocations() {
  return PLAN_COUNTRIES.map((c) => ({
    ...c,
    sharePercent: (c.consumers / SCHEME_PLAN.consumers) * 100,
    awardShare: countryAwardShare(c.consumers),
  }));
}
