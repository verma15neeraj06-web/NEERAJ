// ──────────────────────────────────────────────────────────────────────────────
// §6.9 — the pension, as arithmetic.
//
// The scheme says: "after resignation 50 % pension approved by admin per month".
// That sentence has three parts, and each one is a place this can go wrong:
//
//   1. **50 % of what?** Of the salary the account's last appointment was issued
//      with — not of the post's current salary, and not of the wallet balance.
//      An appointment is a contract at the figure it was issued with, so a
//      pension follows that figure. (The balance is a different thing entirely:
//      `acceptResignation` already converts 50 % of the balance into a pension
//      pot, and that is a one-off transfer, not the monthly payment.)
//
//   2. **Per month.** The payment is monthly, whatever frequency the salary was
//      paid on. A weekly salary of 700 GCC is 3,033.33 a month, and the pension
//      is half of THAT — not half of 700. Getting this wrong under-pays a weekly
//      appointment by a factor of four.
//
//   3. **Approved by admin.** Nothing here pays anything; it only says what the
//      payment would be. The server pays it in `accrue` for a resignation the
//      administrator has accepted, and the console shows this figure so the
//      decision is made against a number rather than a guess.
//
// Everything in this file is pure: no database, no clock, no I/O. The console's
// preview, the server's accrual and the tests all read these functions, so the
// figure an administrator is shown and the figure a consumer is paid cannot
// drift apart.
// ──────────────────────────────────────────────────────────────────────────────

import { SALARY_FREQUENCIES, frequencyDays, frequencyMonths } from "./gcc";

/** The share of the salary a pension pays. The scheme's 50 %. */
export const PENSION_SHARE = 0.5;

/** Four decimal places — the scale the money columns store. */
function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * The monthly equivalent of a salary paid on `frequency`.
 *
 * A month-based frequency divides by its own period (quarterly ÷ 3, yearly ÷ 12).
 * A day-based one (weekly) is converted by days: 7 days a week is 7 × 365/12 =
 * 30.4167 days a month, so a weekly salary is NOT a quarter of a monthly one —
 * it is 4.345 weeks a month. Using 4 would under-pay by 8 %.
 *
 * Returns 0 for a frequency this build does not know, rather than guessing a
 * period: a made-up divisor would produce a pension nobody can check.
 */
export function monthlySalary(salaryAmount: number, frequency: string): number {
  const amount = Number(salaryAmount);
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  // `frequencyMonths` falls back to 1 for a value it does not know, which would
  // silently price an unrecognised frequency as monthly. Check membership first:
  // a made-up period produces a pension nobody can check.
  if (!SALARY_FREQUENCIES.some((f) => f.value === frequency)) return 0;

  const months = frequencyMonths(frequency);
  if (months > 0) return round4(amount / months);

  const days = frequencyDays(frequency);
  if (days > 0) return round4((amount * (365 / 12)) / days);

  return 0;
}

/**
 * The monthly pension for one post: 50 % of its salary, expressed monthly.
 *
 * This is the figure the console previews and the figure the server pays. It is
 * deliberately a function of the SALARY and its FREQUENCY, not of a post name —
 * a post's salary can be changed, and the pension of an appointment already
 * issued must not move with it.
 */
export function monthlyPension(salaryAmount: number, frequency: string): number {
  return round4(monthlySalary(salaryAmount, frequency) * PENSION_SHARE);
}

/** The yearly pension, for a summary line. Twelve monthly payments. */
export function yearlyPension(salaryAmount: number, frequency: string): number {
  return round4(monthlyPension(salaryAmount, frequency) * 12);
}

export type PensionPreviewRow = {
  post: string;
  /** The salary fixed for the post, or null when the administrator has not set one. */
  salaryAmount: number | null;
  frequency: string | null;
  /** The salary expressed monthly, or null when there is no salary to convert. */
  monthlySalary: number | null;
  /** 50 % of the monthly salary — what a resignation on this post would pay. */
  monthlyPension: number | null;
  yearlyPension: number | null;
  /** How many active appointments this post covers, so the cost is visible. */
  activeAppointments: number;
  /**
   * What the post costs the bank a month in pension IF every active appointment
   * on it resigned. Not a forecast — a ceiling, and labelled as one in the UI.
   */
  monthlyPensionIfAllResign: number | null;
};

/**
 * The preview for one post.
 *
 * A post with no salary returns nulls rather than zeros, for the same reason the
 * salary panel says "not set": zero is a real pension and a wrong one, and a
 * preview that showed 0.00 would read as "this post pays nothing" when the truth
 * is that nobody has decided yet.
 */
export function pensionPreviewForPost(input: {
  post: string;
  salaryAmount: number | null;
  frequency: string | null;
  activeAppointments: number;
}): PensionPreviewRow {
  const hasSalary = input.salaryAmount !== null && input.salaryAmount > 0 && !!input.frequency;

  if (!hasSalary) {
    return {
      post: input.post,
      salaryAmount: input.salaryAmount,
      frequency: input.frequency,
      monthlySalary: null,
      monthlyPension: null,
      yearlyPension: null,
      activeAppointments: input.activeAppointments,
      monthlyPensionIfAllResign: null,
    };
  }

  const monthly = monthlySalary(input.salaryAmount as number, input.frequency as string);
  const pension = monthlyPension(input.salaryAmount as number, input.frequency as string);

  return {
    post: input.post,
    salaryAmount: input.salaryAmount,
    frequency: input.frequency,
    monthlySalary: monthly,
    monthlyPension: pension,
    yearlyPension: round4(pension * 12),
    activeAppointments: input.activeAppointments,
    monthlyPensionIfAllResign: round4(pension * input.activeAppointments),
  };
}

export type PensionPreview = {
  rows: PensionPreviewRow[];
  /** Posts with a salary fixed, and posts still waiting for one. */
  priced: number;
  unpriced: number;
  /** The monthly pension bill if every active appointment on a priced post resigned. */
  monthlyIfAllResign: number;
  /** The same, a year. */
  yearlyIfAllResign: number;
  /** Active appointments on posts with no salary — they would pay nothing today. */
  appointmentsOnUnpricedPosts: number;
};

/** The whole preview, across every post the scheme offers. */
export function pensionPreview(rows: PensionPreviewRow[]): PensionPreview {
  const priced = rows.filter((r) => r.monthlyPension !== null);
  const unpriced = rows.filter((r) => r.monthlyPension === null);

  const monthly = round4(
    priced.reduce((a, r) => a + (r.monthlyPensionIfAllResign ?? 0), 0),
  );

  return {
    rows,
    priced: priced.length,
    unpriced: unpriced.length,
    monthlyIfAllResign: monthly,
    yearlyIfAllResign: round4(monthly * 12),
    appointmentsOnUnpricedPosts: unpriced.reduce((a, r) => a + r.activeAppointments, 0),
  };
}
