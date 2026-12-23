// ────────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the funds the bank's current account holds, and
// the rails a permitted payout can leave by.
//
// The current account is ONE pot: living support, plantation, salary, awards and
// the emergency fund all sit in it, which is what makes it usable for paying
// people out. That is deliberate — a bank that had to move money between five
// accounts before every payout would not be an operating account.
//
// What keeps that honest is `fund` on every movement. The account's balance is
// the sum of its streams, and a payout names the stream it draws on, so the
// question "how much of this is the emergency fund?" always has an answer.
//
// A consumer may withdraw only what the scheme permits them to withdraw. That is
// not the same as their whole balance: an advance is borrowed money and a
// pending credit is not yet theirs. `withdrawableFrom` is the one rule for that,
// shared by the wallet page and the server so the number shown and the number
// enforced cannot drift.
// ────────────────────────────────────────────────────────────────────────────────

/** The streams the current account holds. `other` is the bank's own cash. */
export const BANK_FUNDS = [
  { value: "living", label: "Living support scheme" },
  { value: "plantation", label: "Plantation scheme" },
  { value: "salary", label: "Salary" },
  { value: "award", label: "Award fund" },
  { value: "emergency", label: "Emergency fund" },
  { value: "other", label: "Bank's own funds" },
] as const;

export type BankFund = (typeof BANK_FUNDS)[number]["value"];

export const BANK_FUND_VALUES = BANK_FUNDS.map((f) => f.value) as unknown as [BankFund, ...BankFund[]];

export function bankFundLabel(fund: string | null | undefined): string {
  return BANK_FUNDS.find((f) => f.value === fund)?.label ?? "Bank's own funds";
}

/**
 * How a payout leaves the bank.
 *
 * `gcc_wallet` is the only rail that settles inside this application — a
 * GCC-to-GCC transfer credits the recipient's wallet and is done. The other
 * three are instructions: the bank records that it paid, and the money moves at
 * the bank, the post office or the chain. The app must never say a bank transfer
 * has "arrived" when all it did was record the instruction.
 */
export const PAYOUT_RAILS = [
  { value: "bank", label: "Bank account", settles: false },
  { value: "upi", label: "UPI handle", settles: false },
  { value: "card", label: "Card network (Visa / Mastercard / RuPay)", settles: false },
  { value: "post_office", label: "Post office account", settles: false },
  { value: "gcc_wallet", label: "GCC wallet (GCC to GCC)", settles: true },
  { value: "crypto", label: "Cryptocurrency wallet", settles: false },
] as const;

export type PayoutRail = (typeof PAYOUT_RAILS)[number]["value"];

export const PAYOUT_RAIL_VALUES = PAYOUT_RAILS.map((r) => r.value) as unknown as [
  PayoutRail,
  ...PayoutRail[],
];

export function payoutRailLabel(rail: string | null | undefined): string {
  return PAYOUT_RAILS.find((r) => r.value === rail)?.label ?? "Bank account";
}

/** True only for the rail that actually moves money inside this app. */
export function railSettlesHere(rail: string | null | undefined): boolean {
  return PAYOUT_RAILS.find((r) => r.value === rail)?.settles === true;
}

/**
 * What a consumer may actually withdraw.
 *
 * Their balance, less any outstanding advance — borrowed money is not theirs to
 * withdraw, and letting it out would turn the advance into free cash. Never
 * negative: a balance below the advance reports zero, not a debt the form would
 * try to withdraw.
 */
export function withdrawableFrom(input: { balance: number; advanceOutstanding: number }): number {
  const balance = Number(input.balance) || 0;
  const advance = Number(input.advanceOutstanding) || 0;
  const left = balance - advance;
  return left > 0 ? Math.round(left * 10000) / 10000 : 0;
}

/** Why a withdrawal cannot be made, or null. Shared by the form and the server. */
export function withdrawalProblem(input: {
  amount: number;
  withdrawable: number;
  destination: string;
  rail: string;
}): string | null {
  const amount = Number(input.amount) || 0;
  if (!(amount > 0)) return "Enter an amount greater than zero.";
  if (!PAYOUT_RAILS.some((r) => r.value === input.rail)) {
    return "Choose how the money should be paid out.";
  }
  if (!(input.destination ?? "").trim()) {
    return input.rail === "gcc_wallet"
      ? "Enter the GCC wallet ID the money should go to."
      : input.rail === "upi"
        ? "Enter the UPI handle (e.g. name@bank)."
        : input.rail === "card"
          ? "Enter the card number or card token reference."
          : "Enter the account or wallet the money should be paid into.";
  }
  if (amount > input.withdrawable + 0.00005) {
    return `You can withdraw up to ${input.withdrawable.toFixed(2)} GCC — the rest of your balance is an outstanding advance.`;
  }
  return null;
}
