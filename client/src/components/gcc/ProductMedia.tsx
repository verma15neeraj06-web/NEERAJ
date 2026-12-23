import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Building2,
  Car,
  Clapperboard,
  Cloud,
  Fuel,
  Gem,
  Hospital,
  Laptop,
  Package,
  Pill,
  Plane,
  RefreshCw,
  Ship,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { fmtGcc } from "@shared/gcc";

export type ProductMediaKey =
  | "hotel"
  | "aeroplane"
  | "mobile"
  | "computer"
  | "grocery"
  | "fuel"
  | "cab"
  | "cinema"
  | "ship"
  | "jewelry"
  | "apparel"
  | "cosmetics"
  | "digital"
  | "hospital"
  | "clinic"
  | "pharmacy"
  | "medical_wholesale";

interface MediaAsset {
  src?: string;
  alt: string;
  title: string;
  subtitle: string;
  href: string;
  cta: string;
  fallbackIcon: typeof Building2;
  fallbackGradient: string;
  artKind?: "cosmetics" | "digital";
}

export const PRODUCT_MEDIA: Record<ProductMediaKey, MediaAsset> = {
  hotel: {
    src: "/images/hotel.jpg",
    alt: "International five-star hotel courtyard and suites at twilight",
    title: "Hotels & Motels",
    subtitle: "24 global chains · 39+ destinations · Instant GCC vouchers",
    href: "/wallet/hotels",
    cta: "Book stays",
    fallbackIcon: Building2,
    fallbackGradient: "from-amber-950 via-slate-900 to-slate-950",
  },
  aeroplane: {
    src: "/images/aeroplane.jpg",
    alt: "Commercial widebody passenger aeroplane flying above golden hour clouds",
    title: "Aeroplanes & Flights",
    subtitle: "41 major airlines · 60+ global hubs · Widebody & regional fleet",
    href: "/wallet/flights",
    cta: "Book flights",
    fallbackIcon: Plane,
    fallbackGradient: "from-sky-950 via-slate-900 to-slate-950",
  },
  mobile: {
    src: "/images/mobile.jpg",
    alt: "Flagship smartphones and Android devices arranged on dark graphite stone",
    title: "Mobile Companies",
    subtitle: "216 telecom carriers · Unlocked Android & flagship smartphones",
    href: "/wallet/recharges",
    cta: "Mobile & recharge",
    fallbackIcon: Smartphone,
    fallbackGradient: "from-emerald-950 via-slate-900 to-slate-950",
  },
  computer: {
    src: "/images/computer.jpg",
    alt: "Modern machined aluminum laptop and desktop computer monitor on dark desk",
    title: "Computer Companies",
    subtitle: "24 global brands · Laptops, desktops & warranty invoices",
    href: "/wallet/electronics",
    cta: "Shop computers",
    fallbackIcon: Laptop,
    fallbackGradient: "from-teal-950 via-slate-900 to-slate-950",
  },
  grocery: {
    src: "/images/grocery.jpg",
    alt: "Fresh organic groceries including produce, sourdough bread, eggs, and olive oil",
    title: "Grocery & Supermarkets",
    subtitle: "195 countries · 201 stores · Express delivery & pickup",
    href: "/wallet/groceries",
    cta: "Shop groceries",
    fallbackIcon: ShoppingBasket,
    fallbackGradient: "from-emerald-950 via-zinc-900 to-slate-950",
  },
  fuel: {
    src: "/images/fuel.jpg",
    alt: "Modern international petrol fuel and electric vehicle fast-charging station at twilight",
    title: "Petrol, Gas & EV Stations",
    subtitle: "Petrol, diesel, CNG, LPG, hydrogen & EV fast charging worldwide",
    href: "/wallet/fuel",
    cta: "Buy fuel",
    fallbackIcon: Fuel,
    fallbackGradient: "from-emerald-950 via-slate-900 to-slate-950",
  },
  cab: {
    src: "/images/cab.jpg",
    alt: "Modern metallic executive sedan taxi gliding along a sunlit city avenue",
    title: "Cab, Taxi & Rides",
    subtitle: "26 operators · 40 fleets · Ola, Uber, Lyft, Grab & city taxis",
    href: "/wallet/cabs",
    cta: "Book a ride",
    fallbackIcon: Car,
    fallbackGradient: "from-amber-950 via-zinc-900 to-slate-950",
  },
  cinema: {
    src: "/images/cinema.jpg",
    alt: "Luxury modern VIP cinema theater auditorium with plush reclining leather seats",
    title: "Cinema & Cinépolis",
    subtitle: "195 countries · IMAX, 4DX, Dolby Atmos & VIP recliner halls",
    href: "/wallet/cinemas",
    cta: "Book tickets",
    fallbackIcon: Clapperboard,
    fallbackGradient: "from-slate-900 via-teal-950 to-slate-950",
  },
  ship: {
    src: "/images/ship.jpg",
    alt: "Modern luxury white ocean cruise ship sailing at golden sunset",
    title: "Sea Ships & Cruises",
    subtitle: "195 countries · 205 terminals · 32 maritime operators",
    href: "/wallet/ships",
    cta: "Book voyages",
    fallbackIcon: Ship,
    fallbackGradient: "from-sky-950 via-blue-950 to-slate-950",
  },
  jewelry: {
    src: "/images/jewelry.jpg",
    alt: "Fine gold necklace, solitaire diamond ring, and emerald earrings on dark slate",
    title: "Gems & Jewelry",
    subtitle: "195 countries · 200 boutiques · GIA/IGI diamonds & 916 gold",
    href: "/wallet/jewelry",
    cta: "Shop jewelry",
    fallbackIcon: Gem,
    fallbackGradient: "from-amber-950 via-stone-900 to-slate-950",
  },
  apparel: {
    src: "/images/apparel.jpg",
    alt: "Tailored garments, leather handbags, knitwear hosiery, and travel luggage in a minimalist boutique",
    title: "Clothes, Hosiery & Bags",
    subtitle: "195 countries · 201 stores · Menswear, womenswear, kids & luggage",
    href: "/wallet/apparel",
    cta: "Shop apparel",
    fallbackIcon: Shirt,
    fallbackGradient: "from-stone-900 via-zinc-900 to-slate-950",
  },
  cosmetics: {
    alt: "Minimalist luxury skincare flacons, botanical serum bottle, and beauty care emblem",
    title: "Cosmetics & Beauty",
    subtitle: "195 countries · 201 stores · 28 global skincare & fragrance houses",
    href: "/wallet/cosmetics",
    cta: "Shop cosmetics",
    fallbackIcon: Sparkles,
    fallbackGradient: "from-stone-900 via-emerald-950 to-slate-950",
    artKind: "cosmetics",
  },
  digital: {
    alt: "Connected global cloud infrastructure and digital subscription network artwork",
    title: "Google & Digital Services",
    subtitle: "195 countries · 26 plans · Workspace, Cloud, YouTube & AWS",
    href: "/wallet/google-services",
    cta: "Book services",
    fallbackIcon: Cloud,
    fallbackGradient: "from-slate-900 via-sky-950 to-emerald-950",
    artKind: "digital",
  },
  hospital: {
    src: "/images/hospital.jpg",
    alt: "Modern international JCI-accredited hospital lobby and medical care center",
    title: "Hospitals & Trauma Centers",
    subtitle: "195 countries · JCI / NABH accredited · 24×7 emergency & packages",
    href: "/wallet/healthcare?type=hospital",
    cta: "Book hospital care",
    fallbackIcon: Hospital,
    fallbackGradient: "from-teal-950 via-slate-900 to-slate-950",
  },
  clinic: {
    src: "/images/clinic.jpg",
    alt: "Clean outpatient medical clinic consultation and diagnostic laboratory suite",
    title: "Clinics & Diagnostic Labs",
    subtitle: "195 countries · ISO 15189 labs · GP, specialist & MRI/CT scans",
    href: "/wallet/healthcare?type=clinic",
    cta: "Book clinic / lab",
    fallbackIcon: Stethoscope,
    fallbackGradient: "from-sky-950 via-slate-900 to-slate-950",
  },
  pharmacy: {
    src: "/images/pharmacy.jpg",
    alt: "Well-lit international retail medical store and pharmacy counter with medicines",
    title: "Medical Stores & Pharmacies",
    subtitle: "195 countries · WHO GPP certified · Rx refills, OTC & devices",
    href: "/wallet/healthcare?type=medical_store",
    cta: "Order medicines",
    fallbackIcon: Pill,
    fallbackGradient: "from-emerald-950 via-slate-900 to-slate-950",
  },
  medical_wholesale: {
    src: "/images/medical_wholesale.jpg",
    alt: "Cold-chain pharmaceutical wholesale warehouse and sealed B2B medical supply crates",
    title: "Wholesale Medical Agencies",
    subtitle: "195 countries · WHO GDP B2B · Bulk generics, PPE & cold-chain vaccines",
    href: "/wallet/healthcare?type=wholesale_agency",
    cta: "Order bulk supply",
    fallbackIcon: Package,
    fallbackGradient: "from-slate-900 via-teal-950 to-emerald-950",
  },
};

const SYNC_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "SGD", "AUD", "CAD", "CHF"] as const;

function fmtCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function fmtRelativeTime(iso: string | null): string {
  if (!iso) return "Syncing…";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Updated";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function CosmeticsEditorialArt({ className }: { className?: string }) {
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-stone-950 via-zinc-900 to-emerald-950/80 ${className ?? ""}`}
      role="img"
      aria-label={PRODUCT_MEDIA.cosmetics.alt}
    >
      <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-300/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full bg-emerald-400/10 blur-3xl" />
      <svg
        viewBox="0 0 360 220"
        className="h-full w-full max-w-[380px] opacity-90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <line x1="28" y1="176" x2="332" y2="176" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
        <rect x="116" y="72" width="44" height="104" rx="10" fill="rgba(217,179,108,0.16)" stroke="rgba(235,204,142,0.7)" strokeWidth="1.4" />
        <rect x="128" y="54" width="20" height="18" rx="3" fill="rgba(255,255,255,0.08)" stroke="rgba(235,204,142,0.55)" strokeWidth="1.2" />
        <rect x="133" y="34" width="10" height="20" rx="5" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
        <rect x="123" y="102" width="30" height="46" rx="2" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <rect x="180" y="92" width="58" height="84" rx="6" fill="rgba(16,185,129,0.12)" stroke="rgba(110,231,183,0.55)" strokeWidth="1.4" />
        <rect x="196" y="68" width="26" height="24" rx="3" fill="rgba(217,179,108,0.2)" stroke="rgba(235,204,142,0.65)" strokeWidth="1.2" />
        <circle cx="209" cy="134" r="14" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        <rect x="254" y="132" width="52" height="44" rx="8" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
        <rect x="250" y="120" width="60" height="12" rx="4" fill="rgba(217,179,108,0.22)" stroke="rgba(235,204,142,0.55)" strokeWidth="1.1" />
        <path d="M58 176C68 138 78 106 102 82" stroke="rgba(110,231,183,0.4)" strokeWidth="1.2" />
        <ellipse cx="78" cy="120" rx="11" ry="5" transform="rotate(-38 78 120)" fill="rgba(110,231,183,0.15)" stroke="rgba(110,231,183,0.38)" />
        <ellipse cx="92" cy="98" rx="9" ry="4" transform="rotate(-24 92 98)" fill="rgba(110,231,183,0.15)" stroke="rgba(110,231,183,0.38)" />
      </svg>
    </div>
  );
}

function DigitalEditorialArt({ className }: { className?: string }) {
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-sky-950/75 to-emerald-950/80 ${className ?? ""}`}
      role="img"
      aria-label={PRODUCT_MEDIA.digital.alt}
    >
      <div className="pointer-events-none absolute -right-12 top-0 h-44 w-44 rounded-full bg-sky-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 left-8 h-44 w-44 rounded-full bg-emerald-400/15 blur-3xl" />
      <svg
        viewBox="0 0 360 220"
        className="h-full w-full max-w-[400px] opacity-95"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g stroke="rgba(148,163,184,0.22)" strokeWidth="1">
          <line x1="60" y1="68" x2="180" y2="110" />
          <line x1="180" y1="110" x2="300" y2="62" />
          <line x1="180" y1="110" x2="292" y2="160" />
          <line x1="180" y1="110" x2="72" y2="158" />
          <line x1="60" y1="68" x2="180" y2="42" />
          <line x1="300" y1="62" x2="180" y2="42" />
        </g>
        <circle cx="180" cy="110" r="34" fill="rgba(15,23,42,0.75)" stroke="rgba(110,231,183,0.65)" strokeWidth="1.5" />
        <circle cx="180" cy="110" r="46" stroke="rgba(56,189,248,0.22)" strokeWidth="1" strokeDasharray="4 4" />
        <path
          d="M167 116a9 9 0 0 1 1.6-17.85 11.5 11.5 0 0 1 22.1-2.55 7.5 7.5 0 0 1 .8 14.9H167z"
          fill="rgba(56,189,248,0.18)"
          stroke="rgba(186,230,253,0.85)"
          strokeWidth="1.4"
        />
        {[
          [60, 68, "rgba(110,231,183,0.75)"],
          [180, 42, "rgba(235,204,142,0.75)"],
          [300, 62, "rgba(56,189,248,0.75)"],
          [292, 160, "rgba(110,231,183,0.75)"],
          [72, 158, "rgba(56,189,248,0.75)"],
        ].map(([cx, cy, stroke], i) => (
          <g key={i}>
            <circle cx={Number(cx)} cy={Number(cy)} r="10" fill="rgba(15,23,42,0.85)" stroke={String(stroke)} strokeWidth="1.4" />
            <circle cx={Number(cx)} cy={Number(cy)} r="3" fill={String(stroke)} />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProductImage({
  kind,
  alt,
  srcOverride,
  className = "h-full w-full object-cover",
}: {
  kind: ProductMediaKey;
  alt?: string;
  srcOverride?: string | null;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const asset = PRODUCT_MEDIA[kind];
  const Icon = asset.fallbackIcon;

  const chosenSrc =
    srcOverride && failedSrc !== srcOverride
      ? srcOverride
      : asset.src && failedSrc !== asset.src
        ? asset.src
        : null;

  if (!chosenSrc) {
    if (asset.artKind === "cosmetics") {
      return <CosmeticsEditorialArt className={className} />;
    }
    if (asset.artKind === "digital") {
      return <DigitalEditorialArt className={className} />;
    }
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${asset.fallbackGradient} text-white/75`}
        role="img"
        aria-label={alt ?? asset.alt}
      >
        <Icon className="h-8 w-8" />
      </div>
    );
  }

  return (
    <img
      src={chosenSrc}
      alt={alt ?? asset.alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(chosenSrc)}
      className={className}
    />
  );
}

export function ProductHeroBanner({
  kind,
  eyebrow,
  title,
  description,
  className = "",
}: {
  kind: ProductMediaKey;
  eyebrow?: string;
  title?: string;
  description?: string;
  className?: string;
}) {
  const asset = PRODUCT_MEDIA[kind];
  const syncQuery = trpc.catalogSync.snapshot.useQuery(
    { currency: "USD" },
    { refetchInterval: 5 * 60 * 1000, staleTime: 60 * 1000 },
  );
  const liveItem = useMemo(
    () => syncQuery.data?.items.find((i) => i.key === kind) ?? null,
    [syncQuery.data, kind],
  );
  const remoteOverride =
    liveItem?.imageSource === "remote_feed" ? liveItem.imageUrl : null;

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border border-border bg-card ${className}`}
    >
      <div className="relative aspect-[16/7] min-h-[180px] max-h-[290px] w-full overflow-hidden">
        <ProductImage
          kind={kind}
          srcOverride={remoteOverride}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col justify-between gap-2 p-5 sm:flex-row sm:items-end sm:p-6">
          <div>
            {eyebrow && (
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-amber-300/95">
                {eyebrow}
              </p>
            )}
            <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-white sm:text-[24px]">
              {title ?? asset.title}
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/85">
              {description ?? asset.subtitle}
            </p>
          </div>
          {liveItem && (
            <div className="shrink-0 text-left sm:text-right">
              <p className="tabular-nums text-[15px] font-semibold text-white">
                {fmtGcc(liveItem.startingPriceGcc)} GCC{" "}
                <span className="text-[12px] font-normal text-white/80">
                  · {fmtCurrency(liveItem.startingPriceLocal, liveItem.currency)}
                </span>
              </p>
              <p className="text-[11px] text-white/75">
                From {liveItem.unitLabel} ·{" "}
                {liveItem.priceSource === "live_gold_spot"
                  ? "Live gold spot"
                  : liveItem.priceSource === "live_fx"
                    ? "Live FX sync"
                    : "Reference rate"}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProductShowcaseStrip({
  title = "Global marketplace, travel & healthcare categories",
  subtitle = "Explore hotels, aeroplanes, mobile companies, computer companies, groceries, fuel, cabs, cinemas, cruises, jewelry, apparel, beauty, digital services, hospitals, clinics, medical stores & wholesale medical agencies.",
  showAll = false,
}: {
  title?: string;
  subtitle?: string;
  showAll?: boolean;
}) {
  const [currency, setCurrency] = useState<string>("USD");
  const utils = trpc.useUtils();
  const syncQuery = trpc.catalogSync.snapshot.useQuery(
    { currency },
    { refetchInterval: 5 * 60 * 1000, staleTime: 60 * 1000 },
  );
  const refreshMut = trpc.catalogSync.refresh.useMutation({
    onSuccess: () => {
      void utils.catalogSync.snapshot.invalidate();
    },
  });

  const liveByKey = useMemo(() => {
    const map = new Map<string, NonNullable<typeof syncQuery.data>["items"][number]>();
    for (const item of syncQuery.data?.items ?? []) {
      map.set(item.key, item);
    }
    return map;
  }, [syncQuery.data]);

  const coreItems: ProductMediaKey[] = ["hotel", "aeroplane", "mobile", "computer", "grocery"];
  const allItems: ProductMediaKey[] = [
    ...coreItems,
    "fuel",
    "cab",
    "cinema",
    "ship",
    "jewelry",
    "apparel",
    "cosmetics",
    "digital",
    "hospital",
    "clinic",
    "pharmacy",
    "medical_wholesale",
  ];
  const keys = showAll ? allItems : coreItems;
  const meta = syncQuery.data?.meta;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {title && <h3 className="text-[15px] font-semibold text-foreground">{title}</h3>}
          {subtitle && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{subtitle}</p>}
          {meta && (
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              FX feed: <span className="text-foreground">{meta.fxProvider}</span> ({meta.fxStatus})
              {meta.gold22kUsdPerGram ? (
                <>
                  {" · "}22K gold: <span className="text-foreground">${meta.gold22kUsdPerGram.toFixed(2)}/g</span>
                </>
              ) : null}
              {" · "}Media: <span className="text-foreground">{meta.mediaSource === "remote_feed" ? "Live feed" : "Verified local"}</span>
              {" · "}Updated {fmtRelativeTime(meta.lastSyncedAt)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Display currency for live prices"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="h-8 rounded-md border border-border bg-background px-2 text-[12px] text-foreground"
          >
            {SYNC_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => refreshMut.mutate()}
            disabled={refreshMut.isPending}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-border bg-secondary px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshMut.isPending ? "animate-spin" : ""}`} />
            {refreshMut.isPending ? "Syncing…" : "Sync now"}
          </button>
        </div>
      </div>

      {refreshMut.error && (
        <p className="text-[12px] text-amber-300">{refreshMut.error.message}</p>
      )}

      <div
        className={`grid gap-3 grid-cols-2 sm:grid-cols-3 ${
          showAll ? "lg:grid-cols-4 xl:grid-cols-5" : "lg:grid-cols-5"
        }`}
      >
        {keys.map((key) => {
          const asset = PRODUCT_MEDIA[key];
          const live = liveByKey.get(key);
          const remoteOverride =
            live?.imageSource === "remote_feed" ? live.imageUrl : null;

          return (
            <Link
              key={key}
              href={asset.href}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
                <ProductImage
                  kind={key}
                  srcOverride={remoteOverride}
                  className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              </div>
              <div className="flex flex-1 flex-col justify-between p-3">
                <div>
                  <p className="text-[13px] font-semibold leading-snug text-foreground">
                    {asset.title}
                  </p>
                  {live && (
                    <p className="mt-1 tabular-nums text-[12px] font-medium text-gold-soft">
                      {fmtCurrency(live.startingPriceLocal, live.currency)}{" "}
                      <span className="font-normal text-muted-foreground">
                        {live.unitLabel}
                      </span>
                    </p>
                  )}
                  {live && (
                    <p className="tabular-nums text-[11px] text-muted-foreground">
                      {fmtGcc(live.startingPriceGcc)} GCC
                    </p>
                  )}
                </div>
                <span className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-mint transition-colors group-hover:text-foreground">
                  {asset.cta}
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
