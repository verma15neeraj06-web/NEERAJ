// ──────────────────────────────────────────────────────────────────────────────
// §2.7 — automatic cross-border refunds.
//
// A cross-border payment holds the member's coins the moment it is sent: the
// balance drops and the same amount moves into `reserved`. Those coins are only
// released for good when the payment actually completes. If it never completes,
// the member's money is sitting in a hold that nobody will ever clear — which is
// the worst outcome in the whole wallet, because the member can see the coins
// gone and has no way to get them back.
//
// THE RULE THIS FILE KEEPS: a cross-border payment that does not complete is
// refunded automatically, within 24 hours, without anyone having to ask. Three
// ways a payment fails to complete, and all three are covered:
//
//   1. FAILED — the gateway or the bank reported it could not be paid. Refunded
//      at once; there is nothing to wait for.
//   2. SERVICE NOT ACTIVATED — the rail the payment was sent on is not one the
//      bank can actually use. The payment can never complete, so holding the
//      coins is pointless. Refunded at once.
//   3. STILL PENDING — nobody has settled it and nobody has failed it. The
//      member must not be left waiting on a hold, so after the window it is
//      refunded regardless.
//
// The window is a CEILING, not a schedule: a payment that fails at minute one is
// refunded at minute one. Nothing here waits 24 hours to do what it can do now.
//
// This module is pure — no database, no clock of its own — so the decision is
// tested directly and the server and the page cannot disagree about it.
// ──────────────────────────────────────────────────────────────────────────────

/** How long a cross-border payment may stay pending before it is refunded. */
export const REFUND_WINDOW_MS = 24 * 60 * 60 * 1000;

/** The window in words, for the pages that promise it. */
export const REFUND_WINDOW_LABEL = "24 hours";

/** Why a payment is being refunded. Null when it is not. */
export type RefundReason = "failed" | "service_not_activated" | "pending_timeout";

/** The fields of a transfer this decision needs. Nothing else is read. */
export type RefundCandidate = {
  status: string;
  settlement?: string | null;
  rail?: string | null;
  createdAt: Date | string;
  /** Set once the sweep has refunded it, so a second pass cannot refund twice. */
  refundedAt?: Date | string | null;
};

export type RefundDecision = {
  refund: boolean;
  reason: RefundReason | null;
  /** How long it has been pending, in ms. Zero for a payment that never held. */
  ageMs: number;
};

/**
 * Is this cross-border payment one that must be refunded, and why?
 *
 * `liveRailIds` is the set of rails the bank has actually activated, and
 * `catalogueRailIds` is every rail the catalogue knows about. The two are needed
 * together because there are TWO rail namespaces in this app and they must not
 * be confused:
 *
 *   - the SEND rails (`bank`, `upi`, `crypto`, `gcc_wallet` …) — what a member
 *     picks on the cross-border form;
 *   - the CATALOGUE rails (`swift_gpi`, `sepa_instant`, `paypal` …) — what the
 *     bank connects to on the payment-rails board.
 *
 * "Service not activated" can only be said about a rail that is IN the
 * catalogue: a catalogue rail that is not live is a service the bank has not
 * connected, so a payment on it can never complete. A send rail is not in the
 * catalogue at all — its service is the gateway or the bank's own account — so
 * it is never called unactivated, and a pending payment on it is refunded only
 * by the 24-hour window. Without this distinction every ordinary gateway payment
 * would be refunded the instant it was sent, which would break the feature the
 * refund exists to protect.
 *
 * A `manual_fx` payment is treated as activated whatever the board says: on that
 * path the bank itself sends the local money from its own account, so the
 * service is the bank, not a third-party connection.
 */
export function refundDecision(
  t: RefundCandidate,
  liveRailIds: ReadonlySet<string>,
  now: Date = new Date(),
  catalogueRailIds: ReadonlySet<string> = new Set(),
): RefundDecision {
  const created = t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt);
  const ageMs = Number.isFinite(created.getTime()) ? Math.max(0, now.getTime() - created.getTime()) : 0;

  // Already refunded, or never held coins in the first place.
  if (t.refundedAt) return { refund: false, reason: null, ageMs };
  if (t.status === "returned" || t.status === "completed") {
    return { refund: false, reason: null, ageMs };
  }

  // 1. Failed outright — nothing to wait for.
  if (t.status === "failed") return { refund: true, reason: "failed", ageMs };

  // Only a pending payment is holding coins. Anything else is not ours to move.
  if (t.status !== "pending") return { refund: false, reason: null, ageMs };

  // 2. The service cannot complete it. Only a CATALOGUE rail can be unactivated;
  //    a manual settlement is the bank's own path and counts as activated.
  const manual = t.settlement === "manual_fx";
  const rail = t.rail ?? "";
  if (!manual && rail && catalogueRailIds.has(rail) && !liveRailIds.has(rail)) {
    return { refund: true, reason: "service_not_activated", ageMs };
  }

  // 3. Still pending past the window — the member must not be left holding it.
  if (ageMs >= REFUND_WINDOW_MS) return { refund: true, reason: "pending_timeout", ageMs };

  return { refund: false, reason: null, ageMs };
}

/** The sentence a member reads for each reason. */
export function refundReasonLabel(reason: RefundReason | null | undefined): string {
  switch (reason) {
    case "failed":
      return "The payment could not be completed, so your coins were returned.";
    case "service_not_activated":
      return "That payment service is not activated, so your coins were returned.";
    case "pending_timeout":
      return `The payment was not completed within ${REFUND_WINDOW_LABEL}, so your coins were returned.`;
    default:
      return "Your coins were returned.";
  }
}

/** How long is left before a pending payment is refunded, in ms. */
export function refundDueInMs(t: RefundCandidate, now: Date = new Date()): number {
  const created = t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt);
  if (!Number.isFinite(created.getTime())) return 0;
  return Math.max(0, REFUND_WINDOW_MS - (now.getTime() - created.getTime()));
}

/**
 * The countdown a member reads on a pending payment.
 *
 * Rounded UP to the next minute, so a payment with 30 seconds left reads
 * "Refunds in 1m" rather than "Refunds in 0m" — a countdown that says zero
 * while the coins are still held would be a lie in the other direction. Once
 * the window has passed it says the refund is due now, because the sweep runs
 * on the server's tick and the coins are on their way back.
 */
export function refundCountdownLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "Refund due now";
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) return minutes > 0 ? `Refunds in ${hours}h ${minutes}m` : `Refunds in ${hours}h`;
  return `Refunds in ${minutes}m`;
}
