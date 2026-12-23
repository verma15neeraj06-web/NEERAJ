import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardPlus,
  Hospital,
  Minus,
  Package,
  Pill,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Snowflake,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { ProductImage, type ProductMediaKey } from "@/components/gcc/ProductMedia";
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
import {
  printHealthcareReceipt,
  type HealthcareAddonItem,
  type HealthcareLineItem,
} from "@/lib/print";
import { fmtGcc } from "@shared/gcc";
import type {
  HealthcareCategoryId,
  HealthcareFacilityType,
  HealthcareFulfillmentMode,
} from "@shared/healthcare";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11.5px] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function parseItems(raw: string): HealthcareLineItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as HealthcareLineItem[]) : [];
  } catch {
    return [];
  }
}

function parseAddons(raw: string): HealthcareAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as HealthcareAddonItem[]) : [];
  } catch {
    return [];
  }
}

function mediaForCategory(cat: HealthcareCategoryId): ProductMediaKey {
  if (cat === "hospital_care") return "hospital";
  if (cat === "clinic_consult" || cat === "diagnostics_lab") return "clinic";
  if (cat === "wholesale_bulk") return "medical_wholesale";
  return "pharmacy";
}

function mediaForFacilityType(ft: HealthcareFacilityType): ProductMediaKey {
  if (ft === "hospital") return "hospital";
  if (ft === "clinic") return "clinic";
  if (ft === "wholesale_agency") return "medical_wholesale";
  return "pharmacy";
}

function iconForFacilityType(ft: HealthcareFacilityType) {
  if (ft === "hospital") return Hospital;
  if (ft === "clinic") return Stethoscope;
  if (ft === "wholesale_agency") return Package;
  return Pill;
}

function defaultFulfillmentForType(ft: HealthcareFacilityType): HealthcareFulfillmentMode {
  if (ft === "hospital") return "hospital_visit";
  if (ft === "clinic") return "clinic_appointment";
  if (ft === "wholesale_agency") return "wholesale_freight";
  return "pharmacy_pickup";
}

const FULFILLMENT_LABELS: { id: HealthcareFulfillmentMode; label: string }[] = [
  { id: "hospital_visit", label: "Hospital admission / check-in" },
  { id: "clinic_appointment", label: "Clinic / lab appointment" },
  { id: "pharmacy_pickup", label: "Medical store pickup" },
  { id: "home_delivery", label: "Home courier delivery" },
  { id: "wholesale_freight", label: "WHO GDP wholesale freight" },
];

export default function Healthcare() {
  const utils = trpc.useUtils();
  const catalog = trpc.healthcare.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.healthcare.myOrders.useQuery();

  const initialType = useMemo<HealthcareFacilityType | "all">(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("type");
      if (p === "hospital" || p === "clinic" || p === "medical_store" || p === "wholesale_agency") {
        return p;
      }
    } catch {
      // ignore SSR / URL errors
    }
    return "all";
  }, []);

  const [regionFilter, setRegionFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [facilityTypeFilter, setFacilityTypeFilter] = useState<HealthcareFacilityType | "all">(initialType);
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [facilitySearch, setFacilitySearch] = useState("");
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>("");

  const [categoryFilter, setCategoryFilter] = useState<HealthcareCategoryId | "all">("all");
  const [itemSearch, setItemSearch] = useState("");

  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedAddons, setSelectedAddons] = useState<Record<string, boolean>>({});
  const [fulfillmentMode, setFulfillmentMode] = useState<HealthcareFulfillmentMode>("clinic_appointment");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [prescriptionRef, setPrescriptionRef] = useState("");
  const [patientOrBuyerName, setPatientOrBuyerName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [clinicalNote, setClinicalNote] = useState("");
  const [currencyOverride, setCurrencyOverride] = useState("");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [lastOrderRef, setLastOrderRef] = useState<string | null>(null);

  const facilities = catalog.data?.facilities ?? [];
  const items = catalog.data?.items ?? [];
  const addons = catalog.data?.addons ?? [];
  const groups = catalog.data?.groups ?? [];
  const categories = catalog.data?.categories ?? [];
  const facilityTypes = catalog.data?.facilityTypes ?? [];

  const regions = useMemo(
    () => Array.from(new Set(facilities.map((f) => f.region))).sort(),
    [facilities],
  );

  const countryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of facilities) {
      if (regionFilter !== "all" && f.region !== regionFilter) continue;
      map.set(f.countryCode, f.countryName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [facilities, regionFilter]);

  const filteredFacilities = useMemo(() => {
    const q = facilitySearch.trim().toLowerCase();
    return facilities.filter((f) => {
      if (regionFilter !== "all" && f.region !== regionFilter) return false;
      if (countryFilter !== "ALL" && f.countryCode !== countryFilter) return false;
      if (facilityTypeFilter !== "all" && f.facilityType !== facilityTypeFilter) return false;
      if (groupFilter !== "ALL" && f.groupCode !== groupFilter) return false;
      if (!q) return true;
      return `${f.facilityName} ${f.groupName} ${f.city} ${f.countryName} ${f.regulatorStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [facilities, regionFilter, countryFilter, facilityTypeFilter, groupFilter, facilitySearch]);

  useEffect(() => {
    if (selectedFacilityId && filteredFacilities.some((f) => f.facilityId === selectedFacilityId)) return;
    if (!catalog.data) return;
    const preferred =
      filteredFacilities.find((f) => f.countryCode === catalog.data.userCountryCode) ??
      filteredFacilities.find((f) => f.isFlagship) ??
      filteredFacilities[0];
    if (preferred) {
      setSelectedFacilityId(preferred.facilityId);
      setFulfillmentMode(defaultFulfillmentForType(preferred.facilityType));
    }
  }, [filteredFacilities, selectedFacilityId, catalog.data]);

  useEffect(() => {
    if (!patientOrBuyerName && overview.data?.profile?.fullName) {
      setPatientOrBuyerName(overview.data.profile.fullName);
    }
  }, [overview.data, patientOrBuyerName]);

  const activeFacility = useMemo(
    () => facilities.find((f) => f.facilityId === selectedFacilityId) ?? null,
    [facilities, selectedFacilityId],
  );

  const visibleItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.groupName} ${item.dosageOrSpec} ${item.regulatoryCode} ${item.accreditationStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, categoryFilter, itemSearch]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [cart],
  );

  const addonLines = useMemo(
    () =>
      Object.entries(selectedAddons)
        .filter(([, on]) => on)
        .map(([sku]) => ({ sku, quantity: 1 })),
    [selectedAddons],
  );

  const effectiveCurrency = (currencyOverride || activeFacility?.currency || "USD").toUpperCase();

  const quoteQuery = trpc.healthcare.quote.useQuery(
    {
      facilityId: activeFacility?.facilityId ?? "",
      fulfillmentMode,
      items: cartLines,
      addons: addonLines,
      currency: effectiveCurrency,
    },
    { enabled: Boolean(activeFacility && cartLines.length > 0) },
  );

  const placeOrder = trpc.healthcare.order.useMutation({
    onSuccess: (created) => {
      setCheckoutError(null);
      setLastOrderRef(created.orderRef);
      setCart({});
      setSelectedAddons({});
      setClinicalNote("");
      setPrescriptionRef("");
      void utils.healthcare.myOrders.invalidate();
      void utils.wallet.overview.invalidate();
      void utils.wallet.ledger.invalidate();
    },
    onError: (err) => setCheckoutError(err.message),
  });

  const cancelOrder = trpc.healthcare.cancel.useMutation({
    onSuccess: () => {
      void utils.healthcare.myOrders.invalidate();
      void utils.wallet.overview.invalidate();
      void utils.wallet.ledger.invalidate();
    },
  });

  function updateCart(sku: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, Math.min(100, (prev[sku] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[sku];
        return copy;
      }
      return { ...prev, [sku]: next };
    });
  }

  function handleSelectFacility(facilityId: string) {
    setSelectedFacilityId(facilityId);
    const f = facilities.find((x) => x.facilityId === facilityId);
    if (f) {
      setFulfillmentMode(defaultFulfillmentForType(f.facilityType));
    }
  }

  function handleSubmitOrder() {
    setCheckoutError(null);
    if (!activeFacility) {
      setCheckoutError("Select a hospital, clinic, medical store, or wholesale agency first.");
      return;
    }
    if (cartLines.length === 0) {
      setCheckoutError("Add at least one care package, scan, medicine, device, or wholesale crate.");
      return;
    }
    placeOrder.mutate({
      facilityId: activeFacility.facilityId,
      fulfillmentMode,
      appointmentDate: appointmentDate || undefined,
      prescriptionRef: prescriptionRef || undefined,
      items: cartLines,
      addons: addonLines,
      patientOrBuyerName: patientOrBuyerName.trim(),
      recipientPhone: recipientPhone.trim(),
      shippingAddress: shippingAddress.trim() || undefined,
      clinicalNote: clinicalNote.trim() || undefined,
      currency: effectiveCurrency,
    });
  }

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const cartTotalItems = cartLines.reduce((s, l) => s + l.quantity, 0);
  const needsAddress =
    fulfillmentMode === "home_delivery" || fulfillmentMode === "wholesale_freight";

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country hospitals, clinics, pharmacies & wholesale agencies…" />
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
          eyebrow="195-country global healthcare network · JCI · NABH · WHO GPP · WHO GDP"
          title="Hospitals, Clinics, Medical Stores & Wholesale Agencies"
          description="Book accredited hospital packages, outpatient consultations, ISO 15189 lab scans, prescription refills, medical devices, and cold-chain B2B wholesale crates settled directly from your GCC wallet with printable QR authorizations and invoices."
        />

        {/* 4-pillar visual showcase */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {facilityTypes.map((ft) => {
            const mediaKey = mediaForFacilityType(ft.id);
            const Icon = iconForFacilityType(ft.id);
            const active = facilityTypeFilter === ft.id;
            return (
              <button
                key={ft.id}
                type="button"
                onClick={() => {
                  setFacilityTypeFilter(active ? "all" : ft.id);
                  if (ft.id === "hospital") setCategoryFilter("hospital_care");
                  else if (ft.id === "clinic") setCategoryFilter("clinic_consult");
                  else if (ft.id === "medical_store") setCategoryFilter("pharmacy_rx");
                  else setCategoryFilter("wholesale_bulk");
                }}
                className={`group overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? "border-primary ring-2 ring-primary/30 bg-card"
                    : "border-border bg-card hover:border-primary/45"
                }`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-secondary">
                  <ProductImage
                    kind={mediaKey}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-white">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                      <Icon className="h-3.5 w-3.5 text-amber-300" />
                      {ft.shortLabel}
                    </span>
                    <span className="text-[10.5px] text-white/80">
                      {active ? "Selected" : "Filter"}
                    </span>
                  </div>
                </div>
                <div className="p-3">
                  <p className="text-[12px] font-medium text-foreground">{ft.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{ft.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* KPI strip */}
        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Wallet balance" value={`${fmtGcc(walletBalance)} GCC`} tone="mint" />
            <Stat label="Countries covered" value={`${catalog.data?.totalCountries ?? 195}`} />
            <Stat label="Accredited facilities" value={`${catalog.data?.totalFacilities ?? 195}`} tone="gold" />
            <Stat label="Items in cart" value={String(cartTotalItems)} />
          </PanelBody>
        </Panel>

        {lastOrderRef && (
          <Panel className="border-emerald-500/40 bg-emerald-500/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] text-emerald-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>
                  Order <strong className="num">{lastOrderRef}</strong> confirmed and settled from your GCC wallet. Scroll to your orders below to print the QR authorization &amp; invoice.
                </span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setLastOrderRef(null)}>
                Dismiss
              </Button>
            </PanelBody>
          </Panel>
        )}

        {/* Facility selector */}
        <Panel>
          <PanelHeader
            title="1. Select hospital, clinic, medical store, or wholesale agency"
            subtitle="Filter across 195 countries, regions, regulators (FDA, EMA, MHRA, CDSCO, HSA, DHA, WHO GDP), and accredited global groups."
          />
          <PanelBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={facilitySearch}
                  onChange={(e) => setFacilitySearch(e.target.value)}
                  placeholder="Search facility, city, regulator, group…"
                  className="pl-9"
                />
              </div>
              <select
                value={regionFilter}
                onChange={(e) => {
                  setRegionFilter(e.target.value);
                  setCountryFilter("ALL");
                }}
                className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
              >
                <option value="all">All regions</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
              >
                <option value="ALL">All 195 countries</option>
                {countryOptions.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
              >
                <option value="ALL">All 24 networks</option>
                {groups.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
              <div className="space-y-2">
                <label className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                  Matching facilities ({filteredFacilities.length})
                </label>
                <select
                  value={selectedFacilityId}
                  onChange={(e) => handleSelectFacility(e.target.value)}
                  className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-[13px] text-foreground"
                >
                  {filteredFacilities.map((f) => (
                    <option key={f.facilityId} value={f.facilityId}>
                      {f.facilityName} · {f.city}, {f.countryCode} ({f.facilityType.replace(/_/g, " ")})
                    </option>
                  ))}
                </select>
              </div>
              {activeFacility && (
                <div className="rounded-lg border border-border bg-secondary/40 p-3 text-[12px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{activeFacility.groupName}</span>
                    <Badge tone="mint">{activeFacility.facilityType.replace(/_/g, " ")}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {activeFacility.city}, {activeFacility.countryName} · {activeFacility.openHours}
                    {activeFacility.emergency24x7 ? " · ER 24×7" : ""}
                  </p>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    Regulator: <span className="text-foreground">{activeFacility.regulatorStd}</span> · Medical VAT/GST{" "}
                    <span className="num text-foreground">{activeFacility.taxPct}%</span>
                  </p>
                </div>
              )}
            </div>
          </PanelBody>
        </Panel>

        {/* Catalog & Cart layout */}
        <div className="grid gap-6 xl:grid-cols-[1fr_370px]">
          <div className="space-y-4">
            <Panel>
              <PanelHeader
                title="2. Choose care packages, consultations, labs, medicines, devices & bulk supply"
                subtitle="Prices automatically adjust to your selected country's local healthcare multiplier and medical VAT/GST."
              />
              <PanelBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      categoryFilter === "all"
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All ({items.length})
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                        categoryFilter === cat.id
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Search treatment, medicine, lab test, ICD-10, CPT, ATC, HS code…"
                    className="pl-9"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {visibleItems.map((item) => {
                    const mult = activeFacility?.priceMultiplier ?? 1;
                    const unitUsd = Math.round(item.basePriceUsd * mult * 100) / 100;
                    const coinUsd = catalog.data?.coinUsd ?? 2.5;
                    const unitGcc = unitUsd / coinUsd;
                    const qty = cart[item.sku] ?? 0;

                    return (
                      <div
                        key={item.sku}
                        className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/40"
                      >
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-secondary">
                          <ProductImage
                            kind={mediaForCategory(item.category)}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                          <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[11px] text-white/95">
                            <span className="font-medium">{item.accreditationStd}</span>
                            <span className="num font-mono text-amber-200">{item.regulatoryCode}</span>
                          </div>
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                              {item.groupName}
                            </p>
                            <h4 className="mt-1 text-[14px] font-semibold leading-snug text-foreground">
                              {item.name}
                            </h4>
                            <p className="mt-1 text-[12px] text-muted-foreground">{item.dosageOrSpec}</p>
                            <p className="mt-1 text-[11.5px] text-muted-foreground">{item.packOrUnit}</p>
                            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                              {item.prescriptionRequired && (
                                <span className="inline-flex items-center gap-1 text-amber-300">
                                  <ClipboardPlus className="h-3 w-3" /> Rx required
                                </span>
                              )}
                              {item.coldChain && (
                                <span className="inline-flex items-center gap-1 text-sky-300">
                                  <Snowflake className="h-3 w-3" /> Cold-chain 2–8°C
                                </span>
                              )}
                              {!item.prescriptionRequired && !item.coldChain && (
                                <span className="inline-flex items-center gap-1 text-mint">
                                  <ShieldCheck className="h-3 w-3" /> Direct booking / OTC
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                            <div>
                              <p className="num text-[14.5px] font-bold text-foreground">
                                {fmtUsdRaw(unitUsd)}
                              </p>
                              <p className="num text-[11.5px] text-mint">
                                {fmtGcc(unitGcc)} GCC
                              </p>
                            </div>
                            {qty === 0 ? (
                              <Button size="sm" onClick={() => updateCart(item.sku, 1)}>
                                <Plus className="mr-1 h-3.5 w-3.5" /> Add
                              </Button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => updateCart(item.sku, -1)}>
                                  <Minus className="h-3.5 w-3.5" />
                                </Button>
                                <span className="num w-7 text-center text-[13px] font-semibold">{qty}</span>
                                <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => updateCart(item.sku, 1)}>
                                  <Plus className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </PanelBody>
            </Panel>
          </div>

          {/* Checkout panel */}
          <div className="space-y-4">
            <Panel className="xl:sticky xl:top-20">
              <PanelHeader
                title="3. Summary & checkout"
                subtitle="Atomic GCC settlement with 100% cancel-refund before verification or dispatch."
                action={<ShoppingCart className="h-4 w-4 text-mint" />}
              />
              <PanelBody className="space-y-4">
                {cartLines.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-[12.5px] text-muted-foreground">
                    Add hospital care, lab tests, medicines, devices, or wholesale medical crates to calculate your live quote.
                  </p>
                ) : (
                  <div className="space-y-2 border-b border-border pb-3">
                    {cartLines.map((line) => {
                      const it = items.find((x) => x.sku === line.sku);
                      if (!it) return null;
                      return (
                        <div key={line.sku} className="flex items-center justify-between gap-2 text-[12px]">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{it.name}</p>
                            <p className="text-[11px] text-muted-foreground">Qty {line.quantity}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateCart(line.sku, -line.quantity)}
                            className="shrink-0 text-muted-foreground hover:text-red-400"
                            aria-label={`Remove ${it.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <Field label="Fulfillment / appointment mode">
                  <select
                    value={fulfillmentMode}
                    onChange={(e) => setFulfillmentMode(e.target.value as HealthcareFulfillmentMode)}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
                  >
                    {FULFILLMENT_LABELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="space-y-1.5">
                  <p className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Clinical &amp; logistics add-ons
                  </p>
                  {addons.map((addon) => (
                    <label key={addon.sku} className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5 text-[12px]">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedAddons[addon.sku])}
                          onChange={(e) =>
                            setSelectedAddons((prev) => ({ ...prev, [addon.sku]: e.target.checked }))
                          }
                        />
                        <span className="text-foreground">{addon.name}</span>
                      </span>
                      <span className="num shrink-0 text-[11px] text-muted-foreground">
                        +{fmtUsdRaw(addon.basePriceUsd * (activeFacility?.priceMultiplier ?? 1))}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  <Field label="Patient / authorized buyer name">
                    <Input
                      value={patientOrBuyerName}
                      onChange={(e) => setPatientOrBuyerName(e.target.value)}
                      placeholder="Full legal name"
                    />
                  </Field>
                  <Field label="Contact phone (with country code)">
                    <Input
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </Field>
                  <Field label="Preferred date (optional)">
                    <Input
                      type="date"
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                    />
                  </Field>
                  <Field label="Prescription / clinic Rx reference (optional)">
                    <Input
                      value={prescriptionRef}
                      onChange={(e) => setPrescriptionRef(e.target.value)}
                      placeholder="e.g. RX-2026-4812"
                    />
                  </Field>
                  {needsAddress && (
                    <Field label="Delivery / warehouse receiving address">
                      <Input
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Street, city, postal code, country"
                      />
                    </Field>
                  )}
                  <Field label="Clinical / wholesale note (optional)">
                    <Input
                      value={clinicalNote}
                      onChange={(e) => setClinicalNote(e.target.value)}
                      placeholder="Allergies, batch expiry, cold-chain dock…"
                    />
                  </Field>
                  <Field label="Display currency">
                    <select
                      value={effectiveCurrency}
                      onChange={(e) => setCurrencyOverride(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
                    >
                      {["USD", "EUR", "GBP", "INR", "AED", "SGD", "JPY", "AUD", "CAD", "CHF"].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      {activeFacility &&
                        !["USD", "EUR", "GBP", "INR", "AED", "SGD", "JPY", "AUD", "CAD", "CHF"].includes(activeFacility.currency) && (
                          <option value={activeFacility.currency}>{activeFacility.currency}</option>
                        )}
                    </select>
                  </Field>
                </div>

                {quoteQuery.data && (
                  <div className="space-y-1.5 rounded-lg border border-border bg-secondary/40 p-3 text-[12px]">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="num">{fmtUsdRaw(quoteQuery.data.subtotalUsd)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Add-ons</span>
                      <span className="num">{fmtUsdRaw(quoteQuery.data.addonsSubtotalUsd)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Delivery / freight</span>
                      <span className="num">{fmtUsdRaw(quoteQuery.data.shippingFeeUsd)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Medical VAT / GST ({quoteQuery.data.taxPct}%)</span>
                      <span className="num">{fmtUsdRaw(quoteQuery.data.taxUsd)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-2 text-[13.5px] font-bold">
                      <span>Total GCC</span>
                      <span className="num text-mint">{fmtGcc(quoteQuery.data.totalGcc)} GCC</span>
                    </div>
                    <p className="num text-right text-[11.5px] text-muted-foreground">
                      {fmtUsdRaw(quoteQuery.data.totalUsd)} · {quoteQuery.data.currency}{" "}
                      {quoteQuery.data.totalLocal.toFixed(2)}
                    </p>
                  </div>
                )}

                {checkoutError && <ErrorNote>{checkoutError}</ErrorNote>}

                <Button
                  className="w-full"
                  size="lg"
                  disabled={placeOrder.isPending || cartLines.length === 0 || !activeFacility}
                  onClick={handleSubmitOrder}
                >
                  {placeOrder.isPending ? "Settling from GCC wallet…" : "Confirm & pay with GCC"}
                </Button>
              </PanelBody>
            </Panel>
          </div>
        </div>

        {/* Order History */}
        <Panel>
          <PanelHeader
            title="My hospital, clinic, pharmacy & wholesale orders"
            subtitle="Print QR-verified authorizations, lab slips, pharmacy receipts, or WHO GDP wholesale manifests."
          />
          <PanelBody>
            {(myOrders.data?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Stethoscope className="h-5 w-5" />}
                title="No healthcare orders yet"
                body="Book a hospital package, clinic visit, diagnostic lab panel, medicine refill, device, or B2B wholesale crate above."
              />
            ) : (
              <div className="space-y-3">
                {myOrders.data!.map((row) => (
                  <div key={row.id} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="num text-[14px] font-bold text-foreground">{row.orderRef}</span>
                          <Badge tone={row.status === "cancelled" ? "warn" : row.status === "completed" ? "mint" : "gold"}>
                            {row.status}
                          </Badge>
                          <span className="text-[11.5px] text-muted-foreground">
                            Auth: <strong className="num text-gold-soft">{row.authCode}</strong>
                          </span>
                          <span className="text-[11.5px] text-muted-foreground">
                            OTP: <strong className="num text-mint">{row.handoverOtp}</strong>
                          </span>
                        </div>
                        <p className="mt-1 text-[12.5px] text-foreground">
                          {row.facilityName} · {row.city}, {row.countryName} ({row.countryCode})
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {row.facilityType.replace(/_/g, " ")} · {row.fulfillmentMode.replace(/_/g, " ")} ·{" "}
                          {row.itemCount} item(s) · {row.regulatorStd}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="num text-[15px] font-bold text-mint">{fmtGcc(Number(row.totalGcc))} GCC</p>
                        <p className="num text-[11.5px] text-muted-foreground">
                          {fmtUsdRaw(Number(row.totalUsd))} · {row.currency} {Number(row.totalLocal).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          printHealthcareReceipt({
                            orderRef: row.orderRef,
                            authCode: row.authCode,
                            handoverOtp: row.handoverOtp,
                            facilityName: row.facilityName,
                            facilityType: row.facilityType,
                            groupName: row.groupName,
                            city: row.city,
                            countryCode: row.countryCode,
                            countryName: row.countryName,
                            regulatorStd: row.regulatorStd,
                            fulfillmentMode: row.fulfillmentMode,
                            appointmentDate: row.appointmentDate,
                            prescriptionRef: row.prescriptionRef,
                            requiresPrescription: Boolean(row.requiresPrescription),
                            coldChainRequired: Boolean(row.coldChainRequired),
                            patientOrBuyerName: row.patientOrBuyerName,
                            recipientPhone: row.recipientPhone,
                            shippingAddress: row.shippingAddress,
                            clinicalNote: row.clinicalNote,
                            items: parseItems(row.itemsJson),
                            addons: parseAddons(row.addonsJson),
                            subtotalUsd: fmtUsdRaw(Number(row.subtotalUsd)),
                            addonsSubtotalUsd: fmtUsdRaw(Number(row.addonsSubtotalUsd)),
                            shippingFeeUsd: fmtUsdRaw(Number(row.shippingFeeUsd)),
                            taxPct: Number(row.taxPct),
                            taxUsd: fmtUsdRaw(Number(row.taxUsd)),
                            currency: row.currency,
                            totalGcc: fmtGcc(Number(row.totalGcc)),
                            totalUsd: fmtUsdRaw(Number(row.totalUsd)),
                            totalLocal: Number(row.totalLocal).toFixed(2),
                            status: row.status,
                          })
                        }
                      >
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print QR receipt
                      </Button>

                      {row.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-auto"
                          disabled={cancelOrder.isPending}
                          onClick={() => cancelOrder.mutate({ orderId: row.id })}
                        >
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Cancel (100% refund)
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
