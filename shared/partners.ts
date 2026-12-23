// ──────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the acceptance network's partner sectors.
//
// The sector list is a starting point, not a closed set. A partner may be in a
// sector the list does not name — a co-operative, a municipal utility, a trade
// body — and refusing to record it would mean either filing it under the wrong
// sector or not recording the partner at all. So the form offers the list AND a
// manual entry, and this module holds the two rules that keep that honest:
//
//   • a sector is trimmed and length-checked, so "  Retail  " and "Retail" are
//     the same sector rather than two;
//   • the options offered are the built-in list PLUS every sector already in
//     use, so a sector typed once is selectable next time instead of being
//     retyped (and mistyped) into a near-duplicate.
//
// Pure: no database, no I/O. The form and any future export read the same rule.
// ──────────────────────────────────────────────────────────────────────────────

import { SECTORS } from "./gcc";

/** The longest a sector name may be. Matches the router's zod bound. */
export const SECTOR_MAX_LENGTH = 80;

/** The value the select uses to mean "I will type my own". */
export const CUSTOM_SECTOR_VALUE = "__custom__";

export type SectorProblem = { message: string };

/**
 * The sector options to offer: the built-in list first, then any sector already
 * in use that the list does not name, in the order they were first seen.
 *
 * Case-insensitive de-duplication, so a partner filed under "retail" does not
 * add a second "Retail" option beside the built-in one.
 */
export function sectorOptions(used: (string | null | undefined)[] = []): string[] {
  const seen = new Set(SECTORS.map((s) => s.toLowerCase()));
  const extra: string[] = [];
  for (const raw of used) {
    const value = normalizeSector(raw);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    extra.push(value);
  }
  return [...SECTORS, ...extra];
}

/** Trims a sector name. Returns "" for a null/blank value. */
export function normalizeSector(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

/**
 * The rule for a sector name. Returns null when it is acceptable, or the reason
 * it is not.
 *
 * A sector is free text, so the only things to refuse are the ones that would
 * store something unusable: nothing at all, or a name too long for the column.
 */
export function sectorProblem(value: string | null | undefined): SectorProblem | null {
  const name = normalizeSector(value);
  if (!name) return { message: "Enter the sector, or choose one from the list." };
  if (name.length > SECTOR_MAX_LENGTH) {
    return { message: `A sector name cannot be longer than ${SECTOR_MAX_LENGTH} characters.` };
  }
  return null;
}

/**
 * Resolves what the form should submit: the chosen option, or the typed value
 * when the custom option is selected. Returns the normalized sector, or null
 * when the choice is not usable — the caller shows `sectorProblem`'s message.
 */
export function resolveSector(choice: string, custom: string): string | null {
  const value = choice === CUSTOM_SECTOR_VALUE ? custom : choice;
  return sectorProblem(value) ? null : normalizeSector(value);
}
