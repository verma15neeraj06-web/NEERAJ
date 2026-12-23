import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Cloud,
  Globe2,
  KeyRound,
  Layers,
  Minus,
  Plus,
  Printer,
  Search,
  Server,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { ProductHeroBanner } from "@/components/gcc/ProductMedia";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  printDigitalServiceReceipt,
  type DigitalServiceAddonItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";
import type { BillingCycleId } from "@shared/googleServices";

type TabId = "book" | "hubs" | "orders";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseAddons(raw: string): DigitalServiceAddonItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        unitLabel: String(r.unitLabel ?? ""),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled" || status === "suspended") return "warn";
  if (status === "provisioned") return "mint";
  return "gold";
}

export default function GoogleServices() {
  const utils = trpc.useUtils();
  const catalog = trpc.googleServices.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.googleServices.myOrders.useQuery();

  const [tab, setTab] = useState<TabId>("book");
  const [countryCode, setCountryCode] = useState<string>("US");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [serviceSku, setServiceSku] = useState<string>("");
  const [billingCycle, setBillingCycle] = useState<BillingCycleId>("monthly");
  const [quantity, setQuantity] = useState<number>(1);
  const [targetAccountEmail, setTargetAccountEmail] = useState<string>("");
  const [organizationName, setOrganizationName] = useState<string>("");
  const [domainName, setDomainName] = useState<string>("");
  const [startDate, setStartDate] = useState<string>(() => todayIso());
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});

  // Hubs directory filters
  const [hubQuery, setHubQuery] = useState("");
  const [hubRegion, setHubRegion] = useState("all");

  // Feedback
  const [orderError, setOrderError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<NonNullable<typeof myOrders.data>[number] | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const providers = catalog.data?.providers ?? [];
  const categories = catalog.data?.categories ?? [];
  const plans = catalog.data?.plans ?? [];
  const addons = catalog.data?.addons ?? [];
  const hubs = catalog.data?.hubs ?? [];

  useEffect(() => {
    if (!catalog.data) return;
    if (!serviceSku && catalog.data.plans.length > 0) {
      setServiceSku(catalog.data.plans[0].sku);
    }
    if (catalog.data.userCountryCode && countryCode === "US") {
      setCountryCode(catalog.data.userCountryCode);
    }
  }, [catalog.data, serviceSku]);

  useEffect(() => {
    const email = overview.data?.profile?.recoveryEmail || "";
    const userEmail = (overview.data as { user?: { email?: string } } | undefined)?.user?.email || "";
    const chosen = userEmail || email;
    if (chosen && !targetAccountEmail) {
      setTargetAccountEmail(chosen);
    }
  }, [overview.data, targetAccountEmail]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.sku === serviceSku),
    [plans, serviceSku],
  );

  const selectedHub = useMemo(
    () => hubs.find((h) => h.countryCode === countryCode),
    [hubs, countryCode],
  );

  const effectiveCycle: BillingCycleId = selectedPlan?.oneTimeOnly ? "one_time" : billingCycle;

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (providerFilter === "GOOGLE" && p.providerCode !== "GOOGLE") return false;
      if (providerFilter !== "ALL" && providerFilter !== "GOOGLE" && p.providerCode !== providerFilter) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      return true;
    });
  }, [plans, providerFilter, categoryFilter]);

  const activeAddonsInput = useMemo(
    () =>
      Object.entries(addonQty)
        .filter(([, q]) => q > 0)
        .map(([sku, qty]) => ({ sku, quantity: qty })),
    [addonQty],
  );

  const quote = trpc.googleServices.quote.useQuery(
    {
      countryCode,
      serviceSku,
      billingCycle: effectiveCycle,
      quantity,
      addons: activeAddonsInput,
      currency: selectedHub?.currency || "USD",
    },
    { enabled: Boolean(countryCode && serviceSku) },
  );

  const book = trpc.googleServices.book.useMutation({
    onSuccess: (created) => {
      setOrderError(null);
      setLastOrder(created);
      utils.googleServices.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setOrderError(e.message),
  });

  const cancel = trpc.googleServices.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      setActionError(null);
      utils.googleServices.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const regions = useMemo(
    () => Array.from(new Set(hubs.map((h) => h.region))).sort(),
    [hubs],
  );

  const filteredHubs = useMemo(() => {
    const q = hubQuery.trim().toLowerCase();
    return hubs.filter((h) => {
      if (hubRegion !== "all" && h.region !== hubRegion) return false;
      if (!q) return true;
      return `${h.countryName} ${h.countryCode} ${h.region} ${h.billingEntity} ${h.cloudRegion} ${h.taxLabel} ${h.complianceNote}`
        .toLowerCase()
        .includes(q);
    });
  }, [hubs, hubQuery, hubRegion]);

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const insufficient = quote.data ? walletBalance < quote.data.totalGcc : false;

  function setAddonQuantity(sku: string, nextQty: number) {
    setAddonQty((cur) => ({ ...cur, [sku]: Math.max(0, Math.min(10, nextQty)) }));
  }

  function handleBook() {
    setOrderError(null);
    if (!targetAccountEmail.trim().includes("@")) {
      setOrderError("Enter a valid Google or service account email for license delivery.");
      return;
    }
    book.mutate({
      countryCode,
      serviceSku,
      billingCycle: effectiveCycle,
      quantity,
      targetAccountEmail: targetAccountEmail.trim(),
      organizationName: organizationName.trim() || undefined,
      domainName: domainName.trim() || undefined,
      startDate,
      addons: activeAddonsInput,
      currency: selectedHub?.currency || "USD",
    });
  }

  function openReceiptForOrder(o: NonNullable<typeof myOrders.data>[number]) {
    printDigitalServiceReceipt({
      orderRef: o.orderRef,
      licenseKey: o.licenseKey,
      providerName: o.providerName,
      serviceName: o.serviceName,
      planName: o.planName,
      billingCycle: o.billingCycle,
      quantity: Number(o.quantity),
      countryCode: o.countryCode,
      countryName: o.countryName,
      billingEntity: o.billingEntity,
      cloudRegion: o.cloudRegion,
      targetAccountEmail: o.targetAccountEmail,
      organizationName: o.organizationName,
      domainName: o.domainName,
      startDate: o.startDate,
      renewalDate: o.renewalDate,
      addons: parseAddons(o.addonsJson),
      planSubtotalUsd: fmtUsdRaw(Number(o.planSubtotalUsd)),
      addonsSubtotalUsd: fmtUsdRaw(Number(o.addonsSubtotalUsd)),
      taxLabel: o.taxLabel,
      taxPct: Number(o.taxPct),
      taxUsd: fmtUsdRaw(Number(o.taxUsd)),
      currency: o.currency,
      totalGcc: fmtGcc(Number(o.totalGcc)),
      totalUsd: fmtUsdRaw(Number(o.totalUsd)),
      totalLocal: fmtGcc(Number(o.totalLocal)),
      status: o.status,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country Google Services & digital catalog…" />
      </AppShell>
    );
  }

  if (catalog.error) {
    return (
      <AppShell>
        <ErrorNote>{catalog.error.message}</ErrorNote>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global cloud & digital clearing"
          title="Google Services & digital subscriptions"
          description={`Book Google Workspace, Google Cloud, Google One, YouTube Premium, Google Play, Google Ads, Maps API, Google Fi, Fiber, Pixel vouchers, plus Microsoft 365, AWS, Apple One, Adobe CC, Zoom, Slack & Cloudflare across ${catalog.data?.totalCountries ?? 195} countries.`}
          action={
            <div className="text-right">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Wallet balance</p>
              <p className="display text-[17px] text-gold-soft">{fmtGcc(walletBalance)} GCC</p>
            </div>
          }
        />

        <ProductHeroBanner
          kind="digital"
          eyebrow="Cloud & digital subscriptions"
          title="Google Workspace, Cloud, YouTube & global SaaS"
          description="Subscribe to productivity, cloud infrastructure, streaming, and developer tools across 195 countries from your GCC wallet."
        />

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {[
            { id: "book" as const, label: "Book services", icon: Cloud },
            { id: "hubs" as const, label: `195-country billing hubs (${hubs.length})`, icon: Globe2 },
            { id: "orders" as const, label: `My subscriptions (${myOrders.data?.length ?? 0})`, icon: Layers },
          ].map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tab === t.id ? "default" : "outline"}
              className="whitespace-nowrap shrink-0"
              onClick={() => setTab(t.id)}
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>

        {/* ── TAB 1: BOOK SERVICES ─────────────────────────────────────────── */}
        {tab === "book" && (
          <div className="space-y-5">
            {lastOrder && (
              <Panel className="border-mint/40 bg-mint/5">
                <PanelBody className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-mint" />
                      <p className="text-[14px] font-semibold text-foreground">
                        Order confirmed — Ref <span className="font-mono">{lastOrder.orderRef}</span>
                      </p>
                      <Badge tone="gold">{lastOrder.licenseKey}</Badge>
                    </div>
                    <p className="text-[12.5px] text-muted-foreground">
                      {lastOrder.serviceName} ({lastOrder.planName}) × {lastOrder.quantity} for{" "}
                      <span className="font-mono text-foreground">{lastOrder.targetAccountEmail}</span> · Settled{" "}
                      <span className="font-mono text-foreground">{fmtGcc(Number(lastOrder.totalGcc))} GCC</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => openReceiptForOrder(lastOrder)}>
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print QR certificate
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setTab("orders")}>
                      View my subscriptions
                    </Button>
                  </div>
                </PanelBody>
              </Panel>
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-5">
                {/* Step 1: Country & Billing Hub */}
                <Panel>
                  <PanelHeader
                    title="1. Select billing country & cloud residency"
                    subtitle="Local entity, VAT/GST/DST tax rate, and regional pricing adjust automatically."
                  />
                  <PanelBody className="grid gap-4 sm:grid-cols-[260px_1fr] sm:items-center">
                    <div>
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Country (all 195 supported)
                      </label>
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} ({c.code}) · {c.currency}
                          </option>
                        ))}
                      </select>
                    </div>
                    {selectedHub && (
                      <div className="rounded-lg border border-border bg-background/40 p-3 text-[12px] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{selectedHub.billingEntity}</span>
                          <Badge tone="mint">{selectedHub.taxLabel} {selectedHub.taxPct}%</Badge>
                        </div>
                        <p className="text-muted-foreground">
                          <Server className="mr-1 inline h-3 w-3 text-mint" />
                          Residency: <span className="font-mono text-foreground">{selectedHub.cloudRegion}</span> ·{" "}
                          <ShieldCheck className="mr-1 inline h-3 w-3 text-gold-soft" />
                          {selectedHub.complianceNote}
                        </p>
                      </div>
                    )}
                  </PanelBody>
                </Panel>

                {/* Step 2: Choose Service Plan */}
                <Panel>
                  <PanelHeader
                    title="2. Choose Google or global digital service"
                    subtitle={`${filteredPlans.length} matching plans across ${providers.length} providers`}
                  />
                  <PanelBody className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={providerFilter}
                        onChange={(e) => setProviderFilter(e.target.value)}
                        className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        <option value="ALL">All providers ({providers.length})</option>
                        <option value="GOOGLE">Google Services only (14 plans)</option>
                        {providers
                          .filter((p) => !p.isGoogle)
                          .map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        <option value="all">All categories</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {filteredPlans.map((p) => {
                        const selected = p.sku === serviceSku;
                        const estMonthly = p.baseMonthlyUsd * (selectedHub?.priceMultiplier ?? 1);
                        return (
                          <button
                            key={p.sku}
                            type="button"
                            onClick={() => {
                              setServiceSku(p.sku);
                              if (quantity > p.maxQuantity) setQuantity(p.maxQuantity);
                            }}
                            className={`rounded-lg border p-3.5 text-left transition-colors ${
                              selected
                                ? "border-mint bg-mint/10"
                                : "border-border bg-background/40 hover:border-primary/40"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-mint">
                                  {p.providerName}
                                </p>
                                <p className="text-[13.5px] font-semibold text-foreground">{p.serviceName}</p>
                                <p className="text-[12px] text-muted-foreground">{p.planName}</p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono text-[13px] font-semibold text-gold-soft">
                                  {fmtUsdRaw(estMonthly)}
                                </p>
                                <p className="text-[10.5px] text-muted-foreground">
                                  {p.oneTimeOnly ? `/${p.unitLabel}` : `/${p.unitLabel}/mo`}
                                </p>
                              </div>
                            </div>
                            <p className="mt-2 text-[11px] font-medium text-foreground/90">{p.includedQuota}</p>
                            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{p.highlights}</p>
                          </button>
                        );
                      })}
                    </div>
                  </PanelBody>
                </Panel>

                {/* Step 3: Billing Cycle, Quantity & Provisioning Account */}
                <Panel>
                  <PanelHeader title="3. Term, seats & target account" />
                  <PanelBody className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Billing cycle
                        </label>
                        {selectedPlan?.oneTimeOnly ? (
                          <div className="flex h-9 items-center rounded-md border border-border bg-background/50 px-3 text-[13px] text-muted-foreground">
                            One-time voucher / credit
                          </div>
                        ) : (
                          <select
                            value={billingCycle}
                            onChange={(e) => setBillingCycle(e.target.value as BillingCycleId)}
                            className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                          >
                            <option value="monthly">Monthly flexible</option>
                            <option value="annual">Annual prepay (16% off)</option>
                          </select>
                        )}
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Quantity ({selectedPlan?.unitLabel ?? "unit"})
                        </label>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9 shrink-0"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <Input
                            type="number"
                            min={1}
                            max={selectedPlan?.maxQuantity ?? 500}
                            value={quantity}
                            onChange={(e) =>
                              setQuantity(
                                Math.max(
                                  1,
                                  Math.min(selectedPlan?.maxQuantity ?? 500, Number(e.target.value) || 1),
                                ),
                              )
                            }
                            className="text-center font-mono"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9 shrink-0"
                            onClick={() =>
                              setQuantity((q) => Math.min(selectedPlan?.maxQuantity ?? 500, q + 1))
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          Activation date
                        </label>
                        <Input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Target account email *
                        </label>
                        <Input
                          type="email"
                          value={targetAccountEmail}
                          onChange={(e) => setTargetAccountEmail(e.target.value)}
                          placeholder="name@gmail.com or admin@company.com"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Organization (optional)
                        </label>
                        <Input
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          placeholder="e.g. Global Trade Ltd."
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Primary domain (optional)
                        </label>
                        <Input
                          value={domainName}
                          onChange={(e) => setDomainName(e.target.value)}
                          placeholder="e.g. company.com"
                        />
                      </div>
                    </div>
                  </PanelBody>
                </Panel>

                {/* Step 4: Optional Enterprise Add-ons */}
                <Panel>
                  <PanelHeader
                    title="4. Optional security, backup & SLA add-ons"
                    subtitle="Geo-redundant backup, 24/7 SLA, sovereign residency, TLS domain, migration & SSO."
                  />
                  <PanelBody className="grid gap-2.5 sm:grid-cols-2">
                    {addons.map((a) => {
                      const q = addonQty[a.sku] ?? 0;
                      const est = a.basePriceUsd * (selectedHub?.priceMultiplier ?? 1);
                      return (
                        <div
                          key={a.sku}
                          className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                            q > 0 ? "border-mint/50 bg-mint/5" : "border-border bg-background/40"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-foreground">{a.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              ~{fmtUsdRaw(est)} {a.unitLabel}
                            </p>
                          </div>
                          {a.perUnit ? (
                            <Button
                              type="button"
                              size="sm"
                              variant={q > 0 ? "default" : "outline"}
                              className="whitespace-nowrap shrink-0"
                              onClick={() => setAddonQuantity(a.sku, q > 0 ? 0 : 1)}
                            >
                              {q > 0 ? `Added (${quantity})` : "Add"}
                            </Button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-7 w-7"
                                onClick={() => setAddonQuantity(a.sku, q - 1)}
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <span className="w-5 text-center font-mono text-[12.5px]">{q}</span>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-7 w-7"
                                onClick={() => setAddonQuantity(a.sku, q + 1)}
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </PanelBody>
                </Panel>
              </div>

              {/* Sticky Settlement Summary */}
              <div className="lg:sticky lg:top-20 lg:self-start">
                <Panel>
                  <PanelHeader
                    title="Order & tax summary"
                    subtitle="Live server-recomputed pricing"
                  />
                  <PanelBody className="space-y-4">
                    {quote.isLoading && <Loading label="Calculating regional quote…" />}
                    {quote.error && <ErrorNote>{quote.error.message}</ErrorNote>}

                    {quote.data && (
                      <>
                        <div className="rounded-lg border border-border bg-background/50 p-3 space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-mint">
                            {quote.data.plan.providerName}
                          </p>
                          <p className="text-[13px] font-semibold text-foreground">
                            {quote.data.plan.serviceName} — {quote.data.plan.planName}
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">
                            {quote.data.hub.countryName} ({quote.data.hub.countryCode}) ·{" "}
                            {quote.data.billingCycle.replace("_", " ")} · {quote.data.quantity} {quote.data.plan.unitLabel}(s)
                          </p>
                          {quote.data.annualSavingsPct > 0 && (
                            <Badge tone="mint">Includes {quote.data.annualSavingsPct}% annual prepay saving</Badge>
                          )}
                        </div>

                        <div className="space-y-1.5 text-[12.5px]">
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>Plan subtotal ({quote.data.quantity})</span>
                            <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.planSubtotalUsd)}</span>
                          </div>
                          {quote.data.addons.length > 0 && (
                            <div className="flex justify-between gap-2 text-muted-foreground">
                              <span>Add-ons &amp; SLA ({quote.data.addons.length})</span>
                              <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.addonsSubtotalUsd)}</span>
                            </div>
                          )}
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>{quote.data.taxLabel} ({quote.data.taxPct}%)</span>
                            <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.taxUsd)}</span>
                          </div>
                        </div>

                        <div className="border-t border-border pt-3 space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[13px] font-semibold text-foreground">Total in GCC</span>
                            <span className="display text-[20px] text-gold-soft">
                              {fmtGcc(quote.data.totalGcc)} GCC
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 text-[11.5px] text-muted-foreground">
                            <span>USD equivalent</span>
                            <span className="font-mono">{fmtUsdRaw(quote.data.totalUsd)}</span>
                          </div>
                          <div className="flex justify-between gap-2 text-[11.5px] text-muted-foreground">
                            <span>Local FX ({quote.data.currency})</span>
                            <span className="font-mono">
                              {quote.data.currency} {fmtGcc(quote.data.totalLocal)}
                            </span>
                          </div>
                        </div>

                        {insufficient && (
                          <ErrorNote>
                            Insufficient wallet balance ({fmtGcc(walletBalance)} GCC available).
                          </ErrorNote>
                        )}
                        {orderError && <ErrorNote>{orderError}</ErrorNote>}

                        <Button
                          className="w-full"
                          size="lg"
                          disabled={book.isPending || insufficient || !serviceSku}
                          onClick={handleBook}
                        >
                          <KeyRound className="mr-1.5 h-4 w-4" />
                          {book.isPending
                            ? "Issuing license…"
                            : `Book & pay ${fmtGcc(quote.data.totalGcc)} GCC`}
                        </Button>
                        <p className="text-center text-[11px] text-muted-foreground">
                          100% GCC refund available before admin provisioning completes.
                        </p>
                      </>
                    )}
                  </PanelBody>
                </Panel>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: 195-COUNTRY BILLING HUBS ────────────────────────────── */}
        {tab === "hubs" && (
          <Panel>
            <PanelHeader
              title="195-country regional billing entities & cloud hubs"
              subtitle={`${filteredHubs.length} of ${hubs.length} country hubs matching`}
            />
            <PanelBody className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={hubQuery}
                    onChange={(e) => setHubQuery(e.target.value)}
                    placeholder="Search country, billing entity, cloud region, tax label, GDPR/DPDP…"
                    className="pl-8"
                  />
                </div>
                <select
                  value={hubRegion}
                  onChange={(e) => setHubRegion(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="all">All regions</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {filteredHubs.length === 0 ? (
                <EmptyState
                  icon={<Cloud className="h-5 w-5" />}
                  title="No billing hubs match"
                  body="Clear your search query or choose all regions."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {filteredHubs.map((h) => (
                    <div
                      key={h.hubId}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background/40 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] font-semibold text-gold-soft">
                            {h.countryCode} · {h.currency}
                          </span>
                          <Badge tone="muted">{h.taxLabel} {h.taxPct}%</Badge>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">{h.countryName}</p>
                        <p className="text-[12px] text-muted-foreground">{h.billingEntity}</p>
                        <p className="font-mono text-[11px] text-mint">{h.cloudRegion}</p>
                        <p className="text-[11px] text-muted-foreground">{h.complianceNote}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCountryCode(h.countryCode);
                          setTab("book");
                        }}
                      >
                        Select for booking
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        )}

        {/* ── TAB 3: MY SUBSCRIPTIONS & ORDERS ─────────────────────────────── */}
        {tab === "orders" && (
          <div className="space-y-4">
            {actionError && <ErrorNote>{actionError}</ErrorNote>}

            {myOrders.isLoading ? (
              <Loading label="Loading your digital service orders…" />
            ) : !myOrders.data || myOrders.data.length === 0 ? (
              <EmptyState
                icon={<Cloud className="h-5 w-5" />}
                title="No Google or digital services booked yet"
                body="Book Workspace, Cloud credits, Google One, YouTube Premium, Play Pass, Ads, Maps API, Fi, Fiber, Pixel, or global SaaS plans across 195 countries."
              />
            ) : (
              <div className="space-y-3">
                {myOrders.data.map((o) => (
                  <Panel key={o.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {o.orderRef}
                          </span>
                          <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                          <span className="font-mono text-[11px] text-gold-soft">{o.licenseKey}</span>
                        </div>
                        <p className="text-[14px] font-semibold text-foreground">
                          {o.serviceName} — {o.planName} ({o.providerName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {o.quantity} unit(s) · {o.billingCycle.replace("_", " ")} · Account:{" "}
                          <span className="font-mono text-foreground">{o.targetAccountEmail}</span>
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {o.countryName} ({o.countryCode}) · {o.billingEntity} · {o.cloudRegion} ·{" "}
                          {o.startDate}
                          {o.renewalDate ? ` → ${o.renewalDate}` : " (one-time)"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(o.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsdRaw(Number(o.totalUsd))} · {o.currency} {fmtCompact(Number(o.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button size="sm" variant="outline" onClick={() => openReceiptForOrder(o)}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print QR certificate
                      </Button>

                      {o.status === "active" && (
                        cancelConfirmId === o.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={cancel.isPending}
                              onClick={() => cancel.mutate({ orderId: o.id })}
                            >
                              Confirm 100% refund
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setCancelConfirmId(null)}>
                              Keep order
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setCancelConfirmId(o.id)}
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Cancel (100% refund)
                          </Button>
                        )
                      )}
                    </div>
                  </Panel>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
