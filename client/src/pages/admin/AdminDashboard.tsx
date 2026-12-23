import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  Award,
  Banknote,
  BedDouble,
  Car,
  Check,
  CheckCircle2,
  Clapperboard,
  ClipboardList,
  Cloud,
  Coins,
  Copy,
  CreditCard,
  Download,
  Fuel,
  Gem,
  Globe2,
  Landmark,
  Laptop,
  Layers,
  LifeBuoy,
  Link2,
  Plane,
  Plug,
  Printer,
  ShieldCheck,
  Ship,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Coin } from "@/components/gcc/Coin";
import { LiveWorldRails } from "@/components/gcc/LiveWorldRails";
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
import { printWalletStatement } from "@/lib/print";
import {
  BANK_SWIFT_CODE,
  COUNTRY_BY_CODE,
  LEDGER_LABELS,
  fmtCompact,
  fmtGcc,
  fmtUsd,
  formatIban,
  walletIban,
} from "@shared/gcc";

const PRIORITY_CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED", "JPY", "CHF", "SGD", "AUD", "CAD"];

function fmtCurrencyAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: Math.abs(amount) >= 1e9 ? "compact" : "standard",
      maximumFractionDigits: currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${fmtCompact(amount)} ${currency}`;
  }
}

export default function AdminDashboard() {
  const summary = trpc.admin.summary.useQuery();
  const analytics = trpc.admin.analytics.useQuery();
  const incomplete = trpc.admin.incompleteRegistrations.useQuery();
  const bank = trpc.admin.coinBank.useQuery();
  const adminWallet = trpc.admin.wallet.useQuery();
  const adminLedger = trpc.admin.ledger.useQuery();
  const currentAccount = trpc.admin.bankAccount.useQuery();
  const market = trpc.ref.coinMarket.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();

  const [selectedCurrency, setSelectedCurrency] = useState<string>("USD");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const currencyOptions = useMemo(() => {
    const rates = market.data?.rates ?? [];
    const byCode = new Map(rates.map((r) => [r.currency, r]));
    const ordered: string[] = [];
    for (const c of PRIORITY_CURRENCIES) {
      if (c === "USD" || byCode.has(c)) ordered.push(c);
    }
    for (const r of rates) {
      if (!ordered.includes(r.currency)) ordered.push(r.currency);
    }
    return ordered.slice(0, 10);
  }, [market.data]);

  const activeCurrency = currencyOptions.includes(selectedCurrency) ? selectedCurrency : "USD";

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      // Clipboard may be blocked; value remains visible to select.
    }
  }

  if (summary.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Reading the console…" />
      </AppShell>
    );
  }
  if (summary.error) {
    return (
      <AppShell variant="admin">
        <ErrorNote>{summary.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const d = summary.data!;
  const st = d.settings;
  const coinUsd = Number(st.coinUsd ?? 2.5);
  const topCountries = (analytics.data?.byCountry ?? []).slice(0, 6);
  const maxCoins = Math.max(...topCountries.map((c) => c.coins), 1);

  const aw = adminWallet.data?.wallet;
  const ap = adminWallet.data?.profile;
  const adminBalance = Number(aw?.balance ?? 0);
  const adminReserved = Number(aw?.reserved ?? 0);
  const adminPension = Number(aw?.pensionBalance ?? 0);
  const adminAdvance = Number(aw?.advanceOutstanding ?? 0);
  const adminCountry = ap ? COUNTRY_BY_CODE[ap.countryCode] : undefined;
  const adminWalletId = aw?.walletId ?? "";
  const adminIban = adminWalletId ? walletIban(ap?.countryCode, adminWalletId) : "";
  const adminIbanFormatted = adminIban ? formatIban(adminIban) : "—";

  const opAcct = currentAccount.data?.account ?? null;
  const opBalance = Number(opAcct?.balance ?? 0);
  const swiftCode = opAcct?.swiftCode ?? BANK_SWIFT_CODE;
  const railCount = liveRails.data?.total ?? 0;

  const rateMap = new Map((market.data?.rates ?? []).map((r) => [r.currency, r]));
  const activeRate = activeCurrency === "USD" ? null : rateMap.get(activeCurrency) ?? null;
  const toActiveCurrency = (gcc: number) => {
    if (activeCurrency === "USD" || !activeRate) {
      return fmtCurrencyAmount(gcc * coinUsd, "USD");
    }
    return fmtCurrencyAmount(gcc * activeRate.perGcc, activeCurrency);
  };

  function handlePrintAdminStatement() {
    if (!aw) return;
    const rows = (adminLedger.data ?? []).slice(0, 40);
    printWalletStatement({
      holderName: `${ap?.fullName?.trim() || "Administrator"} (Treasury & Admin Wallet)`,
      walletId: aw.walletId,
      ibanFormatted: adminIbanFormatted,
      swiftCode,
      settlementCurrency: adminCountry?.currency ?? "USD",
      location: [ap?.city, ap?.state, adminCountry?.name].filter(Boolean).join(", ") || "Global Treasury",
      status: aw.status === "active" ? "Active · Administrator" : aw.status,
      balanceGcc: fmtGcc(adminBalance),
      balanceUsd: fmtUsd(adminBalance),
      selectedCurrency: activeCurrency !== "USD" && activeRate ? activeCurrency : undefined,
      selectedCurrencyValue:
        activeCurrency !== "USD" && activeRate
          ? fmtCurrencyAmount(adminBalance * activeRate.perGcc, activeCurrency)
          : undefined,
      coinUsd: fmtGcc(coinUsd),
      pensionGcc: fmtGcc(adminPension),
      reservedGcc: fmtGcc(adminReserved),
      advanceGcc: fmtGcc(adminAdvance),
      bankAccountNumber: opAcct?.accountNumber ?? null,
      bankHolderName: opAcct?.holderName ?? null,
      liveRailsCount: railCount,
      entries: rows.map((row) => {
        const amt = Number(row.amount);
        return {
          date: new Date(row.createdAt).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
          kind: LEDGER_LABELS[row.kind] ?? row.kind,
          detail: row.note ?? row.counterparty ?? "—",
          amount: `${amt >= 0 ? "+" : ""}${fmtGcc(amt)}`,
          balanceAfter: fmtGcc(row.balanceAfter),
        };
      }),
    });
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="International banking & treasury console"
          title="The coin, at a glance"
          description="Global issuance, 51% treasury reserve, institutional SWIFT/IBAN credentials, multi-currency FX valuation, and live payment rails."
          action={
            <div className="flex flex-wrap gap-2">
              {aw && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={handlePrintAdminStatement}
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Print statement
                </Button>
              )}
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/coin-bank">
                  <Landmark className="mr-1 h-3.5 w-3.5" />
                  Coin bank
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/current-account">Current account</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/analytics">Analytics</Link>
              </Button>
              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/settings">Scheme settings</Link>
              </Button>
            </div>
          }
        />

        {/* ── multi-currency valuation bar ─────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="text-[12px] text-muted-foreground">
            <span>Valuation currency</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="num text-foreground/90">
              {activeCurrency === "USD" || !activeRate
                ? `1 GCC = ${fmtGcc(coinUsd)} USD`
                : `1 GCC = ${activeRate.perGcc.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${activeCurrency}`}
            </span>
            {market.data?.source === "live" && market.data?.lastFetchedAt && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>Live FX feed</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {currencyOptions.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedCurrency(code)}
                className={`num whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  activeCurrency === code
                    ? "border-mint/50 bg-primary/20 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* ── headline figures ────────────────────────────────────────── */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="coin-sheen p-5" glow={false}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-mint/80">Total issued</p>
                <p className="display mt-2 text-[28px] leading-none">{fmtCompact(d.totalIssued)}</p>
                <p className="num mt-1.5 text-[12px] text-muted-foreground">
                  GCC · <span className="gold">{toActiveCurrency(d.totalIssued)}</span>
                </p>
              </div>
              <Coin size={54} className="shrink-0 drop-shadow-lg" />
            </div>
          </Panel>
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold/80">
              Reserve ({d.reservePercent}%)
            </p>
            <p className="display mt-2 text-[28px] leading-none gold">{fmtCompact(d.reserve)}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {toActiveCurrency(d.reserve)} · Held back
            </p>
          </Panel>
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Held in wallets
            </p>
            <p className="display mt-2 text-[28px] leading-none">{fmtCompact(d.totalHeld)}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {d.accountCount} accounts · {toActiveCurrency(d.totalHeld)}
            </p>
          </Panel>
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Deduction account
            </p>
            <p className="display mt-2 text-[28px] leading-none">{fmtCompact(st.deductionBalance)}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {toActiveCurrency(Number(st.deductionBalance))} · Fees &amp; caps
            </p>
          </Panel>
        </div>

        {/* ── institutional banking wallet & clearing coordinates ───────── */}
        <Panel>
          <PanelHeader
            title="Admin banking wallet & global clearing"
            subtitle="Institutional SWIFT/BIC, administrator ISO 13616 Wallet IBAN, operating current account, and connected clearing rails."
            action={
              <span className="num text-[12px] font-medium text-mint">
                {railCount > 0 ? `${railCount} live world rails` : "Global rails ready"}
              </span>
            }
          />
          <PanelBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Admin wallet balance
                </p>
                <p className="display mt-1.5 text-[22px] leading-none text-foreground">
                  {fmtCompact(adminBalance)} <span className="text-[13px] text-mint">GCC</span>
                </p>
                <p className="num mt-1.5 text-[12px] gold">{toActiveCurrency(adminBalance)}</p>
                {adminWalletId && (
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="num truncate">{adminWalletId}</span>
                    <button
                      type="button"
                      onClick={() => copyValue("adminWalletId", adminWalletId)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-mint hover:underline"
                    >
                      {copiedKey === "adminWalletId" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "adminWalletId" ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}
              </div>

              <div className="border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Admin Wallet IBAN
                </p>
                <p className="num mt-1.5 break-all text-[13.5px] font-semibold text-foreground">{adminIbanFormatted}</p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span>ISO 13616 · {adminCountry?.currency ?? "USD"}</span>
                  {adminIban && (
                    <button
                      type="button"
                      onClick={() => copyValue("adminIban", adminIban)}
                      className="inline-flex items-center gap-1 font-medium text-mint hover:underline"
                    >
                      {copiedKey === "adminIban" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "adminIban" ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
              </div>

              <div className="border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Institution SWIFT / BIC
                </p>
                <p className="num mt-1.5 text-[15px] font-semibold text-foreground">{swiftCode}</p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span>ISO 9362 · ISO 20022</span>
                  <button
                    type="button"
                    onClick={() => copyValue("swift", swiftCode)}
                    className="inline-flex items-center gap-1 font-medium text-mint hover:underline"
                  >
                    {copiedKey === "swift" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === "swift" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Operating current account
                </p>
                {opAcct ? (
                  <>
                    <p className="num mt-1.5 text-[14.5px] font-semibold text-foreground">
                      {fmtGcc(opBalance)} GCC
                    </p>
                    <p className="num mt-1 text-[11.5px] text-muted-foreground">
                      {opAcct.accountNumber} · {opAcct.status === "open" ? "Fully operated" : opAcct.status}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                      <Link href="/admin/current-account" className="text-mint hover:underline">
                        Manage account
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyValue("opAcct", opAcct.accountNumber)}
                        className="inline-flex items-center gap-1 font-medium text-mint hover:underline"
                      >
                        {copiedKey === "opAcct" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === "opAcct" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-[14px] font-semibold text-amber-300">Not opened yet</p>
                    <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                      <Link href="/admin/current-account" className="font-medium text-mint hover:underline">
                        Open operating account →
                      </Link>
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/rails">
                  <Plug className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Payment rails ({railCount})
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/gateway">
                  <CreditCard className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Gateway, FX &amp; Cross-border
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/current-account">
                  <Landmark className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Current account
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/deposits">
                  <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Deposit claims
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/deduction">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  51% Reserve &amp; deductions
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/flights">
                  <Plane className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Flight bookings
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/fuel">
                  <Fuel className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Fuel &amp; petrol stations
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/hotels">
                  <BedDouble className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Hotels &amp; motels
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/cabs">
                  <Car className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cabs, taxis &amp; rides
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/groceries">
                  <ShoppingBasket className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Grocery stores
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/cinemas">
                  <Clapperboard className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cinema &amp; Cinépolis
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/ships">
                  <Ship className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Sea ships &amp; cruises
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/google-services">
                  <Cloud className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Google &amp; digital services
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/jewelry">
                  <Gem className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Gems &amp; jewelry
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/apparel">
                  <Shirt className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Clothes, hosiery &amp; bags
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/cosmetics">
                  <Sparkles className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cosmetics &amp; beauty
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/recharges">
                  <Smartphone className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Mobile &amp; DTH recharge
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/electronics">
                  <Laptop className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Phones, laptops &amp; PCs
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/healthcare">
                  <Stethoscope className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Hospitals &amp; medical
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/dual-rail">
                  <Layers className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Dual-rail stack
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/ledger">
                  <Wallet className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Admin ledger
                </Link>
              </Button>
              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                <a href="/api/admin/download-source?mode=full" download>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download full app (.zip)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <a href="/api/admin/download-source?mode=code-only" download>
                  <Download className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Download code only (.zip)
                </a>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/admin/bridge">
                  <Link2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Teamily sync bridge
                </Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        {/* ── scheme totals ───────────────────────────────────────────── */}
        <TreasuryStrip data={bank.data} isLoading={bank.isLoading} error={bank.error?.message} />

        <Panel>
          <PanelHeader
            title="Scheme totals"
            subtitle="What each credit stream has paid out since the coin began."
          />
          <PanelBody className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Stat label="Living support" value={fmtCompact(d.schemeTotals.living ?? 0)} tone="mint" hint={`${fmtGcc(st.hourlyRate, 0)} GCC/hour`} />
            <Stat label="Plantation" value={fmtCompact(d.schemeTotals.plantation ?? 0)} hint={`${fmtGcc(st.dailyPlantation, 0)} GCC/day`} />
            <Stat label="Salary" value={fmtCompact(d.schemeTotals.salary ?? 0)} hint="Appointed posts" />
            <Stat label="Awards" value={fmtCompact(d.schemeTotals.award ?? 0)} tone="gold" hint="Annual awards" />
          </PanelBody>
        </Panel>

        {/* ── registration completeness ─────────────────────────────────── */}
        <RegistrationSummary
          data={incomplete.data}
          isLoading={incomplete.isLoading}
          error={incomplete.error?.message}
        />

        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          {/* ── top countries ─────────────────────────────────────────── */}
          <Panel>
            <PanelHeader
              title="Coins by country"
              subtitle="The six largest holdings, with each country's share of all coins."
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/analytics">
                    All countries
                    <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              }
            />
            {topCountries.length === 0 ? (
              <EmptyState
                icon={<Globe2 className="h-5 w-5" />}
                title="No accounts yet"
                body="Once consumers register, their countries and holdings appear here."
              />
            ) : (
              <PanelBody className="space-y-3">
                {topCountries.map((c) => (
                  <div key={c.countryCode}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="truncate text-[12.5px] text-foreground/90">{c.countryName}</span>
                      <span className="num shrink-0 text-[12px] text-muted-foreground">
                        {fmtCompact(c.coins)} · {c.share.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-mint"
                        style={{ width: `${Math.max(2, (c.coins / maxCoins) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </PanelBody>
            )}
          </Panel>

          {/* ── funds & queues ────────────────────────────────────────── */}
          <div className="space-y-4">
            <Panel>
              <PanelHeader title="Funds" />
              <PanelBody className="space-y-3">
                <FundRow
                  icon={LifeBuoy}
                  label="Emergency fund"
                  value={fmtCompact(st.emergencyBalance)}
                  href="/admin/emergency-fund"
                />
                <FundRow icon={Award} label="Award fund" value={fmtCompact(st.awardBalance)} href="/admin/awards" />
                <FundRow icon={Coins} label="Deduction account" value={fmtCompact(st.deductionBalance)} href="/admin/deduction" />
                <FundRow icon={Banknote} label="Account cap" value={fmtCompact(st.accountCap)} href="/admin/settings" />
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Waiting on you" />
              <PanelBody className="space-y-2.5">
                <QueueRow
                  icon={UserCog}
                  label="Resignations"
                  count={d.pendingResignations}
                  href="/admin/resignations"
                />
                <QueueRow icon={ShieldCheck} label="Complaints" count={d.openComplaints} href="/admin/resignations" />
                <QueueRow icon={Users} label="Accounts" count={d.accountCount} href="/admin/accounts" />
                <QueueRow
                  icon={ClipboardList}
                  label="Incomplete records"
                  count={incomplete.data?.incompleteCount ?? 0}
                  href="/admin/incomplete-registrations"
                />
              </PanelBody>
            </Panel>
          </div>
        </div>

        <LiveWorldRails compact />
      </div>
    </AppShell>
  );
}

/**
 * The coin bank's balance sheet, condensed to one strip.
 */
function TreasuryStrip({
  data,
  isLoading,
  error,
}: {
  data?: {
    bankHeld: number;
    inWallets: number;
    accountedFor: number;
    reserveTarget: number;
    reserveShortfall: number;
    reserveFunded: boolean;
    reservePercent: number;
    coinUsd: number;
    reversed: { total: number; entries: number; accounts: number };
    fakeDeletedAccounts: number;
  };
  isLoading: boolean;
  error?: string;
}) {
  if (error) {
    return (
      <Panel>
        <PanelHeader title="Coin bank" />
        <div className="p-5">
          <ErrorNote>{error}</ErrorNote>
        </div>
      </Panel>
    );
  }

  if (isLoading || !data) {
    return (
      <Panel>
        <PanelHeader title="Coin bank" />
        <PanelBody>
          <div className="h-[58px] animate-pulse rounded-lg bg-secondary/60" />
        </PanelBody>
      </Panel>
    );
  }

  const bankShare = data.accountedFor > 0 ? (data.bankHeld / data.accountedFor) * 100 : 0;
  const walletShare = data.accountedFor > 0 ? (data.inWallets / data.accountedFor) * 100 : 0;

  return (
    <Panel>
      <PanelHeader
        title="Coin bank"
        subtitle="The treasury in one line — what the bank holds, what consumers hold, and whether the reserve is funded."
        action={
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/coin-bank">
              Full statement
              <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />
      <PanelBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StripFigure
            label="Held by the bank"
            value={fmtCompact(data.bankHeld)}
            hint={`${bankShare.toFixed(1)}% of the coin`}
            tone="gold"
          />
          <StripFigure
            label="Held in wallets"
            value={fmtCompact(data.inWallets)}
            hint={`${walletShare.toFixed(1)}% of the coin`}
          />
          <StripFigure
            label="Accounted for"
            value={fmtCompact(data.accountedFor)}
            hint={`Bank + wallets · ${fmtUsd(data.accountedFor)}`}
          />
          <StripFigure
            label={`Reserve (${data.reservePercent}%)`}
            value={fmtCompact(data.reserveTarget)}
            hint={
              data.reserveFunded
                ? "Fully funded"
                : `${fmtCompact(data.reserveShortfall)} short`
            }
            tone={data.reserveFunded ? "mint" : "warn"}
          />
        </div>

        {/* the split, as one bar — the two shares add to 100% */}
        <div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-gradient-to-r from-gold to-gold-soft"
              style={{ width: `${Math.max(0, Math.min(100, bankShare))}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-primary to-mint"
              style={{ width: `${Math.max(0, Math.min(100, walletShare))}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="num">Bank {bankShare.toFixed(1)}%</span>
            <span className="num">Wallets {walletShare.toFixed(1)}%</span>
          </div>
        </div>

        {/* coin taken back from fake-deleted accounts — a running total, not a pot */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 px-3.5 py-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Reversed coin
            </p>
            <p className="display mt-1.5 text-[20px] leading-none text-amber-300">
              {fmtCompact(data.reversed.total)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {fmtUsd(data.reversed.total)} · {data.reversed.accounts}{" "}
              {data.reversed.accounts === 1 ? "account" : "accounts"} ·{" "}
              {data.reversed.entries} ledger {data.reversed.entries === 1 ? "entry" : "entries"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={data.fakeDeletedAccounts > 0 ? "warn" : "muted"}>
              {data.fakeDeletedAccounts} hidden {data.fakeDeletedAccounts === 1 ? "account" : "accounts"}
            </Badge>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/coin-bank">
                Reversed coin
                <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </PanelBody>
    </Panel>
  );
}

function StripFigure({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "gold" | "mint" | "warn";
}) {
  const valueTone =
    tone === "gold" ? "gold" : tone === "mint" ? "text-mint" : tone === "warn" ? "text-destructive" : "";
  return (
    <div className="rounded-lg border border-border/60 px-3.5 py-3">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className={`display mt-1.5 text-[20px] leading-none ${valueTone}`}>{value}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function RegistrationSummary({
  data,
  isLoading,
  error,
}: {
  data?: {
    incompleteCount: number;
    totalAccounts: number;
    byField: { field: string; accounts: number }[];
  };
  isLoading: boolean;
  error?: string;
}) {
  if (error) {
    return (
      <Panel>
        <PanelHeader title="Registration completeness" />
        <div className="p-5">
          <ErrorNote>{error}</ErrorNote>
        </div>
      </Panel>
    );
  }

  if (isLoading || !data) {
    return (
      <Panel>
        <PanelHeader title="Registration completeness" />
        <PanelBody>
          <div className="h-[74px] animate-pulse rounded-lg bg-secondary/60" />
        </PanelBody>
      </Panel>
    );
  }

  const { incompleteCount, totalAccounts, byField } = data;
  const completeCount = Math.max(0, totalAccounts - incompleteCount);
  const completeShare = totalAccounts > 0 ? (completeCount / totalAccounts) * 100 : 100;
  const allComplete = incompleteCount === 0;
  const topFields = byField.slice(0, 6);
  const hiddenFields = byField.length - topFields.length;

  return (
    <Panel>
      <PanelHeader
        title="Registration completeness"
        subtitle="Every registration field is compulsory. This is how much of the register is complete, and what the rest is short of."
        action={
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/incomplete-registrations">
              Open list
              <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />
      <PanelBody className="grid gap-5 lg:grid-cols-[minmax(0,260px)_1fr]">
        <div>
          <div className="flex items-baseline gap-2">
            <span
              className={
                allComplete
                  ? "display text-[30px] leading-none text-mint"
                  : "display text-[30px] leading-none gold"
              }
            >
              {incompleteCount}
            </span>
            <span className="text-[12px] text-muted-foreground">
              of {totalAccounts} {totalAccounts === 1 ? "account" : "accounts"} incomplete
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={
                allComplete
                  ? "h-full rounded-full bg-mint"
                  : "h-full rounded-full bg-gradient-to-r from-gold to-mint"
              }
              style={{ width: `${Math.max(allComplete ? 100 : 2, completeShare)}%` }}
            />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            {allComplete ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-mint" />
                Every record has all sixteen fields.
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-mint" />
                {completeCount} complete · {completeShare.toFixed(0)}% of the register
              </>
            )}
          </p>
        </div>

        <div>
          {allComplete ? (
            <div className="flex h-full min-h-[74px] flex-col justify-center rounded-lg border border-mint/25 bg-mint/5 px-4 py-3">
              <p className="text-[12.5px] font-medium text-mint">Nothing outstanding</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                A record that falls short of a field appears here as soon as it is saved.
              </p>
            </div>
          ) : (
            <>
              <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                What is missing
              </p>
              <div className="flex flex-wrap gap-1.5">
                {topFields.map((f) => (
                  <span
                    key={f.field}
                    className="inline-flex items-center gap-1.5 rounded-md border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11.5px] text-gold-soft"
                  >
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {f.field}
                    <span className="num font-semibold">{f.accounts}</span>
                  </span>
                ))}
                {hiddenFields > 0 && (
                  <Link
                    href="/admin/incomplete-registrations"
                    className="inline-flex items-center rounded-md border border-border px-2.5 py-1 text-[11.5px] text-muted-foreground hover:bg-secondary/60"
                  >
                    +{hiddenFields} more
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </PanelBody>
    </Panel>
  );
}

function FundRow({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Coins;
  label: string;
  value: string;
  href: string;
}) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 rounded-lg px-1 py-1 hover:bg-secondary/60">
      <span className="flex items-center gap-2 text-[12.5px] text-foreground/90">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        {label}
      </span>
      <span className="num text-[12.5px] font-semibold">{value}</span>
    </Link>
  );
}

function QueueRow({
  icon: Icon,
  label,
  count,
  href,
}: {
  icon: typeof Users;
  label: string;
  count: number;
  href: string;
}) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 rounded-lg px-1 py-1 hover:bg-secondary/60">
      <span className="flex items-center gap-2 text-[12.5px] text-foreground/90">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        {label}
      </span>
      <Badge tone={count > 0 ? "warn" : "muted"}>{count}</Badge>
    </Link>
  );
}
