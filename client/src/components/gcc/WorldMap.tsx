import { useMemo } from "react";

/**
 * A stylised world map drawn from a coarse equirectangular landmass path.
 * Used as the wallet background (§2.9) and on the admin overview (§4.7).
 * It is decorative: it marks the account's country, not a live geo lookup.
 */
export function WorldMap({
  className = "",
  highlight,
  opacity = 0.16,
}: {
  className?: string;
  highlight?: string;
  opacity?: number;
}) {
  const id = useMemo(() => `map-${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <svg
      viewBox="0 0 1000 500"
      className={className}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={`${id}-land`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#12a150" stopOpacity={opacity * 1.6} />
          <stop offset="100%" stopColor="#c9a227" stopOpacity={opacity} />
        </linearGradient>
        <pattern id={`${id}-grid`} width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M50 0H0V50" fill="none" stroke="#12a150" strokeOpacity={opacity * 0.35} strokeWidth="0.6" />
        </pattern>
      </defs>

      <rect width="1000" height="500" fill={`url(#${id}-grid)`} />

      {/* Coarse continental silhouettes — decorative, not survey-accurate. */}
      <g fill={`url(#${id}-land)`} stroke="#12a150" strokeOpacity={opacity * 0.9} strokeWidth="0.8">
        {/* North America */}
        <path d="M120 96 L196 78 L262 92 L286 128 L262 168 L232 196 L206 236 L176 250 L150 226 L138 186 L112 158 Z" />
        {/* Central America */}
        <path d="M196 250 L226 262 L244 288 L222 300 L198 282 Z" />
        {/* South America */}
        <path d="M262 300 L306 292 L336 320 L330 372 L306 424 L282 452 L262 424 L252 372 L246 330 Z" />
        {/* Europe */}
        <path d="M452 96 L512 84 L548 100 L556 132 L532 158 L500 168 L470 152 L448 126 Z" />
        {/* Africa */}
        <path d="M462 186 L520 176 L560 196 L572 240 L556 300 L528 352 L498 372 L474 340 L458 288 L448 236 Z" />
        {/* Middle East / Asia */}
        <path d="M560 120 L660 96 L760 108 L836 140 L860 186 L826 220 L768 232 L716 214 L664 226 L612 206 L576 176 Z" />
        {/* South Asia */}
        <path d="M664 226 L700 236 L712 272 L692 306 L668 288 L656 254 Z" />
        {/* South-east Asia */}
        <path d="M760 250 L800 244 L826 268 L812 300 L780 306 L756 282 Z" />
        {/* Australia */}
        <path d="M812 340 L872 330 L906 356 L898 396 L856 412 L818 392 Z" />
        {/* Greenland */}
        <path d="M330 40 L392 34 L414 62 L392 92 L344 88 L322 64 Z" />
      </g>

      {highlight && (
        <g>
          <circle cx="500" cy="250" r="7" fill="#c9a227" fillOpacity="0.9" />
          <circle cx="500" cy="250" r="16" fill="none" stroke="#c9a227" strokeOpacity="0.5" strokeWidth="1.2" />
          <circle cx="500" cy="250" r="28" fill="none" stroke="#c9a227" strokeOpacity="0.22" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}

/** A small locator card: country, state and city with a map behind it. */
export function LocationMap({
  country,
  state,
  city,
  className = "",
}: {
  country: string;
  state?: string | null;
  city?: string | null;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-xl border border-border bg-card ${className}`}>
      <WorldMap className="absolute inset-0 h-full w-full" opacity={0.22} highlight={country} />
      <div className="relative flex h-full flex-col justify-end gap-1 p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-mint/80">Your location</p>
        <p className="text-[15px] font-semibold leading-tight text-foreground">{city || "—"}</p>
        <p className="text-[12px] text-muted-foreground">
          {[state, country].filter(Boolean).join(", ") || "—"}
        </p>
      </div>
    </div>
  );
}
