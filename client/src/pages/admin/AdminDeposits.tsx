import { useMemo, useState } from "react";
import { AlertTriangle, ArrowDownToLine, CheckCircle2, XCircle } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtGcc } from "@shared/gcc";

/**
 * §2.7 — the deposit-claim queue.
 *
 * A claim is a consumer saying "I sent this money". Nothing has been credited.
 * This page is where an administrator confirms the money actually landed and
 * credits it — the only path from a claim to a balance.
 *
 * The credit is guarded on the claim still being pending, so a double click, or
 * two administrators deciding at once, credits once and the second is told so.
 * `amount` is editable on purpose: a transfer that arrived short should be
 * credited for what arrived, not for what was claimed.
 */
const STATUS_TONE: Record<string, "mint" | "gold" | "warn" | "muted"> = {
  credited: "mint",
  pending: "gold",
  rejected: "warn",
};

function channelLabel(channel: string, network: string | null): string {
  if (channel === "crypto") return `Crypto · ${(network ?? "").toUpperCase()}`;
  if (channel === "post_office") return "Post office";
  if (channel === "upi") return "UPI";
  return "Bank transfer";
}

export default function AdminDeposits() {
  const utils = trpc.useUtils();
  const claims = trpc.depositAdmin.claims.useQuery();
  const decide = trpc.depositAdmin.decide.useMutation({
    onSuccess: () => {
      utils.depositAdmin.claims.invalidate();
      utils.admin.summary.invalidate();
      setError(null);
      setOpenId(null);
    },
  });

  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creditAmount, setCreditAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const rows = claims.data ?? [];
  const pending = useMemo(() => rows.filter((r) => r.status === "pending"), [rows]);
  const shown = filter === "pending" ? pending : rows;
  const pendingTotal = pending.reduce((sum, r) => sum + Number(r.amount), 0);

  function open(row: { id: string; amount: number }) {
    setOpenId(row.id);
    setCreditAmount(String(Number(row.amount)));
    setNote("");
    setError(null);
  }

  async function submit(id: string, decision: "credit" | "reject") {
    setError(null);
    try {
      await decide.mutateAsync({
        id,
        decision,
        amount: decision === "credit" ? Number(creditAmount) : undefined,
        note: note || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not decide that claim.");
    }
  }

  if (claims.isLoading) {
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
          eyebrow="Payments"
          title="Deposit claims"
          description="Money consumers say they have sent on a channel the gateway does not cover. Nothing is credited until you confirm it arrived."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <Stat label="Awaiting confirmation" value={String(pending.length)} tone="gold" hint="Pending claims" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat label="Pending value" value={`${fmtGcc(pendingTotal)} GCC`} hint="Not yet credited" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Decided"
              value={String(rows.length - pending.length)}
              hint="Credited or rejected"
            />
          </Panel>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p className="text-[12.5px] leading-relaxed text-amber-100/90">
            <span className="font-semibold text-amber-200">Check the money before you credit it.</span> A claim is
            the consumer's word, not a payment confirmation. Confirm the transfer in the bank statement, the post
            office record or the blockchain before crediting — crediting a claim that never arrived pays out money
            the bank does not hold.
          </p>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}

        <Panel>
          <PanelHeader
            title="Claims"
            subtitle="Newest first. Crediting writes a deposit ledger row and raises the wallet balance."
            action={
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant={filter === "pending" ? "default" : "outline"}
                  onClick={() => setFilter("pending")}
                >
                  Pending ({pending.length})
                </Button>
                <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>
                  All ({rows.length})
                </Button>
              </div>
            }
          />
          {shown.length === 0 ? (
            <PanelBody>
              <EmptyState
                icon={<ArrowDownToLine className="h-5 w-5" />}
                title={filter === "pending" ? "Nothing awaiting confirmation" : "No claims yet"}
                body={
                  filter === "pending"
                    ? "Every claim has been decided. Switch to All to see the history."
                    : "Claims filed from the wallet's deposit page appear here."
                }
              />
            </PanelBody>
          ) : (
            <div className="divide-y divide-border">
              {shown.map((c) => {
                const isOpen = openId === c.id;
                return (
                  <div key={c.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="num text-[14px] font-semibold text-foreground">
                            {fmtGcc(Number(c.amount))} GCC
                          </span>
                          <Badge tone={STATUS_TONE[c.status] ?? "muted"}>{c.status}</Badge>
                          <span className="text-[11.5px] text-muted-foreground">
                            {channelLabel(c.channel, c.network)}
                          </span>
                        </div>
                        <p className="mt-1 text-[12.5px] text-foreground">
                          {c.fullName ?? "—"}
                          <span className="text-muted-foreground"> · {c.email ?? "—"}</span>
                        </p>
                        <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                          Wallet {c.walletId ?? "—"} · balance {fmtGcc(Number(c.balance ?? 0))} GCC
                        </p>
                        <p className="num mt-1 text-[11.5px] text-muted-foreground">
                          Ref <span className="text-foreground">{c.reference}</span>
                          {c.paidTo ? ` · sent to ${c.paidTo}` : ""}
                        </p>
                        {c.note && <p className="mt-1 text-[11.5px] text-muted-foreground">“{c.note}”</p>}
                        {c.decisionNote && (
                          <p className="mt-1 text-[11.5px] text-muted-foreground">
                            Decision: “{c.decisionNote}”
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                        {c.status === "pending" && (
                          <Button size="sm" variant="outline" onClick={() => (isOpen ? setOpenId(null) : open(c))}>
                            {isOpen ? "Close" : "Decide"}
                          </Button>
                        )}
                      </div>
                    </div>

                    {isOpen && c.status === "pending" && (
                      <div className="mt-3 space-y-3 rounded-lg border border-border bg-secondary/30 p-3.5">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">Amount to credit (GCC)</Label>
                            <Input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={creditAmount}
                              onChange={(e) => setCreditAmount(e.target.value)}
                            />
                            <p className="text-[11px] text-muted-foreground">
                              Credit what actually arrived. It may not exceed the {fmtGcc(Number(c.amount))} GCC
                              claimed.
                            </p>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">Note (shown to the consumer)</Label>
                            <Input
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="Matched to the 12 Nov statement"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            disabled={decide.isPending}
                            onClick={() => submit(c.id, "credit")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {decide.isPending ? "Crediting…" : "Confirm and credit"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={decide.isPending}
                            onClick={() => submit(c.id, "reject")}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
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
