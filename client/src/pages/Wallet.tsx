import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  BedDouble,
  Car,
  Check,
  Clapperboard,
  Cloud,
  Copy,
  CreditCard,
  FileText,
  Fuel,
  Gem,
  Globe2,
  HandCoins,
  IdCard,
  Landmark,
  Laptop,
  Layers,
  MapPin,
  Plane,
  Printer,
  Ship,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  TrendingUp,
  Wallet as WalletIcon,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Coin, QrCode } from "@/components/gcc/Coin";
import { LiveWorldRails } from "@/components/gcc/LiveWorldRails";
import { ProductShowcaseStrip } from "@/components/gcc/ProductMedia";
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
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import { SupportRequestForm, SupportMessagesPanel } from "@/components/gcc/SupportRequestForm";
import { Button } from "@/components/ui/button";
import { printWalletStatement } from "@/lib/print";
import {
  BANK_SWIFT_CODE,
  COUNTRY_BY_CODE,
  LEDGER_LABELS,
  benefitsActive,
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
      maximumFractionDigits: currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${fmtGcc(amount)} ${currency}`;
  }
}

export default function Wallet() {
  const overview = trpc.wallet.overview.useQuery();
  const ledger = trpc.wallet.ledger.useQuery();
  const emergency = trpc.wallet.emergencyFund.useQuery();
  const market = trpc.ref.coinMarket.useQuery();
  const bankAccount = trpc.ref.bankAccount.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();
  const utils = trpc.useUtils();

  const [repayAmount, setRepayAmount] = useState("");
  const [repayError, setRepayError] = useState<string | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const repay = trpc.wallet.repayAdvance.useMutation({
    onSuccess: () => {
      setRepayAmount("");
      setRepayError(null);
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
    onError: (e) => setRepayError(e.message),
  });

  const profileCountryCode = overview.data?.profile?.countryCode;
  const homeCurrency = profileCountryCode ? COUNTRY_BY_CODE[profileCountryCode]?.currency ?? "USD" : "USD";

  const currencyOptions = useMemo(() => {
    const rates = market.data?.rates ?? [];
    const byCode = new Map(rates.map((r) => [r.currency, r]));
    const ordered: string[] = [];
    const pushUnique = (code: string) => {
      if (!ordered.includes(code) && (code === "USD" || byCode.has(code))) {
        ordered.push(code);
      }
    };
    pushUnique(homeCurrency);
    for (const c of PRIORITY_CURRENCIES) pushUnique(c);
    for (const r of rates) pushUnique(r.currency);
    return ordered.slice(0, 10);
  }, [market.data, homeCurrency]);

  const activeCurrency = useMemo(() => {
    if (selectedCurrency && currencyOptions.includes(selectedCurrency)) return selectedCurrency;
    if (currencyOptions.includes(homeCurrency)) return homeCurrency;
    return "USD";
  }, [selectedCurrency, currencyOptions, homeCurrency]);

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      // Clipboard may be blocked by browser permissions; the value remains visible to copy.
    }
  }

  if (overview.isLoading) {
    return (
      <AppShell>
        <Loading label="Opening your wallet…" />
      </AppShell>
    );
  }

  if (overview.error) {
    return (
      <AppShell>
        <ErrorNote>{overview.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const d = overview.data;
  if (!d?.wallet) {
    return (
      <AppShell>
        <EmptyState
          icon={<WalletIcon className="h-5 w-5" />}
          title="No wallet yet"
          body="Your wallet is created the first time you open this page. Reload if it does not appear."
        />
      </AppShell>
    );
  }

  const w = d.wallet;
  const p = d.profile;
  const st = d.settings;
  const country = p ? COUNTRY_BY_CODE[p.countryCode] : undefined;
  const balance = Number(w.balance);
  const reserved = Number(w.reserved ?? 0);
  const pension = Number(w.pensionBalance ?? 0);
  const advanceOut = Number(w.advanceOutstanding ?? 0);
  const coinUsd = Number(st.coinUsd ?? 2.5);
  const allLedger = ledger.data ?? [];
  const recent = allLedger.slice(0, 8);
  const active = benefitsActive(w);

  const iban = walletIban(p?.countryCode, w.walletId);
  const ibanFormatted = formatIban(iban);
  const swiftCode = bankAccount.data?.swiftCode ?? BANK_SWIFT_CODE;
  const railCount = liveRails.data?.total ?? 0;

  const rateMap = new Map((market.data?.rates ?? []).map((r) => [r.currency, r]));
  const selectedRate = activeCurrency === "USD" ? null : rateMap.get(activeCurrency) ?? null;
  const convertedBalance =
    activeCurrency === "USD"
      ? balance * coinUsd
      : selectedRate
        ? balance * selectedRate.perGcc
        : null;
  const convertedFormatted =
    convertedBalance !== null ? fmtCurrencyAmount(convertedBalance, activeCurrency) : fmtUsd(balance);

  function handlePrintStatement() {
    printWalletStatement({
      holderName: p?.fullName?.trim() || "Member",
      walletId: w.walletId,
      ibanFormatted,
      swiftCode,
      settlementCurrency: country?.currency ?? "USD",
      location: [p?.city, p?.state, country?.name].filter(Boolean).join(", ") || "Global",
      status: w.status === "active" ? "Active" : w.status === "resigned" ? "Resigned" : "Suspended",
      balanceGcc: fmtGcc(balance),
      balanceUsd: fmtUsd(balance),
      selectedCurrency: activeCurrency !== "USD" && selectedRate ? activeCurrency : undefined,
      selectedCurrencyValue:
        activeCurrency !== "USD" && selectedRate && convertedBalance !== null
          ? fmtCurrencyAmount(convertedBalance, activeCurrency)
          : undefined,
      coinUsd: fmtGcc(coinUsd),
      pensionGcc: fmtGcc(pension),
      reservedGcc: fmtGcc(reserved),
      advanceGcc: fmtGcc(advanceOut),
      bankAccountNumber: bankAccount.data?.accountNumber ?? null,
      bankHolderName: bankAccount.data?.holderName ?? null,
      liveRailsCount: railCount,
      entries: allLedger.slice(0, 40).map((row) => {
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
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="International banking wallet"
          title={p?.fullName?.trim() || "Consumer wallet"}
          description={
            p?.fullName?.trim()
              ? `Hello, ${p.fullName.trim().split(" ")[0]} — your multi-currency balance, SWIFT/IBAN routing credentials, credit streams, and live global rails.`
              : "Your multi-currency balance, SWIFT/IBAN routing credentials, credit streams, and live global rails."
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="whitespace-nowrap shrink-0" onClick={handlePrintStatement}>
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                Print statement
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/ledger">Full ledger</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/cross-border">
                  <Globe2 className="mr-1.5 h-3.5 w-3.5" />
                  Cross-border FX
                </Link>
              </Button>
              <Button asChild size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/transfer">
                  <ArrowLeftRight className="mr-1.5 h-3.5 w-3.5" />
                  Transfer
                </Link>
              </Button>
            </div>
          }
        />

        {/* ── primary multi-currency wallet card & scheme streams ─────── */}
        <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] items-stretch">
          <Panel className="relative overflow-hidden coin-sheen" glow={false}>
            <div className="absolute inset-0 grid-lines opacity-40" />
            <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                      Available balance
                    </p>
                    <p className="display mt-2 text-[36px] leading-none text-foreground sm:text-[44px]">
                      {fmtGcc(balance)} <span className="text-[18px] font-semibold text-mint sm:text-[20px]">GCC</span>
                    </p>
                    <p className="num mt-2 text-[14px] text-foreground/90">
                      <span className="gold font-semibold">{convertedFormatted}</span>
                      <span className="mx-2 text-muted-foreground">·</span>
                      <span className="text-[12.5px] text-muted-foreground">
                        {activeCurrency === "USD" || !selectedRate
                          ? `1 GCC = ${fmtGcc(coinUsd)} USD`
                          : `1 GCC = ${selectedRate.perGcc.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${activeCurrency} (${fmtUsd(balance)})`}
                      </span>
                    </p>
                    {reserved > 0 && (
                      <p className="num mt-1 text-[12px] text-amber-300">
                        Held in pending FX settlement: {fmtGcc(reserved)} GCC
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Coin size={60} className="shrink-0 drop-shadow-xl" />
                    <Badge tone={w.status === "active" ? "mint" : "warn"}>
                      {w.status === "active" ? "Active" : w.status === "resigned" ? "Resigned" : "Suspended"}
                    </Badge>
                  </div>
                </div>

                {/* Multi-currency conversion selector */}
                <div className="mt-4">
                  <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                    View wallet value in currency
                    {market.data?.source === "live" && market.data?.lastFetchedAt
                      ? ` · Live FX rate`
                      : ` · Pegged 1 GCC = ${fmtGcc(coinUsd)} USD`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {currencyOptions.map((code) => {
                      const isSelected = activeCurrency === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setSelectedCurrency(code)}
                          className={`num whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                            isSelected
                              ? "border-mint/50 bg-primary/20 text-foreground"
                              : "border-border bg-background/40 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {code}
                          {code === homeCurrency ? " · Home" : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-4">
                <div className="min-w-0 space-y-2">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">Account holder</p>
                    <p className="mt-0.5 text-[15px] font-semibold text-foreground">
                      {p?.fullName?.trim() || "Name not set"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">Wallet ID</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className="num text-[14.5px] font-semibold tracking-wide text-foreground">{w.walletId}</p>
                      <button
                        type="button"
                        onClick={() => copyValue("walletId", w.walletId)}
                        className="inline-flex items-center gap-1 rounded border border-border bg-background/50 px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                        aria-label="Copy wallet ID"
                      >
                        {copiedKey === "walletId" ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === "walletId" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                  <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{[p?.city, p?.state, country?.name].filter(Boolean).join(", ") || "Location not set"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{country?.currency ?? "USD"} home currency</span>
                  </p>
                </div>
                <div className="rounded-lg bg-white p-1.5">
                  <QrCode value={w.walletId} size={92} />
                </div>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Scheme credits"
              subtitle={
                active
                  ? "Accrued from elapsed time when you open the wallet."
                  : "Pending — the administrator has not activated this account yet."
              }
              action={<Badge tone={active ? "mint" : "warn"}>{active ? "Active" : "Pending"}</Badge>}
            />
            {!active && (
              <div className="mx-5 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12px] leading-relaxed text-amber-200">
                <p className="font-semibold">Benefits have not started yet</p>
                <p className="mt-1 text-amber-200/80">
                  Living support, plantation, salary and pension begin only after the administrator
                  (Ex Site Quality Manager) activates your account. Nothing accrues until then, and
                  your clocks start at activation — so you lose nothing by waiting.
                </p>
                {(d.registrationMissing?.length ?? 0) > 0 && (
                  <p className="mt-2 border-t border-amber-500/20 pt-2 text-amber-200/80">
                    Your registration is still short of{" "}
                    <span className="font-semibold text-amber-100">
                      {d.registrationMissing.join(", ")}
                    </span>
                    . You can fill these in under{" "}
                    <Link href="/wallet/settings" className="underline underline-offset-2">
                      Settings
                    </Link>{" "}
                    — the account stays open either way.
                  </p>
                )}
              </div>
            )}
            <PanelBody className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <HandCoins className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                  <div>
                    <p className="text-[13px] font-medium">Living support</p>
                    <p className="num text-[11.5px] text-muted-foreground">
                      {fmtGcc(st.hourlyRate, 0)} GCC/hour · {fmtGcc(Number(st.hourlyRate) * 8760, 0)}/year
                    </p>
                  </div>
                </div>
                <span className="num text-[13px] font-semibold text-foreground">{fmtGcc(d.totals.living)}</span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Sprout className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                  <div>
                    <p className="text-[13px] font-medium">Plantation</p>
                    <p className="num text-[11.5px] text-muted-foreground">
                      {fmtGcc(d.plantation?.effectiveDaily ?? st.dailyPlantation, 0)} GCC/day
                      {d.plantation?.overrideDaily !== null && d.plantation?.overrideDaily !== undefined
                        ? " · your own rate"
                        : ""}
                    </p>
                  </div>
                </div>
                <span className="num text-[13px] font-semibold text-foreground">{fmtGcc(d.totals.plantation)}</span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                  <div>
                    <p className="text-[13px] font-medium">Salary</p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {d.appointment
                        ? `${d.appointment.post} · ${fmtGcc(d.appointment.salaryAmount, 0)} ${d.appointment.frequency.replace("_", "-")}`
                        : "No post appointed"}
                    </p>
                  </div>
                </div>
                <span className="num text-[13px] font-semibold text-foreground">{fmtGcc(d.totals.salary)}</span>
              </div>

              {pension > 0 && (
                <div className="flex items-start justify-between gap-3 border-t border-border pt-3">
                  <div className="flex items-start gap-2.5">
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
                    <div>
                      <p className="text-[13px] font-medium">Pension</p>
                      <p className="text-[11.5px] text-muted-foreground">Held separately from your balance</p>
                    </div>
                  </div>
                  <span className="num text-[13px] font-semibold gold">{fmtGcc(pension)}</span>
                </div>
              )}

              {advanceOut > 0 && (
                <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                  <p>
                    Advance outstanding: <span className="num font-semibold">{fmtGcc(advanceOut)}</span> over{" "}
                    {w.advanceMonths} months.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={repayAmount}
                      onChange={(e) => setRepayAmount(e.target.value)}
                      placeholder={`Up to ${fmtGcc(advanceOut)}`}
                      className="num w-32 rounded-md border border-amber-500/40 bg-background/60 px-2 py-1 text-[12px] text-foreground"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={repay.isPending || !(Number(repayAmount) > 0)}
                      onClick={() => repay.mutate({ amount: Number(repayAmount) })}
                    >
                      {repay.isPending ? "Repaying…" : "Repay advance"}
                    </Button>
                  </div>
                  {repayError && <p className="text-[11.5px] text-red-300">{repayError}</p>}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        {/* ── international banking coordinates & global routing ────────── */}
        <Panel>
          <PanelHeader
            title="International banking account & global routing"
            subtitle="Standardized SWIFT / BIC, ISO 13616 IBAN reference, and connected clearing rails for cross-border settlement."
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
                  International Wallet IBAN
                </p>
                <p className="num mt-1.5 break-all text-[14px] font-semibold text-foreground">{ibanFormatted}</p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span>ISO 13616 format</span>
                  <button
                    type="button"
                    onClick={() => copyValue("iban", iban)}
                    className="inline-flex items-center gap-1 font-medium text-mint hover:underline"
                  >
                    {copiedKey === "iban" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === "iban" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div className="border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  SWIFT / BIC Code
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

              <div className="border-b border-border pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Clearing Bank Account
                </p>
                {bankAccount.data ? (
                  <>
                    <p className="num mt-1.5 truncate text-[14.5px] font-semibold text-foreground">
                      {bankAccount.data.accountNumber}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                      <span className="truncate">{bankAccount.data.holderName}</span>
                      <button
                        type="button"
                        onClick={() => copyValue("bankAcct", bankAccount.data!.accountNumber)}
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-mint hover:underline"
                      >
                        {copiedKey === "bankAcct" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === "bankAcct" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-[14px] font-semibold text-foreground">Direct Rail Routing</p>
                    <p className="mt-2 text-[11.5px] text-muted-foreground">
                      Use{" "}
                      <Link href="/wallet/deposit" className="text-mint hover:underline">
                        Deposit funds
                      </Link>{" "}
                      or{" "}
                      <Link href="/wallet/payments" className="text-mint hover:underline">
                        Cards &amp; UPI
                      </Link>
                    </p>
                  </>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Settlement Standards
                </p>
                <p className="mt-1.5 text-[14px] font-semibold text-foreground">
                  {country?.currency ?? "USD"} · Multi-Rail
                </p>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  SWIFT gpi · SEPA · Fedwire · UPI · Visa/Mastercard · USDT
                </p>
              </div>
            </div>

            {/* Visual showcase for all 17 product, travel & healthcare categories */}
            <div className="border-t border-border pt-4">
              <ProductShowcaseStrip
                showAll
                title="All global products, travel & healthcare"
                subtitle="Visual access across hotels, flights, mobiles, computers, groceries, fuel, cabs, cinemas, cruises, jewelry, apparel, beauty, digital services, hospitals, clinics, medical stores, and wholesale agencies."
              />
            </div>

            {/* Quick international banking actions */}
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/flights">
                  <Plane className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Book Global &amp; Domestic Flights
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/fuel">
                  <Fuel className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Petrol &amp; Gas Stations
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/hotels">
                  <BedDouble className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Hotels &amp; Motels
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/cabs">
                  <Car className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cabs, Taxis &amp; Ola
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/groceries">
                  <ShoppingBasket className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Grocery Stores (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/cinemas">
                  <Clapperboard className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cinema &amp; Cinépolis (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/ships">
                  <Ship className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Sea Ships &amp; Cruises (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/google-services">
                  <Cloud className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Google Services (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/jewelry">
                  <Gem className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Gems &amp; Jewelry (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/apparel">
                  <Shirt className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Clothes, Hosiery &amp; Bags (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/cosmetics">
                  <Sparkles className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Cosmetics &amp; Beauty (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/recharges">
                  <Smartphone className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Mobile &amp; DTH Recharge (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/electronics">
                  <Laptop className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Phones, Laptops &amp; PCs (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/healthcare">
                  <Stethoscope className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Hospitals &amp; Medical (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/cross-border">
                  <Globe2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  International Wire / FX
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/dual-rail">
                  <Layers className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Dual-Rail Stack (195)
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/deposit">
                  <Landmark className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Bank &amp; Crypto Deposit
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/payments">
                  <CreditCard className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Gateway Deposit &amp; Payout
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/withdraw">
                  <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Withdraw &amp; Advance
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/id-card">
                  <IdCard className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Member ID Card
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link href="/wallet/export">
                  <FileText className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Export Wallet Data
                </Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        {/* ── quick figures ───────────────────────────────────────────── */}
        <Panel>
          <PanelBody className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Stat label="Received" value={fmtGcc(d.totals.received)} tone="mint" hint="Transfers in" />
            <Stat label="Sent" value={fmtGcc(d.totals.sent)} hint="Transfers out" />
            <Stat label="Withdrawn" value={fmtGcc(d.totals.withdrawn)} hint="Payout requests" />
            <Stat label="Fees paid" value={fmtGcc(d.totals.fees)} tone="muted" hint="0.01 GCC per transfer" />
          </PanelBody>
        </Panel>

        {/* ── the emergency fund reserved for this consumer's own country ─────── */}
        {emergency.data && (
          <Panel>
            <PanelHeader
              title="Emergency fund for your country"
              subtitle={
                emergency.data.countryName
                  ? `The reserve the scheme holds for ${emergency.data.countryName} — a maximum of 2 trillion GCC per country per year.`
                  : "The reserve the scheme holds for your country — a maximum of 2 trillion GCC per country per year."
              }
              action={<Badge tone="gold">{emergency.data.year}</Badge>}
            />
            <PanelBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat
                  label="Reserved per year"
                  value={`${fmtCompact(emergency.data.capPerYear)} GCC`}
                  tone="gold"
                  hint="Your country's annual ceiling"
                />
                <Stat
                  label="Released this year"
                  value={`${fmtCompact(emergency.data.released)} GCC`}
                  hint="Already paid out to accounts here"
                />
                <Stat
                  label="Still available"
                  value={`${fmtCompact(emergency.data.remaining)} GCC`}
                  tone="mint"
                  hint="Left of this year's allocation"
                />
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                This is your country's reserved allocation, not money in your wallet — your balance above is a
                separate figure and the two are never added together. The administrator releases it to the active
                accounts in your country when it is needed.
              </p>
            </PanelBody>
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Recent activity"
            subtitle="The last eight movements on your ledger."
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href="/wallet/ledger">
                  View all
                  <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            }
          />
          {ledger.isLoading ? (
            <Loading />
          ) : recent.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" />}
              title="Nothing on the ledger yet"
              body="Living support is credited hourly. Come back in an hour, or make a transfer to see the first entry."
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/transfer">Make a transfer</Link>
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((row) => {
                const amt = Number(row.amount);
                return (
                  <li key={row.id} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {LEDGER_LABELS[row.kind] ?? row.kind}
                      </p>
                      <p className="truncate text-[11.5px] text-muted-foreground">
                        {row.note ?? row.counterparty ?? "—"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`num text-[13px] font-semibold ${amt >= 0 ? "text-mint" : "text-foreground"}`}>
                        {amt >= 0 ? "+" : ""}
                        {fmtGcc(amt)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(row.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <LiveWorldRails compact />

        <p className="text-center text-[11.5px] text-muted-foreground">
          {railCount > 0
            ? `Connected to ${railCount} live bank, UPI, card & global payment rails`
            : "Connected to global banking & payment rails"}{" "}
          · 1 GCC = {fmtGcc(coinUsd)} USD · {fmtUsd(balance)} equivalent.
        </p>
        <p className="text-center text-[11.5px] text-muted-foreground">
          Need help with your wallet? Write to{" "}
          <OfficialEmailLink role="support" subject="Global Consumer Coin — wallet help" />
        </p>

        {/* The contact form files into the administrator's complaints queue, and
            the answers come back under it — one place to write, one place to read. */}
        <SupportRequestForm />
        <SupportMessagesPanel />
      </div>
    </AppShell>
  );
}
