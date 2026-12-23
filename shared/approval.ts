// ── §7 — the approval gate's rules, as pure data and pure functions ──────────
//
// The gate itself lives in `server/routers.ts` (a tRPC middleware on
// `protectedProcedure`, which `adminProcedure` builds on). This module holds the
// part that must be identical on the server and on the page: WHICH procedures
// are held, and how each one is named to a human.
//
// Keeping the list here rather than inline in the middleware is what makes the
// gate testable without a database, and what lets the approvals page say
// "Plantation rate" instead of "admin.setPlantationRate".

/** How wide the gate is. `admin` is the default; `all` is the widening. */
export const APPROVAL_SCOPES = ["admin", "all"] as const;
export type ApprovalScope = (typeof APPROVAL_SCOPES)[number];

export const DEFAULT_APPROVAL_SCOPE: ApprovalScope = "admin";

export function isApprovalScope(v: unknown): v is ApprovalScope {
  return typeof v === "string" && (APPROVAL_SCOPES as readonly string[]).includes(v);
}

/**
 * The gate's own controls. These are NEVER held, whatever the scope.
 *
 * If they were, the gate would deadlock: approving a change would itself be a
 * change waiting for approval, and nobody could ever nominate the first
 * approver. They are also the only procedures a non-approver administrator is
 * refused outright (see `routers.ts`), so the gate cannot be widened or
 * re-pointed by the person it is meant to hold.
 */
export const UNGATED_PATHS: ReadonlySet<string> = new Set([
  "admin.approveChangeRequest",
  "admin.rejectChangeRequest",
  "admin.nominateApprover",
  "admin.setApprovalScope",
]);

/**
 * ── §7.1 — coin publishing is exempt from the gate ──────────────────────────
 *
 * The bank always publishes the coin. A coin release is the bank putting coin
 * into circulation — a distribution run, an award, an emergency release, the
 * genesis funding — and it is published automatically, without waiting for the
 * Ex Site Quality Manager. Every OTHER administrative change stays held.
 *
 * This is an exemption from the gate, not a bypass of it: `isGatedPath` returns
 * false for these paths at BOTH scopes, so the middleware never writes a change
 * request and the procedure body runs. It is enforced server-side, in the same
 * function the middleware consults, so it holds for every coin release path —
 * including one added later (see `isCoinPublishingPath`).
 */
export const COIN_PUBLISHING_PATHS: ReadonlySet<string> = new Set([
  // The distribution tick: living support, plantation, salary and pension
  // credits — the bank's ordinary coin release.
  "admin.runDistributionNow",
  // Coin issued as an award.
  "admin.issueAward",
  // Coin released to a country's accounts from the emergency fund.
  "admin.transferEmergency",
  "admin.allocateEmergency",
  // The scheme funds credited at genesis.
  "admin.ensureGenesisFunding",
]);

/** The verbs a coin release is named with, so a later one is recognised. */
const COIN_RELEASE_VERB = /^(release|publish|issue|mint|distribute|emit)/i;
/** The noun that marks a procedure as being about the coin. */
const COIN_NOUN = /coin/i;

/**
 * Is this procedure a coin release, and therefore published without approval?
 *
 * Two ways to qualify, and the second is what makes the exemption hold for a
 * procedure added later:
 *
 * 1. It is one of the known coin-release paths above.
 * 2. It is NAMED as a coin release — a leaf segment that starts with a release
 *    verb and mentions the coin (`admin.releaseCoinToCountry`,
 *    `coinBank.publishCoin`, `admin.issueCoinBatch`). A new coin-release
 *    procedure written to that convention is exempt the moment it exists, with
 *    no list to remember to update.
 *
 * The convention is deliberately narrow: the verb must be the FIRST word of the
 * leaf and the coin must be named. `admin.issuePasswordReset` (verb, no coin)
 * and `admin.setCoinPrice` (coin, no release verb) are both still held.
 */
export function isCoinPublishingPath(path: string): boolean {
  if (COIN_PUBLISHING_PATHS.has(path)) return true;

  const segments = path.split(".").filter(Boolean);
  if (segments.length < 2) return false;
  const head = segments[0] ?? "";
  const leaf = segments[segments.length - 1] ?? "";

  if (!COIN_RELEASE_VERB.test(leaf)) return false;
  // The coin must be named — in the leaf, or in the router it lives on.
  return COIN_NOUN.test(leaf) || COIN_NOUN.test(head);
}

/**
 * Every administrative mutation the gate holds at the default scope.
 *
 * This is the list the user asked for, spelled out: rates and scheme settings,
 * funding the bank, payouts, opening/closing the current account, appointing and
 * resigning, awards, emergency releases, official addresses, activating or
 * deactivating accounts, deposit confirmations, password resets.
 *
 * A procedure added later is NOT automatically here — but it IS automatically
 * held if it is an `adminProcedure` mutation, because the middleware gates by
 * "is this an admin mutation" first and consults this list only to name it. See
 * `isGatedPath` below: an unknown admin mutation is held, not let through.
 */
export const ADMIN_GATED_PATHS: ReadonlySet<string> = new Set([
  // rates and scheme settings
  "admin.updateSettings",
  "admin.setPlantationRate",
  "admin.setAccountPlantationRate",
  "admin.setFundingHorizon",
  "admin.setDistributionInterval",
  "admin.setSalaryPost",
  "admin.clearSalaryPost",
  "admin.setQuality",
  // funding the bank
  "admin.fundToPlan",
  "admin.fundCurrentAccount",
  "admin.mapReserve",
  "admin.withdrawReserve",
  "admin.sweepCaps",
  // the current account
  "admin.openCurrentAccount",
  "admin.closeCurrentAccount",
  "admin.setSwiftCode",
  // appointing and resigning
  "admin.appoint",
  "admin.appointSelf",
  "admin.endAppointment",
  "admin.decideResignation",
  // awards and emergency releases
  //
  // §7.1 — `admin.issueAward`, `admin.allocateEmergency` and
  // `admin.transferEmergency` are NOT here: the bank always publishes the coin,
  // so they are exempt from the gate (see COIN_PUBLISHING_PATHS). They are
  // listed in that set instead, which is what keeps them out of the gate.
  // official addresses
  "admin.setOfficialEmails",
  // accounts
  "admin.activateAccount",
  "admin.deactivateAccount",
  "admin.clearLockout",
  // password resets
  "admin.issuePasswordReset",
  "admin.rejectPasswordReset",
  // referrals, partners, complaints
  "admin.payPendingReferrals",
  "admin.addPartner",
  "admin.removePartner",
  "admin.decideComplaint",
  "admin.answerSupportRequest",
  // gateway, FX and cross-border administration
  "gatewayAdmin.sendTestWebhook",
  "gatewayAdmin.syncPayout",
  "gatewayAdmin.settleManualPayout",
  "gatewayAdmin.setFxRateSource",
  "gatewayAdmin.refreshFxRates",
  "gatewayAdmin.setFxRate",
  "gatewayAdmin.deleteFxRate",
  "crossBorderAdmin.setLimit",
  "crossBorderAdmin.setAccountCap",
  "crossBorderAdmin.settle",
  // deposit confirmations
  "depositAdmin.decide",
  // payment rails
  "admin.setRail",
  "admin.disconnectRail",
  "admin.connectAllRails",
  // member photo ID cards — a card is a document, not a coin release, so it is
  // held like every other administrative change (§7.1 does not reach it).
  "admin.issueIdCard",
  "admin.revokeIdCard",
  "admin.declineIdCardRenewal",
]);

/**
 * Consumer mutations the gate holds once the quality manager widens it to `all`.
 *
 * These are the ones that move a consumer's money or change their account. Two
 * things are deliberately NOT here, and the settings page says so:
 *
 * - `files.*` — an upload is not a change to the app's state that anyone needs
 *   to approve, and holding it would break every attachment form.
 * - `gateway.startDeposit` / `gateway.confirmDeposit` — the money has already
 *   left the consumer's bank by the time these run. Holding the credit would
 *   strand a real payment with no one to release it, which is worse than the
 *   risk the gate exists to cover.
 */
export const CONSUMER_GATED_PATHS: ReadonlySet<string> = new Set([
  "wallet.transfer",
  "wallet.withdraw",
  "wallet.advance",
  "wallet.repayAdvance",
  "wallet.setPlantationRate",
  "wallet.updateNominee",
  "wallet.saveCryptoAddress",
  "wallet.deleteCryptoAddress",
  "wallet.resign",
  "wallet.fileComplaint",
  "wallet.fileSupportRequest",
  "crossBorder.send",
  "crossBorder.cancel",
  "deposit.claim",
  "gateway.startPayout",
  "gateway.syncPayout",
  "gateway.removeDestination",
  "gateway.setDefaultDestination",
]);

/** Human names for the procedures, so the approvals page reads like English. */
const ACTION_LABELS: Record<string, string> = {
  "admin.updateSettings": "Scheme settings",
  "admin.setPlantationRate": "Plantation rate",
  "admin.setAccountPlantationRate": "One account's plantation rate",
  "admin.setFundingHorizon": "Funding horizon",
  "admin.setDistributionInterval": "Distribution interval",
  "admin.setSalaryPost": "A post's salary",
  "admin.clearSalaryPost": "Clear a post's salary",
  "admin.setQuality": "Quality index",
  "admin.fundToPlan": "Fund the bank to plan",
  "admin.fundCurrentAccount": "Fund the current account",
  "admin.ensureGenesisFunding": "Credit the scheme funds",
  "admin.runDistributionNow": "Run a distribution now",
  "admin.mapReserve": "Map the reserve",
  "admin.withdrawReserve": "Withdraw from the reserve",
  "admin.sweepCaps": "Sweep balances over the cap",
  "admin.openCurrentAccount": "Open the current account",
  "admin.closeCurrentAccount": "Close the current account",
  "admin.setSwiftCode": "SWIFT code",
  "admin.appoint": "Appoint someone",
  "admin.appointSelf": "Appoint yourself",
  "admin.endAppointment": "End an appointment",
  "admin.decideResignation": "Decide a resignation",
  "admin.issueAward": "Issue an award",
  "admin.allocateEmergency": "Allocate the emergency fund",
  "admin.transferEmergency": "Transfer from the emergency fund",
  "admin.setOfficialEmails": "Official email addresses",
  "admin.activateAccount": "Activate an account",
  "admin.deactivateAccount": "Deactivate an account",
  "admin.clearLockout": "Clear a login lockout",
  "admin.issuePasswordReset": "Issue a password reset",
  "admin.rejectPasswordReset": "Reject a password reset",
  "admin.payPendingReferrals": "Pay pending referrals",
  "admin.addPartner": "Add a partner",
  "admin.removePartner": "Remove a partner",
  "admin.decideComplaint": "Decide a complaint",
  "admin.answerSupportRequest": "Answer a support request",
  "gatewayAdmin.sendTestWebhook": "Send a test webhook",
  "gatewayAdmin.syncPayout": "Sync a payout",
  "gatewayAdmin.settleManualPayout": "Settle a manual payout",
  "gatewayAdmin.setFxRateSource": "FX rate source",
  "gatewayAdmin.refreshFxRates": "Refresh FX rates",
  "gatewayAdmin.setFxRate": "Set an FX rate",
  "gatewayAdmin.deleteFxRate": "Delete an FX rate",
  "crossBorderAdmin.setLimit": "A cross-border rail limit",
  "crossBorderAdmin.setAccountCap": "The cross-border daily cap",
  "crossBorderAdmin.settle": "Settle a cross-border transfer",
  "depositAdmin.decide": "Confirm a deposit claim",
  "admin.setRail": "Update a payment rail",
  "admin.disconnectRail": "Disconnect a payment rail",
  "admin.connectAllRails": "Connect all world payment rails",
  "admin.issueIdCard": "Issuing a member photo ID card",
  "admin.revokeIdCard": "Revoking a member photo ID card",
  "admin.declineIdCardRenewal": "Declining a card renewal request",
  "wallet.transfer": "A wallet transfer",
  "wallet.withdraw": "A withdrawal",
  "wallet.advance": "An advance",
  "wallet.repayAdvance": "An advance repayment",
  "wallet.setPlantationRate": "A consumer's plantation rate",
  "wallet.updateNominee": "A nominee change",
  "wallet.saveCryptoAddress": "A crypto address",
  "wallet.deleteCryptoAddress": "Deleting a crypto address",
  "wallet.resign": "A resignation",
  "wallet.fileComplaint": "A complaint",
  "wallet.fileSupportRequest": "A support request",
  "crossBorder.send": "A cross-border send",
  "crossBorder.cancel": "Cancelling a cross-border send",
  "deposit.claim": "A deposit claim",
  "gateway.startPayout": "A payout",
  "gateway.syncPayout": "Syncing a payout",
  "gateway.removeDestination": "Removing a payout destination",
  "gateway.setDefaultDestination": "A default payout destination",
};

/** A readable name for a held action; falls back to the raw path. */
export function actionLabel(path: string): string {
  return ACTION_LABELS[path] ?? path;
}

/**
 * Is this procedure held, given the stored scope?
 *
 * The rule is deliberately fail-closed for administrative mutations: an
 * `admin.*` / `*Admin.*` mutation that is not in the list is STILL held, because
 * the alternative — a new administrative procedure silently escaping the gate
 * because someone forgot to add it — is exactly the failure the gate exists to
 * prevent. The list is used to name it, not to decide whether it is held.
 *
 * Consumer mutations are the opposite: they are held only when named, because
 * the default scope is `admin` and a consumer's own money is theirs.
 */
export function isGatedPath(path: string, scope: ApprovalScope): boolean {
  if (UNGATED_PATHS.has(path)) return false;
  // §7.1 — the bank always publishes the coin. Exempt at BOTH scopes, so
  // widening the gate to everything does not start holding coin releases.
  if (isCoinPublishingPath(path)) return false;
  if (ADMIN_GATED_PATHS.has(path)) return true;
  if (CONSUMER_GATED_PATHS.has(path)) return scope === "all";
  // An administrative mutation nobody listed: hold it. A consumer mutation
  // nobody listed: leave it alone.
  return isAdministrativePath(path);
}

/** `admin.x`, `gatewayAdmin.x`, `crossBorderAdmin.x`, `depositAdmin.x`. */
export function isAdministrativePath(path: string): boolean {
  const head = path.split(".")[0] ?? "";
  return head === "admin" || head.endsWith("Admin");
}

/** The message a held caller sees. It must not read as if the change happened. */
export function heldMessage(label: string): string {
  return (
    `Held for approval: ${label}. Nothing has changed yet — the Ex Site Quality Manager ` +
    `must approve it on the Approvals page before it takes effect.`
  );
}

/**
 * The coin-publishing exemption, in words, for the settings and approvals pages.
 *
 * It is stated on screen because an exemption nobody can see is indistinguishable
 * from a gate that is not working.
 */
export const COIN_PUBLISHING_NOTE =
  "Coin publishing is exempt: the bank always publishes the coin. A distribution run, an award, " +
  "an emergency release and the genesis funding are published automatically, without waiting for " +
  "approval — at either scope. Every other administrative change is still held.";

/** The scope, in words, for the settings page. */
export function approvalScopeLabel(scope: ApprovalScope): string {
  return scope === "all"
    ? "Everything — administrative changes and consumer transfers, withdrawals and other account changes"
    : "Administrative changes only — a consumer moving their own money stays theirs";
}
