import { useState } from "react";
import { Receipt } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, EmptyState, Loading, PageTitle, Panel, PanelHeader } from "@/components/gcc/ui";
import {
  ComplainButton,
  ComplaintForm,
  ComplaintsPanel,
  isDisputable,
} from "@/components/gcc/ComplaintFlow";
import { LEDGER_LABELS, fmtGcc } from "@shared/gcc";

/**
 * §4.6 — the admin's own ledger.
 *
 * The administrator holds a wallet like any consumer, so this ledger offers the
 * same complaint affordance the consumer ledger does: an outgoing payment can be
 * disputed, and an upheld complaint returns the amount to this wallet with a
 * `refund` row. Both pages share `ComplaintFlow`, so the behaviour cannot drift.
 */
export default function AdminLedger() {
  const ledger = trpc.admin.ledger.useQuery();
  const rows = ledger.data ?? [];

  const [complaintFor, setComplaintFor] = useState<string | null>(null);

  const disputed = rows.find((r) => r.id === complaintFor);
  const disputedDetail = disputed
    ? `${LEDGER_LABELS[disputed.kind] ?? disputed.kind} · ${fmtGcc(disputed.amount)} GCC${
        disputed.counterparty ? ` → ${disputed.counterparty}` : ""
      }`
    : undefined;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Admin account"
          title="Admin ledger"
          description="Every movement on the administrator's own Global Consumer Coin account — reserve, fees, awards, emergency releases and withdrawals. An outgoing payment can be disputed here, exactly as a consumer can dispute one from their own ledger."
        />

        <Panel>
          <PanelHeader title="Transactions" subtitle={`${rows.length} entries, newest first.`} />
          {ledger.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title="No admin transactions yet"
              body="Map the 51% reserve or receive a transfer fee and the entries appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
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
                  {rows.map((l) => {
                    const amt = Number(l.amount);
                    const canComplain = isDisputable(l.kind, amt);
                    return (
                      <tr key={l.id} className="text-[12.5px] hover:bg-secondary/40">
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">
                          {new Date(l.createdAt).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "2-digit",
                          })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <Badge tone={amt >= 0 ? "mint" : "muted"}>
                            {LEDGER_LABELS[l.kind] ?? l.kind}
                          </Badge>
                        </td>
                        <td className="max-w-[300px] px-3 py-2.5">
                          <p className="truncate text-foreground/90">{l.note ?? "—"}</p>
                          {l.counterparty && (
                            <p className="num truncate text-[11px] text-muted-foreground">
                              {l.counterparty}
                            </p>
                          )}
                        </td>
                        <td
                          className={`num whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
                            amt >= 0 ? "text-mint" : "text-foreground"
                          }`}
                        >
                          {amt >= 0 ? "+" : ""}
                          {fmtGcc(amt)}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                          {fmtGcc(l.balanceAfter)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-right">
                          {canComplain ? (
                            <ComplainButton
                              onClick={() => setComplaintFor(l.id)}
                            />
                          ) : (
                            <span className="text-[11.5px] text-muted-foreground">{l.status}</span>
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
          <ComplaintForm
            ledgerId={complaintFor}
            detail={disputedDetail}
            selfReview
            onFiled={() => setComplaintFor(null)}
            onCancel={() => setComplaintFor(null)}
          />
        )}

        <ComplaintsPanel title="Complaints filed from this ledger" />
      </div>
    </AppShell>
  );
}
