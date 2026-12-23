import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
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
import {
  printCosmeticReceipt,
  type CosmeticAddonItem,
  type CosmeticLineItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";
import type { CosmeticFulfillmentMode } from "@shared/cosmetics";

type TabId = "shop" | "stores" | "orders";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): CosmeticLineItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        brandName: String(r.brandName ?? ""),
        audience: String(r.audience ?? "other"),
        selectedVariant: String(r.selectedVariant ?? ""),
        selectedVolume: String(r.selectedVolume ?? ""),
        safetyStandard: String(r.safetyStandard ?? ""),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function parseAddons(raw: string): CosmeticAddonItem[] {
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
  if (status === "cancelled") return "warn";
  if (status === "delivered") return "mint";
  if (status === "dispatched" || status === "packed") return "gold";
  return "mint";
}

function audienceLabel(aud: string): string {
  if (aud === "male") return "Male";
  if (aud === "female") return "Female";
  if (aud === "child") return "Children";
  return "Other & Unisex";
}

export default function Cosmetics() {
  const utils = trpc.useUtils();
  const catalog = trpc.cosmetics.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.cosmetics.myOrders.useQuery();

  const [tab, setTab] = useState<TabId>("shop");
  const [storeId, setStoreId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [audienceFilter, setAudienceFilter] = useState<string>("all");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [itemSearch, setItemSearch] = useState("");
  const [fulfillmentMode, setFulfillmentMode] = useState<CosmeticFulfillmentMode>("home_delivery");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [variantChoice, setVariantChoice] = useState<Record<string, string>>({});
  const [volumeChoice, setVolumeChoice] = useState<Record<string, string>>({});
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [skinNote, setSkinNote] = useState("");

  // Store directory filters
  const [stQuery, setStQuery] = useState("");
  const [stRegion, setStRegion] = useState("all");
  const [stCountry, setStCountry] = useState("");

  // Feedback
  const [orderError, setOrderError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<NonNullable<typeof myOrders.data>[number] | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  const stores = catalog.data?.stores ?? [];
  const items = catalog.data?.items ?? [];
  const addons = catalog.data?.addons ?? [];
  const brands = catalog.data?.brands ?? [];
  const categories = catalog.data?.categories ?? [];
  const audiences = catalog.data?.audiences ?? [];

  useEffect(() => {
    if (!storeId && stores.length > 0) {
      const cc = catalog.data?.userCountryCode || "IN";
      const match = stores.find((st) => st.countryCode === cc) ?? stores[0];
      if (match) setStoreId(match.storeId);
    }
  }, [storeId, stores, catalog.data?.userCountryCode]);

  useEffect(() => {
    const p = overview.data?.profile;
    if (!p) return;
    if (!recipientName && p.fullName) setRecipientName(p.fullName);
    if (!recipientPhone && p.mobile) setRecipientPhone(p.mobile);
    if (!shippingAddress && p.address) {
      setShippingAddress([p.address, p.city, p.state, p.pinCode].filter(Boolean).join(", "));
    }
  }, [overview.data?.profile]);

  const activeStore = useMemo(
    () => stores.find((st) => st.storeId === storeId) ?? stores[0] ?? null,
    [stores, storeId],
  );

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([sku, quantity]) => {
          const item = items.find((i) => i.sku === sku);
          return {
            sku,
            quantity,
            selectedVariant: variantChoice[sku] || item?.variants[0],
            selectedVolume: volumeChoice[sku] || item?.volumes[0],
          };
        }),
    [cart, items, variantChoice, volumeChoice],
  );

  const addonLines = useMemo(
    () =>
      Object.entries(addonQty)
        .filter(([, qty]) => qty > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [addonQty],
  );

  const quoteQuery = trpc.cosmetics.quote.useQuery(
    {
      storeId: activeStore?.storeId ?? "",
      fulfillmentMode,
      items: cartLines,
      addons: addonLines,
      currency: activeStore?.currency,
    },
    { enabled: Boolean(activeStore && cartLines.length > 0) },
  );

  const orderMutation = trpc.cosmetics.order.useMutation({
    onSuccess: (created) => {
      setLastOrder(created);
      setOrderError(null);
      setCart({});
      setAddonQty({});
      setSkinNote("");
      utils.cosmetics.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setOrderError(e.message),
  });

  const cancelMutation = trpc.cosmetics.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      utils.cosmetics.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (audienceFilter !== "all" && item.audience !== audienceFilter) return false;
      if (brandFilter !== "ALL" && item.brandCode !== brandFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.brandName} ${item.keyActives} ${item.audience} ${item.sku} ${item.safetyStandard} ${item.originNote}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, categoryFilter, audienceFilter, brandFilter, itemSearch]);

  const filteredStores = useMemo(() => {
    const q = stQuery.trim().toLowerCase();
    return stores.filter((st) => {
      if (stRegion !== "all" && st.region !== stRegion) return false;
      if (stCountry && st.countryCode !== stCountry) return false;
      if (!q) return true;
      return `${st.storeName} ${st.brandName} ${st.city} ${st.countryName} ${st.countryCode} ${st.regulatoryStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [stores, stQuery, stRegion, stCountry]);

  function adjustCart(sku: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, Math.min(30, (prev[sku] ?? 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[sku];
      else copy[sku] = next;
      return copy;
    });
  }

  function adjustAddon(sku: string, delta: number) {
    setAddonQty((prev) => {
      const next = Math.max(0, Math.min(10, (prev[sku] ?? 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[sku];
      else copy[sku] = next;
      return copy;
    });
  }

  function handlePrintOrder(row: NonNullable<typeof myOrders.data>[number]) {
    printCosmeticReceipt({
      orderRef: row.orderRef,
      handoverOtp: row.handoverOtp,
      brandName: row.brandName,
      storeName: row.storeName,
      city: row.city,
      countryCode: row.countryCode,
      countryName: row.countryName,
      regulatoryStd: row.regulatoryStd,
      fulfillmentMode: row.fulfillmentMode,
      appointmentDate: row.appointmentDate,
      recipientName: row.recipientName,
      recipientPhone: row.recipientPhone,
      shippingAddress: row.shippingAddress,
      skinNote: row.skinNote,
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
      totalLocal: fmtGcc(Number(row.totalLocal)),
      status: row.status,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country cosmetics & personal care catalog…" />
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

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const totalCartItems = Object.values(cart).reduce((a, b) => a + b, 0);
  const q = quoteQuery.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="195-country global beauty, grooming & personal care"
          title="Cosmetics, Beauty & Care"
          description="Purchase certified skincare, makeup, haircare, fragrance, men's grooming, children's gentle care, and unisex spa essentials across 195 countries — with doorstep delivery, store pickup, or beauty salon appointment booking settled from your GCC wallet."
          action={
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="text-muted-foreground">Wallet:</span>
              <span className="num font-semibold text-mint">{fmtCompact(walletBalance)} GCC</span>
            </div>
          }
        />

        <ProductHeroBanner
          kind="cosmetics"
          eyebrow="Global beauty & personal care"
          title="Skincare, makeup, grooming & fragrances"
          description="Certified beauty houses and salon bookings across 195 countries with GMP-compliant QR tax invoices."
        />

        {/* Key Metrics Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Countries</p>
            <p className="display mt-1 text-[20px] text-foreground">{catalog.data?.totalCountries ?? 195}</p>
            <p className="text-[11px] text-muted-foreground">{stores.length} flagship stores</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Global Brands</p>
            <p className="display mt-1 text-[20px] text-gold-soft">{brands.length}</p>
            <p className="text-[11px] text-muted-foreground">L'Oréal, Sephora, Shiseido, Mustela…</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Catalog Items</p>
            <p className="display mt-1 text-[20px] text-foreground">{items.length}</p>
            <p className="text-[11px] text-muted-foreground">Male, female, children &amp; unisex</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Active Basket</p>
            <p className="display mt-1 text-[20px] text-mint">{totalCartItems}</p>
            <p className="text-[11px] text-muted-foreground">
              {q ? `${fmtGcc(q.totalGcc)} GCC est.` : "Select items below"}
            </p>
          </Panel>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {[
            { id: "shop" as TabId, label: "Shop cosmetics & care", icon: Sparkles },
            { id: "stores" as TabId, label: `195-country stores (${stores.length})`, icon: Store },
            { id: "orders" as TabId, label: `My orders & bookings (${myOrders.data?.length ?? 0})`, icon: ShoppingBag },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex whitespace-nowrap shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                tab === t.id
                  ? "border-mint/50 bg-primary/15 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-3.5 w-3.5 text-mint" />
              {t.label}
            </button>
          ))}
        </div>

        {lastOrder && (
          <Panel className="border-mint/40 bg-primary/10">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                <div>
                  <p className="text-[13.5px] font-semibold text-foreground">
                    Order confirmed — Ref {lastOrder.orderRef}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {lastOrder.itemCount} item(s) at {lastOrder.storeName} ({lastOrder.city}, {lastOrder.countryCode}) · Handover OTP{" "}
                    <span className="num font-semibold text-gold-soft">{lastOrder.handoverOtp}</span> · Settled{" "}
                    <span className="num font-semibold text-mint">{fmtGcc(Number(lastOrder.totalGcc))} GCC</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => handlePrintOrder(lastOrder)}>
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Print tax invoice
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setLastOrder(null)}>
                  Dismiss
                </Button>
              </div>
            </PanelBody>
          </Panel>
        )}

        {/* ── TAB 1: SHOP ──────────────────────────────────────────────────── */}
        {tab === "shop" && (
          <div className="grid gap-6 lg:grid-cols-[1.45fr_0.95fr]">
            <div className="space-y-4">
              {/* Store & filters */}
              <Panel>
                <PanelHeader
                  title="Select store & filters"
                  subtitle="Prices, GMP & regulatory safety standards, VAT/GST, and delivery or salon fees adapt by country."
                />
                <PanelBody className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Country Flagship Store (195)
                      </label>
                      <select
                        value={storeId}
                        onChange={(e) => setStoreId(e.target.value)}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
                      >
                        {stores.map((st) => (
                          <option key={st.storeId} value={st.storeId}>
                            {st.countryName} ({st.countryCode}) — {st.brandName} · {st.city} ({st.taxPct}% tax)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                        Brand
                      </label>
                      <select
                        value={brandFilter}
                        onChange={(e) => setBrandFilter(e.target.value)}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
                      >
                        <option value="ALL">All {brands.length} global brands</option>
                        {brands.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.name} ({b.hqCountry})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {activeStore && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2.5 text-[11.5px] text-muted-foreground">
                      <span>
                        Regulatory: <strong className="text-foreground">{activeStore.regulatoryStd}</strong>
                      </span>
                      <span>Hours: {activeStore.openHours}</span>
                      <span>
                        VAT/GST: <strong className="num text-foreground">{activeStore.taxPct}%</strong>
                      </span>
                      <span>Currency: {activeStore.currency}</span>
                    </div>
                  )}

                  {/* Audience filter: Male / Female / Children / Other & Unisex */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {audiences.map((aud) => (
                      <button
                        key={aud.id}
                        type="button"
                        onClick={() => setAudienceFilter(aud.id)}
                        className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          audienceFilter === aud.id
                            ? "border-gold/50 bg-gold/15 text-gold-soft"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {aud.label}
                      </button>
                    ))}
                  </div>

                  {/* Category filter + search */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter("all")}
                      className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        categoryFilter === "all"
                          ? "border-mint/50 bg-primary/20 text-foreground"
                          : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      All categories
                    </button>
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategoryFilter(c.id)}
                        className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          categoryFilter === c.id
                            ? "border-mint/50 bg-primary/20 text-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Search serums, lipstick, beard oil, SPF, perfume, oud, baby wash, shampoo…"
                      className="pl-9"
                    />
                  </div>
                </PanelBody>
              </Panel>

              {/* Catalog grid */}
              {filteredItems.length === 0 ? (
                <EmptyState
                  icon={<Sparkles className="h-5 w-5" />}
                  title="No cosmetics match your filters"
                  body="Try switching segment, category, or brand to view all male, female, children's, and unisex care items."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredItems.map((item) => {
                    const qty = cart[item.sku] ?? 0;
                    const curVariant = variantChoice[item.sku] || item.variants[0];
                    const curVolume = volumeChoice[item.sku] || item.volumes[0];
                    const volumeIndex = Math.max(0, item.volumes.indexOf(curVolume));
                    const volumeMult = volumeIndex === 0 ? 1 : 1.38;
                    const unitUsd =
                      Math.round(item.basePriceUsd * volumeMult * (activeStore?.priceMultiplier ?? 1) * 100) / 100;
                    return (
                      <Panel key={item.sku} className="group flex flex-col justify-between overflow-hidden p-4">
                        <div>
                          <div className="-mx-4 -mt-4 mb-3 aspect-[16/9] overflow-hidden border-b border-border bg-secondary">
                            <ProductImage
                              kind="cosmetics"
                              alt={`${item.brandName} ${item.name}`}
                              className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                            />
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-gold-soft">
                              {item.brandName}
                            </span>
                            <Badge tone="muted">{audienceLabel(item.audience)}</Badge>
                          </div>
                          <h3 className="mt-1.5 text-[14px] font-semibold leading-snug text-foreground">
                            {item.name}
                          </h3>
                          <p className="mt-1 text-[11.5px] text-muted-foreground">
                            {item.keyActives} · {item.safetyStandard}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground/80">{item.originNote}</p>

                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <div>
                              <label className="mb-0.5 block text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                                Shade / Scent
                              </label>
                              <select
                                value={curVariant}
                                onChange={(e) =>
                                  setVariantChoice((prev) => ({ ...prev, [item.sku]: e.target.value }))
                                }
                                className="w-full rounded border border-border bg-background px-2 py-1 text-[11.5px] text-foreground"
                              >
                                {item.variants.map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-0.5 block text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                                Volume / Pack
                              </label>
                              <select
                                value={curVolume}
                                onChange={(e) =>
                                  setVolumeChoice((prev) => ({ ...prev, [item.sku]: e.target.value }))
                                }
                                className="w-full rounded border border-border bg-background px-2 py-1 text-[11.5px] text-foreground"
                              >
                                {item.volumes.map((vol) => (
                                  <option key={vol} value={vol}>
                                    {vol}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                          <div>
                            <p className="num text-[15px] font-bold text-foreground">{fmtUsdRaw(unitUsd)}</p>
                            <p className="num text-[11px] text-mint">
                              ≈ {fmtGcc(unitUsd / (catalog.data?.coinUsd || 2.5))} GCC
                            </p>
                          </div>
                          {qty === 0 ? (
                            <Button size="sm" onClick={() => adjustCart(item.sku, 1)}>
                              <Plus className="mr-1 h-3.5 w-3.5" />
                              Add
                            </Button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 w-8 p-0"
                                onClick={() => adjustCart(item.sku, -1)}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <span className="num w-6 text-center text-[13px] font-semibold">{qty}</span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 w-8 p-0"
                                onClick={() => adjustCart(item.sku, 1)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Checkout sidebar */}
            <div className="space-y-4">
              <Panel className="sticky top-20">
                <PanelHeader
                  title="Order & salon booking checkout"
                  subtitle="Server-recomputed VAT/GST, FX & GCC settlement."
                />
                <PanelBody className="space-y-4">
                  {/* Fulfillment mode */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                      Fulfillment / booking mode
                    </p>
                    <div className="grid gap-1.5">
                      {[
                        { id: "home_delivery" as CosmeticFulfillmentMode, label: "Home / hotel delivery", icon: Truck, note: "Temperature-safe courier" },
                        { id: "store_pickup" as CosmeticFulfillmentMode, label: "Flagship store pickup", icon: Store, note: "Free counter pickup" },
                        { id: "salon_booking" as CosmeticFulfillmentMode, label: "Beauty salon / specialist booking", icon: Sparkles, note: "+$12 session fee" },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setFulfillmentMode(mode.id)}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[12px] transition-colors ${
                            fulfillmentMode === mode.id
                              ? "border-mint/50 bg-primary/15 text-foreground"
                              : "border-border bg-background/40 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <mode.icon className="h-3.5 w-3.5 text-mint" />
                            {mode.label}
                          </span>
                          <span className="text-[11px] opacity-80">{mode.note}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Add-ons */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                      Gift, consult &amp; transit care add-ons
                    </p>
                    <div className="space-y-1.5">
                      {addons.map((a) => {
                        const qty = addonQty[a.sku] ?? 0;
                        const price = Math.round(a.basePriceUsd * (activeStore?.priceMultiplier ?? 1) * 100) / 100;
                        return (
                          <div
                            key={a.sku}
                            className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5 text-[11.5px]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{a.name}</p>
                              <p className="num text-[10.5px] text-muted-foreground">
                                {fmtUsdRaw(price)} · {a.unitLabel}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => adjustAddon(a.sku, -1)}
                                className="rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
                              >
                                −
                              </button>
                              <span className="num w-4 text-center">{qty}</span>
                              <button
                                type="button"
                                onClick={() => adjustAddon(a.sku, 1)}
                                className="rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Recipient fields */}
                  <div className="space-y-2.5 border-t border-border pt-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">Recipient name</label>
                      <Input
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-muted-foreground">Contact phone</label>
                        <Input
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          placeholder="+1 555 0100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-muted-foreground">
                          {fulfillmentMode === "salon_booking" ? "Salon appointment date" : "Preferred date"}
                        </label>
                        <Input
                          type="date"
                          value={appointmentDate}
                          onChange={(e) => setAppointmentDate(e.target.value)}
                        />
                      </div>
                    </div>
                    {fulfillmentMode === "home_delivery" && (
                      <div>
                        <label className="mb-1 block text-[11px] text-muted-foreground">
                          Delivery address
                        </label>
                        <Input
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          placeholder="Street, apartment, city, postal code"
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-[11px] text-muted-foreground">
                        Skin type / allergy / gift note (optional)
                      </label>
                      <Input
                        value={skinNote}
                        onChange={(e) => setSkinNote(e.target.value)}
                        placeholder="Sensitive skin, fragrance-free request, engraving text…"
                      />
                    </div>
                  </div>

                  {/* Live quote breakdown */}
                  {cartLines.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
                      Add skincare, makeup, grooming, children's care, or fragrances to see a live quote.
                    </p>
                  ) : quoteQuery.isLoading ? (
                    <p className="py-2 text-center text-[12px] text-muted-foreground">Computing quote…</p>
                  ) : q ? (
                    <div className="space-y-1.5 rounded-lg border border-border bg-background/50 p-3 text-[12px]">
                      {q.items.map((li) => (
                        <div
                          key={`${li.sku}-${li.selectedVariant}-${li.selectedVolume}`}
                          className="flex justify-between gap-2 text-[11.5px]"
                        >
                          <span className="truncate text-muted-foreground">
                            {li.quantity}× {li.name} ({li.selectedVariant}, {li.selectedVolume})
                          </span>
                          <span className="num shrink-0">{fmtUsdRaw(li.lineTotalUsd)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between border-t border-border pt-1.5">
                        <span className="text-muted-foreground">Subtotal ({q.itemCount} items)</span>
                        <span className="num">{fmtUsdRaw(q.subtotalUsd)}</span>
                      </div>
                      {q.addonsSubtotalUsd > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Add-ons &amp; care</span>
                          <span className="num">{fmtUsdRaw(q.addonsSubtotalUsd)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          {fulfillmentMode === "salon_booking" ? "Salon booking fee" : "Delivery fee"}
                        </span>
                        <span className="num">{fmtUsdRaw(q.shippingFeeUsd)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">VAT / GST ({q.taxPct}%)</span>
                        <span className="num">{fmtUsdRaw(q.taxUsd)}</span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-1.5 text-[14px] font-bold">
                        <span>Total</span>
                        <span className="num text-mint">{fmtGcc(q.totalGcc)} GCC</span>
                      </div>
                      <p className="num text-right text-[11px] text-muted-foreground">
                        {fmtUsdRaw(q.totalUsd)} · {q.currency} {fmtGcc(q.totalLocal)}
                      </p>
                    </div>
                  ) : null}

                  {orderError && <ErrorNote>{orderError}</ErrorNote>}

                  <Button
                    className="w-full"
                    disabled={cartLines.length === 0 || !activeStore || orderMutation.isPending}
                    onClick={() => {
                      if (!activeStore) return;
                      setOrderError(null);
                      orderMutation.mutate({
                        storeId: activeStore.storeId,
                        fulfillmentMode,
                        appointmentDate: appointmentDate || undefined,
                        items: cartLines,
                        addons: addonLines,
                        recipientName,
                        recipientPhone,
                        shippingAddress: shippingAddress || undefined,
                        skinNote: skinNote || undefined,
                        currency: activeStore.currency,
                      });
                    }}
                  >
                    {orderMutation.isPending
                      ? "Processing GCC payment…"
                      : q
                        ? `Pay ${fmtGcc(q.totalGcc)} GCC & confirm`
                        : "Confirm order"}
                  </Button>
                  <p className="text-[11px] text-muted-foreground">
                    100% instant GCC refund if cancelled before packing begins.
                  </p>
                </PanelBody>
              </Panel>
            </div>
          </div>
        )}

        {/* ── TAB 2: 195-COUNTRY STORES ────────────────────────────────────── */}
        {tab === "stores" && (
          <div className="space-y-4">
            <Panel>
              <PanelBody className="grid gap-3 sm:grid-cols-3">
                <Input
                  value={stQuery}
                  onChange={(e) => setStQuery(e.target.value)}
                  placeholder="Search city, country, brand, or GMP standard…"
                />
                <select
                  value={stRegion}
                  onChange={(e) => setStRegion(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
                >
                  <option value="all">All regions</option>
                  {["Asia", "Europe", "Africa", "North America", "South America", "Oceania"].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={stCountry}
                  onChange={(e) => setStCountry(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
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

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStores.map((st) => (
                <Panel key={st.storeId} className="flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-gold-soft">
                        {st.brandName}
                      </span>
                      <Badge tone={st.isFlagship ? "mint" : "muted"}>
                        {st.countryCode}
                      </Badge>
                    </div>
                    <h3 className="mt-1 text-[14px] font-semibold text-foreground">{st.storeName}</h3>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      {st.city}, {st.countryName} · {st.region}
                    </p>
                    <p className="mt-2 text-[11.5px] text-muted-foreground">
                      Standard: {st.regulatoryStd}
                    </p>
                    <p className="num mt-0.5 text-[11px] text-muted-foreground">
                      Tax: {st.taxPct}% · Shipping: {fmtUsdRaw(st.deliveryFeeUsd)} · {st.openHours}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => {
                      setStoreId(st.storeId);
                      setTab("shop");
                    }}
                  >
                    Shop this store
                  </Button>
                </Panel>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 3: MY ORDERS ─────────────────────────────────────────────── */}
        {tab === "orders" && (
          <div className="space-y-3">
            {myOrders.isLoading ? (
              <Loading label="Loading your cosmetics orders & bookings…" />
            ) : !myOrders.data || myOrders.data.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag className="h-5 w-5" />}
                title="No cosmetics orders or salon bookings yet"
                body="Orders for male, female, children's, and unisex cosmetics, fragrances, and salon visits appear here with printable QR invoices."
                action={
                  <Button size="sm" onClick={() => setTab("shop")}>
                    Browse catalog
                  </Button>
                }
              />
            ) : (
              myOrders.data.map((row) => {
                const parsed = parseItems(row.itemsJson);
                return (
                  <Panel key={row.id}>
                    <PanelBody className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-foreground">{row.orderRef}</span>
                            <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                            <span className="text-[11.5px] text-muted-foreground">
                              OTP: <strong className="num text-gold-soft">{row.handoverOtp}</strong>
                            </span>
                          </div>
                          <p className="mt-1 text-[12.5px] text-foreground">
                            {row.storeName} · {row.city}, {row.countryName}
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">
                            {row.fulfillmentMode.replace(/_/g, " ")} · {row.itemCount} item(s) · {row.regulatoryStd}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="num text-[15px] font-bold text-mint">{fmtGcc(Number(row.totalGcc))} GCC</p>
                          <p className="num text-[11.5px] text-muted-foreground">
                            {fmtUsdRaw(Number(row.totalUsd))} · {row.currency} {fmtGcc(Number(row.totalLocal))}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2 text-[11.5px] text-muted-foreground">
                        {parsed.map((i, idx) => (
                          <span key={`${row.id}-${i.sku}-${idx}`}>
                            {i.quantity}× {i.name} ({i.selectedVariant}, {i.selectedVolume})
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <span className="text-[11px] text-muted-foreground">
                          Placed {new Date(row.createdAt).toLocaleString()}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => handlePrintOrder(row)}>
                            <Printer className="mr-1.5 h-3.5 w-3.5" />
                            Print QR invoice
                          </Button>
                          {row.status === "confirmed" &&
                            (cancelConfirmId === row.id ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={cancelMutation.isPending}
                                  onClick={() => cancelMutation.mutate({ orderId: row.id })}
                                >
                                  Confirm 100% refund
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setCancelConfirmId(null)}>
                                  Keep
                                </Button>
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setCancelConfirmId(row.id)}
                              >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Cancel &amp; refund
                              </Button>
                            ))}
                        </div>
                      </div>
                    </PanelBody>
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
