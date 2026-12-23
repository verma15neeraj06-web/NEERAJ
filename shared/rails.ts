// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the world's payment rails, in one catalogue.
//
// The bank and the wallet are meant to reach every channel that exists in world
// financial services. This module is the ONE list of those channels: the wires,
// the instant schemes, the card networks, the wallets, the mobile-money
// operators, the remittance houses, the crypto networks and the open-banking
// rails. The admin console, the consumer's deposit page and any future statement
// all read it, so they cannot disagree about what the bank can reach.
//
// ── What this catalogue is, and what it is NOT ──────────────────────────────
//
// It is a REGISTRY: for each rail, what it is, where it operates, what it
// settles in, how fast, and which details the bank must hold to use it.
//
// It is NOT a claim that the bank is connected to any of them. Connecting to
// SWIFT, SEPA, Fedwire, UPI or M-Pesa is a legal and commercial act — a
// membership, a licence, a sponsor bank, an agreement with the network — and no
// amount of code creates one. So every rail carries a STATUS that a person sets,
// and the app refuses to call a rail live until the details that rail requires
// are actually recorded. A registry that showed 70 green ticks because the code
// shipped would be a lie told to every consumer who read it.
//
// The three states, and what each one means:
//
//   not_connected — nothing is set up. The bank cannot use this rail.
//   configured    — the details are recorded, but the agreement is not in place
//                   or has not been tested. Money does not move on this alone.
//   live          — the bank holds an active agreement with the network AND the
//                   details it issued are recorded. Only a person can set this,
//                   and only with the required details present.
//
// ── Why the list is hand-kept and not fetched ───────────────────────────────
//
// There is no API that enumerates the world's payment rails. This is a curated
// list of real, named networks, each of which a person can verify. A rail that
// is not here is not refused — it is simply not yet catalogued, and the console
// says so rather than pretending the list is complete.
// ─────────────────────────────────────────────────────────────────────────────

/** The kinds of rail, grouped the way a treasury team thinks about them. */
export const RAIL_KINDS = [
  {
    value: "wire",
    label: "Wire and high-value",
    blurb: "Same-day or next-day settlement between banks, usually for larger amounts.",
  },
  {
    value: "instant",
    label: "Instant payment schemes",
    blurb: "Account-to-account credit in seconds, run by a national or regional scheme.",
  },
  {
    value: "ach",
    label: "Batch clearing",
    blurb: "Bulk, low-value clearing on a daily cycle.",
  },
  {
    value: "card",
    label: "Card networks",
    blurb: "Card-not-present and card-present acceptance through an acquirer.",
  },
  {
    value: "wallet",
    label: "Digital wallets",
    blurb: "Consumer wallets and super-apps that hold a balance of their own.",
  },
  {
    value: "mobile_money",
    label: "Mobile money",
    blurb: "Value held against a phone number, settled by a mobile operator.",
  },
  {
    value: "remittance",
    label: "Remittance and transfer houses",
    blurb: "Cross-border payout through a licensed money-transfer operator.",
  },
  {
    value: "crypto",
    label: "Crypto and stablecoin networks",
    blurb: "On-chain settlement, addressed by a wallet address.",
  },
  {
    value: "open_banking",
    label: "Open banking",
    blurb: "Account-to-account payment initiated through a licensed third party.",
  },
  {
    value: "voucher",
    label: "Cash and voucher",
    blurb: "A reference a person pays in cash at an agent or a bank branch.",
  },
] as const;

export type RailKind = (typeof RAIL_KINDS)[number]["value"];

/**
 * The details a rail can require.
 *
 * `secret` marks a value the bank must never show back in full — an API key, a
 * signing secret. The console masks those once saved.
 */
export const RAIL_FIELDS = {
  bic: { label: "SWIFT / BIC", hint: "The bank's 8- or 11-character BIC.", secret: false },
  iban: { label: "IBAN", hint: "The account's IBAN, as the bank issued it.", secret: false },
  accountNumber: { label: "Account number", hint: "The account number at the receiving bank.", secret: false },
  bankName: { label: "Bank name", hint: "The receiving bank, as it appears on a wire.", secret: false },
  sortCode: { label: "Sort code", hint: "Six digits, e.g. 12-34-56.", secret: false },
  routingNumber: { label: "Routing number", hint: "Nine digits (US ABA).", secret: false },
  ifsc: { label: "IFSC", hint: "Eleven characters, e.g. SBIN0001234.", secret: false },
  branchCode: { label: "Branch code", hint: "The branch identifier the scheme uses.", secret: false },
  clabe: { label: "CLABE", hint: "Eighteen digits (Mexico).", secret: false },
  bsb: { label: "BSB", hint: "Six digits (Australia).", secret: false },
  vpa: { label: "UPI ID", hint: "A virtual payment address, e.g. name@bank.", secret: false },
  phoneNumber: { label: "Registered number", hint: "The number the wallet or mobile-money account is held against.", secret: false },
  shortCode: { label: "Short code", hint: "The operator's paybill or till number.", secret: false },
  merchantId: { label: "Merchant ID", hint: "The identifier the network or acquirer issued.", secret: false },
  pspAccountId: { label: "PSP account ID", hint: "The account identifier at the payment provider.", secret: false },
  apiKey: { label: "API key", hint: "The key the provider issued. Stored masked.", secret: true },
  secretKey: { label: "Secret key", hint: "The signing secret. Stored masked.", secret: true },
  webhookSecret: { label: "Webhook secret", hint: "Used to verify the provider's callbacks. Stored masked.", secret: true },
  walletAddress: { label: "Wallet address", hint: "The receiving address on this network.", secret: false },
  network: { label: "Network", hint: "The chain or network the address is on.", secret: false },
  agreementRef: { label: "Agreement reference", hint: "The bank's own reference for the network agreement.", secret: false },
} as const;

export type RailFieldKey = keyof typeof RAIL_FIELDS;

/** One rail in the catalogue. */
export type Rail = {
  /** Stable key, e.g. `sepa_instant`. Never changes once published. */
  id: string;
  label: string;
  kind: RailKind;
  /** ISO 3166 alpha-2 codes, or `GLOBAL`. */
  regions: string[];
  /** ISO 4217 codes the rail settles in, or `*` for any. */
  currencies: string[];
  /** How fast the network itself says the money lands. */
  settlement: string;
  /** The details the bank must hold before this rail can be live. */
  requires: RailFieldKey[];
  /** What the bank must hold commercially, in one line. */
  agreement: string;
};

/**
 * The catalogue.
 *
 * Every entry is a real, named network. `requires` is the minimum the bank must
 * record before the rail can be marked live — it is deliberately short, because
 * a long form nobody fills in is worse than a short one that is true.
 */
export const RAILS: Rail[] = [
  // ── Wire and high-value ───────────────────────────────────────────────────
  {
    id: "swift_gpi",
    label: "SWIFT gpi (MT103 / ISO 20022)",
    kind: "wire",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Same day to 2 business days",
    requires: ["bic", "accountNumber", "bankName"],
    agreement: "SWIFT membership through a member bank, or a correspondent relationship.",
  },
  {
    id: "swift_mt202",
    label: "SWIFT MT202 (bank-to-bank cover)",
    kind: "wire",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Same day to 2 business days",
    requires: ["bic", "accountNumber"],
    agreement: "SWIFT membership and a correspondent bank for cover payments.",
  },
  {
    id: "target2",
    label: "TARGET2 / T2 (euro high-value)",
    kind: "wire",
    regions: ["EU"],
    currencies: ["EUR"],
    settlement: "Same day, real time",
    requires: ["bic", "iban"],
    agreement: "Participation in T2 directly, or through a participating bank.",
  },
  {
    id: "chaps",
    label: "CHAPS (UK high-value)",
    kind: "wire",
    regions: ["GB"],
    currencies: ["GBP"],
    settlement: "Same day, real time",
    requires: ["sortCode", "accountNumber"],
    agreement: "CHAPS membership through a direct participant.",
  },
  {
    id: "fedwire",
    label: "Fedwire Funds Service (US high-value)",
    kind: "wire",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "Same day, real time",
    requires: ["routingNumber", "accountNumber"],
    agreement: "A Federal Reserve account, or a sponsor bank that has one.",
  },
  {
    id: "cnaps",
    label: "CNAPS / HVPS (China high-value)",
    kind: "wire",
    regions: ["CN"],
    currencies: ["CNY"],
    settlement: "Same day",
    requires: ["bankName", "accountNumber"],
    agreement: "A clearing account with a CNAPS direct participant.",
  },
  {
    id: "zengin",
    label: "Zengin (Japan domestic wire)",
    kind: "wire",
    regions: ["JP"],
    currencies: ["JPY"],
    settlement: "Same day to next day",
    requires: ["branchCode", "accountNumber"],
    agreement: "A Zengin clearing account through a Japanese bank.",
  },
  {
    id: "sic_ch",
    label: "SIC (Swiss Interbank Clearing)",
    kind: "wire",
    regions: ["CH", "LI"],
    currencies: ["CHF"],
    settlement: "Same day, real time",
    requires: ["bic", "iban"],
    agreement: "Direct or indirect SIC participation through a Swiss bank.",
  },
  {
    id: "lynx_ca",
    label: "Lynx (Canada high-value)",
    kind: "wire",
    regions: ["CA"],
    currencies: ["CAD"],
    settlement: "Same day, real time",
    requires: ["bic", "accountNumber"],
    agreement: "Payments Canada Lynx participation through a direct clearer.",
  },
  {
    id: "rits_au",
    label: "RITS (Australia high-value RTGS)",
    kind: "wire",
    regions: ["AU"],
    currencies: ["AUD"],
    settlement: "Same day, real time",
    requires: ["bsb", "accountNumber"],
    agreement: "RBA Reserve Bank Information and Transfer System access.",
  },
  {
    id: "meps_sg",
    label: "MEPS+ (Singapore high-value RTGS)",
    kind: "wire",
    regions: ["SG"],
    currencies: ["SGD"],
    settlement: "Same day, real time",
    requires: ["bic", "accountNumber"],
    agreement: "MAS Electronic Payment System participation.",
  },
  {
    id: "chats_hk",
    label: "CHATS (Hong Kong RTGS)",
    kind: "wire",
    regions: ["HK"],
    currencies: ["HKD", "USD", "EUR", "CNY"],
    settlement: "Same day, real time",
    requires: ["bic", "accountNumber"],
    agreement: "HKICL CHATS clearing participation through a Hong Kong bank.",
  },
  {
    id: "samos_za",
    label: "SAMOS (South Africa RTGS)",
    kind: "wire",
    regions: ["ZA"],
    currencies: ["ZAR"],
    settlement: "Same day, real time",
    requires: ["bic", "accountNumber"],
    agreement: "South African Reserve Bank SAMOS settlement membership.",
  },

  // ── Instant payment schemes ───────────────────────────────────────────────
  {
    id: "sepa_instant",
    label: "SEPA Instant Credit Transfer (SCT Inst)",
    kind: "instant",
    regions: ["EU"],
    currencies: ["EUR"],
    settlement: "Under 10 seconds",
    requires: ["iban", "bic"],
    agreement: "SEPA scheme adherence through a participating bank.",
  },
  {
    id: "fps_uk",
    label: "Faster Payments (UK)",
    kind: "instant",
    regions: ["GB"],
    currencies: ["GBP"],
    settlement: "Seconds",
    requires: ["sortCode", "accountNumber"],
    agreement: "Faster Payments membership through a direct participant.",
  },
  {
    id: "fednow",
    label: "FedNow (US instant)",
    kind: "instant",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "Seconds, around the clock",
    requires: ["routingNumber", "accountNumber"],
    agreement: "FedNow participation through a service provider or a bank.",
  },
  {
    id: "rtp_us",
    label: "RTP (The Clearing House, US)",
    kind: "instant",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "Seconds, around the clock",
    requires: ["routingNumber", "accountNumber"],
    agreement: "RTP participation through a participating bank.",
  },
  {
    id: "upi",
    label: "UPI (India)",
    kind: "instant",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Seconds, around the clock",
    requires: ["vpa", "merchantId"],
    agreement: "A PSP agreement with NPCI through a member bank.",
  },
  {
    id: "upi_global",
    label: "UPI International / Global (NPCI)",
    kind: "instant",
    regions: ["IN", "SG", "AE", "FR", "LK", "MU", "NP", "BT", "GLOBAL"],
    currencies: ["INR", "SGD", "AED", "EUR", "LKR", "MUR", "NPR"],
    settlement: "Seconds, around the clock",
    requires: ["vpa", "merchantId"],
    agreement: "NPCI International (NIPL) cross-border UPI acceptance agreement.",
  },
  {
    id: "imps",
    label: "IMPS (India)",
    kind: "instant",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Seconds, around the clock",
    requires: ["ifsc", "accountNumber"],
    agreement: "NPCI membership through a member bank.",
  },
  {
    id: "pix",
    label: "Pix (Brazil)",
    kind: "instant",
    regions: ["BR"],
    currencies: ["BRL"],
    settlement: "Seconds, around the clock",
    requires: ["merchantId", "apiKey"],
    agreement: "A Pix key and a participant agreement with the Banco Central do Brasil.",
  },
  {
    id: "spei",
    label: "SPEI (Mexico)",
    kind: "instant",
    regions: ["MX"],
    currencies: ["MXN"],
    settlement: "Seconds, around the clock",
    requires: ["clabe"],
    agreement: "A SPEI participant agreement through a Mexican bank.",
  },
  {
    id: "interac",
    label: "Interac e-Transfer (Canada)",
    kind: "instant",
    regions: ["CA"],
    currencies: ["CAD"],
    settlement: "Minutes",
    requires: ["merchantId", "apiKey"],
    agreement: "An Interac e-Transfer settlement agreement through a Canadian bank.",
  },
  {
    id: "paynow_sg",
    label: "PayNow (Singapore)",
    kind: "instant",
    regions: ["SG"],
    currencies: ["SGD"],
    settlement: "Seconds",
    requires: ["merchantId"],
    agreement: "FAST and PayNow participation through a Singapore bank.",
  },
  {
    id: "duitnow",
    label: "DuitNow (Malaysia)",
    kind: "instant",
    regions: ["MY"],
    currencies: ["MYR"],
    settlement: "Seconds",
    requires: ["merchantId"],
    agreement: "A DuitNow participation agreement through a Malaysian bank.",
  },
  {
    id: "promptpay",
    label: "PromptPay (Thailand)",
    kind: "instant",
    regions: ["TH"],
    currencies: ["THB"],
    settlement: "Seconds",
    requires: ["merchantId"],
    agreement: "PromptPay participation through a Thai bank.",
  },
  {
    id: "fps_hk",
    label: "FPS (Hong Kong)",
    kind: "instant",
    regions: ["HK"],
    currencies: ["HKD"],
    settlement: "Seconds",
    requires: ["merchantId"],
    agreement: "FPS participation through a Hong Kong bank.",
  },
  {
    id: "kftc",
    label: "KFTC / HOFINET (South Korea)",
    kind: "instant",
    regions: ["KR"],
    currencies: ["KRW"],
    settlement: "Seconds to same day",
    requires: ["bankName", "accountNumber"],
    agreement: "KFTC membership through a Korean bank.",
  },
  {
    id: "npp_au",
    label: "NPP / PayID (Australia)",
    kind: "instant",
    regions: ["AU"],
    currencies: ["AUD"],
    settlement: "Seconds, around the clock",
    requires: ["bsb", "accountNumber"],
    agreement: "NPP participation through an Australian bank.",
  },
  {
    id: "instapay",
    label: "InstaPay (Egypt)",
    kind: "instant",
    regions: ["EG"],
    currencies: ["EGP"],
    settlement: "Seconds",
    requires: ["merchantId"],
    agreement: "InstaPay participation through an Egyptian bank.",
  },
  {
    id: "sadad",
    label: "SADAD (Saudi Arabia)",
    kind: "instant",
    regions: ["SA"],
    currencies: ["SAR"],
    settlement: "Same day",
    requires: ["merchantId"],
    agreement: "A SADAD biller agreement through a Saudi bank.",
  },
  {
    id: "aani_ae",
    label: "Aani (UAE instant)",
    kind: "instant",
    regions: ["AE"],
    currencies: ["AED"],
    settlement: "Seconds, around the clock",
    requires: ["iban", "merchantId"],
    agreement: "Al Etihad Payments Aani instant participation.",
  },
  {
    id: "bi_fast",
    label: "BI-FAST (Indonesia instant)",
    kind: "instant",
    regions: ["ID"],
    currencies: ["IDR"],
    settlement: "Seconds, around the clock",
    requires: ["bankName", "accountNumber"],
    agreement: "Bank Indonesia BI-FAST participation.",
  },
  {
    id: "instapay_ph",
    label: "InstaPay (Philippines instant)",
    kind: "instant",
    regions: ["PH"],
    currencies: ["PHP"],
    settlement: "Seconds, around the clock",
    requires: ["bankName", "accountNumber"],
    agreement: "BancNet InstaPay participant bank connection.",
  },
  {
    id: "napas_vn",
    label: "NAPAS 24/7 (Vietnam instant)",
    kind: "instant",
    regions: ["VN"],
    currencies: ["VND"],
    settlement: "Seconds, around the clock",
    requires: ["bankName", "accountNumber"],
    agreement: "NAPAS 24/7 fast-transfer participation.",
  },
  {
    id: "raast_pk",
    label: "Raast (Pakistan instant)",
    kind: "instant",
    regions: ["PK"],
    currencies: ["PKR"],
    settlement: "Seconds, around the clock",
    requires: ["iban", "merchantId"],
    agreement: "State Bank of Pakistan Raast participant access.",
  },
  {
    id: "nip_ng",
    label: "NIP / NIBSS Instant Payment (Nigeria)",
    kind: "instant",
    regions: ["NG"],
    currencies: ["NGN"],
    settlement: "Seconds, around the clock",
    requires: ["bankName", "accountNumber"],
    agreement: "NIBSS Instant Payment participant integration.",
  },
  {
    id: "payshap_za",
    label: "PayShap (South Africa instant)",
    kind: "instant",
    regions: ["ZA"],
    currencies: ["ZAR"],
    settlement: "Seconds, around the clock",
    requires: ["merchantId", "accountNumber"],
    agreement: "BankservAfrica PayShap real-time clearing agreement.",
  },
  {
    id: "sinpe_cr",
    label: "SINPE Móvil (Costa Rica instant)",
    kind: "instant",
    regions: ["CR"],
    currencies: ["CRC"],
    settlement: "Seconds",
    requires: ["iban", "phoneNumber"],
    agreement: "BCCR SINPE participant integration.",
  },

  // ── Batch clearing ────────────────────────────────────────────────────────
  {
    id: "sepa_ct",
    label: "SEPA Credit Transfer (SCT)",
    kind: "ach",
    regions: ["EU"],
    currencies: ["EUR"],
    settlement: "Same day to next business day",
    requires: ["iban", "bic"],
    agreement: "SEPA scheme adherence through a participating bank.",
  },
  {
    id: "sepa_dd",
    label: "SEPA Direct Debit (SDD)",
    kind: "ach",
    regions: ["EU"],
    currencies: ["EUR"],
    settlement: "1 to 2 business days",
    requires: ["iban", "merchantId"],
    agreement: "A creditor identifier issued by a SEPA scheme participant.",
  },
  {
    id: "ach_us",
    label: "ACH (US, NACHA)",
    kind: "ach",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "1 to 3 business days",
    requires: ["routingNumber", "accountNumber"],
    agreement: "NACHA membership through an originating depository institution.",
  },
  {
    id: "bacs",
    label: "BACS (UK)",
    kind: "ach",
    regions: ["GB"],
    currencies: ["GBP"],
    settlement: "3 business days",
    requires: ["sortCode", "accountNumber"],
    agreement: "BACS membership through a service user number (SUN) sponsor.",
  },
  {
    id: "neft",
    label: "NEFT (India)",
    kind: "ach",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Same day, in half-hourly batches",
    requires: ["ifsc", "accountNumber"],
    agreement: "RBI authorisation through a member bank.",
  },
  {
    id: "rtgs_in",
    label: "RTGS (India high-value)",
    kind: "ach",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Same day, real time",
    requires: ["ifsc", "accountNumber"],
    agreement: "RTGS membership through a member bank.",
  },
  {
    id: "eft_ca",
    label: "EFT / AFT (Canada)",
    kind: "ach",
    regions: ["CA"],
    currencies: ["CAD"],
    settlement: "1 to 2 business days",
    requires: ["branchCode", "accountNumber"],
    agreement: "Payments Canada membership through a financial institution.",
  },
  {
    id: "becs_au",
    label: "BECS / Direct Entry (Australia)",
    kind: "ach",
    regions: ["AU"],
    currencies: ["AUD"],
    settlement: "1 to 2 business days",
    requires: ["bsb", "accountNumber"],
    agreement: "AusPayNet BECS clearing through an Australian sponsor bank.",
  },

  // ── Card networks ─────────────────────────────────────────────────────────
  {
    id: "visa",
    label: "Visa",
    kind: "card",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An acquiring agreement with a Visa acquirer.",
  },
  {
    id: "mastercard",
    label: "Mastercard",
    kind: "card",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An acquiring agreement with a Mastercard acquirer.",
  },
  {
    id: "amex",
    label: "American Express",
    kind: "card",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "2 to 3 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A direct Amex merchant agreement, or an acquirer that holds one.",
  },
  {
    id: "unionpay",
    label: "UnionPay",
    kind: "card",
    regions: ["CN", "HK", "MO", "SG", "GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A UnionPay acquirer agreement.",
  },
  {
    id: "rupay",
    label: "RuPay",
    kind: "card",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An NPCI acquirer agreement.",
  },
  {
    id: "jcb",
    label: "JCB",
    kind: "card",
    regions: ["JP", "GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A JCB acquirer agreement.",
  },
  {
    id: "discover",
    label: "Discover",
    kind: "card",
    regions: ["US", "GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Discover acquirer agreement.",
  },
  {
    id: "mada",
    label: "mada (Saudi Arabia)",
    kind: "card",
    regions: ["SA"],
    currencies: ["SAR"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A mada acquirer agreement through a Saudi bank.",
  },
  {
    id: "knet",
    label: "KNET (Kuwait)",
    kind: "card",
    regions: ["KW"],
    currencies: ["KWD"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A KNET acquirer agreement through a Kuwaiti bank.",
  },
  {
    id: "troy",
    label: "Troy (Turkey)",
    kind: "card",
    regions: ["TR"],
    currencies: ["TRY"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Troy acquirer agreement through a Turkish bank.",
  },
  {
    id: "diners_club",
    label: "Diners Club International",
    kind: "card",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Diners Club International / Discover Global Network acquirer agreement.",
  },
  {
    id: "elo",
    label: "Elo (Brazil)",
    kind: "card",
    regions: ["BR", "GLOBAL"],
    currencies: ["BRL", "USD"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An Elo card scheme acquiring agreement.",
  },
  {
    id: "cartes_bancaires",
    label: "Cartes Bancaires (CB, France)",
    kind: "card",
    regions: ["FR", "EU"],
    currencies: ["EUR"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Groupement des Cartes Bancaires acquiring contract.",
  },
  {
    id: "girocard",
    label: "girocard (Germany)",
    kind: "card",
    regions: ["DE", "EU"],
    currencies: ["EUR"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Deutsche Kreditwirtschaft girocard acquiring contract.",
  },
  {
    id: "interac_card",
    label: "Interac Debit (Canada)",
    kind: "card",
    regions: ["CA"],
    currencies: ["CAD"],
    settlement: "1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "An Interac Corp card acquirer agreement.",
  },
  {
    id: "eftpos_au",
    label: "eftpos (Australia)",
    kind: "card",
    regions: ["AU"],
    currencies: ["AUD"],
    settlement: "1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "An Australian Payments Plus eftpos acquiring contract.",
  },
  {
    id: "verve",
    label: "Verve (Africa)",
    kind: "card",
    regions: ["NG", "KE", "GH", "UG", "TZ", "GLOBAL"],
    currencies: ["NGN", "KES", "GHS", "USD"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Verve International / Interswitch card acquirer agreement.",
  },
  {
    id: "mir",
    label: "Mir (NSPK)",
    kind: "card",
    regions: ["RU", "BY", "AM", "KZ", "VN"],
    currencies: ["RUB"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An NSPK Mir acquirer agreement.",
  },
  {
    id: "hipercard",
    label: "Hipercard (Brazil)",
    kind: "card",
    regions: ["BR"],
    currencies: ["BRL"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A Hipercard acquiring agreement through a Brazilian acquirer.",
  },
  {
    id: "naps_qa",
    label: "NAPS / Himyan (Qatar)",
    kind: "card",
    regions: ["QA"],
    currencies: ["QAR"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "Qatar Central Bank NAPS / Himyan acquiring agreement.",
  },
  {
    id: "benefit_bh",
    label: "BENEFIT (Bahrain)",
    kind: "card",
    regions: ["BH"],
    currencies: ["BHD"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "A BENEFIT gateway and card acquiring agreement.",
  },
  {
    id: "jaywan_ae",
    label: "Jaywan / UAESWITCH (UAE)",
    kind: "card",
    regions: ["AE"],
    currencies: ["AED"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "Al Etihad Payments Jaywan domestic card scheme acquiring contract.",
  },

  // ── Digital wallets ───────────────────────────────────────────────────────
  {
    id: "paypal",
    label: "PayPal",
    kind: "wallet",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "A PayPal business account with the REST app credentials.",
  },
  {
    id: "alipay",
    label: "Alipay",
    kind: "wallet",
    regions: ["CN", "HK", "SG", "MY"],
    currencies: ["CNY", "HKD", "SGD", "MYR"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "An Alipay Cross-border merchant agreement.",
  },
  {
    id: "wechat_pay",
    label: "WeChat Pay",
    kind: "wallet",
    regions: ["CN", "HK"],
    currencies: ["CNY", "HKD"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "A WeChat Pay merchant agreement.",
  },
  {
    id: "paytm",
    label: "Paytm",
    kind: "wallet",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Paytm merchant agreement.",
  },
  {
    id: "phonepe",
    label: "PhonePe",
    kind: "wallet",
    regions: ["IN"],
    currencies: ["INR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A PhonePe merchant agreement.",
  },
  {
    id: "google_pay",
    label: "Google Pay",
    kind: "wallet",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A Google Pay merchant profile through an acquirer.",
  },
  {
    id: "apple_pay",
    label: "Apple Pay",
    kind: "wallet",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["merchantId", "apiKey"],
    agreement: "An Apple Pay merchant identifier and a payment-processing certificate.",
  },
  {
    id: "kakao_pay",
    label: "KakaoPay",
    kind: "wallet",
    regions: ["KR"],
    currencies: ["KRW"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A KakaoPay merchant agreement.",
  },
  {
    id: "naver_pay",
    label: "Naver Pay",
    kind: "wallet",
    regions: ["KR"],
    currencies: ["KRW"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Naver Pay merchant agreement.",
  },
  {
    id: "line_pay",
    label: "LINE Pay",
    kind: "wallet",
    regions: ["JP", "TW", "TH"],
    currencies: ["JPY", "TWD", "THB"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A LINE Pay merchant agreement.",
  },
  {
    id: "paypay",
    label: "PayPay",
    kind: "wallet",
    regions: ["JP"],
    currencies: ["JPY"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A PayPay merchant agreement.",
  },
  {
    id: "grabpay",
    label: "GrabPay",
    kind: "wallet",
    regions: ["SG", "MY", "ID", "PH", "TH", "VN"],
    currencies: ["SGD", "MYR", "IDR", "PHP", "THB", "VND"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A GrabPay merchant agreement.",
  },
  {
    id: "gcash",
    label: "GCash",
    kind: "wallet",
    regions: ["PH"],
    currencies: ["PHP"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A GCash merchant agreement.",
  },
  {
    id: "maya",
    label: "Maya",
    kind: "wallet",
    regions: ["PH"],
    currencies: ["PHP"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Maya merchant agreement.",
  },
  {
    id: "gopay",
    label: "GoPay",
    kind: "wallet",
    regions: ["ID"],
    currencies: ["IDR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A GoPay merchant agreement.",
  },
  {
    id: "ovo",
    label: "OVO",
    kind: "wallet",
    regions: ["ID"],
    currencies: ["IDR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "An OVO merchant agreement.",
  },
  {
    id: "dana",
    label: "DANA",
    kind: "wallet",
    regions: ["ID"],
    currencies: ["IDR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A DANA merchant agreement.",
  },
  {
    id: "mercadopago",
    label: "Mercado Pago",
    kind: "wallet",
    regions: ["AR", "BR", "MX", "CL", "CO", "PE", "UY"],
    currencies: ["ARS", "BRL", "MXN", "CLP", "COP", "PEN", "UYU"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A Mercado Pago merchant agreement.",
  },
  {
    id: "zelle",
    label: "Zelle",
    kind: "wallet",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "Minutes",
    requires: ["routingNumber", "accountNumber"],
    agreement: "Zelle participation through a US bank.",
  },
  {
    id: "venmo",
    label: "Venmo",
    kind: "wallet",
    regions: ["US"],
    currencies: ["USD"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A Venmo for Business merchant agreement.",
  },
  {
    id: "payme_hk",
    label: "PayMe (Hong Kong)",
    kind: "wallet",
    regions: ["HK"],
    currencies: ["HKD"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A PayMe merchant agreement through HSBC.",
  },
  {
    id: "papara",
    label: "Papara",
    kind: "wallet",
    regions: ["TR"],
    currencies: ["TRY"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Papara merchant agreement.",
  },

  // ── Mobile money ──────────────────────────────────────────────────────────
  {
    id: "mpesa",
    label: "M-Pesa",
    kind: "mobile_money",
    regions: ["KE", "TZ", "MZ", "CD", "LS", "GH", "EG"],
    currencies: ["KES", "TZS", "MZN", "CDF", "LSL", "GHS", "EGP"],
    settlement: "Instant",
    requires: ["shortCode", "apiKey", "secretKey"],
    agreement: "An M-Pesa paybill or till agreement with the operator.",
  },
  {
    id: "mtn_momo",
    label: "MTN Mobile Money",
    kind: "mobile_money",
    regions: ["GH", "UG", "RW", "CM", "CI", "ZM", "NG", "ZA"],
    currencies: ["GHS", "UGX", "RWF", "XAF", "XOF", "ZMW", "NGN", "ZAR"],
    settlement: "Instant",
    requires: ["shortCode", "apiKey", "secretKey"],
    agreement: "An MTN MoMo API user and subscription key.",
  },
  {
    id: "airtel_money",
    label: "Airtel Money",
    kind: "mobile_money",
    regions: ["KE", "UG", "TZ", "RW", "ZM", "MW", "NG", "CD"],
    currencies: ["KES", "UGX", "TZS", "RWF", "ZMW", "MWK", "NGN", "CDF"],
    settlement: "Instant",
    requires: ["shortCode", "apiKey", "secretKey"],
    agreement: "An Airtel Money merchant agreement.",
  },
  {
    id: "orange_money",
    label: "Orange Money",
    kind: "mobile_money",
    regions: ["SN", "CI", "CM", "ML", "BF", "MG", "ML", "GN"],
    currencies: ["XOF", "XAF", "MGA", "GNF"],
    settlement: "Instant",
    requires: ["shortCode", "apiKey", "secretKey"],
    agreement: "An Orange Money merchant agreement.",
  },
  {
    id: "wave",
    label: "Wave",
    kind: "mobile_money",
    regions: ["SN", "CI", "BF", "ML"],
    currencies: ["XOF"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Wave business account and API access.",
  },
  {
    id: "bkash",
    label: "bKash",
    kind: "mobile_money",
    regions: ["BD"],
    currencies: ["BDT"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "A bKash merchant agreement.",
  },
  {
    id: "nagad",
    label: "Nagad",
    kind: "mobile_money",
    regions: ["BD"],
    currencies: ["BDT"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "A Nagad merchant agreement.",
  },
  {
    id: "esewa",
    label: "eSewa",
    kind: "mobile_money",
    regions: ["NP"],
    currencies: ["NPR"],
    settlement: "Instant",
    requires: ["merchantId", "secretKey"],
    agreement: "An eSewa merchant agreement.",
  },
  {
    id: "khalti",
    label: "Khalti",
    kind: "mobile_money",
    regions: ["NP"],
    currencies: ["NPR"],
    settlement: "Instant",
    requires: ["merchantId", "secretKey"],
    agreement: "A Khalti merchant agreement.",
  },
  {
    id: "momo_vn",
    label: "MoMo (Vietnam)",
    kind: "mobile_money",
    regions: ["VN"],
    currencies: ["VND"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "A MoMo merchant agreement.",
  },
  {
    id: "opay",
    label: "OPay",
    kind: "mobile_money",
    regions: ["NG"],
    currencies: ["NGN"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "An OPay merchant agreement.",
  },
  {
    id: "stc_pay",
    label: "STC Pay",
    kind: "mobile_money",
    regions: ["SA"],
    currencies: ["SAR"],
    settlement: "Instant",
    requires: ["merchantId", "apiKey"],
    agreement: "An STC Pay merchant agreement.",
  },

  // ── Remittance and transfer houses ────────────────────────────────────────
  {
    id: "wise",
    label: "Wise",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Minutes to 2 business days",
    requires: ["pspAccountId", "apiKey"],
    agreement: "A Wise Platform agreement and an API token.",
  },
  {
    id: "western_union",
    label: "Western Union",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Minutes (cash pickup) to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A Western Union account-settlement agreement.",
  },
  {
    id: "moneygram",
    label: "MoneyGram",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Minutes to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A MoneyGram account-settlement agreement.",
  },
  {
    id: "remitly",
    label: "Remitly",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Minutes to 3 business days",
    requires: ["pspAccountId", "apiKey"],
    agreement: "A Remitly business agreement.",
  },
  {
    id: "ria",
    label: "Ria Money Transfer",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "Minutes to 1 business day",
    requires: ["merchantId", "apiKey"],
    agreement: "A Ria agent agreement.",
  },
  {
    id: "payoneer",
    label: "Payoneer",
    kind: "remittance",
    regions: ["GLOBAL"],
    currencies: ["*"],
    settlement: "1 to 2 business days",
    requires: ["pspAccountId", "apiKey"],
    agreement: "A Payoneer mass-payout agreement.",
  },
  {
    id: "flutterwave",
    label: "Flutterwave",
    kind: "remittance",
    regions: ["NG", "GH", "KE", "ZA", "UG", "TZ", "RW", "CM"],
    currencies: ["NGN", "GHS", "KES", "ZAR", "UGX", "TZS", "RWF", "XAF"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "secretKey"],
    agreement: "A Flutterwave merchant account.",
  },
  {
    id: "paystack",
    label: "Paystack",
    kind: "remittance",
    regions: ["NG", "GH", "ZA", "KE"],
    currencies: ["NGN", "GHS", "ZAR", "KES"],
    settlement: "Instant to 1 business day",
    requires: ["merchantId", "secretKey"],
    agreement: "A Paystack merchant account.",
  },

  // ── Crypto and stablecoin ─────────────────────────────────────────────────
  {
    id: "usdt_trc20",
    label: "USDT — TRC20 (Tron)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["USDT"],
    settlement: "Seconds to minutes",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "usdt_erc20",
    label: "USDT — ERC20 (Ethereum)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["USDT"],
    settlement: "Minutes",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "usdt_bep20",
    label: "USDT — BEP20 (BNB Chain)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["USDT"],
    settlement: "Seconds",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "usdt_polygon",
    label: "USDT — Polygon",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["USDT"],
    settlement: "Seconds",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "usdc_erc20",
    label: "USDC — ERC20 (Ethereum)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["USDC"],
    settlement: "Minutes",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "bitcoin",
    label: "Bitcoin (BTC)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["BTC"],
    settlement: "10 to 60 minutes",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "ethereum",
    label: "Ethereum (ETH)",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["ETH"],
    settlement: "Minutes",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },
  {
    id: "ripple",
    label: "XRP Ledger",
    kind: "crypto",
    regions: ["GLOBAL"],
    currencies: ["XRP"],
    settlement: "Seconds",
    requires: ["walletAddress", "network"],
    agreement: "A receiving address the bank controls, and a custody policy for it.",
  },

  // ── Open banking ──────────────────────────────────────────────────────────
  {
    id: "psd2",
    label: "PSD2 / Open Banking (EU)",
    kind: "open_banking",
    regions: ["EU"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "A PSD2 licence, or an agent agreement with a licensed AISP/PISP.",
  },
  {
    id: "open_banking_uk",
    label: "Open Banking (UK)",
    kind: "open_banking",
    regions: ["GB"],
    currencies: ["GBP"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey", "secretKey"],
    agreement: "FCA authorisation, or an agent agreement with an authorised provider.",
  },
  {
    id: "ideal",
    label: "iDEAL (Netherlands)",
    kind: "open_banking",
    regions: ["NL"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "An iDEAL acquiring contract through a Dutch bank.",
  },
  {
    id: "bancontact",
    label: "Bancontact (Belgium)",
    kind: "open_banking",
    regions: ["BE"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A Bancontact acquirer agreement.",
  },
  {
    id: "giropay",
    label: "giropay (Germany)",
    kind: "open_banking",
    regions: ["DE"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A giropay acquirer agreement.",
  },
  {
    id: "blik",
    label: "BLIK (Poland)",
    kind: "open_banking",
    regions: ["PL"],
    currencies: ["PLN"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A BLIK acquirer agreement.",
  },
  {
    id: "swish",
    label: "Swish (Sweden)",
    kind: "open_banking",
    regions: ["SE"],
    currencies: ["SEK"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A Swish merchant agreement through a Swedish bank.",
  },
  {
    id: "vipps",
    label: "Vipps (Norway)",
    kind: "open_banking",
    regions: ["NO"],
    currencies: ["NOK"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A Vipps merchant agreement.",
  },
  {
    id: "mobilepay",
    label: "MobilePay (Denmark)",
    kind: "open_banking",
    regions: ["DK"],
    currencies: ["DKK"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A MobilePay merchant agreement.",
  },
  {
    id: "twint",
    label: "TWINT (Switzerland)",
    kind: "open_banking",
    regions: ["CH"],
    currencies: ["CHF"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A TWINT merchant agreement.",
  },
  {
    id: "multibanco",
    label: "Multibanco (Portugal)",
    kind: "open_banking",
    regions: ["PT"],
    currencies: ["EUR"],
    settlement: "Seconds to same day",
    requires: ["merchantId", "apiKey"],
    agreement: "A SIBS merchant agreement.",
  },
  {
    id: "p24",
    label: "Przelewy24 (Poland)",
    kind: "open_banking",
    regions: ["PL"],
    currencies: ["PLN", "EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "secretKey"],
    agreement: "A Przelewy24 merchant agreement.",
  },
  {
    id: "eps",
    label: "EPS (Austria)",
    kind: "open_banking",
    regions: ["AT"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "An EPS acquirer agreement.",
  },
  {
    id: "mybank",
    label: "MyBank (Italy)",
    kind: "open_banking",
    regions: ["IT"],
    currencies: ["EUR"],
    settlement: "Seconds",
    requires: ["merchantId", "apiKey"],
    agreement: "A MyBank acquirer agreement.",
  },

  // ── Cash and voucher ──────────────────────────────────────────────────────
  {
    id: "boleto",
    label: "Boleto Bancário (Brazil)",
    kind: "voucher",
    regions: ["BR"],
    currencies: ["BRL"],
    settlement: "1 to 3 business days after payment",
    requires: ["merchantId", "apiKey"],
    agreement: "A boleto issuer agreement through a Brazilian bank.",
  },
  {
    id: "oxxo",
    label: "OXXO Pay (Mexico)",
    kind: "voucher",
    regions: ["MX"],
    currencies: ["MXN"],
    settlement: "Same day to next day",
    requires: ["merchantId", "apiKey"],
    agreement: "An OXXO Pay agreement through a Mexican acquirer.",
  },
  {
    id: "konbini",
    label: "Konbini (Japan)",
    kind: "voucher",
    regions: ["JP"],
    currencies: ["JPY"],
    settlement: "1 to 3 business days after payment",
    requires: ["merchantId", "apiKey"],
    agreement: "A konbini payment agreement through a Japanese acquirer.",
  },
  {
    id: "pagoefectivo",
    label: "PagoEfectivo (Peru)",
    kind: "voucher",
    regions: ["PE"],
    currencies: ["PEN"],
    settlement: "Same day to next day",
    requires: ["merchantId", "apiKey"],
    agreement: "A PagoEfectivo merchant agreement.",
  },
];

/** The rail with this id, or null. */
export function railById(id: string): Rail | null {
  return RAILS.find((r) => r.id === id) ?? null;
}

/** Every rail of one kind, in catalogue order. */
export function railsByKind(kind: RailKind): Rail[] {
  return RAILS.filter((r) => r.kind === kind);
}

/** The kinds that actually have rails, in the order `RAIL_KINDS` declares. */
export function populatedKinds(): { value: RailKind; label: string; blurb: string; count: number }[] {
  return RAIL_KINDS.map((k) => ({
    ...k,
    count: railsByKind(k.value).length,
  })).filter((k) => k.count > 0);
}

/** The three states a rail can be in. */
export const RAIL_STATUSES = [
  {
    value: "not_connected",
    label: "Not connected",
    blurb: "Nothing is set up. The bank cannot use this rail.",
  },
  {
    value: "configured",
    label: "Configured",
    blurb: "The details are recorded, but the agreement is not in place or has not been tested. Money does not move on this alone.",
  },
  {
    value: "live",
    label: "Live",
    blurb: "The bank holds an active agreement with the network and the details it issued are recorded.",
  },
] as const;

export type RailStatus = (typeof RAIL_STATUSES)[number]["value"];

/** The details recorded for one rail: field key → value. */
export type RailDetails = Partial<Record<RailFieldKey, string>>;

/**
 * The required fields that are still empty.
 *
 * A field counts as filled only when it holds something after trimming — a
 * whitespace-only value is not a BIC, and treating it as one is how a rail gets
 * marked live with nothing behind it.
 */
export function missingFields(rail: Rail, details: RailDetails): RailFieldKey[] {
  return rail.requires.filter((key) => {
    const value = details[key];
    return typeof value !== "string" || value.trim().length === 0;
  });
}

/**
 * Whether a rail may be marked live.
 *
 * The rule the whole registry rests on: a rail cannot be live until every detail
 * it requires is recorded. Without this, "live" would be a label anyone could
 * set, and the board would claim a connection the bank does not have.
 */
export function canBeLive(rail: Rail, details: RailDetails): boolean {
  return missingFields(rail, details).length === 0;
}

/**
 * Whether a rail may be marked configured.
 *
 * At least one required detail must be recorded. A rail with nothing filled in
 * is `not_connected`, and calling it configured would overstate it.
 */
export function canBeConfigured(rail: Rail, details: RailDetails): boolean {
  return rail.requires.some((key) => {
    const value = details[key];
    return typeof value === "string" && value.trim().length > 0;
  });
}

/**
 * The status a rail is allowed to hold, given its details.
 *
 * Used by the server to refuse an impossible state, and by the console to
 * disable a button that would be refused. `live` with missing details falls back
 * to `configured` (or `not_connected` when nothing is filled in) rather than
 * being stored as a claim the bank cannot support.
 */
export function effectiveStatus(rail: Rail, requested: RailStatus, details: RailDetails): RailStatus {
  if (requested === "live") {
    if (canBeLive(rail, details)) return "live";
    return canBeConfigured(rail, details) ? "configured" : "not_connected";
  }
  if (requested === "configured") {
    return canBeConfigured(rail, details) ? "configured" : "not_connected";
  }
  return "not_connected";
}

/** A rail's status as the console and the consumer page render it. */
export type RailRow = {
  rail: Rail;
  status: RailStatus;
  details: RailDetails;
  note: string | null;
  updatedAt: string | null;
  /** The required fields still empty — what stands between this and live. */
  missing: RailFieldKey[];
};

/** Counts for the headline: how many rails are live, configured, untouched. */
export function railSummary(rows: RailRow[]): {
  total: number;
  live: number;
  configured: number;
  notConnected: number;
  byKind: { kind: RailKind; label: string; total: number; live: number }[];
} {
  const byKind = RAIL_KINDS.map((k) => {
    const ofKind = rows.filter((r) => r.rail.kind === k.value);
    return {
      kind: k.value,
      label: k.label,
      total: ofKind.length,
      live: ofKind.filter((r) => r.status === "live").length,
    };
  }).filter((k) => k.total > 0);

  return {
    total: rows.length,
    live: rows.filter((r) => r.status === "live").length,
    configured: rows.filter((r) => r.status === "configured").length,
    notConnected: rows.filter((r) => r.status === "not_connected").length,
    byKind,
  };
}
