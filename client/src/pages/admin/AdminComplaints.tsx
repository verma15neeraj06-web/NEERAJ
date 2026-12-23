import { useState } from "react";
import { Check, ShieldAlert, Undo2, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LEDGER_LABELS, fmtGcc } from "@shared/gcc";
import { supportTopicLabel } from "@shared/support";

/**
 * §2.7 — complaints against a transfer. Upholding one returns the disputed
 * amount to the complainant's wallet and writes a `refund` row to their ledger.
 *
 * The amount is shown before the decision, because the administrator is
 * approving a real credit: the disputed debit is the default, and a smaller
 * figure can be entered when only part of it should come back.
 */
export default function AdminComplaints() {
  const utils = trpc.useUtils();
  const list = trpc.admin.complaints.useQuery();
  const decide = trpc.admin.decideComplaint.useMutation({
    onSuccess: (r) => {
      utils.admin.complaints.invalidate();
      utils.admin.summary.invalidate();
      setMsg(
        r.status === "upheld"
          ? `Refunded ${fmtGcc(r.refunded)} GCC to the complainant's wallet.`
          : "Complaint rejected — no funds moved.",
      );
      setOpenFor(null);
    },
  });
  const answer = trpc.admin.answerSupportRequest.useMutation({
    onSuccess: () => {
      utils.admin.complaints.invalidate();
      utils.admin.summary.invalidate();
      setMsg("Reply sent — it now appears under the consumer's messages.");
      setOpenFor(null);
      setNote("");
    },
  });
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  async function onDecide(id: string, decision: "upheld" | "rejected", override?: number) {
    setError(null);
    setMsg(null);
    try {
      await decide.mutateAsync({ id, decision, override, note: note.trim() || undefined });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the decision.");
    }
  }

  async function onAnswer(id: string) {
    setError(null);
    setMsg(null);
    try {
      await answer.mutateAsync({ id, reply: note.trim() });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the reply.");
    }
  }

  const rows = list.data ?? [];
  const open = rows.filter((r) => r.status === "open");
  const openSupport = open.filter((r) => r.category === "support").length;
  const openDisputes = open.length - openSupport;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Disputes"
          title="Complaints"
          description="Two kinds of message arrive here: a consumer disputing a payment, which can be refunded, and a support request from the wallet's contact form, which is answered. Both are worked from this one queue."
        />

        {error && <ErrorNote>{error}</ErrorNote>}
        {msg && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">{msg}</p>
        )}

        <Panel>
          <PanelHeader
            title="Complaint queue"
            subtitle={`${open.length} open · ${openDisputes} dispute${openDisputes === 1 ? "" : "s"} · ${openSupport} support · ${rows.length} total`}
          />
          {list.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No complaints filed"
              body="When a consumer disputes an outgoing payment, it appears here with the amount that left their wallet."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((c) => {
                const disputed = Math.abs(Number(c.disputedAmount ?? 0));
                const isOpen = c.status === "open";
                const isSupport = c.category === "support";
                return (
                  <div key={c.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-foreground">{c.fullName ?? "—"}</p>
                        <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                          {c.walletId} · {new Date(c.createdAt).toLocaleDateString("en-GB")}
                        </p>
                        {isSupport && (
                          <p className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                            <Badge tone="mint">Support request</Badge>
                            <span>{supportTopicLabel(c.topic)}</span>
                          </p>
                        )}
                        {isSupport && c.subject && (
                          <p className="mt-1.5 text-[13px] font-medium text-foreground/90">{c.subject}</p>
                        )}
                        <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-foreground/80">{c.reason}</p>

                        {!isSupport && c.disputedKind && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                            <Badge tone="muted">{LEDGER_LABELS[c.disputedKind] ?? c.disputedKind}</Badge>
                            <span className="num text-foreground">{fmtGcc(disputed)} GCC</span>
                            {c.disputedCounterparty && <span className="num">→ {c.disputedCounterparty}</span>}
                          </div>
                        )}
                        {!isSupport && c.disputedNote && (
                          <p className="mt-1 max-w-2xl truncate text-[11px] text-muted-foreground">{c.disputedNote}</p>
                        )}
                        {isSupport && c.decisionNote && (
                          <p className="mt-2 max-w-2xl rounded-md border border-mint/30 bg-mint/10 px-3 py-2 text-[11.5px] text-foreground/90">
                            <span className="font-semibold text-mint">Reply: </span>
                            {c.decisionNote}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <Badge tone={isOpen ? "warn" : c.status === "upheld" || c.status === "answered" ? "mint" : "muted"}>
                          {c.status}
                        </Badge>
                        {c.status === "upheld" && Number(c.refundAmount) > 0 && (
                          <p className="num text-[11.5px] text-mint">+{fmtGcc(c.refundAmount)} GCC returned</p>
                        )}
                        {isOpen && isSupport && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setOpenFor(openFor === c.id ? null : c.id);
                              setNote("");
                              setError(null);
                            }}
                            disabled={answer.isPending}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Answer
                          </Button>
                        )}
                        {isOpen && !isSupport && (
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                setOpenFor(openFor === c.id ? null : c.id);
                                setAmount(String(disputed));
                                setNote("");
                                setError(null);
                              }}
                              disabled={decide.isPending || disputed <= 0}
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              Uphold &amp; refund
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onDecide(c.id, "rejected")}
                              disabled={decide.isPending}
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>

                    {isOpen && isSupport && openFor === c.id && (
                      <div className="mt-3 space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                        <p className="text-[12.5px] font-semibold text-foreground">Reply to this request</p>
                        <textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          rows={3}
                          maxLength={2000}
                          placeholder="The answer the consumer will read under their messages."
                          className="w-full rounded-md border border-input bg-card px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => onAnswer(c.id)}
                            disabled={answer.isPending || note.trim().length < 5}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {answer.isPending ? "Sending…" : "Send reply"}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setOpenFor(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}

                    {isOpen && !isSupport && disputed <= 0 && (
                      <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
                        This complaint is not linked to a debit, so there is no amount to return. Reject it and ask
                        the consumer to file against the transaction in their ledger.
                      </p>
                    )}

                    {openFor === c.id && !isSupport && disputed > 0 && (
                      <div className="mt-3 space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                        <p className="text-[12.5px] font-semibold text-foreground">Approve the refund</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">Amount to return (GCC)</Label>
                            <Input
                              type="number"
                              min="0.01"
                              max={disputed}
                              step="0.01"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                            />
                            <p className="text-[11px] text-muted-foreground">
                              The transaction took {fmtGcc(disputed)} GCC — you can return up to that.
                            </p>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">Note for the complainant (optional)</Label>
                            <Input
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="Returned in full — the transfer went to the wrong wallet."
                              maxLength={300}
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => onDecide(c.id, "upheld", Number(amount))}
                            disabled={decide.isPending || !(Number(amount) > 0)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {decide.isPending ? "Refunding…" : `Refund ${fmtGcc(Number(amount) || 0)} GCC`}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setOpenFor(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
