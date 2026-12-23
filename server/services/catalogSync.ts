import { outboundFetch } from "../_core/fetch";
import { COIN_USD } from "../../shared/gcc";
import { fetchLiveRates, FX_FEED_NAME } from "./fx-feed";
import { emitBridgeEvent } from "./teamilyBridge";

// ─────────────────────────────────────────────────────────────────────────────
// Automatic Live Category Price & Image Sync Engine
//
// Syncs real market FX rates (open.er-api.com primary, Frankfurter ECB backup)
// and live gold spot (CoinGecko PAXG) automatically on server boot and every
// 10 minutes thereafter — zero API keys required.
//
// Also supports automatic category image refresh from allowlisted HTTPS feeds
// when `PEXELS_API_KEY` or `CATALOG_MEDIA_FEED_URL` is provided in server env.
// Without external media keys, every category stays cleanly backed by the
// verified local studio images (`/images/*.jpg`) and bespoke SVG artwork so
// no card or banner ever renders a broken frame.
// ─────────────────────────────────────────────────────────────────────────────

export type CatalogCategoryKey =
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

export type CategorySyncItem = {
  key: CatalogCategoryKey;
  title: string;
  unitLabel: string;
  /** Live starting reference price in USD. */
  startingPriceUsd: number;
  /** Starting reference price converted to the requested currency. */
  startingPriceLocal: number;
  /** Starting reference price in GCC (USD / COIN_USD). */
  startingPriceGcc: number;
  currency: string;
  priceSource: "live_gold_spot" | "live_fx" | "baseline";
  /** Null for vector-art categories unless overridden by an external feed. */
  imageUrl: string | null;
  imageSource: "remote_feed" | "verified_local" | "vector_art";
  imageUpdatedAt: string;
};

export type CatalogSyncMeta = {
  fxProvider: string;
  fxStatus: "live" | "cached" | "baseline";
  fxUpdatedAt: string | null;
  fxCurrenciesCount: number;
  goldSpotUsdPerOz: number | null;
  gold22kUsdPerGram: number | null;
  goldProvider: string;
  goldStatus: "live" | "cached" | "unavailable";
  goldUpdatedAt: string | null;
  mediaSource: "remote_feed" | "verified_local";
  mediaFeedConfigured: boolean;
  mediaUpdatedAt: string;
  lastSyncedAt: string | null;
  refreshIntervalMinutes: number;
};

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;
const TROY_OUNCE_GRAMS = 31.1035;

const ALLOWED_MEDIA_HOSTS = new Set([
  "images.pexels.com",
  "images.unsplash.com",
  "upload.wikimedia.org",
]);

interface BaseCategoryDef {
  key: CatalogCategoryKey;
  title: string;
  unitLabel: string;
  baselineUsd: number;
  localImageUrl: string | null;
  pexelsQuery: string;
}

const CATEGORY_DEFS: BaseCategoryDef[] = [
  { key: "hotel", title: "Hotels & Motels", unitLabel: "/ night", baselineUsd: 65, localImageUrl: "/images/hotel.jpg", pexelsQuery: "luxury hotel exterior pool" },
  { key: "aeroplane", title: "Aeroplanes & Flights", unitLabel: "one-way", baselineUsd: 129, localImageUrl: "/images/aeroplane.jpg", pexelsQuery: "commercial airplane clouds" },
  { key: "mobile", title: "Mobile Companies", unitLabel: "plan / phone", baselineUsd: 12, localImageUrl: "/images/mobile.jpg", pexelsQuery: "modern smartphone studio" },
  { key: "computer", title: "Computer Companies", unitLabel: "starting", baselineUsd: 549, localImageUrl: "/images/computer.jpg", pexelsQuery: "minimal laptop desktop desk" },
  { key: "grocery", title: "Grocery & Supermarkets", unitLabel: "basket", baselineUsd: 24, localImageUrl: "/images/grocery.jpg", pexelsQuery: "fresh organic groceries market" },
  { key: "fuel", title: "Petrol, Gas & EV Stations", unitLabel: "/ litre eq.", baselineUsd: 1.45, localImageUrl: "/images/fuel.jpg", pexelsQuery: "electric vehicle charging station" },
  { key: "cab", title: "Cab, Taxi & Rides", unitLabel: "base trip", baselineUsd: 8.5, localImageUrl: "/images/cab.jpg", pexelsQuery: "modern sedan city taxi" },
  { key: "cinema", title: "Cinema & Cinépolis", unitLabel: "/ ticket", baselineUsd: 9.5, localImageUrl: "/images/cinema.jpg", pexelsQuery: "luxury cinema theater seats" },
  { key: "ship", title: "Sea Ships & Cruises", unitLabel: "/ voyage", baselineUsd: 189, localImageUrl: "/images/ship.jpg", pexelsQuery: "luxury cruise ship sunset" },
  { key: "jewelry", title: "Gems & Jewelry", unitLabel: "/ g 22K gold", baselineUsd: 106, localImageUrl: "/images/jewelry.jpg", pexelsQuery: "gold diamond jewelry luxury" },
  { key: "apparel", title: "Clothes, Hosiery & Bags", unitLabel: "starting", baselineUsd: 38, localImageUrl: "/images/apparel.jpg", pexelsQuery: "minimalist clothing store bags" },
  { key: "cosmetics", title: "Cosmetics & Beauty", unitLabel: "starting", baselineUsd: 22, localImageUrl: null, pexelsQuery: "minimalist skincare serum bottle" },
  { key: "digital", title: "Google & Digital Services", unitLabel: "/ month", baselineUsd: 6, localImageUrl: null, pexelsQuery: "modern cloud technology workspace" },
  { key: "hospital", title: "Hospitals & Trauma Centers", unitLabel: "package", baselineUsd: 260, localImageUrl: "/images/hospital.jpg", pexelsQuery: "modern international hospital interior" },
  { key: "clinic", title: "Clinics & Diagnostic Labs", unitLabel: "/ visit", baselineUsd: 38, localImageUrl: "/images/clinic.jpg", pexelsQuery: "modern medical clinic consultation room" },
  { key: "pharmacy", title: "Medical Stores & Pharmacies", unitLabel: "refill / OTC", baselineUsd: 14, localImageUrl: "/images/pharmacy.jpg", pexelsQuery: "modern retail pharmacy medicine shelves" },
  { key: "medical_wholesale", title: "Wholesale Medical Agencies", unitLabel: "/ bulk case", baselineUsd: 165, localImageUrl: "/images/medical_wholesale.jpg", pexelsQuery: "pharmaceutical cold chain warehouse logistics" },
];

const state: {
  fxRates: Record<string, number>;
  fxProvider: string;
  fxStatus: "live" | "cached" | "baseline";
  fxUpdatedAt: string | null;
  goldSpotUsdPerOz: number | null;
  goldStatus: "live" | "cached" | "unavailable";
  goldUpdatedAt: string | null;
  remoteImages: Partial<Record<CatalogCategoryKey, string>>;
  mediaUpdatedAt: string;
  lastSyncedAt: string | null;
  syncing: Promise<CatalogSyncMeta> | null;
  timerStarted: boolean;
} = {
  fxRates: { USD: 1, EUR: 0.92, GBP: 0.78, INR: 86.5, AED: 3.6725, JPY: 155, SGD: 1.34, AUD: 1.54, CAD: 1.39, CHF: 0.88 },
  fxProvider: FX_FEED_NAME,
  fxStatus: "baseline",
  fxUpdatedAt: null,
  goldSpotUsdPerOz: null,
  goldStatus: "unavailable",
  goldUpdatedAt: null,
  remoteImages: {},
  mediaUpdatedAt: new Date().toISOString(),
  lastSyncedAt: null,
  syncing: null,
  timerStarted: false,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function safeAllowlistedImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_MEDIA_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function pullFxRates(): Promise<void> {
  // 1. Primary keyless live feed (open.er-api.com via existing fx-feed.ts)
  try {
    const parsed = await fetchLiveRates();
    state.fxRates = { ...state.fxRates, ...parsed.rates, USD: 1 };
    state.fxProvider = parsed.provider;
    state.fxStatus = "live";
    state.fxUpdatedAt = (parsed.asOf ?? new Date()).toISOString();
    return;
  } catch {
    // Fall through to ECB Frankfurter backup
  }

  // 2. Backup keyless live feed (api.frankfurter.dev)
  try {
    const res = await outboundFetch("https://api.frankfurter.dev/v1/latest?base=USD", {
      method: "GET",
      headers: { accept: "application/json" },
      timeoutMs: 8_000,
    });
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, unknown>; date?: string };
      const next: Record<string, number> = { USD: 1 };
      for (const [k, v] of Object.entries(json.rates ?? {})) {
        const n = Number(v);
        if (/^[A-Z]{3}$/.test(k) && Number.isFinite(n) && n > 0) next[k] = n;
      }
      if (Object.keys(next).length > 5) {
        state.fxRates = { ...state.fxRates, ...next };
        state.fxProvider = "api.frankfurter.dev (ECB)";
        state.fxStatus = "live";
        state.fxUpdatedAt = new Date().toISOString();
        return;
      }
    }
  } catch {
    // Keep last known cached rates
  }

  if (state.fxUpdatedAt) state.fxStatus = "cached";
}

async function pullGoldSpot(): Promise<void> {
  try {
    const res = await outboundFetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=pax-gold&vs_currencies=usd",
      {
        method: "GET",
        headers: { accept: "application/json" },
        timeoutMs: 8_000,
      },
    );
    if (!res.ok) {
      if (state.goldSpotUsdPerOz) state.goldStatus = "cached";
      return;
    }
    const json = (await res.json()) as { "pax-gold"?: { usd?: unknown } };
    const usdPerOz = Number(json["pax-gold"]?.usd ?? 0);
    if (Number.isFinite(usdPerOz) && usdPerOz > 500 && usdPerOz < 25_000) {
      state.goldSpotUsdPerOz = round2(usdPerOz);
      state.goldStatus = "live";
      state.goldUpdatedAt = new Date().toISOString();
      return;
    }
  } catch {
    // Keep last known gold spot if previously fetched
  }
  if (state.goldSpotUsdPerOz) state.goldStatus = "cached";
}

async function pullRemoteMediaOverrides(): Promise<void> {
  // Optional allowlisted partner JSON feed: { "hotel": "https://images.pexels.com/...", ... }
  const customFeedUrl = process.env.CATALOG_MEDIA_FEED_URL?.trim();
  if (customFeedUrl) {
    try {
      const parsedFeed = new URL(customFeedUrl);
      if (parsedFeed.protocol === "https:" && ALLOWED_MEDIA_HOSTS.has(parsedFeed.hostname.toLowerCase())) {
        const res = await outboundFetch(parsedFeed.toString(), {
          method: "GET",
          headers: { accept: "application/json" },
          timeoutMs: 8_000,
        });
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>;
          const updated: Partial<Record<CatalogCategoryKey, string>> = {};
          for (const def of CATEGORY_DEFS) {
            const safeUrl = safeAllowlistedImageUrl(data[def.key]);
            if (safeUrl) updated[def.key] = safeUrl;
          }
          if (Object.keys(updated).length > 0) {
            state.remoteImages = { ...state.remoteImages, ...updated };
            state.mediaUpdatedAt = new Date().toISOString();
            return;
          }
        }
      }
    } catch {
      // Keep existing images safely
    }
  }

  // Optional Pexels API auto-refresh when PEXELS_API_KEY is configured in server env/Secrets
  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  if (pexelsKey) {
    const updated: Partial<Record<CatalogCategoryKey, string>> = {};
    await Promise.all(
      CATEGORY_DEFS.map(async (def) => {
        try {
          const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(def.pexelsQuery)}&per_page=1&orientation=landscape`;
          const res = await outboundFetch(url, {
            method: "GET",
            headers: { Authorization: pexelsKey, accept: "application/json" },
            timeoutMs: 8_000,
          });
          if (!res.ok) return;
          const json = (await res.json()) as {
            photos?: Array<{ src?: { large?: string; medium?: string } }>;
          };
          const candidate = safeAllowlistedImageUrl(json.photos?.[0]?.src?.large ?? json.photos?.[0]?.src?.medium);
          if (candidate) updated[def.key] = candidate;
        } catch {
          // Skip category safely on network error
        }
      }),
    );
    if (Object.keys(updated).length > 0) {
      state.remoteImages = { ...state.remoteImages, ...updated };
      state.mediaUpdatedAt = new Date().toISOString();
    }
  }
}

export function getCatalogSyncMeta(): CatalogSyncMeta {
  const gold22k =
    state.goldSpotUsdPerOz !== null
      ? round2((state.goldSpotUsdPerOz / TROY_OUNCE_GRAMS) * (22 / 24))
      : null;
  const hasRemoteOverrides = Object.keys(state.remoteImages).length > 0;
  const mediaFeedConfigured = Boolean(
    process.env.PEXELS_API_KEY?.trim() || process.env.CATALOG_MEDIA_FEED_URL?.trim(),
  );

  return {
    fxProvider: state.fxProvider,
    fxStatus: state.fxStatus,
    fxUpdatedAt: state.fxUpdatedAt,
    fxCurrenciesCount: Object.keys(state.fxRates).length,
    goldSpotUsdPerOz: state.goldSpotUsdPerOz,
    gold22kUsdPerGram: gold22k,
    goldProvider: "CoinGecko (PAXG spot)",
    goldStatus: state.goldStatus,
    goldUpdatedAt: state.goldUpdatedAt,
    mediaSource: hasRemoteOverrides ? "remote_feed" : "verified_local",
    mediaFeedConfigured,
    mediaUpdatedAt: state.mediaUpdatedAt,
    lastSyncedAt: state.lastSyncedAt,
    refreshIntervalMinutes: Math.round(REFRESH_INTERVAL_MS / 60_000),
  };
}

/** Triggers a deduplicated refresh across FX, gold spot, and allowlisted media feeds. */
export async function syncCatalogNow(): Promise<CatalogSyncMeta> {
  if (state.syncing) return state.syncing;
  state.syncing = (async () => {
    try {
      await Promise.all([pullFxRates(), pullGoldSpot(), pullRemoteMediaOverrides()]);
      state.lastSyncedAt = new Date().toISOString();
      const meta = getCatalogSyncMeta();
      void emitBridgeEvent({
        eventType: "catalog.synced",
        module: "catalog",
        entityRef: "LIVE-SYNC",
        payload: {
          categoriesCount: CATEGORY_DEFS.length,
          fxCurrenciesCount: meta.fxCurrenciesCount,
          fxStatus: meta.fxStatus,
          gold22kUsdPerGram: meta.gold22kUsdPerGram,
          syncedAt: meta.lastSyncedAt,
        },
      });
      return meta;
    } finally {
      state.syncing = null;
    }
  })();
  return state.syncing;
}

/** Returns live auto-updated prices and image URLs for all 17 categories. */
export async function getCatalogSyncSnapshot(requestedCurrency?: string): Promise<{
  meta: CatalogSyncMeta;
  currency: string;
  fxRatePerUsd: number;
  coinUsd: number;
  items: CategorySyncItem[];
}> {
  if (!state.lastSyncedAt) {
    await syncCatalogNow().catch(() => undefined);
  }

  const normalized = (requestedCurrency ?? "USD").trim().toUpperCase();
  const hasRequested = /^[A-Z]{3}$/.test(normalized) && Number(state.fxRates[normalized]) > 0;
  const currency = hasRequested ? normalized : "USD";
  const fxRatePerUsd = hasRequested ? state.fxRates[currency] : 1;

  const gold22kPerGram =
    state.goldSpotUsdPerOz !== null
      ? round2((state.goldSpotUsdPerOz / TROY_OUNCE_GRAMS) * (22 / 24))
      : null;

  const items: CategorySyncItem[] = CATEGORY_DEFS.map((def) => {
    const isJewelryLive = def.key === "jewelry" && gold22kPerGram !== null;
    const startingPriceUsd = isJewelryLive ? gold22kPerGram : def.baselineUsd;
    const priceSource: CategorySyncItem["priceSource"] = isJewelryLive
      ? "live_gold_spot"
      : state.fxStatus === "live"
        ? "live_fx"
        : "baseline";

    const remoteUrl = state.remoteImages[def.key] ?? null;
    const imageUrl = remoteUrl ?? def.localImageUrl;
    const imageSource: CategorySyncItem["imageSource"] = remoteUrl
      ? "remote_feed"
      : def.localImageUrl
        ? "verified_local"
        : "vector_art";

    return {
      key: def.key,
      title: def.title,
      unitLabel: def.unitLabel,
      startingPriceUsd: round2(startingPriceUsd),
      startingPriceLocal: round2(startingPriceUsd * fxRatePerUsd),
      startingPriceGcc: round4(startingPriceUsd / COIN_USD),
      currency,
      priceSource,
      imageUrl,
      imageSource,
      imageUpdatedAt: state.mediaUpdatedAt,
    };
  });

  return {
    meta: getCatalogSyncMeta(),
    currency,
    fxRatePerUsd: round4(fxRatePerUsd),
    coinUsd: COIN_USD,
    items,
  };
}

/** Starts non-blocking background auto-sync on server boot. Idempotent. */
export function startCatalogAutoSync(): void {
  if (state.timerStarted) return;
  state.timerStarted = true;

  void syncCatalogNow().catch(() => undefined);

  const timer = setInterval(() => {
    void syncCatalogNow().catch(() => undefined);
  }, REFRESH_INTERVAL_MS);
  if (typeof timer.unref === "function") timer.unref();
}
