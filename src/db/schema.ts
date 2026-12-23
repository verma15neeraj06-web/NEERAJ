import {
  pgTable,
  uuid,
  text,
  timestamp,
  index,
  bigint,
  integer,
  numeric,
  boolean,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core";

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM TABLE — managed by the scaffold. The Agent MUST NOT redefine or drop
// the auth columns here; it only ADDS business tables below (DESIGN §5.1).
// ─────────────────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  uid: text("uid").unique(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"), // null for SSO-linked users (future)
  name: text("name"),
  role: text("role").notNull().default("user"), // 'user' | 'admin'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// SYSTEM TABLE — managed by the scaffold, written by server/_core/storage.ts.
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    contentType: text("content_type"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("files_owner_idx").on(t.ownerId), index("files_created_idx").on(t.createdAt)],
);

// ─────────────────────────────────────────────────────────────────────────────
// BUSINESS TABLES — Global Consumer Coin (GCC)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Money, in GCC, to four decimal places.
 *
 * `precision: 30` rather than 24 because §6.11 funds the bank for 50 billion
 * consumers over 500 years: that plan is ~7.85e20 GCC, and a `numeric(24,4)`
 * column tops out at ~1e20 — the top-up would have failed with "numeric field
 * overflow" the moment the administrator pressed the button. 30 digits holds the
 * 500-year plan with room to spare, and every column that stores money uses this
 * one helper so no table is left behind at the old width.
 */
const money = (name: string) => numeric(name, { precision: 30, scale: 4, mode: "number" });

/** §1.2 registration form — one row per consumer/admin. */
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    gender: text("gender").notNull().default("other"), // male | female | other
    age: integer("age"),
    occupation: text("occupation"),
    email: text("email").notNull(),
    recoveryEmail: text("recovery_email"),
    mobile: text("mobile"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    countryCode: text("country_code").notNull().default("IN"),
    pinCode: text("pin_code"),
    nomineeName: text("nominee_name"),
    nomineeRelation: text("nominee_relation"),
    nomineeContact: text("nominee_contact"),
    language: text("language").notNull().default("en"),
    /**
     * §1.2 — health detail the member supplies at registration and that the
     * photo ID card prints. Stored on the registration record so the
     * administrator issues a card without retyping it, and so a re-issue keeps
     * the same value rather than silently printing a dash.
     */
    bloodGroup: text("blood_group"),
    /**
     * The member's own recent photograph, uploaded during registration.
     *
     * `photo_key` is the storage key; `photo_updated_at` is when the CURRENT
     * photograph was uploaded, and it is what the five-year photo clock is
     * measured from (`idCardPhotoExpiry` in shared/gcc.ts). It is stamped only
     * when a new photograph arrives — re-saving the profile without one must
     * not restart the clock on a five-year-old picture, which would keep a
     * lapsed photo looking current forever.
     */
    photoKey: text("photo_key"),
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    /**
     * Set when the administrator "fake deletes" the account. The row is kept
     * whole — nothing is removed, so the ledger and history stay intact and
     * the account can be brought back — but the register hides it from the
     * list the administrator works from.
     */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    /**
     * Set when the system-issued coins on a fake-deleted account have been
     * reversed. It is the idempotency marker: a second reversal pass skips an
     * account that already carries it, so coins are never reversed twice.
     */
    coinsReversedAt: timestamp("coins_reversed_at", { withTimezone: true }),
    /** AES-256-GCM encrypted JSON snapshot of consumer registration PII (`enc:v1:...`). */
    piiEncrypted: text("pii_encrypted"),
    /** HMAC-SHA256 tamper-evident integrity hash of the consumer registration record. */
    piiHash: text("pii_hash"),
    encryptedAt: timestamp("encrypted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("profiles_country_idx").on(t.countryCode), index("profiles_state_idx").on(t.state)],
);

/** §2.1–2.5 wallet: GCC-CC-SS-00000-00000, balance, scheme accrual clocks. */
export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    walletId: text("wallet_id").notNull().unique(),
    balance: money("balance").notNull().default(0),
    reserved: money("reserved").notNull().default(0),
    pensionBalance: money("pension_balance").notNull().default(0),
    advanceOutstanding: money("advance_outstanding").notNull().default(0),
    advanceMonths: integer("advance_months").notNull().default(0),
    status: text("status").notNull().default("active"), // active | resigned | suspended
    /**
     * Benefits gate: null until the administrator activates the account. Living
     * support, plantation, salary and pension do not accrue before this is set.
     */
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    activatedBy: uuid("activated_by").references(() => users.id, { onDelete: "set null" }),
    lastLivingAt: timestamp("last_living_at", { withTimezone: true }).notNull().defaultNow(),
    lastPlantationAt: timestamp("last_plantation_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * This account's own plantation rate, in GCC per day. Null means "use the
     * scheme rate" (`settings.dailyPlantation`), which is what almost every
     * account does.
     *
     * A consumer may set their own rate DOWNWARD only (including 0, to opt out);
     * the administrator may set any value. That asymmetry is the whole point:
     * a rate a consumer could raise is a rate a consumer could mint money with.
     * The rule lives in `shared/plantation.ts` and is enforced in the db layer,
     * not only in the form.
     */
    plantationDailyOverride: money("plantation_daily_override"),
    lastSalaryAt: timestamp("last_salary_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * §6.9 — the pension clock. A resigned account is paid 50% of its last
     * appointment's salary once a month, out of the bank's current account, for
     * as long as the administrator keeps the pension approved. This is the
     * clock that makes "per month" mean whole elapsed months, the way living
     * support counts whole hours.
     */
    lastPensionAt: timestamp("last_pension_at", { withTimezone: true }).notNull().defaultNow(),
    /** AES-256-GCM encrypted `GCC-CC-SS-00000-00001` account ID envelope (`enc:v1:...`). */
    walletIdEncrypted: text("wallet_id_encrypted"),
    /** HMAC-SHA256 blind index for constant-time integrity verification of `wallet_id`. */
    walletIdHash: text("wallet_id_hash"),
    encryptedAt: timestamp("encrypted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wallets_user_idx").on(t.userId)],
);

/** §2.8 full transaction ledger. */
export const ledger = pgTable(
  "ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // living|plantation|salary|pension|transfer_in|transfer_out|withdrawal|fee|advance|award|deduction|reserve|emergency
    amount: money("amount").notNull(),
    balanceAfter: money("balance_after").notNull(),
    counterparty: text("counterparty"),
    note: text("note"),
    status: text("status").notNull().default("completed"), // completed | pending | reversed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ledger_user_idx").on(t.userId, t.createdAt), index("ledger_kind_idx").on(t.kind)],
);

/** §5.0 / §5.1 singleton policy row. */
export const settings = pgTable("settings", {
  id: text("id").primaryKey().default("global"),
  hourlyRate: money("hourly_rate").notNull().default(7),
  /**
   * The scheme's plantation rate, in GCC per DAY. Plantation accrues daily, not
   * monthly: the rate is per day and the credit is computed from whole elapsed
   * days, so a consumer sees it move every day rather than once a month.
   *
   * `monthlyPlantation` is kept as the derived monthly figure (daily × 30) so
   * the pages that quote a monthly number keep working; it is no longer the
   * accrual input.
   */
  dailyPlantation: money("daily_plantation").notNull().default(4),
  monthlyPlantation: money("monthly_plantation").notNull().default(100),
  salaryFrequency: text("salary_frequency").notNull().default("weekly"), // weekly|monthly|quarterly|half_yearly|yearly
  reservePercent: money("reserve_percent").notNull().default(51),
  coinUsd: money("coin_usd").notNull().default(2.5),
  /** Where payout FX rates come from: "manual" (admin-set) or "live" (feed). */
  fxRateSource: text("fx_rate_source").notNull().default("manual"),
  transferFee: money("transfer_fee").notNull().default(0.01),
  /**
   * The most GCC one account may send across ALL cross-border rails together in
   * a rolling 24 hours. This is the account-wide ceiling that sits above the
   * per-rail ones: a rail limit stops one channel being drained, this stops an
   * account spreading the same money across seven rails to get round it.
   * Zero means no ceiling, the same convention the per-rail limits use.
   */
  crossBorderDailyCap: money("cross_border_daily_cap").notNull().default(5000),
  accountCap: money("account_cap").notNull().default(100000000),
  emergencyFund: money("emergency_fund").notNull().default(390000000000000),
  awardFund: money("award_fund").notNull().default(1000000000000),
  advanceMaxPercent: money("advance_max_percent").notNull().default(20),
  advanceMaxMonths: integer("advance_max_months").notNull().default(24),
  deductionBalance: money("deduction_balance").notNull().default(0),
  emergencyBalance: money("emergency_balance").notNull().default(390000000000000),
  awardBalance: money("award_balance").notNull().default(1000000000000),
  /**
   * The scheme's two published email identities: the customer-support address
   * and the administrator's own. They live on the singleton policy row because
   * they are scheme policy, not a per-user setting — the administrator cannot
   * change them without changing them for every page that shows them.
   *
   * Stored as plain text, NOT as a verified mailbox: nothing here confirms the
   * address can receive mail. That is what the MX check in
   * `server/services/official-email.ts` answers, and the console shows the two
   * separately so a configured address is never mistaken for a working one.
   */
  supportEmail: text("support_email").notNull().default("supportglobalconsumerscoins@gmail.com"),
  adminEmail: text("admin_email").notNull().default("adminglobalconsumerscoins@gmail.com"),
  /**
   * §6.9 — how often the bank distributes scheme credits out of its current
   * account into consumer wallets, in minutes. The administrator sets it; the
   * runner only fires when this much time has passed since `lastDistributionAt`.
   *
   * This is the "automatic transfer in defined intervals decided by admin" the
   * scheme asks for. It is a floor, not a promise: a distribution that finds
   * nothing due does nothing, and the on-read accrual still credits a wallet the
   * moment it is opened, so a consumer never waits for the tick to see money
   * that is already theirs.
   */
  distributionIntervalMinutes: integer("distribution_interval_minutes").notNull().default(60),
  /**
   * §6.11 — the horizon the built-in account is funded for, in years.
   *
   * The scheme is written for a population over a long life, not for one budget
   * year, so the recurring streams (living support, plantation) are multiplied by
   * this. It lives on the policy row rather than in code so the administrator can
   * change it from the current-account page without a deploy, and so the console,
   * the server and the tests all read the same number.
   *
   * The two reserves are NOT multiplied by it: they are ceilings held once.
   */
  fundingHorizonYears: integer("funding_horizon_years").notNull().default(500),
  /** When the distribution runner last completed a pass. Null until the first. */
  lastDistributionAt: timestamp("last_distribution_at", { withTimezone: true }),
  /**
   * §6.10 — the appreciation paid for bringing a new consumer in, in GCC.
   *
   * One coin by default, as the scheme says. It lives on the policy row rather
   * than in code so the administrator can change it without a deploy, and so the
   * register page and the server read the same number — a page that promised 1
   * while the server paid 2 would be a lie in one direction or the other.
   */
  referralBonus: money("referral_bonus").notNull().default(1),
  /**
   * §7 — the approval gate's designated approver: the Ex Site Quality Manager.
   *
   * Null means NOBODY is designated, and the gate is OFF. That is deliberate: a
   * gate that held every administrative change while no one could approve it
   * would lock the only administrator out of their own console, which is a worse
   * failure than an ungated console. The console says so on screen and offers a
   * one-click nomination, so the off state is visible rather than silent.
   *
   * Stored as a user id, not a role: "the quality manager" is one named person,
   * not everyone who happens to hold the admin role.
   */
  approverUserId: uuid("approver_user_id").references(() => users.id, { onDelete: "set null" }),
  /**
   * §7 — how wide the gate is.
   *
   * `admin` (the default) holds every administrative mutation: rates, funding,
   * payouts, appointments, awards, emergency releases, official addresses,
   * account activation, deposit confirmations, password resets. A consumer
   * moving their own money stays theirs.
   *
   * `all` widens it to consumer mutations too — transfers, withdrawals,
   * advances, cross-border sends, deposit claims. The quality manager can widen
   * it and narrow it back from the settings page; the same server-side gate
   * enforces whichever value is stored, so the setting is not a label.
   */
  approvalScope: text("approval_scope").notNull().default("admin"), // admin | all
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * §6.9 — the salary the administrator has fixed for each post.
 *
 * The scheme says "salary fixed by admin", and a post is the unit that salary
 * belongs to: a Nurse earns what the Nurse post is set to, not what was typed
 * into one appointment form. Keeping it in its own table is what makes that
 * true — an appointment reads the post's figure, so raising a post's salary
 * raises it for the next appointment without anyone re-typing it, and the
 * current-account page can show the whole salary table in one place.
 *
 * `post` is unique: one salary per post, not a history of competing ones. A post
 * with no row here has no salary set, which is different from a salary of zero —
 * the appointment form says so rather than defaulting to a number nobody chose.
 */
export const salaryPosts = pgTable(
  "salary_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    post: text("post").notNull().unique(),
    salaryAmount: money("salary_amount").notNull(),
    /** weekly | monthly | quarterly | half_yearly | yearly */
    frequency: text("frequency").notNull().default("weekly"),
    note: text("note"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("salary_posts_post_idx").on(t.post)],
);

/**
 * §6.10 — the appreciation coin for bringing someone in.
 *
 * The scheme pays 1 GCC to the account that brought a new consumer in, once that
 * consumer's account is real. This table is that payment, and it is deliberately
 * a separate table rather than a column on `profiles`:
 *
 *  - **One row per referral, not per referrer.** A consumer who brings in five
 *    people has five rows, so the count and the total are both readable without
 *    a second table.
 *  - **`refereeUserId` is unique.** That is the rule that stops the same new
 *    account being claimed twice — by two different referrers, or by the same
 *    one after a retry. The database enforces it, not the code.
 *  - **`status` is the honesty of the payment.** `pending` means the referral is
 *    recorded but the coin has not been paid (the bank could not cover it, or
 *    the referee's account is not yet real). `paid` means the coin left the
 *    current account and landed in the referrer's wallet, and `ledgerId` points
 *    at the row that proves it. A referral that was never paid must never read
 *    as paid.
 *  - **`code` is what the referrer shares.** It is derived from the wallet ID so
 *    it is stable and needs no extra allocation, and it is unique so a code
 *    cannot point at two people.
 */
export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The account that brought the new consumer in. */
    referrerUserId: uuid("referrer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The new consumer. Unique: one referral per new account, ever. */
    refereeUserId: uuid("referee_user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The code the referrer shared, as it was at the time. */
    code: text("code").notNull(),
    /** The appreciation, in GCC. 1 by default; the admin may change it. */
    amount: money("amount").notNull().default(1),
    /** pending | paid | void */
    status: text("status").notNull().default("pending"),
    /** The ledger row that proves the coin was paid. Null while pending. */
    ledgerId: uuid("ledger_id"),
    /** Why a referral is pending or void, in words the admin can act on. */
    note: text("note"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("referrals_referrer_idx").on(t.referrerUserId),
    index("referrals_status_idx").on(t.status),
    index("referrals_code_idx").on(t.code),
  ],
);

/** §5.2 appointed posts with printable letter + serial. */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    post: text("post").notNull(),
    salaryAmount: money("salary_amount").notNull(),
    frequency: text("frequency").notNull().default("monthly"),
    serial: text("serial").notNull().unique(),
    letterIssuedAt: timestamp("letter_issued_at", { withTimezone: true }).notNull().defaultNow(),
    status: text("status").notNull().default("active"), // active | ended
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appointments_user_idx").on(t.userId)],
);

/** §3.6 resignation → 50% of balance becomes pension. */
export const resignations = pgTable(
  "resignations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("pending"), // pending | accepted | removed
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("resignations_status_idx").on(t.status)],
);

/** §6.3 / §6.4 annual awards from the 1-trillion fund. */
export const awards = pgTable(
  "awards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    recipientName: text("recipient_name").notNull(),
    field: text("field").notNull(),
    amount: money("amount").notNull(),
    serial: text("serial").notNull().unique(),
    coinNumber: text("coin_number").notNull(),
    signature: text("signature").notNull().default("Ex Site Quality Manager"),
    status: text("status").notNull().default("issued"),
    awardedAt: timestamp("awarded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("awards_user_idx").on(t.userId)],
);

/** §6.9 banknote denominations 1–500. */
export const banknotes = pgTable("banknotes", {
  id: uuid("id").primaryKey().defaultRandom(),
  denomination: integer("denomination").notNull().unique(),
  color: text("color").notNull(),
  serial: text("serial").notNull(),
  frontKey: text("front_key").notNull(),
  backKey: text("back_key").notNull(),
});

/** Page 8 — 15-parameter country quality index. */
export const qualityIndex = pgTable(
  "quality_index",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryCode: text("country_code").notNull(),
    parameterNo: integer("parameter_no").notNull(),
    parameter: text("parameter").notNull(),
    score: integer("score").notNull().default(0), // 0–100
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quality_country_idx").on(t.countryCode)],
);

/** §3.5 service sectors / companies accepting GCC. */
export const partners = pgTable(
  "partners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    sector: text("sector").notNull(),
    countryCode: text("country_code").notNull().default("IN"),
    status: text("status").notNull().default("active"),
    acceptsGcc: boolean("accepts_gcc").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("partners_sector_idx").on(t.sector)],
);

/** §6.1 390-trillion emergency fund, 2 trillion per country per year. */
export const emergencyAllocations = pgTable(
  "emergency_allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryCode: text("country_code").notNull(),
    year: integer("year").notNull(),
    amount: money("amount").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("emergency_country_idx").on(t.countryCode, t.year)],
);

/**
 * §6.5 complaint against a transfer → return of funds.
 *
 * The same queue also carries support requests filed from the wallet's contact
 * form. They share the table because from the administrator's side they are one
 * job — someone is waiting for an answer — and are told apart by `category`.
 * A support request has no `ledgerId` and no amount, so the refund path cannot
 * be reached for it: that is why `disputedAmount` is null on those rows rather
 * than zero, so the queue can say "there is nothing to refund" by looking at the
 * category instead of guessing from an amount.
 */
export const complaints = pgTable(
  "complaints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ledgerId: uuid("ledger_id").references(() => ledger.id, { onDelete: "set null" }),
    /** `complaint` (a dispute with an amount) | `support` (a message, no amount). */
    category: text("category").notNull().default("complaint"),
    /** A support request's one-line heading; null on a dispute. */
    subject: text("subject"),
    /** A support request's topic, one of SUPPORT_TOPICS; null on a dispute. */
    topic: text("topic"),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("open"), // open | upheld | rejected
    /** The amount returned to the complainant when the complaint was upheld. */
    refundAmount: money("refund_amount").notNull().default(0),
    /** The ledger row that credited the refund, so the payout can be traced. */
    refundLedgerId: uuid("refund_ledger_id"),
    /** The administrator's note, shown to the complainant. */
    decisionNote: text("decision_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("complaints_user_idx").on(t.userId)],
);

/**
 * The bank's own current account — the one it pays out of.
 *
 * A current account is not a wallet: it has no owner, no accruing streams and
 * no cap sweep. It is the bank's operating account, and opening it is what
 * makes payouts possible without dipping into the reserve wallet entry by entry.
 *
 * "Fully operated" is expressed by `status = 'open'` alone. There is no
 * `pending` state to clear afterwards: opening it and funding it are two
 * deliberate clicks, and once open every debit from it is immediate and recorded
 * in `bank_account_movements` — the account never sits waiting for an approval
 * that would make a payout look settled when it had not moved.
 */
export const bankAccounts = pgTable(
  "bank_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Only `current` today; the column exists so a savings pot is an addition, not a rewrite. */
    kind: text("kind").notNull().default("current"),
    accountNumber: text("account_number").notNull().unique(),
    holderName: text("holder_name").notNull(),
    /**
     * The account's SWIFT/BIC, for a transfer arriving from outside the country.
     * Nullable because an account can be opened before the bank has been issued
     * one — and a made-up SWIFT code is worse than none, since a sender would
     * wire money to a code that does not exist.
     */
    swiftCode: text("swift_code"),
    /** `open` (fully operated) | `closed`. There is deliberately no `pending`. */
    status: text("status").notNull().default("open"),
    balance: money("balance").notNull().default(0),
    openedBy: uuid("opened_by").references(() => users.id, { onDelete: "set null" }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bank_accounts_kind_idx").on(t.kind, t.status)],
);

/**
 * Every movement on a bank account, with the balance it left behind.
 *
 * Kept as its own statement rather than written into `ledger`, because `ledger`
 * rows belong to a user's wallet and this money belongs to the bank. The balance
 * on `bank_accounts` is guarded by these rows, not maintained by hand.
 */
export const bankAccountMovements = pgTable(
  "bank_account_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => bankAccounts.id, { onDelete: "cascade" }),
    /** `opening` | `funding` | `payout` | `refund_credit`. */
    kind: text("kind").notNull(),
    /**
     * Which scheme stream the money belongs to — `living`, `plantation`,
     * `salary`, `award`, `emergency`, or `other` for the bank's own cash.
     *
     * The current account holds every stream in one pot, which is what makes it
     * usable for payouts; this column is what keeps the streams answerable
     * afterwards. Without it the account would show one balance and no way to
     * say how much of it is living support and how much is the emergency fund.
     */
    fund: text("fund"),
    amount: money("amount").notNull(),
    balanceAfter: money("balance_after").notNull(),
    /** `bank` | `post_office` | `gcc_wallet` | `crypto` — how the money leaves. */
    rail: text("rail"),
    /** Where a payout went (a wallet id, a bank reference), or where funding came from. */
    counterparty: text("counterparty"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bank_account_movements_account_idx").on(t.accountId, t.createdAt)],
);

/** §2.7 transfer record (wallet / bank / post office / UPI). */
export const transfers = pgTable(
  "transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toWalletId: text("to_wallet_id").notNull(),
    amount: money("amount").notNull(),
    fee: money("fee").notNull().default(0),
    channel: text("channel").notNull().default("wallet"), // wallet|bank|post_office|upi
    status: text("status").notNull().default("completed"), // completed | pending | returned
    note: text("note"),
    /**
     * Cross-border leg. A transfer that leaves the country carries the
     * destination's own country and currency, the local amount the recipient
     * receives, and the rate frozen at the moment it was sent — so the figure
     * quoted and the figure paid cannot drift apart. All null for a domestic
     * transfer, which is what every row written before this column existed is.
     */
    destCountry: text("dest_country"),
    destCurrency: text("dest_currency"),
    localAmount: money("local_amount"),
    fxRate: money("fx_rate"),
    /** Which cross-border rail moved it: bank | post_office | upi | paytm | bhim | crypto | gcc_wallet. */
    rail: text("rail"),
    /** The beneficiary address on that rail (IBAN, SWIFT, wallet address, VPA). */
    destAddress: text("dest_address"),
    /**
     * How the money actually moves: `gateway` when the connected aggregator
     * settles it, `manual_fx` when the coins are held and the platform owner
     * sends the local money from their own bank. Never claims a credit that did
     * not happen.
     */
    settlement: text("settlement"),
    /** The provider's own id for this payout (Wise transfer id / gateway payout id). */
    gatewayRef: text("gateway_ref"),
    /** Set by the admin when a manual_fx transfer is actually paid out. */
    settledAt: timestamp("settled_at", { withTimezone: true }),
    bankReference: text("bank_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transfers_from_idx").on(t.fromUserId, t.createdAt)],
);

/**
 * A cross-border quote, frozen.
 *
 * The rate a user is shown must be the rate they are charged, so a quote is a
 * row rather than a number recomputed at send time: the send reads this row,
 * re-checks it has not expired, and copies its rate onto the transfer. A quote
 * that has expired is refused rather than silently re-priced.
 */
export const crossBorderQuotes = pgTable(
  "cross_border_quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rail: text("rail").notNull(),
    destCountry: text("dest_country").notNull(),
    destCurrency: text("dest_currency").notNull(),
    gccAmount: money("gcc_amount").notNull(),
    fee: money("fee").notNull().default(0),
    /** Units of destCurrency per 1 GCC, frozen for the life of the quote. */
    fxRate: money("fx_rate").notNull(),
    localAmount: money("local_amount").notNull(),
    /** gateway | manual_fx — whether the aggregator can settle this currency. */
    settlement: text("settlement").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cross_border_quotes_user_idx").on(t.userId, t.createdAt)],
);

/**
 * A per-rail daily ceiling on cross-border payments.
 *
 * One row per rail. `dailyLimitGcc` is the most a single account may send on
 * that rail within a rolling 24 hours, measured in GCC (the amount debited,
 * excluding the fee). A rail with no row has no ceiling, which is why the
 * migration seeds a row for every rail: an unset limit must be a deliberate
 * choice, not an oversight that lets an account send without bound.
 *
 * The limit is enforced at send time, not only at quote time, because a quote
 * can sit for ten minutes while other payments go through.
 */
export const crossBorderLimits = pgTable("cross_border_limits", {
  /** The rail this ceiling applies to: bank | post_office | upi | paytm | bhim | crypto | gcc_wallet. */
  rail: text("rail").primaryKey(),
  /** Most GCC one account may send on this rail in a rolling 24 hours. */
  dailyLimitGcc: money("daily_limit_gcc").notNull().default(1000),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Password recovery. The platform has no email or SMS sender, so a reset is a
 * real two-step handshake rather than a message that never leaves: the user
 * files a request (by email or by mobile), the administrator sees it in the
 * console and issues a one-time code, and the user redeems that code to set a
 * new password. Nothing claims a message was sent, because none is.
 */
export const passwordResets = pgTable(
  "password_resets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** How the user asked to be reached: email | mobile. */
    channel: text("channel").notNull().default("email"),
    /** The address or number they gave, so the admin can verify it matches. */
    contact: text("contact").notNull(),
    status: text("status").notNull().default("pending"), // pending | issued | used | rejected
    /** One-time code, only present once the administrator issues it. */
    code: text("code"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    usedAt: timestamp("used_at", { withTimezone: true }),
    note: text("note"),
    /**
     * How many times a wrong code has been submitted for this request. The code
     * is 8 characters from a 32-symbol alphabet, so brute force is already
     * impractical; this caps it anyway so a single request cannot be hammered.
     * The request is invalidated once the count passes the limit.
     */
    failCount: integer("fail_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("password_resets_user_idx").on(t.userId), index("password_resets_status_idx").on(t.status)],
);

/**
 * Login brute-force protection.
 *
 * One row per (email, ip) pair that has failed to log in. A successful login
 * clears the row; a failed one increments it. When the count passes the limit
 * the pair is locked out for a cooldown window, and further attempts are
 * refused before the password is even compared. The email dimension stops an
 * attacker hammering one account from many IPs; the ip dimension stops one
 * source spraying many accounts. Rows are pruned once they are older than the
 * window, so the table does not grow without bound.
 */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Lowercased email that was attempted. */
    email: text("email").notNull(),
    /** The client IP the attempt came from (best effort). */
    ip: text("ip").notNull(),
    /** How many failures this pair has accumulated. */
    failCount: integer("fail_count").notNull().default(0),
    /** When the current lockout (if any) expires. Null when not locked. */
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    /** Last time this pair failed, for pruning. */
    lastFailedAt: timestamp("last_failed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_attempts_email_idx").on(t.email), index("auth_attempts_ip_idx").on(t.ip)],
);

// ─────────────────────────────────────────────────────────────────────────────
// Payment gateway (deposit / payout)
//
// A payout destination is a beneficiary the consumer registers once and then
// withdraws to: a bank account, a post-office account, a Paytm wallet, a BHIM
// address or a plain UPI ID. `provider` names the rail; `vpa`/`accountNumber`
// holds whatever that rail needs.
// ─────────────────────────────────────────────────────────────────────────────
export const payoutAccounts = pgTable(
  "payout_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    /** bank | post_office | paytm | bhim | upi */
    channel: text("channel").notNull(),
    /** Account holder name with the institution. */
    holderName: text("holder_name").notNull(),
    /** UPI VPA / BHIM address. Null for a bank or post-office account. */
    vpa: text("vpa"),
    /** Bank or post-office account number. Null for a UPI-style rail. */
    accountNumber: text("account_number"),
    ifsc: text("ifsc"),
    /** SWIFT / BIC for a bank outside India. */
    swiftCode: text("swift_code"),
    /**
     * ISO country of the beneficiary's bank. Decides which currency the payout is
     * denominated in: an Indian account is paid in INR, a Kenyan one in KES.
     */
    countryCode: text("country_code").notNull().default("IN"),
    bankName: text("bank_name"),
    /** Verified once the gateway (or the admin) has confirmed the beneficiary. */
    status: text("status").notNull().default("pending"), // pending | verified | rejected
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payout_accounts_user_idx").on(t.userId, t.createdAt)],
);

/**
 * One gateway order — a deposit (money in) or a payout (money out).
 *
 * `status` is the gateway's own lifecycle:
 *   created    — order opened, gateway hand-off not yet confirmed
 *   processing — the gateway accepted it and is moving the money
 *   succeeded  — the gateway confirmed it; the wallet has been credited/debited
 *   failed     — the gateway refused it; the wallet is untouched
 *   cancelled  — abandoned by the user before hand-off
 *
 * `idempotencyKey` is what makes a retried callback safe: the credit/debit is
 * applied once, guarded on status, and a second callback for the same order
 * finds it already settled and changes nothing.
 */
export const gatewayOrders = pgTable(
  "gateway_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** deposit | payout */
    direction: text("direction").notNull(),
    /** GCC amount the wallet sees. */
    amount: money("amount").notNull(),
    /** Amount actually charged out / paid in at the gateway (its own currency). */
    gatewayAmount: money("gateway_amount").notNull(),
    /** ISO currency the gateway settles in, e.g. INR. */
    gatewayCurrency: text("gateway_currency").notNull().default("INR"),
    /** Integer paise/cents — what most gateways want instead of a decimal. */
    gatewayMinor: bigint("gateway_minor", { mode: "number" }).notNull().default(0),
    /** Which aggregator moved this order: razorpay | paytm. */
    provider: text("provider").notNull().default("razorpay"),
    /**
     * ISO currency actually paid out, when it is not the gateway's own INR.
     * A payout to a bank outside India is denominated in that country's money.
     */
    payoutCurrency: text("payout_currency"),
    /** Units of payoutCurrency per 1 GCC, frozen when the order was opened. */
    fxRate: money("fx_rate"),
    /** Wallet-side fee (the 0.01 transfer fee, plus any gateway fee the admin sets). */
    fee: money("fee").notNull().default(0),
    /** bank | post_office | paytm | bhim | upi | card | netbanking */
    method: text("method").notNull(),
    payoutAccountId: uuid("payout_account_id").references(() => payoutAccounts.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("created"),
    /** The gateway's own id for this order (payment_id / payout id). */
    gatewayRef: text("gateway_ref"),
    /** Where the gateway sent the user to authorise it, when it uses a redirect. */
    checkoutUrl: text("checkout_url"),
    /** Free-form note shown in the ledger. */
    note: text("note"),
    /** Set once the wallet has been credited or debited. */
    settledAt: timestamp("settled_at", { withTimezone: true }),
    /** Ledger row created by the settlement, so it can be pointed at later. */
    ledgerId: uuid("ledger_id"),
    idempotencyKey: text("idempotency_key"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("gateway_orders_user_idx").on(t.userId, t.createdAt),
    index("gateway_orders_status_idx").on(t.status),
  ],
);

/**
 * One row per callback the gateway POSTs to the webhook — the audit trail the
 * console reads to answer "did the gateway actually call us, and what did we do
 * with it?".
 *
 * `outcome` is what THIS app did, not what the gateway claimed:
 *   settled   — the signature verified and the order it named was credited
 *   ignored   — the signature verified but the event named no order we hold
 *   refused   — the signature did not verify, so nothing was touched
 *   malformed — the body was not JSON, or was empty
 *
 * `signatureOk` is stored separately from `outcome` so a refused callback is
 * still visible: a run of refusals is the signal that the secret is wrong, and
 * hiding them would hide exactly the thing an operator needs to see.
 *
 * The body is NOT stored — it can carry a payer's details — only its length and
 * the event name, which is all the console shows.
 */
export const gatewayWebhookEvents = pgTable(
  "gateway_webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The gateway's event name, e.g. payment.captured. Null when unparseable. */
    event: text("event"),
    /** settled | ignored | refused | malformed */
    outcome: text("outcome").notNull(),
    signatureOk: boolean("signature_ok").notNull().default(false),
    /** Our order reference, when the event named one we hold. */
    reference: text("reference"),
    /** The gateway's own id for the payment / payout in the event. */
    gatewayRef: text("gateway_ref"),
    /** GCC credited or debited by this callback; 0 when nothing moved. */
    amount: money("amount").notNull().default(0),
    /** Bytes received — enough to tell an empty POST from a real one. */
    bodyBytes: integer("body_bytes").notNull().default(0),
    /** Why it was refused or ignored, in one line. Never the body itself. */
    detail: text("detail"),
    /** True when the admin sent it from the console's test button. */
    isTest: boolean("is_test").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gateway_webhook_events_created_idx").on(t.createdAt)],
);

/**
 * Crypto receiving addresses — one per network, per account.
 *
 * This is the address an account holder gives an exchange when they withdraw
 * USDT to themselves: the exchange sends to it, and the coins arrive in the
 * holder's own external wallet. It is NOT a GCC wallet address and nothing here
 * credits a GCC balance — the app does not watch any chain, so a deposit is
 * never detected or auto-credited. The page says so rather than implying a
 * credit that did not happen.
 *
 * The administrator holds an account like any consumer, so the same table
 * serves both: `userId` is whoever owns the address, and the unique index keeps
 * one address per network per account (a second save replaces the first).
 */
export const cryptoAddresses = pgTable(
  "crypto_addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** trc20 | erc20 | bep20 | polygon — the network the address is on. */
    network: text("network").notNull(),
    /** The address itself, stored as typed (trimmed). */
    address: text("address").notNull(),
    /** Optional note, e.g. "Binance withdrawals". */
    label: text("label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("crypto_addresses_user_network_idx").on(t.userId, t.network)],
);

/**
 * Exchange rates, one row per currency.
 *
 * `perUsd` is how many units of that currency one US dollar buys. The coin is
 * pegged at 2.5 USD (§6.6), so one GCC is worth `2.5 × perUsd` of the local
 * money.
 *
 * TWO SOURCES, and the row records which one it came from. `manual` is a rate
 * the administrator typed; `live` is one the exchange-rate feed wrote. The feed
 * never overwrites a `manual` row, so a hand-set override survives a refresh.
 * A currency with no row cannot be converted, and the app says so rather than
 * inventing a rate.
 */
export const fxRates = pgTable("fx_rates", {
  currency: text("currency").primaryKey(),
  perUsd: money("per_usd").notNull(),
  note: text("note"),
  /** "manual" = the administrator typed it; "live" = the feed wrote it. */
  source: text("source").notNull().default("manual"),
  /** When the feed last wrote this row. Null for a hand-set rate. */
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Machine translation cache
//
// The app is read in 195 languages. Every English string the interface shows is
// machine translated once and stored here, so the provider is called for a
// given string and language exactly once and every later request is a cache
// hit. `source` is the normalised English text, `target` its translation.
// ─────────────────────────────────────────────────────────────────────────────
export const translations = pgTable(
  "translations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Target language code (BCP-47 / Google Translate code). */
    lang: text("lang").notNull(),
    /** The normalised English source string. */
    source: text("source").notNull(),
    /** The translated string. */
    target: text("target").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("translations_lang_idx").on(t.lang),
    index("translations_lang_source_idx").on(t.lang, t.source),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Session revocation ("sign out everywhere")
//
// The session cookie is a stateless 30-day JWT: `_core/auth` verifies the
// signature and loads the user, and nothing in the token itself can be
// un-issued. This table supplies the one thing it lacks — a per-user instant
// before which every already-issued token must be refused. The guard in
// server/services/sessions.ts compares it against the token's own `iat` claim,
// so every cookie minted before the revocation stops working, on every device,
// while the user's next sign-in (a later `iat`) works normally.
//
// One row per user, replaced on each revocation; a user who has never signed
// out everywhere has no row, and every token of theirs is valid.
// ─────────────────────────────────────────────────────────────────────────────
export const sessionEpochs = pgTable("session_epochs", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Tokens with `iat` at or before this instant are refused. */
  validAfter: timestamp("valid_after", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Deposit claims — money the consumer says they have already sent
//
// The gateway deposit (§2.7) credits a wallet only when the gateway itself
// confirms the payment. That covers card / netbanking / UPI through Razorpay or
// Paytm. It does NOT cover the other channels the bank accepts: a bank transfer
// straight into the bank's own current account, a post-office deposit, or USDT
// sent to a receiving address. On those rails nothing calls back, so the money
// arrives with no order attached to it.
//
// A claim is the consumer's side of that: "I sent X GCC by this channel, here is
// the reference". It is deliberately NOT a credit. It sits `pending` until an
// administrator has actually seen the money land and marks it `credited`, which
// is the only thing that touches a wallet. A claim that is never confirmed
// credits nobody — the same rule the gateway webhook follows, for the same
// reason: a claim is a person's word, and a balance must not rest on one.
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// §7 — the approval gate: a change that was HELD, not a change that happened
//
// Every administrative mutation (and, when the gate is widened, every consumer
// mutation) is intercepted by the gate middleware in `server/routers.ts` BEFORE
// the procedure body runs. The held action is written here with its exact input
// and the procedure path, and the caller is told it is waiting. Nothing has
// changed in the app at that point — the procedure did not run.
//
// The approver then either approves — which executes the stored action through
// the real router, so the same validation and the same money paths apply — or
// rejects it with a note. A row is therefore a complete record of who asked for
// what, and what was decided.
//
// `input` is the raw tRPC input, stored as JSON. It is replayed verbatim, which
// is why the row also stores the path: the pair (path, input) is the action.
// ─────────────────────────────────────────────────────────────────────────────
export const changeRequests = pgTable(
  "change_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Who asked for the change. Null if that account is later deleted. */
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    /** Snapshot of the requester's email, so the record survives the account. */
    requestedByEmail: text("requested_by_email"),
    /** The tRPC procedure path, e.g. `admin.setPlantationRate`. */
    path: text("path").notNull(),
    /** The exact input the caller sent, replayed verbatim on approval. */
    input: jsonb("input"),
    /** pending | approved | rejected | failed */
    status: text("status").notNull().default("pending"),
    /** The approver who decided it, and when. */
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** The approver's note — required on a rejection, optional on an approval. */
    decisionNote: text("decision_note"),
    /**
     * What happened when an approved action was executed: a short confirmation,
     * or the error that stopped it. An approval that failed to execute is
     * `failed`, never `approved` — the record must not claim a change that did
     * not happen.
     */
    resultNote: text("result_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("change_requests_status_idx").on(t.status, t.createdAt),
    index("change_requests_requester_idx").on(t.requestedBy, t.createdAt),
  ],
);

export const depositClaims = pgTable(
  "deposit_claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The channel the money was sent on: bank | post_office | crypto | upi. */
    channel: text("channel").notNull(),
    /** The network, when `channel = 'crypto'`; null otherwise. */
    network: text("network"),
    /** GCC the consumer says they sent. Credited as stated only if confirmed. */
    amount: money("amount").notNull(),
    /** The bank / UPI / blockchain reference the sender can point at. */
    reference: text("reference").notNull(),
    /** The account or address the money was sent TO, frozen at claim time. */
    paidTo: text("paid_to"),
    note: text("note"),
    /** pending | credited | rejected */
    status: text("status").notNull().default("pending"),
    /** The administrator who decided it, and when. */
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** The administrator's note, shown to the consumer. */
    decisionNote: text("decision_note"),
    /** The ledger row the credit wrote, so the deposit can be traced. */
    ledgerId: uuid("ledger_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("deposit_claims_user_idx").on(t.userId, t.createdAt),
    index("deposit_claims_status_idx").on(t.status),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Payment rails — the world's financial channels, and what the bank has set up
// on each.
//
// One row per rail the bank has touched. A rail with no row is `not_connected`:
// the catalogue in `shared/rails.ts` is the list of rails that exist, and this
// table is the record of what the bank has actually done about each one.
//
// `status` is constrained by the server, not by this column: a rail cannot be
// `live` unless every detail it requires is recorded (see `effectiveStatus` in
// shared/rails.ts). The column stores the verdict; the rule lives in one place.
// ─────────────────────────────────────────────────────────────────────────────
export const paymentRails = pgTable(
  "payment_rails",
  {
    /** The catalogue id, e.g. `sepa_instant`. Primary key: one row per rail. */
    railId: text("rail_id").primaryKey(),
    /** not_connected | configured | live */
    status: text("status").notNull().default("not_connected"),
    /**
     * The details recorded for this rail, keyed by `RailFieldKey`.
     *
     * jsonb rather than a column per field: the fields differ per rail (a BIC, an
     * IBAN, a wallet address, an API key), and a table with sixty nullable
     * columns would be unreadable and would need a migration for every new rail.
     */
    details: jsonb("details").notNull().default({}),
    /** The administrator's note: the agreement reference, the contact, the date. */
    note: text("note"),
    /** Who last changed it, and when. */
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_rails_status_idx").on(t.status)],
);

// ─────────────────────────────────────────────────────────────────────────────
// Member Photo ID cards
//
// One card per member, issued from the administrator's console. The card is a
// printable document: the member's photograph, name, member number, the scheme's
// branding and a QR code that resolves to a public verification page.
//
// The photograph is stored as a `_core/storage` key, not as bytes in this table:
// the browser uploads straight to object storage and the row keeps the key, so a
// card row stays small and the image is served from `/app-storage/<key>`.
//
// `cardNumber` is the card's own identity and is what the QR code carries. It is
// separate from the wallet ID on purpose: a card can be re-issued (a new photo, a
// lost card) without changing the member's wallet, and a revoked card number
// stays revoked even after a replacement is printed.
// ─────────────────────────────────────────────────────────────────────────────
export const idCards = pgTable(
  "id_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** One card per member. Re-issuing updates this row rather than adding one. */
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The card's own number, printed on it and carried by the QR code. */
    cardNumber: text("card_number").notNull().unique(),
    /** The `_core/storage` key of the member's photograph; null until uploaded. */
    photoKey: text("photo_key"),
    /**
     * When the photograph on file was last replaced.
     *
     * A photograph has its own five-year clock (`ID_CARD_PHOTO_VALIDITY_YEARS`),
     * separate from the card's expiry: a card re-issued for a lost card keeps
     * the old photo, but a photo that is five years old no longer shows the
     * person holding the card. Null when there is no photograph.
     */
    photoUpdatedAt: timestamp("photo_updated_at", { withTimezone: true }),
    /** The name printed on the card, frozen at issue time. */
    printedName: text("printed_name").notNull(),
    /** The post or designation printed under the name, if any. */
    designation: text("designation"),
    /** active | revoked */
    status: text("status").notNull().default("active"),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    /** Bumped on every re-issue, so a printed card can be told from its successor. */
    revision: integer("revision").notNull().default(1),
    /**
     * When the card stops being valid. Set at issue time from the scheme's card
     * validity period (see `ID_CARD_VALIDITY_YEARS` in shared/gcc.ts) and reset
     * on every re-issue, so a renewal always starts a fresh term.
     */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /**
     * The member's personal details as printed on the card, frozen at issue time
     * like `printedName`. They are prefilled from the member's registration
     * record when the card is issued, and an administrator may correct them on
     * the card without changing the registration — a card is a document, and a
     * document keeps the details it was printed with.
     */
    fatherName: text("father_name"),
    age: integer("age"),
    /** male | female | other */
    sex: text("sex"),
    bloodGroup: text("blood_group"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    countryCode: text("country_code"),
  },
  (t) => [index("id_cards_status_idx").on(t.status)],
);

/**
 * A member's own request to renew their photo ID card.
 *
 * The member cannot issue a card — that is the administrator's act, and it is
 * held by the approval gate. What a member CAN do is ask: this row is the ask.
 * It carries the reason and, when the member is replacing a lapsed photograph,
 * the new photograph's storage key, so the administrator has everything needed
 * to re-issue without a second round trip.
 *
 * One open request per member at a time, enforced by the query rather than a
 * constraint (a member may have many decided requests over the years).
 */
export const idCardRenewalRequests = pgTable(
  "id_card_renewal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Why the member is asking: expired | photo_expired | lost | details | other */
    reason: text("reason").notNull(),
    /** The member's own words, shown to the administrator. */
    note: text("note"),
    /** A replacement photograph uploaded with the request, if any. */
    photoKey: text("photo_key"),
    /** pending | issued | declined */
    status: text("status").notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("id_card_renewal_status_idx").on(t.status, t.createdAt),
    index("id_card_renewal_user_idx").on(t.userId, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Consumer data received from another GCC Wallet site
// ────────────────────────────────────────────────────────────────────────────────
export const consumerDataIntake = pgTable(
  "consumer_data_intake",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The document's own format marker, e.g. `gcc-wallet-consumer-export`. */
    format: text("format").notNull(),
    /** The format version the sender wrote (1 today). */
    version: integer("version").notNull().default(1),
    /** The sending site's account id — opaque to this site, never joined on. */
    sourceUserId: text("source_user_id"),
    /** The consumer's name and email as the sending site reported them. */
    sourceName: text("source_name"),
    sourceEmail: text("source_email"),
    /** The sending site's wallet id, for the record. */
    sourceWalletId: text("source_wallet_id"),
    /** When the sender generated the document (their clock). */
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    /** When this site received it (our clock, authoritative for ordering). */
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    /** The source address of the POST, as the proxy reported it. */
    receivedFrom: text("received_from"),
    /** The whole document, exactly as sent. */
    document: jsonb("document").notNull(),
    /** Size of the document in bytes, so the list can show it without parsing. */
    bytes: integer("bytes").notNull().default(0),
  },
  (t) => [
    index("consumer_data_intake_received_idx").on(t.receivedAt),
    index("consumer_data_intake_email_idx").on(t.sourceEmail),
  ],
);

// Chunks of a consumer export that is too large for one request.
export const consumerDataChunks = pgTable(
  "consumer_data_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    uploadId: uuid("upload_id").notNull(),
    idx: integer("idx").notNull(),
    data: text("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("consumer_data_chunks_upload_idx").on(t.uploadId, t.idx),
    index("consumer_data_chunks_created_idx").on(t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Aviation & Flight Bookings (International & Domestic)
// ────────────────────────────────────────────────────────────────────────────────
export const flightBookings = pgTable(
  "flight_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pnr: text("pnr").notNull().unique(),
    eticketNumber: text("eticket_number").notNull(),
    /** domestic | international */
    bookingType: text("booking_type").notNull(),
    /** one_way | round_trip */
    tripType: text("trip_type").notNull().default("one_way"),
    airlineCode: text("airline_code").notNull(),
    airlineName: text("airline_name").notNull(),
    flightNumber: text("flight_number").notNull(),
    aircraftModel: text("aircraft_model").notNull(),
    originIata: text("origin_iata").notNull(),
    originCity: text("origin_city").notNull(),
    originCountry: text("origin_country").notNull(),
    destIata: text("dest_iata").notNull(),
    destCity: text("dest_city").notNull(),
    destCountry: text("dest_country").notNull(),
    departureDate: text("departure_date").notNull(),
    returnDate: text("return_date"),
    departureTime: text("departure_time").notNull(),
    arrivalTime: text("arrival_time").notNull(),
    nextDayArrival: boolean("next_day_arrival").notNull().default(false),
    durationMinutes: integer("duration_minutes").notNull(),
    distanceKm: integer("distance_km").notNull(),
    stops: integer("stops").notNull().default(0),
    viaAirport: text("via_airport"),
    terminal: text("terminal").notNull(),
    gate: text("gate").notNull(),
    cabinClass: text("cabin_class").notNull(),
    baggageAllowance: text("baggage_allowance").notNull(),
    passengersCount: integer("passengers_count").notNull().default(1),
    passengers: jsonb("passengers").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | checked_in | completed | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("flight_bookings_user_idx").on(t.userId, t.createdAt),
    index("flight_bookings_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Gas, Petrol Pump & Fuel Station Purchases (International & Domestic)
// ────────────────────────────────────────────────────────────────────────────────
export const fuelPurchases = pgTable(
  "fuel_purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    receiptNumber: text("receipt_number").notNull().unique(),
    authCode: text("auth_code").notNull(),
    /** domestic | international */
    purchaseScope: text("purchase_scope").notNull(),
    brandCode: text("brand_code").notNull(),
    brandName: text("brand_name").notNull(),
    stationId: text("station_id").notNull(),
    stationName: text("station_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    fuelGrade: text("fuel_grade").notNull(),
    fuelLabel: text("fuel_label").notNull(),
    unitLabel: text("unit_label").notNull(),
    pumpNumber: text("pump_number").notNull(),
    vehiclePlate: text("vehicle_plate"),
    quantityUnits: money("quantity_units").notNull(),
    unitPriceUsd: money("unit_price_usd").notNull(),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** authorized | dispensed | completed | cancelled */
    status: text("status").notNull().default("authorized"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispensedAt: timestamp("dispensed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fuel_purchases_user_idx").on(t.userId, t.createdAt),
    index("fuel_purchases_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Hotels, Motels, Resorts & Inns Bookings (International & Domestic)
// ────────────────────────────────────────────────────────────────────────────────
export const hotelBookings = pgTable(
  "hotel_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    confirmationCode: text("confirmation_code").notNull().unique(),
    pinCode: text("pin_code").notNull(),
    /** domestic | international */
    bookingScope: text("booking_scope").notNull(),
    propertyId: text("property_id").notNull(),
    chainCode: text("chain_code").notNull(),
    chainName: text("chain_name").notNull(),
    propertyName: text("property_name").notNull(),
    /** hotel | motel | resort | serviced_apartment | hostel | inn */
    propertyType: text("property_type").notNull(),
    stars: integer("stars").notNull().default(4),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    checkInDate: text("check_in_date").notNull(),
    checkOutDate: text("check_out_date").notNull(),
    nights: integer("nights").notNull(),
    roomsCount: integer("rooms_count").notNull().default(1),
    guestsCount: integer("guests_count").notNull().default(1),
    roomCategory: text("room_category").notNull(),
    roomLabel: text("room_label").notNull(),
    boardBasis: text("board_basis").notNull(),
    boardLabel: text("board_label").notNull(),
    leadGuestName: text("lead_guest_name").notNull(),
    guestIdDoc: text("guest_id_doc").notNull(),
    contactEmail: text("contact_email").notNull(),
    specialRequest: text("special_request"),
    roomNumber: text("room_number"),
    usdPerNightPerRoom: money("usd_per_night_per_room").notNull(),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | checked_in | completed | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("hotel_bookings_user_idx").on(t.userId, t.createdAt),
    index("hotel_bookings_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Cab, Taxi & Ride-Hailing Bookings (Ola, Uber, Lyft, Grab, Local Taxis)
// ────────────────────────────────────────────────────────────────────────────────
export const cabBookings = pgTable(
  "cab_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookingRef: text("booking_ref").notNull().unique(),
    rideOtp: text("ride_otp").notNull(),
    /** domestic | international */
    bookingScope: text("booking_scope").notNull(),
    fleetId: text("fleet_id").notNull(),
    operatorCode: text("operator_code").notNull(),
    operatorName: text("operator_name").notNull(),
    /** city_cab | airport_transfer | outstation | hourly_rental */
    rideType: text("ride_type").notNull(),
    rideTypeLabel: text("ride_type_label").notNull(),
    vehicleClass: text("vehicle_class").notNull(),
    vehicleLabel: text("vehicle_label").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    pickupAddress: text("pickup_address").notNull(),
    dropoffAddress: text("dropoff_address").notNull(),
    pickupDateTime: text("pickup_date_time").notNull(),
    distanceKm: money("distance_km").notNull(),
    passengersCount: integer("passengers_count").notNull().default(1),
    riderName: text("rider_name").notNull(),
    riderPhone: text("rider_phone").notNull(),
    driverName: text("driver_name").notNull(),
    vehiclePlate: text("vehicle_plate").notNull(),
    vehicleModel: text("vehicle_model").notNull(),
    etaMinutes: integer("eta_minutes").notNull().default(4),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** dispatched | on_trip | completed | cancelled */
    status: text("status").notNull().default("dispatched"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cab_bookings_user_idx").on(t.userId, t.createdAt),
    index("cab_bookings_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Grocery Store & Supermarket Orders (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const groceryOrders = pgTable(
  "grocery_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    deliveryOtp: text("delivery_otp").notNull(),
    storeId: text("store_id").notNull(),
    chainCode: text("chain_code").notNull(),
    chainName: text("chain_name").notNull(),
    storeName: text("store_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    /** express_delivery | scheduled_delivery | store_pickup */
    fulfilmentMode: text("fulfilment_mode").notNull(),
    fulfilmentLabel: text("fulfilment_label").notNull(),
    deliveryAddress: text("delivery_address").notNull(),
    deliveryWindow: text("delivery_window").notNull(),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    /** JSON-encoded array of purchased grocery items & canonical unit prices */
    itemsJson: text("items_json").notNull(),
    itemCount: integer("item_count").notNull().default(1),
    subtotalUsd: money("subtotal_usd").notNull(),
    deliveryFeeUsd: money("delivery_fee_usd").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | packed | out_for_delivery | delivered | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("grocery_orders_user_idx").on(t.userId, t.createdAt),
    index("grocery_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Cinema, Cinépolis & Movie Theater Bookings (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const cinemaBookings = pgTable(
  "cinema_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookingRef: text("booking_ref").notNull().unique(),
    entryCode: text("entry_code").notNull(),
    theaterId: text("theater_id").notNull(),
    chainCode: text("chain_code").notNull(),
    chainName: text("chain_name").notNull(),
    theaterName: text("theater_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    movieId: text("movie_id").notNull(),
    movieTitle: text("movie_title").notNull(),
    movieRating: text("movie_rating").notNull(),
    language: text("language").notNull(),
    formatId: text("format_id").notNull(),
    formatLabel: text("format_label").notNull(),
    showDate: text("show_date").notNull(),
    showtime: text("showtime").notNull(),
    screenName: text("screen_name").notNull(),
    /** JSON array of booked seat codes, e.g. ["C4","C5"] */
    seatsJson: text("seats_json").notNull(),
    seatCount: integer("seat_count").notNull().default(1),
    /** JSON array of concession snack items */
    snacksJson: text("snacks_json").notNull().default("[]"),
    ticketSubtotalUsd: money("ticket_subtotal_usd").notNull(),
    snacksSubtotalUsd: money("snacks_subtotal_usd").notNull().default(0),
    bookingFeeUsd: money("booking_fee_usd").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | checked_in | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cinema_bookings_user_idx").on(t.userId, t.createdAt),
    index("cinema_bookings_status_idx").on(t.status, t.createdAt),
    index("cinema_bookings_show_idx").on(t.theaterId, t.movieId, t.showDate, t.showtime),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Sea Ship, Cruise, Ferry & Maritime Bookings (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const shipBookings = pgTable(
  "ship_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookingRef: text("booking_ref").notNull().unique(),
    boardingPassNo: text("boarding_pass_no").notNull(),
    /** scheduled | custom_route */
    voyageMode: text("voyage_mode").notNull(),
    voyageId: text("voyage_id"),
    voyageName: text("voyage_name").notNull(),
    operatorCode: text("operator_code").notNull(),
    operatorName: text("operator_name").notNull(),
    vesselType: text("vessel_type").notNull(),
    vesselName: text("vessel_name").notNull(),
    originPortId: text("origin_port_id").notNull(),
    originPortName: text("origin_port_name").notNull(),
    originCountryCode: text("origin_country_code").notNull(),
    destPortId: text("dest_port_id").notNull(),
    destPortName: text("dest_port_name").notNull(),
    destCountryCode: text("dest_country_code").notNull(),
    departureDate: text("departure_date").notNull(),
    returnDate: text("return_date"),
    /** one_way | round_trip */
    tripType: text("trip_type").notNull().default("one_way"),
    cabinClass: text("cabin_class").notNull(),
    cabinLabel: text("cabin_label").notNull(),
    distanceNm: integer("distance_nm").notNull().default(0),
    durationLabel: text("duration_label").notNull(),
    passengersCount: integer("passengers_count").notNull().default(1),
    passengersJson: text("passengers_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    baseFareUsd: money("base_fare_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    portFeeUsd: money("port_fee_usd").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | checked_in | boarded | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ship_bookings_user_idx").on(t.userId, t.createdAt),
    index("ship_bookings_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Google Services & Digital Ecosystem Subscriptions/Orders (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const digitalServiceOrders = pgTable(
  "digital_service_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    licenseKey: text("license_key").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    billingEntity: text("billing_entity").notNull(),
    cloudRegion: text("cloud_region").notNull(),
    taxLabel: text("tax_label").notNull(),
    providerCode: text("provider_code").notNull(),
    providerName: text("provider_name").notNull(),
    category: text("category").notNull(),
    serviceSku: text("service_sku").notNull(),
    serviceName: text("service_name").notNull(),
    planName: text("plan_name").notNull(),
    /** monthly | annual | one_time */
    billingCycle: text("billing_cycle").notNull().default("monthly"),
    quantity: integer("quantity").notNull().default(1),
    targetAccountEmail: text("target_account_email").notNull(),
    organizationName: text("organization_name"),
    domainName: text("domain_name"),
    startDate: text("start_date").notNull(),
    renewalDate: text("renewal_date"),
    addonsJson: text("addons_json").notNull().default("[]"),
    planSubtotalUsd: money("plan_subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** active | provisioned | suspended | cancelled */
    status: text("status").notNull().default("active"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    provisionedAt: timestamp("provisioned_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("digital_service_orders_user_idx").on(t.userId, t.createdAt),
    index("digital_service_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Gems, Jewelry, Bullion & Ornaments Orders (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const jewelryOrders = pgTable(
  "jewelry_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    assayCertNo: text("assay_cert_no").notNull(),
    boutiqueId: text("boutique_id").notNull(),
    boutiqueName: text("boutique_name").notNull(),
    brandName: text("brand_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    hallmarkAuthority: text("hallmark_authority").notNull(),
    /** insured_delivery | boutique_pickup | vault_custody */
    fulfillmentMode: text("fulfillment_mode").notNull().default("insured_delivery"),
    metalOption: text("metal_option").notNull().default("standard"),
    metalLabel: text("metal_label").notNull(),
    itemsJson: text("items_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    itemCount: integer("item_count").notNull().default(1),
    totalWeightG: money("total_weight_g").notNull().default(0),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    shippingAddress: text("shipping_address"),
    engravingNote: text("engraving_note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    makingFeeUsd: money("making_fee_usd").notNull().default(0),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    shippingFeeUsd: money("shipping_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | assayed | dispatched | delivered | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("jewelry_orders_user_idx").on(t.userId, t.createdAt),
    index("jewelry_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Clothes, Hosiery, Men, Women, Children & Bags Orders (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const apparelOrders = pgTable(
  "apparel_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    handoverOtp: text("handover_otp").notNull(),
    storeId: text("store_id").notNull(),
    storeName: text("store_name").notNull(),
    brandName: text("brand_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    textileStandard: text("textile_standard").notNull(),
    /** home_delivery | store_pickup | express_fitting */
    fulfillmentMode: text("fulfillment_mode").notNull().default("home_delivery"),
    preferredDate: text("preferred_date"),
    itemsJson: text("items_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    itemCount: integer("item_count").notNull().default(1),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    shippingAddress: text("shipping_address"),
    tailoringNote: text("tailoring_note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    shippingFeeUsd: money("shipping_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | packed | dispatched | delivered | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("apparel_orders_user_idx").on(t.userId, t.createdAt),
    index("apparel_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Male, Female, Children & Other Cosmetics / Beauty Orders (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const cosmeticOrders = pgTable(
  "cosmetic_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    handoverOtp: text("handover_otp").notNull(),
    storeId: text("store_id").notNull(),
    storeName: text("store_name").notNull(),
    brandName: text("brand_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    regulatoryStd: text("regulatory_std").notNull(),
    /** home_delivery | store_pickup | salon_booking */
    fulfillmentMode: text("fulfillment_mode").notNull().default("home_delivery"),
    appointmentDate: text("appointment_date"),
    itemsJson: text("items_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    itemCount: integer("item_count").notNull().default(1),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    shippingAddress: text("shipping_address"),
    skinNote: text("skin_note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    shippingFeeUsd: money("shipping_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | packed | dispatched | delivered | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cosmetic_orders_user_idx").on(t.userId, t.createdAt),
    index("cosmetic_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Mobile Phone, DTH, Broadband, Data/eSIM & VoIP Recharges (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const rechargeOrders = pgTable(
  "recharge_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    voucherPin: text("voucher_pin").notNull(),
    operatorId: text("operator_id").notNull(),
    operatorName: text("operator_name").notNull(),
    operatorCode: text("operator_code").notNull(),
    /** mobile_prepaid | mobile_postpaid | dth_tv | broadband | data_esim | landline_voip */
    category: text("category").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    dialCode: text("dial_code").notNull(),
    regulatorStd: text("regulator_std").notNull(),
    targetNumber: text("target_number").notNull(),
    circleOrRegion: text("circle_or_region"),
    planSku: text("plan_sku").notNull(),
    planName: text("plan_name").notNull(),
    validityLabel: text("validity_label").notNull(),
    planDataLabel: text("plan_data_label").notNull(),
    monthsQty: integer("months_qty").notNull().default(1),
    addonsJson: text("addons_json").notNull().default("[]"),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email"),
    note: text("note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    convenienceFeeUsd: money("convenience_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | processing | completed | cancelled */
    status: text("status").notNull().default("confirmed"),
    /** manual_queue | live_api */
    deliveryMode: text("delivery_mode").notNull().default("manual_queue"),
    /** internal | reloadly | ding | dtone | bbps */
    provider: text("provider").notNull().default("internal"),
    providerTxnId: text("provider_txn_id"),
    providerStatus: text("provider_status"),
    providerMessage: text("provider_message"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("recharge_orders_user_idx").on(t.userId, t.createdAt),
    index("recharge_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Mobile Phones, Smartphones, Android, Laptops & Computers (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const electronicsOrders = pgTable(
  "electronics_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    warrantySerial: text("warranty_serial").notNull(),
    handoverOtp: text("handover_otp").notNull(),
    storeId: text("store_id").notNull(),
    storeName: text("store_name").notNull(),
    brandName: text("brand_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    safetyStd: text("safety_std").notNull(),
    /** home_delivery | store_pickup | trade_in_appointment */
    fulfillmentMode: text("fulfillment_mode").notNull().default("home_delivery"),
    appointmentDate: text("appointment_date"),
    itemsJson: text("items_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    itemCount: integer("item_count").notNull().default(1),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    shippingAddress: text("shipping_address"),
    deviceNote: text("device_note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    shippingFeeUsd: money("shipping_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | packed | dispatched | delivered | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("electronics_orders_user_idx").on(t.userId, t.createdAt),
    index("electronics_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Global Hospitals, Clinics, Medical Stores & Wholesale Agencies (195 Countries)
// ────────────────────────────────────────────────────────────────────────────────
export const healthcareOrders = pgTable(
  "healthcare_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderRef: text("order_ref").notNull().unique(),
    authCode: text("auth_code").notNull(),
    handoverOtp: text("handover_otp").notNull(),
    facilityId: text("facility_id").notNull(),
    facilityName: text("facility_name").notNull(),
    /** hospital | clinic | medical_store | wholesale_agency */
    facilityType: text("facility_type").notNull(),
    groupName: text("group_name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    regulatorStd: text("regulator_std").notNull(),
    /** hospital_visit | clinic_appointment | pharmacy_pickup | home_delivery | wholesale_freight */
    fulfillmentMode: text("fulfillment_mode").notNull().default("clinic_appointment"),
    appointmentDate: text("appointment_date"),
    prescriptionRef: text("prescription_ref"),
    requiresPrescription: integer("requires_prescription").notNull().default(0),
    coldChainRequired: integer("cold_chain_required").notNull().default(0),
    itemsJson: text("items_json").notNull(),
    addonsJson: text("addons_json").notNull().default("[]"),
    itemCount: integer("item_count").notNull().default(1),
    patientOrBuyerName: text("patient_or_buyer_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    shippingAddress: text("shipping_address"),
    clinicalNote: text("clinical_note"),
    subtotalUsd: money("subtotal_usd").notNull(),
    addonsSubtotalUsd: money("addons_subtotal_usd").notNull().default(0),
    shippingFeeUsd: money("shipping_fee_usd").notNull().default(0),
    taxPct: money("tax_pct").notNull().default(0),
    taxUsd: money("tax_usd").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    totalGcc: money("total_gcc").notNull(),
    totalUsd: money("total_usd").notNull(),
    totalLocal: money("total_local").notNull(),
    fxRate: money("fx_rate").notNull().default(1),
    /** confirmed | verified | dispatched | completed | cancelled */
    status: text("status").notNull().default("confirmed"),
    refundedGcc: money("refunded_gcc").notNull().default(0),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("healthcare_orders_user_idx").on(t.userId, t.createdAt),
    index("healthcare_orders_status_idx").on(t.status, t.createdAt),
  ],
);

// ────────────────────────────────────────────────────────────────────────────────
// Outbound Sync Bridge Outbox (globalconsumerscoins.ai.studio -> teamily.run)
// Stores non-PII signed task/order/sync events for real-time delivery & pull API
// ────────────────────────────────────────────────────────────────────────────────
export const bridgeEvents = pgTable(
  "bridge_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: text("event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    module: text("module").notNull(),
    entityRef: text("entity_ref").notNull(),
    sourceOrigin: text("source_origin").notNull().default("https://globalconsumerscoins.ai.studio"),
    targetUrl: text("target_url").notNull(),
    payloadJson: text("payload_json").notNull(),
    /** queued | delivered | failed */
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    lastHttpStatus: integer("last_http_status"),
    lastError: text("last_error"),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bridge_events_status_idx").on(t.status, t.createdAt),
    index("bridge_events_module_idx").on(t.module, t.createdAt),
  ],
);





