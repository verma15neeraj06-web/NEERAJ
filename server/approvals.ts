// ── §7 — the approval gate's data layer ──────────────────────────────────────
//
// A held change is a ROW, not a flag on a change that already happened. The gate
// middleware in `routers.ts` writes the row and returns; the procedure body never
// runs. Approving replays the stored (path, input) through the real router, so
// the same validation and the same money paths apply as if the caller had done it
// directly.
//
// Everything here is deliberately small and boring: the interesting decisions
// (what is held, how it is named) live in `shared/approval.ts`, and the
// enforcement lives in the middleware.
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "./_core/db";
import * as s from "../drizzle/schema";
import { AppError } from "./db";
import { isApprovalScope, type ApprovalScope } from "../shared/approval";

export type ChangeRequestStatus = "pending" | "approved" | "rejected" | "failed";

export type ApprovalPolicy = {
  /** Null means nobody is designated, and the gate is OFF. */
  approverUserId: string | null;
  approverEmail: string | null;
  approverName: string | null;
  scope: ApprovalScope;
  /** True when the gate is actually enforcing anything. */
  active: boolean;
};

/**
 * The policy, read from the singleton settings row.
 *
 * `active` is the single fact the middleware and the console both branch on: a
 * gate with no approver is not a gate, and saying so in one place stops the two
 * from disagreeing about whether changes are being held.
 */
export async function getApprovalPolicy(): Promise<ApprovalPolicy> {
  const [row] = await db
    .select({
      approverUserId: s.settings.approverUserId,
      approvalScope: s.settings.approvalScope,
    })
    .from(s.settings)
    .where(eq(s.settings.id, "global"))
    .limit(1);

  const approverUserId = row?.approverUserId ?? null;
  const scope: ApprovalScope = isApprovalScope(row?.approvalScope) ? row.approvalScope : "admin";

  let approverEmail: string | null = null;
  let approverName: string | null = null;
  if (approverUserId) {
    const [u] = await db
      .select({ email: s.users.email, name: s.users.name })
      .from(s.users)
      .where(eq(s.users.id, approverUserId))
      .limit(1);
    approverEmail = u?.email ?? null;
    approverName = u?.name ?? null;
  }

  return {
    approverUserId,
    approverEmail,
    approverName,
    scope,
    active: approverUserId !== null,
  };
}

/**
 * Designate the approver. `null` clears the designation, which turns the gate
 * off — the escape hatch if the designated person leaves.
 */
export async function nominateApprover(userId: string | null): Promise<ApprovalPolicy> {
  if (userId) {
    const [u] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.id, userId)).limit(1);
    if (!u) throw new AppError("That account does not exist.", "NOT_FOUND");
  }
  await db
    .update(s.settings)
    .set({ approverUserId: userId, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"));
  return getApprovalPolicy();
}

/** Widen or narrow the gate. Enforced by the same middleware, not by the page. */
export async function setApprovalScope(scope: ApprovalScope): Promise<ApprovalPolicy> {
  if (!isApprovalScope(scope)) throw new AppError("Unknown approval scope.", "BAD_REQUEST");
  await db
    .update(s.settings)
    .set({ approvalScope: scope, updatedAt: new Date() })
    .where(eq(s.settings.id, "global"));
  return getApprovalPolicy();
}

/** Record a held change. Returns the row so the caller can quote its id. */
export async function createChangeRequest(args: {
  requestedBy: string;
  requestedByEmail: string | null;
  path: string;
  input: unknown;
}) {
  const [row] = await db
    .insert(s.changeRequests)
    .values({
      requestedBy: args.requestedBy,
      requestedByEmail: args.requestedByEmail,
      path: args.path,
      input: (args.input ?? null) as never,
      status: "pending",
    })
    .returning();
  return row;
}

export async function listChangeRequests(status?: ChangeRequestStatus) {
  const rows = await db
    .select()
    .from(s.changeRequests)
    .where(status ? eq(s.changeRequests.status, status) : undefined)
    .orderBy(desc(s.changeRequests.createdAt))
    .limit(200);

  const [counts] = await db
    .select({
      pending: sql<string>`count(*) filter (where ${s.changeRequests.status} = 'pending')`,
      approved: sql<string>`count(*) filter (where ${s.changeRequests.status} = 'approved')`,
      rejected: sql<string>`count(*) filter (where ${s.changeRequests.status} = 'rejected')`,
      failed: sql<string>`count(*) filter (where ${s.changeRequests.status} = 'failed')`,
    })
    .from(s.changeRequests);

  return {
    rows,
    counts: {
      pending: Number(counts?.pending ?? 0),
      approved: Number(counts?.approved ?? 0),
      rejected: Number(counts?.rejected ?? 0),
      failed: Number(counts?.failed ?? 0),
    },
  };
}

export async function getChangeRequest(id: string) {
  const [row] = await db.select().from(s.changeRequests).where(eq(s.changeRequests.id, id)).limit(1);
  return row ?? null;
}

/**
 * Claim a pending request for decision.
 *
 * The UPDATE is guarded on `status = 'pending'`, so two approvers clicking at
 * once cannot both execute the same stored action — the second gets zero rows
 * and is told it was already decided. This is the same guarded-write pattern the
 * money paths use, for the same reason: a decision that runs twice is a change
 * that happened twice.
 */
export async function claimChangeRequest(id: string, decidedBy: string): Promise<boolean> {
  const claimed = await db
    .update(s.changeRequests)
    .set({ status: "approved", decidedBy, decidedAt: new Date() })
    .where(and(eq(s.changeRequests.id, id), eq(s.changeRequests.status, "pending")))
    .returning({ id: s.changeRequests.id });
  return claimed.length > 0;
}

/** Record the outcome of an approved action. Never claims a change that failed. */
export async function recordChangeOutcome(id: string, ok: boolean, note: string) {
  await db
    .update(s.changeRequests)
    .set({ status: ok ? "approved" : "failed", resultNote: note })
    .where(eq(s.changeRequests.id, id));
}

export async function rejectChangeRequest(id: string, decidedBy: string, note: string): Promise<boolean> {
  const rejected = await db
    .update(s.changeRequests)
    .set({ status: "rejected", decidedBy, decidedAt: new Date(), decisionNote: note })
    .where(and(eq(s.changeRequests.id, id), eq(s.changeRequests.status, "pending")))
    .returning({ id: s.changeRequests.id });
  return rejected.length > 0;
}

/** How many changes are waiting — the badge the console shows. */
export async function pendingChangeCount(): Promise<number> {
  const [row] = await db
    .select({ n: sql<string>`count(*)` })
    .from(s.changeRequests)
    .where(eq(s.changeRequests.status, "pending"));
  return Number(row?.n ?? 0);
}
