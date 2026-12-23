import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Globe2,
  PhoneCall,
  Printer,
  RotateCcw,
  Search,
  Signal,
  Smartphone,
  Tv,
  Wifi,
  X,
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
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  downloadRechargeReceipt,
  printRechargeReceipt,
  rechargeStatusLabel,
  type RechargeAddonItem,
  type RechargeReceiptData,
} from "@/lib/print";
import { COUNTRIES, fmtGcc } from "@shared/gcc";
import type { RechargeCategoryId } from "@shared/recharges";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseAddons(raw: string): RechargeAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as RechargeAddonItem[]) : [];
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "completed") return "mint";
  if (status === "processing") return "gold";
  return "gold";
}

function buildReceiptData(row: {
  orderRef: string;
  voucherPin: string;
  operatorName: string;
  operatorCode: string;
  category: string;
  countryCode: string;
  countryName: string;
  dialCode: string;
  regulatorStd: string;
  targetNumber: string;
  circleOrRegion: string | null;
  planName: string;
  validityLabel: string;
  planDataLabel: string;
  monthsQty: number;
  customerName: string;
  customerEmail: string | null;
  note: string | null;
  addonsJson: string;
  subtotalUsd: string | number;
  addonsSubtotalUsd: string | number;
  convenienceFeeUsd: string | number;
  taxPct: string | number;
  taxUsd: string | number;
  currency: string;
  totalGcc: string | number;
  totalUsd: string | number;
  totalLocal: string | number;
  status: string;
  deliveryMode?: string | null;
  provider?: string | null;
  providerTxnId?: string | null;
}): Omit<RechargeReceiptData, "qrSvg"> {
  return {
    orderRef: row.orderRef,
    voucherPin: row.voucherPin,
    operatorName: row.operatorName,
    operatorCode: row.operatorCode,
    category: row.category,
    countryCode: row.countryCode,
    countryName: row.countryName,
    dialCode: row.dialCode,
    regulatorStd: row.regulatorStd,
    targetNumber: row.targetNumber,
    circleOrRegion: row.circleOrRegion,
    planName: row.planName,
    validityLabel: row.validityLabel,
    planDataLabel: row.planDataLabel,
    monthsQty: row.monthsQty,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    note: row.note,
    addons: parseAddons(row.addonsJson),
    subtotalUsd: fmtUsdRaw(Number(row.subtotalUsd)),
    addonsSubtotalUsd: fmtUsdRaw(Number(row.addonsSubtotalUsd)),
    convenienceFeeUsd: fmtUsdRaw(Number(row.convenienceFeeUsd)),
    taxPct: Number(row.taxPct),
    taxUsd: fmtUsdRaw(Number(row.taxUsd)),
    currency: row.currency,
    totalGcc: fmtGcc(Number(row.totalGcc)),
    totalUsd: fmtUsdRaw(Number(row.totalUsd)),
    totalLocal: Number(row.totalLocal).toFixed(2),
    status: row.status,
    deliveryMode: row.deliveryMode,
    provider: row.provider,
    providerTxnId: row.providerTxnId,
  };
}

function CategoryIcon({ id, className = "h-4 w-4" }: { id: RechargeCategoryId; className?: string }) {
  if (id === "dth_tv") return <Tv className={className} />;
  if (id === "broadband") return <Wifi className={className} />;
  if (id === "data_esim") return <Signal className={className} />;
  if (id === "landline_voip") return <PhoneCall className={className} />;
  return <Smartphone className={className} />;
}

export default function Recharges() {
  const utils = trpc.useUtils();
  const catalog = trpc.recharges.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.recharges.myOrders.useQuery();

  const [tab, setTab] = useState<"recharge" | "orders">("recharge");
  const [category, setCategory] = useState<RechargeCategoryId>("mobile_prepaid");
  const [regionFilter, setRegionFilter] = useState("all");
  const [countryCode, setCountryCode] = useState("");
  const [opSearch, setOpSearch] = useState("");
  const [selectedOperatorId, setSelectedOperatorId] = useState("");
  const [selectedPlanSku, setSelectedPlanSku] = useState("");
  const [monthsQty, setMonthsQty] = useState(1);
  const [customAmountUsd, setCustomAmountUsd] = useState("");
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [targetNumber, setTargetNumber] = useState("");
  const [circleOrRegion, setCircleOrRegion] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<Omit<RechargeReceiptData, "qrSvg"> | null>(null);
  const [previewQrUrl, setPreviewQrUrl] = useState<string>("");
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (!previewReceipt) {
      setPreviewQrUrl("");
      return;
    }
    let active = true;
    const payload = `GCC-RECHARGE|REF:${previewReceipt.orderRef}|PIN:${previewReceipt.voucherPin}|OP:${previewReceipt.operatorCode}|${previewReceipt.countryCode}|NUM:${previewReceipt.dialCode}${previewReceipt.targetNumber}|GCC:${previewReceipt.totalGcc}|STATUS:${previewReceipt.status}`;
    void import("qrcode").then(({ default: QRCode }) =>
      QRCode.toDataURL(payload, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#07130e", light: "#ffffff" },
      }).then((url) => {
        if (active) setPreviewQrUrl(url);
      }),
    );
    return () => {
      active = false;
    };
  }, [previewReceipt]);

  // Initialize user's home country, operator, and holder name once loaded
  useEffect(() => {
    if (!catalog.data) return;
    if (!countryCode) {
      setCountryCode(catalog.data.userCountryCode || "IN");
    }
  }, [catalog.data, countryCode]);

  useEffect(() => {
    const prof = overview.data?.profile;
    if (prof?.fullName && !customerName) {
      setCustomerName(prof.fullName);
    }
  }, [overview.data, customerName]);

  const operators = catalog.data?.operators ?? [];
  const plans = catalog.data?.plans ?? [];
  const addons = catalog.data?.addons ?? [];
  const categories = catalog.data?.categories ?? [];

  const activeCategorySpec = useMemo(
    () => categories.find((c) => c.id === category),
    [categories, category],
  );

  const filteredOperators = useMemo(() => {
    const q = opSearch.trim().toLowerCase();
    return operators.filter((op) => {
      if (countryCode && countryCode !== "ALL" && op.countryCode !== countryCode) return false;
      if (regionFilter !== "all" && op.region.toLowerCase() !== regionFilter.toLowerCase()) return false;
      if (!op.categories.includes(category)) return false;
      if (!q) return true;
      return `${op.operatorName} ${op.operatorCode} ${op.countryName} ${op.countryCode} ${op.dialCode} ${op.regulatorStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [operators, countryCode, regionFilter, category, opSearch]);

  useEffect(() => {
    if (filteredOperators.length === 0) {
      if (selectedOperatorId) setSelectedOperatorId("");
      return;
    }
    if (!filteredOperators.some((o) => o.operatorId === selectedOperatorId)) {
      setSelectedOperatorId(filteredOperators[0].operatorId);
    }
  }, [filteredOperators, selectedOperatorId]);

  const categoryPlans = useMemo(
    () => plans.filter((p) => p.category === category),
    [plans, category],
  );

  useEffect(() => {
    if (categoryPlans.length === 0) return;
    if (!categoryPlans.some((p) => p.sku === selectedPlanSku)) {
      const pop = categoryPlans.find((p) => p.popular) ?? categoryPlans[0];
      setSelectedPlanSku(pop.sku);
    }
  }, [categoryPlans, selectedPlanSku]);

  const selectedOperator = useMemo(
    () => operators.find((o) => o.operatorId === selectedOperatorId) ?? null,
    [operators, selectedOperatorId],
  );

  const parsedCustom = customAmountUsd.trim() ? Number(customAmountUsd) : undefined;
  const validCustom =
    parsedCustom !== undefined && Number.isFinite(parsedCustom) && parsedCustom >= 1 && parsedCustom <= 500
      ? parsedCustom
      : undefined;

  const quote = trpc.recharges.quote.useQuery(
    {
      operatorId: selectedOperatorId,
      planSku: selectedPlanSku,
      monthsQty,
      customAmountUsd: validCustom,
      addons: selectedAddons.map((sku) => ({ sku, quantity: 1 })),
      currency: selectedOperator?.currency,
    },
    { enabled: Boolean(selectedOperatorId && selectedPlanSku) },
  );

  const orderMut = trpc.recharges.order.useMutation({
    onSuccess: (res) => {
      setError(null);
      setNotice(
        res.deliveryMode === "live_api" && res.providerTxnId
          ? `Recharge ${res.orderRef} submitted live via ${(res.provider || "carrier API").toUpperCase()} for ${res.dialCode} ${res.targetNumber} (${res.operatorName}). Carrier Txn ID: ${res.providerTxnId}.`
          : `Order ${res.orderRef} queued for ${res.dialCode} ${res.targetNumber} (${res.operatorName}). No live carrier recharge has been sent yet — this order is awaiting manual admin dispatch in GCC Built-in Settlement Mode. Tracking PIN: ${res.voucherPin}.`,
      );
      setPreviewReceipt(buildReceiptData(res));
      setTargetNumber("");
      setCustomAmountUsd("");
      setNote("");
      setSelectedAddons([]);
      utils.recharges.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      setTab("orders");
    },
    onError: (e) => setError(e.message),
  });

  const cancelMut = trpc.recharges.cancel.useMutation({
    onSuccess: (res) => {
      setCancelConfirmId(null);
      setError(null);
      setNotice(`Recharge ${res.orderRef} cancelled — ${fmtGcc(Number(res.refundedGcc))} GCC refunded to your wallet.`);
      utils.recharges.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setError(e.message),
  });

  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const totalGcc = Number(quote.data?.totalGcc ?? 0);
  const canAfford = totalGcc > 0 && balance >= totalGcc;

  function toggleAddon(sku: string) {
    setSelectedAddons((prev) =>
      prev.includes(sku) ? prev.filter((id) => id !== sku) : [...prev, sku],
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!selectedOperatorId || !selectedPlanSku) {
      setError("Choose a country, telecom operator, and plan.");
      return;
    }
    orderMut.mutate({
      operatorId: selectedOperatorId,
      planSku: selectedPlanSku,
      monthsQty,
      customAmountUsd: validCustom,
      addons: selectedAddons.map((sku) => ({ sku, quantity: 1 })),
      targetNumber: targetNumber.trim(),
      circleOrRegion: circleOrRegion.trim() || undefined,
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim() || undefined,
      note: note.trim() || undefined,
      currency: selectedOperator?.currency,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country mobile, DTH & broadband operators…" />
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

  const orders = myOrders.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="195-country telecom, DTH & broadband clearing"
          title="Mobile, DTH & Telecom Recharge"
          description="Recharge prepaid & postpaid mobiles, DTH satellite TV, fiber broadband, global travel eSIMs, and landline/VoIP accounts across 195 countries using your GCC wallet — with local VAT/GST quoting, voucher PINs, and printable QR receipts."
        />

        <ProductHeroBanner
          kind="mobile"
          eyebrow="Mobile companies & telecom operators"
          title="216 global mobile, DTH & broadband networks"
          description="Top up prepaid and postpaid mobiles, travel eSIMs, satellite TV, and fiber broadband with printable QR receipts."
        />

        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat
              label="Wallet balance"
              value={`${fmtGcc(balance)} GCC`}
              tone="mint"
              hint={fmtUsdRaw(balance * Number(catalog.data?.coinUsd ?? 2.5))}
            />
            <Stat
              label="Countries covered"
              value={String(catalog.data?.totalCountries ?? 195)}
              hint="ITU-T E.164 dial codes"
            />
            <Stat
              label="Telecom & DTH operators"
              value={String(catalog.data?.totalOperators ?? 0)}
              tone="gold"
              hint={`${catalog.data?.totalBrands ?? 0} networks`}
            />
            <Stat
              label="My recharges"
              value={String(orders.length)}
              hint="Receipts & voucher PINs"
            />
          </PanelBody>
        </Panel>

        {catalog.data?.liveProviders?.anyLiveConnected ? (
          <div className="flex items-start gap-3 rounded-lg border border-mint/30 bg-mint/10 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
            <p>
              <strong className="text-foreground">Live Carrier API Mode Active:</strong> Connected rails:{" "}
              <strong className="text-mint">
                {catalog.data.liveProviders.providers
                  .filter((p) => p.configured)
                  .map((p) => p.name)
                  .join(", ")}
              </strong>
              . If a live carrier rejects or times out, your GCC wallet balance is restored automatically.
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[12.5px] leading-relaxed text-amber-100/90">
            <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p>
              <strong className="text-foreground">Built-in Settlement Mode (Live APIs Ready, Not Configured Yet):</strong>{" "}
              Server connectors for <strong>BBPS India</strong>, <strong>Reloadly</strong>,{" "}
              <strong>Ding Connect</strong>, and <strong>DT One</strong> are wired across 195 countries, but no carrier
              API credentials are set yet — so orders queue for manual admin dispatch instead of transmitting live
              airtime. Cancel any queued order anytime for an instant 100% GCC refund.
            </p>
          </div>
        )}

        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[12.5px] text-amber-100">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant={tab === "recharge" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("recharge")}
          >
            <Smartphone className="mr-1.5 h-3.5 w-3.5" />
            New recharge / bill pay
          </Button>
          <Button
            variant={tab === "orders" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("orders")}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            My recharges ({orders.length})
          </Button>
        </div>

        {tab === "recharge" ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Step 1: Service Category */}
              <Panel>
                <PanelHeader
                  title="1. Select service type"
                  subtitle="Mobile prepaid, postpaid bills, DTH satellite TV, fiber broadband, eSIM data packs & VoIP."
                />
                <PanelBody className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {categories.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? "border-mint/50 bg-primary/15 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                          <span className={active ? "text-mint" : ""}>
                            <CategoryIcon id={cat.id} className="h-4 w-4" />
                          </span>
                          <span>{cat.shortLabel}</span>
                        </div>
                        <span className="text-[11px] leading-snug text-muted-foreground">
                          {cat.description}
                        </span>
                      </button>
                    );
                  })}
                </PanelBody>
              </Panel>

              {/* Step 2: Country & Operator */}
              <Panel>
                <PanelHeader
                  title="2. Choose country & operator"
                  subtitle="All 195 countries with local dial codes, telecom regulator standards, and VAT/GST rates."
                />
                <PanelBody className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Region</Label>
                      <select
                        value={regionFilter}
                        onChange={(e) => {
                          setRegionFilter(e.target.value);
                          setCountryCode("ALL");
                        }}
                        className="h-9 w-full rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
                      >
                        <option value="all">All regions</option>
                        <option value="Asia">Asia</option>
                        <option value="Europe">Europe</option>
                        <option value="North America">North America</option>
                        <option value="South America">South America</option>
                        <option value="Africa">Africa</option>
                        <option value="Oceania">Oceania</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Country (195)</Label>
                      <select
                        value={countryCode}
                        onChange={(e) => {
                          setCountryCode(e.target.value);
                          if (e.target.value !== "ALL") setRegionFilter("all");
                        }}
                        className="h-9 w-full rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
                      >
                        <option value="ALL">All 195 countries</option>
                        {COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Search operator / code</Label>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          value={opSearch}
                          onChange={(e) => setOpSearch(e.target.value)}
                          placeholder="Jio, Tata Play, AT&T, +44…"
                          className="pl-8 text-[12.5px]"
                        />
                      </div>
                    </div>
                  </div>

                  {filteredOperators.length === 0 ? (
                    <p className="rounded-md border border-border bg-secondary/40 px-3 py-3 text-[12px] text-muted-foreground">
                      No operators match that filter for {activeCategorySpec?.shortLabel}. Try switching country to{" "}
                      <strong>All 195 countries</strong> or clearing the search box.
                    </p>
                  ) : (
                    <div className="grid max-h-[260px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {filteredOperators.slice(0, 60).map((op) => {
                        const active = selectedOperatorId === op.operatorId;
                        return (
                          <button
                            key={op.operatorId}
                            type="button"
                            onClick={() => setSelectedOperatorId(op.operatorId)}
                            className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                              active
                                ? "border-mint/50 bg-primary/15"
                                : "border-border bg-card hover:bg-secondary/50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-semibold text-foreground">
                                {op.operatorName}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {op.countryName} ({op.dialCode}) · {op.regulatorStd}
                              </p>
                            </div>
                            <Badge tone={op.isFlagship ? "gold" : "muted"}>
                              {op.currency}
                            </Badge>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </PanelBody>
              </Panel>

              {/* Step 3: Plan Selection */}
              <Panel>
                <PanelHeader
                  title="3. Select recharge plan or custom top-up"
                  subtitle="Local prices adjust automatically to the selected operator's market multiplier and tax rate."
                />
                <PanelBody className="space-y-4">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {categoryPlans.map((p) => {
                      const active = selectedPlanSku === p.sku;
                      const estUsd = p.basePriceUsd * (selectedOperator?.priceMultiplier ?? 1);
                      return (
                        <button
                          key={p.sku}
                          type="button"
                          onClick={() => {
                            setSelectedPlanSku(p.sku);
                            setCustomAmountUsd("");
                          }}
                          className={`flex flex-col justify-between gap-2 rounded-lg border p-3 text-left transition-colors ${
                            active
                              ? "border-mint/50 bg-primary/15"
                              : "border-border bg-card hover:bg-secondary/50"
                          }`}
                        >
                          <div className="flex w-full items-start justify-between gap-2">
                            <p className="text-[12.5px] font-semibold text-foreground">{p.name}</p>
                            <span className="num shrink-0 text-[13px] font-bold text-mint">
                              {fmtUsdRaw(estUsd)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2 text-[11px] text-gold-soft">
                            <span>{p.validityLabel}</span>
                            <span>·</span>
                            <span>{p.dataLabel}</span>
                            <span>·</span>
                            <span>{p.voiceLabel}</span>
                          </div>
                          <p className="text-[11px] text-muted-foreground">{p.highlights}</p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Cycles / months (1–12)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={monthsQty}
                        onChange={(e) =>
                          setMonthsQty(Math.min(12, Math.max(1, Number(e.target.value) || 1)))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Custom top-up amount in USD (optional, $1–$500)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={500}
                        step="0.5"
                        value={customAmountUsd}
                        onChange={(e) => setCustomAmountUsd(e.target.value)}
                        placeholder="Leave blank to use plan price"
                      />
                    </div>
                  </div>
                </PanelBody>
              </Panel>

              {/* Step 4: Subscriber Details & Add-ons */}
              <Panel>
                <PanelHeader
                  title="4. Subscriber details & boosters"
                  subtitle="Enter the exact number or subscriber ID for accurate dispatch and receipt printing."
                />
                <PanelBody className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">
                        {activeCategorySpec?.targetLabel ?? "Subscriber number"} *
                      </Label>
                      <div className="flex">
                        <span className="num flex items-center rounded-l-md border border-r-0 border-border bg-secondary/70 px-2.5 text-[12px] text-muted-foreground">
                          {selectedOperator?.dialCode ?? "+"}
                        </span>
                        <Input
                          required
                          value={targetNumber}
                          onChange={(e) => setTargetNumber(e.target.value)}
                          placeholder={activeCategorySpec?.targetPlaceholder ?? "Account / phone number"}
                          className="rounded-l-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Telecom circle / state / region (optional)</Label>
                      <Input
                        value={circleOrRegion}
                        onChange={(e) => setCircleOrRegion(e.target.value)}
                        placeholder="e.g. Maharashtra, California, London"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Subscriber / holder name *</Label>
                      <Input
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Receipt email (optional)</Label>
                      <Input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Note (optional)</Label>
                    <Input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Auto-renew preference, gift recipient message, or corporate PO…"
                    />
                  </div>

                  <div className="space-y-2 border-t border-border pt-4">
                    <p className="text-[12px] font-medium text-foreground">Optional boosters &amp; add-ons</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {addons.map((a) => {
                        const checked = selectedAddons.includes(a.sku);
                        const est = a.basePriceUsd * (selectedOperator?.priceMultiplier ?? 1);
                        return (
                          <label
                            key={a.sku}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-[12px] transition-colors ${
                              checked
                                ? "border-mint/40 bg-primary/10 text-foreground"
                                : "border-border bg-card text-muted-foreground hover:bg-secondary/40"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAddon(a.sku)}
                                className="accent-emerald-500"
                              />
                              <span>
                                {a.name}{" "}
                                <span className="text-[10.5px] opacity-75">({a.unitLabel})</span>
                              </span>
                            </span>
                            <span className="num shrink-0 font-medium text-gold-soft">
                              {fmtUsdRaw(est)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </PanelBody>
              </Panel>
            </form>

            {/* Sticky Checkout Summary */}
            <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
              <Panel>
                <PanelHeader
                  title="Recharge summary"
                  subtitle={
                    selectedOperator
                      ? `${selectedOperator.operatorName} · ${selectedOperator.countryCode}`
                      : "Select operator & plan"
                  }
                />
                <PanelBody className="space-y-3 text-[12.5px]">
                  {quote.isLoading ? (
                    <Loading label="Calculating quote…" />
                  ) : !quote.data ? (
                    <p className="text-muted-foreground">Select a valid operator and plan to see the quote.</p>
                  ) : (
                    <>
                      <dl className="space-y-1.5">
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">Plan ({quote.data.monthsQty}×)</dt>
                          <dd className="num text-foreground">{fmtUsdRaw(quote.data.subtotalUsd)}</dd>
                        </div>
                        {quote.data.addonsSubtotalUsd > 0 && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-muted-foreground">Boosters &amp; VAS</dt>
                            <dd className="num text-foreground">{fmtUsdRaw(quote.data.addonsSubtotalUsd)}</dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">Clearing fee</dt>
                          <dd className="num text-foreground">{fmtUsdRaw(quote.data.convenienceFeeUsd)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">
                            VAT / GST ({quote.data.taxPct}%)
                          </dt>
                          <dd className="num text-foreground">{fmtUsdRaw(quote.data.taxUsd)}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-t border-border pt-2 text-[14px] font-bold">
                          <dt className="text-foreground">Total (GCC)</dt>
                          <dd className="num text-mint">{fmtGcc(quote.data.totalGcc)} GCC</dd>
                        </div>
                        <div className="flex justify-between gap-2 text-[11.5px] text-muted-foreground">
                          <dt>USD / Local FX</dt>
                          <dd className="num">
                            {fmtUsdRaw(quote.data.totalUsd)} · {quote.data.currency}{" "}
                            {Number(quote.data.totalLocal).toFixed(2)}
                          </dd>
                        </div>
                      </dl>

                      {!canAfford && (
                        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
                          Insufficient balance: {fmtGcc(totalGcc)} GCC required, {fmtGcc(balance)} GCC available.
                        </p>
                      )}

                      <Button
                        type="button"
                        className="w-full"
                        disabled={!canAfford || orderMut.isPending || targetNumber.trim().length < 5 || customerName.trim().length < 2}
                        onClick={handleSubmit}
                      >
                        <Smartphone className="mr-1.5 h-4 w-4" />
                        {orderMut.isPending ? "Submitting recharge…" : `Pay ${fmtGcc(totalGcc)} GCC & queue`}
                      </Button>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Regulated under {quote.data.operator.regulatorStd}. Generates an instant QR tax receipt &amp;
                        voucher PIN; queued orders can be cancelled for a 100% GCC refund before dispatch.
                      </p>
                    </>
                  )}
                </PanelBody>
              </Panel>
            </div>
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Smartphone className="h-5 w-5" />}
            title="No recharges yet"
            body="Your mobile phone, DTH satellite TV, fiber broadband, and eSIM data recharges across 195 countries will appear here with voucher PINs and printable QR receipts."
            action={
              <Button size="sm" onClick={() => setTab("recharge")}>
                Start a recharge
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {orders.map((row) => (
              <Panel key={row.id}>
                <PanelBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num text-[14px] font-bold text-foreground">{row.orderRef}</span>
                        <Badge tone={statusTone(row.status)}>{rechargeStatusLabel(row.status)}</Badge>
                        <span className="text-[11.5px] text-muted-foreground">
                          Tracking PIN: <strong className="num text-gold-soft">{row.voucherPin}</strong>
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] font-medium text-foreground">
                        {row.operatorName} · {row.planName}
                      </p>
                      <p className="num text-[12px] text-muted-foreground">
                        {row.dialCode} {row.targetNumber}
                        {row.circleOrRegion ? ` (${row.circleOrRegion})` : ""} · {row.countryName} ({row.countryCode})
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {row.monthsQty}× cycle ({row.validityLabel}) · {row.planDataLabel} · {row.regulatorStd}
                      </p>
                      {row.deliveryMode === "live_api" && row.providerTxnId ? (
                        <p className="num mt-1.5 rounded-md border border-mint/30 bg-mint/10 px-2.5 py-1.5 text-[11px] text-mint">
                          Sent live via {(row.provider || "API").toUpperCase()} · Carrier Txn ID: <strong>{row.providerTxnId}</strong>
                        </p>
                      ) : row.status === "confirmed" ? (
                        <p className="mt-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200/95">
                          Awaiting manual dispatch — no live recharge has been sent to {row.operatorName} yet. Cancel anytime below for an instant 100% GCC refund.
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <p className="num text-[15px] font-bold text-mint">{fmtGcc(Number(row.totalGcc))} GCC</p>
                      <p className="num text-[11.5px] text-muted-foreground">
                        {fmtUsdRaw(Number(row.totalUsd))} · {row.currency} {Number(row.totalLocal).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => setPreviewReceipt(buildReceiptData(row))}
                    >
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      View receipt
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void downloadRechargeReceipt(buildReceiptData(row))}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void printRechargeReceipt(buildReceiptData(row))}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print
                    </Button>

                    {row.status === "confirmed" &&
                      (cancelConfirmId === row.id ? (
                        <div className="ml-auto flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={cancelMut.isPending}
                            onClick={() => cancelMut.mutate({ orderId: row.id })}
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
                          className="ml-auto"
                          onClick={() => setCancelConfirmId(row.id)}
                        >
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Cancel &amp; refund
                        </Button>
                      ))}
                  </div>
                </PanelBody>
              </Panel>
            ))}
          </div>
        )}

        {previewReceipt && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Receipt ${previewReceipt.orderRef}`}
          >
            <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card shadow-2xl">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-[#0b1f16] px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-soft">
                    GCC Recharge Receipt
                  </p>
                  <p className="num truncate text-[14px] font-bold text-foreground">
                    {previewReceipt.orderRef}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPreviewReceipt(null);
                    setCopiedRef(false);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-4 p-4 text-[12.5px]">
                {previewReceipt.deliveryMode === "live_api" && previewReceipt.providerTxnId ? (
                  <div className="flex items-center gap-2 rounded-lg border border-mint/35 bg-mint/10 px-3 py-2.5 text-[11.5px] text-mint">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Submitted live via {(previewReceipt.provider || "API").toUpperCase()} · Carrier Txn ID:{" "}
                      <strong className="num">{previewReceipt.providerTxnId}</strong>.
                    </span>
                  </div>
                ) : (previewReceipt.status === "confirmed" || previewReceipt.status === "processing") ? (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-100">
                    <strong>Not yet sent to {previewReceipt.operatorName}:</strong> This order is queued for manual admin
                    dispatch under GCC Built-in Settlement Mode. The tracking PIN below is for GCC verification only —
                    no live airtime/data has been sent to{" "}
                    <span className="num font-semibold">
                      {previewReceipt.dialCode} {previewReceipt.targetNumber}
                    </span>
                    .
                  </div>
                ) : previewReceipt.status === "cancelled" ? (
                  <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-[11.5px] text-red-200">
                    Cancelled and 100% refunded ({previewReceipt.totalGcc} GCC returned to your wallet).
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-mint/35 bg-mint/10 px-3 py-2.5 text-[11.5px] text-mint">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Marked completed in the GCC Telecom Dispatch Console.</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 p-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                      Status
                    </p>
                    <Badge tone={statusTone(previewReceipt.status)}>
                      {rechargeStatusLabel(previewReceipt.status)}
                    </Badge>
                    <p className="pt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                      GCC Tracking PIN
                    </p>
                    <p className="num text-[14px] font-bold text-gold-soft">
                      {previewReceipt.voucherPin}
                    </p>
                  </div>
                  <div className="shrink-0 rounded-lg border border-border bg-white p-1.5">
                    {previewQrUrl ? (
                      <img
                        src={previewQrUrl}
                        alt={`QR code for ${previewReceipt.orderRef}`}
                        className="h-24 w-24"
                      />
                    ) : (
                      <div className="h-24 w-24 animate-pulse rounded bg-slate-200" />
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[12px]">
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Mobile / Account</dt>
                    <dd className="num font-semibold text-foreground">
                      {previewReceipt.dialCode} {previewReceipt.targetNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Operator</dt>
                    <dd className="font-semibold text-foreground">{previewReceipt.operatorName}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Plan</dt>
                    <dd className="text-foreground">{previewReceipt.planName}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Country</dt>
                    <dd className="text-foreground">
                      {previewReceipt.countryName} ({previewReceipt.countryCode})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Cycles &amp; Data</dt>
                    <dd className="text-foreground">
                      {previewReceipt.monthsQty}× ({previewReceipt.validityLabel}) · {previewReceipt.planDataLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">Holder</dt>
                    <dd className="text-foreground">{previewReceipt.customerName}</dd>
                  </div>
                </dl>

                <div className="space-y-1 border-t border-border pt-3 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Plan subtotal</span>
                    <span className="num text-foreground">{previewReceipt.subtotalUsd}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Boosters &amp; VAS</span>
                    <span className="num text-foreground">{previewReceipt.addonsSubtotalUsd}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Clearing fee</span>
                    <span className="num text-foreground">{previewReceipt.convenienceFeeUsd}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VAT / GST ({previewReceipt.taxPct}%)</span>
                    <span className="num text-foreground">{previewReceipt.taxUsd}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 text-[14px] font-bold">
                    <span className="text-foreground">Total debited</span>
                    <span className="num text-mint">{previewReceipt.totalGcc} GCC</span>
                  </div>
                  <p className="num text-right text-[11.5px] text-muted-foreground">
                    {previewReceipt.totalUsd} · {previewReceipt.currency} {previewReceipt.totalLocal}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-3">
                  <Button
                    size="sm"
                    onClick={() => void downloadRechargeReceipt(previewReceipt)}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Download HTML
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void printRechargeReceipt(previewReceipt)}
                  >
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print / PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const summary = `GCC Recharge Receipt\nRef: ${previewReceipt.orderRef}\nTracking PIN: ${previewReceipt.voucherPin}\nStatus: ${rechargeStatusLabel(previewReceipt.status)}\nOperator: ${previewReceipt.operatorName}\nNumber: ${previewReceipt.dialCode} ${previewReceipt.targetNumber}\nPlan: ${previewReceipt.planName}\nTotal: ${previewReceipt.totalGcc} GCC (${previewReceipt.totalUsd} / ${previewReceipt.currency} ${previewReceipt.totalLocal})`;
                      void navigator.clipboard?.writeText(summary).then(() => {
                        setCopiedRef(true);
                        setTimeout(() => setCopiedRef(false), 2000);
                      });
                    }}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    {copiedRef ? "Copied" : "Copy details"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
