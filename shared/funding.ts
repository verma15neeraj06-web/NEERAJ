/**
 * §6.11 — what the built-in bank account must hold to serve the scheme's
 * population.
 *
 * The scheme is written for a population, not for the handful of accounts that
 * exist today: "50 billion consumers multiplied by the schemes mentioned in the
 * application". This module turns that sentence into one number the bank can be
 * funded to, and — more importantly — into the arithmetic behind it, so the
 * console can show its working instead of asserting a total.
 *
 * Two rules govern everything here:
 *
 * 1. **A scheme's cost is its rate times its period, per consumer.** Living
 *    support is 7 GCC/hour, so one consumer costs 7 × 24 × 365 a year. Nothing
 *    is annualised by a made-up "average month"; the periods are the ones the
 *    scheme states.
 *
 * 2. **A ceiling is not a cost.** The emergency fund (2 trillion per country)
 *    and the award fund (1 trillion) are one-off reserves, not per-consumer
 *    recurring payments. They are added once, at their stated size, and are
 *    never multiplied by the population — multiplying a 2-trillion country
 *    ceiling by 50 billion consumers would produce a number with no meaning.
 *
 * Salary and pension are the two streams that cannot be derived from a rate:
 * salary is fixed per post by the administrator, and pension is 50% of it. They
 * are therefore reported as *unpriced* until the administrator sets the posts,
 * and the funding total says so rather than quietly leaving them out.
 */

/** The population the scheme is written for. */
export const SCHEME_POPULATION = 50_000_000_000;

/**
 * The horizon the account is funded for, in years.
 *
 * The scheme is written for a population over a long life, not for one budget
 * year: "50 billion consumers multiplied by the schemes" has to cover 500 years.
 * The recurring streams are therefore multiplied by this, and the console says
 * which horizon it used so a figure is never read as an annual one.
 */
export const SCHEME_YEARS = 500;

/** Hours in a year, for the hourly living-support stream. */
const HOURS_PER_YEAR = 24 * 365;
/** Days in a year, for the daily plantation stream. */
const DAYS_PER_YEAR = 365;

export type FundingInputs = {
  /** GCC per hour, per consumer. */
  hourlyRate: number;
  /** GCC per day, per consumer. */
  dailyPlantation: number;
  /** The emergency reserve, already summed across countries. */
  emergencyFund: number;
  /** The award reserve. */
  awardFund: number;
  /** Population to fund for. Defaults to the scheme's 50 billion. */
  population?: number;
  /** Years to fund for. Defaults to the scheme's 500. */
  years?: number;
};

export type FundingLine = {
  key: "living" | "plantation" | "emergency" | "award";
  label: string;
  /** The rate as the scheme states it, e.g. "7 GCC/hour". */
  rate: string;
  /** What one consumer costs a year, or null for a one-off reserve. */
  perConsumerYear: number | null;
  /** The line's total. */
  total: number;
  /** True for the two one-off reserves, which are not multiplied. */
  oneOff: boolean;
  /** How the total was reached, in words, for the console to show. */
  working: string;
};

export type FundingPlan = {
  population: number;
  /** The horizon the recurring streams are funded for. */
  years: number;
  lines: FundingLine[];
  /** Recurring scheme cost for ONE year across the population. */
  recurringYear: number;
  /** Recurring scheme cost across the whole horizon (recurringYear × years). */
  recurringTotal: number;
  /** The one-off reserves. */
  reserves: number;
  /** recurringTotal + reserves — what the account must hold. */
  required: number;
  /**
   * Streams the scheme pays that no rate can price: salary (fixed per post) and
   * pension (50% of it). Named so the console can say what is NOT in the total.
   */
  unpriced: string[];
};

/**
 * The funding plan. Pure arithmetic — no database, no clock — so the console,
 * the server and the tests all compute the same figure from the same inputs.
 */
export function fundingPlan(input: FundingInputs): FundingPlan {
  const population = input.population ?? SCHEME_POPULATION;
  const years = input.years ?? SCHEME_YEARS;

  const livingPerYear = input.hourlyRate * HOURS_PER_YEAR;
  const plantationPerYear = input.dailyPlantation * DAYS_PER_YEAR;

  // Per consumer over the whole horizon, then across the population.
  const livingPerConsumer = livingPerYear * years;
  const plantationPerConsumer = plantationPerYear * years;

  const livingTotal = livingPerConsumer * population;
  const plantationTotal = plantationPerConsumer * population;

  const lines: FundingLine[] = [
    {
      key: "living",
      label: "Living support scheme",
      rate: `${input.hourlyRate} GCC/hour`,
      perConsumerYear: livingPerYear,
      total: livingTotal,
      oneOff: false,
      working: `${input.hourlyRate} × 24 hours × 365 days = ${livingPerYear.toLocaleString("en-US")} GCC per consumer a year × ${years} years = ${livingPerConsumer.toLocaleString("en-US")}, × ${population.toLocaleString("en-US")} consumers`,
    },
    {
      key: "plantation",
      label: "Plantation scheme",
      rate: `${input.dailyPlantation} GCC/day`,
      perConsumerYear: plantationPerYear,
      total: plantationTotal,
      oneOff: false,
      working: `${input.dailyPlantation} × 365 days = ${plantationPerYear.toLocaleString("en-US")} GCC per consumer a year × ${years} years = ${plantationPerConsumer.toLocaleString("en-US")}, × ${population.toLocaleString("en-US")} consumers`,
    },
    {
      key: "emergency",
      label: "Emergency fund",
      rate: "2 trillion per country",
      perConsumerYear: null,
      total: input.emergencyFund,
      oneOff: true,
      working: `2 trillion × every country = ${input.emergencyFund.toLocaleString("en-US")} GCC, held once — not multiplied by the population or the horizon`,
    },
    {
      key: "award",
      label: "Award fund",
      rate: "1 trillion",
      perConsumerYear: null,
      total: input.awardFund,
      oneOff: true,
      working: `${input.awardFund.toLocaleString("en-US")} GCC, held once — not multiplied by the population or the horizon`,
    },
  ];

  // `recurringYear` is ONE year across the population; the line totals above are
  // already the whole horizon, so this must not be derived from them or the
  // horizon would be applied twice.
  const recurringYear = (livingPerYear + plantationPerYear) * population;
  const recurringTotal = recurringYear * years;
  const reserves = input.emergencyFund + input.awardFund;

  return {
    population,
    years,
    lines,
    recurringYear,
    recurringTotal,
    reserves,
    required: recurringTotal + reserves,
    unpriced: [
      "Salary — fixed per post by the administrator, so it has no rate to multiply",
      "Pension — 50% of the post's salary, so it follows the salary that is set",
    ],
  };
}

/**
 * The shortfall between what the account holds and what the plan requires.
 * Negative means the account is short; zero or above means it is covered.
 */
export function fundingShortfall(plan: FundingPlan, balance: number): number {
  return balance - plan.required;
}
