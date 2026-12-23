import { useState } from "react";
import { Gift, RefreshCw, Users } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, EmptyState, ErrorNote, Loading, PageTitle, Panel, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { fmtGcc } from "@shared/gcc";

/**
 * §6.10 — the referral register, for the administrator.
 *
 * Two numbers matter here and they are kept apart: what has been PAID and what is
 * still PENDING. A pending referral is a promise the bank has not kept yet — the
 * current account could not cover it, or the pass has not run. Adding the two
 * would report a payout the bank has not made.
 *
 * The "Pay pending" button is the recovery path: a referral that was recorded
 * while the account was short is paid the moment the account can cover it, and
 * the button says how many it paid and how many it could not.
 */
export default function AdminReferrals() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<"all" | "pending" | "paid" | "void">("all");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const data = trpc.admin.referrals.useQuery({ status });
  const bonus = trpc.ref.referralBonus.useQuery();

  const pay = trpc.admin.payPendingReferrals.useMutation({
    onSuccess: (r) => {
      utils.admin.referrals.invalidate();
      utils.wallet.myReferrals.invalidate();
      setError(null);
      setMsg(
        r.attempted === 0
          ? "There was nothing pending to pay."
          : `Paid ${r.paid} of ${r.attempted} pending referral${r.attempted === 1 ? "" : "s"}${
              r.failed > 0 ? ` — ${r.failed} could not be paid because the current account could not cover them.` : "."
            }`,
      );
    },
    onError: (e) => {
      setMsg(null);
      setError(e.message);
    },
  });

  const d = data.data;

  return (
    <AppShell variant="admin">
      <div className="space-y-5">
        <PageTitle
          eyebrow="Appreciation"
          title="Referrals"
          description={`Every consumer who brought someone in, and the ${fmtGcc(bonus.data?.amount ?? 1, 0)} GCC appreciation that follows. Paid out of the bank's current account, one referral per new account.`}
        />

        <div className="grid gap-3 sm:grid-cols-4">
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Referrals</p>
            <p className="display mt-1 text-[20px] text-foreground">{d?.total ?? 0}</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Paid</p>
            <p className="display mt-1 text-[20px] text-mint">{fmtGcc(d?.paidTotal ?? 0, 2)} GCC</p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">{d?.paidCount ?? 0} referrals</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Pending</p>
            <p className="display mt-1 text-[20px] text-gold-soft">{fmtGcc(d?.pendingTotal ?? 0, 2)} GCC</p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">{d?.pendingCount ?? 0} not yet paid</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Appreciation</p>
            <p className="display mt-1 text-[20px] text-foreground">{fmtGcc(bonus.data?.amount ?? 1, 0)} GCC</p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">per new account</p>
          </Panel>
        </div>

        <Panel>
          <PanelHeader
            title="The register"
            subtitle="One row per new account. A referral cannot be claimed twice — the database refuses it."
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => pay.mutate()}
                disabled={pay.isPending || (d?.pendingCount ?? 0) === 0}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${pay.isPending ? "animate-spin" : ""}`} />
                {pay.isPending ? "Paying…" : `Pay pending (${d?.pendingCount ?? 0})`}
              </Button>
            }
          />

          <div className="space-y-3 px-5 py-3">
            {error && <ErrorNote>{error}</ErrorNote>}
            {msg && (
              <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
            )}

            <div className="flex items-center gap-1">
              {(["all", "pending", "paid", "void"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] capitalize transition-colors ${
                    status === s
                      ? "bg-primary/15 text-mint"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {data.isLoading ? (
              <Loading />
            ) : !d || d.rows.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title={status === "all" ? "No referrals yet" : `No ${status} referrals`}
                body={
                  status === "all"
                    ? "A referral appears here the moment a new consumer opens an account with someone's code."
                    : "Try another filter, or clear it to see every referral."
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-[12px]">
                  <thead className="bg-card">
                    <tr className="border-b border-border text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Referrer</th>
                      <th className="px-3 py-2 font-medium">New consumer</th>
                      <th className="px-3 py-2 font-medium">Code</th>
                      <th className="px-3 py-2 text-right font-medium">Amount</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {d.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">
                          <p className="text-foreground/90">{r.referrerName}</p>
                          <p className="text-[10px] text-muted-foreground">{r.referrerEmail}</p>
                        </td>
                        <td className="px-3 py-2">
                          <p className="text-foreground/90">{r.refereeName}</p>
                          <p className="text-[10px] text-muted-foreground">{r.refereeEmail}</p>
                        </td>
                        <td className="num px-3 py-2 text-[11px] text-muted-foreground">{r.code}</td>
                        <td className="num px-3 py-2 text-right text-foreground">
                          {fmtGcc(Number(r.amount), 2)}
                        </td>
                        <td className="px-3 py-2">
                          {r.status === "paid" ? (
                            <Badge tone="mint">Paid</Badge>
                          ) : r.status === "pending" ? (
                            <Badge tone="gold">Pending</Badge>
                          ) : (
                            <Badge tone="muted">Void</Badge>
                          )}
                          {r.note && (
                            <p className="mt-1 max-w-[220px] text-[10px] leading-snug text-muted-foreground">
                              {r.note}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-[11px] text-muted-foreground">
                          {new Date(r.createdAt).toLocaleDateString("en-GB")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Gift className="mt-0.5 h-3 w-3 shrink-0" />
              A pending referral is a promise the bank has not kept yet — the current account could not cover it.
              Paying it debits the account and credits the referrer's wallet, and the statement shows it as
              <span className="text-foreground"> Referral appreciation</span>.
            </p>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
