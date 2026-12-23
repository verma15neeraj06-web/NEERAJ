import { useState } from "react";
import { AlertTriangle, Globe2, Search } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, PageTitle, Panel, PanelHeader, Stat } from "@/components/gcc/ui";
import { Input } from "@/components/ui/input";
import { fmtGcc } from "@shared/gcc";
import {
  PLAN_COUNTRIES,
  SCHEME_PLAN,
  allocationTotals,
  countryAllocations,
  distributableOf,
  reserveOf,
} from "@shared/allocation";

/**
 * §2.9 — how the scheme's funds are apportioned across the plan.
 *
 * This page is arithmetic, not a balance. It says what each country's share of
 * the plan is, given the plan's own numbers (195 countries, 10 billion
 * consumers, a 1-trillion award fund, a 51% reserve). It deliberately does NOT
 * claim the bank is holding any of it: the current account's real balance is on
 * its own page, and mixing the two would report a treasury the scheme has not
 * raised.
 *
 * The country table is the plan's own apportionment and sums to exactly 10
 * billion — `allocationTotals` asserts that, and a test pins it, so a typo here
 * fails a build rather than quietly changing every country's share.
 */
export default function AdminAllocation() {
  const [q, setQ] = useState("");
  const totals = allocationTotals();
  const rows = countryAllocations();
  const reserve = reserveOf(SCHEME_PLAN.awardFund);
  const distributable = distributableOf(SCHEME_PLAN.awardFund);

  // The register's side of the same picture: which countries actually have
  // accounts, and which of those are short of a field. Read from the same query
  // the incomplete-records page uses, so the two views cannot disagree.
  const incomplete = trpc.admin.incompleteRegistrations.useQuery({});
  const byCountry = incomplete.data?.byCountry ?? [];
  const incompleteTotal = incomplete.data?.incompleteCount ?? 0;
  const accountsTotal = incomplete.data?.totalAccounts ?? 0;
  const countriesWithRecords = byCountry.filter((c) => c.code !== "??").length;

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => r.name.toLowerCase().includes(needle) || r.code.toLowerCase() === needle)
    : rows;

  return (
    <AppShell variant="admin">
      <PageTitle
        title="Fund allocation"
        description="How the scheme's funds are apportioned across the plan — 195 countries and 10 billion consumers, with a 1-trillion-GCC award fund and a 51% reserve. These are planned shares, not coin the bank is holding."
      />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Countries"
            value={String(totals.countries)}
            hint={totals.matchesPlan ? "Matches the plan" : "Does not match the plan"}
          />
          <Stat
            label="Consumers"
            value={`${(totals.consumers / 1_000_000_000).toFixed(1)} bn`}
            hint={totals.matchesPlan ? "Exactly 10 billion" : "Does not add to 10 billion"}
          />
          <Stat label="Award fund" value={`${fmtGcc(SCHEME_PLAN.awardFund)} GCC`} hint="The plan's award pool" />
          <Stat
            label="Reserve"
            value={`${SCHEME_PLAN.reservePercent}%`}
            hint={`${fmtGcc(reserve)} GCC held back`}
          />
        </div>

        <Panel>
          <PanelHeader
            title="The award fund, split"
            subtitle="The reserve is set aside first; what remains is what the countries' shares are drawn from."
          />
          <div className="space-y-3 px-5 py-4">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-gold" style={{ width: `${SCHEME_PLAN.reservePercent}%` }} />
              <div className="h-full bg-mint" style={{ width: `${100 - SCHEME_PLAN.reservePercent}%` }} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <p className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-gold" />
                Reserve {SCHEME_PLAN.reservePercent}% ·{" "}
                <span className="num text-foreground">{fmtGcc(reserve)} GCC</span>
              </p>
              <p className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-mint" />
                Distributable {100 - SCHEME_PLAN.reservePercent}% ·{" "}
                <span className="num text-foreground">{fmtGcc(distributable)} GCC</span>
              </p>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="By country"
            subtitle={`Each country's share is its share of the 10 billion consumers. ${shown.length} of ${rows.length} shown.`}
            action={
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Country or code"
                  className="h-8 w-44 pl-8 text-[12px]"
                />
              </div>
            }
          />
          <div className="max-h-[32rem] overflow-y-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2 font-medium">Country</th>
                  <th className="px-3 py-2 text-right font-medium">Consumers</th>
                  <th className="px-3 py-2 text-right font-medium">Share</th>
                  <th className="px-5 py-2 text-right font-medium">Award share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((r) => (
                  <tr key={r.code}>
                    <td className="px-5 py-2">
                      <span className="flex items-center gap-2">
                        <Globe2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="text-foreground/90">{r.name}</span>
                        <Badge tone="muted">{r.code}</Badge>
                      </span>
                    </td>
                    <td className="num px-3 py-2 text-right text-muted-foreground">
                      {r.consumers.toLocaleString("en-US")}
                    </td>
                    <td className="num px-3 py-2 text-right text-muted-foreground">
                      {r.sharePercent.toFixed(2)}%
                    </td>
                    <td className="num px-5 py-2 text-right text-foreground">{fmtGcc(r.awardShare)}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-[12.5px] text-muted-foreground">
                      No country matches “{q}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Incomplete records by country"
            subtitle="The register's side of the same picture: which countries have accounts, and how many of those are still short of a registration field. Grouped by the country on each record, joined to the plan's own consumer counts."
            action={
              incomplete.data && (
                <Badge tone={incompleteTotal > 0 ? "warn" : "mint"}>
                  {incompleteTotal > 0 ? `${incompleteTotal} incomplete` : "All complete"}
                </Badge>
              )
            }
          />
          <div className="grid gap-3 border-b border-border px-5 py-4 sm:grid-cols-3">
            <Stat
              label="Countries with records"
              value={String(countriesWithRecords)}
              hint={`of ${totals.countries} in the plan`}
            />
            <Stat
              label="Incomplete accounts"
              value={String(incompleteTotal)}
              tone={incompleteTotal > 0 ? "gold" : "mint"}
              hint={`of ${accountsTotal} accounts in total`}
            />
            <Stat
              label="Countries to chase"
              value={String(byCountry.length)}
              hint="Countries with at least one incomplete record"
            />
          </div>

          {incomplete.isLoading && (
            <p className="px-5 py-6 text-[12.5px] text-muted-foreground">Reading the register…</p>
          )}

          {!incomplete.isLoading && byCountry.length === 0 && (
            <div className="flex items-start gap-3 px-5 py-6">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-mint/15 text-mint">
                <Globe2 className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-[13px] font-medium text-foreground">No country has an incomplete record</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                  Every account on the register has all of its compulsory fields. When one is short, it
                  appears here grouped by its country, beside that country&rsquo;s planned share.
                </p>
              </div>
            </div>
          )}

          {byCountry.length > 0 && (
            <div className="max-h-[26rem] overflow-y-auto">
              <table className="w-full text-[12.5px]">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-2 font-medium">Country</th>
                    <th className="px-3 py-2 text-right font-medium">Incomplete</th>
                    <th className="px-3 py-2 text-right font-medium">Field gaps</th>
                    <th className="px-3 py-2 text-right font-medium">Planned consumers</th>
                    <th className="px-5 py-2 text-right font-medium">Planned award share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {byCountry.map((c) => (
                    <tr key={c.code}>
                      <td className="px-5 py-2">
                        <span className="flex items-center gap-2">
                          {c.code === "??" ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-gold" />
                          ) : (
                            <Globe2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          )}
                          <span className="text-foreground/90">{c.name}</span>
                          {c.code !== "??" && <Badge tone="muted">{c.code}</Badge>}
                        </span>
                      </td>
                      <td className="num px-3 py-2 text-right text-foreground">{c.accounts}</td>
                      <td className="num px-3 py-2 text-right text-muted-foreground">{c.missingFields}</td>
                      <td className="num px-3 py-2 text-right text-muted-foreground">
                        {c.consumers > 0 ? c.consumers.toLocaleString("en-US") : "—"}
                      </td>
                      <td className="num px-5 py-2 text-right text-muted-foreground">
                        {c.awardShare > 0 ? fmtGcc(c.awardShare) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="border-t border-border px-5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
            &ldquo;Incomplete&rdquo; counts accounts; &ldquo;field gaps&rdquo; counts the missing fields across them, so
            one account owing three fields adds three. A record with no country captured is listed as
            &ldquo;Country not recorded&rdquo; rather than dropped. The planned columns are the plan&rsquo;s
            apportionment, not coin held for that country.
          </p>
        </Panel>

        <p className="px-1 text-[11.5px] leading-relaxed text-muted-foreground">
          {PLAN_COUNTRIES.length} countries, {totals.consumers.toLocaleString("en-US")} consumers. Shares are
          rounded to whole GCC, so the column will not add to the fund exactly. These are the plan&rsquo;s
          apportioned shares — the bank&rsquo;s actual holdings are on the Current account page.
        </p>
      </div>
    </AppShell>
  );
}
