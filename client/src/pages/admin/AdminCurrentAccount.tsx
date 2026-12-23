import { useState } from "react";
import { Check, Copy, Landmark, Lock, Plus, Printer, Send, Wallet } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { DistributionChart } from "@/components/gcc/DistributionChart";
import { BalanceVsPlanChart } from "@/components/gcc/BalanceVsPlanChart";
import { FundingPanel } from "@/components/gcc/FundingPanel";
import { PensionPreviewPanel } from "@/components/gcc/PensionPreviewPanel";
import { SalaryPostsPanel } from "@/components/gcc/SalaryPostsPanel";
import { Badge, EmptyState, ErrorNote, PageTitle, Panel, PanelHeader, Stat } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { printWalletStatement } from "@/lib/print";
import { BANK_SWIFT_CODE, fmtGcc, fmtUsd, formatIban, walletIban } from "@shared/gcc";
import { BANK_FUNDS, PAYOUT_RAILS, bankFundLabel } from "@shared/payout";

/**
 * §2.8 — the bank's own current account, the one it pays out of.
 *
 * "Fully operated" is the account's `status = 'open'`, set the moment it is
 * created. There is no pending state and no approval step afterwards, which is
 * what lets a payout be immediate and final: nothing can fail after the money
 * has left. Opening and funding are two separate actions on purpose — opening an
 * account and moving money into it are different decisions.
 *
 * Every figure here is the bank's own money. It is not a consumer wallet, it has
 * no accruing streams and no cap sweep, and nothing on this page writes a
 * user-facing ledger row.
 */
export default function AdminCurrentAccount() {
  const utils = trpc.useUtils();
  const data = trpc.admin.bankAccount.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();
  const summary = trpc.admin.summary.useQuery();
  const account = data.data?.account ?? null;
  const movements = data.data?.movements ?? [];
  const funds = data.data?.funds ?? [];
  const distribution = data.data?.distribution ?? { intervalMinutes: 60, lastRunAt: null };
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      // Clipboard may be blocked; value stays selectable.
    }
  }

  const refresh = () => {
    utils.admin.bankAccount.invalidate();
    utils.admin.coinBank.invalidate();
    utils.admin.summary.invalidate();
  };

  const open = trpc.admin.openCurrentAccount.useMutation({
    onSuccess: (r) => {
      refresh();
      setMsg(`Current account ${r.accountNumber} is open and fully operated. Fund it to start paying out.`);
    },
  });
  const fund = trpc.admin.fundCurrentAccount.useMutation({
    onSuccess: (r) => {
      refresh();
      setMsg(`Credited ${fmtGcc(r.amount)} GCC — the account now holds ${fmtGcc(r.balanceAfter)} GCC.`);
      setFundForm({ amount: "", fund: "living", source: "", note: "" });
    },
  });
  const payout = trpc.admin.payoutFromCurrentAccount.useMutation({
    onSuccess: (r) => {
      refresh();
      setMsg(
        `Paid ${fmtGcc(r.amount)} GCC to ${r.destination} — the account now holds ${fmtGcc(r.balanceAfter)} GCC.`,
      );
      setPayForm({ amount: "", destination: "", rail: "bank", fund: "living", reference: "", note: "" });
    },
  });
  const close = trpc.admin.closeCurrentAccount.useMutation({
    onSuccess: () => {
      refresh();
      setMsg("The current account is closed.");
    },
  });
  const setInterval = trpc.admin.setDistributionInterval.useMutation({
    onSuccess: (r) => {
      refresh();
      setMsg(`Distribution now runs every ${r.intervalMinutes} minutes.`);
    },
  });
  const runNow = trpc.admin.runDistributionNow.useMutation({
    onSuccess: (r) => {
      refresh();
      setMsg(
        r.ran
          ? `Distribution ran — ${fmtGcc(r.credited)} GCC paid to ${r.accounts} of ${r.wallets} wallets.`
          : "Distribution did not run.",
      );
    },
  });

  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState({ holderName: "", note: "" });
  const [intervalForm, setIntervalForm] = useState(String(distribution.intervalMinutes));
  const [chartRange, setChartRange] = useState(30);
  const [planRange, setPlanRange] = useState(90);
  // The chart's own query, so changing the range costs one small request rather
  // than reloading the whole statement. It falls back to the 30-day history that
  // came with `bankAccount` until the first range change.
  const chart = trpc.admin.distributionHistory.useQuery(
    { days: chartRange },
    { enabled: !!account && chartRange !== 30 },
  );
  const history = chartRange === 30 ? data.data?.history : chart.data;
  // §6.11 — the balance against the plan. Its own query for the same reason.
  const planChart = trpc.admin.balanceVsPlan.useQuery(
    { days: planRange },
    { enabled: !!account },
  );
  const [fundForm, setFundForm] = useState({ amount: "", fund: "living", source: "", note: "" });
  const [payForm, setPayForm] = useState({
    amount: "",
    destination: "",
    rail: "bank",
    fund: "living",
    reference: "",
    note: "",
  });

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through.");
    }
  }

  const held = Number(account?.balance ?? 0);
  const swiftCode = account?.swiftCode ?? BANK_SWIFT_CODE;
  const operatingIban = account ? walletIban("IN", account.accountNumber) : "";
  const operatingIbanFormatted = operatingIban ? formatIban(operatingIban) : "";
  const coinUsd = Number(summary.data?.settings?.coinUsd ?? 2.5);
  const railCount = liveRails.data?.total ?? 0;

  function handlePrintStatement() {
    if (!account) return;
    printWalletStatement({
      holderName: `${account.holderName} (Operating Current Account)`,
      walletId: account.accountNumber,
      ibanFormatted: operatingIbanFormatted,
      swiftCode,
      settlementCurrency: "USD",
      location: "Institutional Clearing",
      status: account.status === "open" ? "Fully operated" : "Closed",
      balanceGcc: fmtGcc(held),
      balanceUsd: fmtUsd(held),
      coinUsd: fmtGcc(coinUsd),
      pensionGcc: "0.00",
      reservedGcc: "0.00",
      advanceGcc: "0.00",
      bankAccountNumber: account.accountNumber,
      bankHolderName: account.holderName,
      liveRailsCount: railCount,
      entries: movements.slice(0, 40).map((m) => ({
        date: new Date(m.createdAt).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        kind: m.kind,
        detail: m.note ?? m.counterparty ?? "—",
        amount: `${Number(m.amount) >= 0 ? "+" : ""}${fmtGcc(m.amount)}`,
        balanceAfter: fmtGcc(m.balanceAfter),
      })),
    });
  }

  return (
    <AppShell variant="admin">
      <PageTitle
        eyebrow="Treasury & clearing"
        title="Current account"
        description="The bank's own operating account — the one it pays out of. Opening it makes it fully operated: every payout from it is immediate and recorded, with no approval step that could fail afterwards."
        action={
          account ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={handlePrintStatement}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print statement
            </Button>
          ) : undefined
        }
      />
      <div className="mt-6 space-y-4">
        {error && <ErrorNote>{error}</ErrorNote>}
        {msg && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-4 py-2.5 text-[12.5px] text-mint">{msg}</p>
        )}

        {!account ? (
          <Panel>
            <PanelHeader
              title="No current account yet"
              subtitle="The bank has no operating account, so it cannot pay anyone out. Opening one takes a moment and needs no approval."
            />
            <div className="space-y-3 px-5 py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Account holder</Label>
                  <Input
                    value={openForm.holderName}
                    onChange={(e) => setOpenForm((f) => ({ ...f, holderName: e.target.value }))}
                    placeholder="Global Consumer Coin Bank"
                  />
                  <p className="text-[11px] text-muted-foreground">Leave blank to use the bank's own name.</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Note (optional)</Label>
                  <Input
                    value={openForm.note}
                    onChange={(e) => setOpenForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="Why it is being opened"
                  />
                </div>
              </div>
              <Button
                onClick={() => run(() => open.mutateAsync(openForm))}
                disabled={open.isPending}
              >
                <Landmark className="h-4 w-4" />
                {open.isPending ? "Opening…" : "Open the current account"}
              </Button>
              <p className="text-[11.5px] text-muted-foreground">
                It opens at zero. Funding it is a separate step, so no balance is credited that you did not choose.
              </p>
            </div>
          </Panel>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Current account"
                value={account.accountNumber}
                hint={
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate">{account.holderName}</span>
                    <button
                      type="button"
                      onClick={() => copyValue("acctNo", account.accountNumber)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-mint hover:underline"
                    >
                      {copiedKey === "acctNo" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "acctNo" ? "Copied" : "Copy"}
                    </button>
                  </span>
                }
              />
              <Stat
                label="SWIFT / BIC"
                value={swiftCode}
                hint={
                  <span className="flex items-center justify-between gap-2">
                    <span>ISO 9362 · Global wire</span>
                    <button
                      type="button"
                      onClick={() => copyValue("swiftCode", swiftCode)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-mint hover:underline"
                    >
                      {copiedKey === "swiftCode" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "swiftCode" ? "Copied" : "Copy"}
                    </button>
                  </span>
                }
              />
              <Stat
                label="Operating IBAN"
                value={<span className="num text-[15px]">{operatingIbanFormatted}</span>}
                hint={
                  <span className="flex items-center justify-between gap-2">
                    <span>ISO 13616 reference</span>
                    <button
                      type="button"
                      onClick={() => copyValue("iban", operatingIban)}
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-mint hover:underline"
                    >
                      {copiedKey === "iban" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "iban" ? "Copied" : "Copy"}
                    </button>
                  </span>
                }
              />
              <Stat
                label="Held for payout"
                value={`${fmtGcc(held)} GCC`}
                tone="mint"
                hint={`${fmtUsd(held)} · ${account.status === "open" ? "Fully operated" : "Closed"}`}
              />
            </div>

            {/* The account is one pot, so the balance alone cannot say how much of
                it is living support and how much is the emergency fund. This is
                that answer, summed from the movements. */}
            <Panel>
              <PanelHeader
                title="What the account holds"
                subtitle="Every scheme fund sits in this one account. This is how much of the balance belongs to each."
              />
              {funds.length === 0 ? (
                <div className="px-5 py-4 text-[12.5px] text-muted-foreground">
                  Nothing in the account yet — credit it below and name the fund the money belongs to.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {funds.map((f) => {
                    const share = held > 0 ? (f.amount / held) * 100 : 0;
                    return (
                      <li key={f.fund} className="flex items-center justify-between gap-4 px-5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[12.5px] text-foreground/90">{bankFundLabel(f.fund)}</p>
                          <div className="mt-1 h-1 w-40 overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full rounded-full bg-gold"
                              style={{ width: `${Math.max(0, Math.min(100, share))}%` }}
                            />
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num text-[12.5px] text-foreground">{fmtGcc(f.amount)} GCC</p>
                          <p className="num text-[11px] text-muted-foreground">{share.toFixed(1)}%</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            {/* §6.9 — the automatic distribution. The bank pays scheme credits
                out of this account on the interval set here; the runner enforces
                the interval, so "Run now" is the only way to go faster. */}
            <Panel>
              <PanelHeader
                title="Automatic distribution"
                subtitle="How often the bank pays living support, plantation, salary and pension out of this account into wallets. Every credit is a debit from here."
              />
              <div className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Interval (minutes)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={intervalForm}
                      onChange={(e) => setIntervalForm(e.target.value)}
                      className="w-32"
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => run(() => setInterval.mutateAsync({ minutes: Number(intervalForm) }))}
                    disabled={setInterval.isPending}
                  >
                    Save interval
                  </Button>
                  <Button onClick={() => run(() => runNow.mutateAsync())} disabled={runNow.isPending}>
                    <Send className="h-4 w-4" />
                    {runNow.isPending ? "Distributing…" : "Run now"}
                  </Button>
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  {distribution.lastRunAt
                    ? `Last distribution: ${new Date(distribution.lastRunAt).toLocaleString("en-GB")} · every ${distribution.intervalMinutes} min`
                    : `No distribution has run yet · every ${distribution.intervalMinutes} min`}
                </p>
              </div>
            </Panel>

            {/* §6.9 — what the distribution has actually paid, day by day. The
                panel above says how often it runs; this says what it has done. */}
            <Panel>
              <PanelHeader
                title="Distribution history"
                subtitle="What the bank has paid out of this account, day by day, split by the stream it came from. Funding and manual payouts are not included — this is the scheme paying consumers."
              />
              <DistributionChart
                history={history}
                range={chartRange}
                loading={chartRange !== 30 && chart.isLoading}
                onRangeChange={setChartRange}
              />
            </Panel>

            {/* §6.11 — what the account must hold for the scheme's population. */}
            <FundingPanel />

            {/* §6.11 — is the account gaining on that plan, or falling behind it? */}
            <Panel>
              <PanelHeader
                title="Balance against the funding plan"
                subtitle="The account's own balance, day by day, against what the plan requires. The balance is read from the account's movements; the plan line is today's plan, drawn flat."
              />
              <BalanceVsPlanChart
                data={planChart.data}
                range={planRange}
                loading={planChart.isLoading}
                onRangeChange={setPlanRange}
              />
            </Panel>

            {/* §6.9 — the salary the bank pays for each post. It sits on this page
                because the salary is paid out of this account, so the figure and
                the money that funds it are read together. */}
            <SalaryPostsPanel />

            {/* §6.9 — what each post's pension would be: 50 % of its salary,
                monthly. It follows the salary panel because it is derived from it. */}
            <PensionPreviewPanel />

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel>
                <PanelHeader title="Fund the account" subtitle="Move the bank's own money in so it can pay out." />
                <div className="space-y-3 px-5 py-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Amount (GCC)</Label>
                      <Input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={fundForm.amount}
                        onChange={(e) => setFundForm((f) => ({ ...f, amount: e.target.value }))}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Which fund</Label>
                      <select
                        value={fundForm.fund}
                        onChange={(e) => setFundForm((f) => ({ ...f, fund: e.target.value }))}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {BANK_FUNDS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">From (optional)</Label>
                      <Input
                        value={fundForm.source}
                        onChange={(e) => setFundForm((f) => ({ ...f, source: e.target.value }))}
                        placeholder="Reserve, treasury, bank transfer"
                      />
                    </div>
                  </div>
                  <Button
                    onClick={() =>
                      run(() =>
                        fund.mutateAsync({
                          accountId: account.id,
                          amount: Number(fundForm.amount),
                          fund: fundForm.fund,
                          source: fundForm.source || undefined,
                          note: fundForm.note || undefined,
                        }),
                      )
                    }
                    disabled={fund.isPending || !(Number(fundForm.amount) > 0)}
                  >
                    <Plus className="h-4 w-4" />
                    {fund.isPending ? "Crediting…" : "Credit the account"}
                  </Button>
                </div>
              </Panel>

              <Panel>
                <PanelHeader
                  title="Pay out"
                  subtitle="Debits the account immediately and records where the money went."
                />
                <div className="space-y-3 px-5 py-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Amount (GCC)</Label>
                      <Input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={payForm.amount}
                        onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">To</Label>
                      <Input
                        value={payForm.destination}
                        onChange={(e) => setPayForm((f) => ({ ...f, destination: e.target.value }))}
                        placeholder={
                          payForm.rail === "gcc_wallet"
                            ? "GCC wallet ID, e.g. GCC-IN-MP-14442-56003"
                            : payForm.rail === "crypto"
                              ? "Wallet address"
                              : "Account number and IFSC"
                        }
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Paid by</Label>
                      <select
                        value={payForm.rail}
                        onChange={(e) => setPayForm((f) => ({ ...f, rail: e.target.value }))}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {PAYOUT_RAILS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Drawn from</Label>
                      <select
                        value={payForm.fund}
                        onChange={(e) => setPayForm((f) => ({ ...f, fund: e.target.value }))}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {BANK_FUNDS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Reference (optional)</Label>
                    <Input
                      value={payForm.reference}
                      onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))}
                      placeholder="A payout order number, so the statement can be reconciled"
                    />
                  </div>
                  <Button
                    onClick={() =>
                      run(() =>
                        payout.mutateAsync({
                          accountId: account.id,
                          amount: Number(payForm.amount),
                          destination: payForm.destination,
                          rail: payForm.rail,
                          fund: payForm.fund,
                          reference: payForm.reference || undefined,
                          note: payForm.note || undefined,
                        }),
                      )
                    }
                    disabled={
                      payout.isPending ||
                      !(Number(payForm.amount) > 0) ||
                      !payForm.destination.trim() ||
                      Number(payForm.amount) > held
                    }
                  >
                    <Send className="h-4 w-4" />
                    {payout.isPending ? "Paying out…" : "Pay out"}
                  </Button>
                  {Number(payForm.amount) > held && (
                    <p className="text-[11.5px] text-destructive">
                      The account holds {fmtGcc(held)} GCC — fund it before paying out more than that.
                    </p>
                  )}
                </div>
              </Panel>
            </div>

            <Panel>
              <PanelHeader
                title="Statement"
                subtitle={`${movements.length} movement${movements.length === 1 ? "" : "s"} on this account, newest first.`}
              />
              {movements.length === 0 ? (
                <EmptyState
                  title="Nothing has moved yet"
                  body="Funding the account and paying out from it both appear here, each with the balance it left behind."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-2 font-medium">When</th>
                        <th className="px-3 py-2 font-medium">What</th>
                        <th className="px-3 py-2 font-medium">Counterparty</th>
                        <th className="px-3 py-2 text-right font-medium">Amount</th>
                        <th className="px-5 py-2 text-right font-medium">Balance after</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {movements.map((m) => (
                        <tr key={m.id}>
                          <td className="num px-5 py-2.5 text-muted-foreground">
                            {new Date(m.createdAt).toLocaleString("en-GB", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge tone={m.kind === "payout" ? "muted" : "mint"}>{m.kind}</Badge>
                          </td>
                          <td className="px-3 py-2.5 text-foreground/80">{m.counterparty ?? "—"}</td>
                          <td
                            className={`num px-3 py-2.5 text-right ${Number(m.amount) < 0 ? "text-destructive" : "text-mint"}`}
                          >
                            {Number(m.amount) < 0 ? "" : "+"}
                            {fmtGcc(m.amount)}
                          </td>
                          <td className="num px-5 py-2.5 text-right text-foreground">{fmtGcc(m.balanceAfter)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel>
              <PanelHeader
                title="Close the account"
                subtitle="Only possible once it holds nothing — closing an account with a balance would hide that coin."
              />
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <Button
                  variant="outline"
                  onClick={() => run(() => close.mutateAsync({ accountId: account.id }))}
                  disabled={close.isPending || held > 0.0001}
                >
                  <Lock className="h-4 w-4" />
                  {close.isPending ? "Closing…" : "Close the current account"}
                </Button>
                {held > 0.0001 && (
                  <p className="text-[11.5px] text-muted-foreground">
                    It still holds {fmtGcc(held)} GCC — pay that out first.
                  </p>
                )}
              </div>
            </Panel>
          </>
        )}

        <Panel>
          <PanelHeader
            title="Every bank account"
            subtitle="The current account is the one that pays out. A closed one stays listed so its statement is not lost."
          />
          {(data.data?.accounts ?? []).length === 0 ? (
            <EmptyState title="No accounts" body="Open the current account above to start." />
          ) : (
            <ul className="divide-y divide-border">
              {(data.data?.accounts ?? []).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="num text-[12.5px] font-medium text-foreground">{a.accountNumber}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {a.holderName} · {a.movements} movement{a.movements === 1 ? "" : "s"} ·{" "}
                      {new Date(a.openedAt).toLocaleDateString("en-GB")}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="num text-[12.5px] text-foreground">{fmtGcc(a.balance)} GCC</span>
                    <Badge tone={a.status === "open" ? "mint" : "muted"}>{a.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <p className="flex items-start gap-2 px-1 text-[11.5px] leading-relaxed text-muted-foreground">
          <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            This account is the bank's own operating cash. It is not a consumer wallet, it earns no living support or
            plantation credits, and a payout from it is recorded here rather than in anyone's wallet ledger. Moving
            money to a real bank or UPI handle is outside this application — the payout records the instruction and the
            reference, and the transfer itself happens at the bank.
          </span>
        </p>
      </div>
    </AppShell>
  );
}
