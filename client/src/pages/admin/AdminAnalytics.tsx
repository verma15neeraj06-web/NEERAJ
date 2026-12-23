import { useState } from "react";
import { BarChart3, Globe2, Users } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  BarRow,
  ColumnChart,
  EmptyState,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { fmtCompact, fmtGcc } from "@shared/gcc";

const PERIODS = [
  { key: "monthly", label: "Monthly" },
  { key: "quarterly", label: "Quarterly" },
  { key: "halfYearly", label: "Half-yearly" },
  { key: "yearly", label: "Yearly" },
] as const;

/** §5.3 / §5.4 — country, state, gender, age, balance-range and period analytics. */
export default function AdminAnalytics() {
  const analytics = trpc.admin.analytics.useQuery();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("monthly");
  const [country, setCountry] = useState<string>("");

  if (analytics.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Building the analytics…" />
      </AppShell>
    );
  }

  const a = analytics.data;
  if (!a) {
    return (
      <AppShell variant="admin">
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No analytics yet"
          body="Analytics appear once accounts exist. Register a consumer and the country, gender and balance charts fill in."
        />
      </AppShell>
    );
  }

  const maxCountryAccounts = Math.max(...a.byCountry.map((c) => c.accounts), 1);
  const maxStateAccounts = Math.max(...a.byState.map((s) => s.accounts), 1);
  const maxAge = Math.max(...a.ageBuckets.map((b) => b.accounts), 1);
  const maxBalance = Math.max(...a.balanceBuckets.map((b) => b.accounts), 1);
  const genderTotal = a.byGender.reduce((s, g) => s + g.accounts, 0) || 1;
  const series = a[period];
  const selected = a.byCountry.find((c) => c.countryCode === country) ?? a.byCountry[0];
  const maxStateInCountry = Math.max(...(selected?.states ?? []).map((s) => s.accounts), 1);
  const maxCrossBorderGcc = Math.max(...a.crossBorder.byCountry.map((c) => c.gcc), 1);
  const maxCrossBorderRailGcc = Math.max(...a.crossBorder.byRail.map((r) => r.gcc), 1);
  const maxCrossBorderMonthGcc = Math.max(...a.crossBorder.byMonthCountry.map((c) => c.gcc), 1);

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Mapping"
          title="Analytics"
          description="Accounts and coins across the 195 countries — by country, state, gender, age, balance range and period."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Panel className="px-5 py-4">
            <Stat label="Accounts" value={String(a.accountCount)} hint="Mapped in the portal" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat label="Coins held" value={`${fmtCompact(a.totalCoins)} GCC`} tone="mint" hint="Across every wallet" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat label="Countries" value={String(a.byCountry.length)} hint="Of 195 in the scheme" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="USD equivalent"
              value={`$${fmtCompact(a.totalCoins * 2.5)}`}
              tone="gold"
              hint="1 GCC = 2.5 USD"
            />
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Accounts by country"
              subtitle="§5.3 — with each country's share of all coins generated."
            />
            <PanelBody>
              {a.byCountry.length === 0 ? (
                <EmptyState
                  icon={<Globe2 className="h-5 w-5" />}
                  title="No countries mapped"
                  body="Register a consumer and their country appears here with its account count and coin share."
                />
              ) : (
                <div className="space-y-0.5">
                  {a.byCountry.slice(0, 12).map((c) => (
                    <div key={c.countryCode} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1.5">
                      <div className="min-w-0">
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-[12.5px] text-foreground/90">{c.countryName}</span>
                          <span className="num shrink-0 text-[11px] text-muted-foreground">
                            {c.share.toFixed(2)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-mint"
                            style={{ width: `${Math.max(1.5, (c.accounts / maxCountryAccounts) * 100)}%` }}
                          />
                        </div>
                        <div className="mt-1 flex gap-2 text-[10px] text-muted-foreground">
                          <span className="text-mint">M {c.gender.male}</span>
                          <span className="text-gold">F {c.gender.female}</span>
                          <span>O {c.gender.other}</span>
                        </div>
                      </div>
                      <span className="num shrink-0 text-[12px] text-muted-foreground">
                        {c.accounts} · {fmtCompact(c.coins)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Accounts by state" subtitle="The 25 largest states and provinces." />
            <PanelBody>
              {a.byState.length === 0 ? (
                <EmptyState
                  icon={<Globe2 className="h-5 w-5" />}
                  title="No states recorded"
                  body="States appear once consumers register with a state or province in their address."
                />
              ) : (
                <div className="space-y-0.5">
                  {a.byState.slice(0, 12).map((s) => (
                    <BarRow
                      key={`${s.countryCode}-${s.state}`}
                      label={`${s.state} · ${s.countryCode}`}
                      value={s.accounts}
                      max={maxStateAccounts}
                    />
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Gender" subtitle="Male, female and other across every account." />
            <PanelBody>
              {a.byGender.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No accounts yet"
                  body="Gender distribution appears once consumers register."
                />
              ) : (
                <div className="space-y-2">
                  {a.byGender.map((g) => (
                    <div key={g.gender ?? "unknown"}>
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <span className="text-[12.5px] capitalize text-foreground/90">{g.gender ?? "not stated"}</span>
                        <span className="num text-[11.5px] text-muted-foreground">
                          {g.accounts} · {((g.accounts / genderTotal) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-gold"
                          style={{ width: `${Math.max(1.5, (g.accounts / genderTotal) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Age" subtitle="Account holders by age band." />
            <PanelBody>
              <div className="space-y-0.5">
                {a.ageBuckets.map((b) => (
                  <BarRow key={b.label} label={b.label} value={b.accounts} max={maxAge} tone="gold" />
                ))}
              </div>
            </PanelBody>
          </Panel>
        </div>

        <Panel>
          <PanelHeader
            title="Country by country — states and gender"
            subtitle="§5.3 — pick a country to see its states, each split into male, female and other, with the coins credited there."
            action={
              <select
                value={selected?.countryCode ?? ""}
                onChange={(e) => setCountry(e.target.value)}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-[12.5px] text-foreground"
              >
                {a.byCountry.map((c) => (
                  <option key={c.countryCode} value={c.countryCode}>
                    {c.countryName} ({c.accounts})
                  </option>
                ))}
              </select>
            }
          />
          <PanelBody>
            {!selected ? (
              <EmptyState
                icon={<Globe2 className="h-5 w-5" />}
                title="No countries mapped"
                body="Register a consumer and their country appears here with its states and gender split."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Accounts</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-foreground">{selected.accounts}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Coins credited</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-mint">{fmtCompact(selected.coins)}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Share of all coins</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-gold-soft">{selected.share.toFixed(2)}%</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">States mapped</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-foreground">{selected.states.length}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-mint" /> Male {selected.gender.male}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-gold" /> Female {selected.gender.female}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-foreground/35" /> Other {selected.gender.other}
                  </span>
                </div>

                {selected.states.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-muted-foreground">
                    No state recorded for this country yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.states.map((st) => {
                      const total = st.accounts || 1;
                      return (
                        <div key={st.state}>
                          <div className="mb-1 flex items-baseline justify-between gap-2">
                            <span className="truncate text-[12.5px] text-foreground/90">{st.state}</span>
                            <span className="num shrink-0 text-[11px] text-muted-foreground">
                              {st.accounts} acct · {fmtCompact(st.coins)} GCC
                            </span>
                          </div>
                          <div
                            className="flex h-2 w-full overflow-hidden rounded-full bg-secondary"
                            style={{ width: `${Math.max(6, (st.accounts / maxStateInCountry) * 100)}%` }}
                          >
                            <div className="h-full bg-mint" style={{ width: `${(st.male / total) * 100}%` }} />
                            <div className="h-full bg-gold" style={{ width: `${(st.female / total) * 100}%` }} />
                            <div className="h-full bg-foreground/35" style={{ width: `${(st.other / total) * 100}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Cross-border payments by destination country"
            subtitle="Where the coins actually leave to — grouped on the country the money was sent to, not the account holder's own country."
          />
          <PanelBody>
            {a.crossBorder.transfers === 0 ? (
              <EmptyState
                icon={<Globe2 className="h-5 w-5" />}
                title="No cross-border payments yet"
                body="A consumer's cross-border payment appears here with its destination country, the coins sent and the local amount the recipient received."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Payments</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-foreground">{a.crossBorder.transfers}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Coins sent</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-mint">{fmtCompact(a.crossBorder.gcc)}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Pending</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-gold-soft">{a.crossBorder.pending}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Completed</p>
                    <p className="num mt-0.5 text-[17px] font-semibold text-foreground">{a.crossBorder.completed}</p>
                  </div>
                </div>

                <div className="space-y-0.5">
                  {a.crossBorder.byCountry.map((c) => (
                    <div key={c.countryCode} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1.5">
                      <div className="min-w-0">
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-[12.5px] text-foreground/90">
                            {c.countryName} <span className="text-muted-foreground">· {c.currency}</span>
                          </span>
                          <span className="num shrink-0 text-[11px] text-muted-foreground">{c.share.toFixed(2)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-mint"
                            style={{ width: `${Math.max(1.5, (c.gcc / maxCrossBorderGcc) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <span className="num shrink-0 text-right text-[12px] text-muted-foreground">
                        {c.transfers} · {fmtCompact(c.gcc)} GCC
                        <span className="block text-[10.5px]">
                          {c.currency} {fmtCompact(c.local)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>

                {a.crossBorder.byRail.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">By rail</p>
                    <div className="grid gap-x-8 gap-y-0.5 sm:grid-cols-2">
                      {a.crossBorder.byRail.map((r) => (
                        <BarRow
                          key={r.rail}
                          label={r.rail.replace(/_/g, " ")}
                          value={r.gcc}
                          max={maxCrossBorderRailGcc}
                          tone="gold"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Cross-border payments by month"
            subtitle="The same payments over the last 12 months, oldest first — so the trend is readable, not just the total."
          />
          <PanelBody>
            {a.crossBorder.byMonth.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="No cross-border payments in the last 12 months"
                body="Once a consumer sends money abroad, each month appears here with the coins sent, the payment count and how many are still pending."
              />
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left">
                    <thead>
                      <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Month</th>
                        <th className="px-3 py-2 text-right font-medium">Payments</th>
                        <th className="px-3 py-2 text-right font-medium">Coins sent</th>
                        <th className="px-3 py-2 text-right font-medium">Pending</th>
                        <th className="px-3 py-2 text-right font-medium">Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {a.crossBorder.byMonth.map((m) => (
                        <tr key={m.month} className="text-[12.5px]">
                          <td className="num px-3 py-2 text-foreground/90">{m.month}</td>
                          <td className="num px-3 py-2 text-right text-muted-foreground">{m.transfers}</td>
                          <td className="num px-3 py-2 text-right font-semibold text-mint">{fmtCompact(m.gcc)}</td>
                          <td className="num px-3 py-2 text-right text-gold-soft">{m.pending}</td>
                          <td className="num px-3 py-2 text-right text-muted-foreground">{m.completed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {a.crossBorder.byMonthCountry.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                      Busiest country-months
                    </p>
                    <div className="grid gap-x-8 gap-y-0.5 sm:grid-cols-2">
                      {a.crossBorder.byMonthCountry.map((c) => (
                        <BarRow
                          key={`${c.month}-${c.countryCode}`}
                          label={`${c.month} · ${c.countryName}`}
                          value={c.gcc}
                          max={maxCrossBorderMonthGcc}
                          tone="gold"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Balance ranges"
            subtitle="§5.4 — every account bucketed by the coins it holds."
          />
          <PanelBody>
            <div className="grid gap-x-8 gap-y-0.5 sm:grid-cols-2">
              {a.balanceBuckets.map((b) => (
                <BarRow key={b.label} label={b.label} value={b.accounts} max={maxBalance} />
              ))}
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Coins issued over time"
            subtitle="Net ledger movement, by period."
            action={
              <div className="flex gap-1">
                {PERIODS.map((p) => (
                  <Button
                    key={p.key}
                    variant={period === p.key ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setPeriod(p.key)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            }
          />
          <PanelBody>
            <ColumnChart data={series} format={(n) => `${fmtGcc(n)} GCC`} />
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
