import { useState } from "react";
import { Coins, RefreshCw, ShieldCheck } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  ErrorNote,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtCompact, fmtGcc } from "@shared/gcc";

/**
 * §6.2 / §6.5 / §5.7 — the admin deduction account: transfer fees, coins swept
 * from accounts above the cap, and the 51% reserve with its withdrawal.
 */
export default function AdminDeduction() {
  const utils = trpc.useUtils();
  const summary = trpc.admin.summary.useQuery();
  const wallet = trpc.admin.wallet.useQuery();
  const sweep = trpc.admin.sweepCaps.useMutation({
    onSuccess: () => {
      utils.admin.summary.invalidate();
      utils.admin.wallet.invalidate();
      setMsg("Cap sweep complete.");
    },
  });
  const mapReserve = trpc.admin.mapReserve.useMutation({
    onSuccess: (r) => {
      utils.admin.summary.invalidate();
      utils.admin.wallet.invalidate();
      setMsg(
        r.credited > 0
          ? `Reserve mapped — ${fmtGcc(r.credited)} GCC credited to the admin account.`
          : "The reserve is already fully mapped.",
      );
    },
  });
  const withdraw = trpc.admin.withdrawReserve.useMutation({
    onSuccess: () => {
      utils.admin.summary.invalidate();
      utils.admin.wallet.invalidate();
      setMsg("Withdrawal recorded as pending.");
    },
  });

  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const st = summary.data?.settings;
  const deduction = st ? Number(st.deductionBalance) : 0;
  const adminBalance = wallet.data?.wallet ? Number(wallet.data.wallet.balance) : 0;
  const reserveMapped = summary.data?.reserveMapped ?? 0;
  const reserveTarget = summary.data?.reserve ?? 0;

  async function onWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await withdraw.mutateAsync({ amount: Number(amount), destination });
      setAmount("");
      setDestination("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not withdraw.");
    }
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Reserve & deductions"
          title="Deduction account"
          description="Transfer fees and coins swept from accounts above the cap land here. The 51% reserve is mapped to the admin account and can be withdrawn."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Panel className="px-5 py-4">
            <Stat label="Deduction account" value={`${fmtCompact(deduction)} GCC`} tone="gold" hint="Fees and cap sweeps" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat label="Admin balance" value={`${fmtCompact(adminBalance)} GCC`} tone="mint" hint="Includes the mapped reserve" />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Reserve mapped"
              value={`${fmtCompact(reserveMapped)} GCC`}
              hint={`Target ${fmtCompact(reserveTarget)} GCC (51%)`}
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat label="Accounts" value={String(summary.data?.accountCount ?? 0)} hint="Mapped in the portal" />
          </Panel>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {msg && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Map the 51% reserve"
              subtitle="§1.3 / §5.7 — 51% of every coin issued is credited to the admin account as reserve."
            />
            <PanelBody className="space-y-3">
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="text-muted-foreground">Coins issued</span>
                <span className="num text-foreground">{fmtGcc(summary.data?.totalIssued ?? 0)} GCC</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="text-muted-foreground">Reserve target (51%)</span>
                <span className="num text-foreground">{fmtGcc(reserveTarget)} GCC</span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="text-muted-foreground">Already mapped</span>
                <span className="num text-mint">{fmtGcc(reserveMapped)} GCC</span>
              </div>
              <Button
                className="w-full"
                onClick={() => {
                  setError(null);
                  setMsg(null);
                  mapReserve.mutate();
                }}
                disabled={mapReserve.isPending}
              >
                <ShieldCheck className="h-4 w-4" />
                {mapReserve.isPending ? "Mapping…" : "Map reserve to admin account"}
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Sweep balances above the cap"
              subtitle="§6.2 — anything above the account cap moves to this deduction account."
            />
            <PanelBody className="space-y-3">
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <span className="text-muted-foreground">Account cap</span>
                <span className="num text-foreground">{fmtGcc(st ? Number(st.accountCap) : 0, 0)} GCC</span>
              </div>
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                The cap is enforced automatically whenever an account is read. This button sweeps every
                account at once, for accounts that have not been opened since the cap was last changed.
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setError(null);
                  setMsg(null);
                  sweep.mutate();
                }}
                disabled={sweep.isPending}
              >
                <RefreshCw className="h-4 w-4" />
                {sweep.isPending ? "Sweeping…" : "Sweep all accounts now"}
              </Button>
            </PanelBody>
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Withdraw from the admin account" subtitle="§5.7 — the reserve can be withdrawn." />
          <form onSubmit={onWithdraw} className="flex flex-wrap items-end gap-3 px-5 py-4">
            <div className="space-y-1.5">
              <Label className="text-[12px]">Amount (GCC)</Label>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-44"
              />
            </div>
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label className="text-[12px]">Destination</Label>
              <Input
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                required
                placeholder="Bank account, post office, UPI or GCC wallet"
              />
            </div>
            <Button type="submit" disabled={withdraw.isPending}>
              <Coins className="h-4 w-4" />
              {withdraw.isPending ? "Withdrawing…" : "Withdraw"}
            </Button>
          </form>
        </Panel>
      </div>
    </AppShell>
  );
}
