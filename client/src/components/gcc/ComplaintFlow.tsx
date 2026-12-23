import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Badge, ErrorNote, Panel, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtGcc } from "@shared/gcc";

/**
 * §6.5 — the complaint affordance, shared by every ledger that offers it.
 *
 * The consumer ledger and the administrator's own ledger must behave
 * identically: pick an outgoing payment, describe what went wrong, and — if the
 * administrator upholds it — the disputed amount is returned to that wallet with
 * a `refund` row written to the same ledger. Keeping the pieces in one module is
 * what makes "the same behaviour" true rather than a claim: both pages call the
 * same `wallet.fileComplaint` / `wallet.complaints` procedures through the same
 * form, so a change to one cannot drift from the other.
 */

/**
 * The ledger kinds an outgoing payment can be disputed against. This mirrors
 * `fileComplaint` in server/db.ts exactly — a UI stricter than the server hides
 * complaints the server would accept (the administrator's reserve withdrawals,
 * for one), and a UI looser than it offers a button that only ever fails.
 */
export const DISPUTABLE_KINDS = ["transfer_out", "withdrawal", "fee"] as const;

export function isDisputable(kind: string, amount: number): boolean {
  return amount < 0 && (DISPUTABLE_KINDS as readonly string[]).includes(kind);
}

/** The inline "Complain" action shown on a disputable ledger row. */
export function ComplainButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[11.5px] text-gold-soft hover:underline"
    >
      <ShieldAlert className="h-3 w-3" />
      Complain
    </button>
  );
}

/**
 * The form itself. `detail` names the row being disputed so the right
 * transaction is confirmed before money is asked back; `selfReview` warns when
 * the person filing is also the person who will decide it — true only on the
 * administrator's own ledger, and worth saying out loud rather than hiding.
 */
export function ComplaintForm({
  ledgerId,
  detail,
  selfReview = false,
  onFiled,
  onCancel,
}: {
  ledgerId: string;
  detail?: string;
  selfReview?: boolean;
  onFiled: () => void;
  onCancel: () => void;
}) {
  const utils = trpc.useUtils();
  const fileComplaint = trpc.wallet.fileComplaint.useMutation({
    onSuccess: () => {
      utils.wallet.complaints.invalidate();
      onFiled();
    },
  });
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    try {
      await fileComplaint.mutateAsync({ ledgerId, reason });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not file the complaint");
    }
  }

  return (
    <Panel>
      <PanelHeader
        title="File a complaint"
        subtitle="If the administrator upholds it, the amount is returned to this wallet and recorded as a refund."
        action={
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        }
      />
      <div className="space-y-3 px-5 py-4">
        {detail && <p className="num text-[12px] text-muted-foreground">About: {detail}</p>}
        <div className="space-y-1.5">
          <Label className="text-[12px]">What went wrong?</Label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe the problem with this payment"
            maxLength={500}
          />
        </div>
        {selfReview && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
            This is the administrator&rsquo;s own account, so you will also be the one deciding this
            complaint. It will be marked as self-filed in the queue.
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button onClick={submit} disabled={fileComplaint.isPending || reason.trim().length < 5}>
          {fileComplaint.isPending ? "Filing…" : "File complaint"}
        </Button>
      </div>
    </Panel>
  );
}

/**
 * The list of complaints filed from this ledger, with the outcome of each. Reads
 * `wallet.complaints`, which is scoped server-side to the signed-in user — so the
 * administrator sees their own filings here, not every consumer's.
 */
export function ComplaintsPanel({ title = "Your complaints" }: { title?: string }) {
  const complaints = trpc.wallet.complaints.useQuery();
  const rows = complaints.data ?? [];
  if (rows.length === 0) return null;

  return (
    <Panel>
      <PanelHeader title={title} subtitle={`${rows.length} filed from this ledger.`} />
      <ul className="divide-y divide-border">
        {rows.map((c) => (
          <li key={c.id} className="flex items-start justify-between gap-3 px-5 py-3">
            <div className="min-w-0">
              <p className="text-[12.5px] text-foreground/90">{c.reason}</p>
              <p className="text-[11px] text-muted-foreground">
                {new Date(c.createdAt).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
                {Number(c.refundAmount) > 0 && (
                  <span className="num text-mint">
                    {" "}
                    · {fmtGcc(c.refundAmount)} GCC returned
                  </span>
                )}
              </p>
              {c.decisionNote && (
                <p className="mt-1 text-[11px] text-muted-foreground">{c.decisionNote}</p>
              )}
            </div>
            <Badge tone={c.status === "upheld" ? "mint" : c.status === "rejected" ? "muted" : "warn"}>
              {c.status}
            </Badge>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
