import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  CheckCircle2,
  Clapperboard,
  Clock,
  Coins,
  Film,
  Globe2,
  MapPin,
  Minus,
  Plus,
  Popcorn,
  Printer,
  Search,
  Sparkles,
  Ticket,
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
import { printCinemaTicket, type CinemaSnackItem } from "@/lib/print";
import {
  AUDITORIUM_ROWS,
  CINEMA_FORMAT_BY_ID,
  SEATS_PER_ROW,
  SEAT_TIER_BY_ID,
  getSeatTierForCode,
  seatPriceForTheaterUsd,
  snackPriceForTheaterUsd,
  type CinemaFormatId,
  type CinemaTheater,
} from "@shared/cinemas";
import { COUNTRIES, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "book" | "theaters" | "tickets";

const REGION_FILTERS = [
  "All",
  "Africa",
  "Asia",
  "Europe",
  "North America",
  "South America",
  "Oceania",
] as const;

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits:
        currency === "JPY" || currency === "KRW" || currency === "IDR" || currency === "VND" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${fmtGcc(amount)} ${currency}`;
  }
}

function parseSeats(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

function parseSnacks(raw: string): CinemaSnackItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        portionLabel: String(r.portionLabel ?? ""),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function statusBadgeTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "checked_in") return "mint";
  if (status === "cancelled") return "warn";
  return "gold";
}

export default function Cinemas() {
  const utils = trpc.useUtils();
  const catalog = trpc.cinemas.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myBookings = trpc.cinemas.myBookings.useQuery();

  const [tab, setTab] = useState<ViewTab>("book");
  const [selectedTheaterId, setSelectedTheaterId] = useState<string>("");
  const [selectedMovieId, setSelectedMovieId] = useState<string>("");
  const [selectedFormatId, setSelectedFormatId] = useState<CinemaFormatId>("2d");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("English");
  const [showDate, setShowDate] = useState<string>(todayIso());
  const [showtime, setShowtime] = useState<string>("18:30");
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [snackCart, setSnackCart] = useState<Record<string, number>>({});

  // Theater directory filters
  const [theaterQuery, setTheaterQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState("All");
  const [countryFilter, setCountryFilter] = useState("");
  const [chainFilter, setChainFilter] = useState("ALL");

  // Booking feedback
  const [formError, setFormError] = useState<string | null>(null);
  const [lastBooking, setLastBooking] = useState<{
    bookingRef: string;
    entryCode: string;
    movieTitle: string;
    theaterName: string;
    city: string;
    countryName: string;
    showDate: string;
    showtime: string;
    seats: string[];
    totalGcc: number;
    totalUsd: number;
  } | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  const theaters = catalog.data?.theaters ?? [];
  const movies = catalog.data?.movies ?? [];
  const snacks = catalog.data?.snacks ?? [];
  const chains = catalog.data?.chains ?? [];
  const showtimes = catalog.data?.showtimes ?? [];
  const seatTiers = catalog.data?.seatTiers ?? [];
  const coinUsd = Number(catalog.data?.coinUsd ?? 2.5);
  const walletBal = Number(overview.data?.wallet?.balance ?? 0);

  // Auto-select home-country theater & top movie once loaded.
  useEffect(() => {
    if (!selectedTheaterId && theaters.length > 0) {
      const userCc = catalog.data?.userCountryCode || "IN";
      const homeTheater =
        theaters.find((t) => t.countryCode === userCc) ??
        theaters.find((t) => t.chainCode === "CNPL") ??
        theaters[0];
      setSelectedTheaterId(homeTheater.theaterId);
    }
  }, [catalog.data?.userCountryCode, theaters, selectedTheaterId]);

  useEffect(() => {
    if (!selectedMovieId && movies.length > 0) {
      setSelectedMovieId(movies[0].movieId);
      setSelectedLanguage(movies[0].languages[0] ?? "English");
    }
  }, [movies, selectedMovieId]);

  const activeTheater: CinemaTheater | undefined = useMemo(
    () => theaters.find((t) => t.theaterId === selectedTheaterId) ?? theaters[0],
    [theaters, selectedTheaterId],
  );

  const activeMovie = useMemo(
    () => movies.find((m) => m.movieId === selectedMovieId) ?? movies[0],
    [movies, selectedMovieId],
  );

  // Available formats supported by both the selected theater & movie.
  const availableFormats = useMemo(() => {
    const all = catalog.data?.formats ?? [];
    if (!activeTheater || !activeMovie) return all;
    const both = all.filter(
      (f) => activeTheater.formats.includes(f.id) && activeMovie.formats.includes(f.id),
    );
    return both.length > 0 ? both : all.filter((f) => activeTheater.formats.includes(f.id));
  }, [catalog.data?.formats, activeTheater, activeMovie]);

  useEffect(() => {
    if (availableFormats.length > 0 && !availableFormats.some((f) => f.id === selectedFormatId)) {
      setSelectedFormatId(availableFormats[0].id);
    }
  }, [availableFormats, selectedFormatId]);

  useEffect(() => {
    if (activeMovie && !activeMovie.languages.includes(selectedLanguage)) {
      setSelectedLanguage(activeMovie.languages[0] ?? "English");
    }
  }, [activeMovie, selectedLanguage]);

  // Clear selected seats when showtime/date/theater/movie changes so user never clashes.
  useEffect(() => {
    setSelectedSeats([]);
  }, [selectedTheaterId, selectedMovieId, showDate, showtime]);

  const occupiedQuery = trpc.cinemas.occupiedSeats.useQuery(
    {
      theaterId: activeTheater?.theaterId ?? "",
      movieId: activeMovie?.movieId ?? "",
      showDate,
      showtime,
    },
    {
      enabled: Boolean(activeTheater?.theaterId && activeMovie?.movieId && showDate && showtime),
    },
  );

  const occupiedSet = useMemo(() => new Set(occupiedQuery.data ?? []), [occupiedQuery.data]);

  const snackLines = useMemo(
    () =>
      Object.entries(snackCart)
        .filter(([, qty]) => qty > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [snackCart],
  );

  const quoteQuery = trpc.cinemas.quote.useQuery(
    {
      theaterId: activeTheater?.theaterId ?? "",
      movieId: activeMovie?.movieId ?? "",
      formatId: selectedFormatId,
      seats: selectedSeats,
      snacks: snackLines,
      currency: activeTheater?.currency ?? "USD",
    },
    {
      enabled: Boolean(activeTheater?.theaterId && activeMovie?.movieId && selectedSeats.length > 0),
    },
  );

  const localTotals = useMemo(() => {
    if (!activeTheater || selectedSeats.length === 0) {
      return {
        ticketSubtotalUsd: 0,
        snacksSubtotalUsd: 0,
        bookingFeeUsd: 0,
        taxUsd: 0,
        totalUsd: 0,
        totalGcc: 0,
      };
    }
    let ticketSubtotalUsd = 0;
    let hasVip = selectedFormatId === "vip_lounge";
    for (const code of selectedSeats) {
      if (getSeatTierForCode(code) === "vip") hasVip = true;
      ticketSubtotalUsd += seatPriceForTheaterUsd(activeTheater, selectedFormatId, code);
    }
    let snacksSubtotalUsd = 0;
    for (const { sku, quantity } of snackLines) {
      const snk = snacks.find((s) => s.sku === sku);
      if (!snk) continue;
      snacksSubtotalUsd += snackPriceForTheaterUsd(snk, activeTheater) * quantity;
    }
    const bookingFeeUsd =
      hasVip || selectedSeats.length >= 4
        ? 0
        : Math.round(0.85 * activeTheater.priceMultiplier * selectedSeats.length * 100) / 100;
    const taxUsd = Math.round(((ticketSubtotalUsd + snacksSubtotalUsd) * activeTheater.taxPct) / 100 * 100) / 100;
    const totalUsd = Math.round((ticketSubtotalUsd + snacksSubtotalUsd + bookingFeeUsd + taxUsd) * 100) / 100;
    const totalGcc = Math.round((totalUsd / (coinUsd || 2.5)) * 10000) / 10000;
    return {
      ticketSubtotalUsd,
      snacksSubtotalUsd,
      bookingFeeUsd,
      taxUsd,
      totalUsd,
      totalGcc,
    };
  }, [activeTheater, selectedSeats, selectedFormatId, snackLines, snacks, coinUsd]);

  const displayQuote = selectedSeats.length > 0 ? quoteQuery.data : null;
  const effectiveGcc = displayQuote ? Number(displayQuote.totalGcc) : localTotals.totalGcc;
  const effectiveUsd = displayQuote ? Number(displayQuote.totalUsd) : localTotals.totalUsd;

  const bookMutation = trpc.cinemas.book.useMutation({
    onSuccess: (booking) => {
      setFormError(null);
      setLastBooking({
        bookingRef: booking.bookingRef,
        entryCode: booking.entryCode,
        movieTitle: booking.movieTitle,
        theaterName: booking.theaterName,
        city: booking.city,
        countryName: booking.countryName,
        showDate: booking.showDate,
        showtime: booking.showtime,
        seats: parseSeats(booking.seatsJson),
        totalGcc: Number(booking.totalGcc),
        totalUsd: Number(booking.totalUsd),
      });
      setSelectedSeats([]);
      setSnackCart({});
      utils.cinemas.myBookings.invalidate();
      utils.cinemas.occupiedSeats.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setFormError(e.message),
  });

  const checkInMutation = trpc.cinemas.checkIn.useMutation({
    onSuccess: () => {
      utils.cinemas.myBookings.invalidate();
    },
    onError: (e) => setFormError(e.message),
  });

  const cancelMutation = trpc.cinemas.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.cinemas.myBookings.invalidate();
      utils.cinemas.occupiedSeats.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setFormError(e.message),
  });

  function toggleSeat(code: string) {
    if (occupiedSet.has(code)) return;
    setFormError(null);
    setSelectedSeats((prev) => {
      if (prev.includes(code)) return prev.filter((x) => x !== code);
      if (prev.length >= 10) {
        setFormError("You can select up to 10 seats per booking.");
        return prev;
      }
      return [...prev, code].sort();
    });
  }

  function adjustSnack(sku: string, delta: number) {
    setSnackCart((prev) => {
      const next = Math.max(0, Math.min(20, (prev[sku] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[sku];
        return copy;
      }
      return { ...prev, [sku]: next };
    });
  }

  function handleBook() {
    if (!activeTheater || !activeMovie) return;
    if (selectedSeats.length === 0) {
      setFormError("Please select at least one seat on the auditorium map.");
      return;
    }
    setFormError(null);
    bookMutation.mutate({
      theaterId: activeTheater.theaterId,
      movieId: activeMovie.movieId,
      language: selectedLanguage,
      formatId: selectedFormatId,
      showDate,
      showtime,
      seats: selectedSeats,
      snacks: snackLines,
      currency: activeTheater.currency,
    });
  }

  function printBooking(b: NonNullable<typeof myBookings.data>[number]) {
    printCinemaTicket({
      bookingRef: b.bookingRef,
      entryCode: b.entryCode,
      chainName: b.chainName,
      theaterName: b.theaterName,
      city: b.city,
      countryCode: b.countryCode,
      countryName: b.countryName,
      movieTitle: b.movieTitle,
      movieRating: b.movieRating,
      language: b.language,
      formatLabel: b.formatLabel,
      showDate: b.showDate,
      showtime: b.showtime,
      screenName: b.screenName,
      seats: parseSeats(b.seatsJson),
      snacks: parseSnacks(b.snacksJson),
      ticketSubtotalUsd: fmtUsd(Number(b.ticketSubtotalUsd)),
      snacksSubtotalUsd: fmtUsd(Number(b.snacksSubtotalUsd)),
      bookingFeeUsd: fmtUsd(Number(b.bookingFeeUsd)),
      taxUsd: fmtUsd(Number(b.taxUsd)),
      currency: b.currency,
      totalGcc: fmtGcc(Number(b.totalGcc)),
      totalUsd: fmtUsd(Number(b.totalUsd)),
      totalLocal: fmtGcc(Number(b.totalLocal)),
      status: b.status,
    });
  }

  const filteredTheaters = useMemo(() => {
    const q = theaterQuery.trim().toLowerCase();
    return theaters.filter((t) => {
      if (regionFilter !== "All" && t.region !== regionFilter) return false;
      if (countryFilter && t.countryCode !== countryFilter) return false;
      if (chainFilter !== "ALL" && t.chainCode !== chainFilter) return false;
      if (!q) return true;
      return `${t.theaterName} ${t.chainName} ${t.city} ${t.district} ${t.countryName} ${t.countryCode}`
        .toLowerCase()
        .includes(q);
    });
  }, [theaters, theaterQuery, regionFilter, countryFilter, chainFilter]);

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country cinema & Cinépolis directory…" />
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

  const bookingsList = myBookings.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global entertainment clearing"
          title="Cinema theaters & Cinépolis"
          description={`Book movie tickets, pick seats, and add snacks across all ${COUNTRIES.length} countries (${theaters.length} multiplexes · ${catalog.data?.cinepolisCount ?? 0} Cinépolis locations · ${chains.length} global chains).`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-right">
                <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Wallet balance</p>
                <p className="num text-[13.5px] font-bold text-gold-soft">{fmtGcc(walletBal)} GCC</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => {
                  setChainFilter("CNPL");
                  setRegionFilter("All");
                  setCountryFilter("");
                  setTab("theaters");
                }}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5 text-mint" />
                Explore Cinépolis
              </Button>
            </div>
          }
        />

        <ProductHeroBanner
          kind="cinema"
          eyebrow="Global entertainment & multiplexes"
          title="Cinema theaters, IMAX, 4DX & Cinépolis VIP"
          description="Choose seats on interactive hall maps, add snacks, and receive printable QR gate passes across 195 countries."
        />

        {/* ── Tab switcher ──────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {[
            { id: "book" as const, label: "Book tickets", icon: Clapperboard },
            { id: "theaters" as const, label: `195-country theaters (${theaters.length})`, icon: Globe2 },
            { id: "tickets" as const, label: `My tickets (${bookingsList.length})`, icon: Ticket },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                tab === item.id
                  ? "bg-primary/20 text-foreground shadow-[inset_0_0_0_1px_rgb(18_161_80_/_0.45)]"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <item.icon className="h-4 w-4 text-mint" />
              {item.label}
            </button>
          ))}
        </div>

        {formError && <ErrorNote>{formError}</ErrorNote>}

        {lastBooking && (
          <Panel className="border-mint/40 bg-mint/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-mint">
                  Tickets confirmed &amp; settled in GCC
                </p>
                <p className="mt-1 text-[14.5px] font-bold text-foreground">
                  {lastBooking.movieTitle} — {lastBooking.theaterName} ({lastBooking.city})
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                  Ref <span className="font-mono font-semibold text-foreground">{lastBooking.bookingRef}</span>
                  {" · "}Gate PIN <span className="font-mono font-semibold text-gold-soft">{lastBooking.entryCode}</span>
                  {" · "}{lastBooking.showDate} at {lastBooking.showtime}
                  {" · "}Seats {lastBooking.seats.join(", ")}
                  {" · "}{fmtGcc(lastBooking.totalGcc)} GCC ({fmtUsd(lastBooking.totalUsd)})
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setTab("tickets")}>
                  View tickets
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    const found = bookingsList.find((x) => x.bookingRef === lastBooking.bookingRef);
                    if (found) printBooking(found);
                  }}
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Print QR ticket
                </Button>
              </div>
            </div>
          </Panel>
        )}

        {/* ── TAB 1: BOOK TICKETS ───────────────────────────────────────── */}
        {tab === "book" && (
          <div className="grid gap-6 lg:grid-cols-[1.45fr_0.9fr]">
            <div className="space-y-5">
              {/* Active theater card */}
              {activeTheater && (
                <Panel className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={activeTheater.chainCode === "CNPL" ? "gold" : "mint"}>
                          {activeTheater.chainName}
                        </Badge>
                        {activeTheater.hasCinepolisVip && (
                          <Badge tone="mint">VIP Lounge</Badge>
                        )}
                        <span className="text-[11.5px] text-muted-foreground">
                          {activeTheater.screens} screens · {activeTheater.openHours}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-[16px] font-bold text-foreground">
                        {activeTheater.theaterName}
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                        <MapPin className="mr-1 inline h-3.5 w-3.5" />
                        {activeTheater.district}, {activeTheater.city}, {activeTheater.countryName} ({activeTheater.currency})
                        {" · "}Entertainment Tax/VAT {activeTheater.taxPct}%
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="whitespace-nowrap shrink-0"
                      onClick={() => setTab("theaters")}
                    >
                      Change cinema (195)
                    </Button>
                  </div>
                </Panel>
              )}

              {/* Movie selector */}
              <Panel>
                <PanelHeader
                  title="1. Choose a movie"
                  subtitle={`${movies.length} global, IMAX & regional releases playing today`}
                />
                <PanelBody>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {movies.map((m) => {
                      const active = activeMovie?.movieId === m.movieId;
                      return (
                        <button
                          key={m.movieId}
                          type="button"
                          onClick={() => setSelectedMovieId(m.movieId)}
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            active
                              ? "border-mint/60 bg-primary/15"
                              : "border-border bg-background/40 hover:border-primary/40"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[13.5px] font-semibold text-foreground">{m.title}</p>
                            <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gold-soft">
                              {m.rating}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11.5px] text-mint">
                            {m.genre} · {m.runtimeMin} min · {m.origin}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">
                            {m.synopsis}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </PanelBody>
              </Panel>

              {/* Format, Language, Date & Showtime */}
              <Panel>
                <PanelHeader
                  title="2. Format, language & showtime"
                  subtitle="Available auditorium experiences match your selected theater and movie."
                />
                <PanelBody className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-[11.5px]">Date</Label>
                      <Input
                        type="date"
                        min={todayIso()}
                        value={showDate}
                        onChange={(e) => setShowDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px]">Language</Label>
                      <select
                        value={selectedLanguage}
                        onChange={(e) => setSelectedLanguage(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {(activeMovie?.languages ?? ["English"]).map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px]">Experience format</Label>
                      <select
                        value={selectedFormatId}
                        onChange={(e) => setSelectedFormatId(e.target.value as CinemaFormatId)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {availableFormats.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <Label className="mb-1.5 block text-[11.5px]">
                      <Clock className="mr-1 inline h-3.5 w-3.5 text-mint" />
                      Showtime
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {showtimes.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setShowtime(st)}
                          className={`num rounded-md border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                            showtime === st
                              ? "border-mint/60 bg-primary/20 text-foreground"
                              : "border-border bg-background/40 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </PanelBody>
              </Panel>

              {/* Interactive Auditorium Seat Map */}
              <Panel>
                <PanelHeader
                  title="3. Select your seats"
                  subtitle="Click up to 10 available seats. Live occupied seats are blocked automatically."
                />
                <PanelBody className="space-y-4">
                  {/* Screen curve */}
                  <div className="mx-auto max-w-md text-center">
                    <div className="h-2 rounded-b-full bg-gradient-to-r from-transparent via-mint/70 to-transparent" />
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                      Screen this way · {CINEMA_FORMAT_BY_ID[selectedFormatId]?.label ?? "2D"}
                    </p>
                  </div>

                  {/* Seat grid */}
                  <div className="overflow-x-auto pb-2">
                    <div className="mx-auto min-w-[460px] max-w-[540px] space-y-2">
                      {AUDITORIUM_ROWS.map((row) => {
                        const tier = SEAT_TIER_BY_ID[getSeatTierForCode(row)];
                        const rowPriceUsd = activeTheater
                          ? seatPriceForTheaterUsd(activeTheater, selectedFormatId, `${row}1`)
                          : 0;
                        return (
                          <div key={row} className="flex items-center gap-2">
                            <span className="w-5 font-mono text-[12px] font-bold text-muted-foreground">
                              {row}
                            </span>
                            <div className="flex flex-1 items-center justify-center gap-1.5">
                              {Array.from({ length: SEATS_PER_ROW }, (_, i) => {
                                const num = i + 1;
                                const code = `${row}${num}`;
                                const taken = occupiedSet.has(code);
                                const selected = selectedSeats.includes(code);
                                const isAisleGap = num === 5;
                                const baseStyle =
                                  tier.id === "vip"
                                    ? "border-gold/50 text-gold-soft"
                                    : tier.id === "recliner"
                                      ? "border-emerald-400/40 text-emerald-200"
                                      : tier.id === "prime"
                                        ? "border-border text-foreground"
                                        : "border-border/70 text-muted-foreground";
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    disabled={taken}
                                    onClick={() => toggleSeat(code)}
                                    title={`${code} · ${tier.label} · ${fmtUsd(rowPriceUsd)}`}
                                    className={`h-8 w-8 rounded-md border font-mono text-[11px] font-semibold transition-colors ${
                                      isAisleGap ? "mr-4" : ""
                                    } ${
                                      taken
                                        ? "cursor-not-allowed border-border/30 bg-secondary/40 text-muted-foreground/35 line-through"
                                        : selected
                                          ? "border-mint bg-mint text-[#062015]"
                                          : `bg-background/60 hover:border-mint/70 hover:bg-primary/15 ${baseStyle}`
                                    }`}
                                  >
                                    {num}
                                  </button>
                                );
                              })}
                            </div>
                            <span className="w-14 text-right font-mono text-[10.5px] text-muted-foreground">
                              {fmtUsd(rowPriceUsd)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Seat legend */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-[11.5px] text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                      {seatTiers.map((t) => (
                        <span key={t.id}>
                          <strong className="text-foreground">Row {t.rows.join("/")}:</strong> {t.label}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-3 w-3 rounded-sm bg-mint" /> Selected
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-3 w-3 rounded-sm border border-border/40 bg-secondary/50" /> Occupied
                      </span>
                    </div>
                  </div>
                </PanelBody>
              </Panel>

              {/* Snacks & Concessions */}
              <Panel>
                <PanelHeader
                  title="4. Add popcorn, snacks & drinks (optional)"
                  subtitle="Local theater concession pricing scaled to your chosen cinema."
                />
                <PanelBody>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {snacks.map((snk) => {
                      const qty = snackCart[snk.sku] ?? 0;
                      const priceUsd = activeTheater ? snackPriceForTheaterUsd(snk, activeTheater) : snk.basePriceUsd;
                      return (
                        <div
                          key={snk.sku}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/40 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-foreground">{snk.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {snk.portionLabel} · <span className="font-mono text-gold-soft">{fmtUsd(priceUsd)}</span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {qty === 0 ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11.5px]"
                                onClick={() => adjustSnack(snk.sku, 1)}
                              >
                                <Popcorn className="mr-1 h-3 w-3 text-mint" /> Add
                              </Button>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="outline"
                                  className="h-7 w-7"
                                  aria-label={`Remove one ${snk.name}`}
                                  onClick={() => adjustSnack(snk.sku, -1)}
                                >
                                  <Minus className="h-3 w-3" />
                                </Button>
                                <span className="w-5 text-center font-mono text-[12.5px] font-bold">
                                  {qty}
                                </span>
                                <Button
                                  type="button"
                                  size="icon"
                                  className="h-7 w-7"
                                  aria-label={`Add one ${snk.name}`}
                                  onClick={() => adjustSnack(snk.sku, 1)}
                                >
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </PanelBody>
              </Panel>
            </div>

            {/* Right: Sticky Booking Summary */}
            <div>
              <Panel className="sticky top-20">
                <PanelHeader
                  title="Booking summary"
                  subtitle={activeTheater ? `${activeTheater.chainName} · ${activeTheater.city}` : "Select a cinema"}
                />
                <PanelBody className="space-y-4">
                  {activeMovie && (
                    <div className="rounded-lg border border-border/70 bg-background/40 p-3">
                      <p className="text-[14px] font-bold text-foreground">{activeMovie.title}</p>
                      <p className="mt-0.5 text-[12px] text-mint">
                        {activeMovie.rating} · {selectedLanguage} · {CINEMA_FORMAT_BY_ID[selectedFormatId]?.label}
                      </p>
                      <p className="mt-1 text-[11.5px] text-muted-foreground">
                        {showDate} · {showtime} · {activeTheater?.theaterName}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Selected seats ({selectedSeats.length})
                    </p>
                    {selectedSeats.length === 0 ? (
                      <p className="mt-1.5 rounded-md border border-dashed border-border p-3 text-center text-[12px] text-muted-foreground">
                        Click available seats on the auditorium map to calculate total fare.
                      </p>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedSeats.map((code) => (
                          <span
                            key={code}
                            className="rounded border border-mint/40 bg-primary/15 px-2 py-0.5 font-mono text-[12px] font-semibold text-foreground"
                          >
                            {code}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {snackLines.length > 0 && (
                    <div className="border-t border-border pt-3 text-[12px]">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Concessions
                      </p>
                      {snackLines.map(({ sku, quantity }) => {
                        const snk = snacks.find((s) => s.sku === sku);
                        if (!snk || !activeTheater) return null;
                        return (
                          <div key={sku} className="flex justify-between py-0.5 text-muted-foreground">
                            <span className="truncate pr-2">
                              {quantity}× {snk.name}
                            </span>
                            <span className="font-mono shrink-0">
                              {fmtUsd(snackPriceForTheaterUsd(snk, activeTheater) * quantity)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-1.5 border-t border-border pt-3 text-[12.5px]">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Tickets ({selectedSeats.length})</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.ticketSubtotalUsd ?? localTotals.ticketSubtotalUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Concessions</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.snacksSubtotalUsd ?? localTotals.snacksSubtotalUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Booking fee {localTotals.bookingFeeUsd === 0 && selectedSeats.length > 0 ? "(Waived)" : ""}</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.bookingFeeUsd ?? localTotals.bookingFeeUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Entertainment Tax / VAT ({activeTheater?.taxPct ?? 0}%)</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.taxUsd ?? localTotals.taxUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-2 text-[14.5px] font-bold text-foreground">
                      <span>Total due</span>
                      <span className="font-mono text-gold-soft">{fmtGcc(effectiveGcc)} GCC</span>
                    </div>
                    <div className="flex justify-between text-[11.5px] text-muted-foreground">
                      <span>Fiat equivalent</span>
                      <span className="font-mono">
                        {fmtUsd(effectiveUsd)}
                        {displayQuote && displayQuote.currency !== "USD"
                          ? ` · ${fmtMoney(displayQuote.totalLocal, displayQuote.currency)}`
                          : ""}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    className="w-full"
                    disabled={
                      selectedSeats.length === 0 ||
                      !activeTheater ||
                      !activeMovie ||
                      bookMutation.isPending ||
                      effectiveGcc > walletBal
                    }
                    onClick={handleBook}
                  >
                    <Coins className="mr-1.5 h-4 w-4" />
                    {bookMutation.isPending
                      ? "Booking seats…"
                      : effectiveGcc > walletBal
                        ? "Insufficient GCC balance"
                        : `Pay ${fmtGcc(effectiveGcc)} GCC`}
                  </Button>

                  {effectiveGcc > walletBal && selectedSeats.length > 0 && (
                    <p className="text-center text-[11.5px] text-muted-foreground">
                      <Link href="/wallet/deposit" className="text-mint underline">
                        Deposit funds
                      </Link>{" "}
                      to top up your GCC wallet.
                    </p>
                  )}
                </PanelBody>
              </Panel>
            </div>
          </div>
        )}

        {/* ── TAB 2: 195-COUNTRY THEATERS ───────────────────────────────── */}
        {tab === "theaters" && (
          <div className="space-y-4">
            <Panel>
              <PanelBody className="grid gap-3 md:grid-cols-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={theaterQuery}
                    onChange={(e) => setTheaterQuery(e.target.value)}
                    placeholder="Search Cinépolis, PVR, city, country…"
                    className="pl-8"
                  />
                </div>
                <select
                  value={chainFilter}
                  onChange={(e) => setChainFilter(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="ALL">All cinema chains ({chains.length})</option>
                  {chains.map((ch) => (
                    <option key={ch.code} value={ch.code}>
                      {ch.name} ({ch.hqCountry})
                    </option>
                  ))}
                </select>
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {REGION_FILTERS.map((r) => (
                    <option key={r} value={r}>
                      {r === "All" ? "All regions (195 countries)" : r}
                    </option>
                  ))}
                </select>
                <select
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">All 195 countries</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </PanelBody>
            </Panel>

            {filteredTheaters.length === 0 ? (
              <EmptyState
                icon={<Film className="h-5 w-5" />}
                title="No matching cinemas"
                body="Clear your chain or country filter to browse all 195 countries."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTheaters.map((t) => {
                  const isActive = activeTheater?.theaterId === t.theaterId;
                  return (
                    <Panel
                      key={t.theaterId}
                      className={`flex flex-col justify-between p-4 ${isActive ? "border-mint/60" : ""}`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                              {t.countryName} ({t.countryCode}) · {t.currency}
                            </p>
                            <h3 className="mt-0.5 truncate text-[14.5px] font-semibold text-foreground">
                              {t.chainName}
                            </h3>
                            <p className="truncate text-[12px] text-muted-foreground">{t.theaterName}</p>
                          </div>
                          {t.chainCode === "CNPL" ? (
                            <Badge tone="gold">Cinépolis</Badge>
                          ) : t.hasCinepolisVip ? (
                            <Badge tone="mint">VIP</Badge>
                          ) : null}
                        </div>
                        <p className="mt-2.5 text-[11.5px] text-muted-foreground">
                          <Globe2 className="mr-1 inline h-3 w-3" />
                          {t.city} · {t.district}
                        </p>
                        <p className="mt-1 text-[11.5px] text-muted-foreground">
                          From {fmtUsd(t.baseTicketUsd)} · {t.screens} screens ·{" "}
                          {t.formats.slice(0, 4).map((f) => CINEMA_FORMAT_BY_ID[f]?.shortLabel).join(", ")}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={isActive ? "default" : "outline"}
                        className="mt-3 w-full"
                        onClick={() => {
                          setSelectedTheaterId(t.theaterId);
                          setTab("book");
                        }}
                      >
                        {isActive ? "Active cinema — book tickets" : "Select this cinema"}
                      </Button>
                    </Panel>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: MY TICKETS ─────────────────────────────────────────── */}
        {tab === "tickets" && (
          <div className="space-y-3">
            {bookingsList.length === 0 ? (
              <EmptyState
                icon={<Ticket className="h-5 w-5" />}
                title="No cinema tickets yet"
                body="Pick any movie and theater — including Cinépolis multiplexes across 195 countries — to reserve seats with GCC."
              />
            ) : (
              bookingsList.map((b) => {
                const seats = parseSeats(b.seatsJson);
                return (
                  <Panel key={b.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {b.bookingRef}
                          </span>
                          <Badge tone={statusBadgeTone(b.status)}>
                            {b.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-[11.5px] text-muted-foreground">{b.formatLabel}</span>
                        </div>
                        <p className="text-[14.5px] font-semibold text-foreground">
                          {b.movieTitle} <span className="text-[12px] font-normal text-muted-foreground">({b.movieRating} · {b.language})</span>
                        </p>
                        <p className="text-[12.5px] text-muted-foreground">
                          {b.chainName} — {b.theaterName} ({b.city}, {b.countryName})
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {b.showDate} · {b.showtime} · {b.screenName} · Seats{" "}
                          <span className="font-mono font-semibold text-foreground">{seats.join(", ")}</span>
                          {" · "}Gate PIN <span className="font-mono font-semibold text-gold-soft">{b.entryCode}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(b.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsd(Number(b.totalUsd))} · {b.currency} {fmtGcc(Number(b.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button size="sm" variant="outline" onClick={() => printBooking(b)}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print QR ticket
                      </Button>

                      {b.status === "confirmed" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={checkInMutation.isPending}
                            onClick={() => checkInMutation.mutate({ bookingId: b.id })}
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                            Mark checked in
                          </Button>

                          {cancelConfirmId === b.id ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={cancelMutation.isPending}
                                onClick={() => cancelMutation.mutate({ bookingId: b.id })}
                              >
                                Confirm 100% refund
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setCancelConfirmId(null)}>
                                Keep ticket
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => setCancelConfirmId(b.id)}
                            >
                              <XCircle className="mr-1.5 h-3.5 w-3.5" />
                              Cancel (100% refund)
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </Panel>
                );
              })
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
