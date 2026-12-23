import { useEffect, useRef } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { registrationSummary, type RegistrationValues } from "@shared/registration";

/**
 * The single summary at the top of a registration form.
 *
 * §1.2 makes every field compulsory, so the form's job is to tell the user, in
 * one place, exactly what is still outstanding — rather than one error line
 * after a failed submit, or the browser stopping at the first empty input.
 *
 * It reads the same `registrationSummary` the submit handler and the server
 * procedure use, so the count, the list and the refusal can never disagree.
 * It updates as the user types: a field disappears from the list the moment it
 * is filled, and the panel turns into a "ready" state when nothing is left.
 */
export function RegistrationSummary({
  values,
  tone = "mint",
  attention = false,
}: {
  values: RegistrationValues;
  tone?: "mint" | "gold";
  /** Set after a submit attempt with fields outstanding — draws the eye to it. */
  attention?: boolean;
}) {
  const summary = registrationSummary(values);
  const ref = useRef<HTMLDivElement>(null);

  // On a refused submit, bring the summary into view — it may be scrolled off
  // the top of a long form, and an error the user cannot see is not an error.
  useEffect(() => {
    if (attention && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [attention]);

  const accent = tone === "gold" ? "text-gold-soft" : "text-mint";
  const accentBg = tone === "gold" ? "bg-gold" : "bg-mint";
  const filled = summary.total - summary.remaining;
  const pct = Math.round((filled / summary.total) * 100);

  if (summary.complete) {
    return (
      <div
        ref={ref}
        className="rounded-lg border border-mint/30 bg-mint/[0.07] px-4 py-3"
        role="status"
        aria-live="polite"
      >
        <p className="flex items-center gap-2 text-[13px] font-medium text-mint">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          All {summary.total} fields are filled — ready to open the account.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={cn(
        "rounded-lg border px-4 py-3.5",
        attention
          ? "border-destructive/50 bg-destructive/[0.08]"
          : "border-border bg-secondary/40",
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
          <CircleAlert className={cn("h-4 w-4 shrink-0", attention ? "text-destructive-foreground" : accent)} />
          {summary.remaining === summary.total
            ? `All ${summary.total} fields are still to fill`
            : `${summary.remaining} of ${summary.total} fields still to fill`}
        </p>
        <p className="num text-[12px] text-muted-foreground">
          {filled} / {summary.total} done
        </p>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-border/70">
        <div
          className={cn("h-full rounded-full transition-[width] duration-300", accentBg)}
          style={{ width: `${Math.max(pct, 1.5)}%` }}
        />
      </div>

      <ul className="mt-3 flex flex-wrap gap-1.5">
        {summary.missing.map((label) => (
          <li
            key={label}
            className={cn(
              "rounded-full border px-2 py-0.5 text-[11.5px] leading-tight",
              attention
                ? "border-destructive/40 bg-destructive/10 text-destructive-foreground"
                : "border-border bg-card text-muted-foreground",
            )}
          >
            {label}
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
        You can open the account now and fill the rest later. It stays{" "}
        <span className="text-foreground/80">pending</span> until the administrator activates it —
        and benefits start only from that moment.
      </p>
    </div>
  );
}
