import { useMemo, useState } from "react";
import { CalendarClock, Download, Info, Search, UserCog } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { PensionBillChart } from "@/components/gcc/PensionBillChart";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import { fmtCompact, fmtGcc, frequencyLabel } from "@shared/gcc";

/**
 * §6.9 — the pension register.
 *
 * The preview page answers "what WOULD a post pay". This page answers the
 * different question an administrator asks when the bank's balance has to cover
 * a monthly bill: **who is actually being paid, how much, and when is the next
 * payment due.**
 *
 * Three things it is careful about:
 *
 * 1. **A pension is paid only while the resignation is accepted.** A pending
 *    resignation pays nothing yet and a removed one pays nothing at all; both are
 *    shown with that state rather than as a zero pension, because zero is a real
 *    figure and a wrong one.
 *
 * 2. **The pension follows the appointment, not the post.** It is 50 % of the
 *    salary the last appointment was ISSUED with, converted to a month. Changing
 *    a post's salary afterwards does not move an issued pension.
 *
 * 3. **"Due now" is derived from the clock the server pays from.** The server
 *    pays whole elapsed months from `lastPensionAt`, so the next payment falls
 *    due one month after that clock — which is what the column shows.
 */
export default function AdminPensionRegister() {
  const utils = trpc.useUtils();
  const register = trpc.admin.pensionRegister.useQuery();
  const [range, setRange] = useState(90);
  const chart = trpc.admin.pensionBillVsBalance.useQuery({ days: range });

  const [search, setSearch] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  /**
   * Downloads the whole register as CSV. The file is built on the server from the
   * same `pensionRegister()` this page reads, so it cannot disagree with the
   * screen — and it is the WHOLE register, not the filtered view, which the note
   * says out loud so nobody assumes the search narrowed the file.
   */
  async function onExport() {
    setExportError(null);
    setExportNote(null);
    setExporting(true);
    try {
      const res = await utils.client.admin.pensionRegisterCsv.query();
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const name = `gcc-pension-register-${stamp}.csv`;
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoke on the next tick: Safari cancels the download if the URL dies first.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportNote(
        res.rows === 0
          ? `Downloaded an empty register as ${name} — it has the column headings and no rows, because no resignation has been accepted yet.`
          : `Downloaded ${res.rows.toLocaleString("en-US")} ${res.rows === 1 ? "account" : "accounts"} as ${name} — the whole register, not just the rows on screen.`,
      );
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not build the CSV export.");
    } finally {
      setExporting(false);
    }
  }

  const rows = register.data?.rows ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyDue && !r.dueNow) return false;
      if (!q) return true;
      return (
        (r.fullName ?? "").toLowerCase().includes(q) ||
        (r.email ?? "").toLowerCase().includes(q) ||
        (r.walletId ?? "").toLowerCase().includes(q) ||
        (r.post ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, onlyDue]);

  const d = register.data;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Pension register"
          title="Who the bank pays a pension to"
          description="Every resigned account, the pension it is paid a month, and when the next payment falls due. A pension is paid only while the resignation is accepted."
        />

        {register.isLoading && <Loading />}
        {register.isError && <ErrorNote>{register.error.message}</ErrorNote>}

        {d && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Pensioners"
                value={String(d.approvedCount)}
                hint={`${d.count} resigned account${d.count === 1 ? "" : "s"} in total`}
              />
              <Stat
                label="Monthly bill"
                value={fmtCompact(d.monthlyBill)}
                hint={`${fmtCompact(d.yearlyBill)} GCC a year`}
              />
              <Stat
                label="Due now"
                value={String(d.dueNowCount)}
                hint={d.dueNowCount > 0 ? "a month has elapsed since the last payment" : "nothing outstanding"}
              />
              <Stat
                label="Paid to date"
                value={fmtCompact(d.totalPaid)}
                hint="pension actually credited, from the ledger"
              />
            </div>

            {d.unpriced > 0 && (
              <p className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11.5px] leading-snug text-amber-700 dark:text-amber-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <span className="num">{d.unpriced}</span> resigned account
                  {d.unpriced === 1 ? " has" : "s have"} no appointment salary to base a pension on,
                  so they are paid nothing. Issue an appointment with a salary, or set the post's
                  salary, to price them.
                </span>
              </p>
            )}

            <Panel>
              <PanelHeader
                title="The bill against the balance"
                subtitle="Can the account keep paying the pension it has committed to? The balance and the pension paid are real; the bill line is today's bill, drawn flat."
              />
              <PensionBillChart
                data={chart.data}
                range={range}
                onRangeChange={setRange}
                loading={chart.isLoading}
              />
            </Panel>

            <Panel>
              <PanelHeader
                title="The register"
                subtitle="One row per resigned account. The pension is 50 % of the last appointment's salary, expressed monthly."
                action={
                  <Button size="sm" variant="outline" onClick={onExport} disabled={exporting}>
                    <Download className="h-3.5 w-3.5" />
                    {exporting ? "Building\u2026" : "Export CSV"}
                  </Button>
                }
              />
              <PanelBody className="space-y-3">
                {exportError && <ErrorNote>{exportError}</ErrorNote>}
                {exportNote && (
                  <p className="rounded-md border border-mint/30 bg-mint/5 px-3 py-2 text-[11.5px] leading-snug text-foreground/90">
                    {exportNote}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Find by name, email, wallet or post"
                      className="pl-8"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyDue((v) => !v)}
                    className={`rounded-md border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                      onlyDue
                        ? "border-mint/40 bg-mint/10 text-mint"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {onlyDue ? "Showing due only" : "Show due only"}
                  </button>
                </div>

                {filtered.length === 0 ? (
                  <EmptyState
                    title={
                      rows.length === 0
                        ? "No resigned accounts yet"
                        : onlyDue
                          ? "Nothing is due right now"
                          : "No account matches"
                    }
                    body={
                      rows.length === 0
                        ? "When a resignation is accepted, the account appears here with the pension it is paid a month."
                        : onlyDue
                          ? "Every accepted pension has been paid within the last month. Clear the filter to see them all."
                          : "Try a different word, or clear the search to see every resigned account."
                    }
                  />
                ) : (
                  <div className="max-h-[560px] overflow-auto rounded-lg border border-border">
                    <table className="w-full text-[12.5px]">
                      <thead className="sticky top-0 z-10 bg-card">
                        <tr className="border-b border-border text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
                          <th className="px-3 py-2 font-medium">Account</th>
                          <th className="px-3 py-2 font-medium">Post</th>
                          <th className="px-3 py-2 text-right font-medium">Salary</th>
                          <th className="px-3 py-2 text-right font-medium">Pension / month</th>
                          <th className="px-3 py-2 font-medium">Status</th>
                          <th className="px-3 py-2 text-right font-medium">Paid</th>
                          <th className="px-3 py-2 font-medium">Next due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filtered.map((r) => (
                          <tr key={r.userId}>
                            <td className="px-3 py-2">
                              <p className="font-medium text-foreground">{r.fullName ?? "—"}</p>
                              <p className="num text-[10.5px] text-muted-foreground">{r.walletId}</p>
                            </td>
                            <td className="px-3 py-2 text-foreground/90">{r.post ?? "—"}</td>
                            <td className="num whitespace-nowrap px-3 py-2 text-right text-muted-foreground">
                              {r.salaryAmount === null ? (
                                <span className="text-[11.5px] text-amber-300">not set</span>
                              ) : (
                                <>
                                  {fmtGcc(r.salaryAmount)}
                                  <span className="ml-1 text-[10.5px]">
                                    {r.frequency ? frequencyLabel(r.frequency).toLowerCase() : ""}
                                  </span>
                                </>
                              )}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-2 text-right font-medium text-foreground">
                              {r.monthlyPension === null ? (
                                <span className="text-[11.5px] font-normal text-muted-foreground">—</span>
                              ) : (
                                fmtGcc(r.monthlyPension, 2)
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {r.approved ? (
                                <Badge tone="mint">approved</Badge>
                              ) : r.resignationStatus === "pending" ? (
                                <Badge tone="warn">pending</Badge>
                              ) : r.resignationStatus === "removed" ? (
                                <Badge tone="muted">removed</Badge>
                              ) : (
                                <Badge tone="muted">no resignation</Badge>
                              )}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-2 text-right text-muted-foreground">
                              {r.monthsPaid > 0 ? (
                                <>
                                  {fmtCompact(r.totalPaid)}
                                  <span className="ml-1 text-[10.5px]">({r.monthsPaid}×)</span>
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">
                              {!r.approved || r.nextDueAt === null ? (
                                <span className="text-[11.5px] text-muted-foreground">—</span>
                              ) : r.dueNow ? (
                                <span className="flex items-center gap-1 text-[11.5px] font-medium text-amber-600 dark:text-amber-400">
                                  <CalendarClock className="h-3.5 w-3.5" />
                                  due now
                                </span>
                              ) : (
                                <span className="num text-[11.5px] text-muted-foreground">
                                  {new Date(r.nextDueAt).toLocaleDateString("en-GB", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  <UserCog className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    A pension is paid only while the resignation is{" "}
                    <span className="text-foreground">accepted</span>. The server pays whole elapsed
                    months from the account's pension clock, so the next payment falls due one month
                    after the last one. The pension follows the salary the appointment was{" "}
                    <span className="text-foreground">issued</span> with — changing a post's salary
                    afterwards does not move an issued pension. The{" "}
                    <span className="text-foreground">Paid</span> column is read from the ledger, so
                    it is money that actually left the account.
                  </span>
                </p>
              </PanelBody>
            </Panel>
          </>
        )}
      </div>
    </AppShell>
  );
}
