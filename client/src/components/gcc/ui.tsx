import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A panel: the app's one card surface. */
export function Panel({
  children,
  className,
  glow = true,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card",
        glow && "panel-glow",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-border px-5 py-4", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PanelBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-5 py-4", className)}>{children}</div>;
}

/** Page title block — the top of the type hierarchy. */
export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">{eyebrow}</p>
        )}
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground sm:text-[30px]">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** A single figure with a label — used across the wallet and admin panels. */
export function Stat({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "gold" | "mint" | "muted";
  className?: string;
}) {
  const toneClass =
    tone === "gold" ? "gold" : tone === "mint" ? "text-mint" : tone === "muted" ? "text-muted-foreground" : "text-foreground";
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("display mt-1.5 text-[22px] leading-none", toneClass)}>{value}</p>
      {hint && <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Designed empty state — every list and dashboard has one. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon && (
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary text-mint">
          {icon}
        </div>
      )}
      <div>
        <p className="text-[14px] font-semibold text-foreground">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 px-6 py-12 text-[13px] text-muted-foreground">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-mint" />
      {label}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-destructive-foreground">
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "mint" | "gold" | "warn" | "muted";
}) {
  const map = {
    default: "border-border bg-secondary text-secondary-foreground",
    mint: "border-mint/30 bg-mint/10 text-mint",
    gold: "border-gold/30 bg-gold/10 text-gold-soft",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    muted: "border-border bg-muted text-muted-foreground",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight",
        map[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Horizontal bar — the analytics charts are built from these, no chart lib. */
export function BarRow({
  label,
  value,
  max,
  suffix,
  tone = "mint",
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
  tone?: "mint" | "gold";
}) {
  const pct = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1.5">
      <div className="min-w-0">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="truncate text-[12.5px] text-foreground/90">{label}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className={cn("h-full rounded-full", tone === "gold" ? "bg-gold" : "bg-mint")}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <span className="num shrink-0 text-[12.5px] font-medium text-muted-foreground">
        {value.toLocaleString("en-US")}
        {suffix ? ` ${suffix}` : ""}
      </span>
    </div>
  );
}

/** A simple sparkline/column chart for the period series. */
export function ColumnChart({
  data,
  height = 120,
  format,
}: {
  data: { period: string; total: number }[];
  height?: number;
  format?: (n: number) => string;
}) {
  if (data.length === 0) {
    return (
      <p className="py-8 text-center text-[13px] text-muted-foreground">
        No ledger activity in this period yet.
      </p>
    );
  }
  const max = Math.max(...data.map((d) => Math.abs(d.total)), 1);
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((d) => {
          const h = Math.max(3, (Math.abs(d.total) / max) * (height - 18));
          return (
            <div key={d.period} className="group relative flex flex-1 flex-col items-center justify-end">
              <div
                className="w-full rounded-t-[3px] bg-gradient-to-t from-primary/40 to-mint transition-opacity group-hover:opacity-80"
                style={{ height: h }}
                title={`${d.period}: ${format ? format(d.total) : d.total.toLocaleString("en-US")}`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5">
        {data.map((d) => (
          <span key={d.period} className="flex-1 truncate text-center text-[10px] text-muted-foreground">
            {d.period}
          </span>
        ))}
      </div>
    </div>
  );
}
