import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  CheckCircle2,
  Coins,
  Fuel,
  Globe2,
  MapPin,
  Printer,
  Receipt,
  Search,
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
import { Label } from "@/components/ui/label";
import { printFuelReceipt } from "@/lib/print";
import type { FuelGrade } from "@shared/fuel";
import { COUNTRY_BY_CODE, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "pump" | "brands" | "receipts";

const PRIORITY_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "SGD", "AUD", "CAD", "CHF"];
const QTY_PRESETS = [10, 25, 40, 60, 100];

function fmtMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${fmtGcc(amount)} ${currency}`;
  }
}

export default function FuelStations() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const catalog = trpc.fuel.catalog.useQuery();
  const myPurchases = trpc.fuel.myPurchases.useQuery();

  const [tab, setTab] = useState<ViewTab>("pump");
  const [gradeId, setGradeId] = useState<FuelGrade["id"]>("super_95");
  const [quantityUnits, setQuantityUnits] = useState(25);
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [countryFilter, setCountryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);

  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [pumpNumber, setPumpNumber] = useState("Bay 01");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [issuedReceipt, setIssuedReceipt] = useState<{ receiptNumber: string; authCode: string; stationName: string } | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [networkFilter, setNetworkFilter] = useState("");

  const profileCountryCode = overview.data?.profile?.countryCode ?? catalog.data?.userCountryCode ?? "IN";
  const homeCurrency = COUNTRY_BY_CODE[profileCountryCode]?.currency ?? "USD";

  const currencyOptions = useMemo(() => {
    const rates = catalog.data?.market?.rates ?? [];
    const byCode = new Map(rates.map((r) => [r.currency, r]));
    const ordered: string[] = [];
    const pushUnique = (c: string) => {
      if (!ordered.includes(c) && (c === "USD" || byCode.has(c))) ordered.push(c);
    };
    pushUnique(homeCurrency);
    for (const c of PRIORITY_CURRENCIES) pushUnique(c);
    return ordered;
  }, [catalog.data, homeCurrency]);

  const activeCurrency = useMemo(() => {
    if (selectedCurrency && currencyOptions.includes(selectedCurrency)) return selectedCurrency;
    if (currencyOptions.includes(homeCurrency)) return homeCurrency;
    return "USD";
  }, [selectedCurrency, currencyOptions, homeCurrency]);

  const quotesQuery = trpc.fuel.quotes.useQuery({
    gradeId,
    quantityUnits: Math.max(1, Math.min(5000, quantityUnits || 1)),
    scope,
    countryCode: countryFilter || undefined,
    brandCode: brandFilter || undefined,
    query: searchText.trim() || undefined,
    currency: activeCurrency,
  });

  const purchase = trpc.fuel.purchase.useMutation({
    onSuccess: (row) => {
      setPurchaseError(null);
      setIssuedReceipt({
        receiptNumber: row.receiptNumber,
        authCode: row.authCode,
        stationName: `${row.brandName} · ${row.stationName}`,
      });
      setSelectedStationId(null);
      utils.fuel.myPurchases.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setPurchaseError(e.message),
  });

  const markDispensed = trpc.fuel.markDispensed.useMutation({
    onSuccess: () => utils.fuel.myPurchases.invalidate(),
  });

  const cancelPurchase = trpc.fuel.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.fuel.myPurchases.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const quotes = quotesQuery.data?.quotes ?? [];
  const selectedStation = useMemo(
    () => quotes.find((qItem) => qItem.stationId === selectedStationId) ?? null,
    [quotes, selectedStationId],
  );

  const countriesAvailable = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of catalog.data?.stations ?? []) {
      map.set(s.countryCode, s.countryName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [catalog.data]);

  const brands = catalog.data?.brands ?? [];
  const grades = catalog.data?.grades ?? [];
  const activeGrade = grades.find((g) => g.id === gradeId) ?? grades[0];
  const purchases = myPurchases.data ?? [];
  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const coinUsd = Number(catalog.data?.coinUsd ?? overview.data?.settings?.coinUsd ?? 2.5);

  const filteredBrands = useMemo(() => {
    const q = networkFilter.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter((b) => `${b.name} ${b.code} ${b.region} ${b.networkType}`.toLowerCase().includes(q));
  }, [brands, networkFilter]);

  const pumpBays = useMemo(() => {
    const count = Math.min(12, selectedStation?.pumpCount ?? 8);
    return Array.from({ length: count }, (_, idx) => `Bay ${String(idx + 1).padStart(2, "0")}`);
  }, [selectedStation]);

  if (overview.isLoading || catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading global petrol, CNG, LPG & energy networks…" />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global fuel & energy network"
          title="International & domestic petrol, gas & EV stations"
          description={`Pre-authorize fuel pumps across ${brands.length} global & domestic oil and gas networks in ${countriesAvailable.length} countries — covering petrol, diesel, CNG, LPG cylinders, LNG, EV fast charging, and hydrogen.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={tab === "pump" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("pump")}
              >
                <Fuel className="mr-1.5 h-3.5 w-3.5" />
                Select station &amp; pump
              </Button>
              <Button
                type="button"
                variant={tab === "brands" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("brands")}
              >
                <Globe2 className="mr-1.5 h-3.5 w-3.5" />
                World chains ({brands.length})
              </Button>
              <Button
                type="button"
                variant={tab === "receipts" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("receipts")}
              >
                <Receipt className="mr-1.5 h-3.5 w-3.5" />
                Pump vouchers ({purchases.length})
              </Button>
            </div>
          }
        />

        <ProductHeroBanner
          kind="fuel"
          eyebrow="Global fuel & EV charging"
          title="Petrol, diesel, CNG, LPG & EV stations"
          description="Pre-authorize pumps and fast chargers across global energy networks with instant digital fuel vouchers."
        />

        {/* ── GCC Wallet Fuel Settlement Strip ────────────────────────── */}
        <Panel>
          <PanelBody className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  GCC Wallet balance
                </p>
                <p className="num mt-0.5 text-[20px] font-bold text-foreground">
                  {fmtGcc(walletBalance)} <span className="text-[13px] font-semibold text-mint">GCC</span>
                  <span className="ml-2 text-[12.5px] font-normal text-muted-foreground">
                    ({fmtUsd(walletBalance)})
                  </span>
                </p>
              </div>
              <div className="border-l border-border pl-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Home country · FX display
                </p>
                <p className="num mt-0.5 text-[13px] text-foreground">
                  {COUNTRY_BY_CODE[profileCountryCode]?.name ?? profileCountryCode} (domestic) · 1 GCC = {fmtGcc(coinUsd)} USD · {activeCurrency}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {currencyOptions.slice(0, 7).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedCurrency(code)}
                  className={`num whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    activeCurrency === code
                      ? "border-mint/50 bg-primary/20 text-foreground"
                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </PanelBody>
        </Panel>

        {issuedReceipt && (
          <Panel className="border-mint/40 bg-primary/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                <div>
                  <p className="text-[14px] font-semibold text-foreground">
                    Pump unlocked · Code <span className="num text-mint">{issuedReceipt.authCode}</span> ({issuedReceipt.receiptNumber})
                  </p>
                  <p className="text-[12.5px] text-muted-foreground">
                    Authorized at {issuedReceipt.stationName}. Present QR or enter the PIN at the forecourt dispenser.
                  </p>
                </div>
              </div>
              <Button type="button" size="sm" className="whitespace-nowrap shrink-0" onClick={() => setTab("receipts")}>
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                View voucher &amp; QR
              </Button>
            </PanelBody>
          </Panel>
        )}

        {tab === "pump" && (
          <>
            {/* ── Fuel Grade, Quantity & Station Filter Console ───────── */}
            <Panel>
              <PanelHeader
                title="Choose fuel grade, volume & petrol station"
                subtitle="Switch between domestic stations in your country and international highways abroad."
                action={
                  <div className="flex flex-wrap gap-1.5">
                    {(["all", "domestic", "international"] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setScope(sc)}
                        className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium capitalize ${
                          scope === sc
                            ? "border-mint/50 bg-primary/20 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>
                }
              />
              <PanelBody className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="lg:col-span-2">
                    <Label htmlFor="fuel-grade">Fuel / Gas / Energy product</Label>
                    <select
                      id="fuel-grade"
                      value={gradeId}
                      onChange={(e) => {
                        setGradeId(e.target.value as FuelGrade["id"]);
                        setSelectedStationId(null);
                      }}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      {grades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label} ({g.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="fuel-qty">
                      Quantity ({activeGrade?.unit ?? "L"})
                    </Label>
                    <Input
                      id="fuel-qty"
                      type="number"
                      min={1}
                      max={5000}
                      value={quantityUnits}
                      onChange={(e) => setQuantityUnits(Math.max(1, Number(e.target.value) || 1))}
                      className="num mt-1.5"
                    />
                  </div>

                  <div>
                    <Label htmlFor="fuel-country">Country</Label>
                    <select
                      id="fuel-country"
                      value={countryFilter}
                      onChange={(e) => {
                        setCountryFilter(e.target.value);
                        setSelectedStationId(null);
                      }}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      <option value="">All global countries</option>
                      {countriesAvailable.map(([code, name]) => (
                        <option key={code} value={code}>
                          {name} ({code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="fuel-brand">Station brand</Label>
                    <select
                      id="fuel-brand"
                      value={brandFilter}
                      onChange={(e) => {
                        setBrandFilter(e.target.value);
                        setSelectedStationId(null);
                      }}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      <option value="">All oil &amp; gas networks ({brands.length})</option>
                      {brands.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name} ({b.countryCode})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11.5px] text-muted-foreground">Presets:</span>
                    {QTY_PRESETS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuantityUnits(q)}
                        className={`num whitespace-nowrap rounded-md border px-2.5 py-1 text-[11.5px] font-medium ${
                          quantityUnits === q
                            ? "border-mint/50 bg-primary/20 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {q} {activeGrade?.unit ?? "L"}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="City, highway, plaza…"
                      className="pl-9"
                    />
                  </div>
                </div>
              </PanelBody>
            </Panel>

            {/* ── Matching Petrol / Gas Stations + Pump Checkout ─────── */}
            {quotesQuery.isLoading ? (
              <Loading label="Calculating live station pump rates…" />
            ) : quotesQuery.error ? (
              <ErrorNote>{quotesQuery.error.message}</ErrorNote>
            ) : (
              <div className={selectedStation ? "grid gap-4 lg:grid-cols-[1.25fr_1fr] items-start" : ""}>
                <Panel>
                  <PanelHeader
                    title={`Stations supplying ${activeGrade?.shortLabel ?? gradeId}`}
                    subtitle={`${quotes.length} active forecourts · Click Select pump to lock unit rate and generate a GCC dispenser QR.`}
                  />
                  {quotes.length === 0 ? (
                    <EmptyState
                      icon={<MapPin className="h-5 w-5" />}
                      title="No matching fuel stations"
                      body="Broaden your country, brand, or scope filter to see every station offering this fuel grade."
                      action={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setScope("all");
                            setCountryFilter("");
                            setBrandFilter("");
                            setSearchText("");
                          }}
                        >
                          Reset station filters
                        </Button>
                      }
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {quotes.map((st) => {
                        const isSelected = selectedStationId === st.stationId;
                        return (
                          <div
                            key={st.stationId}
                            className={`p-4 transition-colors sm:px-5 ${
                              isSelected ? "bg-primary/10" : "hover:bg-secondary/30"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[14px] font-semibold text-foreground">{st.stationName}</span>
                                  <Badge tone={st.purchaseScope === "international" ? "gold" : "mint"}>
                                    {st.purchaseScope}
                                  </Badge>
                                </div>
                                <p className="text-[12px] text-muted-foreground">
                                  {st.brandName} · {st.highwayOrDistrict} · {st.city}, {st.countryName} ({st.countryCode}) ·{" "}
                                  <span className="num text-foreground/80">{st.pumpCount} pumps</span> ·{" "}
                                  {st.open24Hours ? "Open 24h" : "Daylight"}
                                </p>
                              </div>

                              <div className="flex items-center gap-4">
                                <div className="text-right">
                                  <p className="num text-[16px] font-bold text-foreground">
                                    {fmtGcc(st.totalGcc)} <span className="text-[12px] text-mint">GCC</span>
                                  </p>
                                  <p className="num text-[11.5px] gold">
                                    {fmtMoney(st.totalLocal, st.currency)} · ${st.unitPriceUsd.toFixed(3)}/{st.unit}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isSelected ? "default" : "outline"}
                                  className="whitespace-nowrap shrink-0"
                                  onClick={() => {
                                    setSelectedStationId(st.stationId);
                                    setPurchaseError(null);
                                    setIssuedReceipt(null);
                                  }}
                                >
                                  {isSelected ? "Selected" : "Select pump"}
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>

                {selectedStation && (
                  <Panel>
                    <PanelHeader
                      title={`Pump checkout · ${selectedStation.brandName}`}
                      subtitle={`${selectedStation.stationName} (${selectedStation.city}, ${selectedStation.countryCode})`}
                    />
                    <PanelBody className="space-y-4">
                      {purchaseError && <ErrorNote>{purchaseError}</ErrorNote>}

                      <div>
                        <p className="mb-2 text-[12px] font-semibold text-foreground">
                          Select forecourt pump / dispenser bay
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {pumpBays.map((bay) => (
                            <button
                              key={bay}
                              type="button"
                              onClick={() => setPumpNumber(bay)}
                              className={`num rounded-md border py-1.5 text-[11.5px] font-semibold transition-colors ${
                                pumpNumber === bay
                                  ? "border-mint bg-primary/25 text-foreground"
                                  : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {bay}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="fuel-plate">Vehicle plate / fleet ID (optional)</Label>
                        <Input
                          id="fuel-plate"
                          value={vehiclePlate}
                          onChange={(e) => setVehiclePlate(e.target.value)}
                          placeholder="e.g. DL-01-AB-4092"
                          className="mt-1"
                        />
                      </div>

                      <div className="space-y-1.5 border-t border-border pt-3 text-[12.5px]">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Fuel &amp; volume</span>
                          <span className="num font-medium text-foreground">
                            {selectedStation.quantityUnits} {selectedStation.unit} · {activeGrade?.shortLabel}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Pump rate</span>
                          <span className="num text-foreground">
                            ${selectedStation.unitPriceUsd.toFixed(3)} / {selectedStation.unit}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Total GCC debit</span>
                          <span className="num font-bold text-mint">{fmtGcc(selectedStation.totalGcc)} GCC</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Local &amp; USD equivalent</span>
                          <span className="num gold">
                            {fmtMoney(selectedStation.totalLocal, selectedStation.currency)} (${selectedStation.totalUsd.toFixed(2)})
                          </span>
                        </div>
                      </div>

                      {walletBalance < selectedStation.totalGcc ? (
                        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[12px] text-amber-200">
                          <p>
                            You need <span className="num font-semibold">{fmtGcc(selectedStation.totalGcc - walletBalance)} GCC</span> more to unlock this pump.
                          </p>
                          <Button asChild variant="outline" size="sm">
                            <Link href="/wallet/deposit">
                              <Coins className="mr-1.5 h-3.5 w-3.5" />
                              Deposit funds to wallet
                            </Link>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          className="w-full"
                          disabled={purchase.isPending}
                          onClick={() =>
                            purchase.mutate({
                              stationId: selectedStation.stationId,
                              gradeId: selectedStation.gradeId,
                              quantityUnits: selectedStation.quantityUnits,
                              pumpNumber,
                              vehiclePlate: vehiclePlate || null,
                              currency: activeCurrency,
                            })
                          }
                        >
                          {purchase.isPending
                            ? "Authorizing forecourt pump…"
                            : `Authorize ${pumpNumber} · ${fmtGcc(selectedStation.totalGcc)} GCC`}
                        </Button>
                      )}
                    </PanelBody>
                  </Panel>
                )}
              </div>
            )}
          </>
        )}

        {/* ── World Oil, Petrol & Gas Station Brands Explorer ────────── */}
        {tab === "brands" && (
          <Panel>
            <PanelHeader
              title="Connected oil, petrol & gas station networks"
              subtitle="National oil companies, global forecourt majors, and municipal CNG/LNG utilities connected to GCC clearing."
            />
            <PanelBody className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={networkFilter}
                  onChange={(e) => setNetworkFilter(e.target.value)}
                  placeholder="Search Shell, IndianOil, ADNOC, Exxon…"
                  className="pl-9"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredBrands.map((b) => (
                  <div key={b.code} className="flex flex-col justify-between rounded-lg border border-border bg-background/40 p-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[14px] font-semibold text-foreground">{b.name}</p>
                          <p className="text-[12px] text-muted-foreground">
                            {b.networkType} · {b.region} ({b.countryCode})
                          </p>
                        </div>
                        <span className="num text-[11.5px] font-semibold text-mint">{b.code}</span>
                      </div>
                      <p className="num text-[12px] text-muted-foreground">
                        {b.stationsCountGlobal.toLocaleString("en-US")} retail forecourts worldwide
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => {
                        setBrandFilter(b.code);
                        setCountryFilter("");
                        setScope("all");
                        setTab("pump");
                      }}
                    >
                      Refuel at {b.name}
                    </Button>
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>
        )}

        {/* ── Consumer Pump Authorizations & Vouchers ────────────────── */}
        {tab === "receipts" && (
          <Panel>
            <PanelHeader
              title="Fuel pump vouchers & receipts"
              subtitle="Scan your QR code at the forecourt, mark refueling dispensed, or cancel an unused authorization for a full 100% GCC refund."
            />
            {myPurchases.isLoading ? (
              <Loading label="Loading your fuel vouchers…" />
            ) : purchases.length === 0 ? (
              <EmptyState
                icon={<Fuel className="h-5 w-5" />}
                title="No petrol or gas purchases yet"
                body="Select any domestic or international station to authorize a fuel pump directly with your GCC Wallet."
                action={
                  <Button type="button" size="sm" onClick={() => setTab("pump")}>
                    Find a fuel station
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {purchases.map((p) => {
                  const tone =
                    p.status === "dispensed" || p.status === "completed"
                      ? "mint"
                      : p.status === "authorized"
                        ? "gold"
                        : "warn";

                  return (
                    <div key={p.id} className="space-y-3 p-4 sm:px-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-mint">{p.receiptNumber}</span>
                            <span className="num text-[12px] text-muted-foreground">PIN {p.authCode}</span>
                            <Badge tone={tone}>{p.status}</Badge>
                            <Badge tone="muted">{p.purchaseScope}</Badge>
                          </div>
                          <p className="text-[15px] font-semibold text-foreground">
                            {p.brandName} — {p.stationName}
                          </p>
                          <p className="text-[12.5px] text-muted-foreground">
                            {p.fuelLabel} · <span className="num text-foreground">{fmtGcc(Number(p.quantityUnits))} {p.unitLabel}</span> ·{" "}
                            <span className="num">{p.pumpNumber}</span> · {p.city}, {p.countryName}
                            {p.vehiclePlate ? ` · Plate ${p.vehiclePlate}` : ""}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="num text-[16px] font-bold text-foreground">
                            {fmtGcc(Number(p.totalGcc))} <span className="text-[12px] text-mint">GCC</span>
                          </p>
                          <p className="num text-[11.5px] text-muted-foreground">
                            {p.currency} {fmtGcc(Number(p.totalLocal))} · {fmtUsd(Number(p.totalGcc))}
                          </p>
                          {Number(p.refundedGcc) > 0 && (
                            <p className="num text-[11.5px] text-amber-300">
                              Refunded: {fmtGcc(Number(p.refundedGcc))} GCC
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          onClick={() =>
                            void printFuelReceipt({
                              receiptNumber: p.receiptNumber,
                              authCode: p.authCode,
                              purchaseScope: p.purchaseScope,
                              brandName: p.brandName,
                              stationName: p.stationName,
                              city: p.city,
                              countryCode: p.countryCode,
                              countryName: p.countryName,
                              fuelLabel: p.fuelLabel,
                              unitLabel: p.unitLabel,
                              quantityUnits: fmtGcc(Number(p.quantityUnits)),
                              unitPriceUsd: Number(p.unitPriceUsd).toFixed(3),
                              pumpNumber: p.pumpNumber,
                              vehiclePlate: p.vehiclePlate,
                              currency: p.currency,
                              totalGcc: fmtGcc(Number(p.totalGcc)),
                              totalUsd: fmtUsd(Number(p.totalGcc)),
                              totalLocal: fmtGcc(Number(p.totalLocal)),
                              status: p.status,
                              issuedAt: new Date(p.createdAt).toLocaleString("en-GB"),
                            })
                          }
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          Print QR voucher / receipt
                        </Button>

                        {p.status === "authorized" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              className="whitespace-nowrap shrink-0"
                              disabled={markDispensed.isPending}
                              onClick={() => markDispensed.mutate({ purchaseId: p.id })}
                            >
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                              Confirm pump dispensed
                            </Button>

                            {cancelConfirmId === p.id ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={cancelPurchase.isPending}
                                  onClick={() => cancelPurchase.mutate({ purchaseId: p.id })}
                                >
                                  Confirm 100% refund ({fmtGcc(Number(p.totalGcc))} GCC)
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setCancelConfirmId(null)}
                                >
                                  Keep voucher
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="whitespace-nowrap shrink-0 text-amber-300 hover:text-amber-200"
                                onClick={() => setCancelConfirmId(p.id)}
                              >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Cancel unused pump
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
