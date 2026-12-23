import { useMemo, useState } from "react";
import { fmtCompact, fmtGcc } from "@shared/gcc";

/**
 * §6.9 — the pension bill against the bank's balance, over time.
 *
 * The question this chart answers is not "how much pension has been paid" but
 * "can the account keep paying the pension it has committed to". So it draws
 * three things, and each is honest about what it is:
 *
 * 1. **The balance is real.** Every movement stores the balance it left behind,
 *    so each day's close is read, not reconstructed. A day with no movement
 *    carries the previous balance forward — a gap would read as missing data.
 *
 * 2. **The pension paid is real.** It is the sum of the day's pension
 *    distributions — money that actually left the account.
 *
 * 3. **The bill is today's bill, drawn flat.** It is what the register says the
 *    account owes a month at the salaries and resignations as they stand now.
 *    Nothing records what the bill was on a past day, so a historical bill line
 *    would be invented; a flat line labelled "today's bill" is the truth.
 *
 * The y-axis starts at zero, because the question is about magnitude: a
 * truncated axis makes a 0.1 % move look like a collapse.
 */

export type PensionBillPoint = {
  day: string;
  balance: number;
  paid: number;
  bill: number;
  moved: boolean;
};

export type PensionBillVsBalance = {
  days: number;
  series: PensionBillPoint[];
  monthlyBill: number;
  yearlyBill: number;
  closingBalance: number;
  paidInWindow: number;
  monthsCovered: number | null;
  coveredYear: boolean | null;
  pensioners: number;
  activeDays: number;
};

/** "2026-12-02" → "2 Dec". */
function shortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function PensionBillChart({
  data,
  range,
  onRangeChange,
  loading,
  height = 200,
}: {
  data: PensionBillVsBalance | null | undefined;
  range?: number;
  onRangeChange?: (days: number) => void;
  loading?: boolean;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);

  const series = data?.series ?? [];

  // The top of the axis is the largest of the three lines, so the bill line is
  // always visible even when the balance is far below it.
  const max = useMemo(() => {
    const m = Math.max(...series.map((p) => Math.max(p.balance, p.bill, p.paid)), 1);
    return m;
  }, [series]);

  const labelEvery = series.length > 180 ? 30 : series.length > 90 ? 14 : series.length > 30 ? 7 : 3;

  if (loading) {
    return (
      <div className="px-5 py-8">
        <div className="animate-pulse rounded-lg bg-secondary/60" style={{ height }} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="px-5 py-8 text-center text-[12.5px] text-muted-foreground">
        Open the current account to see its balance against the pension bill.
      </div>
    );
  }

  if (series.length === 0) {
    return (
      <div className="px-5 py-8">
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
          <p className="text-[13px] font-medium text-foreground">No balance history yet</p>
          <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-muted-foreground">
            The chart fills in as money moves through this account — funding, payouts and the
            scheme's distributions.
          </p>
        </div>
      </div>
    );
  }

  const W = 1000;
  const H = height;
  const padTop = 8;
  const padBottom = 4;
  const plotH = H - padTop - padBottom;

  const x = (i: number) => (series.length === 1 ? W / 2 : (i / (series.length - 1)) * W);
  const y = (v: number) => padTop + plotH - (v / max) * plotH;

  const balancePath = series
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(2)},${y(p.balance).toFixed(2)}`)
    .join(" ");
  const billY = y(data.monthlyBill);

  const hovered = hover !== null ? series[hover] : null;

  return (
    <div className="px-5 py-4">
      {onRangeChange && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[30, 90, 365].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onRangeChange(d)}
                className={`rounded-md px-2.5 py-1 text-[11.5px] transition-colors ${
                  (range ?? 90) === d
                    ? "bg-primary/15 text-mint"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {d === 365 ? "1y" : `${d}d`}
              </button>
            ))}
          </div>
          <p className="num text-[11.5px] text-muted-foreground">
            {fmtCompact(data.paidInWindow)} GCC of pension paid over {data.days} days
          </p>
        </div>
      )}

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="w-full"
          style={{ height }}
          onMouseLeave={() => setHover(null)}
        >
          {/* The monthly bill, as a dashed reference line. */}
          <line
            x1={0}
            x2={W}
            y1={billY}
            y2={billY}
            stroke="var(--gold)"
            strokeWidth={1.5}
            strokeDasharray="6 5"
            vectorEffect="non-scaling-stroke"
            opacity={0.85}
          />

          {/* The balance. */}
          <path
            d={balancePath}
            fill="none"
            stroke="var(--mint)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />

          {/* The hovered day, marked. */}
          {hovered && (
            <line
              x1={x(hover as number)}
              x2={x(hover as number)}
              y1={0}
              y2={H}
              stroke="var(--border)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* The hover targets: one invisible column per day. */}
        <div className="absolute inset-0 flex">
          {series.map((p, i) => (
            <div
              key={p.day}
              className="flex-1"
              onMouseEnter={() => setHover(i)}
              title={`${shortDay(p.day)} · ${fmtGcc(p.balance, 2)} GCC`}
            />
          ))}
        </div>

        {hovered && (
          <div className="pointer-events-none absolute left-0 right-0 top-0 flex justify-center">
            <div className="rounded-md border border-border bg-card px-2.5 py-1.5 shadow-lg">
              <p className="num text-[11px] font-medium text-foreground">
                {shortDay(hovered.day)} · {fmtGcc(hovered.balance, 2)} GCC
              </p>
              <p className="num text-[10.5px] text-muted-foreground">
                {hovered.paid > 0
                  ? `${fmtCompact(hovered.paid)} GCC of pension paid that day`
                  : "no pension paid that day"}
                {!hovered.moved && " · no movement"}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* The axis. */}
      <div className="relative mt-1.5 h-3.5">
        {series.map((p, i) =>
          i % labelEvery === 0 ? (
            <span
              key={p.day}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[9.5px] text-muted-foreground"
              style={{ left: `${(i / Math.max(1, series.length - 1)) * 100}%` }}
            >
              {shortDay(p.day)}
            </span>
          ) : null,
        )}
      </div>

      {/* The legend, with the figures that matter. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3">
        <span className="flex items-center gap-1.5 text-[11.5px]">
          <span className="h-0.5 w-4 shrink-0 rounded" style={{ background: "var(--mint)" }} />
          <span className="text-muted-foreground">Balance</span>
          <span className="num text-foreground">{fmtCompact(data.closingBalance)}</span>
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px]">
          <span
            className="h-0.5 w-4 shrink-0 rounded"
            style={{
              background: "repeating-linear-gradient(90deg, var(--gold) 0 4px, transparent 4px 7px)",
            }}
          />
          <span className="text-muted-foreground">Bill (today)</span>
          <span className="num text-foreground">{fmtCompact(data.monthlyBill)}/mo</span>
        </span>
        {data.monthsCovered !== null && (
          <span
            className={`num text-[11.5px] ${
              data.coveredYear
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-amber-600 dark:text-amber-400"
            }`}
          >
            {/*
              A balance far above the bill yields an absurd month count (a
              trillion-GCC account against a 1,500-GCC bill is 250 billion
              months). Past a century the exact figure stops meaning anything, so
              it is stated as a bound rather than printed in full.
            */}
            {data.monthsCovered >= 1200
              ? "covers over a century of the bill"
              : data.monthsCovered >= 1
                ? `covers ${data.monthsCovered.toFixed(1)} months of the bill`
                : "does not cover a month of the bill"}
          </span>
        )}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        The balance and the pension paid are read from the account's own movements — each one
        records the balance it left behind. The bill line is{" "}
        <span className="text-foreground">today's</span> bill, drawn flat: it is what the register
        says the account owes a month at the salaries and resignations as they stand now, and
        nothing records what it was on a past day, so a historical bill line would be invented. The
        axis starts at zero, so the height of the line is the real magnitude.{" "}
        <span className="num text-foreground">{data.activeDays}</span> of {data.days} days had a
        movement.
        {data.monthlyBill > 0 && data.monthlyBill < max / 100 && (
          <>
            {" "}
            The bill line sits on the axis here because the balance is more than a hundred times the
            monthly bill — the months-covered figure above is the readable answer at this scale.
          </>
        )}
      </p>
    </div>
  );
}
