import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  CheckCircle2,
  Coins,
  Globe2,
  KeyRound,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBasket,
  Store,
  Trash2,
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
import { Label } from "@/components/ui/label";
import { printGroceryReceipt, type GroceryReceiptItem } from "@/lib/print";
import {
  GROCERY_FULFILMENT_BY_ID,
  unitPriceForStoreUsd,
  type GroceryCategoryId,
  type GroceryFulfilmentMode,
} from "@shared/groceries";
import { COUNTRIES, fmtGcc, fmtUsd } from "@shared/gcc";

type ViewTab = "shop" | "stores" | "orders";

const REGION_FILTERS = [
  "All",
  "Africa",
  "Asia",
  "Europe",
  "North America",
  "South America",
  "Oceania",
] as const;

const DELIVERY_WINDOWS = [
  "Express (25–45 min)",
  "Today · 14:00 – 16:00",
  "Today · 18:00 – 20:00",
  "Tomorrow · 09:00 – 11:00",
  "Tomorrow · 17:00 – 19:00",
];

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

function parseReceiptItems(raw: string): GroceryReceiptItem[] {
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

function statusBadgeTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "delivered") return "mint";
  if (status === "cancelled") return "warn";
  if (status === "out_for_delivery" || status === "packed") return "gold";
  return "mint";
}

export default function Groceries() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const catalog = trpc.groceries.catalog.useQuery();
  const myOrders = trpc.groceries.myOrders.useQuery();

  const [tab, setTab] = useState<ViewTab>("shop");
  const [selectedStoreId, setSelectedStoreId] = useState<string>("");
  const [category, setCategory] = useState<GroceryCategoryId | "all">("all");
  const [productQuery, setProductQuery] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<string>("All");
  const [countryFilter, setCountryFilter] = useState<string>("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [fulfilmentMode, setFulfilmentMode] = useState<GroceryFulfilmentMode>("express_delivery");
  const [deliveryWindow, setDeliveryWindow] = useState<string>(DELIVERY_WINDOWS[0]);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [orderError, setOrderError] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<{
    id: string;
    orderRef: string;
    deliveryOtp: string;
    storeName: string;
    chainName: string;
    city: string;
    countryCode: string;
    countryName: string;
    fulfilmentLabel: string;
    deliveryAddress: string;
    deliveryWindow: string;
    recipientName: string;
    recipientPhone: string;
    itemsJson: string;
    subtotalUsd: unknown;
    deliveryFeeUsd: unknown;
    taxUsd: unknown;
    currency: string;
    totalGcc: unknown;
    totalUsd: unknown;
    totalLocal: unknown;
    status: string;
  } | null>(null);

  const stores = catalog.data?.stores ?? [];
  const products = catalog.data?.products ?? [];
  const categories = catalog.data?.categories ?? [];
  const coinUsd = catalog.data?.coinUsd ?? 2.5;
  const profileCountryCode = overview.data?.profile?.countryCode ?? catalog.data?.userCountryCode ?? "IN";

  // Pick home-country flagship store automatically on first load.
  useEffect(() => {
    if (selectedStoreId || stores.length === 0) return;
    const match = stores.find((s) => s.countryCode === profileCountryCode) ?? stores[0];
    if (match) setSelectedStoreId(match.storeId);
  }, [selectedStoreId, stores, profileCountryCode]);

  useEffect(() => {
    if (!recipientName && overview.data?.profile?.fullName) {
      setRecipientName(overview.data.profile.fullName);
    }
    if (!recipientPhone && overview.data?.profile?.mobile) {
      setRecipientPhone(overview.data.profile.mobile);
    }
    if (!deliveryAddress && overview.data?.profile?.address) {
      setDeliveryAddress(overview.data.profile.address);
    }
  }, [overview.data, recipientName, recipientPhone, deliveryAddress]);

  const activeStore = useMemo(
    () => stores.find((s) => s.storeId === selectedStoreId) ?? stores[0] ?? null,
    [stores, selectedStoreId],
  );

  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [cart],
  );

  const quoteQuery = trpc.groceries.quote.useQuery(
    {
      storeId: activeStore?.storeId ?? "",
      items: cartItems,
      fulfilmentMode,
      currency: activeStore?.currency ?? "USD",
    },
    {
      enabled: Boolean(activeStore && cartItems.length > 0),
    },
  );

  const placeOrder = trpc.groceries.placeOrder.useMutation({
    onSuccess: (order) => {
      setPlacedOrder(order);
      setCart({});
      setOrderError(null);
      utils.wallet.overview.invalidate();
      utils.groceries.myOrders.invalidate();
    },
    onError: (err) => setOrderError(err.message),
  });

  const confirmDelivery = trpc.groceries.confirmDelivery.useMutation({
    onSuccess: () => utils.groceries.myOrders.invalidate(),
    onError: (err) => setOrderError(err.message),
  });

  const cancelOrder = trpc.groceries.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      setOrderError(null);
      utils.wallet.overview.invalidate();
      utils.groceries.myOrders.invalidate();
    },
    onError: (err) => setOrderError(err.message),
  });

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return `${p.name} ${p.sku} ${p.unitLabel} ${p.originNote}`.toLowerCase().includes(q);
    });
  }, [products, category, productQuery]);

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return stores.filter((s) => {
      if (regionFilter !== "All" && s.region !== regionFilter) return false;
      if (countryFilter && s.countryCode !== countryFilter) return false;
      if (!q) return true;
      return `${s.storeName} ${s.chainName} ${s.city} ${s.district} ${s.countryName} ${s.countryCode}`
        .toLowerCase()
        .includes(q);
    });
  }, [stores, regionFilter, countryFilter, storeQuery]);

  const localCartTotals = useMemo(() => {
    if (!activeStore) return { itemCount: 0, subtotalUsd: 0, deliveryFeeUsd: 0, taxUsd: 0, totalUsd: 0, totalGcc: 0 };
    let itemCount = 0;
    let subtotalUsd = 0;
    for (const { sku, quantity } of cartItems) {
      const prod = products.find((p) => p.sku === sku);
      if (!prod) continue;
      itemCount += quantity;
      subtotalUsd += unitPriceForStoreUsd(prod, activeStore) * quantity;
    }
    subtotalUsd = Math.round(subtotalUsd * 100) / 100;
    const spec = GROCERY_FULFILMENT_BY_ID[fulfilmentMode];
    const deliveryFeeUsd =
      itemCount === 0 || fulfilmentMode === "store_pickup" || subtotalUsd >= 45
        ? 0
        : Math.round(spec.baseFeeUsd * Math.max(0.5, Math.min(1.3, activeStore.priceMultiplier)) * 100) / 100;
    const taxUsd = Math.round(((subtotalUsd * activeStore.taxPct) / 100) * 100) / 100;
    const totalUsd = Math.round((subtotalUsd + deliveryFeeUsd + taxUsd) * 100) / 100;
    const totalGcc = Math.round((totalUsd / coinUsd) * 10000) / 10000;
    return { itemCount, subtotalUsd, deliveryFeeUsd, taxUsd, totalUsd, totalGcc };
  }, [activeStore, cartItems, products, fulfilmentMode, coinUsd]);

  const walletBal = Number(overview.data?.wallet?.balance ?? 0);
  const displayQuote = quoteQuery.data;
  const effectiveGcc = displayQuote?.totalGcc ?? localCartTotals.totalGcc;
  const effectiveUsd = displayQuote?.totalUsd ?? localCartTotals.totalUsd;

  function adjustQty(sku: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, Math.min(50, (prev[sku] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[sku];
        return copy;
      }
      return { ...prev, [sku]: next };
    });
  }

  function handleCheckout() {
    if (!activeStore || cartItems.length === 0) return;
    setOrderError(null);
    placeOrder.mutate({
      storeId: activeStore.storeId,
      items: cartItems,
      fulfilmentMode,
      deliveryAddress:
        fulfilmentMode === "store_pickup"
          ? `${activeStore.storeName}, ${activeStore.district}, ${activeStore.city}`
          : deliveryAddress,
      deliveryWindow:
        fulfilmentMode === "store_pickup" ? "Ready in 15 min (Pickup Desk)" : deliveryWindow,
      recipientName,
      recipientPhone,
      currency: activeStore.currency,
    });
  }

  function printOrder(o: {
    orderRef: string;
    deliveryOtp: string;
    chainName: string;
    storeName: string;
    city: string;
    countryCode: string;
    countryName: string;
    fulfilmentLabel: string;
    deliveryAddress: string;
    deliveryWindow: string;
    recipientName: string;
    recipientPhone: string;
    itemsJson: string;
    subtotalUsd: unknown;
    deliveryFeeUsd: unknown;
    taxUsd: unknown;
    currency: string;
    totalGcc: unknown;
    totalUsd: unknown;
    totalLocal: unknown;
    status: string;
  }) {
    printGroceryReceipt({
      orderRef: o.orderRef,
      deliveryOtp: o.deliveryOtp,
      chainName: o.chainName,
      storeName: o.storeName,
      city: o.city,
      countryCode: o.countryCode,
      countryName: o.countryName,
      fulfilmentLabel: o.fulfilmentLabel,
      deliveryAddress: o.deliveryAddress,
      deliveryWindow: o.deliveryWindow,
      recipientName: o.recipientName,
      recipientPhone: o.recipientPhone,
      items: parseReceiptItems(o.itemsJson),
      subtotalUsd: fmtUsd(Number(o.subtotalUsd ?? 0)),
      deliveryFeeUsd: fmtUsd(Number(o.deliveryFeeUsd ?? 0)),
      taxUsd: fmtUsd(Number(o.taxUsd ?? 0)),
      currency: o.currency,
      totalGcc: fmtGcc(Number(o.totalGcc ?? 0)),
      totalUsd: fmtUsd(Number(o.totalUsd ?? 0)),
      totalLocal: fmtGcc(Number(o.totalLocal ?? 0)),
      status: o.status,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell variant="consumer">
        <Loading label="Loading 195-country global grocery network…" />
      </AppShell>
    );
  }

  if (catalog.error) {
    return (
      <AppShell variant="consumer">
        <ErrorNote>{catalog.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const ordersList = myOrders.data ?? [];

  return (
    <AppShell variant="consumer">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global retail clearing · 195 countries"
          title="Grocery stores & supermarkets"
          description={`Shop fresh produce, pantry staples, dairy, beverages, and household essentials at ${stores.length} stores across all ${COUNTRIES.length} countries — settled directly from your GCC wallet with printable QR tax receipts.`}
        />

        <ProductHeroBanner
          kind="grocery"
          eyebrow="Fresh produce & daily essentials"
          title="195-country supermarkets & grocery stores"
          description="Express delivery or store pickup across 201 global stores with transparent VAT/GST quotes and printable QR receipts."
        />

        {/* Wallet & Active Store Bar */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="px-4 py-3.5">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Available balance
            </p>
            <p className="display mt-1 text-[19px] text-foreground">{fmtGcc(walletBal)} GCC</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {fmtUsd(walletBal * coinUsd)} USD eq.
            </p>
          </Panel>
          <Panel className="px-4 py-3.5">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Active store
            </p>
            <p className="mt-1 truncate text-[14px] font-semibold text-foreground">
              {activeStore?.chainName ?? "—"}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
              {activeStore ? `${activeStore.city}, ${activeStore.countryName}` : "Select a store"}
            </p>
          </Panel>
          <Panel className="px-4 py-3.5">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Coverage
            </p>
            <p className="display mt-1 text-[19px] text-foreground">{COUNTRIES.length}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              countries · {stores.length} active stores
            </p>
          </Panel>
          <Panel className="px-4 py-3.5">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Basket total
            </p>
            <p className="display mt-1 text-[19px] text-gold-soft">{fmtGcc(effectiveGcc)} GCC</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {localCartTotals.itemCount} items · {fmtUsd(effectiveUsd)}
            </p>
          </Panel>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          {[
            { id: "shop" as ViewTab, label: `Shop & basket (${localCartTotals.itemCount})`, icon: ShoppingBasket },
            { id: "stores" as ViewTab, label: `195-country stores (${stores.length})`, icon: Store },
            { id: "orders" as ViewTab, label: `My orders (${ordersList.length})`, icon: Truck },
          ].map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={tab === t.id ? "default" : "outline"}
              onClick={() => setTab(t.id)}
              className="whitespace-nowrap shrink-0"
            >
              <t.icon className="mr-1.5 h-3.5 w-3.5" />
              {t.label}
            </Button>
          ))}
        </div>

        {orderError && <ErrorNote>{orderError}</ErrorNote>}

        {/* Order Confirmation Banner */}
        {placedOrder && (
          <Panel className="border-mint/50 bg-mint/5">
            <PanelBody className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="flex items-center gap-2 text-[14px] font-semibold text-mint">
                  <CheckCircle2 className="h-4 w-4" />
                  Grocery order confirmed · {placedOrder.orderRef}
                </p>
                <p className="text-[12.5px] text-muted-foreground">
                  {placedOrder.chainName} ({placedOrder.city}, {placedOrder.countryName}) ·{" "}
                  {placedOrder.fulfilmentLabel} · Paid{" "}
                  <strong className="text-foreground">
                    {fmtGcc(Number(placedOrder.totalGcc))} GCC
                  </strong>
                </p>
                <p className="flex items-center gap-1.5 text-[12px] text-foreground">
                  <KeyRound className="h-3.5 w-3.5 text-gold-soft" />
                  Handover OTP: <span className="font-mono font-bold">{placedOrder.deliveryOtp}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => printOrder(placedOrder)}>
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Print tax receipt
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTab("orders")}>
                  View orders
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPlacedOrder(null)}>
                  Dismiss
                </Button>
              </div>
            </PanelBody>
          </Panel>
        )}

        {/* ── SHOP & BASKET TAB ───────────────────────────────────────────── */}
        {tab === "shop" && (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            {/* Left: Store Picker + Products */}
            <div className="space-y-4">
              <Panel>
                <PanelBody className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Country &amp; flagship supermarket</Label>
                    <select
                      value={activeStore?.storeId ?? ""}
                      onChange={(e) => {
                        setSelectedStoreId(e.target.value);
                        setPlacedOrder(null);
                      }}
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                    >
                      {stores.map((s) => (
                        <option key={s.storeId} value={s.storeId}>
                          {s.countryName} ({s.countryCode}) — {s.chainName} · {s.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Search groceries</Label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={productQuery}
                        onChange={(e) => setProductQuery(e.target.value)}
                        placeholder="Apples, rice, milk, coffee, detergent…"
                        className="pl-8"
                      />
                    </div>
                  </div>
                </PanelBody>
              </Panel>

              {/* Category strip */}
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={category === "all" ? "default" : "outline"}
                  onClick={() => setCategory("all")}
                  className="whitespace-nowrap shrink-0"
                >
                  All ({products.length})
                </Button>
                {categories.map((cat) => (
                  <Button
                    key={cat.id}
                    type="button"
                    size="sm"
                    variant={category === cat.id ? "default" : "outline"}
                    onClick={() => setCategory(cat.id)}
                    className="whitespace-nowrap shrink-0"
                  >
                    {cat.label}
                  </Button>
                ))}
              </div>

              {/* Products Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredProducts.map((product) => {
                  const qty = cart[product.sku] ?? 0;
                  const unitUsd = activeStore
                    ? unitPriceForStoreUsd(product, activeStore)
                    : product.basePriceUsd;
                  const unitGcc = unitUsd / coinUsd;

                  return (
                    <Panel
                      key={product.sku}
                      className={`group overflow-hidden p-4 transition-colors ${qty > 0 ? "border-mint/50" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                          <ProductImage
                            kind="grocery"
                            alt={product.name}
                            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.06]"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                            {product.originNote}
                          </p>
                          <h3 className="mt-0.5 text-[14px] font-semibold text-foreground">
                            {product.name}
                          </h3>
                          <p className="mt-0.5 text-[12px] text-muted-foreground">
                            {product.unitLabel} · <span className="font-mono">{product.sku}</span>
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="display text-[15px] text-gold-soft">
                            {fmtGcc(unitGcc)} GCC
                          </p>
                          <p className="text-[11px] text-muted-foreground">{fmtUsd(unitUsd)}</p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                        <span className="text-[11px] text-muted-foreground">
                          {activeStore ? `${activeStore.chainName}` : "In stock"}
                        </span>
                        {qty === 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => adjustQty(product.sku, 1)}
                          >
                            <Plus className="mr-1 h-3.5 w-3.5" />
                            Add
                          </Button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              aria-label={`Remove one ${product.name}`}
                              onClick={() => adjustQty(product.sku, -1)}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="w-6 text-center font-mono text-[13px] font-semibold">
                              {qty}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="default"
                              className="h-7 w-7"
                              aria-label={`Add one ${product.name}`}
                              onClick={() => adjustQty(product.sku, 1)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </Panel>
                  );
                })}
              </div>
              {filteredProducts.length === 0 && (
                <EmptyState
                  icon={<ShoppingBasket className="h-5 w-5" />}
                  title="No matching groceries"
                  body="Try clearing the search filter or choosing another category."
                />
              )}
            </div>

            {/* Right: Basket & Checkout */}
            <div className="space-y-4">
              <Panel className="sticky top-20">
                <PanelHeader
                  title="Checkout basket"
                  subtitle={
                    activeStore
                      ? `${activeStore.storeName} · ${activeStore.expressEtaMin} min ETA`
                      : "Select a store"
                  }
                />
                <PanelBody className="space-y-4">
                  {/* Fulfilment mode */}
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Fulfilment</Label>
                    <select
                      value={fulfilmentMode}
                      onChange={(e) => setFulfilmentMode(e.target.value as GroceryFulfilmentMode)}
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-[12.5px] text-foreground"
                    >
                      {(catalog.data?.fulfilmentModes ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} · {m.etaLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Items summary */}
                  {cartItems.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border p-4 text-center text-[12.5px] text-muted-foreground">
                      Add everyday items to your basket to calculate GCC &amp; local currency totals.
                    </p>
                  ) : (
                    <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                      {cartItems.map(({ sku, quantity }) => {
                        const p = products.find((x) => x.sku === sku);
                        if (!p || !activeStore) return null;
                        const lineUsd = unitPriceForStoreUsd(p, activeStore) * quantity;
                        return (
                          <div
                            key={sku}
                            className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/40 px-2.5 py-2 text-[12px]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{p.name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {quantity} × {fmtUsd(unitPriceForStoreUsd(p, activeStore))}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="font-mono font-semibold">{fmtUsd(lineUsd)}</span>
                              <button
                                type="button"
                                onClick={() => adjustQty(sku, -quantity)}
                                aria-label={`Remove ${p.name}`}
                                className="rounded p-1 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Recipient & delivery fields */}
                  <div className="space-y-2.5 border-t border-border pt-3">
                    <div className="space-y-1">
                      <Label className="text-[11.5px]">Recipient name</Label>
                      <Input
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11.5px]">Mobile number</Label>
                      <Input
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                    {fulfilmentMode !== "store_pickup" && (
                      <>
                        <div className="space-y-1">
                          <Label className="text-[11.5px]">Delivery address</Label>
                          <Input
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Street, apartment, city, postal code"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11.5px]">Time slot</Label>
                          <select
                            value={deliveryWindow}
                            onChange={(e) => setDeliveryWindow(e.target.value)}
                            className="h-9 w-full rounded-md border border-input bg-card px-3 text-[12.5px] text-foreground"
                          >
                            {DELIVERY_WINDOWS.map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Totals breakdown */}
                  <div className="space-y-1.5 border-t border-border pt-3 text-[12.5px]">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.subtotalUsd ?? localCartTotals.subtotalUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Delivery fee {localCartTotals.subtotalUsd >= 45 ? "(Free over $45)" : ""}</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.deliveryFeeUsd ?? localCartTotals.deliveryFeeUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>VAT / Tax ({activeStore?.taxPct ?? 0}%)</span>
                      <span className="font-mono">
                        {fmtUsd(displayQuote?.taxUsd ?? localCartTotals.taxUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-2 text-[14px] font-bold text-foreground">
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
                      cartItems.length === 0 ||
                      !activeStore ||
                      placeOrder.isPending ||
                      effectiveGcc > walletBal
                    }
                    onClick={handleCheckout}
                  >
                    <Coins className="mr-1.5 h-4 w-4" />
                    {placeOrder.isPending
                      ? "Processing GCC settlement…"
                      : effectiveGcc > walletBal
                        ? "Insufficient GCC balance"
                        : `Pay ${fmtGcc(effectiveGcc)} GCC`}
                  </Button>

                  {effectiveGcc > walletBal && cartItems.length > 0 && (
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

        {/* ── 195-COUNTRY STORES TAB ──────────────────────────────────────── */}
        {tab === "stores" && (
          <div className="space-y-4">
            <Panel>
              <PanelBody className="grid gap-3 md:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={storeQuery}
                    onChange={(e) => setStoreQuery(e.target.value)}
                    placeholder="Search store, chain, city, or country…"
                    className="pl-8"
                  />
                </div>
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

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStores.map((store) => {
                const isActive = activeStore?.storeId === store.storeId;
                return (
                  <Panel
                    key={store.storeId}
                    className={`flex flex-col justify-between p-4 ${isActive ? "border-mint/60" : ""}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                            {store.countryName} ({store.countryCode}) · {store.currency}
                          </p>
                          <h3 className="mt-0.5 truncate text-[14.5px] font-semibold text-foreground">
                            {store.chainName}
                          </h3>
                          <p className="truncate text-[12px] text-muted-foreground">
                            {store.storeName}
                          </p>
                        </div>
                        {store.isOrganicCertified && <Badge tone="mint">Organic</Badge>}
                      </div>
                      <p className="mt-2.5 text-[11.5px] text-muted-foreground">
                        <Globe2 className="mr-1 inline h-3 w-3" />
                        {store.city} · {store.district}
                      </p>
                      <p className="mt-1 text-[11.5px] text-muted-foreground">
                        ETA {store.expressEtaMin} min · VAT {store.taxPct}% · {store.openHours}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={isActive ? "default" : "outline"}
                      className="mt-3 w-full"
                      onClick={() => {
                        setSelectedStoreId(store.storeId);
                        setTab("shop");
                      }}
                    >
                      {isActive ? "Active store — continue shopping" : "Shop this store"}
                    </Button>
                  </Panel>
                );
              })}
            </div>
          </div>
        )}

        {/* ── MY ORDERS TAB ───────────────────────────────────────────────── */}
        {tab === "orders" && (
          <div className="space-y-3">
            {ordersList.length === 0 ? (
              <EmptyState
                icon={<ShoppingBasket className="h-5 w-5" />}
                title="No grocery orders yet"
                body="Choose any supermarket across 195 countries and place your first GCC-settled grocery order."
              />
            ) : (
              ordersList.map((o) => {
                const items = parseReceiptItems(o.itemsJson);
                return (
                  <Panel key={o.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {o.orderRef}
                          </span>
                          <Badge tone={statusBadgeTone(o.status)}>
                            {o.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-[11.5px] text-muted-foreground">
                            {o.fulfilmentLabel}
                          </span>
                        </div>
                        <p className="text-[13px] font-medium text-foreground">
                          {o.chainName} — {o.storeName} ({o.city}, {o.countryName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {o.itemCount} items · {o.deliveryAddress} · {o.deliveryWindow}
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          Handover OTP: <span className="font-mono font-semibold text-gold-soft">{o.deliveryOtp}</span>
                          <span className="mx-2 text-border">·</span>
                          {items.slice(0, 3).map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                          {items.length > 3 ? ` +${items.length - 3} more` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(o.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsd(Number(o.totalUsd))} · {o.currency} {fmtGcc(Number(o.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button size="sm" variant="outline" onClick={() => printOrder(o)}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print receipt
                      </Button>

                      {(o.status === "confirmed" || o.status === "packed" || o.status === "out_for_delivery") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={confirmDelivery.isPending}
                          onClick={() => confirmDelivery.mutate({ orderId: o.id })}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                          Mark delivered
                        </Button>
                      )}

                      {o.status === "confirmed" && (
                        cancelConfirmId === o.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={cancelOrder.isPending}
                              onClick={() => cancelOrder.mutate({ orderId: o.id })}
                            >
                              Confirm 100% refund
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setCancelConfirmId(null)}
                            >
                              Keep order
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setCancelConfirmId(o.id)}
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Cancel (100% refund)
                          </Button>
                        )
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
