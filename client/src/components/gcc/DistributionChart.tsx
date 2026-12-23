import { useMemo, useState } from "react";
import { fmtCompact, fmtGcc } from "@shared/gcc";
import { bankFundLabel } from "@shared/payout";

/**
 * §6.9 — the distribution history, as a chart.
 *
 * A stacked column chart, drawn with plain divs rather than a chart library: the
 * app has no chart dependency, and adding one for a single 30-bar chart would be
 * a large amount of code to keep working for a small amount of drawing.
 *
 * Two decisions worth stating, because both are easy to get wrong:
 *
 * 1. **The bars are money PAID OUT, not the account's balance.** The server
 *    already flips the sign (movements are stored as debits), so nothing here
 *    negates anything. A chart that showed the balance would fall on every
 *    distribution day and read as the bank losing money.
 *
 * 2. **A day with nothing paid is a zero bar, not a gap.** The server returns
 *    every day in the window, so the axis is continuous. A gap would read as
 *    missing data when the truth is that nothing was due.
 *
 * The stack is per fund, so a tall bar can be read as "living support was paid
 * that day" rather than just "money moved". The legend carries the window's
 * totals per stream, which is the number an administrator actually wants.
 */

export type DistributionDay = {
  day: string;
  total: number;
  count: number;
  byFund: Record<string, number>;
};

export type DistributionHistory = {
  days: number;
  series: DistributionDay[];
  total: number;
  count: number;
  byFund: { fund: string; amount: number }[];
  peak: { day: string; total: number } | null;
};

/** A stable colour per fund, so the same stream is the same colour every load. */
const FUND_COLOURS: Record<string, string> = {
  living: "var(--mint)",
  plantation: "#4ade80",
  salary: "var(--gold)",
  pension: "var(--gold-soft)",
  emergency: "#60a5fa",
  award: "#c084fc",
  other: "#64748b",
};

function fundColour(fund: string): string {
  return FUND_COLOURS[fund] ?? FUND_COLOURS.other;
}

/** "2026-12-02" → "2 Dec". Short, because 30 of them share one axis. */
function shortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function DistributionChart({
  history,
  height = 168,
  onRangeChange,
  range,
  loading,
}: {
  history: DistributionHistory | null | undefined;
  height?: number;
  onRangeChange?: (days: number) => void;
  range?: number;
  loading?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);

  const series = history?.series ?? [];
  const max = useMemo(
    () => Math.max(...series.map((d) => d.total), 1),
    [series],
  );

  // Only label every Nth day, so 30 labels do not overlap into a smear.
  const labelEvery = series.length > 60 ? 14 : series.length > 30 ? 7 : series.length > 14 ? 3 : 1;

  const hovered = hover !== null ? series[hover] : null;

  if (loading) {
    return (
      <div className="px-5 py-8">
        <div className="h-[168px] animate-pulse rounded-lg bg-secondary/60" />
      </div>
    );
  }

  if (!history) {
    return (
      <div className="px-5 py-8 text-center text-[12.5px] text-muted-foreground">
        Open the current account to see its distribution history.
      </div>
    );
  }

  if (history.count === 0) {
    return (
      <div className="px-5 py-8">
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
          <p className="text-[13px] font-medium text-foreground">Nothing has been distributed yet</p>
          <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-muted-foreground">
            The chart fills in as the bank pays living support, plantation, salary and pension out of this account.
            Press <span className="text-foreground">Run now</span> above to make the first pass.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 py-4">
      {/* Range buttons — the window the chart covers. */}
      {onRangeChange && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onRangeChange(d)}
                className={`rounded-md px-2.5 py-1 text-[11.5px] transition-colors ${
                  (range ?? 30) === d
                    ? "bg-primary/15 text-mint"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <p className="num text-[11.5px] text-muted-foreground">
            {fmtCompact(history.total)} GCC paid over {history.days} days
          </p>
        </div>
      )}

      {/* The plot. `items-end` so bars grow from the baseline. */}
      <div className="relative">
        <div className="flex items-end gap-[2px]" style={{ height }}>
          {series.map((d, i) => {
            const h = d.total > 0 ? Math.max(2, (d.total / max) * (height - 4)) : 0;
            const isHover = hover === i;
            return (
              <div
                key={d.day}
                className="group relative flex flex-1 flex-col justify-end"
                style={{ height }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                {d.total > 0 ? (
                  <div
                    className="w-full overflow-hidden rounded-t-[2px] transition-opacity"
                    style={{
                      height: h,
                      opacity: isHover ? 1 : 0.82,
                      display: "flex",
                      flexDirection: "column-reverse",
                    }}
                  >
                    {/* Stacked by fund, largest at the bottom so the shape is stable. */}
                    {Object.entries(d.byFund)
                      .sort((a, b) => b[1] - a[1])
                      .map(([fund, amount]) => (
                        <div
                          key={fund}
                          style={{
                            height: `${(amount / d.total) * 100}%`,
                            background: fundColour(fund),
                          }}
                        />
                      ))}
                  </div>
                ) : (
                  <div className="w-full" style={{ height: 1, background: "var(--border)" }} />
                )}
              </div>
            );
          })}
        </div>

        {/* The hovered day's figures, pinned above the plot. */}
        {hovered && (
          <div className="pointer-events-none absolute -top-1 left-0 right-0 flex justify-center">
            <div className="rounded-md border border-border bg-card px-2.5 py-1.5 shadow-lg">
              <p className="num text-[11px] font-medium text-foreground">
                {shortDay(hovered.day)} · {fmtGcc(hovered.total, 2)} GCC
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                {hovered.count} credit{hovered.count === 1 ? "" : "s"}
                {Object.keys(hovered.byFund).length > 0 &&
                  ` · ${Object.entries(hovered.byFund)
                    .sort((a, b) => b[1] - a[1])
                    .map(([f, a]) => `${bankFundLabel(f)} ${fmtCompact(a)}`)
                    .join(", ")}`}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* The axis. Each label is positioned at its day's centre and allowed to
          overflow its own slot — a flex-1 span would truncate "12 Nov" to "12 N…"
          because thirty days share the width. */}
      <div className="relative mt-1.5 h-3.5">
        {series.map((d, i) =>
          i % labelEvery === 0 ? (
            <span
              key={d.day}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[9.5px] text-muted-foreground"
              style={{ left: `${((i + 0.5) / series.length) * 100}%` }}
            >
              {shortDay(d.day)}
            </span>
          ) : null,
        )}
      </div>

      {/* The legend: the window's total per stream, which is the useful number. */}
      {history.byFund.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3">
          {history.byFund.map((f) => (
            <span key={f.fund} className="flex items-center gap-1.5 text-[11.5px]">
              <span
                className="h-2 w-2 shrink-0 rounded-[2px]"
                style={{ background: fundColour(f.fund) }}
              />
              <span className="text-muted-foreground">{bankFundLabel(f.fund)}</span>
              <span className="num text-foreground">{fmtCompact(f.amount)}</span>
            </span>
          ))}
        </div>
      )}

      {history.peak && history.peak.total > 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Busiest day: <span className="num text-foreground">{shortDay(history.peak.day)}</span> —{" "}
          <span className="num text-foreground">{fmtGcc(history.peak.total, 2)} GCC</span> across{" "}
          {history.count} credit{history.count === 1 ? "" : "s"} in the window.
        </p>
      )}
    </div>
  );
}
