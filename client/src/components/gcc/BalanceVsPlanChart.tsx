import { useMemo, useState } from "react";
import { fmtCompact, fmtGcc } from "@shared/gcc";

/**
 * §6.11 — the account's balance against the funding plan, over time.
 *
 * A line chart drawn with an SVG polyline rather than a chart library: the app
 * has no chart dependency, and one line plus one reference line is a small
 * amount of drawing.
 *
 * Three decisions worth stating, because each is easy to get wrong:
 *
 * 1. **The balance line is real; the plan line is today's plan.** Every movement
 *    stores the balance it left behind, so the balance series is read, not
 *    reconstructed. The plan, by contrast, is derived from the rates and the
 *    horizon as they stand NOW — nothing records what they were on a past day.
 *    So the plan is drawn flat and labelled "today's plan". A line that pretended
 *    to be historical would be a fabrication.
 *
 * 2. **The y-axis starts at zero.** A truncated axis makes a 0.1 % move look like
 *    a collapse, and this chart exists to answer "is the account gaining on the
 *    plan", which is a question about magnitude. Zero is the honest baseline.
 *
 * 3. **A day with no movement carries the previous balance forward.** The server
 *    returns every day in the window; a gap would read as missing data when the
 *    truth is that nothing moved.
 */

export type BalanceVsPlanPoint = {
  day: string;
  balance: number;
  plan: number;
  moved: boolean;
};

export type BalanceVsPlan = {
  days: number;
  series: BalanceVsPlanPoint[];
  plan: { required: number; years: number; population: number };
  opening: number;
  closing: number;
  change: number;
  gapNow: number;
  gapThen: number;
  covered: boolean;
  activeDays: number;
};

/** "2026-12-02" → "2 Dec". */
function shortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function BalanceVsPlanChart({
  data,
  range,
  onRangeChange,
  loading,
  height = 200,
}: {
  data: BalanceVsPlan | null | undefined;
  range?: number;
  onRangeChange?: (days: number) => void;
  loading?: boolean;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);

  const series = data?.series ?? [];

  // The top of the axis is the larger of the two lines, so the plan line is
  // always visible even when the balance is far below it.
  const max = useMemo(() => {
    const m = Math.max(...series.map((p) => Math.max(p.balance, p.plan)), 1);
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
        Open the current account to see its balance against the plan.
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

  const balancePath = series.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(2)},${y(p.balance).toFixed(2)}`).join(" ");
  const planY = y(data.plan.required);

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
            {data.change >= 0 ? "+" : ""}
            {fmtCompact(data.change)} GCC over {data.days} days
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
          {/* The plan, as a dashed reference line. */}
          <line
            x1={0}
            x2={W}
            y1={planY}
            y2={planY}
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

        {/* The hover targets: one invisible column per day, so the readout works
            anywhere on the plot rather than only on the line itself. */}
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
                {hovered.balance >= hovered.plan
                  ? `above the plan by ${fmtCompact(hovered.balance - hovered.plan)}`
                  : `short of the plan by ${fmtCompact(hovered.plan - hovered.balance)}`}
                {!hovered.moved && " · no movement that day"}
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

      {/* The legend, with the two figures that matter. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3">
        <span className="flex items-center gap-1.5 text-[11.5px]">
          <span className="h-0.5 w-4 shrink-0 rounded" style={{ background: "var(--mint)" }} />
          <span className="text-muted-foreground">Balance</span>
          <span className="num text-foreground">{fmtCompact(data.closing)}</span>
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px]">
          <span
            className="h-0.5 w-4 shrink-0 rounded"
            style={{
              background: "repeating-linear-gradient(90deg, var(--gold) 0 4px, transparent 4px 7px)",
            }}
          />
          <span className="text-muted-foreground">Plan (today)</span>
          <span className="num text-foreground">{fmtCompact(data.plan.required)}</span>
        </span>
        <span
          className={`num text-[11.5px] ${
            data.covered ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
          }`}
        >
          {data.covered
            ? `covered by ${fmtCompact(data.gapNow)}`
            : `short by ${fmtCompact(Math.abs(data.gapNow))}`}
        </span>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        The balance is read from the account's own movements — each one records the balance it left
        behind. The plan line is <span className="text-foreground">today's</span> plan, drawn flat:
        it is derived from the rates and the {data.plan.years}-year horizon as they stand now, and
        nothing records what they were on a past day, so a historical plan line would be invented.
        The axis starts at zero, so the height of the line is the real magnitude.{" "}
        <span className="num text-foreground">{data.activeDays}</span> of {data.days} days had a
        movement.
      </p>
    </div>
  );
}
