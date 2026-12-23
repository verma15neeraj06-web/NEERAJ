import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Globe2, Loader2, Search, X, AlertCircle } from "lucide-react";
import { useI18n } from "@/_core/i18n";
import { COUNTRIES, COUNTRY_BY_CODE } from "@shared/gcc";
import {
  LANGUAGE_BY_CODE,
  POPULAR_LANGUAGE_CODES,
  defaultLanguageForCountry,
  type Language,
} from "@shared/languages";
import { cn } from "@/lib/utils";

type RegionFilter = "All" | "Africa" | "Asia" | "Europe" | "Americas" | "Oceania";
type BrowseTab = "languages" | "countries";

const REGION_FILTERS: { id: RegionFilter; label: string }[] = [
  { id: "All", label: "All 195" },
  { id: "Africa", label: "Africa" },
  { id: "Asia", label: "Asia" },
  { id: "Europe", label: "Europe" },
  { id: "Americas", label: "Americas" },
  { id: "Oceania", label: "Oceania" },
];

function matchesRegion(countryRegion: string, filter: RegionFilter): boolean {
  if (filter === "All") return true;
  if (filter === "Americas") {
    return countryRegion === "North America" || countryRegion === "South America";
  }
  return countryRegion === filter;
}

function countryLabelForLanguage(lang: Language): string {
  const names = lang.countries
    .map((cc) => COUNTRY_BY_CODE[cc]?.name)
    .filter((n): n is string => Boolean(n));
  if (names.length === 0) return "";
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
}

/**
 * International 195-country language selector.
 *
 * Used across the landing page, login/register screens, consumer wallet shell,
 * admin console shell, and settings page. Opens in a portal modal so sticky
 * headers and sidebars never clip it, and lets users search by country name,
 * ISO code, English language name, or native endonym.
 */
export function LanguagePicker({
  className,
  compact = false,
  tone = "default",
}: {
  className?: string;
  compact?: boolean;
  tone?: "default" | "onDark";
}) {
  const {
    lang,
    setLang,
    languages,
    translating,
    translationError,
    clearTranslationError,
    userCountryCode,
  } = useI18n();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BrowseTab>("languages");
  const [region, setRegion] = useState<RegionFilter>("All");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const current = LANGUAGE_BY_CODE[lang] ?? LANGUAGE_BY_CODE.en;

  // Focus search input and listen for Escape while open.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const userCountry = userCountryCode ? COUNTRY_BY_CODE[userCountryCode.toUpperCase()] : null;
  const userDefaultLangCode = userCountry ? defaultLanguageForCountry(userCountry.code) : null;
  const userDefaultLang = userDefaultLangCode ? LANGUAGE_BY_CODE[userDefaultLangCode] : null;

  const popularLanguages = useMemo(
    () =>
      POPULAR_LANGUAGE_CODES.map((code) => LANGUAGE_BY_CODE[code]).filter(
        (l): l is Language => Boolean(l),
      ),
    [],
  );

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return languages
      .filter((l) => {
        if (region !== "All") {
          const inRegion = l.countries.some((cc) => {
            const c = COUNTRY_BY_CODE[cc];
            return c ? matchesRegion(c.region, region) : false;
          });
          if (!inRegion) return false;
        }
        if (!q) return true;
        if (
          l.name.toLowerCase().includes(q) ||
          l.native.toLowerCase().includes(q) ||
          l.code.toLowerCase().includes(q)
        ) {
          return true;
        }
        return l.countries.some((cc) => {
          if (cc.toLowerCase() === q) return true;
          const name = COUNTRY_BY_CODE[cc]?.name;
          return name ? name.toLowerCase().includes(q) : false;
        });
      })
      .sort((a, b) => {
        if (a.code === lang) return -1;
        if (b.code === lang) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [languages, query, region, lang]);

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COUNTRIES.filter((c) => {
      if (!matchesRegion(c.region, region)) return false;
      if (!q) return true;
      const l = LANGUAGE_BY_CODE[defaultLanguageForCountry(c.code)];
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        (l ? l.name.toLowerCase().includes(q) || l.native.toLowerCase().includes(q) : false)
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [query, region]);

  const chooseLanguage = (code: string) => {
    setLang(code);
    setOpen(false);
    setQuery("");
  };

  const triggerText = compact
    ? current?.native && current.native.length <= 14
      ? current.native
      : current?.name ?? "English"
    : current?.native && current.native !== current.name
      ? `${current.native} · ${current.name}`
      : current?.name ?? "English";

  return (
    <div className={cn("inline-flex flex-col", className)} data-no-i18n>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Select language"
        title={
          translating
            ? "Translating interface…"
            : `Language: ${current?.name ?? "English"} (195 countries)`
        }
        className={cn(
          "inline-flex h-8 w-full items-center justify-between gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 text-[12px] font-medium outline-none transition-colors",
          tone === "onDark"
            ? "border-white/20 bg-white/10 text-white hover:bg-white/15"
            : "border-border bg-card text-foreground hover:bg-secondary",
          compact ? "max-w-[164px]" : "max-w-full",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {translating ? (
            <Loader2
              className={cn(
                "h-3.5 w-3.5 shrink-0 animate-spin",
                tone === "onDark" ? "text-white/80" : "text-primary",
              )}
            />
          ) : (
            <Globe2
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                tone === "onDark" ? "text-white/70" : "text-muted-foreground",
              )}
            />
          )}
          <span className="truncate">{triggerText}</span>
        </span>
        <ChevronDown
          className={cn(
            "h-3 w-3 shrink-0",
            tone === "onDark" ? "text-white/70" : "text-muted-foreground",
          )}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Select language"
            data-no-i18n
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="flex max-h-[86vh] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
                <div className="min-w-0">
                  <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
                    Select language
                  </h2>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {COUNTRIES.length} countries · {languages.length} languages · Full interface
                    translation
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close language selector"
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Error banner if last translation request failed */}
              {translationError && (
                <div className="flex items-center justify-between gap-3 border-b border-border bg-destructive/10 px-5 py-2.5 text-[12px] text-destructive">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {translationError}
                  </span>
                  <button
                    type="button"
                    onClick={clearTranslationError}
                    className="shrink-0 font-medium underline hover:no-underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Search + View Tabs */}
              <div className="space-y-3 border-b border-border px-5 py-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search country (India, Japan, Saudi Arabia), code (IN, JP, SA), or language…"
                    className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-9 text-[13px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-border bg-background/60 p-0.5">
                    <button
                      type="button"
                      onClick={() => setTab("languages")}
                      className={cn(
                        "whitespace-nowrap rounded-md px-3 py-1 text-[12px] font-medium transition-colors",
                        tab === "languages"
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Languages ({filteredLanguages.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("countries")}
                      className={cn(
                        "whitespace-nowrap rounded-md px-3 py-1 text-[12px] font-medium transition-colors",
                        tab === "countries"
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      By Country ({filteredCountries.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto">
                    {REGION_FILTERS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRegion(r.id)}
                        className={cn(
                          "whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors",
                          region === r.id
                            ? "text-primary underline underline-offset-4"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Scrollable Results */}
              <div className="flex-1 overflow-y-auto px-5 py-3">
                {tab === "languages" ? (
                  <div className="space-y-4">
                    {/* My country default */}
                    {!query && region === "All" && userCountry && userDefaultLang && (
                      <div>
                        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Your country default · {userCountry.name}
                        </p>
                        <button
                          type="button"
                          onClick={() => chooseLanguage(userDefaultLang.code)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                            lang === userDefaultLang.code
                              ? "border-primary/60 bg-primary/10"
                              : "border-border bg-background/50 hover:bg-secondary",
                          )}
                        >
                          <div className="min-w-0">
                            <span className="text-[13px] font-medium text-foreground">
                              {userDefaultLang.native}
                            </span>
                            {userDefaultLang.native !== userDefaultLang.name && (
                              <span className="ml-2 text-[12px] text-muted-foreground">
                                {userDefaultLang.name}
                              </span>
                            )}
                          </div>
                          <span className="flex items-center gap-2 shrink-0 text-[11px] text-muted-foreground">
                            {userDefaultLang.rtl && <span>RTL</span>}
                            <span className="font-mono uppercase">{userDefaultLang.code}</span>
                            {lang === userDefaultLang.code && (
                              <Check className="h-3.5 w-3.5 text-primary" />
                            )}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Popular global languages */}
                    {!query && region === "All" && (
                      <div>
                        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Popular languages
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {popularLanguages.map((l) => {
                            const active = lang === l.code;
                            return (
                              <button
                                key={l.code}
                                type="button"
                                onClick={() => chooseLanguage(l.code)}
                                className={cn(
                                  "flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors",
                                  active
                                    ? "border-primary/60 bg-primary/10"
                                    : "border-border/70 bg-background/40 hover:bg-secondary",
                                )}
                              >
                                <span className="flex w-full items-center justify-between gap-1">
                                  <span className="truncate text-[12.5px] font-medium text-foreground">
                                    {l.native}
                                  </span>
                                  {active && <Check className="h-3 w-3 shrink-0 text-primary" />}
                                </span>
                                <span className="truncate text-[11px] text-muted-foreground">
                                  {l.name}
                                  {l.rtl ? " · RTL" : ""}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Full filtered language list */}
                    <div>
                      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {query || region !== "All" ? "Matching languages" : "All languages"}
                      </p>
                      {filteredLanguages.length === 0 ? (
                        <p className="py-8 text-center text-[13px] text-muted-foreground">
                          No languages match &ldquo;{query}&rdquo;.
                        </p>
                      ) : (
                        <div className="divide-y divide-border/50 rounded-lg border border-border/70">
                          {filteredLanguages.map((l) => {
                            const active = lang === l.code;
                            const countries = countryLabelForLanguage(l);
                            return (
                              <button
                                key={l.code}
                                type="button"
                                onClick={() => chooseLanguage(l.code)}
                                className={cn(
                                  "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                                  active ? "bg-primary/10" : "hover:bg-secondary/70",
                                )}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-baseline gap-x-2">
                                    <span className="text-[13.5px] font-medium text-foreground">
                                      {l.native}
                                    </span>
                                    {l.native !== l.name && (
                                      <span className="text-[12px] text-muted-foreground">
                                        {l.name}
                                      </span>
                                    )}
                                  </div>
                                  {countries && (
                                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                      {countries}
                                    </p>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                                  {l.rtl && <span className="uppercase tracking-wider">RTL</span>}
                                  <span className="font-mono uppercase">{l.code}</span>
                                  {active && <Check className="h-4 w-4 text-primary" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Choose any of the {COUNTRIES.length} countries to use its official language
                    </p>
                    {filteredCountries.length === 0 ? (
                      <p className="py-8 text-center text-[13px] text-muted-foreground">
                        No countries match &ldquo;{query}&rdquo;.
                      </p>
                    ) : (
                      <div className="divide-y divide-border/50 rounded-lg border border-border/70">
                        {filteredCountries.map((c) => {
                          const defCode = defaultLanguageForCountry(c.code);
                          const defLang = LANGUAGE_BY_CODE[defCode] ?? LANGUAGE_BY_CODE.en;
                          const active = lang === defLang.code;
                          return (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => chooseLanguage(defLang.code)}
                              className={cn(
                                "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                                active ? "bg-primary/10" : "hover:bg-secondary/70",
                              )}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-2">
                                  <span className="text-[13px] font-medium text-foreground">
                                    {c.name}
                                  </span>
                                  <span className="font-mono text-[11px] text-muted-foreground">
                                    {c.code}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {c.region} · {c.currency}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-right">
                                <div>
                                  <p className="text-[12.5px] font-medium text-foreground">
                                    {defLang.native}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {defLang.name}
                                    {defLang.rtl ? " · RTL" : ""}
                                  </p>
                                </div>
                                {active && <Check className="h-4 w-4 text-primary" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-3 border-t border-border bg-background/50 px-5 py-2.5 text-[11.5px] text-muted-foreground">
                <span>
                  Active: <strong className="text-foreground">{current?.native}</strong> (
                  {current?.name}){current?.rtl ? " · Right-to-left" : ""}
                </span>
                <span>Cached server-side across all modules</span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
