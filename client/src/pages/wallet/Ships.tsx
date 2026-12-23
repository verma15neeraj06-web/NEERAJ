import { useEffect, useMemo, useState } from "react";
import {
  Anchor,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Compass,
  Minus,
  Plus,
  Printer,
  Search,
  Ship,
  Trash2,
  Users,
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
  printShipBoardingPass,
  type ShipAddonItem,
  type ShipPassengerItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";
import type { CabinClassId, PortKind, VesselTypeId } from "@shared/maritime";

type TabId = "book" | "ports" | "bookings";

const PORT_KIND_LABELS: Record<PortKind, string> = {
  cruise_terminal: "Cruise Terminal",
  seaport: "International Seaport",
  ferry_terminal: "Ferry Terminal",
  river_port: "River / Lake Port",
  gateway_seaport: "Gateway Seaport",
};

function defaultDate(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function parsePassengers(raw: string): ShipPassengerItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        fullName: String(r.fullName ?? ""),
        passportOrId: String(r.passportOrId ?? ""),
        nationality: String(r.nationality ?? ""),
      };
    });
  } catch {
    return [];
  }
}

function parseAddons(raw: string): ShipAddonItem[] {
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

function bookingStatusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "boarded") return "mint";
  if (status === "checked_in") return "gold";
  return "mint";
}

export default function Ships() {
  const utils = trpc.useUtils();
  const catalog = trpc.ships.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myBookings = trpc.ships.myBookings.useQuery();

  const [tab, setTab] = useState<TabId>("book");
  const [voyageMode, setVoyageMode] = useState<"scheduled" | "custom_route">("scheduled");
  const [voyageId, setVoyageId] = useState<string>("");
  const [originPortId, setOriginPortId] = useState<string>("");
  const [destPortId, setDestPortId] = useState<string>("");
  const [vesselType, setVesselType] = useState<VesselTypeId>("cruise_ship");
  const [cabinClass, setCabinClass] = useState<CabinClassId>("ocean_view");
  const [tripType, setTripType] = useState<"one_way" | "round_trip">("one_way");
  const [departureDate, setDepartureDate] = useState<string>(() => defaultDate(7));
  const [returnDate, setReturnDate] = useState<string>(() => defaultDate(14));
  const [passengers, setPassengers] = useState<ShipPassengerItem[]>([
    { fullName: "", passportOrId: "", nationality: "India" },
  ]);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});

  // Ports directory filters
  const [portQuery, setPortQuery] = useState("");
  const [portRegion, setPortRegion] = useState("all");
  const [portCountry, setPortCountry] = useState("");
  const [portKind, setPortKind] = useState("all");

  // Booking feedback
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [lastBooking, setLastBooking] = useState<NonNullable<typeof myBookings.data>[number] | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const voyages = catalog.data?.voyages ?? [];
  const ports = catalog.data?.ports ?? [];
  const vesselTypes = catalog.data?.vesselTypes ?? [];
  const cabinClasses = catalog.data?.cabinClasses ?? [];
  const addons = catalog.data?.addons ?? [];
  const operators = catalog.data?.operators ?? [];

  // Initialize sensible defaults once catalog and profile load
  useEffect(() => {
    if (!catalog.data) return;
    if (!voyageId && catalog.data.voyages.length > 0) {
      setVoyageId(catalog.data.voyages[0].voyageId);
    }
    if (!originPortId && catalog.data.ports.length > 1) {
      const userCc = catalog.data.userCountryCode || "IN";
      const homePort = catalog.data.ports.find((p) => p.countryCode === userCc) ?? catalog.data.ports[0];
      const otherPort = catalog.data.ports.find((p) => p.portId !== homePort.portId && p.countryCode === "SG")
        ?? catalog.data.ports.find((p) => p.portId !== homePort.portId)!;
      setOriginPortId(homePort.portId);
      setDestPortId(otherPort.portId);
    }
  }, [catalog.data, voyageId, originPortId]);

  useEffect(() => {
    const profileName = overview.data?.profile?.fullName?.trim();
    const profileCountry = overview.data?.profile?.countryCode;
    const countryName = profileCountry
      ? COUNTRIES.find((c) => c.code === profileCountry)?.name ?? "Global"
      : "Global";
    if (!profileName) return;
    setPassengers((cur) => {
      if (cur.length === 0) return cur;
      if (cur[0].fullName.trim() !== "") return cur;
      return [{ ...cur[0], fullName: profileName, nationality: countryName }, ...cur.slice(1)];
    });
  }, [overview.data]);

  const activeAddonsInput = useMemo(
    () =>
      Object.entries(addonQty)
        .filter(([, q]) => q > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [addonQty],
  );

  const selectedOriginPort = useMemo(
    () => ports.find((p) => p.portId === originPortId),
    [ports, originPortId],
  );

  const selectedVoyage = useMemo(
    () => voyages.find((v) => v.voyageId === voyageId),
    [voyages, voyageId],
  );

  const quoteCurrency = useMemo(() => {
    if (voyageMode === "scheduled" && selectedVoyage) {
      const op = ports.find((p) => p.portId === selectedVoyage.originPortId);
      return op?.currency || "USD";
    }
    return selectedOriginPort?.currency || "USD";
  }, [voyageMode, selectedVoyage, ports, selectedOriginPort]);

  const canQuote =
    voyageMode === "scheduled"
      ? Boolean(voyageId)
      : Boolean(originPortId && destPortId && originPortId !== destPortId);

  const quote = trpc.ships.quote.useQuery(
    {
      voyageMode,
      voyageId: voyageMode === "scheduled" ? voyageId : undefined,
      originPortId: voyageMode === "custom_route" ? originPortId : undefined,
      destPortId: voyageMode === "custom_route" ? destPortId : undefined,
      vesselType: voyageMode === "custom_route" ? vesselType : undefined,
      cabinClass,
      tripType,
      passengersCount: passengers.length,
      addons: activeAddonsInput,
      currency: quoteCurrency,
    },
    { enabled: canQuote },
  );

  const book = trpc.ships.book.useMutation({
    onSuccess: (created) => {
      setBookingError(null);
      setLastBooking(created);
      utils.ships.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setBookingError(e.message),
  });

  const checkIn = trpc.ships.checkIn.useMutation({
    onSuccess: () => {
      setActionError(null);
      utils.ships.myBookings.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const cancel = trpc.ships.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      setActionError(null);
      utils.ships.myBookings.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const regions = useMemo(
    () => Array.from(new Set(ports.map((p) => p.region))).sort(),
    [ports],
  );

  const filteredPorts = useMemo(() => {
    const q = portQuery.trim().toLowerCase();
    return ports.filter((p) => {
      if (portRegion !== "all" && p.region !== portRegion) return false;
      if (portCountry && p.countryCode !== portCountry) return false;
      if (portKind !== "all" && p.kind !== portKind) return false;
      if (!q) return true;
      return `${p.portName} ${p.portCode} ${p.city} ${p.countryName} ${p.countryCode} ${p.defaultOperatorName} ${p.gatewayNote ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [ports, portQuery, portRegion, portCountry, portKind]);

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const insufficient = quote.data ? walletBalance < quote.data.totalGcc : false;

  function addPassenger() {
    if (passengers.length >= 20) return;
    const defaultNat = passengers[0]?.nationality || "Global";
    setPassengers((cur) => [...cur, { fullName: "", passportOrId: "", nationality: defaultNat }]);
  }

  function removePassenger(idx: number) {
    if (passengers.length <= 1) return;
    setPassengers((cur) => cur.filter((_, i) => i !== idx));
  }

  function updatePassenger(idx: number, field: keyof ShipPassengerItem, value: string) {
    setPassengers((cur) => cur.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  }

  function setAddonQuantity(sku: string, nextQty: number) {
    setAddonQty((cur) => ({ ...cur, [sku]: Math.max(0, Math.min(5, nextQty)) }));
  }

  function handleBook() {
    setBookingError(null);
    const missing = passengers.some(
      (p) => p.fullName.trim().length < 2 || p.passportOrId.trim().length < 3,
    );
    if (missing) {
      setBookingError("Enter full name and passport / government ID for every passenger.");
      return;
    }
    if (voyageMode === "custom_route" && (!originPortId || !destPortId || originPortId === destPortId)) {
      setBookingError("Select two distinct departure and arrival ports.");
      return;
    }
    if (tripType === "round_trip" && returnDate < departureDate) {
      setBookingError("Return date must be on or after the departure date.");
      return;
    }
    book.mutate({
      voyageMode,
      voyageId: voyageMode === "scheduled" ? voyageId : undefined,
      originPortId: voyageMode === "custom_route" ? originPortId : undefined,
      destPortId: voyageMode === "custom_route" ? destPortId : undefined,
      vesselType: voyageMode === "custom_route" ? vesselType : undefined,
      cabinClass,
      tripType,
      departureDate,
      returnDate: tripType === "round_trip" ? returnDate : undefined,
      passengers: passengers.map((p) => ({
        fullName: p.fullName.trim(),
        passportOrId: p.passportOrId.trim().toUpperCase(),
        nationality: p.nationality.trim() || "Global",
      })),
      addons: activeAddonsInput,
      currency: quoteCurrency,
    });
  }

  function openPassForBooking(b: NonNullable<typeof myBookings.data>[number]) {
    printShipBoardingPass({
      bookingRef: b.bookingRef,
      boardingPassNo: b.boardingPassNo,
      voyageName: b.voyageName,
      operatorName: b.operatorName,
      vesselName: b.vesselName,
      vesselType: b.vesselType,
      originPortName: b.originPortName,
      originCountryCode: b.originCountryCode,
      destPortName: b.destPortName,
      destCountryCode: b.destCountryCode,
      departureDate: b.departureDate,
      returnDate: b.returnDate,
      tripType: b.tripType,
      cabinLabel: b.cabinLabel,
      distanceNm: Number(b.distanceNm),
      durationLabel: b.durationLabel,
      passengers: parsePassengers(b.passengersJson),
      addons: parseAddons(b.addonsJson),
      baseFareUsd: fmtUsd(Number(b.baseFareUsd)),
      addonsSubtotalUsd: fmtUsd(Number(b.addonsSubtotalUsd)),
      portFeeUsd: fmtUsd(Number(b.portFeeUsd)),
      taxUsd: fmtUsd(Number(b.taxUsd)),
      currency: b.currency,
      totalGcc: fmtGcc(Number(b.totalGcc)),
      totalUsd: fmtUsd(Number(b.totalUsd)),
      totalLocal: fmtGcc(Number(b.totalLocal)),
      status: b.status,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country maritime terminals & shipping lines…" />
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
          eyebrow="Global maritime clearing"
          title="Sea ships, cruises & ferries"
          description={`Book ocean cruises, international Ro-Pax ferries, catamarans, river cruisers, expeditions, and charter yachts across ${catalog.data?.totalCountries ?? 195} countries (${ports.length} terminals · ${operators.length} shipping lines).`}
          action={
            <div className="text-right">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Wallet balance</p>
              <p className="display text-[17px] text-gold-soft">{fmtGcc(walletBalance)} GCC</p>
            </div>
          }
        />

        <ProductHeroBanner
          kind="ship"
          eyebrow="Global maritime voyages"
          title="Ocean cruises, ferries & chartered yachts"
          description="Reserve sea voyages across 205 terminals and 32 shipping lines worldwide with QR IMO boarding passes."
        />

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {[
            { id: "book" as const, label: "Book voyage", icon: Ship },
            { id: "ports" as const, label: `195-country ports (${ports.length})`, icon: Anchor },
            { id: "bookings" as const, label: `My voyages (${myBookings.data?.length ?? 0})`, icon: Compass },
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

        {/* ── TAB 1: BOOK VOYAGE ───────────────────────────────────────────── */}
        {tab === "book" && (
          <div className="space-y-5">
            {lastBooking && (
              <Panel className="border-mint/40 bg-mint/5">
                <PanelBody className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-mint" />
                      <p className="text-[14px] font-semibold text-foreground">
                        Voyage confirmed — Ref <span className="font-mono">{lastBooking.bookingRef}</span>
                      </p>
                      <Badge tone="gold">{lastBooking.boardingPassNo}</Badge>
                    </div>
                    <p className="text-[12.5px] text-muted-foreground">
                      {lastBooking.voyageName} · {lastBooking.cabinLabel} · {lastBooking.passengersCount} guest(s) · Settled{" "}
                      <span className="font-mono text-foreground">{fmtGcc(Number(lastBooking.totalGcc))} GCC</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => openPassForBooking(lastBooking)}>
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print QR boarding pass
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setTab("bookings")}>
                      View my voyages
                    </Button>
                  </div>
                </PanelBody>
              </Panel>
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-5">
                {/* Mode & Route */}
                <Panel>
                  <PanelHeader
                    title="1. Select voyage or custom route"
                    subtitle="Choose a flagship scheduled sailing or pair any two ports across 195 countries."
                  />
                  <PanelBody className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={voyageMode === "scheduled" ? "default" : "outline"}
                        className="whitespace-nowrap shrink-0"
                        onClick={() => setVoyageMode("scheduled")}
                      >
                        Scheduled voyages ({voyages.length})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={voyageMode === "custom_route" ? "default" : "outline"}
                        className="whitespace-nowrap shrink-0"
                        onClick={() => setVoyageMode("custom_route")}
                      >
                        Custom 195-country route
                      </Button>
                    </div>

                    {voyageMode === "scheduled" ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        {voyages.map((v) => {
                          const selected = v.voyageId === voyageId;
                          return (
                            <button
                              key={v.voyageId}
                              type="button"
                              onClick={() => setVoyageId(v.voyageId)}
                              className={`rounded-lg border p-3.5 text-left transition-colors ${
                                selected
                                  ? "border-mint bg-mint/10"
                                  : "border-border bg-background/40 hover:border-primary/40"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[13.5px] font-semibold text-foreground">{v.voyageName}</p>
                                <span className="font-mono text-[12px] font-semibold text-gold-soft whitespace-nowrap shrink-0">
                                  from {fmtUsd(v.baseFareUsd)}
                                </span>
                              </div>
                              <p className="mt-1 text-[11.5px] text-mint">
                                {v.operatorName} · {v.vesselName}
                              </p>
                              <p className="mt-1 text-[11.5px] text-muted-foreground">
                                {v.scope} · {v.durationLabel} · {v.distanceNm.toLocaleString("en-US")} NM
                              </p>
                              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                                {v.highlights}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                              Departure port (195 countries)
                            </label>
                            <select
                              value={originPortId}
                              onChange={(e) => setOriginPortId(e.target.value)}
                              className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                            >
                              {ports.map((p) => (
                                <option key={p.portId} value={p.portId}>
                                  {p.countryName} — {p.city} ({p.portCode})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                              Arrival port (195 countries)
                            </label>
                            <select
                              value={destPortId}
                              onChange={(e) => setDestPortId(e.target.value)}
                              className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                            >
                              {ports.map((p) => (
                                <option key={p.portId} value={p.portId}>
                                  {p.countryName} — {p.city} ({p.portCode})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                            Vessel category
                          </label>
                          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {vesselTypes.map((vt) => (
                              <button
                                key={vt.id}
                                type="button"
                                onClick={() => setVesselType(vt.id)}
                                className={`rounded-lg border p-3 text-left transition-colors ${
                                  vesselType === vt.id
                                    ? "border-mint bg-mint/10"
                                    : "border-border bg-background/40 hover:border-primary/40"
                                }`}
                              >
                                <p className="text-[12.5px] font-semibold text-foreground">{vt.label}</p>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {vt.speedKnots} kn · {vt.description}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </PanelBody>
                </Panel>

                {/* Dates & Cabin */}
                <Panel>
                  <PanelHeader title="2. Sailing dates & cabin tier" />
                  <PanelBody className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                          Trip type
                        </label>
                        <select
                          value={tripType}
                          onChange={(e) => setTripType(e.target.value as "one_way" | "round_trip")}
                          className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                        >
                          <option value="one_way">One-way sailing</option>
                          <option value="round_trip">Round-trip (6% saving)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          Departure date
                        </label>
                        <Input
                          type="date"
                          value={departureDate}
                          onChange={(e) => setDepartureDate(e.target.value)}
                        />
                      </div>
                      {tripType === "round_trip" && (
                        <div>
                          <label className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            Return date
                          </label>
                          <Input
                            type="date"
                            value={returnDate}
                            min={departureDate}
                            onChange={(e) => setReturnDate(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {cabinClasses.map((cc) => {
                        const selected = cc.id === cabinClass;
                        return (
                          <button
                            key={cc.id}
                            type="button"
                            onClick={() => setCabinClass(cc.id)}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              selected
                                ? "border-gold bg-gold/10"
                                : "border-border bg-background/40 hover:border-primary/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[12.5px] font-semibold text-foreground">{cc.label}</p>
                              <span className="font-mono text-[11px] text-gold-soft">{cc.baggageKg} kg</span>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">{cc.perks}</p>
                          </button>
                        );
                      })}
                    </div>
                  </PanelBody>
                </Panel>

                {/* Passenger Manifest */}
                <Panel>
                  <PanelHeader
                    title={`3. Passenger manifest (${passengers.length}/20)`}
                    subtitle="Required for IMO international port clearance."
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={passengers.length >= 20}
                        onClick={addPassenger}
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add passenger
                      </Button>
                    }
                  />
                  <PanelBody className="space-y-3">
                    {passengers.map((p, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2.5 rounded-lg border border-border bg-background/40 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
                      >
                        <div>
                          <label className="mb-1 block text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                            Guest {idx + 1} full name
                          </label>
                          <Input
                            value={p.fullName}
                            onChange={(e) => updatePassenger(idx, "fullName", e.target.value)}
                            placeholder="e.g. Aarav Mehta"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                            Passport / Gov ID
                          </label>
                          <Input
                            value={p.passportOrId}
                            onChange={(e) => updatePassenger(idx, "passportOrId", e.target.value)}
                            placeholder="e.g. P7421983"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground">
                            Nationality
                          </label>
                          <Input
                            value={p.nationality}
                            onChange={(e) => updatePassenger(idx, "nationality", e.target.value)}
                            placeholder="e.g. India"
                          />
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={passengers.length <= 1}
                          onClick={() => removePassenger(idx)}
                          aria-label={`Remove passenger ${idx + 1}`}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                  </PanelBody>
                </Panel>

                {/* Onboard Add-ons */}
                <Panel>
                  <PanelHeader
                    title="4. Optional onboard add-ons"
                    subtitle="Dining, priority boarding, weather protection, excursions, satellite Wi-Fi & vehicle deck space."
                  />
                  <PanelBody className="grid gap-2.5 sm:grid-cols-2">
                    {addons.map((a) => {
                      const q = addonQty[a.sku] ?? 0;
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
                              ~{fmtUsd(a.basePriceUsd)} {a.unitLabel}
                            </p>
                          </div>
                          {a.perPassenger ? (
                            <Button
                              type="button"
                              size="sm"
                              variant={q > 0 ? "default" : "outline"}
                              className="whitespace-nowrap shrink-0"
                              onClick={() => setAddonQuantity(a.sku, q > 0 ? 0 : 1)}
                            >
                              {q > 0 ? `Added (${passengers.length})` : "Add"}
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

              {/* Sticky Fare Summary */}
              <div className="lg:sticky lg:top-20 lg:self-start">
                <Panel>
                  <PanelHeader
                    title="Fare & settlement summary"
                    subtitle="Live server-recomputed pricing"
                  />
                  <PanelBody className="space-y-4">
                    {quote.isLoading && <Loading label="Calculating maritime quote…" />}
                    {quote.error && <ErrorNote>{quote.error.message}</ErrorNote>}

                    {quote.data && (
                      <>
                        <div className="rounded-lg border border-border bg-background/50 p-3 space-y-1">
                          <p className="text-[13px] font-semibold text-foreground">{quote.data.voyageName}</p>
                          <p className="text-[11.5px] text-mint">
                            {quote.data.operatorName} · {quote.data.vesselName}
                          </p>
                          <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                            <span className="font-mono">{quote.data.originPort.countryCode}</span>
                            <ArrowRight className="h-3 w-3" />
                            <span className="font-mono">{quote.data.destPort.countryCode}</span>
                            <span>·</span>
                            <span>{quote.data.distanceNm.toLocaleString("en-US")} NM</span>
                            <span>·</span>
                            <span>{quote.data.durationLabel}</span>
                          </p>
                        </div>

                        <div className="space-y-1.5 text-[12.5px]">
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>
                              {quote.data.cabin.label} × {quote.data.passengersCount}
                            </span>
                            <span className="font-mono text-foreground">{fmtUsd(quote.data.baseFareUsd)}</span>
                          </div>
                          {quote.data.addons.length > 0 && (
                            <div className="flex justify-between gap-2 text-muted-foreground">
                              <span>Onboard add-ons ({quote.data.addons.length})</span>
                              <span className="font-mono text-foreground">{fmtUsd(quote.data.addonsSubtotalUsd)}</span>
                            </div>
                          )}
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>Port &amp; terminal dues</span>
                            <span className="font-mono text-foreground">{fmtUsd(quote.data.portFeeUsd)}</span>
                          </div>
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>Maritime Tax / VAT ({quote.data.taxPct}%)</span>
                            <span className="font-mono text-foreground">{fmtUsd(quote.data.taxUsd)}</span>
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
                            <span className="font-mono">{fmtUsd(quote.data.totalUsd)}</span>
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
                        {bookingError && <ErrorNote>{bookingError}</ErrorNote>}

                        <Button
                          className="w-full"
                          size="lg"
                          disabled={book.isPending || insufficient || !canQuote}
                          onClick={handleBook}
                        >
                          <Ship className="mr-1.5 h-4 w-4" />
                          {book.isPending
                            ? "Settling booking…"
                            : `Book & pay ${fmtGcc(quote.data.totalGcc)} GCC`}
                        </Button>
                        <p className="text-center text-[11px] text-muted-foreground">
                          100% GCC refund available on cancellation before check-in.
                        </p>
                      </>
                    )}
                  </PanelBody>
                </Panel>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: 195-COUNTRY PORTS DIRECTORY ───────────────────────────── */}
        {tab === "ports" && (
          <Panel>
            <PanelHeader
              title="195-country port & terminal directory"
              subtitle={`${filteredPorts.length} of ${ports.length} terminals matching`}
            />
            <PanelBody className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={portQuery}
                    onChange={(e) => setPortQuery(e.target.value)}
                    placeholder="Search port, city, country, operator, UN/LOCODE…"
                    className="pl-8"
                  />
                </div>
                <select
                  value={portRegion}
                  onChange={(e) => setPortRegion(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="all">All regions</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={portCountry}
                  onChange={(e) => setPortCountry(e.target.value)}
                  className="h-9 max-w-[210px] rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">All 195 countries</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <select
                  value={portKind}
                  onChange={(e) => setPortKind(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="all">All terminal types</option>
                  {Object.entries(PORT_KIND_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              {filteredPorts.length === 0 ? (
                <EmptyState
                  icon={<Ship className="h-5 w-5" />}
                  title="No terminals match your filter"
                  body="Try clearing the search query or selecting all regions and terminal types."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredPorts.map((p) => (
                    <div
                      key={p.portId}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background/40 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-gold-soft">
                            {p.portCode} · {p.countryCode}
                          </span>
                          <Badge tone={p.kind === "river_port" || p.kind === "gateway_seaport" ? "gold" : "muted"}>
                            {PORT_KIND_LABELS[p.kind] ?? p.kind}
                          </Badge>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">{p.portName}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {p.city}, {p.countryName} · {p.region} · {p.currency}
                        </p>
                        <p className="text-[11.5px] text-mint">
                          Default operator: {p.defaultOperatorName}
                        </p>
                        {p.gatewayNote && (
                          <p className="text-[11px] text-amber-200/90">
                            Gateway connection: {p.gatewayNote}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setOriginPortId(p.portId);
                            if (destPortId === p.portId) {
                              const alt = ports.find((x) => x.portId !== p.portId);
                              if (alt) setDestPortId(alt.portId);
                            }
                            setVoyageMode("custom_route");
                            setTab("book");
                          }}
                        >
                          Use as departure
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setDestPortId(p.portId);
                            if (originPortId === p.portId) {
                              const alt = ports.find((x) => x.portId !== p.portId);
                              if (alt) setOriginPortId(alt.portId);
                            }
                            setVoyageMode("custom_route");
                            setTab("book");
                          }}
                        >
                          Use as arrival
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        )}

        {/* ── TAB 3: MY VOYAGES ────────────────────────────────────────────── */}
        {tab === "bookings" && (
          <div className="space-y-4">
            {actionError && <ErrorNote>{actionError}</ErrorNote>}

            {myBookings.isLoading ? (
              <Loading label="Loading your sea bookings…" />
            ) : !myBookings.data || myBookings.data.length === 0 ? (
              <EmptyState
                icon={<Ship className="h-5 w-5" />}
                title="No sea voyages booked yet"
                body="Book an ocean cruise, international ferry, catamaran, river cruise, expedition, or yacht charter across all 195 countries."
              />
            ) : (
              <div className="space-y-3">
                {myBookings.data.map((b) => (
                  <Panel key={b.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {b.bookingRef}
                          </span>
                          <Badge tone={bookingStatusTone(b.status)}>
                            {b.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            Pass {b.boardingPassNo}
                          </span>
                        </div>
                        <p className="text-[14px] font-semibold text-foreground">{b.voyageName}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {b.operatorName} · {b.vesselName} · {b.cabinLabel} · {b.tripType.replace("_", " ")}
                        </p>
                        <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                          <span>{b.originPortName} ({b.originCountryCode})</span>
                          <ArrowRight className="h-3 w-3" />
                          <span>{b.destPortName} ({b.destCountryCode})</span>
                          <span>·</span>
                          <span className="font-mono">{b.departureDate}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {b.passengersCount}
                          </span>
                          <span>·</span>
                          <span>{Number(b.distanceNm).toLocaleString("en-US")} NM ({b.durationLabel})</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(b.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsd(Number(b.totalUsd))} · {b.currency} {fmtCompact(Number(b.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button size="sm" variant="outline" onClick={() => openPassForBooking(b)}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print QR boarding pass
                      </Button>

                      {b.status === "confirmed" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={checkIn.isPending}
                            onClick={() => checkIn.mutate({ bookingId: b.id })}
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                            Check in
                          </Button>

                          {cancelConfirmId === b.id ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={cancel.isPending}
                                onClick={() => cancel.mutate({ bookingId: b.id })}
                              >
                                Confirm 100% refund
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setCancelConfirmId(null)}>
                                Keep voyage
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
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
