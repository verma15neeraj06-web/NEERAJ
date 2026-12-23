import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, Wallet } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { fmtCompact, fmtGcc } from "@shared/gcc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";

/**
 * §6.11 — what the built-in bank account must hold for the scheme's population.
 *
 * The panel's job is to show its working. A single "you need 3.2 quadrillion
 * GCC" would be a number nobody can check, so every line carries the rate the
 * scheme states, what one consumer costs a year, and the multiplication that
 * produced the total. The two reserves are marked as one-off, because they are
 * ceilings held once — not per-consumer payments — and multiplying them by the
 * population would be the single easiest way to make this figure meaningless.
 *
 * Salary and pension are named at the bottom as NOT in the total, with the
 * reason: they have no rate to multiply until the administrator sets the posts.
 */
export function FundingPanel() {
  const utils = trpc.useUtils();
  const funding = trpc.admin.funding.useQuery();
  const fund = trpc.admin.fundToPlan.useMutation({
    onSuccess: async () => {
      await utils.admin.funding.invalidate();
      await utils.admin.bankAccount.invalidate();
    },
  });
  const [error, setError] = useState<string | null>(null);
  const [horizon, setHorizon] = useState<string>("");
  const [horizonMsg, setHorizonMsg] = useState<string | null>(null);

  const setHorizonYears = trpc.admin.setFundingHorizon.useMutation({
    onSuccess: async (r) => {
      await utils.admin.funding.invalidate();
      await utils.admin.balanceVsPlan.invalidate();
      setHorizonMsg(`The account is now funded for ${r.years} years.`);
      setHorizon("");
    },
    onError: (e) => setHorizonMsg(e.message),
  });

  const data = funding.data;
  const plan = data?.plan;

  // The input starts empty and shows the current horizon as its placeholder, so
  // an untouched field never silently re-saves the value it already holds.
  const horizonValue = horizon === "" ? String(plan?.years ?? "") : horizon;

  async function onFund() {
    setError(null);
    try {
      await fund.mutateAsync();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The top-up did not go through.");
    }
  }

  return (
    <Panel>
      <PanelHeader
        title="Funding for the scheme's population"
        subtitle="What the account must hold to serve every consumer the scheme is written for."
      />
      <PanelBody>

      {funding.isLoading && (
        <p className="py-6 text-center text-[12.5px] text-muted-foreground">Working out the plan…</p>
      )}

      {funding.isError && (
        <p className="py-6 text-center text-[12.5px] text-destructive">
          The funding plan could not be read. {funding.error.message}
        </p>
      )}

      {plan && data && (
        <div className="space-y-4">
          {/* The headline: required vs held. */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-3">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                Required
              </p>
              <p className="num mt-1 text-[19px] font-semibold leading-tight text-foreground">
                {fmtCompact(plan.required)}
              </p>
              <p className="num mt-0.5 text-[10.5px] text-muted-foreground">
                GCC over {plan.years} years
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-3">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                The account holds
              </p>
              <p className="num mt-1 text-[19px] font-semibold leading-tight text-foreground">
                {fmtCompact(data.balance)}
              </p>
              <p className="num mt-0.5 text-[10.5px] text-muted-foreground">GCC</p>
            </div>
            <div
              className={`rounded-lg border px-3.5 py-3 ${
                data.covered
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-amber-500/30 bg-amber-500/5"
              }`}
            >
              <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
                {data.covered ? "Covered" : "Short by"}
              </p>
              <p
                className={`num mt-1 text-[19px] font-semibold leading-tight ${
                  data.covered ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {data.covered ? "—" : fmtCompact(Math.abs(data.shortfall))}
              </p>
              <p className="num mt-0.5 text-[10.5px] text-muted-foreground">
                {data.covered ? "the plan is met" : "GCC"}
              </p>
            </div>
          </div>

          {/* The working, line by line. */}
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-[12px]">
              <thead className="bg-muted/40">
                <tr className="text-left text-[10.5px] uppercase tracking-[0.07em] text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Scheme</th>
                  <th className="px-3 py-2 font-medium">Rate</th>
                  <th className="px-3 py-2 text-right font-medium">Per consumer / year</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {plan.lines.map((line: (typeof plan.lines)[number]) => (
                  <tr key={line.key} className="border-t border-border align-top">
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-foreground">{line.label}</p>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">
                        {line.working}
                      </p>
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                      {line.rate}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                      {line.oneOff ? (
                        <span className="text-[10.5px] uppercase tracking-wide">one-off</span>
                      ) : (
                        fmtGcc(line.perConsumerYear, 0)
                      )}
                    </td>
                    <td className="num whitespace-nowrap px-3 py-2.5 text-right font-medium text-foreground">
                      {fmtCompact(line.total)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-border bg-muted/30">
                  <td className="px-3 py-2.5 font-medium text-foreground" colSpan={3}>
                    Recurring {fmtCompact(plan.recurringTotal)} over {plan.years} years + reserves{" "}
                    {fmtCompact(plan.reserves)}
                  </td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-right font-semibold text-foreground">
                    {fmtCompact(plan.required)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Funded for{" "}
              <span className="num text-foreground">{plan.population.toLocaleString("en-US")}</span>{" "}
              consumers over <span className="num text-foreground">{plan.years}</span> years. The
              emergency and award funds are held once at their stated size — they are ceilings, not
              per-consumer payments, so they are not multiplied by the population or the horizon.
            </span>
          </p>

          {/* The horizon is a policy decision, so it is set here rather than in code. */}
          <div className="rounded-lg border border-border bg-muted/20 px-3.5 py-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Funding horizon (years)</Label>
                <Input
                  type="number"
                  min="1"
                  max="10000"
                  step="1"
                  value={horizonValue}
                  onChange={(e) => {
                    setHorizon(e.target.value);
                    setHorizonMsg(null);
                  }}
                  className="h-9 w-32"
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={
                  setHorizonYears.isPending ||
                  horizon === "" ||
                  !(Number(horizon) > 0) ||
                  Number(horizon) === plan.years
                }
                onClick={() => setHorizonYears.mutate({ years: Number(horizon) })}
              >
                {setHorizonYears.isPending ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save horizon"
                )}
              </Button>
              <p className="max-w-md text-[11px] leading-snug text-muted-foreground">
                Multiplies the recurring streams (living support, plantation) only. The two reserves
                are held once, so the horizon does not touch them. Changing it changes the plan — and
                therefore the shortfall — immediately.
              </p>
            </div>
            {horizonMsg && (
              <p className="mt-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-[11.5px] text-foreground">
                {horizonMsg}
              </p>
            )}
          </div>
          <div className="rounded-lg border border-border bg-muted/20 px-3.5 py-3">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted-foreground">
              Not in this total
            </p>
            <ul className="mt-1.5 space-y-1">
              {plan.unpriced.map((u: string) => (
                <li key={u} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                  <span>{u}</span>
                </li>
              ))}
            </ul>
          </div>

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[11.5px] text-destructive">
              {error}
            </p>
          )}

          {fund.isSuccess && (
            <p
              className={`flex items-start gap-1.5 rounded-md border px-3 py-2 text-[11.5px] ${
                fund.data.alreadyCovered
                  ? "border-border bg-muted/30 text-muted-foreground"
                  : "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {fund.data.alreadyCovered ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                {fund.data.alreadyCovered
                  ? "The account already covers the plan — nothing was credited."
                  : `Credited ${fmtGcc(fund.data.credited, 2)} GCC. The account now holds ${fmtGcc(fund.data.balance, 2)} GCC.`}
              </span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={onFund}
              disabled={fund.isPending || data.covered || !data.account}
              size="sm"
            >
              {fund.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Funding…
                </>
              ) : data.covered ? (
                <>
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Already covered
                </>
              ) : (
                <>
                  <Wallet className="mr-1.5 h-3.5 w-3.5" />
                  Fund the shortfall
                </>
              )}
            </Button>
            {!data.account && (
              <span className="flex items-center gap-1.5 text-[11.5px] text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Open the current account first.
              </span>
            )}
            {data.account && !data.covered && (
              <span className="text-[11px] text-muted-foreground">
                Credits the difference only — pressing it twice does not double the balance.
              </span>
            )}
          </div>
        </div>
      )}
      </PanelBody>
    </Panel>
  );
}
