import { useMemo, useState } from "react";
import { Check, Clock, Info, ShieldCheck, ShieldOff, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { AppShell } from "@/components/gcc/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
  Stat,
} from "@/components/gcc/ui";
import { actionLabel, approvalScopeLabel } from "@shared/approval";

/**
 * §7 — the approvals page.
 *
 * This is where the Ex Site Quality Manager's permission is actually exercised.
 * Two things it is careful about:
 *
 * 1. **It never says a change happened when it did not.** A held change is
 *    `pending` and the app is unchanged; approving runs the stored action and
 *    only then is it `approved`. An approval whose action failed is `failed`,
 *    with the error, not a green tick.
 *
 * 2. **The gate's own state is on screen.** While nobody is designated the page
 *    says the gate is OFF and offers the one-click nomination, because a gate
 *    that is silently off is worse than one that is visibly off.
 */
export default function AdminApprovals() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const policy = trpc.approvals.policy.useQuery();
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "failed" | undefined>("pending");
  const list = trpc.approvals.list.useQuery({ status });

  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => {
    utils.approvals.policy.invalidate();
    utils.approvals.list.invalidate();
  };

  const nominate = trpc.approvals.nominateApprover.useMutation({
    onSuccess: () => {
      setMsg("You are now the designated approver. Every administrative change is held for your approval.");
      setError(null);
      refresh();
    },
    onError: (e) => setError(e.message),
  });

  const setScope = trpc.approvals.setApprovalScope.useMutation({
    onSuccess: (p) => {
      setMsg(
        p.scope === "all"
          ? "The gate now covers everything — administrative changes and consumer transfers, withdrawals and other account changes."
          : "The gate is back to administrative changes only. A consumer moving their own money is theirs again.",
      );
      setError(null);
      refresh();
    },
    onError: (e) => setError(e.message),
  });

  const approve = trpc.approvals.approve.useMutation({
    onSuccess: (r) => {
      setMsg(`Approved and executed: ${actionLabel(r.path)}.`);
      setError(null);
      setNote("");
      refresh();
    },
    onError: (e) => {
      setError(e.message);
      refresh();
    },
  });

  const reject = trpc.approvals.reject.useMutation({
    onSuccess: () => {
      setMsg("Rejected. The change did not run.");
      setError(null);
      setRejecting(null);
      setRejectNote("");
      refresh();
    },
    onError: (e) => setError(e.message),
  });

  const p = policy.data;
  const rows = list.data?.rows ?? [];
  const counts = list.data?.counts;

  const statusTone = useMemo(
    () =>
      ({
        pending: "warn",
        approved: "mint",
        rejected: "muted",
        failed: "default",
      }) as const,
    [],
  );

  if (policy.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading />
      </AppShell>
    );
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Approvals"
          title="Nothing changes without the quality manager"
          description="Every administrative change is held here until the Ex Site Quality Manager approves it. A held change has not run — the app is unchanged until you approve it."
        />

        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">
            <Check className="h-4 w-4" />
            {msg}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}

        {/* ── The gate's own state ─────────────────────────────────────────── */}
        {p && !p.active ? (
          <Panel>
            <PanelHeader
              title="The gate is off — nobody is designated"
              subtitle="No approver is set, so administrative changes are not being held. Designate the Ex Site Quality Manager to turn the gate on."
              action={<Badge tone="warn">Unconfigured</Badge>}
            />
            <PanelBody className="space-y-3">
              <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                The gate stays off rather than locking the only administrator out of their own console. Once
                someone is designated, every administrative change — including yours — waits for their approval.
              </p>
              <Button
                onClick={() => user && nominate.mutate({ userId: user.id })}
                disabled={nominate.isPending || !user}
              >
                <ShieldCheck className="mr-1.5 h-4 w-4" />
                {nominate.isPending ? "Designating…" : "I am the Ex Site Quality Manager"}
              </Button>
            </PanelBody>
          </Panel>
        ) : (
          <Panel>
            <PanelHeader
              title="The gate is on"
              subtitle={`Approver: ${p?.approverName ?? p?.approverEmail ?? "—"}. ${
                p?.isApprover
                  ? "You are the approver — your own changes run directly."
                  : "Your changes are held for the approver."
              }`}
              action={<Badge tone="mint">Active</Badge>}
            />
            <PanelBody className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="Waiting" value={String(p?.pending ?? 0)} hint="Changes held for approval" />
                <Stat label="Approved" value={String(counts?.approved ?? 0)} hint="Executed after approval" />
                <Stat label="Rejected" value={String(counts?.rejected ?? 0)} hint="Did not run" />
              </div>

              {/* ── Scope: widen to everything, or narrow back ─────────────── */}
              <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-foreground">How wide the gate is</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                      {approvalScopeLabel(p?.scope ?? "admin")}
                    </p>
                  </div>
                  {p?.isApprover ? (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant={p.scope === "admin" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setScope.mutate({ scope: "admin" })}
                        disabled={setScope.isPending || p.scope === "admin"}
                      >
                        Administrative only
                      </Button>
                      <Button
                        variant={p.scope === "all" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setScope.mutate({ scope: "all" })}
                        disabled={setScope.isPending || p.scope === "all"}
                      >
                        Everything
                      </Button>
                    </div>
                  ) : (
                    <Badge tone="muted">Only the approver can change this</Badge>
                  )}
                </div>
                <p className="mt-2 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Widening to everything holds consumer transfers, withdrawals, advances, cross-border sends and
                  deposit claims too. It is enforced on the server by the same gate, so it is not a label — and it
                  can be narrowed back at any time.
                </p>
              </div>
            </PanelBody>
          </Panel>
        )}

        {/* ── The queue ────────────────────────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Change requests"
            subtitle="Who asked for what, and what was decided. A pending change has not run."
            action={
              <div className="flex flex-wrap gap-1.5">
                {(["pending", "approved", "rejected", "failed"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium capitalize transition-colors ${
                      status === s
                        ? "border-mint/50 bg-primary/15 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {s}
                  </button>
                ))}
                <button
                  onClick={() => setStatus(undefined)}
                  className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    status === undefined
                      ? "border-mint/50 bg-primary/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  All
                </button>
              </div>
            }
          />

          {list.isLoading && <Loading />}
          {list.isError && (
            <PanelBody>
              <ErrorNote>{list.error.message}</ErrorNote>
            </PanelBody>
          )}

          {!list.isLoading && !list.isError && rows.length === 0 && (
            <EmptyState
              icon={<ShieldOff className="h-5 w-5" />}
              title={status === "pending" ? "Nothing is waiting" : "No changes in this state"}
              body={
                p?.active
                  ? "When an administrator makes a change the gate holds, it appears here with its exact input, waiting for the approver."
                  : "The gate is off, so nothing is being held. Designate the Ex Site Quality Manager above to start holding administrative changes."
              }
            />
          )}

          {rows.length > 0 && (
            <div className="divide-y divide-border">
              {rows.map((r) => (
                <div key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-semibold text-foreground">{actionLabel(r.path)}</p>
                        <Badge tone={statusTone[r.status as keyof typeof statusTone] ?? "default"}>
                          {r.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                        <span className="font-mono">{r.path}</span> · asked by{" "}
                        {r.requestedByEmail ?? "an account since deleted"} ·{" "}
                        {new Date(r.createdAt).toLocaleString("en-GB")}
                      </p>
                    </div>
                    {r.status === "pending" && p?.isApprover && (
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          onClick={() => approve.mutate({ id: r.id, note: note || undefined })}
                          disabled={approve.isPending}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRejecting(r.id);
                            setRejectNote("");
                          }}
                          disabled={reject.isPending}
                        >
                          <X className="mr-1 h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    )}
                    {r.status === "pending" && !p?.isApprover && (
                      <Badge tone="muted">
                        <Clock className="mr-1 h-3 w-3" />
                        Waiting for the approver
                      </Badge>
                    )}
                  </div>

                  {/* The exact input, so the approver decides on the real thing. */}
                  <pre className="mt-2 max-h-40 overflow-auto rounded-md border border-border bg-secondary/50 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                    {JSON.stringify(r.input ?? null, null, 2)}
                  </pre>

                  {r.decisionNote && (
                    <p className="mt-2 text-[11.5px] text-muted-foreground">
                      <span className="font-medium text-foreground">Note:</span> {r.decisionNote}
                    </p>
                  )}
                  {r.resultNote && (
                    <p className="mt-1 text-[11.5px] text-muted-foreground">
                      <span className="font-medium text-foreground">Outcome:</span> {r.resultNote}
                    </p>
                  )}

                  {rejecting === r.id && (
                    <div className="mt-3 space-y-2 rounded-lg border border-border bg-secondary/40 p-3">
                      <Label className="text-[12px]">Why are you rejecting this? (required)</Label>
                      <Input
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="e.g. the rate is wrong for this quarter"
                        className="h-9 text-[12.5px]"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => reject.mutate({ id: r.id, note: rejectNote.trim() })}
                          disabled={reject.isPending || rejectNote.trim().length === 0}
                        >
                          {reject.isPending ? "Rejecting…" : "Confirm rejection"}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>

        {p?.isApprover && (
          <Panel>
            <PanelHeader
              title="Approval note"
              subtitle="Optional. Attached to the next change you approve, so the record says why."
            />
            <PanelBody>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. approved for the December rate review"
                className="h-9 text-[12.5px]"
              />
            </PanelBody>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
