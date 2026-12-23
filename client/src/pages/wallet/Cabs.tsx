import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  Car,
  CheckCircle2,
  Coins,
  Globe2,
  KeyRound,
  MapPin,
  Navigation,
  Printer,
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
import { printCabVoucher } from "@/lib/print";
import type { CabRideType, CabVehicleClass } from "@shared/cabs";
import { COUNTRY_BY_CODE, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "ride" | "operators" | "trips";

const PRIORITY_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "SGD", "AUD", "CAD", "CHF"];
const DISTANCE_PRESETS = [5, 12, 25, 45, 120];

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

export default function Cabs() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const catalog = trpc.cabs.catalog.useQuery();
  const myBookings = trpc.cabs.myBookings.useQuery();

  const [tab, setTab] = useState<ViewTab>("ride");
  const [rideType, setRideType] = useState<CabRideType>("city_cab");
  const [vehicleClass, setVehicleClass] = useState<CabVehicleClass>("sedan_prime");
  const [distanceKm, setDistanceKm] = useState(12);
  const [passengersCount, setPassengersCount] = useState(1);
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [countryFilter, setCountryFilter] = useState("");
  const [operatorFilter, setOperatorFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [opSearch, setOpSearch] = useState("");

  const [selectedFleetId, setSelectedFleetId] = useState<string | null>(null);
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [pickupDateTime, setPickupDateTime] = useState("Immediate Dispatch");
  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");
  const [bookError, setBookError] = useState<string | null>(null);
  const [dispatchedCab, setDispatchedCab] = useState<{
    bookingRef: string;
    rideOtp: string;
    driverName: string;
    vehiclePlate: string;
    operatorName: string;
  } | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!riderName && overview.data?.profile?.fullName) {
      setRiderName(overview.data.profile.fullName);
    }
    if (!riderPhone && overview.data?.profile?.mobile) {
      setRiderPhone(overview.data.profile.mobile);
    }
  }, [overview.data, riderName, riderPhone]);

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

  const quotesQuery = trpc.cabs.quotes.useQuery({
    rideType,
    vehicleClass,
    distanceKm: Math.max(1, Math.min(1200, distanceKm || 12)),
    passengersCount,
    scope,
    countryCode: countryFilter || undefined,
    operatorCode: operatorFilter || undefined,
    query: searchText.trim() || undefined,
    currency: activeCurrency,
  });

  const bookMutation = trpc.cabs.book.useMutation({
    onSuccess: (row) => {
      setBookError(null);
      setDispatchedCab({
        bookingRef: row.bookingRef,
        rideOtp: row.rideOtp,
        driverName: row.driverName,
        vehiclePlate: row.vehiclePlate,
        operatorName: `${row.operatorName} (${row.city})`,
      });
      setSelectedFleetId(null);
      utils.cabs.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setBookError(e.message),
  });

  const updateStatusMutation = trpc.cabs.updateStatus.useMutation({
    onSuccess: () => {
      utils.cabs.myBookings.invalidate();
    },
  });

  const cancelMutation = trpc.cabs.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.cabs.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const countryList = useMemo(() => {
    const fleets = catalog.data?.fleets ?? [];
    const seen = new Map<string, string>();
    for (const f of fleets) {
      if (!seen.has(f.countryCode)) seen.set(f.countryCode, f.countryName);
    }
    return Array.from(seen.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog.data]);

  const quotes = quotesQuery.data?.quotes ?? [];
  const selectedQuote = useMemo(
    () => quotes.find((q) => q.fleetId === selectedFleetId) ?? null,
    [quotes, selectedFleetId],
  );

  const filteredOperators = useMemo(() => {
    const ops = catalog.data?.operators ?? [];
    const q = opSearch.trim().toLowerCase();
    if (!q) return ops;
    return ops.filter((o) =>
      `${o.name} ${o.code} ${o.coverageRegion} ${o.hqCountry}`.toLowerCase().includes(q),
    );
  }, [catalog.data, opSearch]);

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const bookings = myBookings.data ?? [];

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Connecting global cab, taxi & ride-hailing networks…" />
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

  const operatorsCount = catalog.data?.operators.length ?? 26;
  const fleetsCount = catalog.data?.fleets.length ?? 40;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global mobility & ride-hailing"
          title="International & domestic cabs, taxis & rides"
          description={`Hail Ola, Uber, Lyft, Grab, DiDi, Bolt, Careem, London Black Cabs, NYC Yellow Cabs, and local fleets across ${operatorsCount} global operators with instant GCC Wallet clearing, OTP dispatch, and printable ride passes.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={tab === "ride" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("ride")}
              >
                <Car className="mr-1.5 h-3.5 w-3.5" />
                Book a ride
              </Button>
              <Button
                type="button"
                variant={tab === "operators" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("operators")}
              >
                <Globe2 className="mr-1.5 h-3.5 w-3.5" />
                World networks ({operatorsCount})
              </Button>
              <Button
                type="button"
                variant={tab === "trips" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("trips")}
              >
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                My rides ({bookings.length})
              </Button>
            </div>
          }
        />

        <ProductHeroBanner
          kind="cab"
          eyebrow="Global mobility & ride-hailing"
          title="Cabs, taxis, executive sedans & Ola rides"
          description="Book instant rides across 26 operators and 40 city fleets with upfront fares, dispatch OTPs, and printable ride passes."
        />

        {/* ── GCC Mobility Wallet Strip ─────────────────────────────────── */}
        <Panel>
          <PanelBody className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Available GCC wallet balance
                </p>
                <p className="num mt-0.5 text-[22px] font-bold text-foreground">
                  {fmtGcc(walletBalance)} <span className="text-[13px] text-mint">GCC</span>
                  <span className="ml-2 text-[13px] font-normal text-muted-foreground">
                    ({fmtUsd(walletBalance)})
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Home country / FX rate
                </p>
                <p className="mt-0.5 text-[13.5px] font-medium text-foreground">
                  {COUNTRY_BY_CODE[profileCountryCode]?.name ?? profileCountryCode} · 1 GCC ={" "}
                  <span className="num text-mint">
                    ${Number(catalog.data?.coinUsd ?? 2.5).toFixed(2)} USD
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="cab-fx-select" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                Display currency
              </Label>
              <select
                id="cab-fx-select"
                value={activeCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                className="h-9 rounded-md border border-border bg-background px-2.5 text-[12.5px] font-medium text-foreground"
              >
                {currencyOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/deposit">
                  <Coins className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Add GCC funds
                </Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        {dispatchedCab && (
          <Panel className="border-mint/50 bg-primary/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                <div>
                  <p className="text-[14px] font-semibold text-foreground">
                    Cab dispatched — {dispatchedCab.operatorName}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    Ref <span className="num font-semibold text-mint">{dispatchedCab.bookingRef}</span> · Boarding OTP{" "}
                    <span className="num font-semibold text-gold">{dispatchedCab.rideOtp}</span> · Chauffeur{" "}
                    {dispatchedCab.driverName} (<span className="num">{dispatchedCab.vehiclePlate}</span>)
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => {
                  setDispatchedCab(null);
                  setTab("trips");
                }}
              >
                Open My rides
              </Button>
            </PanelBody>
          </Panel>
        )}

        {tab === "ride" && (
          <div className="space-y-6">
            {/* ── Ride Fare & Fleet Search Console ────────────────────── */}
            <Panel>
              <PanelHeader
                title="Compare live cab, auto, taxi & chauffeur fares"
                subtitle={`${fleetsCount} active metro fleets across global airports, business districts, and intercity highways.`}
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
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cab-ride-type" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Trip type
                    </Label>
                    <select
                      id="cab-ride-type"
                      value={rideType}
                      onChange={(e) => {
                        const next = e.target.value as CabRideType;
                        setRideType(next);
                        const spec = catalog.data?.rideTypes.find((r) => r.value === next);
                        if (spec) setDistanceKm(spec.defaultKm);
                      }}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {(catalog.data?.rideTypes ?? []).map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cab-vehicle-class" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Vehicle category
                    </Label>
                    <select
                      id="cab-vehicle-class"
                      value={vehicleClass}
                      onChange={(e) => setVehicleClass(e.target.value as CabVehicleClass)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {(catalog.data?.vehicleClasses ?? []).map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label} (up to {v.maxPax} pax)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cab-distance" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Estimated distance (km)
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="cab-distance"
                        type="number"
                        min={1}
                        max={1200}
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(Math.max(1, Math.min(1200, Number(e.target.value) || 1)))}
                        className="num"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cab-pax" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Passengers
                    </Label>
                    <select
                      id="cab-pax"
                      value={passengersCount}
                      onChange={(e) => setPassengersCount(Number(e.target.value))}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} Passenger{n > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                    Distance presets:
                  </span>
                  {DISTANCE_PRESETS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setDistanceKm(km)}
                      className={`num rounded-md border px-2.5 py-1 text-[11.5px] font-medium ${
                        distanceKm === km
                          ? "border-mint/50 bg-primary/20 text-foreground"
                          : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cab-country" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Country / destination
                    </Label>
                    <select
                      id="cab-country"
                      value={countryFilter}
                      onChange={(e) => setCountryFilter(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      <option value="">All countries ({countryList.length})</option>
                      {countryList.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cab-operator" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Cab / taxi operator
                    </Label>
                    <select
                      id="cab-operator"
                      value={operatorFilter}
                      onChange={(e) => setOperatorFilter(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      <option value="">All operators ({operatorsCount})</option>
                      {(catalog.data?.operators ?? []).map((op) => (
                        <option key={op.code} value={op.code}>
                          {op.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cab-search" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Search city, airport, or network
                    </Label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="cab-search"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Ola, Uber, Mumbai, JFK, LHR, Careem…"
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {quotesQuery.error && <ErrorNote>{quotesQuery.error.message}</ErrorNote>}
              </PanelBody>
            </Panel>

            {/* ── Quotes & Booking Panel ──────────────────────────────── */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className={selectedQuote ? "space-y-3 lg:col-span-7" : "space-y-3 lg:col-span-12"}>
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-medium text-muted-foreground">
                    Showing <span className="num text-foreground">{quotes.length}</span> dispatchable fleets ·{" "}
                    <span className="num">{distanceKm} km</span> estimated route
                  </p>
                </div>

                {quotesQuery.isLoading ? (
                  <Loading label="Calculating real-time international & domestic cab fares…" />
                ) : quotes.length === 0 ? (
                  <EmptyState
                    icon={<Car className="h-5 w-5" />}
                    title="No matching cab fleets available"
                    body="Adjust passenger count, switch vehicle class, or clear the country/operator filter to see worldwide fleets."
                  />
                ) : (
                  <div className="divide-y divide-border rounded-lg border border-border bg-card">
                    {quotes.map((q) => {
                      const isSelected = selectedFleetId === q.fleetId;
                      return (
                        <div
                          key={q.fleetId}
                          className={`flex flex-wrap items-center justify-between gap-4 p-4 transition-colors ${
                            isSelected ? "bg-primary/10" : "hover:bg-secondary/30"
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[15px] font-semibold text-foreground">{q.operatorName}</span>
                              <Badge tone={q.bookingScope === "domestic" ? "mint" : "gold"}>
                                {q.bookingScope}
                              </Badge>
                              <Badge tone="muted">{q.vehicleLabel}</Badge>
                            </div>

                            <p className="text-[12.5px] text-muted-foreground">
                              <MapPin className="mr-0.5 inline h-3 w-3" />
                              {q.city}, {q.countryName} ({q.countryCode}) · {q.zoneOrAirport}
                            </p>

                            <p className="text-[12px] text-muted-foreground">
                              Pickup ETA <span className="num text-mint">{q.etaMinutes} min</span> · Est. trip{" "}
                              <span className="num text-foreground/90">{q.estimatedDurationMin} min</span> · Up to{" "}
                              <span className="num">{q.maxPax}</span> pax / <span className="num">{q.luggageBags}</span>{" "}
                              bags
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-4">
                            <div className="text-right">
                              <p className="num text-[17px] font-bold text-foreground">
                                {fmtGcc(q.totalGcc)} <span className="text-[12.5px] text-mint">GCC</span>
                              </p>
                              <p className="num text-[12px] text-muted-foreground">
                                {fmtMoney(q.totalLocal, q.currency)} · {fmtUsd(q.totalGcc)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              className="whitespace-nowrap shrink-0"
                              onClick={() => {
                                setBookError(null);
                                if (!pickupAddress) setPickupAddress(`${q.city} Central / ${q.zoneOrAirport.split("/")[0].trim()}`);
                                if (!dropoffAddress) setDropoffAddress(`${q.city} Business Hub / Terminal`);
                                setSelectedFleetId(isSelected ? null : q.fleetId);
                              }}
                            >
                              {isSelected ? "Selected" : "Book ride"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Instant Dispatch Checkout Drawer ────────────────────── */}
              {selectedQuote && (
                <div className="lg:col-span-5">
                  <Panel className="sticky top-20 border-mint/40">
                    <PanelHeader
                      title="Dispatch cab & pay with GCC wallet"
                      subtitle={`${selectedQuote.operatorName} · ${selectedQuote.city}, ${selectedQuote.countryCode}`}
                    />
                    <PanelBody className="space-y-4">
                      {bookError && <ErrorNote>{bookError}</ErrorNote>}

                      <div className="rounded-lg border border-border bg-background/60 p-3 text-[12.5px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Service &amp; Vehicle</span>
                          <span className="font-medium text-foreground text-right">
                            {selectedQuote.rideTypeLabel} · {selectedQuote.vehicleLabel}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Distance &amp; ETA</span>
                          <span className="num text-foreground">
                            {selectedQuote.distanceKm} km · Pickup in ~{selectedQuote.etaMinutes} min
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-border pt-1.5 mt-1.5">
                          <span className="font-semibold text-foreground">Fare debit</span>
                          <span className="num font-bold text-mint">
                            {fmtGcc(selectedQuote.totalGcc)} GCC (
                            {fmtMoney(selectedQuote.totalLocal, selectedQuote.currency)})
                          </span>
                        </div>
                      </div>

                      <form
                        className="space-y-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          setBookError(null);
                          bookMutation.mutate({
                            fleetId: selectedQuote.fleetId,
                            rideType: selectedQuote.rideType,
                            vehicleClass: selectedQuote.vehicleClass,
                            distanceKm: selectedQuote.distanceKm,
                            passengersCount,
                            pickupAddress,
                            dropoffAddress,
                            pickupDateTime,
                            riderName,
                            riderPhone,
                            currency: activeCurrency,
                          });
                        }}
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="cab-pickup">Pickup location / Airport gate</Label>
                          <Input
                            id="cab-pickup"
                            value={pickupAddress}
                            onChange={(e) => setPickupAddress(e.target.value)}
                            placeholder="Street, hotel lobby, or terminal gate"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="cab-dropoff">Drop-off destination</Label>
                          <Input
                            id="cab-dropoff"
                            value={dropoffAddress}
                            onChange={(e) => setDropoffAddress(e.target.value)}
                            placeholder="Destination address, railway station, or airport"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="cab-when">Pickup schedule</Label>
                          <Input
                            id="cab-when"
                            value={pickupDateTime}
                            onChange={(e) => setPickupDateTime(e.target.value)}
                            placeholder="Immediate Dispatch or YYYY-MM-DD HH:MM"
                            required
                          />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="cab-rider-name">Rider name</Label>
                            <Input
                              id="cab-rider-name"
                              value={riderName}
                              onChange={(e) => setRiderName(e.target.value)}
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="cab-rider-phone">Mobile number</Label>
                            <Input
                              id="cab-rider-phone"
                              value={riderPhone}
                              onChange={(e) => setRiderPhone(e.target.value)}
                              placeholder="+91 98… or +1…"
                              required
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <Button
                            type="submit"
                            className="flex-1 whitespace-nowrap"
                            disabled={bookMutation.isPending}
                          >
                            {bookMutation.isPending
                              ? "Dispatching driver…"
                              : `Dispatch & pay ${fmtGcc(selectedQuote.totalGcc)} GCC`}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setSelectedFleetId(null)}
                          >
                            Close
                          </Button>
                        </div>
                      </form>
                    </PanelBody>
                  </Panel>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "operators" && (
          <Panel>
            <PanelHeader
              title="Connected worldwide cab, taxi & ride-hailing networks"
              subtitle="Click any mobility operator (Ola, Uber, Lyft, Grab, DiDi, Bolt, Careem, London Black Cab, NYC Curb) to view live fares."
              action={
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={opSearch}
                    onChange={(e) => setOpSearch(e.target.value)}
                    placeholder="Filter cab operators…"
                    className="pl-9"
                  />
                </div>
              }
            />
            <PanelBody>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredOperators.map((op) => (
                  <button
                    key={op.code}
                    type="button"
                    onClick={() => {
                      setOperatorFilter(op.code);
                      setTab("ride");
                    }}
                    className="rounded-lg border border-border bg-background/50 p-4 text-left transition-colors hover:border-mint/50 hover:bg-secondary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="num rounded border border-border px-2 py-0.5 text-[11px] font-bold text-mint">
                        {op.code}
                      </span>
                      <span className="num text-[11.5px] text-muted-foreground">
                        {op.activeCities.toLocaleString("en-US")}+ cities
                      </span>
                    </div>
                    <p className="mt-2.5 text-[14.5px] font-semibold text-foreground">{op.name}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      {op.coverageRegion} · {op.dispatchChannel}
                    </p>
                  </button>
                ))}
              </div>
            </PanelBody>
          </Panel>
        )}

        {tab === "trips" && (
          <Panel>
            <PanelHeader
              title="My cab, taxi & chauffeur bookings"
              subtitle="View assigned chauffeur details, vehicle plate, 4-digit Boarding OTP, print ride passes, or cancel before pickup for a 100% refund."
            />
            <PanelBody>
              {myBookings.isLoading ? (
                <Loading label="Loading your rides…" />
              ) : bookings.length === 0 ? (
                <EmptyState
                  icon={<Navigation className="h-5 w-5" />}
                  title="No cab or taxi bookings yet"
                  body="Book an instant Ola, Uber, airport transfer, auto-rickshaw, or local metered taxi anywhere in the world."
                  action={
                    <Button type="button" size="sm" onClick={() => setTab("ride")}>
                      Book a ride
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {bookings.map((b) => {
                    const tone =
                      b.status === "completed" || b.status === "on_trip"
                        ? "mint"
                        : b.status === "dispatched"
                          ? "gold"
                          : "warn";

                    return (
                      <div key={b.id} className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num text-[14px] font-bold text-mint">{b.bookingRef}</span>
                              <span className="num text-[12.5px] font-semibold text-gold">OTP {b.rideOtp}</span>
                              <Badge tone={tone}>{b.status.replace("_", " ")}</Badge>
                              <Badge tone="muted">{b.bookingScope}</Badge>
                            </div>
                            <p className="text-[15px] font-semibold text-foreground">
                              {b.operatorName} — {b.vehicleLabel} ({b.city}, {b.countryName})
                            </p>
                            <p className="text-[12.5px] text-muted-foreground">
                              <span className="text-foreground/90">{b.pickupAddress}</span> →{" "}
                              <span className="text-foreground/90">{b.dropoffAddress}</span> (
                              <span className="num">{fmtGcc(Number(b.distanceKm), 1)} km</span>)
                            </p>
                            <p className="text-[12px] text-muted-foreground">
                              Chauffeur: <span className="text-foreground/90">{b.driverName}</span> ·{" "}
                              {b.vehicleModel} · Plate <span className="num font-semibold text-foreground">{b.vehiclePlate}</span>
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="num text-[16px] font-bold text-foreground">
                              {fmtGcc(Number(b.totalGcc))} <span className="text-[12px] text-mint">GCC</span>
                            </p>
                            <p className="num text-[12px] text-muted-foreground">
                              {fmtMoney(Number(b.totalLocal), b.currency)} · {fmtUsd(Number(b.totalGcc))}
                            </p>
                            {Number(b.refundedGcc) > 0 && (
                              <p className="num text-[11px] text-amber-300">
                                Refunded {fmtGcc(Number(b.refundedGcc))} GCC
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
                              void printCabVoucher({
                                bookingRef: b.bookingRef,
                                rideOtp: b.rideOtp,
                                bookingScope: b.bookingScope,
                                operatorName: b.operatorName,
                                rideTypeLabel: b.rideTypeLabel,
                                vehicleLabel: b.vehicleLabel,
                                city: b.city,
                                countryCode: b.countryCode,
                                countryName: b.countryName,
                                pickupAddress: b.pickupAddress,
                                dropoffAddress: b.dropoffAddress,
                                pickupDateTime: b.pickupDateTime,
                                distanceKm: fmtGcc(Number(b.distanceKm), 1),
                                passengersCount: b.passengersCount,
                                riderName: b.riderName,
                                riderPhone: b.riderPhone,
                                driverName: b.driverName,
                                vehiclePlate: b.vehiclePlate,
                                vehicleModel: b.vehicleModel,
                                currency: b.currency,
                                totalGcc: fmtGcc(Number(b.totalGcc)),
                                totalUsd: fmtUsd(Number(b.totalGcc)),
                                totalLocal: fmtGcc(Number(b.totalLocal)),
                                status: b.status,
                              })
                            }
                          >
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            Print QR ride pass
                          </Button>

                          {b.status === "dispatched" && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="whitespace-nowrap shrink-0"
                                disabled={updateStatusMutation.isPending}
                                onClick={() => updateStatusMutation.mutate({ bookingId: b.id, action: "start" })}
                              >
                                <Navigation className="mr-1.5 h-3.5 w-3.5 text-mint" />
                                Verify OTP &amp; start trip
                              </Button>

                              {cancelConfirmId === b.id ? (
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    disabled={cancelMutation.isPending}
                                    onClick={() => cancelMutation.mutate({ bookingId: b.id })}
                                  >
                                    Confirm 100% refund ({fmtGcc(Number(b.totalGcc))} GCC)
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCancelConfirmId(null)}
                                  >
                                    Keep ride
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="whitespace-nowrap shrink-0 text-amber-300 hover:text-amber-200"
                                  onClick={() => setCancelConfirmId(b.id)}
                                >
                                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                  Cancel before pickup (100% refund)
                                </Button>
                              )}
                            </>
                          )}

                          {b.status === "on_trip" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="whitespace-nowrap shrink-0"
                              disabled={updateStatusMutation.isPending}
                              onClick={() => updateStatusMutation.mutate({ bookingId: b.id, action: "complete" })}
                            >
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                              Complete arrival &amp; sign off
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </PanelBody>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
