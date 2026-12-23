import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeftRight,
  CheckCircle2,
  Coins,
  Compass,
  Globe2,
  Luggage,
  Plane,
  PlaneTakeoff,
  Printer,
  Search,
  Ticket,
  Users,
  Wifi,
  XCircle,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { AppShell } from "@/components/gcc/AppShell";
import { ProductHeroBanner, ProductImage } from "@/components/gcc/ProductMedia";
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
import { printFlightTicket } from "@/lib/print";
import { fmtDuration, type CabinClass } from "@shared/aviation";
import { COUNTRY_BY_CODE, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "book" | "fleet" | "trips";
type SortMode = "cheapest" | "fastest" | "earliest";

const PRIORITY_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "SGD", "AUD", "CAD", "CHF"];

const FEATURED_CORRIDORS = [
  { label: "New Delhi → London", from: "DEL", to: "LHR", scope: "international" as const },
  { label: "Mumbai → Dubai", from: "BOM", to: "DXB", scope: "international" as const },
  { label: "New Delhi → Mumbai", from: "DEL", to: "BOM", scope: "domestic" as const },
  { label: "New York → Paris", from: "JFK", to: "CDG", scope: "international" as const },
  { label: "Singapore → Tokyo", from: "SIN", to: "HND", scope: "international" as const },
  { label: "Sydney → Los Angeles", from: "SYD", to: "LAX", scope: "international" as const },
];

function defaultDepartureDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d.toISOString().slice(0, 10);
}

function defaultReturnDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 10);
  return d.toISOString().slice(0, 10);
}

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

type PassengerForm = {
  fullName: string;
  passportOrId: string;
  nationality: string;
  seat: string;
};

export default function Flights() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const catalog = trpc.flights.catalog.useQuery();
  const myBookings = trpc.flights.myBookings.useQuery();

  const [tab, setTab] = useState<ViewTab>("book");
  const [tripType, setTripType] = useState<"one_way" | "round_trip">("one_way");
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [originIata, setOriginIata] = useState("DEL");
  const [destIata, setDestIata] = useState("LHR");
  const [departureDate, setDepartureDate] = useState(defaultDepartureDate);
  const [returnDate, setReturnDate] = useState(defaultReturnDate);
  const [cabinClass, setCabinClass] = useState<CabinClass>("economy");
  const [paxCount, setPaxCount] = useState(1);
  const [airlineFilter, setAirlineFilter] = useState("");
  const [aircraftFilter, setAircraftFilter] = useState("");
  const [nonStopOnly, setNonStopOnly] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("cheapest");

  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [activeSeatPaxIdx, setActiveSeatPaxIdx] = useState(0);
  const [passengersForm, setPassengersForm] = useState<PassengerForm[]>([
    { fullName: "", passportOrId: "", nationality: "", seat: "16A" },
  ]);
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookedPnr, setBookedPnr] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [fleetQuery, setFleetQuery] = useState("");
  const [fleetCategory, setFleetCategory] = useState<"all" | "Widebody" | "Narrowbody" | "Regional">("all");

  const profileCountryCode = overview.data?.profile?.countryCode ?? "IN";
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

  const searchQuery = trpc.flights.search.useQuery(
    {
      originIata,
      destIata,
      departureDate,
      returnDate: tripType === "round_trip" ? returnDate : null,
      tripType,
      cabinClass,
      passengers: paxCount,
      airlineCode: airlineFilter || undefined,
      aircraftId: aircraftFilter || undefined,
      scope,
      nonStopOnly,
      currency: activeCurrency,
    },
    { enabled: Boolean(originIata && destIata && originIata !== destIata && departureDate) },
  );

  const bookFlight = trpc.flights.book.useMutation({
    onSuccess: (booking) => {
      setBookingError(null);
      setBookedPnr(booking.pnr);
      setSelectedOfferId(null);
      utils.flights.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setBookingError(e.message),
  });

  const checkIn = trpc.flights.checkIn.useMutation({
    onSuccess: () => utils.flights.myBookings.invalidate(),
  });

  const cancelBooking = trpc.flights.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.flights.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const sortedOffers = useMemo(() => {
    const list = [...(searchQuery.data?.offers ?? [])];
    if (sortMode === "cheapest") list.sort((a, b) => a.totalGcc - b.totalGcc);
    if (sortMode === "fastest") list.sort((a, b) => a.durationMinutes - b.durationMinutes);
    if (sortMode === "earliest") list.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
    return list;
  }, [searchQuery.data, sortMode]);

  const selectedOffer = useMemo(
    () => sortedOffers.find((o) => o.offerId === selectedOfferId) ?? null,
    [sortedOffers, selectedOfferId],
  );

  function syncPassengerArray(nextCount: number) {
    setPaxCount(nextCount);
    setPassengersForm((prev) => {
      const next: PassengerForm[] = [];
      const rowBase = cabinClass === "first" ? 1 : cabinClass === "business" ? 3 : cabinClass === "premium_economy" ? 10 : 16;
      const cols = ["A", "B", "C", "D", "E", "F"];
      for (let i = 0; i < nextCount; i++) {
        const existing = prev[i];
        const fallbackName = i === 0 ? overview.data?.profile?.fullName?.trim() ?? "" : "";
        const fallbackNat = i === 0 ? COUNTRY_BY_CODE[profileCountryCode]?.name ?? profileCountryCode : "";
        next.push(
          existing ?? {
            fullName: fallbackName,
            passportOrId: "",
            nationality: fallbackNat,
            seat: `${rowBase + Math.floor(i / 6)}${cols[i % 6]}`,
          },
        );
      }
      return next;
    });
  }

  function handleSelectOffer(offerId: string) {
    setSelectedOfferId(offerId);
    setBookedPnr(null);
    setBookingError(null);
    const pName = overview.data?.profile?.fullName?.trim() ?? "";
    const pNat = COUNTRY_BY_CODE[profileCountryCode]?.name ?? profileCountryCode;
    const pPhone = overview.data?.profile?.mobile ?? "";
    setPassengersForm((prev) =>
      prev.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              fullName: p.fullName || pName,
              nationality: p.nationality || pNat,
            }
          : p,
      ),
    );
    if (!contactEmail && user?.email) setContactEmail(user.email);
    if (!contactPhone && pPhone) setContactPhone(pPhone);
  }

  function swapAirports() {
    setOriginIata(destIata);
    setDestIata(originIata);
    setSelectedOfferId(null);
  }

  function applyCorridor(from: string, to: string, targetScope: "domestic" | "international") {
    setScope(targetScope);
    setOriginIata(from);
    setDestIata(to);
    setSelectedOfferId(null);
    setTab("book");
  }

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const coinUsd = Number(catalog.data?.coinUsd ?? overview.data?.settings?.coinUsd ?? 2.5);
  const airports = catalog.data?.airports ?? [];
  const airlines = catalog.data?.airlines ?? [];
  const fleet = catalog.data?.aircraft ?? [];
  const bookings = myBookings.data ?? [];

  const filteredFleet = useMemo(() => {
    const q = fleetQuery.trim().toLowerCase();
    return fleet.filter((ac) => {
      if (fleetCategory !== "all" && ac.category !== fleetCategory) return false;
      if (!q) return true;
      return `${ac.model} ${ac.manufacturer} ${ac.category}`.toLowerCase().includes(q);
    });
  }, [fleet, fleetQuery, fleetCategory]);

  const seatRows = useMemo(() => {
    const start = cabinClass === "first" ? 1 : cabinClass === "business" ? 3 : cabinClass === "premium_economy" ? 10 : 16;
    return [start, start + 1, start + 2, start + 3];
  }, [cabinClass]);

  const seatCols = cabinClass === "first" ? ["A", "F"] : cabinClass === "business" ? ["A", "C", "D", "F"] : ["A", "B", "C", "D", "E", "F"];

  if (overview.isLoading || catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Connecting global aviation schedules & aircraft fleet…" />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global aviation desk"
          title="International & domestic flight booking"
          description="Book commercial flights across 60+ global hubs, 41 major airlines, and every widebody, narrowbody & regional aircraft in service — settled directly from your GCC Wallet."
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={tab === "book" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("book")}
              >
                <PlaneTakeoff className="mr-1.5 h-3.5 w-3.5" />
                Search &amp; book
              </Button>
              <Button
                type="button"
                variant={tab === "fleet" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("fleet")}
              >
                <Plane className="mr-1.5 h-3.5 w-3.5" />
                World aircraft fleet ({fleet.length})
              </Button>
              <Button
                type="button"
                variant={tab === "trips" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("trips")}
              >
                <Ticket className="mr-1.5 h-3.5 w-3.5" />
                My bookings ({bookings.length})
              </Button>
            </div>
          }
        />

        <ProductHeroBanner
          kind="aeroplane"
          eyebrow="Global aviation fleet"
          title="International & domestic passenger aeroplanes"
          description="Fly across 41 major global airlines and 60+ airport hubs with instant PNR e-tickets settled directly from your GCC wallet."
        />

        {/* ── GCC Wallet Aviation Settlement Bar ───────────────────────── */}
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
                  Pricing &amp; FX display
                </p>
                <p className="num mt-0.5 text-[13px] text-foreground">
                  1 GCC = {fmtGcc(coinUsd)} USD · Showing fares in <span className="font-semibold text-mint">{activeCurrency}</span>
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

        {bookedPnr && (
          <Panel className="border-mint/40 bg-primary/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                <div>
                  <p className="text-[14px] font-semibold text-foreground">
                    Flight ticket confirmed · PNR <span className="num text-mint">{bookedPnr}</span>
                  </p>
                  <p className="text-[12.5px] text-muted-foreground">
                    Paid atomically via GCC Wallet. Your IATA e-ticket and boarding pass are ready under My Bookings.
                  </p>
                </div>
              </div>
              <Button type="button" size="sm" className="whitespace-nowrap shrink-0" onClick={() => setTab("trips")}>
                <Ticket className="mr-1.5 h-3.5 w-3.5" />
                View e-ticket &amp; check in
              </Button>
            </PanelBody>
          </Panel>
        )}

        {tab === "book" && (
          <>
            {/* ── Search Console ───────────────────────────────────────── */}
            <Panel>
              <PanelHeader
                title="Search international & domestic schedules"
                subtitle="Filter across all commercial widebody, narrowbody, and regional aircraft worldwide."
                action={
                  <div className="flex flex-wrap gap-1.5">
                    {(["all", "international", "domestic"] as const).map((sc) => (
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
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex rounded-lg border border-border bg-background/60 p-0.5">
                    <button
                      type="button"
                      onClick={() => setTripType("one_way")}
                      className={`whitespace-nowrap rounded-md px-3 py-1 text-[12px] font-medium ${
                        tripType === "one_way" ? "bg-primary/20 text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      One-way
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripType("round_trip")}
                      className={`whitespace-nowrap rounded-md px-3 py-1 text-[12px] font-medium ${
                        tripType === "round_trip" ? "bg-primary/20 text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      Round-trip
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={nonStopOnly}
                      onChange={(e) => setNonStopOnly(e.target.checked)}
                      className="rounded border-border"
                    />
                    Non-stop flights only
                  </label>

                  <div className="ml-auto flex flex-wrap gap-1.5">
                    {FEATURED_CORRIDORS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => applyCorridor(c.from, c.to, c.scope)}
                        className="whitespace-nowrap shrink-0 rounded-md border border-border bg-background/50 px-2.5 py-1 text-[11px] text-muted-foreground hover:border-mint/40 hover:text-foreground"
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_160px_160px]">
                  <div>
                    <Label htmlFor="flt-origin">From (Origin airport)</Label>
                    <select
                      id="flt-origin"
                      value={originIata}
                      onChange={(e) => {
                        setOriginIata(e.target.value);
                        setSelectedOfferId(null);
                      }}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      {airports.map((a) => (
                        <option key={a.iata} value={a.iata}>
                          {a.iata} — {a.city} ({a.countryName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={swapAirports}
                      className="h-9 px-2.5"
                      title="Swap airports"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </Button>
                  </div>

                  <div>
                    <Label htmlFor="flt-dest">To (Destination airport)</Label>
                    <select
                      id="flt-dest"
                      value={destIata}
                      onChange={(e) => {
                        setDestIata(e.target.value);
                        setSelectedOfferId(null);
                      }}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      {airports.map((a) => (
                        <option key={a.iata} value={a.iata}>
                          {a.iata} — {a.city} ({a.countryName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="flt-dep">Departure</Label>
                    <Input
                      id="flt-dep"
                      type="date"
                      value={departureDate}
                      onChange={(e) => setDepartureDate(e.target.value)}
                      className="mt-1.5"
                    />
                  </div>

                  <div>
                    <Label htmlFor="flt-ret">Return</Label>
                    <Input
                      id="flt-ret"
                      type="date"
                      disabled={tripType === "one_way"}
                      min={departureDate}
                      value={tripType === "round_trip" ? returnDate : ""}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <Label htmlFor="flt-cabin">Cabin class</Label>
                    <select
                      id="flt-cabin"
                      value={cabinClass}
                      onChange={(e) => setCabinClass(e.target.value as CabinClass)}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      {(catalog.data?.cabinClasses ?? []).map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="flt-pax">Passengers</Label>
                    <select
                      id="flt-pax"
                      value={paxCount}
                      onChange={(e) => syncPassengerArray(Number(e.target.value))}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "Passenger" : "Passengers"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="flt-airline">Airline preference</Label>
                    <select
                      id="flt-airline"
                      value={airlineFilter}
                      onChange={(e) => setAirlineFilter(e.target.value)}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      <option value="">All global &amp; domestic carriers ({airlines.length})</option>
                      {airlines.map((al) => (
                        <option key={al.code} value={al.code}>
                          {al.code} — {al.name} ({al.alliance})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Label htmlFor="flt-aircraft">Aeroplane / aircraft model</Label>
                    <select
                      id="flt-aircraft"
                      value={aircraftFilter}
                      onChange={(e) => setAircraftFilter(e.target.value)}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
                    >
                      <option value="">All commercial aircraft ({fleet.length})</option>
                      {fleet.map((ac) => (
                        <option key={ac.id} value={ac.id}>
                          {ac.model} ({ac.category})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </PanelBody>
            </Panel>

            {/* ── Results + Booking Checkout Split ─────────────────────── */}
            {originIata === destIata ? (
              <ErrorNote>Origin and destination airports cannot be the same.</ErrorNote>
            ) : searchQuery.isLoading ? (
              <Loading label="Searching global GDS schedules…" />
            ) : searchQuery.error ? (
              <ErrorNote>{searchQuery.error.message}</ErrorNote>
            ) : (
              <div className={selectedOffer ? "grid gap-4 lg:grid-cols-[1.25fr_1fr] items-start" : ""}>
                <Panel>
                  <PanelHeader
                    title={`Available flights · ${originIata} → ${destIata}`}
                    subtitle={
                      sortedOffers.length > 0
                        ? `${sortedOffers.length} schedules (${sortedOffers[0]?.bookingType}) · ${paxCount} ${paxCount === 1 ? "passenger" : "passengers"} · ${tripType === "round_trip" ? "Round-trip" : "One-way"}`
                        : "No schedules match the selected filters."
                    }
                    action={
                      <div className="flex gap-1.5">
                        {(["cheapest", "fastest", "earliest"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSortMode(m)}
                            className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium capitalize ${
                              sortMode === m
                                ? "border-mint/50 bg-primary/20 text-foreground"
                                : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    }
                  />
                  {sortedOffers.length === 0 ? (
                    <EmptyState
                      icon={<Compass className="h-5 w-5" />}
                      title="No flights match these filters"
                      body="Switch route scope to All or clear the airline/aircraft filter to view every scheduled carrier on this corridor."
                      action={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setScope("all");
                            setAirlineFilter("");
                            setAircraftFilter("");
                            setNonStopOnly(false);
                          }}
                        >
                          Reset filters
                        </Button>
                      }
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {sortedOffers.map((offer) => {
                        const isSelected = selectedOfferId === offer.offerId;
                        return (
                          <div
                            key={offer.offerId}
                            className={`p-4 transition-colors sm:px-5 ${
                              isSelected ? "bg-primary/10" : "hover:bg-secondary/30"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[14px] font-semibold text-foreground">{offer.airlineName}</span>
                                  <span className="num text-[12px] font-medium text-mint">{offer.flightNumber}</span>
                                  <span className="text-[11.5px] text-muted-foreground">· {offer.alliance}</span>
                                  <Badge tone={offer.bookingType === "international" ? "gold" : "mint"}>
                                    {offer.bookingType}
                                  </Badge>
                                </div>
                                <p className="text-[12px] text-muted-foreground">
                                  Equipment: <span className="font-medium text-foreground/90">{offer.aircraftModel}</span> ({offer.aircraftCategory})
                                  {offer.wifi && (
                                    <span className="ml-2 inline-flex items-center gap-1 text-mint">
                                      <Wifi className="h-3 w-3" /> Wi-Fi
                                    </span>
                                  )}
                                  {offer.aircraftSpecs?.hasLieFlatBusiness && cabinClass === "business" && (
                                    <span className="ml-2 text-gold">· Lie-flat suite</span>
                                  )}
                                </p>
                              </div>

                              <div className="flex items-center gap-5">
                                <div className="text-center">
                                  <p className="num text-[16px] font-bold text-foreground">{offer.departureTime}</p>
                                  <p className="num text-[11px] text-muted-foreground">
                                    {offer.originIata} · {offer.terminal}
                                  </p>
                                </div>
                                <div className="min-w-[84px] text-center text-[11px] text-muted-foreground">
                                  <p className="num font-medium text-foreground/80">{fmtDuration(offer.durationMinutes)}</p>
                                  <div className="my-1 border-t border-dashed border-border" />
                                  <p>
                                    {offer.stops === 0
                                      ? "Non-stop"
                                      : `1 stop · ${offer.viaAirport}`}
                                  </p>
                                </div>
                                <div className="text-center">
                                  <p className="num text-[16px] font-bold text-foreground">
                                    {offer.arrivalTime}
                                    {offer.nextDayArrival && <span className="ml-1 text-[10px] text-amber-300">+1d</span>}
                                  </p>
                                  <p className="num text-[11px] text-muted-foreground">{offer.destIata}</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-4">
                                <div className="text-right">
                                  <p className="num text-[16px] font-bold text-foreground">
                                    {fmtGcc(offer.totalGcc)} <span className="text-[12px] text-mint">GCC</span>
                                  </p>
                                  <p className="num text-[11.5px] gold">
                                    {fmtMoney(offer.totalLocal, offer.currency)}
                                    {offer.currency !== "USD" ? ` · $${offer.totalUsd.toLocaleString("en-US")}` : ""}
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isSelected ? "default" : "outline"}
                                  className="whitespace-nowrap shrink-0"
                                  onClick={() => handleSelectOffer(offer.offerId)}
                                >
                                  {isSelected ? "Selected" : "Select flight"}
                                </Button>
                              </div>
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11.5px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <Luggage className="h-3.5 w-3.5 text-mint" />
                                {offer.baggageAllowance}
                              </span>
                              <span className="num">Distance: {offer.distanceKm.toLocaleString("en-US")} km</span>
                              <span className="num">Gate {offer.gate} · {offer.seatsLeft} seats remaining</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>

                {/* ── Booking & Seat Selection Drawer ───────────────────── */}
                {selectedOffer && (
                  <Panel>
                    <PanelHeader
                      title={`Checkout · ${selectedOffer.flightNumber}`}
                      subtitle={`${selectedOffer.originIata} → ${selectedOffer.destIata} · ${selectedOffer.aircraftModel}`}
                    />
                    <PanelBody className="space-y-4">
                      {bookingError && <ErrorNote>{bookingError}</ErrorNote>}

                      {/* Interactive Seat Picker */}
                      <div className="rounded-lg border border-border bg-background/50 p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="text-[12px] font-semibold text-foreground">
                            Seat assignment ({cabinClass.replace("_", " ")})
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {passengersForm.map((p, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setActiveSeatPaxIdx(idx)}
                                className={`num rounded px-2 py-0.5 text-[11px] font-medium ${
                                  activeSeatPaxIdx === idx
                                    ? "bg-primary/25 text-mint"
                                    : "bg-secondary text-muted-foreground"
                                }`}
                              >
                                P{idx + 1}: {p.seat}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          {seatRows.map((row) => (
                            <div key={row} className="flex items-center justify-center gap-1.5">
                              {seatCols.map((col, ci) => {
                                const code = `${row}${col}`;
                                const assignedIdx = passengersForm.findIndex((p) => p.seat === code);
                                const isActive = assignedIdx === activeSeatPaxIdx;
                                return (
                                  <div key={code} className={ci === Math.floor(seatCols.length / 2) ? "ml-3" : ""}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPassengersForm((prev) =>
                                          prev.map((p, i) => (i === activeSeatPaxIdx ? { ...p, seat: code } : p)),
                                        )
                                      }
                                      className={`num h-7 w-8 rounded border text-[10.5px] font-semibold transition-colors ${
                                        isActive
                                          ? "border-mint bg-primary/30 text-foreground"
                                          : assignedIdx >= 0
                                            ? "border-gold/50 bg-gold/15 text-gold"
                                            : "border-border bg-card text-muted-foreground hover:border-mint/50 hover:text-foreground"
                                      }`}
                                    >
                                      {code}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Passenger Manifest Inputs */}
                      <div className="space-y-3">
                        {passengersForm.map((pax, idx) => (
                          <div key={idx} className="space-y-2 rounded-lg border border-border p-3">
                            <p className="text-[11.5px] font-semibold uppercase tracking-wider text-mint">
                              Passenger {idx + 1} · Seat {pax.seat}
                            </p>
                            <div>
                              <Label>Full name (as on passport / ID)</Label>
                              <Input
                                value={pax.fullName}
                                onChange={(e) =>
                                  setPassengersForm((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item)),
                                  )
                                }
                                placeholder="Full legal name"
                                className="mt-1"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <Label>Passport / Govt ID</Label>
                                <Input
                                  value={pax.passportOrId}
                                  onChange={(e) =>
                                    setPassengersForm((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, passportOrId: e.target.value } : item,
                                      ),
                                    )
                                  }
                                  placeholder="P1234567"
                                  className="mt-1"
                                />
                              </div>
                              <div>
                                <Label>Nationality</Label>
                                <Input
                                  value={pax.nationality}
                                  onChange={(e) =>
                                    setPassengersForm((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, nationality: e.target.value } : item,
                                      ),
                                    )
                                  }
                                  placeholder="Country"
                                  className="mt-1"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <Label>e-Ticket delivery email</Label>
                          <Input
                            type="email"
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="traveler@example.com"
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label>Contact phone (optional)</Label>
                          <Input
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="+91 98..."
                            className="mt-1"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 border-t border-border pt-3 text-[12.5px]">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Total fare ({paxCount} pax · {tripType.replace("_", " ")})</span>
                          <span className="num font-bold text-foreground">{fmtGcc(selectedOffer.totalGcc)} GCC</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">FX &amp; USD equivalent</span>
                          <span className="num gold">
                            {fmtMoney(selectedOffer.totalLocal, selectedOffer.currency)} (${selectedOffer.totalUsd.toLocaleString("en-US")})
                          </span>
                        </div>
                      </div>

                      {walletBalance < selectedOffer.totalGcc ? (
                        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[12px] text-amber-200">
                          <p>
                            You need <span className="num font-semibold">{fmtGcc(selectedOffer.totalGcc - walletBalance)} GCC</span> more to complete this booking.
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
                          disabled={bookFlight.isPending}
                          onClick={() =>
                            bookFlight.mutate({
                              offerId: selectedOffer.offerId,
                              originIata,
                              destIata,
                              departureDate,
                              returnDate: tripType === "round_trip" ? returnDate : null,
                              tripType,
                              cabinClass,
                              airlineCode: airlineFilter || undefined,
                              aircraftId: aircraftFilter || undefined,
                              scope,
                              currency: activeCurrency,
                              passengers: passengersForm,
                              contactEmail,
                              contactPhone: contactPhone || null,
                            })
                          }
                        >
                          {bookFlight.isPending
                            ? "Issuing IATA e-ticket…"
                            : `Confirm & pay ${fmtGcc(selectedOffer.totalGcc)} GCC`}
                        </Button>
                      )}
                    </PanelBody>
                  </Panel>
                )}
              </div>
            )}
          </>
        )}

        {/* ── World Commercial Aircraft Fleet Explorer ───────────────────── */}
        {tab === "fleet" && (
          <Panel>
            <PanelHeader
              title="Commercial aircraft operating across the platform"
              subtitle="Every widebody, narrowbody, and regional commercial aeroplane supported for global and domestic schedules."
              action={
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "Widebody", "Narrowbody", "Regional"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFleetCategory(cat)}
                      className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium ${
                        fleetCategory === cat
                          ? "border-mint/50 bg-primary/20 text-foreground"
                          : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              }
            />
            <PanelBody className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={fleetQuery}
                  onChange={(e) => setFleetQuery(e.target.value)}
                  placeholder="Filter by aircraft or manufacturer…"
                  className="pl-9"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredFleet.map((ac) => (
                  <div key={ac.id} className="group flex flex-col justify-between overflow-hidden rounded-lg border border-border bg-background/40">
                    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                      <ProductImage
                        kind="aeroplane"
                        alt={`${ac.manufacturer} ${ac.model}`}
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[14px] font-semibold text-foreground">{ac.model}</p>
                          <p className="text-[12px] text-muted-foreground">{ac.manufacturer}</p>
                        </div>
                        <Badge tone={ac.category === "Widebody" ? "gold" : ac.category === "Narrowbody" ? "mint" : "muted"}>
                          {ac.category}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-[11.5px]">
                        <div>
                          <span className="text-muted-foreground">Range</span>
                          <p className="num font-medium text-foreground">{ac.rangeKm.toLocaleString("en-US")} km</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Cruise speed</span>
                          <p className="num font-medium text-foreground">{ac.cruiseKmh} km/h</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Capacity</span>
                          <p className="num font-medium text-foreground">{ac.seatsTypical} seats</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Cabin features</span>
                          <p className="font-medium text-foreground">
                            {[
                              ac.hasFirstClass ? "First" : null,
                              ac.hasLieFlatBusiness ? "Lie-flat Biz" : null,
                              ac.wifi ? "Wi-Fi" : "Regional",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => {
                        setAircraftFilter(ac.id);
                        if (ac.category === "Widebody" && originIata === "DEL" && destIata === "BOM") {
                          setDestIata("LHR");
                        }
                        if (ac.category === "Regional" && originIata === "DEL" && destIata === "LHR") {
                          setDestIata("BOM");
                        }
                        setTab("book");
                      }}
                    >
                      Search flights on this aircraft
                    </Button>
                    </div>
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>
        )}

        {/* ── Consumer My Trips & Boarding Passes ──────────────────────── */}
        {tab === "trips" && (
          <Panel>
            <PanelHeader
              title="Your booked flights & IATA e-tickets"
              subtitle="Check in online, print boarding passes, or request a 90% GCC refund before departure."
            />
            {myBookings.isLoading ? (
              <Loading label="Loading your bookings…" />
            ) : bookings.length === 0 ? (
              <EmptyState
                icon={<Globe2 className="h-5 w-5" />}
                title="No flight bookings yet"
                body="Search international or domestic routes to book your first flight directly with your GCC Wallet."
                action={
                  <Button type="button" size="sm" onClick={() => setTab("book")}>
                    Search flights
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {bookings.map((b) => {
                  const paxList = Array.isArray(b.passengers)
                    ? (b.passengers as { fullName: string; passportOrId: string; nationality: string; seat: string }[])
                    : [];
                  const tone =
                    b.status === "checked_in" || b.status === "completed"
                      ? "mint"
                      : b.status === "confirmed"
                        ? "gold"
                        : "warn";

                  return (
                    <div key={b.id} className="space-y-3 p-4 sm:px-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-mint">PNR {b.pnr}</span>
                            <span className="num text-[12px] text-muted-foreground">e-Ticket {b.eticketNumber}</span>
                            <Badge tone={tone}>{b.status.replace("_", " ")}</Badge>
                            <Badge tone="muted">{b.bookingType}</Badge>
                          </div>
                          <p className="text-[15px] font-semibold text-foreground">
                            {b.originCity} ({b.originIata}) → {b.destCity} ({b.destIata})
                          </p>
                          <p className="text-[12.5px] text-muted-foreground">
                            {b.airlineName} {b.flightNumber} · {b.aircraftModel} · Departs{" "}
                            <span className="num text-foreground">{b.departureDate} {b.departureTime}</span> · Terminal{" "}
                            <span className="num">{b.terminal}</span> Gate <span className="num">{b.gate}</span>
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="num text-[16px] font-bold text-foreground">
                            {fmtGcc(Number(b.totalGcc))} <span className="text-[12px] text-mint">GCC</span>
                          </p>
                          <p className="num text-[11.5px] text-muted-foreground">
                            {b.currency} {fmtGcc(Number(b.totalLocal))} · {fmtUsd(Number(b.totalGcc))}
                          </p>
                          {Number(b.refundedGcc) > 0 && (
                            <p className="num text-[11.5px] text-amber-300">
                              Refunded: {fmtGcc(Number(b.refundedGcc))} GCC
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/40 px-3 py-2 text-[12px]">
                        <Users className="h-3.5 w-3.5 shrink-0 text-mint" />
                        {paxList.map((p, idx) => (
                          <span key={idx} className="text-foreground/90">
                            {p.fullName} (<span className="num text-mint">Seat {p.seat}</span>)
                            {idx < paxList.length - 1 ? " · " : ""}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          onClick={() =>
                            void printFlightTicket({
                              pnr: b.pnr,
                              eticketNumber: b.eticketNumber,
                              bookingType: b.bookingType,
                              tripType: b.tripType,
                              airlineCode: b.airlineCode,
                              airlineName: b.airlineName,
                              flightNumber: b.flightNumber,
                              aircraftModel: b.aircraftModel,
                              originIata: b.originIata,
                              originCity: b.originCity,
                              originCountry: b.originCountry,
                              destIata: b.destIata,
                              destCity: b.destCity,
                              destCountry: b.destCountry,
                              departureDate: b.departureDate,
                              returnDate: b.returnDate,
                              departureTime: b.departureTime,
                              arrivalTime: b.arrivalTime,
                              nextDayArrival: b.nextDayArrival,
                              durationLabel: fmtDuration(b.durationMinutes),
                              distanceKm: b.distanceKm,
                              stops: b.stops,
                              viaAirport: b.viaAirport,
                              terminal: b.terminal,
                              gate: b.gate,
                              cabinClass: b.cabinClass,
                              baggageAllowance: b.baggageAllowance,
                              passengers: paxList,
                              currency: b.currency,
                              totalGcc: fmtGcc(Number(b.totalGcc)),
                              totalUsd: fmtUsd(Number(b.totalGcc)),
                              totalLocal: fmtGcc(Number(b.totalLocal)),
                              status: b.status,
                            })
                          }
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          Print IATA e-ticket &amp; boarding pass
                        </Button>

                        {b.status === "confirmed" && (
                          <Button
                            type="button"
                            size="sm"
                            className="whitespace-nowrap shrink-0"
                            disabled={checkIn.isPending}
                            onClick={() => checkIn.mutate({ bookingId: b.id })}
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            Online check-in
                          </Button>
                        )}

                        {(b.status === "confirmed" || b.status === "checked_in") &&
                          (cancelConfirmId === b.id ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={cancelBooking.isPending}
                                onClick={() => cancelBooking.mutate({ bookingId: b.id })}
                              >
                                Confirm 90% refund ({fmtGcc(Number(b.totalGcc) * 0.9)} GCC)
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCancelConfirmId(null)}
                              >
                                Keep flight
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
                              Cancel booking
                            </Button>
                          ))}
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
