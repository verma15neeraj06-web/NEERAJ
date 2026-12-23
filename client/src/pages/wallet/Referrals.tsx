import { useState } from "react";
import { Check, Copy, Gift, Link2, Share2, Users } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, EmptyState, Loading, PageTitle, Panel, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { fmtGcc } from "@shared/gcc";

/**
 * §6.10 — bring someone in, earn one coin.
 *
 * The scheme pays 1 GCC to the account that brought a new consumer in. This page
 * is the consumer's side of that: the code to share, the link that carries it,
 * and what has actually been paid.
 *
 * The one thing it is careful about: **"earned" is paid referrals only.** A
 * pending referral is shown separately and never added to the earned figure,
 * because a referral the bank has not paid is not money in the wallet. A page
 * that added them would show a balance the consumer does not have.
 */
export default function Referrals() {
  const data = trpc.wallet.myReferrals.useQuery();
  const bonus = trpc.ref.referralBonus.useQuery();
  const [copied, setCopied] = useState<"code" | "link" | null>(null);

  const r = data.data;
  const amount = bonus.data?.amount ?? 1;

  async function copy(what: "code" | "link", value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  }

  const fullLink = r ? `${window.location.origin}${r.link}` : "";

  return (
    <AppShell variant="consumer">
      <div className="space-y-5">
        <PageTitle
          eyebrow="Appreciation"
          title="Bring someone in"
          description={`Every consumer you bring into the scheme earns you ${fmtGcc(amount, 0)} GCC, paid out of the bank's current account once their account is open.`}
        />

        {data.isLoading ? (
          <Loading />
        ) : !r ? (
          <EmptyState
            icon={<Gift className="h-5 w-5" />}
            title="Your referral code is not ready"
            body="It is derived from your wallet, so it appears as soon as your account has one. Open your wallet once and come back."
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Panel className="px-4 py-3">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Earned</p>
                <p className="display mt-1 text-[20px] text-mint">{fmtGcc(r.earned, 2)} GCC</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                  {r.paidCount} paid referral{r.paidCount === 1 ? "" : "s"}
                </p>
              </Panel>
              <Panel className="px-4 py-3">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Awaiting payment</p>
                <p className="display mt-1 text-[20px] text-gold-soft">{fmtGcc(r.pending, 2)} GCC</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                  {r.pendingCount} pending — not in your balance yet
                </p>
              </Panel>
              <Panel className="px-4 py-3">
                <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">People brought in</p>
                <p className="display mt-1 text-[20px] text-foreground">{r.total}</p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">one referral per new account</p>
              </Panel>
            </div>

            <Panel>
              <PanelHeader
                title="Your code"
                subtitle="Share this code, or the link below. Whoever opens an account with it is counted as yours."
              />
              <div className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <Gift className="h-4 w-4 shrink-0 text-mint" />
                    <span className="num flex-1 text-[15px] tracking-[0.08em] text-foreground">{r.code}</span>
                    <button
                      type="button"
                      onClick={() => copy("code", r.code)}
                      className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      title="Copy the code"
                    >
                      {copied === "code" ? <Check className="h-4 w-4 text-mint" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-lg border border-border px-3 py-2.5">
                    <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate text-[12px] text-muted-foreground">{fullLink}</span>
                    <button
                      type="button"
                      onClick={() => copy("link", fullLink)}
                      className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      title="Copy the link"
                    >
                      {copied === "link" ? <Check className="h-4 w-4 text-mint" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (navigator.share) {
                        void navigator.share({
                          title: "Global Consumer Coin",
                          text: `Open a Global Consumer Coin account with my code ${r.code}`,
                          url: fullLink,
                        });
                      } else {
                        void copy("link", fullLink);
                      }
                    }}
                  >
                    <Share2 className="h-4 w-4" /> Share
                  </Button>
                </div>

                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  The {fmtGcc(amount, 0)} GCC is paid to you, not to the person you bring in — it is an appreciation
                  for growing the scheme. It comes out of the bank's current account, so it is real coin, and it
                  appears in your balance and your statement as{" "}
                  <span className="text-foreground">Referral appreciation</span>.
                </p>
              </div>
            </Panel>

            <Panel>
              <PanelHeader
                title="People you brought in"
                subtitle="One row per new account. A referral stays pending until the coin has actually been paid."
              />
              {r.rows.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="Nobody yet"
                  body={`Share your code and the first person who opens an account with it earns you ${fmtGcc(amount, 0)} GCC.`}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="border-b border-border text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-2 font-medium">Consumer</th>
                        <th className="px-3 py-2 font-medium">Country</th>
                        <th className="px-3 py-2 text-right font-medium">Appreciation</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-5 py-2 text-right font-medium">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {r.rows.map((row: (typeof r.rows)[number]) => (
                        <tr key={row.id}>
                          <td className="px-5 py-2.5 text-foreground/90">{row.refereeName ?? "—"}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{row.refereeCountry ?? "—"}</td>
                          <td className="num px-3 py-2.5 text-right text-foreground">
                            {fmtGcc(Number(row.amount), 2)} GCC
                          </td>
                          <td className="px-3 py-2.5">
                            {row.status === "paid" ? (
                              <Badge tone="mint">Paid</Badge>
                            ) : row.status === "pending" ? (
                              <Badge tone="gold">Pending</Badge>
                            ) : (
                              <Badge tone="muted">Void</Badge>
                            )}
                            {row.status === "pending" && row.note && (
                              <p className="mt-1 max-w-[240px] text-[10.5px] leading-snug text-muted-foreground">
                                {row.note}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-2.5 text-right text-[11.5px] text-muted-foreground">
                            {new Date(row.createdAt).toLocaleDateString("en-GB")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </>
        )}

        <p className="px-1 text-[11.5px] leading-relaxed text-muted-foreground">
          The appreciation is a scheme reward paid in GCC inside this application. It is not a commission, not a
          payment for recruiting, and not legal tender.
        </p>
      </div>
    </AppShell>
  );
}
