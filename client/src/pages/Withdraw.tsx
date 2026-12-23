import { useState, type FormEvent } from "react";
import { CheckCircle2, Info, Wallet as WalletIcon } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { LiveWorldRails } from "@/components/gcc/LiveWorldRails";
import {
  Badge,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtGcc } from "@shared/gcc";
import { PAYOUT_RAILS, payoutRailLabel, railSettlesHere, withdrawableFrom, withdrawalProblem } from "@shared/payout";

export default function Withdraw() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();
  const withdraw = trpc.wallet.withdraw.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });
  const advance = trpc.wallet.advance.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
    },
  });

  const [wAmount, setWAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [rail, setRail] = useState("bank");
  const [wError, setWError] = useState<string | null>(null);
  const [wDone, setWDone] = useState<{ amount: number; rail: string } | null>(null);

  const [aAmount, setAAmount] = useState("");
  const [aMonths, setAMonths] = useState("24");
  const [aError, setAError] = useState<string | null>(null);
  const [aDone, setADone] = useState<{ amount: number; months: number } | null>(null);

  if (overview.isLoading) {
    return (
      <AppShell>
        <Loading />
      </AppShell>
    );
  }

  const w = overview.data?.wallet;
  const st = overview.data?.settings;
  const balance = Number(w?.balance ?? 0);
  const maxPct = Number(st?.advanceMaxPercent ?? 20);
  const maxMonths = Number(st?.advanceMaxMonths ?? 24);
  const cap = (balance * maxPct) / 100;
  const outstanding = Number(w?.advanceOutstanding ?? 0);
  // What is actually theirs to take out: the balance less any advance they still
  // owe. The same rule runs on the server, so this number is not a hint.
  const withdrawable = withdrawableFrom({ balance, advanceOutstanding: outstanding });

  async function onWithdraw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setWError(null);
    setWDone(null);
    try {
      const res = await withdraw.mutateAsync({ amount: Number(wAmount), destination, rail });
      setWDone({ amount: res.amount, rail });
      setWAmount("");
      setDestination("");
    } catch (err) {
      setWError(err instanceof Error ? err.message : "Withdrawal failed");
    }
  }

  async function onAdvance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAError(null);
    setADone(null);
    try {
      const res = await advance.mutateAsync({ amount: Number(aAmount), months: Number(aMonths) });
      setADone({ amount: res.amount, months: res.months });
      setAAmount("");
    } catch (err) {
      setAError(err instanceof Error ? err.message : "Advance request failed");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Withdraw & advance"
          title="Take coins out, or borrow against them"
          description="You can withdraw what is yours — your balance less any advance you still owe. A GCC-to-GCC payout settles at once; a bank, post office or crypto payout is recorded as an instruction for the bank to carry out."
          action={<Badge tone="mint">Balance {fmtGcc(balance)} GCC</Badge>}
        />

        <Panel>
          <PanelBody className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Stat label="Withdrawable" value={fmtGcc(withdrawable)} tone="gold" hint="Balance less advance" />
            <Stat label="Advance limit" value={fmtGcc(cap)} hint={`${maxPct}% of balance`} />
            <Stat label="Outstanding" value={fmtGcc(outstanding)} tone={outstanding > 0 ? "mint" : "muted"} />
            <Stat label="Max term" value={`${maxMonths} mo`} tone="muted" />
          </PanelBody>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* ── withdraw ─────────────────────────────────────────────── */}
          <Panel>
            <PanelHeader
              title="Withdraw"
              subtitle="Debits your wallet immediately. A GCC-to-GCC payout lands in the other wallet at once; the other rails are recorded as an instruction."
            />
            <form onSubmit={onWithdraw} className="space-y-4 px-5 py-5">
              <div className="space-y-1.5">
                <Label htmlFor="wamount" className="text-[12px]">
                  Amount (GCC)
                </Label>
                <Input
                  id="wamount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={withdrawable}
                  value={wAmount}
                  onChange={(e) => setWAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  Up to {fmtGcc(withdrawable)} GCC
                  {outstanding > 0 && ` — ${fmtGcc(outstanding)} GCC of your balance is an outstanding advance`}.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rail" className="text-[12px]">
                  Paid out by
                </Label>
                <select
                  id="rail"
                  value={rail}
                  onChange={(e) => setRail(e.target.value)}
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
                <Label htmlFor="dest" className="text-[12px]">
                  {rail === "gcc_wallet"
                    ? "GCC wallet ID"
                    : rail === "crypto"
                      ? "Wallet address"
                      : rail === "upi"
                        ? "UPI handle"
                        : rail === "card"
                          ? "Card number or network reference"
                          : "Account"}
                </Label>
                <Input
                  id="dest"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={
                    rail === "gcc_wallet"
                      ? "GCC-IN-MP-14442-56003"
                      : rail === "crypto"
                        ? "Your wallet address"
                        : rail === "upi"
                          ? "name@bank"
                          : rail === "card"
                            ? "Visa / Mastercard / Amex / RuPay card reference"
                            : rail === "post_office"
                              ? "Post office account number"
                              : "Account number, IBAN or IFSC / SWIFT"
                  }
                  required
                />
              </div>
              {wError && <ErrorNote>{wError}</ErrorNote>}
              {wDone !== null && (
                <div className="flex items-start gap-2.5 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-3 text-[12.5px] text-mint">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    <span className="font-semibold">{fmtGcc(wDone.amount)} GCC</span>{" "}
                    {railSettlesHere(wDone.rail)
                      ? `paid out to the GCC wallet. It has arrived.`
                      : `withdrawn by ${payoutRailLabel(wDone.rail).toLowerCase()}. The payout is recorded as an instruction — the money moves at the bank, not here.`}
                  </p>
                </div>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={
                  withdraw.isPending ||
                  withdrawalProblem({
                    amount: Number(wAmount),
                    withdrawable,
                    destination,
                    rail,
                  }) !== null
                }
              >
                {withdraw.isPending ? "Requesting…" : "Request withdrawal"}
              </Button>
            </form>
          </Panel>

          {/* ── advance ──────────────────────────────────────────────── */}
          <Panel>
            <PanelHeader
              title="Advance"
              subtitle={`Up to ${maxPct}% of your balance, repayable over up to ${maxMonths} months.`}
            />
            <form onSubmit={onAdvance} className="space-y-4 px-5 py-5">
              <div className="space-y-1.5">
                <Label htmlFor="aamount" className="text-[12px]">
                  Advance amount (GCC)
                </Label>
                <Input
                  id="aamount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={cap}
                  value={aAmount}
                  onChange={(e) => setAAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
                <p className="text-[11.5px] text-muted-foreground">
                  Maximum <span className="num text-foreground">{fmtGcc(cap)}</span> GCC
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amonths" className="text-[12px]">
                  Repayment term (months)
                </Label>
                <Input
                  id="amonths"
                  type="number"
                  min={1}
                  max={maxMonths}
                  value={aMonths}
                  onChange={(e) => setAMonths(e.target.value)}
                  required
                />
              </div>

              {outstanding > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  You have an outstanding advance of {fmtGcc(outstanding)} GCC. Clear it before taking another.
                </div>
              )}

              {aError && <ErrorNote>{aError}</ErrorNote>}
              {aDone && (
                <div className="flex items-start gap-2.5 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-3 text-[12.5px] text-mint">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    <span className="font-semibold">{fmtGcc(aDone.amount)} GCC</span> advanced, repayable over{" "}
                    {aDone.months} months.
                  </p>
                </div>
              )}

              <Button type="submit" className="w-full" variant="outline" disabled={advance.isPending || outstanding > 0}>
                {advance.isPending ? "Requesting…" : "Request advance"}
              </Button>
            </form>
          </Panel>
        </div>

        <Panel>
          <PanelBody className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
            <WalletIcon className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
            <p>
              {(liveRails.data?.total ?? 0) > 0
                ? `${liveRails.data?.total} world bank, UPI, card and digital payment rails are connected. GCC-to-GCC payouts settle immediately inside your ledger, while external bank, UPI, post-office, card and crypto instructions queue directly for settlement.`
                : "Withdrawals and advances are ledger movements inside GCC."}
            </p>
          </PanelBody>
        </Panel>

        <LiveWorldRails compact />
      </div>
    </AppShell>
  );
}
