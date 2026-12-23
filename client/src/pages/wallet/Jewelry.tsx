import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Gem,
  Minus,
  Plus,
  Printer,
  Search,
  ShieldCheck,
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
  printJewelryCertificate,
  type JewelryAddonItem,
  type JewelryLineItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";
import type { JewelryFulfillmentMode, MetalOptionId } from "@shared/jewelry";

type TabId = "shop" | "boutiques" | "orders";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): JewelryLineItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        brandName: String(r.brandName ?? ""),
        purity: String(r.purity ?? ""),
        certBody: String(r.certBody ?? ""),
        weightGrams: Number(r.weightGrams ?? 0),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        makingFeeUsd: Number(r.makingFeeUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function parseAddons(raw: string): JewelryAddonItem[] {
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
  if (status === "dispatched" || status === "assayed") return "gold";
  return "mint";
}

export default function Jewelry() {
  const utils = trpc.useUtils();
  const catalog = trpc.jewelry.catalog.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const myOrders = trpc.jewelry.myOrders.useQuery();

  const [tab, setTab] = useState<TabId>("shop");
  const [boutiqueId, setBoutiqueId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [itemSearch, setItemSearch] = useState("");
  const [metalOption, setMetalOption] = useState<MetalOptionId>("standard");
  const [fulfillmentMode, setFulfillmentMode] = useState<JewelryFulfillmentMode>("insured_delivery");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [engravingNote, setEngravingNote] = useState("");

  // Boutique directory filters
  const [bqQuery, setBqQuery] = useState("");
  const [bqRegion, setBqRegion] = useState("all");
  const [bqCountry, setBqCountry] = useState("");

  // Feedback
  const [orderError, setOrderError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<NonNullable<typeof myOrders.data>[number] | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const brands = catalog.data?.brands ?? [];
  const categories = catalog.data?.categories ?? [];
  const metals = catalog.data?.metals ?? [];
  const items = catalog.data?.items ?? [];
  const addons = catalog.data?.addons ?? [];
  const boutiques = catalog.data?.boutiques ?? [];

  useEffect(() => {
    if (!catalog.data || boutiqueId) return;
    const cc = catalog.data.userCountryCode || "IN";
    const match = catalog.data.boutiques.find((b) => b.countryCode === cc) ?? catalog.data.boutiques[0];
    if (match) setBoutiqueId(match.boutiqueId);
  }, [catalog.data, boutiqueId]);

  useEffect(() => {
    const prof = overview.data?.profile;
    if (!prof) return;
    if (!recipientName && prof.fullName) setRecipientName(prof.fullName);
    if (!recipientPhone && prof.mobile) setRecipientPhone(prof.mobile);
    if (!shippingAddress && prof.address) {
      setShippingAddress([prof.address, prof.city, prof.state, prof.pinCode].filter(Boolean).join(", "));
    }
  }, [overview.data, recipientName, recipientPhone, shippingAddress]);

  const selectedBoutique = useMemo(
    () => boutiques.find((b) => b.boutiqueId === boutiqueId),
    [boutiques, boutiqueId],
  );

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "all" && it.category !== categoryFilter) return false;
      if (brandFilter !== "ALL" && it.brandCode !== brandFilter) return false;
      if (!q) return true;
      return `${it.name} ${it.brandName} ${it.purity} ${it.certBody} ${it.originNote}`.toLowerCase().includes(q);
    });
  }, [items, categoryFilter, brandFilter, itemSearch]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, q]) => q > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [cart],
  );

  const totalCartUnits = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.quantity, 0),
    [cartLines],
  );

  const activeAddonsInput = useMemo(
    () =>
      Object.entries(addonQty)
        .filter(([, q]) => q > 0)
        .map(([sku, quantity]) => ({ sku, quantity })),
    [addonQty],
  );

  const quote = trpc.jewelry.quote.useQuery(
    {
      boutiqueId,
      metalOption,
      fulfillmentMode,
      items: cartLines,
      addons: activeAddonsInput,
      currency: selectedBoutique?.currency || "USD",
    },
    { enabled: Boolean(boutiqueId && cartLines.length > 0) },
  );

  const orderMut = trpc.jewelry.order.useMutation({
    onSuccess: (created) => {
      setOrderError(null);
      setLastOrder(created);
      setCart({});
      setAddonQty({});
      setEngravingNote("");
      utils.jewelry.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setOrderError(e.message),
  });

  const cancelMut = trpc.jewelry.cancel.useMutation({
    onSuccess: () => {
      setCancelConfirmId(null);
      setActionError(null);
      utils.jewelry.myOrders.invalidate();
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const regions = useMemo(
    () => Array.from(new Set(boutiques.map((b) => b.region))).sort(),
    [boutiques],
  );

  const filteredBoutiques = useMemo(() => {
    const q = bqQuery.trim().toLowerCase();
    return boutiques.filter((b) => {
      if (bqRegion !== "all" && b.region !== bqRegion) return false;
      if (bqCountry && b.countryCode !== bqCountry) return false;
      if (!q) return true;
      return `${b.boutiqueName} ${b.brandName} ${b.city} ${b.countryName} ${b.countryCode} ${b.hallmarkAuthority}`
        .toLowerCase()
        .includes(q);
    });
  }, [boutiques, bqQuery, bqRegion, bqCountry]);

  const walletBalance = Number(overview.data?.wallet?.balance ?? 0);
  const insufficient = quote.data ? walletBalance < quote.data.totalGcc : false;

  function setItemQty(sku: string, nextQty: number) {
    setCart((cur) => {
      const clamped = Math.max(0, Math.min(20, nextQty));
      if (clamped === 0) {
        const copy = { ...cur };
        delete copy[sku];
        return copy;
      }
      return { ...cur, [sku]: clamped };
    });
  }

  function setAddonQuantity(sku: string, nextQty: number) {
    setAddonQty((cur) => ({ ...cur, [sku]: Math.max(0, Math.min(5, nextQty)) }));
  }

  function handlePlaceOrder() {
    setOrderError(null);
    if (cartLines.length === 0) {
      setOrderError("Add at least one certified gem, ornament, or bullion piece to your bag.");
      return;
    }
    if (recipientName.trim().length < 2 || recipientPhone.trim().length < 6) {
      setOrderError("Enter the recipient's full name and contact phone for insured assay dispatch.");
      return;
    }
    if (fulfillmentMode === "insured_delivery" && shippingAddress.trim().length < 6) {
      setOrderError("Enter a complete delivery address for armored insured courier shipping.");
      return;
    }
    orderMut.mutate({
      boutiqueId,
      metalOption,
      fulfillmentMode,
      items: cartLines,
      addons: activeAddonsInput,
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      shippingAddress: fulfillmentMode === "insured_delivery" ? shippingAddress.trim() : undefined,
      engravingNote: engravingNote.trim() || undefined,
      currency: selectedBoutique?.currency || "USD",
    });
  }

  function openCertForOrder(o: NonNullable<typeof myOrders.data>[number]) {
    printJewelryCertificate({
      orderRef: o.orderRef,
      assayCertNo: o.assayCertNo,
      boutiqueName: o.boutiqueName,
      brandName: o.brandName,
      city: o.city,
      countryCode: o.countryCode,
      countryName: o.countryName,
      hallmarkAuthority: o.hallmarkAuthority,
      fulfillmentMode: o.fulfillmentMode,
      metalLabel: o.metalLabel,
      totalWeightG: Number(o.totalWeightG).toFixed(2),
      recipientName: o.recipientName,
      recipientPhone: o.recipientPhone,
      shippingAddress: o.shippingAddress,
      engravingNote: o.engravingNote,
      items: parseItems(o.itemsJson),
      addons: parseAddons(o.addonsJson),
      subtotalUsd: fmtUsdRaw(Number(o.subtotalUsd)),
      makingFeeUsd: fmtUsdRaw(Number(o.makingFeeUsd)),
      addonsSubtotalUsd: fmtUsdRaw(Number(o.addonsSubtotalUsd)),
      shippingFeeUsd: fmtUsdRaw(Number(o.shippingFeeUsd)),
      taxPct: Number(o.taxPct),
      taxUsd: fmtUsdRaw(Number(o.taxUsd)),
      currency: o.currency,
      totalGcc: fmtGcc(Number(o.totalGcc)),
      totalUsd: fmtUsdRaw(Number(o.totalUsd)),
      totalLocal: fmtGcc(Number(o.totalLocal)),
      status: o.status,
    });
  }

  if (catalog.isLoading) {
    return (
      <AppShell>
        <Loading label="Loading 195-country gems, fine jewelry & bullion salons…" />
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
          eyebrow="Global luxury & bullion clearing"
          title="Gems, jewelry & ornaments"
          description={`Purchase GIA/IGI diamonds, 22K/24K hallmarked gold ornaments, emeralds, rubies, sapphires, pearls, platinum, silver, LBMA bullion bars, and luxury watches across ${catalog.data?.totalCountries ?? 195} countries (${boutiques.length} boutiques · ${brands.length} houses).`}
          action={
            <div className="text-right">
              <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Wallet balance</p>
              <p className="display text-[17px] text-gold-soft">{fmtGcc(walletBalance)} GCC</p>
            </div>
          }
        />

        <ProductHeroBanner
          kind="jewelry"
          eyebrow="Certified gems & hallmarked gold"
          title="Diamonds, gold, bullion & heritage jewelry"
          description="Shop GIA/IGI certified diamonds, 22K/24K gold ornaments, and LBMA bullion across 200 boutiques with QR assay certificates."
        />

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {[
            { id: "shop" as const, label: `Shop gems & jewelry (${totalCartUnits})`, icon: Gem },
            { id: "boutiques" as const, label: `195-country boutiques (${boutiques.length})`, icon: Store },
            { id: "orders" as const, label: `My orders & certificates (${myOrders.data?.length ?? 0})`, icon: ShieldCheck },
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

        {/* ── TAB 1: SHOP GEMS & JEWELRY ───────────────────────────────────── */}
        {tab === "shop" && (
          <div className="space-y-5">
            {lastOrder && (
              <Panel className="border-mint/40 bg-mint/5">
                <PanelBody className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-mint" />
                      <p className="text-[14px] font-semibold text-foreground">
                        Order confirmed — Ref <span className="font-mono">{lastOrder.orderRef}</span>
                      </p>
                      <Badge tone="gold">{lastOrder.assayCertNo}</Badge>
                    </div>
                    <p className="text-[12.5px] text-muted-foreground">
                      {lastOrder.itemCount} piece(s) · {Number(lastOrder.totalWeightG).toFixed(2)} g ·{" "}
                      {lastOrder.hallmarkAuthority} · Settled{" "}
                      <span className="font-mono text-foreground">{fmtGcc(Number(lastOrder.totalGcc))} GCC</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => openCertForOrder(lastOrder)}>
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print QR assay certificate
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setTab("orders")}>
                      View my orders
                    </Button>
                  </div>
                </PanelBody>
              </Panel>
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-5">
                {/* Boutique & Fulfillment */}
                <Panel>
                  <PanelHeader
                    title="1. Issuing boutique & hallmarking authority"
                    subtitle="Local assay board, VAT/GST rate, and armored courier pricing apply automatically."
                  />
                  <PanelBody className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Boutique salon (195 countries)
                      </label>
                      <select
                        value={boutiqueId}
                        onChange={(e) => setBoutiqueId(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {boutiques.map((b) => (
                          <option key={b.boutiqueId} value={b.boutiqueId}>
                            {b.countryName} — {b.city} ({b.brandName})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Fulfillment method
                      </label>
                      <select
                        value={fulfillmentMode}
                        onChange={(e) => setFulfillmentMode(e.target.value as JewelryFulfillmentMode)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        <option value="insured_delivery">Armored Insured Delivery</option>
                        <option value="boutique_pickup">Boutique Salon Pickup (Free)</option>
                        <option value="vault_custody">Allocated Bullion Vault Custody ($15)</option>
                      </select>
                    </div>
                    {selectedBoutique && (
                      <div className="sm:col-span-2 rounded-lg border border-border bg-background/40 p-3 text-[12px] flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-foreground">{selectedBoutique.boutiqueName}</span>
                          <span className="ml-2 text-muted-foreground">({selectedBoutique.openHours})</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="gold">{selectedBoutique.hallmarkAuthority}</Badge>
                          <Badge tone="muted">Tax {selectedBoutique.taxPct}%</Badge>
                        </div>
                      </div>
                    )}
                  </PanelBody>
                </Panel>

                {/* Metal Purity Option */}
                <Panel>
                  <PanelHeader title="2. Metal purity & finish preference" />
                  <PanelBody className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {metals.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetalOption(m.id)}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          metalOption === m.id
                            ? "border-gold bg-gold/10"
                            : "border-border bg-background/40 hover:border-primary/40"
                        }`}
                      >
                        <p className="text-[12.5px] font-semibold text-foreground">{m.label}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{m.purityNote}</p>
                      </button>
                    ))}
                  </PanelBody>
                </Panel>

                {/* Catalog */}
                <Panel>
                  <PanelHeader
                    title="3. Certified gems, ornaments, bullion & timepieces"
                    subtitle={`${filteredItems.length} pieces shown`}
                  />
                  <PanelBody className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={itemSearch}
                          onChange={(e) => setItemSearch(e.target.value)}
                          placeholder="Search diamond, gold, emerald, ruby, pearl, bullion…"
                          className="pl-8"
                        />
                      </div>
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        <option value="all">All categories</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={brandFilter}
                        onChange={(e) => setBrandFilter(e.target.value)}
                        className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        <option value="ALL">All houses</option>
                        {brands.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {filteredItems.map((it) => {
                        const qty = cart[it.sku] ?? 0;
                        const metalMult = metals.find((m) => m.id === metalOption)?.priceMultiplier ?? 1;
                        const estPrice = it.basePriceUsd * metalMult * (selectedBoutique?.priceMultiplier ?? 1);
                        return (
                          <div
                            key={it.sku}
                            className={`group flex flex-col justify-between gap-3 overflow-hidden rounded-lg border p-3.5 ${
                              qty > 0 ? "border-gold/60 bg-gold/5" : "border-border bg-background/40"
                            }`}
                          >
                            <div className="-mx-3.5 -mt-3.5 mb-0.5 aspect-[16/9] overflow-hidden border-b border-border bg-secondary">
                              <ProductImage
                                kind="jewelry"
                                alt={`${it.brandName} ${it.name}`}
                                className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                              />
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-gold-soft">
                                  {it.brandName}
                                </p>
                                <span className="font-mono text-[13px] font-semibold text-foreground whitespace-nowrap shrink-0">
                                  {fmtUsdRaw(estPrice)}
                                </span>
                              </div>
                              <p className="text-[13.5px] font-semibold text-foreground">{it.name}</p>
                              <p className="text-[11.5px] text-mint">
                                {it.purity} · {it.weightGrams} g ({it.caratLabel}) · {it.certBody}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {it.originNote} · Making charge {it.makingChargePct}%
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                              {qty === 0 ? (
                                <Button size="sm" variant="outline" onClick={() => setItemQty(it.sku, 1)}>
                                  <Plus className="mr-1 h-3.5 w-3.5" />
                                  Add to bag
                                </Button>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="icon"
                                    variant="outline"
                                    className="h-7 w-7"
                                    onClick={() => setItemQty(it.sku, qty - 1)}
                                  >
                                    <Minus className="h-3 w-3" />
                                  </Button>
                                  <span className="w-6 text-center font-mono text-[13px] font-semibold">{qty}</span>
                                  <Button
                                    size="icon"
                                    variant="outline"
                                    className="h-7 w-7"
                                    onClick={() => setItemQty(it.sku, qty + 1)}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </Button>
                                </div>
                              )}
                              <span className="font-mono text-[10.5px] text-muted-foreground">{it.sku}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </PanelBody>
                </Panel>

                {/* Bespoke Add-ons */}
                <Panel>
                  <PanelHeader
                    title="4. Bespoke services & protection"
                    subtitle="Laser engraving, heirloom vault case, GIA lab re-appraisal, sizing & 5-year all-risk cover."
                  />
                  <PanelBody className="grid gap-2.5 sm:grid-cols-2">
                    {addons.map((a) => {
                      const q = addonQty[a.sku] ?? 0;
                      const est = a.basePriceUsd * (selectedBoutique?.priceMultiplier ?? 1);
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
                              ~{fmtUsdRaw(est)} {a.unitLabel}
                            </p>
                          </div>
                          {a.perItem ? (
                            <Button
                              type="button"
                              size="sm"
                              variant={q > 0 ? "default" : "outline"}
                              className="whitespace-nowrap shrink-0"
                              onClick={() => setAddonQuantity(a.sku, q > 0 ? 0 : 1)}
                            >
                              {q > 0 ? "Added" : "Add"}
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

                {/* Recipient & Delivery */}
                <Panel>
                  <PanelHeader title="5. Assay registration & insured delivery details" />
                  <PanelBody className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Registered owner full name *
                      </label>
                      <Input
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Legal name matching gov ID"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Verification phone *
                      </label>
                      <Input
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                      />
                    </div>
                    {fulfillmentMode === "insured_delivery" && (
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
                          <Truck className="h-3 w-3" />
                          Armored insured delivery address *
                        </label>
                        <Input
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          placeholder="Street, apartment/suite, city, state, postal code"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-[11.5px] font-medium text-muted-foreground">
                        Optional engraving / gift note
                      </label>
                      <Input
                        value={engravingNote}
                        onChange={(e) => setEngravingNote(e.target.value)}
                        placeholder="e.g. Forever 2026"
                      />
                    </div>
                  </PanelBody>
                </Panel>
              </div>

              {/* Sticky Order Summary */}
              <div className="lg:sticky lg:top-20 lg:self-start">
                <Panel>
                  <PanelHeader
                    title="Valuation & GCC settlement"
                    subtitle={cartLines.length > 0 ? `${totalCartUnits} piece(s) selected` : "Bag is empty"}
                  />
                  <PanelBody className="space-y-4">
                    {cartLines.length === 0 ? (
                      <p className="text-[12.5px] text-muted-foreground">
                        Add certified diamonds, gold ornaments, colored gemstones, bullion bars, or fine watches to see live assay pricing and tax.
                      </p>
                    ) : (
                      <>
                        {quote.isLoading && <Loading label="Calculating assay valuation…" />}
                        {quote.error && <ErrorNote>{quote.error.message}</ErrorNote>}

                        {quote.data && (
                          <>
                            <div className="rounded-lg border border-border bg-background/50 p-3 space-y-1 text-[12px]">
                              <p className="font-semibold text-foreground">{quote.data.boutique.boutiqueName}</p>
                              <p className="text-mint">{quote.data.boutique.hallmarkAuthority}</p>
                              <p className="text-muted-foreground">
                                {quote.data.metal.label} · {quote.data.totalWeightG.toFixed(2)} g total
                              </p>
                            </div>

                            <div className="space-y-1.5 text-[12.5px]">
                              <div className="flex justify-between gap-2 text-muted-foreground">
                                <span>Gems &amp; metal value</span>
                                <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.subtotalUsd)}</span>
                              </div>
                              <div className="flex justify-between gap-2 text-muted-foreground">
                                <span>Making &amp; assay charges</span>
                                <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.makingFeeUsd)}</span>
                              </div>
                              {quote.data.addons.length > 0 && (
                                <div className="flex justify-between gap-2 text-muted-foreground">
                                  <span>Bespoke add-ons</span>
                                  <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.addonsSubtotalUsd)}</span>
                                </div>
                              )}
                              <div className="flex justify-between gap-2 text-muted-foreground">
                                <span>Armored delivery / vault</span>
                                <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.shippingFeeUsd)}</span>
                              </div>
                              <div className="flex justify-between gap-2 text-muted-foreground">
                                <span>GST / VAT ({quote.data.taxPct}%)</span>
                                <span className="font-mono text-foreground">{fmtUsdRaw(quote.data.taxUsd)}</span>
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
                                <span className="font-mono">{fmtUsdRaw(quote.data.totalUsd)}</span>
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
                            {orderError && <ErrorNote>{orderError}</ErrorNote>}

                            <Button
                              className="w-full"
                              size="lg"
                              disabled={orderMut.isPending || insufficient}
                              onClick={handlePlaceOrder}
                            >
                              <Gem className="mr-1.5 h-4 w-4" />
                              {orderMut.isPending
                                ? "Settling purchase…"
                                : `Purchase & pay ${fmtGcc(quote.data.totalGcc)} GCC`}
                            </Button>
                            <p className="text-center text-[11px] text-muted-foreground">
                              100% GCC refund available before assay sealing begins.
                            </p>
                          </>
                        )}
                      </>
                    )}
                  </PanelBody>
                </Panel>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: 195-COUNTRY BOUTIQUES ─────────────────────────────────── */}
        {tab === "boutiques" && (
          <Panel>
            <PanelHeader
              title="195-country flagship salons & assay centers"
              subtitle={`${filteredBoutiques.length} of ${boutiques.length} boutiques matching`}
            />
            <PanelBody className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={bqQuery}
                    onChange={(e) => setBqQuery(e.target.value)}
                    placeholder="Search boutique, house, city, country, BIS/GIA/DMCC…"
                    className="pl-8"
                  />
                </div>
                <select
                  value={bqRegion}
                  onChange={(e) => setBqRegion(e.target.value)}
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
                  value={bqCountry}
                  onChange={(e) => setBqCountry(e.target.value)}
                  className="h-9 max-w-[210px] rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">All 195 countries</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              {filteredBoutiques.length === 0 ? (
                <EmptyState
                  icon={<Gem className="h-5 w-5" />}
                  title="No boutiques match your filter"
                  body="Try clearing the search query or selecting all regions."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {filteredBoutiques.map((b) => (
                    <div
                      key={b.boutiqueId}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background/40 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-gold-soft">
                            {b.countryCode} · {b.currency}
                          </span>
                          <Badge tone={b.isFlagship ? "gold" : "muted"}>
                            {b.isFlagship ? "Flagship" : "Partner Vault"}
                          </Badge>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">{b.boutiqueName}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {b.brandName} · {b.city}, {b.countryName}
                        </p>
                        <p className="text-[11px] text-mint">{b.hallmarkAuthority}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Tax {b.taxPct}% · Insured courier {fmtUsdRaw(b.deliveryFeeUsd)} · {b.openHours}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setBoutiqueId(b.boutiqueId);
                          setTab("shop");
                        }}
                      >
                        Shop this boutique
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        )}

        {/* ── TAB 3: MY ORDERS & CERTIFICATES ──────────────────────────────── */}
        {tab === "orders" && (
          <div className="space-y-4">
            {actionError && <ErrorNote>{actionError}</ErrorNote>}

            {myOrders.isLoading ? (
              <Loading label="Loading your gem & jewelry orders…" />
            ) : !myOrders.data || myOrders.data.length === 0 ? (
              <EmptyState
                icon={<Gem className="h-5 w-5" />}
                title="No gems or jewelry purchased yet"
                body="Explore GIA diamonds, hallmarked gold ornaments, colored gemstones, pearls, platinum, silver, and LBMA bullion across 195 countries."
              />
            ) : (
              <div className="space-y-3">
                {myOrders.data.map((o) => (
                  <Panel key={o.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {o.orderRef}
                          </span>
                          <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                          <span className="font-mono text-[11px] text-gold-soft">{o.assayCertNo}</span>
                        </div>
                        <p className="text-[14px] font-semibold text-foreground">
                          {o.boutiqueName} ({o.countryName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {o.itemCount} piece(s) · {Number(o.totalWeightG).toFixed(2)} g · {o.metalLabel} ·{" "}
                          {o.fulfillmentMode.replace(/_/g, " ")}
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {o.hallmarkAuthority} · Registered to {o.recipientName}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(o.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsdRaw(Number(o.totalUsd))} · {o.currency} {fmtCompact(Number(o.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button size="sm" variant="outline" onClick={() => openCertForOrder(o)}>
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print QR assay certificate
                      </Button>

                      {o.status === "confirmed" && (
                        cancelConfirmId === o.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={cancelMut.isPending}
                              onClick={() => cancelMut.mutate({ orderId: o.id })}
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
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setCancelConfirmId(o.id)}
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Cancel (100% refund)
                          </Button>
                        )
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
