import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Globe2,
  Layers,
  Lock,
  Plug,
  Search,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COUNTRIES, fmtGcc } from "@shared/gcc";
import type { DualRailService } from "@shared/dualRail";

const fmtUsd = (n: number) =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DualRail({ variant = "consumer" }: { variant?: "consumer" | "admin" }) {
  const status = trpc.dualRail.status.useQuery();
  const [regionFilter, setRegionFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [onlyLive, setOnlyLive] = useState(false);

  const [simCountry, setSimCountry] = useState("IN");
  const [simService, setSimService] = useState<DualRailService>("cross_border");
  const [simAmount, setSimAmount] = useState("100");

  const corridors = trpc.dualRail.corridors.useQuery({
    region: regionFilter,
    query: query.trim() || undefined,
    onlyLive,
  });

  const parsedAmount = Number(simAmount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount >= 0.01 ? parsedAmount : 100;

  const quote = trpc.dualRail.quote.useQuery({
    countryCode: simCountry,
    service: simService,
    amountGcc: validAmount,
  });

  const visibleCorridors = useMemo(() => (corridors.data ?? []).slice(0, 80), [corridors.data]);

  if (status.isLoading) {
    return (
      <AppShell variant={variant}>
        <Loading label="Loading Global Consumer Coin Dual-Rail Payment Stack…" />
      </AppShell>
    );
  }

  if (status.error || !status.data) {
    return (
      <AppShell variant={variant}>
        <ErrorNote>{status.error?.message || "Unable to load dual-rail status."}</ErrorNote>
      </AppShell>
    );
  }

  const snap = status.data;

  return (
    <AppShell variant={variant}>
      <div className="space-y-6">
        <PageTitle
          eyebrow={`International clearing architecture · SWIFT/BIC ${snap.swiftBic}`}
          title="GCC Dual-Rail Payment Stack"
          description="Combines Rail 1 (Built-in Sovereign Settlement — always active with zero external API keys) with Rail 2 (External Clearing & Telecom APIs — auto-activates when merchant credentials are configured server-side) across all 195 countries."
        />

        {/* Top KPI Summary */}
        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat
              label="Rail 1 (Built-in)"
              value="ACTIVE"
              tone="mint"
              hint="Zero keys required"
            />
            <Stat
              label="Rail 2 (External APIs)"
              value={`${snap.rail2.connectedCount}/${snap.rail2.totalConnectors}`}
              tone={snap.rail2.connectedCount > 0 ? "mint" : "gold"}
              hint={snap.rail2.connectedCount > 0 ? "Live auto-routing" : "Standby (auto-switches)"}
            />
            <Stat
              label="Countries covered"
              value={String(snap.totalCountries)}
              hint="ISO 4217 · ITU-T E.164"
            />
            <Stat
              label="International standards"
              value={String(snap.standards.length)}
              tone="gold"
              hint="ISO 20022 · Mod-97 IBAN"
            />
          </PanelBody>
        </Panel>

        {/* Honest No-Secrets Explanation */}
        <div className="flex items-start gap-3 rounded-lg border border-mint/30 bg-mint/10 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
          <p>
            <strong className="text-foreground">No manual API key entry needed to operate:</strong> Global Consumer Coin
            runs end-to-end on <strong className="text-mint">Rail 1 (Built-in Sovereign Settlement)</strong> right now —
            every wallet transfer, deposit claim, cross-border quote, commerce order, QR receipt, and 100% refund works
            without entering external secrets. When bank, FX, or telecom credentials are ever supplied in server
            environment variables, <strong className="text-foreground">Rail 2</strong> activates automatically with zero
            code changes and automatic Rail 1 failover.
          </p>
        </div>

        {/* Dual-Rail Architecture Comparison */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="border-mint/35">
            <PanelHeader
              title="Rail 1 — GCC Built-in Sovereign Settlement"
              subtitle="Primary always-on clearing rail · Zero external API dependency"
            />
            <PanelBody className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-mint">
                  <ShieldCheck className="h-4 w-4" />
                  Live &amp; Operational
                </span>
                <Badge tone="mint">No secrets needed</Badge>
              </div>
              <ul className="space-y-1.5 text-[12.5px] text-muted-foreground">
                {snap.rail1.capabilities.map((cap) => (
                  <li key={cap} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Button asChild size="sm">
                  <Link href="/wallet/payments">
                    <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                    Deposit &amp; payout
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/cross-border">
                    <Globe2 className="mr-1.5 h-3.5 w-3.5" />
                    Cross-border FX
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/recharges">
                    <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                    Mobile &amp; DTH
                  </Link>
                </Button>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Rail 2 — External Clearing & Carrier Connectors"
              subtitle="Auto-routes live bank, FX & telecom traffic when configured server-side"
            />
            <PanelBody className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                  <Plug className="h-4 w-4 text-gold-soft" />
                  {snap.rail2.connectedCount} of {snap.rail2.totalConnectors} connectors active
                </span>
                <Badge tone={snap.rail2.connectedCount > 0 ? "mint" : "gold"}>
                  {snap.rail2.connectedCount > 0 ? "Auto-routing" : "Standby (Rail 1 active)"}
                </Badge>
              </div>
              <div className="max-h-[265px] space-y-2 overflow-y-auto pr-1">
                {snap.connectors.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-border bg-secondary/30 p-2.5 text-[12px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{c.name}</p>
                        <p className="text-[11px] text-muted-foreground">{c.coverage}</p>
                      </div>
                      <Badge tone={c.configured ? "mint" : "muted"}>
                        {c.configured ? c.mode : "Standby"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10.5px] text-muted-foreground">
                      Fallback: {c.fallbackRail}
                    </p>
                    {variant === "admin" && (
                      <p className="num mt-1 text-[10px] text-gold-soft/85">
                        Env keys: {c.requiredEnv.join(" · ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {variant === "admin" && (
                <div className="flex flex-wrap gap-2 border-t border-border pt-2.5">
                  <Button asChild size="sm" variant="outline">
                    <Link href="/admin/gateway">
                      Gateway console
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/admin/recharges">
                      Telecom dispatch
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/admin/rails">
                      World rail registry
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        {/* Interactive Dual-Rail Routing Quote Simulator */}
        <Panel>
          <PanelHeader
            title="Live Dual-Rail Routing & ISO 20022 Quote"
            subtitle="Preview which rail executes a payment, FX transfer, or mobile recharge in any of the 195 countries before submitting."
          />
          <PanelBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Country (195)</Label>
                <select
                  value={simCountry}
                  onChange={(e) => setSimCountry(e.target.value)}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code} · {c.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Service flow</Label>
                <select
                  value={simService}
                  onChange={(e) => setSimService(e.target.value as DualRailService)}
                  className="h-9 w-full rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
                >
                  <option value="cross_border">Cross-border FX transfer</option>
                  <option value="deposit">Wallet deposit</option>
                  <option value="payout">Bank / UPI payout</option>
                  <option value="telecom_recharge">Mobile / DTH recharge</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Amount (GCC)</Label>
                <Input
                  type="number"
                  min={0.01}
                  step="1"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                />
              </div>
            </div>

            {quote.isLoading ? (
              <Loading label="Calculating dual-rail route…" />
            ) : quote.data ? (
              <div className="grid gap-3 rounded-lg border border-border bg-secondary/35 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">Selected rail</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge tone={quote.data.activeRail === "rail_2_live" ? "mint" : "gold"}>
                      {quote.data.activeRail === "rail_2_live" ? "Rail 2 Live" : "Rail 1 Built-in"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[12px] font-medium text-foreground">{quote.data.providerLabel}</p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">Converted payout</p>
                  <p className="num mt-1 text-[15px] font-bold text-mint">
                    {quote.data.currency} {quote.data.amountLocal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="num text-[11px] text-muted-foreground">
                    {fmtGcc(quote.data.amountGcc)} GCC · {fmtUsd(quote.data.amountUsd)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">Local scheme &amp; dial</p>
                  <p className="mt-1 text-[12px] font-medium text-foreground">{quote.data.localScheme}</p>
                  <p className="num text-[11px] text-muted-foreground">
                    {quote.data.dialCode} · Fee {fmtGcc(quote.data.networkFeeGcc)} GCC
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">ISO 20022 Ref</p>
                  <p className="num mt-1 break-all text-[11px] font-semibold text-gold-soft">
                    {quote.data.iso20022Ref}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-muted-foreground">{quote.data.settlementEta}</p>
                </div>
                <p className="col-span-full border-t border-border pt-2 text-[11.5px] text-muted-foreground">
                  <strong className="text-foreground">Failover guarantee:</strong> {quote.data.fallbackLabel}
                </p>
              </div>
            ) : null}
          </PanelBody>
        </Panel>

        {/* International Standards Grid */}
        <Panel>
          <PanelHeader
            title="International Banking & Telecom Standards"
            subtitle="Built into every GCC wallet, cross-border quote, receipt, and order across all 195 countries."
          />
          <PanelBody className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {snap.standards.map((std) => (
              <div key={std.code} className="rounded-lg border border-border bg-secondary/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[12px] font-bold text-gold-soft">{std.code}</span>
                  <Badge tone="mint">Active</Badge>
                </div>
                <p className="mt-1 text-[12.5px] font-semibold text-foreground">{std.name}</p>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">{std.scope}</p>
              </div>
            ))}
          </PanelBody>
        </Panel>

        {/* 195-Country Dual-Rail Routing Matrix */}
        <Panel>
          <PanelHeader
            title="195-Country Dual-Rail Routing Matrix"
            subtitle="Every country has an active instant local scheme mapping, Rail 1 fallback, and ISO 4217 / E.164 coverage."
          />
          <PanelBody className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search country, ISO code, currency, UPI, SEPA, FedNow…"
                  className="pl-8 text-[12.5px]"
                />
              </div>
              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
              >
                <option value="all">All regions</option>
                <option value="Asia">Asia</option>
                <option value="Europe">Europe</option>
                <option value="North America">North America</option>
                <option value="South America">South America</option>
                <option value="Africa">Africa</option>
                <option value="Oceania">Oceania</option>
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-[12px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={onlyLive}
                  onChange={(e) => setOnlyLive(e.target.checked)}
                  className="accent-emerald-500"
                />
                Rail 2 live only
              </label>
              <span className="ml-auto text-[12px] text-muted-foreground">
                Showing {visibleCorridors.length} of {corridors.data?.length ?? 0}
              </span>
            </div>

            {corridors.isLoading ? (
              <Loading label="Loading 195-country corridors…" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
                      <th className="py-2 pr-3">Country</th>
                      <th className="py-2 pr-3">Local instant schemes</th>
                      <th className="py-2 pr-3">Deposit</th>
                      <th className="py-2 pr-3">Payout / FX</th>
                      <th className="py-2 pr-3">Telecom / BBPS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCorridors.map((r) => (
                      <tr key={r.countryCode} className="border-b border-border/60">
                        <td className="py-2 pr-3">
                          <p className="font-semibold text-foreground">
                            {r.countryName} <span className="num text-muted-foreground">({r.countryCode})</span>
                          </p>
                          <p className="num text-[10.5px] text-muted-foreground">
                            {r.currency} · {r.dialCode} · {r.region}
                          </p>
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">{r.localScheme}</td>
                        <td className="py-2 pr-3">
                          <Badge tone={r.depositRail === "rail_2_live" ? "mint" : "gold"}>
                            {r.depositRail === "rail_2_live" ? "Rail 2" : "Rail 1"}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          <Badge
                            tone={
                              r.payoutRail === "rail_2_live" || r.crossBorderRail === "rail_2_live"
                                ? "mint"
                                : "gold"
                            }
                          >
                            {r.crossBorderRail === "rail_2_live"
                              ? "Rail 2 FX"
                              : r.payoutRail === "rail_2_live"
                                ? "Rail 2"
                                : "Rail 1"}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          <Badge tone={r.telecomRail === "rail_2_live" ? "mint" : "gold"}>
                            {r.telecomRail === "rail_2_live" ? r.telecomProvider : "Rail 1"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {visibleCorridors.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-muted-foreground">
                          <Layers className="mx-auto mb-1.5 h-5 w-5 opacity-60" />
                          No countries match that filter. Turn off &ldquo;Rail 2 live only&rdquo; to view all 195 countries on Rail 1.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
