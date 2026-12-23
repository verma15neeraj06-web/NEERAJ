import { Link } from "wouter";
import {
  ArrowUpRight,
  Banknote,
  Coins,
  Globe2,
  Landmark,
  LifeBuoy,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Coin } from "@/components/gcc/Coin";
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
import { COUNTRY_BY_CODE, fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

/**
 * The coin, always present on this page.
 *
 * Rendered above the content in every state — loading, error and loaded — so the
 * coin bank never appears without its coin. `spin={false}` pins the obverse: a
 * turning coin is edge-on for part of every revolution, and this page must never
 * show the coin as a sliver.
 */
function CoinMark() {
  return (
    <div className="mb-6 flex items-center gap-4">
      <Coin size={72} spin={false} className="shrink-0 drop-shadow-xl" />
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-mint/80">
          Global Consumer Coin Bank
        </p>
        <p className="display mt-1 text-[20px] leading-none">The coin's treasury</p>
      </div>
    </div>
  );
}

export default function AdminCoinBank() {
  const bank = trpc.admin.coinBank.useQuery();

  // §7.1 — the coin is ALWAYS on this page. In the loading and error states it
  // is `CoinMark` above the message; in the loaded state it is the hero coin in
  // the headline panel. Both are flat and unspun, so the coin can never be
  // hidden, collapsed or caught edge-on. The page is the coin bank; a coin bank
  // with no coin on it is the one thing this page must never be.
  if (bank.isLoading) {
    return (
      <AppShell variant="admin">
        <CoinMark />
        <Loading label="Counting the coin…" />
      </AppShell>
    );
  }
  if (bank.error) {
    return (
      <AppShell variant="admin">
        <CoinMark />
        <ErrorNote>{bank.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const b = bank.data!;
  const usd = (gcc: number) => fmtUsd(gcc * b.coinUsd);
  const maxCountry = Math.max(...b.byCountry.map((c) => c.coins), 1);

  // The share of the coin each side holds is measured against the coin that
  // actually exists — bank holdings plus wallet balances — NOT against the
  // lifetime issued total. Those are different numbers: coin moves from the
  // reserve into wallets, and the issued total counts each stream's credits, so
  // dividing by it produced shares above 100%. The two shares below always add
  // up to 100%.
  const coinInExistence = b.accountedFor;

  const pots = [
    {
      key: "reserve",
      label: "Reserve",
      value: b.pots.reserve,
      hint: `${b.reservePercent}% of every coin issued`,
      icon: ShieldCheck,
      tone: "gold" as const,
      href: "/admin/deduction",
    },
    {
      key: "deduction",
      label: "Deduction account",
      value: b.pots.deduction,
      hint: "Transfer fees and cap sweeps",
      icon: Coins,
      tone: "mint" as const,
      href: "/admin/deduction",
    },
  ];

  // The emergency and award balances are the most a release may draw on, not
  // coin the bank holds — they are shown apart, as headroom.
  const ceilings = [
    {
      key: "emergency",
      label: "Emergency fund ceiling",
      value: b.fundCeilings.emergency,
      hint: "The most a country release may draw on",
      icon: LifeBuoy,
      href: "/admin/emergency-fund",
    },
    {
      key: "award",
      label: "Award fund ceiling",
      value: b.fundCeilings.award,
      hint: "The most awards may draw on",
      icon: Banknote,
      href: "/admin/awards",
    },
  ];

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global Consumer Coin Bank"
          title="The coin's treasury"
          description="Everything the scheme has issued, what the bank holds in each pot, and what consumers hold between them — the whole coin, accounted for."
          action={
            <div className="flex items-center gap-2">
              <Badge tone={b.reserveFunded ? "mint" : "warn"}>
                {b.reserveFunded ? "Reserve funded" : "Reserve short"}
              </Badge>
              <Badge tone="muted">{b.accountCount} accounts</Badge>
            </div>
          }
        />

        {/* ── the headline: the whole coin, split two ways ─────────────────── */}
        <Panel className="coin-sheen overflow-hidden" glow={false}>
          <div className="grid gap-6 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="space-y-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                  Total issued
                </p>
                <p className="display mt-1.5 text-[38px] leading-none">{fmtCompact(b.totalIssued)}</p>
                <p className="mt-1.5 text-[12.5px] text-muted-foreground">
                  GCC · <span className="gold">{usd(b.totalIssued)}</span> at{" "}
                  {fmtUsd(b.coinUsd)} per coin
                </p>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  <span className="text-foreground/80">{fmtCompact(coinInExistence)} GCC</span> of it
                  is in existence today — the rest has left the coin through withdrawals and
                  cross-border payouts.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-card/60 px-3.5 py-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-gold/80">
                    Held by the bank
                  </p>
                  <p className="num mt-1 text-[19px] font-semibold leading-none">
                    {fmtCompact(b.bankHeld)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {coinInExistence > 0
                      ? `${((b.bankHeld / coinInExistence) * 100).toFixed(1)}% of the coin in existence`
                      : "Nothing held yet"}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card/60 px-3.5 py-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mint/80">
                    Held in wallets
                  </p>
                  <p className="num mt-1 text-[19px] font-semibold leading-none">
                    {fmtCompact(b.inWallets)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {coinInExistence > 0
                      ? `${((b.inWallets / coinInExistence) * 100).toFixed(1)}% of the coin in existence`
                      : "Across every account"}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-center sm:justify-end">
              {/* Flat and unspun: the coin is the page's subject, so it is
                  always shown face-on rather than turning away from the
                  reader. */}
              <Coin size={132} spin={false} className="drop-shadow-2xl" />
            </div>
          </div>
        </Panel>

        {/* ── the four pots ────────────────────────────────────────────────── */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {pots.map((p) => (
            <Panel key={p.key} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {p.label}
                  </p>
                  <p
                    className={`display mt-2 text-[24px] leading-none ${
                      p.tone === "gold" ? "gold" : ""
                    }`}
                  >
                    {fmtCompact(p.value)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-muted-foreground">{p.hint}</p>
                </div>
                <p.icon
                  className={`h-4 w-4 shrink-0 ${
                    p.tone === "gold" ? "text-gold/70" : "text-mint/70"
                  }`}
                />
              </div>
              <Link
                href={p.href}
                className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
              >
                Open
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </Panel>
          ))}
        </div>

        {/* ── coin taken back — reversals, not a pot ───────────────────────── */}
        <Panel>
          <PanelHeader
            title="Reversed coin"
            subtitle="Coin the scheme has taken back from fake-deleted accounts. A reversal debits the consumer and credits the bank's current account, so this coin is already inside the bank's holdings above — this is the running total of what was reversed, not a separate pot."
            action={
              <Badge tone={b.reversed.total > 0 ? "warn" : "muted"}>
                {b.fakeDeletedAccounts} hidden {b.fakeDeletedAccounts === 1 ? "account" : "accounts"}
              </Badge>
            }
          />
          <PanelBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat
                label="Total reversed"
                value={fmtCompact(b.reversed.total)}
                tone="gold"
                hint={`${usd(b.reversed.total)} at ${fmtUsd(b.coinUsd)} per coin`}
              />
              <Stat
                label="Accounts reversed"
                value={String(b.reversed.accounts)}
                hint="Fake-deleted accounts whose coin was taken back"
              />
              <Stat
                label="Ledger entries"
                value={String(b.reversed.entries)}
                hint="One negative row per stream reversed"
              />
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              {b.reversed.total > 0 ? (
                <>
                  <span className="text-foreground/80">Where it went.</span> Each reversal wrote a
                  negative row of the same stream, so the issued totals above net down by exactly
                  this amount, and the coin the account still held was credited back to the bank's
                  current account. Coin the account had already spent could not be taken back; that
                  shortfall is stated on the account's own reversal note.
                </>
              ) : (
                <>
                  <span className="text-foreground/80">Nothing reversed yet.</span> Fake-deleting an
                  account reverses every coin the system issued to it, and the total appears here.
                </>
              )}
            </p>
          </PanelBody>
        </Panel>

        {/* ── fund ceilings — headroom, not holdings ───────────────────────── */}
        <Panel>
          <PanelHeader
            title="Fund ceilings"
            subtitle="The most a release may draw on. These are policy limits, not coin the bank holds — they are kept apart from the holdings above so the two are never added together."
          />
          <PanelBody className="grid gap-4 sm:grid-cols-2">
            {ceilings.map((c) => (
              <div
                key={c.key}
                className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {c.label}
                  </p>
                  <p className="num mt-1.5 text-[19px] font-semibold leading-none">
                    {fmtCompact(c.value)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{c.hint}</p>
                  <Link
                    href={c.href}
                    className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Open
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
                <c.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
            ))}
          </PanelBody>
        </Panel>

        {/* ── reserve cover ────────────────────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Reserve cover"
            subtitle={`§1.3 / §5.7 — ${b.reservePercent}% of every coin issued is held back as reserve.`}
            action={
              <Badge tone={b.reserveFunded ? "mint" : "warn"}>
                {b.reserveFunded ? "Fully funded" : `${fmtCompact(b.reserveShortfall)} short`}
              </Badge>
            }
          />
          <PanelBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Reserve target" value={fmtCompact(b.reserveTarget)} hint="51% of issued" />
              <Stat
                label="Reserve held"
                value={fmtCompact(b.pots.reserve)}
                tone="mint"
                hint="Mapped to the admin account"
              />
              <Stat
                label={b.reserveFunded ? "Surplus" : "Shortfall"}
                value={fmtCompact(
                  b.reserveFunded ? b.pots.reserve - b.reserveTarget : b.reserveShortfall,
                )}
                tone={b.reserveFunded ? "mint" : "gold"}
                hint={b.reserveFunded ? "Above the target" : "Map the reserve to close it"}
              />
            </div>

            {/* A single bar: how much of the target the reserve actually covers. */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between text-[11.5px] text-muted-foreground">
                <span>Cover</span>
                <span className="num">
                  {b.reserveTarget > 0
                    ? `${Math.min(100, (b.pots.reserve / b.reserveTarget) * 100).toFixed(1)}%`
                    : "—"}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full ${b.reserveFunded ? "bg-mint" : "bg-gold"}`}
                  style={{
                    width: `${
                      b.reserveTarget > 0
                        ? Math.min(100, (b.pots.reserve / b.reserveTarget) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {!b.reserveFunded && (
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/deduction">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Map the reserve
                </Link>
              </Button>
            )}
          </PanelBody>
        </Panel>

        {/* ── what the scheme has created, by stream ───────────────────────── */}
        <Panel>
          <PanelHeader
            title="Issued by stream"
            subtitle="What each credit stream has created since the coin began — the liability side of the bank."
          />
          <PanelBody className="grid grid-cols-2 gap-5 sm:grid-cols-5">
            <Stat label="Living support" value={fmtCompact(b.issuedByKind.living ?? 0)} tone="mint" />
            <Stat label="Plantation" value={fmtCompact(b.issuedByKind.plantation ?? 0)} />
            <Stat label="Salary" value={fmtCompact(b.issuedByKind.salary ?? 0)} />
            <Stat label="Pension" value={fmtCompact(b.issuedByKind.pension ?? 0)} />
            <Stat label="Awards" value={fmtCompact(b.issuedByKind.award ?? 0)} tone="gold" />
          </PanelBody>
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* ── where the coin is held ─────────────────────────────────────── */}
          <Panel>
            <PanelHeader
              title="Held by country"
              subtitle="Where the coin sits, by the country on each account."
              action={<Globe2 className="h-4 w-4 text-muted-foreground" />}
            />
            {b.byCountry.length === 0 ? (
              <EmptyState
                icon={<Globe2 className="h-5 w-5" />}
                title="No accounts yet"
                body="Once consumers register and open a wallet, the coin's spread by country appears here."
              />
            ) : (
              <div className="space-y-2.5 px-5 py-4">
                {b.byCountry.slice(0, 8).map((c) => (
                  <div key={c.countryCode}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-[12px]">
                      <span className="truncate text-foreground/90">
                        {COUNTRY_BY_CODE[c.countryCode]?.name ?? c.countryCode}
                        <span className="ml-1.5 text-[10.5px] text-muted-foreground">
                          {c.accounts} {c.accounts === 1 ? "account" : "accounts"}
                        </span>
                      </span>
                      <span className="num shrink-0 text-muted-foreground">{fmtCompact(c.coins)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-mint/70"
                        style={{ width: `${Math.max(2, (c.coins / maxCountry) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {/* ── the bank's own statement ───────────────────────────────────── */}
          <Panel>
            <PanelHeader
              title="Treasury movement"
              subtitle="Every credit and debit that touched a bank pot, newest first."
              action={<Receipt className="h-4 w-4 text-muted-foreground" />}
            />
            {b.movements.length === 0 ? (
              <EmptyState
                icon={<Landmark className="h-5 w-5" />}
                title="No treasury movement yet"
                body="Fees, cap sweeps, reserve mapping, emergency releases and awards all appear here as they happen."
              />
            ) : (
              <div className="max-h-[340px] overflow-y-auto scroll-thin">
                <table className="w-full text-left">
                  <tbody className="divide-y divide-border">
                    {b.movements.map((m) => (
                      <tr key={m.id} className="text-[12px]">
                        <td className="px-5 py-2">
                          <p className="font-medium capitalize text-foreground/90">{m.kind}</p>
                          <p className="truncate text-[10.5px] text-muted-foreground">
                            {m.note ?? m.counterparty ?? "—"}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <p
                            className={`num font-semibold ${
                              Number(m.amount) >= 0 ? "text-mint" : "text-foreground/80"
                            }`}
                          >
                            {Number(m.amount) >= 0 ? "+" : ""}
                            {fmtGcc(Number(m.amount))}
                          </p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {new Date(m.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel>
          <PanelBody className="text-[12px] leading-relaxed text-muted-foreground">
            <span className="text-foreground/80">How this adds up.</span> The bank holds{" "}
            {fmtCompact(b.bankHeld)} GCC — the reserve plus the deduction account — and consumers
            hold {fmtCompact(b.inWallets)} GCC in their wallets, {fmtCompact(b.accountedFor)} GCC
            together, against {fmtCompact(b.totalIssued)} GCC issued. The two sides differ by
            whatever has left the coin (withdrawals, cross-border payouts) and whatever the
            deduction pot has taken in from fees and cap sweeps ({fmtCompact(b.feesTaken)} GCC in
            fees, {fmtCompact(b.swept)} GCC swept). Coin taken back from fake-deleted accounts
            ({fmtCompact(b.reversed.total)} GCC across {b.reversed.accounts}{" "}
            {b.reversed.accounts === 1 ? "account" : "accounts"}) is already counted on both sides:
            it left the consumer's wallet and landed in the bank's current account, so it is inside
            the holdings above rather than a fifth pot. The emergency and award balances are not part
            of that sum: they are the ceilings a release may draw on, not coin the bank holds. Every
            figure is derived from the ledger and the settings row, never stored separately, so this
            page cannot drift out of step with the pages it summarises.
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
