// ─────────────────────────────────────────────────────────────────────────────
// Deposit claims — the channels the payment gateway does not cover.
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
//
// This lives in its own module rather than in db.ts so the money rule above is
// readable in one place, and so the one function that credits a wallet is easy
// to find and to test.
// ─────────────────────────────────────────────────────────────────────────────
import { and, desc, eq, sql } from "drizzle-orm";
import { atomic, db } from "./_core/db";
import * as s from "../drizzle/schema";
import { BANK_SWIFT_CODE, CRYPTO_NETWORKS, cryptoNetwork } from "../shared/gcc";
import { AppError, getCurrentAccount } from "./db";

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const fmtNum = (v: number): string => round4(v).toFixed(2);

/** The channels a claim can be filed on. */
export const DEPOSIT_CLAIM_CHANNELS = ["bank", "post_office", "crypto", "upi"] as const;
export type DepositClaimChannel = (typeof DEPOSIT_CLAIM_CHANNELS)[number];

/**
 * Where a consumer can actually send money, per channel.
 *
 * Read from configuration, never invented: the bank's own open current account
 * is the bank-transfer destination, and the administrator's saved crypto
 * addresses are the crypto destinations. A channel with no destination is
 * reported as unavailable rather than shown with a blank account number — a
 * deposit form that says "send to —" is worse than one that says "not open yet".
 */
export async function depositChannels() {
  const [account, cryptoRows] = await Promise.all([
    getCurrentAccount(),
    db
      .select({ network: s.cryptoAddresses.network, address: s.cryptoAddresses.address })
      .from(s.cryptoAddresses)
      .innerJoin(s.users, eq(s.users.id, s.cryptoAddresses.userId))
      .where(eq(s.users.role, "admin")),
  ]);

  const byNetwork = new Map(cryptoRows.map((r) => [r.network, r.address]));

  return {
    /** The bank's own account, or null when none is open. */
    bankAccount: account
      ? {
          accountNumber: account.accountNumber,
          holderName: account.holderName,
          // The bank's published SWIFT, so a deposit instruction can quote it.
          // Falls back to the canonical constant when the row predates the code
          // being recorded, rather than showing a blank where a wire needs one.
          swiftCode: account.swiftCode ?? BANK_SWIFT_CODE,
          status: account.status,
        }
      : null,
    /** One row per crypto network, with the address when one is saved. */
    crypto: CRYPTO_NETWORKS.map((n) => ({
      network: n.value,
      label: n.label,
      asset: n.asset,
      address: byNetwork.get(n.value) ?? null,
    })),
  };
}

/** A consumer's own claims, newest first. */
export async function listDepositClaims(userId: string) {
  return db
    .select()
    .from(s.depositClaims)
    .where(eq(s.depositClaims.userId, userId))
    .orderBy(desc(s.depositClaims.createdAt))
    .limit(50);
}

/**
 * Files a claim. Refuses an amount that is not positive, a reference too short
 * to identify a payment, and a crypto claim on a network with no receiving
 * address — that last one is a claim to an address the bank does not hold, which
 * could never be confirmed.
 */
export async function createDepositClaim(input: {
  userId: string;
  channel: string;
  network?: string | null;
  amount: number;
  reference: string;
  note?: string;
}) {
  const amount = round4(input.amount);
  if (!(amount > 0)) throw new AppError("Enter an amount greater than zero.");
  if (amount < 1) throw new AppError("The smallest deposit is 1 GCC.");

  const reference = input.reference?.trim() ?? "";
  if (reference.length < 4) {
    throw new AppError("Enter the payment reference (at least 4 characters) so the transfer can be found.");
  }
  if (reference.length > 120) throw new AppError("Keep the reference under 120 characters.");

  const channel = input.channel;
  if (!(DEPOSIT_CLAIM_CHANNELS as readonly string[]).includes(channel)) {
    throw new AppError("Choose a deposit channel.");
  }

  let network: string | null = null;
  let paidTo: string | null = null;

  if (channel === "crypto") {
    network = input.network?.trim().toLowerCase() ?? "";
    if (!cryptoNetwork(network)) throw new AppError("Choose a crypto network.");
    const { crypto } = await depositChannels();
    const row = crypto.find((c) => c.network === network);
    if (!row?.address) {
      throw new AppError(
        `The bank has no receiving address saved for ${row?.label ?? network} yet, so a deposit there could not be confirmed.`,
        "CONFLICT",
      );
    }
    paidTo = row.address;
  } else {
    const { bankAccount } = await depositChannels();
    if (!bankAccount) {
      throw new AppError(
        "The bank has not opened its receiving account yet, so a bank or post-office deposit cannot be confirmed. Use the payment gateway, or ask the administrator to open the current account.",
        "CONFLICT",
      );
    }
    paidTo = bankAccount.accountNumber;
  }

  const [row] = await db
    .insert(s.depositClaims)
    .values({
      userId: input.userId,
      channel,
      network,
      amount,
      reference,
      paidTo,
      note: input.note?.trim() || null,
      status: "pending",
    })
    .returning();
  return row;
}

/** Every claim, newest first, with the claimant's name and wallet for the queue. */
export async function listDepositClaimsAdmin() {
  return db
    .select({
      id: s.depositClaims.id,
      userId: s.depositClaims.userId,
      channel: s.depositClaims.channel,
      network: s.depositClaims.network,
      amount: s.depositClaims.amount,
      reference: s.depositClaims.reference,
      paidTo: s.depositClaims.paidTo,
      note: s.depositClaims.note,
      status: s.depositClaims.status,
      decisionNote: s.depositClaims.decisionNote,
      decidedAt: s.depositClaims.decidedAt,
      createdAt: s.depositClaims.createdAt,
      fullName: s.profiles.fullName,
      email: s.users.email,
      walletId: s.wallets.walletId,
      balance: s.wallets.balance,
    })
    .from(s.depositClaims)
    .leftJoin(s.profiles, eq(s.profiles.userId, s.depositClaims.userId))
    .leftJoin(s.users, eq(s.users.id, s.depositClaims.userId))
    .leftJoin(s.wallets, eq(s.wallets.userId, s.depositClaims.userId))
    .orderBy(desc(s.depositClaims.createdAt))
    .limit(200);
}

/**
 * Decides a claim. `credit` is the ONLY path from a claim to a balance, and it
 * is guarded on the claim still being `pending` — so a double click, or two
 * administrators deciding at once, credits once and the loser is told so rather
 * than crediting twice.
 *
 * `amount` lets the administrator credit what actually arrived, which is the
 * honest case when a transfer came in short. It may not exceed the claim.
 */
export async function decideDepositClaim(input: {
  id: string;
  adminUserId: string;
  decision: "credit" | "reject";
  amount?: number;
  note?: string;
}) {
  const [claim] = await db.select().from(s.depositClaims).where(eq(s.depositClaims.id, input.id)).limit(1);
  if (!claim) throw new AppError("That deposit claim was not found.", "NOT_FOUND");
  if (claim.status !== "pending") {
    throw new AppError(`That claim was already ${claim.status}.`, "CONFLICT");
  }

  const note = input.note?.trim() || null;

  if (input.decision === "reject") {
    const [row] = await db
      .update(s.depositClaims)
      .set({
        status: "rejected",
        decidedBy: input.adminUserId,
        decidedAt: new Date(),
        decisionNote: note,
      })
      .where(and(eq(s.depositClaims.id, input.id), eq(s.depositClaims.status, "pending")))
      .returning();
    if (!row) throw new AppError("That claim was already decided.", "CONFLICT");
    return { status: "rejected" as const, credited: 0, balanceAfter: null as number | null };
  }

  const claimed = num(claim.amount);
  const credit = input.amount === undefined ? claimed : round4(input.amount);
  if (!(credit > 0)) throw new AppError("The amount to credit must be greater than zero.");
  if (credit > claimed + 0.0001) {
    throw new AppError(
      `You cannot credit more than the ${fmtNum(claimed)} GCC claimed. Raise the claim instead of over-crediting it.`,
    );
  }

  const [w] = await db.select().from(s.wallets).where(eq(s.wallets.userId, claim.userId)).limit(1);
  if (!w) throw new AppError("No wallet for that account.", "NOT_FOUND");

  const after = num(w.balance) + credit;
  const channelLabel =
    claim.channel === "crypto"
      ? `Crypto · ${(claim.network ?? "").toUpperCase()}`
      : claim.channel === "post_office"
        ? "Post office"
        : claim.channel === "upi"
          ? "UPI"
          : "Bank transfer";

  const results = await atomic((d) => [
    // Guarded on `pending`: a second decision matches nothing and credits nothing.
    d
      .update(s.depositClaims)
      .set({
        status: "credited",
        decidedBy: input.adminUserId,
        decidedAt: sql`now()`,
        decisionNote: note,
      })
      .where(and(eq(s.depositClaims.id, input.id), eq(s.depositClaims.status, "pending")))
      .returning(),
    d
      .update(s.wallets)
      .set({ balance: sql`${s.wallets.balance} + ${credit}` })
      .where(eq(s.wallets.userId, claim.userId))
      .returning(),
    d.insert(s.ledger).values({
      userId: claim.userId,
      kind: "deposit",
      amount: credit,
      balanceAfter: after,
      counterparty: channelLabel,
      note: `Deposit claim · ${claim.reference}`,
      status: "completed",
    }),
  ]);

  const updated = results[0] as unknown as unknown[];
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new AppError("That claim was already decided.", "CONFLICT");
  }

  // Point the claim at the ledger row it wrote, so the deposit is traceable.
  const [ledgerRow] = await db
    .select({ id: s.ledger.id })
    .from(s.ledger)
    .where(and(eq(s.ledger.userId, claim.userId), eq(s.ledger.note, `Deposit claim · ${claim.reference}`)))
    .orderBy(desc(s.ledger.createdAt))
    .limit(1);
  if (ledgerRow) {
    await db.update(s.depositClaims).set({ ledgerId: ledgerRow.id }).where(eq(s.depositClaims.id, input.id));
  }

  return { status: "credited" as const, credited: credit, balanceAfter: after };
}
