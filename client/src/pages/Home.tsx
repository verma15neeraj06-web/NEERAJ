import { Link } from "wouter";
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Building2,
  Car,
  Clapperboard,
  Cloud,
  Fuel,
  Gem,
  Globe2,
  HandCoins,
  Languages,
  Laptop,
  Leaf,
  LogIn,
  Plane,
  ShieldCheck,
  Ship,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/_core/useAuth";
import { trpc } from "@/_core/trpc";
import { Button } from "@/components/ui/button";
import { Coin } from "@/components/gcc/Coin";
import { WorldMap } from "@/components/gcc/WorldMap";
import { Panel } from "@/components/gcc/ui";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";
import { LANGUAGES } from "@shared/languages";
import { LanguagePicker } from "@/components/gcc/LanguagePicker";
import { LiveWorldRails } from "@/components/gcc/LiveWorldRails";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import {
  ProductImage,
  ProductShowcaseStrip,
  type ProductMediaKey,
} from "@/components/gcc/ProductMedia";

const SCHEMES = (plantationDaily: number, hourly: number) => [
  {
    icon: HandCoins,
    title: "Living Support",
    rate: `${fmtGcc(hourly, 0)} GCC / hour`,
    body: `Credited every hour a consumer holds an active wallet — ${fmtGcc(hourly * 8760, 0)} GCC a year at the current rate.`,
  },
  {
    icon: Sprout,
    title: "Plantation",
    rate: `${fmtGcc(plantationDaily, 0)} GCC / day`,
    body: "A daily credit for every registered consumer, tied to the plantation programme. A consumer may lower their own rate.",
  },
  {
    icon: BadgeCheck,
    title: "Salary",
    rate: "Appointed posts",
    body: "Managers, drivers, nurses, teachers, pilots and more — appointed by the administrator with a printed letter.",
  },
];

/**
 * §1.8 — the landing page is three sections: the policy, consumer access, and
 * administrator access. Everything else on the page supports those three.
 */
export default function Home() {
  const { user } = useAuth();
  const settings = trpc.ref.settings.useQuery();
  const stats = trpc.ref.publicStats.useQuery();
  const market = trpc.ref.coinMarket.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();

  const hourly = Number(settings.data?.hourlyRate ?? 7);
  const plantation = Number(settings.data?.dailyPlantation ?? 4);
  const coinUsd = Number(settings.data?.coinUsd ?? 2.5);
  const s = stats.data;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <Coin size={30} />
            <div className="min-w-0">
              <p className="whitespace-nowrap text-[13px] font-bold leading-tight tracking-tight">
                Global Consumer Coin
              </p>
              <p className="whitespace-nowrap text-[10px] font-medium lowercase tracking-[0.06em] text-muted-foreground">
                globalconsumerscoins.com
              </p>
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 lg:flex"
          >
            {[
              { href: "/currency", label: "Coin & notes" },
              { href: "/wallet/flights", label: "Flights" },
              { href: "/wallet/fuel", label: "Fuel" },
              { href: "/wallet/hotels", label: "Hotels" },
              { href: "/wallet/cabs", label: "Cabs" },
              { href: "/wallet/groceries", label: "Groceries" },
              { href: "/wallet/cinemas", label: "Cinemas" },
              { href: "/wallet/ships", label: "Ships" },
              { href: "/wallet/google-services", label: "Services" },
              { href: "/wallet/jewelry", label: "Jewelry" },
              { href: "/wallet/apparel", label: "Apparel" },
              { href: "/wallet/cosmetics", label: "Cosmetics" },
              { href: "/wallet/recharges", label: "Recharge" },
              { href: "/wallet/electronics", label: "Electronics" },
              { href: "/wallet/healthcare", label: "Healthcare" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap shrink-0 rounded-md px-2 py-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguagePicker compact />
            {user ? (
              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                <Link href={user.role === "admin" ? "/admin" : "/wallet"}>
                  Open {user.role === "admin" ? "console" : "wallet"}
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="hidden whitespace-nowrap shrink-0 sm:inline-flex">
                  <Link href="/login">Log in</Link>
                </Button>
                <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                  <Link href="/register">Register</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ── Section one: the policy ─────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 grid-lines opacity-60" />
        <div className="absolute inset-0 coin-sheen" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-mint/85">
              globalconsumerscoins.com
              <span className="mx-2 text-border">·</span>
              <span className="text-gold-soft">1 GCC = {fmtGcc(coinUsd)} USD</span>
              <span className="mx-2 text-border">·</span>
              <span className="text-muted-foreground">
                {COUNTRIES.length} countries · {LANGUAGES.length} languages
              </span>
            </p>
            <h1 className="text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">
              A settlement unit for
              <span className="gold"> every consumer</span> on earth.
            </h1>
            <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-muted-foreground">
              The Global Consumer Coin pays people for the ordinary work of living — an hourly living
              support credit, a daily plantation credit, and a salary for appointed posts — all connected
              to an international banking wallet, flights, fuel stations, hotels, cab bookings, grocery stores, cinema theaters including Cinépolis, sea ships, cruises &amp; ferries, Google &amp; digital services, certified gems &amp; jewelry, clothes, hosiery &amp; bags, cosmetics &amp; personal care, mobile phone, DTH &amp; broadband recharge, mobile phones, Android smartphones, laptops &amp; computers, and hospitals, clinics, medical stores &amp; wholesale medical agencies across {COUNTRIES.length} countries.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href={user ? "/wallet" : "/register"}>
                  {user ? "Open my wallet" : "Create a wallet"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
              {user?.role === "admin" ? (
                <Button asChild variant="outline" size="lg">
                  <Link href="/currency">
                    <Banknote className="mr-1.5 h-4 w-4" />
                    Coin & notes
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="outline" size="lg">
                  <a href="#market">
                    <Banknote className="mr-1.5 h-4 w-4" />
                    Market value
                  </a>
                </Button>
              )}
            </div>

            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-border pt-6">
              <div>
                <dt className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Living support</dt>
                <dd className="display mt-1 text-[19px] text-foreground">
                  {fmtGcc(hourly, 0)}
                  <span className="ml-1 text-[11px] font-medium text-muted-foreground">/hr</span>
                </dd>
              </div>
              <div>
                <dt className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Plantation</dt>
                <dd className="display mt-1 text-[19px] text-foreground">
                  {fmtGcc(plantation, 0)}
                  <span className="ml-1 text-[11px] font-medium text-muted-foreground">/day</span>
                </dd>
              </div>
              <div>
                <dt className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Reserve</dt>
                <dd className="display mt-1 text-[19px] gold">
                  51<span className="ml-0.5 text-[11px] font-medium text-muted-foreground">%</span>
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex items-center justify-center">
            <div className="relative">
              <div className="absolute -inset-8 rounded-full bg-mint/10 blur-3xl" />
              <div className="relative flex items-center justify-center">
                {/* One coin, two faces — the full 360° turn is what shows the reverse.
                    Sized with clamp() so it is large on a desktop and still fits a
                    phone: 240px floor, 34vw in between, 420px ceiling. */}
                <div className="gcc-hero-coin aspect-square w-[clamp(240px,34vw,420px)]">
                  <Coin size={420} fluid className="drop-shadow-2xl" />
                </div>
              </div>
              <p className="mt-3 text-center text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Obverse · numeral 1 &nbsp;—&nbsp; Reverse · world map
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* The counters: what the scheme has issued (§1.4–1.7) */}
      <section className="border-b border-border bg-card/40">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">
                Mapping · live counters
              </p>
              <h2 className="mt-1.5 text-[22px] font-bold tracking-tight sm:text-[26px]">
                What the scheme has issued
              </h2>
            </div>
            <p className="max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
              Counted from the ledger as accounts are mapped. At the current rate each account receives{" "}
              <span className="num text-foreground">{fmtGcc(s?.livingPerYear ?? 61320, 0)}</span> GCC a year
              in living support and{" "}
              <span className="num text-foreground">{fmtGcc(s?.plantationPerYear ?? 1200, 0)}</span> GCC a
              year in plantation credit.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Accounts mapped", value: String(s?.accounts ?? 0), hint: `of ${COUNTRIES.length} countries` },
              { label: "Coins issued", value: `${fmtCompact(s?.totalIssued ?? 0)} GCC`, hint: "All schemes, all accounts" },
              { label: "Living support issued", value: `${fmtCompact(s?.living ?? 0)} GCC`, hint: `${fmtGcc(hourly, 0)} GCC per hour` },
              { label: "Plantation issued", value: `${fmtCompact(s?.plantation ?? 0)} GCC`, hint: `${fmtGcc(plantation, 0)} GCC per day` },
              { label: "Salary issued", value: `${fmtCompact(s?.salary ?? 0)} GCC`, hint: "Appointed posts" },
              { label: "Pension issued", value: `${fmtCompact(s?.pension ?? 0)} GCC`, hint: "50% of balance on resignation" },
              { label: "Awards issued", value: `${fmtCompact(s?.award ?? 0)} GCC`, hint: "From the 1-trillion fund" },
              { label: "51% reserve", value: `${fmtCompact(s?.reserve ?? 0)} GCC`, hint: "Held in the admin account" },
            ].map((c) => (
              <Panel key={c.label} className="px-4 py-3.5">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {c.label}
                </p>
                <p className="display mt-1.5 text-[19px] leading-none text-foreground">{c.value}</p>
                <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">{c.hint}</p>
              </Panel>
            ))}
          </div>
        </div>
      </section>

      {/* The coin's value in the international market: its USD peg and the main currencies. */}
      <section id="market" className="scroll-mt-20 border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">
                International market value
              </p>
              <h2 className="mt-1.5 text-[22px] font-bold tracking-tight sm:text-[26px]">
                What one GCC is worth today
              </h2>
            </div>
            <p className="max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
              The coin is pegged at <span className="num text-foreground">{fmtGcc(market.data?.coinUsd ?? coinUsd)} USD</span>.
              Other currencies are converted at the live exchange-rate feed
              {market.data?.lastFetchedAt ? ` (last pulled ${new Date(market.data.lastFetchedAt).toLocaleString()})` : ""}.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Panel className="px-4 py-3.5">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                United States dollar
              </p>
              <p className="display mt-1.5 text-[19px] leading-none text-foreground">
                ${fmtGcc(market.data?.coinUsd ?? coinUsd)}
              </p>
              <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">1 GCC · USD peg</p>
            </Panel>
            {(market.data?.rates ?? [])
              .filter((r) => r.currency !== "USD")
              .map((r) => (
                <Panel key={r.currency} className="px-4 py-3.5">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    {r.currency}
                  </p>
                  <p className="display mt-1.5 text-[19px] leading-none text-foreground">
                    {fmtGcc(r.perGcc)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
                    1 GCC · {r.source === "live" ? "live rate" : "set by hand"}
                  </p>
                </Panel>
              ))}
          </div>
          {market.data && market.data.rates.length === 0 && (
            <p className="mt-4 text-[12.5px] text-muted-foreground">
              No exchange rates are on file yet. The administrator can pull the live feed from the console.
            </p>
          )}
        </div>
      </section>

      {/* ── Global ecosystem: banking, travel, fuel, stays & mobility ───── */}
      <section className="border-b border-border bg-card/30">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">
                Global ecosystem
              </p>
              <h2 className="mt-1.5 text-[24px] font-bold tracking-tight sm:text-[28px]">
                Spend and move across {COUNTRIES.length} countries
              </h2>
            </div>
            <p className="max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
              Every service settles directly from your GCC balance in one ledger, available in{" "}
              {LANGUAGES.length} languages worldwide.
            </p>
          </div>

          <div className="mb-5">
            <ProductShowcaseStrip
              showAll
              title="All 17 live-priced global categories"
              subtitle="Prices and media sync automatically from live FX rates and precious-metal spot feeds across all 195 countries — covering travel, retail, tech, hospitals, clinics, pharmacies & wholesale medical agencies."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {([
              {
                icon: Wallet,
                href: user ? "/wallet" : "/register",
                title: "International Banking Wallet",
                meta: "IBAN · SWIFT/BIC GCCBINGW001",
                body: "Multi-currency FX valuation, live payment rails, printable bank statements, QR payments, and instant GCC transfers.",
                cta: user ? "Open wallet" : "Create wallet",
                media: null as ProductMediaKey | null,
              },
              {
                icon: Plane,
                href: "/wallet/flights",
                title: "Flights & Aviation",
                meta: "International & domestic airlines",
                body: "Search routes, compare fares across global carriers, book seats, and receive printable PNR e-tickets settled in GCC.",
                cta: "Book flights",
                media: "aeroplane" as ProductMediaKey,
              },
              {
                icon: Fuel,
                href: "/wallet/fuel",
                title: "Gas, Petrol & EV Stations",
                meta: "Global energy networks",
                body: "Purchase petrol, diesel, CNG, and EV charging at stations worldwide with instant digital fuel receipts.",
                cta: "Buy fuel",
                media: "fuel" as ProductMediaKey,
              },
              {
                icon: Building2,
                href: "/wallet/hotels",
                title: "Hotels & Motels",
                meta: "24 chains · 39+ destinations",
                body: "Reserve international and domestic stays across six property types with printable booking vouchers and instant GCC payment.",
                cta: "Book stays",
                media: "hotel" as ProductMediaKey,
              },
              {
                icon: Car,
                href: "/wallet/cabs",
                title: "Cab, Taxi & Ola Rides",
                meta: "26 operators · 40 fleets",
                body: "Book Ola, Uber, Lyft, Grab, DiDi, Bolt, Careem, and city taxis worldwide with transparent upfront quotes.",
                cta: "Book a ride",
                media: "cab" as ProductMediaKey,
              },
              {
                icon: ShoppingBasket,
                href: "/wallet/groceries",
                title: "Grocery Stores & Supermarkets",
                meta: "195 countries · 201 stores · 43 chains",
                body: "Buy everyday essentials, fresh produce, pantry goods, and household supplies worldwide with delivery or pickup and printable tax receipts.",
                cta: "Shop groceries",
                media: "grocery" as ProductMediaKey,
              },
            ]).map((svc) => (
              <Panel
                key={svc.title}
                className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40"
              >
                <div>
                  {svc.media && (
                    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                      <ProductImage
                        kind={svc.media}
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                  <div className="p-5 pb-0">
                    <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                      <svc.icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-[15px] font-semibold text-foreground">{svc.title}</h3>
                    <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">{svc.meta}</p>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                      {svc.body}
                    </p>
                  </div>
                </div>
                <div className="p-5 pt-4">
                  <Link
                    href={svc.href}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                  >
                    {svc.cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Panel>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="cinema"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Clapperboard className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Cinema Theaters &amp; Cinépolis</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · IMAX, 4DX, Dolby &amp; VIP seats
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Book movie tickets, pick seats on interactive hall maps, add snacks, and print QR gate passes settled in GCC.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/cinemas"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Book tickets
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>

            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="ship"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Ship className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Sea Ships, Cruises &amp; Ferries</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 205 terminals · 32 operators
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Book ocean cruises, international ferries, catamarans, river cruisers, and yachts with QR IMO boarding passes.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/ships"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Book voyages
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>

            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="digital"
                    className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Cloud className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Google &amp; Digital Services</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 26 plans · 12 cloud providers
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Book Google Workspace, Cloud, One, YouTube, Play, Ads, Maps API, Fi, Fiber, Pixel, Microsoft 365, AWS &amp; more.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/google-services"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Book services
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="jewelry"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Gem className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Gems, Jewelry &amp; Ornaments</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 200 boutiques · 26 global houses
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Purchase GIA/IGI diamonds, BIS 916 hallmarked gold, silver, platinum bullion, and heritage ornaments with QR assay certificates.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/jewelry"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Shop jewelry
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>

            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="apparel"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Shirt className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Clothes, Hosiery &amp; Bags</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 201 stores · Male, Female &amp; Child
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Shop apparel, cotton &amp; merino hosiery, kids uniforms, handbags, and luggage with size/color options, delivery, pickup, or fitting booking.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/apparel"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Shop apparel
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>

            <Panel className="group flex flex-col justify-between overflow-hidden transition-colors hover:border-primary/40">
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-secondary">
                  <ProductImage
                    kind="cosmetics"
                    className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 pb-0">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">Cosmetics, Beauty &amp; Care</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 201 stores · 28 global brands
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    Buy skincare, makeup, grooming, children's gentle care, and fragrances or book salon sessions with QR GMP tax invoices.
                  </p>
                </div>
              </div>
              <div className="p-5 pt-4">
                <Link
                  href="/wallet/cosmetics"
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground"
                >
                  Shop cosmetics
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Panel>
          </div>

          <Panel className="group mt-4 flex flex-col justify-between gap-4 overflow-hidden sm:flex-row sm:items-center">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative h-36 w-full shrink-0 overflow-hidden border-b border-border bg-secondary sm:h-28 sm:w-44 sm:border-b-0 sm:border-r">
                <ProductImage
                  kind="mobile"
                  className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex items-start gap-3.5 px-5 sm:px-0 sm:py-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                  <Smartphone className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-foreground">Mobile Phone, DTH &amp; Broadband Recharge</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 216 telecom &amp; DTH operators · E.164 dial codes
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                    Prepaid &amp; postpaid mobile top-ups, DTH satellite TV, fiber broadband, global travel eSIMs, and landline/VoIP credits with voucher PINs and printable QR tax receipts.
                  </p>
                </div>
              </div>
            </div>
            <Link
              href="/wallet/recharges"
              className="inline-flex shrink-0 items-center gap-1.5 px-5 pb-5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground sm:pb-0 sm:pr-5"
            >
              Recharge now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Panel>

          <Panel className="group mt-4 flex flex-col justify-between gap-4 overflow-hidden sm:flex-row sm:items-center">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="grid h-36 w-full shrink-0 grid-cols-2 overflow-hidden border-b border-border bg-secondary sm:h-28 sm:w-44 sm:border-b-0 sm:border-r">
                <div className="overflow-hidden border-r border-border/50">
                  <ProductImage
                    kind="mobile"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
                  />
                </div>
                <div className="overflow-hidden">
                  <ProductImage
                    kind="computer"
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
                  />
                </div>
              </div>
              <div className="flex items-start gap-3.5 px-5 sm:px-0 sm:py-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                  <Laptop className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-foreground">Mobile Phones, Android, Laptops &amp; Computers</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 201 authorized stores · 24 global brands
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                    Buy Android phones, flagship smartphones, feature &amp; rugged mobiles, laptops, desktops, and tablets with warranty serial numbers, handover OTPs, Care+ add-ons, and printable QR tax invoices.
                  </p>
                </div>
              </div>
            </div>
            <Link
              href="/wallet/electronics"
              className="inline-flex shrink-0 items-center gap-1.5 px-5 pb-5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground sm:pb-0 sm:pr-5"
            >
              Shop electronics
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Panel>

          <Panel className="group mt-4 flex flex-col justify-between gap-4 overflow-hidden sm:flex-row sm:items-center">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="grid h-36 w-full shrink-0 grid-cols-2 grid-rows-2 overflow-hidden border-b border-border bg-secondary sm:h-28 sm:w-44 sm:border-b-0 sm:border-r">
                <div className="overflow-hidden border-b border-r border-border/50">
                  <ProductImage kind="hospital" className="h-full w-full object-cover" />
                </div>
                <div className="overflow-hidden border-b border-border/50">
                  <ProductImage kind="clinic" className="h-full w-full object-cover" />
                </div>
                <div className="overflow-hidden border-r border-border/50">
                  <ProductImage kind="pharmacy" className="h-full w-full object-cover" />
                </div>
                <div className="overflow-hidden">
                  <ProductImage kind="medical_wholesale" className="h-full w-full object-cover" />
                </div>
              </div>
              <div className="flex items-start gap-3.5 px-5 sm:px-0 sm:py-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                  <Stethoscope className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-foreground">Hospitals, Clinics, Medical Stores &amp; Wholesale Agencies</h3>
                  <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                    195 countries · 24 accredited networks · JCI / NABH / WHO GPP &amp; GDP
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                    Book hospital care packages, doctor consultations, ISO 15189 lab scans, Rx pharmacy refills, medical devices, and cold-chain B2B wholesale crates with QR authorizations, handover OTPs, and printable tax invoices.
                  </p>
                </div>
              </div>
            </div>
            <Link
              href="/wallet/healthcare"
              className="inline-flex shrink-0 items-center gap-1.5 px-5 pb-5 text-[12.5px] font-medium text-mint transition-colors hover:text-foreground sm:pb-0 sm:pr-5"
            >
              Open healthcare
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Panel>

          <Panel className="mt-4 flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                <Languages className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-foreground">195-Country Languages</h3>
                <p className="mt-0.5 text-[11.5px] font-medium text-gold-soft">
                  {LANGUAGES.length} languages · RTL ready
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                  Translate every menu, form, catalog, booking portal, maritime directory, and tax certificate worldwide.
                </p>
              </div>
            </div>
            <div className="w-full shrink-0 sm:w-[220px]">
              <LanguagePicker className="w-full" />
            </div>
          </Panel>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">Three credit streams</p>
          <h2 className="mt-1.5 text-[24px] font-bold tracking-tight sm:text-[28px]">How a wallet fills</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {SCHEMES(plantation, hourly).map((sc) => (
            <Panel key={sc.title} className="p-5">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-mint">
                <sc.icon className="h-4 w-4" />
              </div>
              <h3 className="text-[15px] font-semibold">{sc.title}</h3>
              <p className="mt-0.5 text-[12.5px] font-medium text-gold-soft">{sc.rate}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{sc.body}</p>
            </Panel>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card/40">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">Policy</p>
            <h2 className="mt-1.5 text-[24px] font-bold tracking-tight sm:text-[28px]">What the coin guarantees</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Wallet, t: "One wallet per person", b: "A GCC-CC-SS-00000-00000 wallet ID, a QR code, and a ledger that records every movement." },
              { icon: Globe2, t: "195 countries", b: "Every country has a code, a currency and a quality index across fifteen parameters." },
              { icon: Banknote, t: "Notes from 1 to 500", b: "Nine denominations, each with its own colour and serial, printable from the console." },
              { icon: Leaf, t: "A 51% reserve", b: "Just over half of every coin issued is held back in reserve, never spent." },
            ].map((p) => (
              <div key={p.t} className="rounded-xl border border-border bg-card p-4">
                <p.icon className="h-4 w-4 text-gold-soft" />
                <h3 className="mt-2.5 text-[13.5px] font-semibold">{p.t}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{p.b}</p>
              </div>
            ))}
          </div>
          {(liveRails.data?.total ?? 0) > 0 && (
            <div className="mt-8">
              <LiveWorldRails compact />
            </div>
          )}
        </div>
      </section>

      {/* ── Sections two and three: consumer and administrator access ───── */}
      <section className="relative overflow-hidden">
        <WorldMap className="pointer-events-none absolute inset-0 h-full w-full" opacity={0.08} />
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">Access</p>
            <h2 className="mt-1.5 text-[24px] font-bold tracking-tight sm:text-[28px]">
              Two doors, one platform
            </h2>
            <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">
              Section two is the consumer wallet — log in, recover a password, or register. Section three is
              the administrator console, held by a single account.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Panel className="p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint/80">
                Section 2 · Consumer
              </p>
              <h3 className="mt-1.5 text-[19px] font-bold tracking-tight">Open a wallet</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                Register with your name, gender, age, occupation, email, mobile, address, country, state,
                city, PIN code and nominee. Your wallet starts accruing living support the moment it exists.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/register">
                    <UserPlus className="mr-1.5 h-4 w-4" />
                    Register
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/login">
                    <LogIn className="mr-1.5 h-4 w-4" />
                    Log in
                  </Link>
                </Button>
              </div>
            </Panel>

            <Panel className="p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold/80">
                Section 3 · Administrator
              </p>
              <h3 className="mt-1.5 text-[19px] font-bold tracking-tight">The console</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                Set the scheme rates, appoint posts, decide resignations and awards, allocate the emergency
                fund, and read the global analytics. One administrator — the Ex Site Quality Manager.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link href="/admin/login">
                    <ShieldCheck className="mr-1.5 h-4 w-4" />
                    Admin log in
                  </Link>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/admin/register">Admin register</Link>
                </Button>
              </div>
            </Panel>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-[12px] text-muted-foreground sm:px-6">
          <p>
            <strong className="font-semibold text-foreground">globalconsumerscoins.com</strong>
            <span className="mx-2 text-border">·</span>
            Global Consumer Coin · {COUNTRIES.length} countries · {LANGUAGES.length} languages · 1 GCC = {fmtGcc(coinUsd)} USD
          </p>
          <p>
            {(liveRails.data?.total ?? 0) > 0
              ? `Connected to ${liveRails.data?.total} live bank, UPI, card & global payment rails.`
              : "GCC is an in-app settlement unit."}
          </p>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-border pt-3 leading-relaxed">
            <p>
              Customer support:{" "}
              <OfficialEmailLink role="support" subject="Global Consumer Coin — customer support" />
              <span className="mx-2 text-border">·</span>
              Administrator:{" "}
              <OfficialEmailLink role="admin" subject="Global Consumer Coin — administrator" />
            </p>
            <nav aria-label="Footer" className="flex flex-wrap items-center gap-3 text-[11.5px]">
              <Link href="/currency" className="hover:text-foreground">Coin & notes</Link>
              <Link href="/wallet/flights" className="hover:text-foreground">Flights</Link>
              <Link href="/wallet/fuel" className="hover:text-foreground">Fuel</Link>
              <Link href="/wallet/hotels" className="hover:text-foreground">Hotels</Link>
              <Link href="/wallet/cabs" className="hover:text-foreground">Cabs</Link>
              <Link href="/wallet/groceries" className="hover:text-foreground">Groceries</Link>
              <Link href="/wallet/cinemas" className="hover:text-foreground">Cinemas</Link>
              <Link href="/wallet/ships" className="hover:text-foreground">Ships</Link>
              <Link href="/wallet/google-services" className="hover:text-foreground">Services</Link>
              <Link href="/wallet/jewelry" className="hover:text-foreground">Jewelry</Link>
              <Link href="/wallet/apparel" className="hover:text-foreground">Apparel</Link>
              <Link href="/wallet/cosmetics" className="hover:text-foreground">Cosmetics</Link>
              <Link href="/wallet/recharges" className="hover:text-foreground">Recharge</Link>
              <Link href="/wallet/electronics" className="hover:text-foreground">Electronics</Link>
              <Link href="/wallet/healthcare" className="hover:text-foreground">Healthcare</Link>
              <Link href="/login" className="hover:text-foreground">Consumer login</Link>
              <Link href="/admin/login" className="hover:text-foreground">Admin console</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
