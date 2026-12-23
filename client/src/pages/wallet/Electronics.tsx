import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Globe2,
  Headphones,
  Laptop,
  Monitor,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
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
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  printElectronicsReceipt,
  type ElectronicsAddonItem,
  type ElectronicsLineItem,
} from "@/lib/print";
import { COUNTRIES, fmtGcc } from "@shared/gcc";
import type { ElectronicsCategoryId, ElectronicsFulfillmentMode } from "@shared/electronics";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): ElectronicsLineItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as ElectronicsLineItem[]) : [];
  } catch {
    return [];
  }
}

function parseAddons(raw: string): ElectronicsAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as ElectronicsAddonItem[]) : [];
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

function CategoryIcon({ id, className = "h-3.5 w-3.5" }: { id: ElectronicsCategoryId | "all"; className?: string }) {
  if (id === "laptops") return <Laptop className={className} />;
  if (id === "desktops") return <Monitor className={className} />;
  if (id === "tablets_accessories") return <Headphones className={className} />;
  if (id === "all") return <Cpu className={className} />;
  return <Smartphone className={className} />;
}

interface CartRow {
  sku: string;
  quantity: number;
  selectedStorage: string;
  selectedColor: string;
}

export default function Electronics() {
  const utils = trpc.useUtils();
  const catalog = trpc.electronics.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.electronics.myOrders.useQuery();

  const [tab, setTab] = useState<"shop" | "orders">("shop");
  const [regionFilter, setRegionFilter] = useState("all");
  const [countryCode, setCountryCode] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ElectronicsCategoryId | "all">("all");
  const [brandFilter, setBrandFilter] = useState("ALL");
  const [itemQuery, setItemQuery] = useState("");
  const [storageChoice, setStorageChoice] = useState<Record<string, string>>({});
  const [colorChoice, setColorChoice] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartRow[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [fulfillmentMode, setFulfillmentMode] = useState<ElectronicsFulfillmentMode>("home_delivery");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [deviceNote, setDeviceNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (catalog.data && !countryCode) {
      setCountryCode(catalog.data.userCountryCode || "IN");
    }
  }, [catalog.data, countryCode]);

  useEffect(() => {
    const prof = overview.data?.profile;
    if (prof?.fullName && !recipientName) setRecipientName(prof.fullName);
    if (prof?.mobile && !recipientPhone) setRecipientPhone(prof.mobile);
  }, [overview.data, recipientName, recipientPhone]);

  const stores = catalog.data?.stores ?? [];
  const items = catalog.data?.items ?? [];
  const brands = catalog.data?.brands ?? [];
  const categories = catalog.data?.categories ?? [];
  const addons = catalog.data?.addons ?? [];

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return stores.filter((st) => {
      if (countryCode && countryCode !== "ALL" && st.countryCode !== countryCode) return false;
      if (regionFilter !== "all" && st.region.toLowerCase() !== regionFilter.toLowerCase()) return false;
      if (!q) return true;
      return `${st.storeName} ${st.brandName} ${st.city} ${st.countryName} ${st.countryCode} ${st.safetyStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [stores, countryCode, regionFilter, storeQuery]);

  useEffect(() => {
    if (filteredStores.length === 0) {
      if (selectedStoreId) setSelectedStoreId("");
      return;
    }
    if (!filteredStores.some((s) => s.storeId === selectedStoreId)) {
      setSelectedStoreId(filteredStores[0].storeId);
    }
  }, [filteredStores, selectedStoreId]);

  const selectedStore = useMemo(
    () => stores.find((s) => s.storeId === selectedStoreId) ?? null,
    [stores, selectedStoreId],
  );

  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "all" && it.category !== categoryFilter) return false;
      if (brandFilter !== "ALL" && it.brandCode !== brandFilter) return false;
      if (!q) return true;
      return `${it.name} ${it.brandName} ${it.processorSpec} ${it.displaySpec} ${it.connectivity} ${it.safetyStandard} ${it.originNote}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, categoryFilter, brandFilter, itemQuery]);

  const quote = trpc.electronics.quote.useQuery(
    {
      storeId: selectedStoreId,
      fulfillmentMode,
      items: cart,
      addons: selectedAddons.map((sku) => ({ sku, quantity: 1 })),
      currency: selectedStore?.currency,
    },
    { enabled: Boolean(selectedStoreId && cart.length > 0) },
  );

  const orderMut = trpc.electronics.order.useMutation({
    onSuccess: (res) => {
      setError(null);
      setNotice(
        `Order ${res.orderRef} confirmed! Warranty Serial: ${res.warrantySerial} · Handover OTP: ${res.handoverOtp}. Print your QR tax & warranty invoice under My Orders.`,
      );
      setCart([]);
      setSelectedAddons([]);
      setDeviceNote("");
      utils.electronics.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      setTab("orders");
    },
    onError: (e) => setError(e.message),
  });

  const cancelMut = trpc.electronics.cancel.useMutation({
    onSuccess: (res) => {
      setCancelConfirmId(null);
      setError(null);
      setNotice(`Order ${res.orderRef} cancelled — ${fmtGcc(Number(res.refundedGcc))} GCC refunded to your wallet.`);
      utils.electronics.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setError(e.message),
  });

  function addToCart(sku: string) {
    const item = items.find((i) => i.sku === sku);
    if (!item) return;
    const selectedStorage = storageChoice[sku] ?? item.storageOptions[0];
    const selectedColor = colorChoice[sku] ?? item.colorOptions[0];
    setCart((prev) => {
      const idx = prev.findIndex(
        (r) =>
          r.sku === sku &&
          r.selectedStorage === selectedStorage &&
          r.selectedColor === selectedColor,
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + 1) };
        return next;
      }
      return [...prev, { sku, quantity: 1, selectedStorage, selectedColor }];
    });
  }

  function updateCartQty(idx: number, delta: number) {
    setCart((prev) =>
      prev
        .map((r, i) => (i === idx ? { ...r, quantity: r.quantity + delta } : r))
        .filter((r) => r.quantity > 0),
    );
  }

  function toggleAddon(sku: string) {
    setSelectedAddons((prev) =>
      prev.includes(sku) ? prev.filter((id) => id !== sku) : [...prev, sku],
    );
  }

  function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!selectedStoreId || cart.length === 0) {
      setError("Select an authorized tech hub and add at least one device to your cart.");
      return;
    }
    orderMut.mutate({
      storeId: selectedStoreId,
      fulfillmentMode,
      appointmentDate: appointmentDate.trim() || undefined,
      items: cart,
      addons: selectedAddons.map((sku) => ({ sku, quantity: 1 })),
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      shippingAddress: fulfillmentMode === "home_delivery" ? shippingAddress.trim() : undefined,
      deviceNote: deviceNote.trim() || undefined,
      currency: selectedStore?.currency,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country phones, laptops & computing catalog…" />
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

  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const totalGcc = Number(quote.data?.totalGcc ?? 0);
  const canAfford = totalGcc > 0 && balance >= totalGcc;
  const orders = myOrders.data ?? [];
  const totalCartItems = cart.reduce((s, r) => s + r.quantity, 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="195-country mobile phones, laptops & computing storefront"
          title="Phones, Android, Laptops & Computers"
          description="Purchase unlocked smartphones, Android flagships, rugged & feature phones, laptops, desktop workstations, tablets, and accessories across 195 countries using your GCC wallet — with local compliance certification, warranty serials, and QR tax invoices."
        />

        <div className="grid gap-4 md:grid-cols-2">
          <ProductHeroBanner
            kind="mobile"
            eyebrow="Mobile companies & smartphones"
            title="Android & flagship mobile phones"
            description="Unlocked 5G handsets, dual-SIM phones, rugged devices, and manufacturer warranties across 195 countries."
          />
          <ProductHeroBanner
            kind="computer"
            eyebrow="Computer companies & workstations"
            title="Laptops, desktops & tablets"
            description="Ultrabooks, creator monitors, office PCs, and global Care+ protection settled directly in GCC."
          />
        </div>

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
              hint="BIS, FCC, CE, UKCA, KC"
            />
            <Stat
              label="Authorized hubs"
              value={String(catalog.data?.totalStores ?? 0)}
              tone="gold"
              hint={`${brands.length} global brands`}
            />
            <Stat
              label="Cart / Orders"
              value={`${totalCartItems} / ${orders.length}`}
              hint="12–36m global warranty"
            />
          </PanelBody>
        </Panel>

        <div className="flex items-start gap-3 rounded-lg border border-mint/25 bg-mint/5 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
          <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
          <p>
            <strong className="text-foreground">Built-in Settlement &amp; Buyer Protection:</strong> Purchases debit
            your GCC wallet atomically, issue a unique Warranty Serial &amp; Handover OTP, and queue directly in the
            Admin Console for packing &amp; insured dispatch. Cancel anytime prior to packing for an instant 100% GCC
            refund.
          </p>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-mint/30 bg-mint/10 px-4 py-3 text-[12.5px] text-mint">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant={tab === "shop" ? "default" : "outline"} size="sm" onClick={() => setTab("shop")}>
            <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
            Shop devices ({totalCartItems})
          </Button>
          <Button variant={tab === "orders" ? "default" : "outline"} size="sm" onClick={() => setTab("orders")}>
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            My orders &amp; warranties ({orders.length})
          </Button>
        </div>

        {tab === "shop" ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              {/* Store Selector */}
              <Panel>
                <PanelHeader
                  title="1. Choose country & authorized tech hub"
                  subtitle="Prices, regional compliance standards, and VAT/GST adjust automatically to your selected store."
                />
                <PanelBody className="space-y-3">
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
                      <Label className="text-[12px]">Search city / hub / std</Label>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          value={storeQuery}
                          onChange={(e) => setStoreQuery(e.target.value)}
                          placeholder="Mumbai, BIS, FCC, Tokyo…"
                          className="pl-8 text-[12.5px]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid max-h-[210px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {filteredStores.slice(0, 60).map((st) => {
                      const active = selectedStoreId === st.storeId;
                      return (
                        <button
                          key={st.storeId}
                          type="button"
                          onClick={() => setSelectedStoreId(st.storeId)}
                          className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? "border-mint/50 bg-primary/15"
                              : "border-border bg-card hover:bg-secondary/50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-foreground">{st.storeName}</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {st.city}, {st.countryName} · {st.safetyStd}
                            </p>
                          </div>
                          <Badge tone={st.isFlagship ? "gold" : "muted"}>{st.taxPct}% tax</Badge>
                        </button>
                      );
                    })}
                  </div>
                </PanelBody>
              </Panel>

              {/* Catalog Filter + Device Grid */}
              <Panel>
                <PanelHeader
                  title="2. Browse phones, Android, laptops & computers"
                  subtitle={`${filteredItems.length} of ${items.length} certified global models`}
                />
                <PanelBody className="space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter("all")}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                        categoryFilter === "all"
                          ? "border-mint/50 bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      <CategoryIcon id="all" /> All ({items.length})
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                          categoryFilter === cat.id
                            ? "border-mint/50 bg-primary/15 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-secondary"
                        }`}
                      >
                        <CategoryIcon id={cat.id} /> {cat.shortLabel}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        value={itemQuery}
                        onChange={(e) => setItemQuery(e.target.value)}
                        placeholder="Search iPhone, Galaxy, Pixel, MacBook, ThinkPad…"
                        className="pl-8 text-[12.5px]"
                      />
                    </div>
                    <select
                      value={brandFilter}
                      onChange={(e) => setBrandFilter(e.target.value)}
                      className="h-9 w-full rounded-md border border-border bg-background px-3 text-[12.5px] text-foreground"
                    >
                      <option value="ALL">All brands ({brands.length})</option>
                      {brands.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name} ({b.hqCountry})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {filteredItems.map((it) => {
                      const selStorage = storageChoice[it.sku] ?? it.storageOptions[0];
                      const selColor = colorChoice[it.sku] ?? it.colorOptions[0];
                      const sIdx = Math.max(0, it.storageOptions.indexOf(selStorage));
                      const sMult = sIdx === 0 ? 1 : sIdx === 1 ? 1.14 : sIdx === 2 ? 1.3 : 1.48;
                      const estUsd = it.basePriceUsd * sMult * (selectedStore?.priceMultiplier ?? 1);
                      const mediaKind =
                        it.category === "laptops" ||
                        it.category === "desktops" ||
                        it.category === "tablets_accessories"
                          ? "computer"
                          : "mobile";
                      return (
                        <div
                          key={it.sku}
                          className="group flex flex-col justify-between overflow-hidden rounded-lg border border-border bg-card"
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-secondary">
                            <ProductImage
                              kind={mediaKind}
                              alt={`${it.brandName} ${it.name}`}
                              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                            />
                          </div>
                          <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-gold-soft">
                                  {it.brandName} · {it.warrantyMonths}m warranty
                                </p>
                                <p className="text-[13.5px] font-semibold leading-snug text-foreground">
                                  {it.name}
                                </p>
                              </div>
                              <p className="num shrink-0 text-[13.5px] font-bold text-mint">
                                {fmtUsdRaw(estUsd)}
                              </p>
                            </div>
                            <p className="text-[11.5px] text-muted-foreground">
                              {it.processorSpec} · {it.displaySpec}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {it.connectivity} · {it.safetyStandard}
                            </p>
                            <p className="text-[11px] text-foreground/80">{it.originNote}</p>
                          </div>

                          <div className="space-y-2 border-t border-border pt-2.5">
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={selStorage}
                                onChange={(e) =>
                                  setStorageChoice((prev) => ({ ...prev, [it.sku]: e.target.value }))
                                }
                                className="h-8 rounded border border-border bg-background px-2 text-[11.5px] text-foreground"
                              >
                                {it.storageOptions.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={selColor}
                                onChange={(e) =>
                                  setColorChoice((prev) => ({ ...prev, [it.sku]: e.target.value }))
                                }
                                className="h-8 rounded border border-border bg-background px-2 text-[11.5px] text-foreground"
                              >
                                {it.colorOptions.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="w-full"
                              onClick={() => addToCart(it.sku)}
                            >
                              <Plus className="mr-1.5 h-3.5 w-3.5" />
                              Add to cart
                            </Button>
                          </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </PanelBody>
              </Panel>
            </div>

            {/* Sticky Cart & Checkout */}
            <form onSubmit={handleCheckout} className="space-y-4 lg:sticky lg:top-6 lg:self-start">
              <Panel>
                <PanelHeader
                  title={`Cart (${totalCartItems})`}
                  subtitle={selectedStore ? `${selectedStore.city}, ${selectedStore.countryCode}` : "Select a store"}
                />
                <PanelBody className="space-y-4 text-[12.5px]">
                  {cart.length === 0 ? (
                    <p className="text-muted-foreground">
                      Add any mobile phone, Android flagship, laptop, desktop computer, or accessory to begin checkout.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {cart.map((row, idx) => {
                        const spec = items.find((i) => i.sku === row.sku);
                        return (
                          <li
                            key={`${row.sku}-${row.selectedStorage}-${row.selectedColor}`}
                            className="flex items-start justify-between gap-2 rounded-md border border-border bg-secondary/30 p-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-medium text-foreground">
                                {spec?.name ?? row.sku}
                              </p>
                              <p className="text-[10.5px] text-muted-foreground">
                                {row.selectedStorage} · {row.selectedColor}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, -1)}
                                className="h-6 w-6 rounded border border-border text-xs hover:bg-secondary"
                              >
                                -
                              </button>
                              <span className="num w-5 text-center text-[11.5px]">{row.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, 1)}
                                className="h-6 w-6 rounded border border-border text-xs hover:bg-secondary"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                onClick={() => updateCartQty(idx, -row.quantity)}
                                className="ml-0.5 p-1 text-muted-foreground hover:text-destructive-foreground"
                                aria-label="Remove item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {cart.length > 0 && (
                    <>
                      <div className="space-y-1.5 border-t border-border pt-3">
                        <Label className="text-[11.5px]">Care+ &amp; accessories</Label>
                        <div className="max-h-[150px] space-y-1 overflow-y-auto pr-1">
                          {addons.map((a) => {
                            const checked = selectedAddons.includes(a.sku);
                            return (
                              <label
                                key={a.sku}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded border border-border/70 px-2 py-1.5 text-[11px] hover:bg-secondary/40"
                              >
                                <span className="flex items-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleAddon(a.sku)}
                                    className="accent-emerald-500"
                                  />
                                  <span className="text-foreground/90">{a.name}</span>
                                </span>
                                <span className="num shrink-0 text-gold-soft">
                                  ${(a.basePriceUsd * (selectedStore?.priceMultiplier ?? 1)).toFixed(0)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-border pt-3">
                        <Label className="text-[11.5px]">Fulfillment</Label>
                        <select
                          value={fulfillmentMode}
                          onChange={(e) => setFulfillmentMode(e.target.value as ElectronicsFulfillmentMode)}
                          className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[12px] text-foreground"
                        >
                          <option value="home_delivery">Insured courier delivery</option>
                          <option value="store_pickup">Flagship store pickup (OTP)</option>
                          <option value="trade_in_appointment">In-store trade-in &amp; setup</option>
                        </select>
                        {fulfillmentMode === "trade_in_appointment" && (
                          <Input
                            type="date"
                            value={appointmentDate}
                            onChange={(e) => setAppointmentDate(e.target.value)}
                            className="h-8 text-[12px]"
                          />
                        )}
                        <Input
                          required
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="Full name (warranty owner) *"
                          className="h-8 text-[12px]"
                        />
                        <Input
                          required
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          placeholder="Contact phone *"
                          className="h-8 text-[12px]"
                        />
                        {fulfillmentMode === "home_delivery" && (
                          <Input
                            required
                            value={shippingAddress}
                            onChange={(e) => setShippingAddress(e.target.value)}
                            placeholder="Full insured delivery address *"
                            className="h-8 text-[12px]"
                          />
                        )}
                        <Input
                          value={deviceNote}
                          onChange={(e) => setDeviceNote(e.target.value)}
                          placeholder="Trade-in model, keyboard layout or note (optional)"
                          className="h-8 text-[12px]"
                        />
                      </div>

                      {quote.data && (
                        <dl className="space-y-1.5 border-t border-border pt-3 text-[12px]">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Devices ({quote.data.itemCount})</dt>
                            <dd className="num text-foreground">{fmtUsdRaw(quote.data.subtotalUsd)}</dd>
                          </div>
                          {quote.data.addonsSubtotalUsd > 0 && (
                            <div className="flex justify-between">
                              <dt className="text-muted-foreground">Protection &amp; add-ons</dt>
                              <dd className="num text-foreground">{fmtUsdRaw(quote.data.addonsSubtotalUsd)}</dd>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Insured delivery</dt>
                            <dd className="num text-foreground">{fmtUsdRaw(quote.data.shippingFeeUsd)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">VAT / GST ({quote.data.taxPct}%)</dt>
                            <dd className="num text-foreground">{fmtUsdRaw(quote.data.taxUsd)}</dd>
                          </div>
                          <div className="flex justify-between border-t border-border pt-2 text-[14px] font-bold">
                            <dt className="text-foreground">Total (GCC)</dt>
                            <dd className="num text-mint">{fmtGcc(quote.data.totalGcc)} GCC</dd>
                          </div>
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <dt>USD / Local FX</dt>
                            <dd className="num">
                              {fmtUsdRaw(quote.data.totalUsd)} · {quote.data.currency}{" "}
                              {Number(quote.data.totalLocal).toFixed(2)}
                            </dd>
                          </div>
                        </dl>
                      )}

                      {!canAfford && quote.data && (
                        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
                          Insufficient balance: {fmtGcc(totalGcc)} GCC required, {fmtGcc(balance)} GCC available.
                        </p>
                      )}

                      <Button
                        type="submit"
                        className="w-full"
                        disabled={!canAfford || orderMut.isPending || !quote.data}
                      >
                        <ShoppingCart className="mr-1.5 h-4 w-4" />
                        {orderMut.isPending ? "Placing order…" : `Buy now · ${fmtGcc(totalGcc)} GCC`}
                      </Button>
                    </>
                  )}
                </PanelBody>
              </Panel>
            </form>
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Laptop className="h-5 w-5" />}
            title="No electronics orders yet"
            body="Your purchased mobile phones, Android smartphones, laptops, desktops, and warranty certificates across 195 countries will appear here."
            action={
              <Button size="sm" onClick={() => setTab("shop")}>
                Browse devices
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
                        <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                        <span className="text-[11.5px] text-muted-foreground">
                          Warranty: <strong className="num text-gold-soft">{row.warrantySerial}</strong>
                        </span>
                        <span className="text-[11.5px] text-muted-foreground">
                          OTP: <strong className="num text-mint">{row.handoverOtp}</strong>
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-foreground">
                        {row.storeName} · {row.city}, {row.countryName} ({row.countryCode})
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {row.fulfillmentMode.replace(/_/g, " ")} · {row.itemCount} device(s) · {row.safetyStd}
                      </p>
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
                      variant="outline"
                      onClick={() =>
                        printElectronicsReceipt({
                          orderRef: row.orderRef,
                          warrantySerial: row.warrantySerial,
                          handoverOtp: row.handoverOtp,
                          brandName: row.brandName,
                          storeName: row.storeName,
                          city: row.city,
                          countryCode: row.countryCode,
                          countryName: row.countryName,
                          safetyStd: row.safetyStd,
                          fulfillmentMode: row.fulfillmentMode,
                          appointmentDate: row.appointmentDate,
                          recipientName: row.recipientName,
                          recipientPhone: row.recipientPhone,
                          shippingAddress: row.shippingAddress,
                          deviceNote: row.deviceNote,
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
                      Print warranty invoice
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
      </div>
    </AppShell>
  );
}
