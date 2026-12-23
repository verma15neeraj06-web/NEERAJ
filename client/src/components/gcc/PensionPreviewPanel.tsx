import { useMemo, useState } from "react";
import { Info, Search } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { EmptyState, Loading, Panel, PanelHeader } from "@/components/gcc/ui";
import { Input } from "@/components/ui/input";
import { fmtCompact, fmtGcc, frequencyLabel } from "@shared/gcc";

/**
 * §6.9 — what each post's pension would be: 50 % of its salary, monthly.
 *
 * The scheme says "after resignation 50 % pension approved by admin per month".
 * This panel is the number that sentence implies, per post, so a salary is set
 * against the pension it creates rather than discovered at the first resignation.
 *
 * Three things it is careful about:
 *
 * 1. **The pension is monthly, whatever the salary's frequency.** A weekly salary
 *    of 700 GCC is 3,033.33 a month, so the pension is 1,516.67 — not 350. The
 *    panel shows the monthly salary it converted from, so the arithmetic is
 *    visible rather than asserted.
 *
 * 2. **A post with no salary shows "not set", not 0.00.** Zero is a real pension
 *    and a wrong one; "not set" is the truth, and it is what the appointment form
 *    refuses to issue against.
 *
 * 3. **The "if all resign" column is a ceiling, not a forecast.** It is what the
 *    bank would pay a month if every active appointment on that post resigned at
 *    once. It is labelled as such, because a figure that looked like a forecast
 *    would be read as one.
 */
export function PensionPreviewPanel() {
  const data = trpc.admin.pensionPreview.useQuery();
  const [search, setSearch] = useState("");
  const [onlyPriced, setOnlyPriced] = useState(false);

  const rows = data.data?.rows ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyPriced && r.monthlyPension === null) return false;
      if (!q) return true;
      return r.post.toLowerCase().includes(q);
    });
  }, [rows, search, onlyPriced]);

  const share = data.data?.share ?? 0.5;
  const sharePct = Math.round(share * 100);

  return (
    <Panel>
      <PanelHeader
        title="Pension per post"
        subtitle={`What a resignation on each post would pay: ${sharePct}% of the post's salary, expressed monthly. A preview — nothing here pays anything.`}
      />

      <div className="space-y-3 px-5 py-4">
        {data.isLoading && <Loading />}

        {data.isError && (
          <p className="py-4 text-center text-[12.5px] text-destructive">
            The pension preview could not be read. {data.error.message}
          </p>
        )}

        {data.data && (
          <>
            {/* The headline: what the whole salary table implies. */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                  Monthly pension bill
                </p>
                <p className="num mt-1 text-[19px] font-semibold leading-tight text-foreground">
                  {fmtCompact(data.data.monthlyIfAllResign)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                  if every active appointment resigned
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                  A year of it
                </p>
                <p className="num mt-1 text-[19px] font-semibold leading-tight text-foreground">
                  {fmtCompact(data.data.yearlyIfAllResign)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">GCC, twelve payments</p>
              </div>
              <div
                className={`rounded-lg border px-3.5 py-3 ${
                  data.data.unpriced > 0
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-emerald-500/30 bg-emerald-500/5"
                }`}
              >
                <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                  Posts priced
                </p>
                <p className="num mt-1 text-[19px] font-semibold leading-tight text-foreground">
                  {data.data.priced}
                  <span className="text-[13px] font-normal text-muted-foreground">
                    {" "}
                    / {data.data.priced + data.data.unpriced}
                  </span>
                </p>
                <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                  {data.data.unpriced > 0
                    ? `${data.data.unpriced} still without a salary`
                    : "every post has a salary"}
                </p>
              </div>
            </div>

            {data.data.appointmentsOnUnpricedPosts > 0 && (
              <p className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11.5px] leading-snug text-amber-700 dark:text-amber-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <span className="num">{data.data.appointmentsOnUnpricedPosts}</span> active
                  appointment{data.data.appointmentsOnUnpricedPosts === 1 ? "" : "s"} sit on a post
                  with no salary fixed. They would pay no pension today — set the post's salary
                  above.
                </span>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find a post"
                  className="pl-8"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyPriced((v) => !v)}
                className={`rounded-md border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  onlyPriced
                    ? "border-mint/40 bg-mint/10 text-mint"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {onlyPriced ? "Showing priced only" : "Show priced only"}
              </button>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title={onlyPriced ? "No post has a salary yet" : "No post matches"}
                body={
                  onlyPriced
                    ? "Set a salary on a post above and its pension appears here."
                    : "Try a different word, or clear the search to see every post."
                }
              />
            ) : (
              <div className="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-[12.5px]">
                  <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-b border-border text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Post</th>
                      <th className="px-3 py-2 text-right font-medium">Salary</th>
                      <th className="px-3 py-2 text-right font-medium">Monthly salary</th>
                      <th className="px-3 py-2 text-right font-medium">Pension / month</th>
                      <th className="px-3 py-2 text-right font-medium">If all resign</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((r) => (
                      <tr key={r.post}>
                        <td className="px-3 py-2 text-foreground/90">{r.post}</td>
                        <td className="num whitespace-nowrap px-3 py-2 text-right">
                          {r.salaryAmount === null ? (
                            <span className="text-[11.5px] text-amber-300">not set</span>
                          ) : (
                            <span className="text-foreground">
                              {fmtGcc(r.salaryAmount)} GCC
                              <span className="ml-1 text-[10.5px] text-muted-foreground">
                                {r.frequency ? frequencyLabel(r.frequency).toLowerCase() : ""}
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2 text-right text-muted-foreground">
                          {r.monthlySalary === null ? "—" : fmtGcc(r.monthlySalary, 2)}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2 text-right font-medium text-foreground">
                          {r.monthlyPension === null ? (
                            <span className="text-[11.5px] font-normal text-muted-foreground">—</span>
                          ) : (
                            fmtGcc(r.monthlyPension, 2)
                          )}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2 text-right text-muted-foreground">
                          {r.monthlyPensionIfAllResign === null ? (
                            "—"
                          ) : r.activeAppointments > 0 ? (
                            <span>
                              {fmtCompact(r.monthlyPensionIfAllResign)}
                              <span className="ml-1 text-[10.5px]">
                                ({r.activeAppointments})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11.5px]">no one on it</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                The pension is <span className="text-foreground">{sharePct}%</span> of the salary the
                appointment was <span className="text-foreground">issued</span> with, paid monthly
                for as long as the administrator keeps the resignation accepted. A weekly salary is
                converted to a month first (× 365/12 ÷ 7), so a weekly post is not under-paid by a
                quarter. Changing a post's salary does not move the pension of an appointment already
                issued. <span className="text-foreground">If all resign</span> is a ceiling — what
                the bank would pay a month if every active appointment on that post resigned at once
                — not a forecast.
              </span>
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}
