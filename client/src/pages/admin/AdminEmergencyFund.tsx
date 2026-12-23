import { useEffect, useMemo, useState } from "react";
import { LifeBuoy, Users, Zap } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COUNTRIES, COUNTRY_BY_CODE, fmtCompact, fmtGcc } from "@shared/gcc";

/**
 * §6.1 — the 390-trillion emergency fund, 2 trillion per country per year.
 *
 * One click releases a country's allocation and credits every active account
 * mapped to it. The button is the whole flow: the numbers above it come from the
 * server (accounts, headroom under the per-account cap, what is left of the
 * annual allocation), and the server re-checks all three when the click lands —
 * so a stale screen can never over-release.
 */
export default function AdminEmergencyFund() {
  const utils = trpc.useUtils();
  const summary = trpc.admin.summary.useQuery();
  const allocations = trpc.admin.emergency.useQuery();

  const [countryCode, setCountryCode] = useState("IN");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    credited: number;
    creditedAccounts: number;
    unplaced: number;
    countryCode: string;
    year: number;
  } | null>(null);

  const yearNum = Number(year) || new Date().getFullYear();

  const preview = trpc.admin.emergencyCountry.useQuery(
    { countryCode, year: yearNum },
    { enabled: countryCode.length === 2 },
  );

  const transfer = trpc.admin.transferEmergency.useMutation({
    onSuccess: (r) => {
      setResult(r);
      setError(null);
      utils.admin.emergency.invalidate();
      utils.admin.summary.invalidate();
      utils.admin.emergencyCountry.invalidate();
    },
    onError: (e) => {
      setResult(null);
      setError(e.message);
    },
  });

  const p = preview.data;
  const maxReleasable = p?.maxReleasable ?? 0;

  // The amount box follows the country's ceiling until the admin types their own.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) setAmount(maxReleasable > 0 ? String(maxReleasable) : "");
  }, [maxReleasable, touched]);

  const amountNum = Number(amount) || 0;
  const perAccount = p && p.accounts > 0 ? amountNum / p.accounts : 0;
  const overCap = amountNum > maxReleasable + 0.0001;

  const st = summary.data?.settings;
  const balance = st ? Number(st.emergencyBalance) : 0;
  const fund = st ? Number(st.emergencyFund) : 0;
  const used = Math.max(0, fund - balance);

  const rows = allocations.data ?? [];
  const releasedThisYear = useMemo(
    () => rows.filter((r) => r.year === yearNum).reduce((a, r) => a + Number(r.amount), 0),
    [rows, yearNum],
  );

  function onOneClick() {
    setError(null);
    setResult(null);
    if (!(amountNum > 0)) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (overCap) {
      setError(
        `One click can place at most ${fmtGcc(maxReleasable, 0)} GCC here — that is the tightest of the fund, the country's annual allocation and the wallets' headroom.`,
      );
      return;
    }
    transfer.mutate({
      countryCode,
      year: yearNum,
      amount: amountNum,
      note: note.trim() || undefined,
    });
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Emergency reserve"
          title="Emergency fund"
          description="390 trillion GCC held in reserve for the 195 countries — a maximum of 2 trillion per country per year, released in one click to every active account mapped to that country."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Fund</p>
            <p className="display mt-1.5 text-[22px] text-gold-soft">{fmtCompact(fund)} GCC</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">390 trillion, 2T per country per year</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Remaining</p>
            <p className="display mt-1.5 text-[22px] text-mint">{fmtCompact(balance)} GCC</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Released</p>
            <p className="display mt-1.5 text-[22px] text-foreground">{fmtCompact(used)} GCC</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">{rows.length} allocations</p>
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader
              title="One-click transfer"
              subtitle="Pick a country, press once — every active account there is credited."
            />
            <div className="space-y-4 px-5 py-4">
              <div className="grid grid-cols-[minmax(0,1fr)_92px] gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Country</Label>
                  <select
                    value={countryCode}
                    onChange={(e) => {
                      setCountryCode(e.target.value);
                      setTouched(false);
                      setResult(null);
                      setError(null);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Year</Label>
                  <Input
                    type="number"
                    value={year}
                    onChange={(e) => {
                      setYear(e.target.value);
                      setTouched(false);
                    }}
                  />
                </div>
              </div>

              {preview.isLoading ? (
                <Loading />
              ) : p ? (
                <div className="space-y-2 rounded-lg border border-border bg-secondary/40 px-3.5 py-3">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="h-3.5 w-3.5" /> Active accounts
                    </span>
                    <span className="num font-semibold text-foreground">{p.accounts}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted-foreground">Coins already held there</span>
                    <span className="num text-foreground">{fmtCompact(p.coinsHeld)} GCC</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted-foreground">Room under the per-account cap</span>
                    <span className="num text-foreground">{fmtCompact(p.headroom)} GCC</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted-foreground">Left of the 2T allocation for {p.year}</span>
                    <span className="num text-foreground">{fmtCompact(p.remaining)} GCC</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-[12.5px]">
                    <span className="font-medium text-foreground">One click can place</span>
                    <span className="num font-semibold text-mint">{fmtCompact(p.maxReleasable)} GCC</span>
                  </div>
                  {p.accounts === 0 && (
                    <p className="pt-1 text-[11.5px] text-amber-300">
                      No active account is mapped to {COUNTRY_BY_CODE[countryCode]?.name ?? countryCode} yet — there is
                      nobody to transfer to.
                    </p>
                  )}
                  {p.accounts > p.maxRecipients && (
                    <p className="pt-1 text-[11.5px] text-amber-300">
                      {p.accounts} accounts is more than one release covers ({p.maxRecipients}). Split it into smaller
                      releases.
                    </p>
                  )}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label className="text-[12px]">Amount to release (GCC)</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => {
                    setTouched(true);
                    setAmount(e.target.value);
                  }}
                  placeholder="0"
                />
                <p className="text-[11.5px] text-muted-foreground">
                  {p && p.accounts > 0 && amountNum > 0 ? (
                    <>
                      Split equally: <span className="num text-foreground">{fmtGcc(perAccount, 2)}</span> GCC per
                      account. Accounts already at the cap take less, and the rest is re-split among the others.
                    </>
                  ) : (
                    <>Defaults to the most this country can take in one click.</>
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Note (optional)</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Flood relief, Bihar"
                />
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}
              {result && (
                <div className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2.5 text-[12.5px] leading-relaxed text-mint">
                  <p className="font-semibold">
                    {fmtGcc(result.credited, 2)} GCC credited to {result.creditedAccounts}{" "}
                    {result.creditedAccounts === 1 ? "account" : "accounts"} in{" "}
                    {COUNTRY_BY_CODE[result.countryCode]?.name ?? result.countryCode}.
                  </p>
                  {result.unplaced > 0.0001 && (
                    <p className="mt-1 text-mint/80">
                      {fmtGcc(result.unplaced, 2)} GCC could not be placed — those wallets are at their cap. It stayed in
                      the fund.
                    </p>
                  )}
                </div>
              )}

              <Button
                type="button"
                className="w-full"
                onClick={onOneClick}
                disabled={transfer.isPending || !p || p.accounts === 0 || amountNum <= 0}
              >
                <Zap className="h-4 w-4" />
                {transfer.isPending ? "Transferring…" : "Transfer in one click"}
              </Button>
              <p className="text-center text-[11px] text-muted-foreground">
                {fmtGcc(releasedThisYear, 0)} GCC already released for {yearNum} across all countries.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Allocations" subtitle="Newest year first." />
            {allocations.isLoading ? (
              <Loading />
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<LifeBuoy className="h-5 w-5" />}
                title="No emergency funds released"
                body="The 390-trillion reserve is untouched. Release an allocation for a country and it appears here with its year and note."
              />
            ) : (
              <div className="divide-y divide-border">
                {rows.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {COUNTRY_BY_CODE[r.countryCode]?.name ?? r.countryCode}
                        <span className="ml-2 text-muted-foreground">{r.year}</span>
                      </p>
                      {r.note && <p className="truncate text-[11.5px] text-muted-foreground">{r.note}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone="mint">credited</Badge>
                      <span className="num text-[12.5px] text-mint">{fmtCompact(r.amount)} GCC</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
