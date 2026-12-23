import { useMemo, useState } from "react";
import { Receipt, Search, ShieldAlert } from "lucide-react";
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
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LEDGER_KINDS, LEDGER_LABELS, fmtGcc } from "@shared/gcc";

export default function Ledger() {
  const utils = trpc.useUtils();
  const ledger = trpc.wallet.ledger.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const complaints = trpc.wallet.complaints.useQuery();
  const fileComplaint = trpc.wallet.fileComplaint.useMutation({
    onSuccess: () => utils.wallet.complaints.invalidate(),
  });

  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [complaintFor, setComplaintFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = ledger.data ?? [];
    return all.filter((r) => {
      if (filter !== "all" && r.kind !== filter) return false;
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        (r.note ?? "").toLowerCase().includes(q) ||
        (r.counterparty ?? "").toLowerCase().includes(q) ||
        (LEDGER_LABELS[r.kind] ?? r.kind).toLowerCase().includes(q)
      );
    });
  }, [ledger.data, filter, search]);

  const totals = useMemo(() => {
    const all = ledger.data ?? [];
    const inSum = all.filter((r) => Number(r.amount) > 0).reduce((a, r) => a + Number(r.amount), 0);
    const outSum = all.filter((r) => Number(r.amount) < 0).reduce((a, r) => a + Math.abs(Number(r.amount)), 0);
    return { inSum, outSum, count: all.length };
  }, [ledger.data]);

  async function submitComplaint() {
    if (!complaintFor) return;
    setError(null);
    try {
      await fileComplaint.mutateAsync({ ledgerId: complaintFor, reason });
      setComplaintFor(null);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not file the complaint");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Ledger"
          title={overview.data?.profile?.fullName?.trim() || "Every movement, in order"}
          description={
            overview.data?.profile?.fullName?.trim()
              ? `${overview.data.profile.fullName.trim()} — living support, plantation, salary, transfers, fees, withdrawals and advances, the complete record.`
              : "Living support, plantation, salary, transfers, fees, withdrawals and advances — the complete record."
          }
        />

        <Panel>
          <PanelBody className="grid grid-cols-3 gap-5">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Credits</p>
              <p className="display mt-1 text-[20px] text-mint">{fmtGcc(totals.inSum)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Debits</p>
              <p className="display mt-1 text-[20px] text-foreground">{fmtGcc(totals.outSum)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Entries</p>
              <p className="display mt-1 text-[20px] text-foreground">{totals.count}</p>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Transactions"
            subtitle="Filter by kind, or search the note and counterparty."
            action={
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search…"
                  className="h-8 w-[170px] pl-8 text-[12px]"
                />
              </div>
            }
          />

          <div className="scroll-thin flex gap-1.5 overflow-x-auto border-b border-border px-5 py-2.5">
            <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
              All
            </FilterChip>
            {LEDGER_KINDS.map((k) => (
              <FilterChip key={k} active={filter === k} onClick={() => setFilter(k)}>
                {LEDGER_LABELS[k]}
              </FilterChip>
            ))}
          </div>

          {ledger.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title={filter === "all" && !search ? "The ledger is empty" : "No entries match"}
              body={
                filter === "all" && !search
                  ? "Living support is credited hourly. Your first entry appears within the hour."
                  : "Try a different kind, or clear the search."
              }
              action={
                filter !== "all" || search ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Kind</th>
                    <th className="px-3 py-2.5 font-medium">Detail</th>
                    <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                    <th className="px-3 py-2.5 text-right font-medium">Balance</th>
                    <th className="px-5 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const amt = Number(r.amount);
                    const canComplain = amt < 0 && r.kind === "transfer_out";
                    return (
                      <tr key={r.id} className="text-[12.5px] hover:bg-secondary/40">
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">
                          {new Date(r.createdAt).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "2-digit",
                          })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <Badge tone={amt >= 0 ? "mint" : "muted"}>{LEDGER_LABELS[r.kind] ?? r.kind}</Badge>
                        </td>
                        <td className="max-w-[280px] px-3 py-2.5">
                          <p className="truncate text-foreground/90">{r.note ?? "—"}</p>
                          {r.counterparty && (
                            <p className="num truncate text-[11px] text-muted-foreground">{r.counterparty}</p>
                          )}
                        </td>
                        <td className={`num whitespace-nowrap px-3 py-2.5 text-right font-semibold ${amt >= 0 ? "text-mint" : "text-foreground"}`}>
                          {amt >= 0 ? "+" : ""}
                          {fmtGcc(amt)}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                          {fmtGcc(r.balanceAfter)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-right">
                          {canComplain ? (
                            <button
                              onClick={() => {
                                setComplaintFor(r.id);
                                setReason("");
                                setError(null);
                              }}
                              className="inline-flex items-center gap-1 text-[11.5px] text-gold-soft hover:underline"
                            >
                              <ShieldAlert className="h-3 w-3" />
                              Complain
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-muted-foreground">{r.status}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {complaintFor && (
          <Panel>
            <PanelHeader
              title="File a complaint"
              subtitle="If the administrator upholds it, the transfer amount is returned to your wallet."
              action={
                <Button variant="ghost" size="sm" onClick={() => setComplaintFor(null)}>
                  Cancel
                </Button>
              }
            />
            <div className="space-y-3 px-5 py-4">
              <div className="space-y-1.5">
                <Label className="text-[12px]">What went wrong?</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe the problem with this transfer"
                  maxLength={500}
                />
              </div>
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button onClick={submitComplaint} disabled={fileComplaint.isPending || reason.trim().length < 5}>
                {fileComplaint.isPending ? "Filing…" : "File complaint"}
              </Button>
            </div>
          </Panel>
        )}

        {(complaints.data ?? []).length > 0 && (
          <Panel>
            <PanelHeader title="Your complaints" />
            <ul className="divide-y divide-border">
              {(complaints.data ?? []).map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-foreground/90">{c.reason}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(c.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <Badge tone={c.status === "upheld" ? "mint" : c.status === "rejected" ? "muted" : "warn"}>
                    {c.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
        active
          ? "border-mint/40 bg-primary/15 text-foreground"
          : "border-border bg-card text-muted-foreground hover:bg-secondary"
      }`}
    >
      {children}
    </button>
  );
}
