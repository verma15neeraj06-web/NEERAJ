import { useMemo, useState } from "react";
import { CreditCard, Globe2, Landmark, Search, Smartphone } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Badge, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { Input } from "@/components/ui/input";
import { RAIL_KINDS, type RailKind } from "@shared/rails";

const FILTER_TABS: { value: "all" | "bank" | "upi" | "card" | RailKind; label: string }[] = [
  { value: "all", label: "All world rails" },
  { value: "bank", label: "Bank & clearing" },
  { value: "upi", label: "UPI & instant" },
  { value: "card", label: "Card networks" },
  { value: "wallet", label: "Digital wallets" },
  { value: "mobile_money", label: "Mobile money" },
  { value: "remittance", label: "Remittance" },
  { value: "crypto", label: "Crypto" },
  { value: "open_banking", label: "Open banking" },
  { value: "voucher", label: "Cash & voucher" },
];

export function LiveWorldRails({ compact = false }: { compact?: boolean }) {
  const live = trpc.ref.liveRails.useQuery();
  const [tab, setTab] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(!compact);

  const rails = live.data?.rails ?? [];

  const counts = useMemo(() => {
    const bank = rails.filter((r) => r.kind === "wire" || r.kind === "ach").length;
    const instant = rails.filter((r) => r.kind === "instant").length;
    const card = rails.filter((r) => r.kind === "card").length;
    return { bank, instant, card, total: rails.length };
  }, [rails]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rails.filter((r) => {
      if (tab === "bank" && r.kind !== "wire" && r.kind !== "ach") return false;
      else if (tab === "upi" && r.kind !== "instant") return false;
      else if (tab !== "all" && tab !== "bank" && tab !== "upi" && r.kind !== tab) return false;
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        r.regions.join(" ").toLowerCase().includes(q) ||
        r.currencies.join(" ").toLowerCase().includes(q)
      );
    });
  }, [rails, tab, query]);

  if (live.isLoading || rails.length === 0) return null;

  return (
    <Panel>
      <PanelHeader
        title="Connected world payment rails"
        subtitle={`${counts.total} global networks live — ${counts.bank} bank wire & clearing rails, ${counts.instant} UPI & instant schemes, ${counts.card} card networks, plus digital wallets, mobile money & crypto.`}
        action={
          <div className="flex items-center gap-2">
            <Badge tone="mint">{counts.total} live</Badge>
            {compact && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-[12px] font-medium text-mint hover:underline"
              >
                {expanded ? "Hide directory" : "Browse all rails"}
              </button>
            )}
          </div>
        }
      />
      {expanded && (
        <PanelBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search rail, country code or currency"
                className="h-8 pl-8 text-[12px]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTER_TABS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setTab(f.value)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    tab === f.value
                      ? "border-mint/40 bg-mint/10 text-mint"
                      : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid max-h-[320px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((r) => {
              const Icon =
                r.kind === "card"
                  ? CreditCard
                  : r.kind === "instant"
                    ? Smartphone
                    : r.kind === "wire" || r.kind === "ach"
                      ? Landmark
                      : Globe2;
              const kindLabel = RAIL_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind;
              return (
                <div
                  key={r.id}
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-card/70 px-3 py-2"
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] font-medium text-foreground">{r.label}</span>
                      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-mint">live</span>
                    </div>
                    <p className="truncate text-[10.5px] text-muted-foreground">
                      {kindLabel} · {r.regions.join(", ")} · {r.currencies.join(", ")}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground/80">{r.settlement}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </PanelBody>
      )}
    </Panel>
  );
}
