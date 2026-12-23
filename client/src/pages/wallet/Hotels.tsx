import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  Coins,
  Globe2,
  KeyRound,
  MapPin,
  Printer,
  Search,
  Star,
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
import { printHotelVoucher } from "@/lib/print";
import {
  computeNights,
  type BoardBasis,
  type PropertyCategory,
  type RoomCategory,
} from "@shared/hospitality";
import { COUNTRY_BY_CODE, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "stays" | "chains" | "bookings";

const PRIORITY_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "SGD", "AUD", "CAD", "CHF"];

function addDaysIso(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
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

export default function Hotels() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const overview = trpc.wallet.overview.useQuery();
  const catalog = trpc.hotels.catalog.useQuery();
  const myBookings = trpc.hotels.myBookings.useQuery();

  const [tab, setTab] = useState<ViewTab>("stays");
  const [checkInDate, setCheckInDate] = useState(() => addDaysIso(1));
  const [checkOutDate, setCheckOutDate] = useState(() => addDaysIso(3));
  const [roomsCount, setRoomsCount] = useState(1);
  const [guestsCount, setGuestsCount] = useState(2);
  const [roomCategory, setRoomCategory] = useState<RoomCategory>("standard");
  const [boardBasis, setBoardBasis] = useState<BoardBasis>("breakfast");
  const [scope, setScope] = useState<"all" | "domestic" | "international">("all");
  const [propertyType, setPropertyType] = useState<PropertyCategory | "all">("all");
  const [countryFilter, setCountryFilter] = useState("");
  const [chainFilter, setChainFilter] = useState("");
  const [minStars, setMinStars] = useState<number | undefined>(undefined);
  const [freeParkingOnly, setFreeParkingOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [chainSearch, setChainSearch] = useState("");

  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [leadGuestName, setLeadGuestName] = useState("");
  const [guestIdDoc, setGuestIdDoc] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [specialRequest, setSpecialRequest] = useState("");
  const [bookError, setBookError] = useState<string | null>(null);
  const [confirmedStay, setConfirmedStay] = useState<{
    confirmationCode: string;
    pinCode: string;
    propertyName: string;
  } | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!leadGuestName && overview.data?.profile?.fullName) {
      setLeadGuestName(overview.data.profile.fullName);
    }
    if (!contactEmail && user?.email) {
      setContactEmail(user.email);
    }
  }, [overview.data, user?.email, leadGuestName, contactEmail]);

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

  const validNights = computeNights(checkInDate, checkOutDate);

  const searchQuery = trpc.hotels.search.useQuery(
    {
      checkInDate,
      checkOutDate,
      roomCategory,
      boardBasis,
      roomsCount,
      guestsCount,
      scope,
      propertyType,
      countryCode: countryFilter || undefined,
      chainCode: chainFilter || undefined,
      minStars,
      freeParkingOnly,
      query: searchText.trim() || undefined,
      currency: activeCurrency,
    },
    { enabled: validNights > 0 },
  );

  const bookMutation = trpc.hotels.book.useMutation({
    onSuccess: (row) => {
      setBookError(null);
      setConfirmedStay({
        confirmationCode: row.confirmationCode,
        pinCode: row.pinCode,
        propertyName: `${row.propertyName} (${row.city}, ${row.countryCode})`,
      });
      setSelectedPropertyId(null);
      setSpecialRequest("");
      utils.hotels.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setBookError(e.message),
  });

  const checkInMutation = trpc.hotels.checkIn.useMutation({
    onSuccess: () => {
      utils.hotels.myBookings.invalidate();
    },
  });

  const cancelMutation = trpc.hotels.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.hotels.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const countryList = useMemo(() => {
    const props = catalog.data?.properties ?? [];
    const seen = new Map<string, string>();
    for (const p of props) {
      if (!seen.has(p.countryCode)) seen.set(p.countryCode, p.countryName);
    }
    return Array.from(seen.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog.data]);

  const quotes = searchQuery.data?.quotes ?? [];
  const selectedProperty = useMemo(
    () => quotes.find((q) => q.propertyId === selectedPropertyId) ?? null,
    [quotes, selectedPropertyId],
  );

  const filteredChains = useMemo(() => {
    const chains = catalog.data?.chains ?? [];
    const q = chainSearch.trim().toLowerCase();
    if (!q) return chains;
    return chains.filter((c) => `${c.name} ${c.code} ${c.segment} ${c.hqCountry}`.toLowerCase().includes(q));
  }, [catalog.data, chainSearch]);

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const bookings = myBookings.data ?? [];

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading global hotels, highway motels, and multi-currency rates…" />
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

  const chainsCount = catalog.data?.chains.length ?? 24;
  const propertiesCount = catalog.data?.properties.length ?? 39;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global hospitality & highway motels"
          title="International & domestic hotels, motels & stays"
          description={`Reserve hotels, highway motels, resorts, serviced apartments, hostels, and heritage inns worldwide across ${chainsCount} global hospitality groups with instant GCC Wallet settlement, live FX pricing, and digital check-in vouchers.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={tab === "stays" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("stays")}
              >
                <BedDouble className="mr-1.5 h-3.5 w-3.5" />
                Search &amp; book stays
              </Button>
              <Button
                type="button"
                variant={tab === "chains" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("chains")}
              >
                <Building2 className="mr-1.5 h-3.5 w-3.5" />
                Global chains ({chainsCount})
              </Button>
              <Button
                type="button"
                variant={tab === "bookings" ? "default" : "outline"}
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setTab("bookings")}
              >
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                My stays ({bookings.length})
              </Button>
            </div>
          }
        />

        <ProductHeroBanner
          kind="hotel"
          eyebrow="Global hospitality showcase"
          title="Five-star hotels, resorts & highway motels"
          description="Compare stays across 24 international chains and 39+ destinations with live FX pricing, instant GCC debit, and printable check-in vouchers."
        />

        {/* ── GCC Hospitality Wallet Settlement Strip ────────────────────── */}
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
                  Home country / FX valuation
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
              <Label htmlFor="hotel-fx-select" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                Display currency
              </Label>
              <select
                id="hotel-fx-select"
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

        {confirmedStay && (
          <Panel className="border-mint/50 bg-primary/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                <div>
                  <p className="text-[14px] font-semibold text-foreground">
                    Reservation confirmed — {confirmedStay.propertyName}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    Reference <span className="num font-semibold text-mint">{confirmedStay.confirmationCode}</span> ·
                    Digital Check-In Key PIN{" "}
                    <span className="num font-semibold text-gold">{confirmedStay.pinCode}</span>. Your printable QR
                    voucher is ready in My stays.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => {
                  setConfirmedStay(null);
                  setTab("bookings");
                }}
              >
                Open My stays
              </Button>
            </PanelBody>
          </Panel>
        )}

        {tab === "stays" && (
          <div className="space-y-6">
            {/* ── Hospitality Search Console ──────────────────────────── */}
            <Panel>
              <PanelHeader
                title="Search domestic & international accommodations"
                subtitle={`${propertiesCount} flagship city hotels, highway motels, beachfront resorts, extended-stay apartments, and pods across 6 continents.`}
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
                    <Label htmlFor="hotel-checkin" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Check-in date
                    </Label>
                    <Input
                      id="hotel-checkin"
                      type="date"
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-checkout" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Check-out date ({validNights > 0 ? `${validNights} night${validNights > 1 ? "s" : ""}` : "invalid"})
                    </Label>
                    <Input
                      id="hotel-checkout"
                      type="date"
                      value={checkOutDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-rooms" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Rooms
                    </Label>
                    <select
                      id="hotel-rooms"
                      value={roomsCount}
                      onChange={(e) => setRoomsCount(Number(e.target.value))}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} Room{n > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-guests" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Guests
                    </Label>
                    <select
                      id="hotel-guests"
                      value={guestsCount}
                      onChange={(e) => setGuestsCount(Number(e.target.value))}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} Guest{n > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-type" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Property category
                    </Label>
                    <select
                      id="hotel-type"
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value as PropertyCategory | "all")}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      <option value="all">All hotels, motels &amp; stays</option>
                      {(catalog.data?.propertyTypes ?? []).map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-room-tier" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Room tier
                    </Label>
                    <select
                      id="hotel-room-tier"
                      value={roomCategory}
                      onChange={(e) => setRoomCategory(e.target.value as RoomCategory)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {(catalog.data?.roomTypes ?? []).map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-board" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Meal &amp; board plan
                    </Label>
                    <select
                      id="hotel-board"
                      value={boardBasis}
                      onChange={(e) => setBoardBasis(e.target.value as BoardBasis)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      {(catalog.data?.boardOptions ?? []).map((b) => (
                        <option key={b.value} value={b.value}>
                          {b.label} {b.addUsdPerNight > 0 ? `(+$${b.addUsdPerNight}/night)` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-country" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Country / destination
                    </Label>
                    <select
                      id="hotel-country"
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
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-chain" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Hospitality chain
                    </Label>
                    <select
                      id="hotel-chain"
                      value={chainFilter}
                      onChange={(e) => setChainFilter(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      <option value="">All chains &amp; independent</option>
                      {(catalog.data?.chains ?? []).map((ch) => (
                        <option key={ch.code} value={ch.code}>
                          {ch.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="hotel-stars" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Minimum rating
                    </Label>
                    <select
                      id="hotel-stars"
                      value={minStars ?? ""}
                      onChange={(e) => setMinStars(e.target.value ? Number(e.target.value) : undefined)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px] text-foreground"
                    >
                      <option value="">Any star rating</option>
                      <option value="3">3★ &amp; above</option>
                      <option value="4">4★ &amp; above</option>
                      <option value="5">5★ Luxury / Resorts</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 lg:col-span-2">
                    <Label htmlFor="hotel-search" className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      City, highway corridor, or property name
                    </Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="hotel-search"
                          value={searchText}
                          onChange={(e) => setSearchText(e.target.value)}
                          placeholder="Dubai, Delhi, Motel 6, Route 66, airport, highway…"
                          className="pl-9"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setFreeParkingOnly((prev) => !prev)}
                        className={`h-9 whitespace-nowrap shrink-0 rounded-md border px-3 text-[12px] font-medium ${
                          freeParkingOnly
                            ? "border-mint/50 bg-primary/20 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Free parking only
                      </button>
                    </div>
                  </div>
                </div>

                {validNights <= 0 && (
                  <ErrorNote>Check-out date must be at least 1 night after check-in (max 60 nights).</ErrorNote>
                )}
                {searchQuery.error && <ErrorNote>{searchQuery.error.message}</ErrorNote>}
              </PanelBody>
            </Panel>

            {/* ── Results & Checkout Grid ───────────────────────────────── */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className={selectedProperty ? "space-y-3 lg:col-span-7" : "space-y-3 lg:col-span-12"}>
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-medium text-muted-foreground">
                    Showing <span className="num text-foreground">{quotes.length}</span> available stays ·{" "}
                    <span className="num">
                      {validNights} night{validNights !== 1 ? "s" : ""}, {roomsCount} room{roomsCount !== 1 ? "s" : ""}
                    </span>
                  </p>
                </div>

                {searchQuery.isLoading ? (
                  <Loading label="Calculating multi-currency hospitality tariffs…" />
                ) : quotes.length === 0 ? (
                  <EmptyState
                    icon={<BedDouble className="h-5 w-5" />}
                    title="No matching hotels or motels found"
                    body="Widen your search city, switch property category back to All, or adjust check-in and check-out dates."
                  />
                ) : (
                  <div className="divide-y divide-border rounded-lg border border-border bg-card">
                    {quotes.map((prop) => {
                      const isSelected = selectedPropertyId === prop.propertyId;
                      return (
                        <div
                          key={prop.propertyId}
                          className={`group flex flex-wrap items-center justify-between gap-4 p-4 transition-colors ${
                            isSelected ? "bg-primary/10" : "hover:bg-secondary/30"
                          }`}
                        >
                          <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                            <ProductImage
                              kind="hotel"
                              alt={`${prop.propertyName} in ${prop.city}`}
                              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[15px] font-semibold text-foreground">
                                {prop.propertyName}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[12px] text-amber-300">
                                <Star className="h-3.5 w-3.5 fill-amber-300" />
                                <span className="num">{prop.stars}</span>
                              </span>
                              <Badge tone={prop.bookingScope === "domestic" ? "mint" : "gold"}>
                                {prop.bookingScope}
                              </Badge>
                              <Badge tone="muted">{prop.propertyType.replace("_", " ")}</Badge>
                            </div>

                            <p className="text-[12.5px] text-muted-foreground">
                              {prop.chainName} · <MapPin className="mr-0.5 inline h-3 w-3" />
                              {prop.districtOrHighway}, {prop.city}, {prop.countryName} ({prop.countryCode})
                            </p>

                            <p className="text-[12px] text-muted-foreground">
                              <span className="text-foreground/90">{prop.roomLabel}</span> ({prop.bedConfig}) ·{" "}
                              {prop.boardLabel} · Check-in {prop.checkInPolicy} / Out {prop.checkOutPolicy}
                            </p>

                            <p className="text-[11.5px] text-muted-foreground">
                              {[
                                prop.freeParking ? "Free parking" : null,
                                prop.wifi ? "Wi-Fi" : null,
                                prop.evCharger ? "EV charging" : null,
                                prop.airportShuttle ? "Airport shuttle" : null,
                                prop.petFriendly ? "Pet friendly" : null,
                                ...prop.amenities,
                              ]
                                .filter(Boolean)
                                .slice(0, 6)
                                .join(" · ")}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-4">
                            <div className="text-right">
                              <p className="num text-[17px] font-bold text-foreground">
                                {fmtGcc(prop.totalGcc)} <span className="text-[12.5px] text-mint">GCC</span>
                              </p>
                              <p className="num text-[12px] text-muted-foreground">
                                {fmtMoney(prop.totalLocal, prop.currency)} ·{" "}
                                {fmtMoney(prop.localPerNightPerRoom, prop.currency)}/night
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              className="whitespace-nowrap shrink-0"
                              onClick={() => {
                                setBookError(null);
                                setSelectedPropertyId(isSelected ? null : prop.propertyId);
                              }}
                            >
                              {isSelected ? "Selected" : "Select stay"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Instant GCC Hospitality Checkout Drawer ─────────────── */}
              {selectedProperty && (
                <div className="lg:col-span-5">
                  <Panel className="sticky top-20 border-mint/40">
                    <PanelHeader
                      title="Guest checkout & GCC wallet settlement"
                      subtitle={`${selectedProperty.propertyName} · ${selectedProperty.city}, ${selectedProperty.countryCode}`}
                    />
                    <PanelBody className="space-y-4">
                      {bookError && <ErrorNote>{bookError}</ErrorNote>}

                      <div className="rounded-lg border border-border bg-background/60 p-3 text-[12.5px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Stay dates</span>
                          <span className="num font-medium text-foreground">
                            {checkInDate} → {checkOutDate} ({selectedProperty.nights}N)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Allocation</span>
                          <span className="num text-foreground">
                            {selectedProperty.roomsCount} room(s) · {selectedProperty.guestsCount} guest(s)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Room &amp; board</span>
                          <span className="text-foreground text-right">
                            {selectedProperty.roomLabel} · {selectedProperty.boardLabel}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-border pt-1.5 mt-1.5">
                          <span className="font-semibold text-foreground">Total GCC debit</span>
                          <span className="num font-bold text-mint">
                            {fmtGcc(selectedProperty.totalGcc)} GCC (
                            {fmtMoney(selectedProperty.totalLocal, selectedProperty.currency)})
                          </span>
                        </div>
                      </div>

                      <form
                        className="space-y-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          setBookError(null);
                          bookMutation.mutate({
                            propertyId: selectedProperty.propertyId,
                            checkInDate,
                            checkOutDate,
                            roomCategory: selectedProperty.roomCategory,
                            boardBasis: selectedProperty.boardBasis,
                            roomsCount: selectedProperty.roomsCount,
                            guestsCount: selectedProperty.guestsCount,
                            leadGuestName,
                            guestIdDoc,
                            contactEmail,
                            specialRequest: specialRequest.trim() || null,
                            currency: activeCurrency,
                          });
                        }}
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="guest-name">Lead guest full name</Label>
                          <Input
                            id="guest-name"
                            value={leadGuestName}
                            onChange={(e) => setLeadGuestName(e.target.value)}
                            placeholder="As printed on passport or national ID"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="guest-doc">Passport / Government Photo ID</Label>
                          <Input
                            id="guest-doc"
                            value={guestIdDoc}
                            onChange={(e) => setGuestIdDoc(e.target.value)}
                            placeholder="Passport, Driver Licence, or National ID"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="guest-email">Confirmation email</Label>
                          <Input
                            id="guest-email"
                            type="email"
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="guest@example.com"
                            required
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="guest-note">Reception / parking / arrival request (optional)</Label>
                          <Input
                            id="guest-note"
                            value={specialRequest}
                            onChange={(e) => setSpecialRequest(e.target.value)}
                            placeholder="Late highway arrival, EV charger bay, high floor…"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <Button
                            type="submit"
                            className="flex-1 whitespace-nowrap"
                            disabled={bookMutation.isPending}
                          >
                            {bookMutation.isPending
                              ? "Settling GCC…"
                              : `Confirm & pay ${fmtGcc(selectedProperty.totalGcc)} GCC`}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setSelectedPropertyId(null)}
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

        {tab === "chains" && (
          <Panel>
            <PanelHeader
              title="Connected international & domestic hospitality networks"
              subtitle="Click any hotel chain or motel group to filter available properties worldwide."
              action={
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={chainSearch}
                    onChange={(e) => setChainSearch(e.target.value)}
                    placeholder="Filter hospitality groups…"
                    className="pl-9"
                  />
                </div>
              }
            />
            <PanelBody>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredChains.map((ch) => (
                  <button
                    key={ch.code}
                    type="button"
                    onClick={() => {
                      setChainFilter(ch.code);
                      setTab("stays");
                    }}
                    className="rounded-lg border border-border bg-background/50 p-4 text-left transition-colors hover:border-mint/50 hover:bg-secondary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="num rounded border border-border px-2 py-0.5 text-[11px] font-bold text-mint">
                        {ch.code}
                      </span>
                      <Badge tone="muted">{ch.segment}</Badge>
                    </div>
                    <p className="mt-2.5 text-[14.5px] font-semibold text-foreground">{ch.name}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      HQ: {ch.hqCountry} ·{" "}
                      <span className="num">{ch.propertiesGlobal.toLocaleString("en-US")}+</span> global properties
                    </p>
                  </button>
                ))}
              </div>
            </PanelBody>
          </Panel>
        )}

        {tab === "bookings" && (
          <Panel>
            <PanelHeader
              title="My hotel & motel reservations"
              subtitle="Access digital door PINs, perform online check-in, print QR hospitality vouchers, or self-cancel for a 90% GCC refund."
            />
            <PanelBody>
              {myBookings.isLoading ? (
                <Loading label="Loading your stays…" />
              ) : bookings.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title="No hospitality reservations yet"
                  body="Search city hotels, roadside highway motels, or resorts worldwide and pay seamlessly from your GCC wallet."
                  action={
                    <Button type="button" size="sm" onClick={() => setTab("stays")}>
                      Browse hotels &amp; motels
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {bookings.map((b) => {
                    const tone =
                      b.status === "checked_in" || b.status === "completed"
                        ? "mint"
                        : b.status === "confirmed"
                          ? "gold"
                          : "warn";

                    return (
                      <div key={b.id} className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num text-[14px] font-bold text-mint">{b.confirmationCode}</span>
                              <span className="num text-[12.5px] font-semibold text-gold">
                                Key PIN {b.pinCode}
                              </span>
                              <Badge tone={tone}>{b.status.replace("_", " ")}</Badge>
                              <Badge tone="muted">{b.bookingScope}</Badge>
                            </div>
                            <p className="text-[15px] font-semibold text-foreground">
                              {b.propertyName} ({b.stars}★) — {b.city}, {b.countryName}
                            </p>
                            <p className="text-[12.5px] text-muted-foreground">
                              {b.chainName} · <span className="num text-foreground/90">{b.checkInDate}</span> to{" "}
                              <span className="num text-foreground/90">{b.checkOutDate}</span> ({b.nights}N ·{" "}
                              {b.roomsCount}R · {b.guestsCount}G)
                            </p>
                            <p className="text-[12px] text-muted-foreground">
                              Guest: <span className="text-foreground/90">{b.leadGuestName}</span> ({b.guestIdDoc}) ·{" "}
                              {b.roomLabel} · {b.boardLabel} · Assigned:{" "}
                              <span className="num font-medium text-foreground">{b.roomNumber || "At desk"}</span>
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
                              void printHotelVoucher({
                                confirmationCode: b.confirmationCode,
                                pinCode: b.pinCode,
                                bookingScope: b.bookingScope,
                                chainName: b.chainName,
                                propertyName: b.propertyName,
                                propertyType: b.propertyType,
                                stars: b.stars,
                                city: b.city,
                                countryCode: b.countryCode,
                                countryName: b.countryName,
                                checkInDate: b.checkInDate,
                                checkOutDate: b.checkOutDate,
                                nights: b.nights,
                                roomsCount: b.roomsCount,
                                guestsCount: b.guestsCount,
                                roomLabel: b.roomLabel,
                                boardLabel: b.boardLabel,
                                leadGuestName: b.leadGuestName,
                                guestIdDoc: b.guestIdDoc,
                                roomNumber: b.roomNumber,
                                specialRequest: b.specialRequest,
                                currency: b.currency,
                                totalGcc: fmtGcc(Number(b.totalGcc)),
                                totalUsd: fmtUsd(Number(b.totalGcc)),
                                totalLocal: fmtGcc(Number(b.totalLocal)),
                                status: b.status,
                              })
                            }
                          >
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            Print QR confirmation voucher
                          </Button>

                          {b.status === "confirmed" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="whitespace-nowrap shrink-0"
                              disabled={checkInMutation.isPending}
                              onClick={() => checkInMutation.mutate({ bookingId: b.id })}
                            >
                              <Globe2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                              Complete online check-in
                            </Button>
                          )}

                          {(b.status === "confirmed" || b.status === "checked_in") && (
                            <>
                              {cancelConfirmId === b.id ? (
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    disabled={cancelMutation.isPending}
                                    onClick={() => cancelMutation.mutate({ bookingId: b.id })}
                                  >
                                    Confirm 90% refund ({fmtGcc(Number(b.totalGcc) * 0.9)} GCC)
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setCancelConfirmId(null)}
                                  >
                                    Keep stay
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
                                  Cancel stay (90% GCC refund)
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
            </PanelBody>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
