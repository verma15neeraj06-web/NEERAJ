import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowLeftRight, CheckCircle2, Globe2, Info } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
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
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TRANSFER_CHANNELS, fmtGcc } from "@shared/gcc";

export default function Transfer() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const transfers = trpc.wallet.transfers.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();
  const send = trpc.wallet.transfer.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      utils.wallet.transfers.invalidate();
    },
  });

  const [channel, setChannel] = useState<"wallet" | "bank" | "post_office" | "upi" | "card">("wallet");
  const [toWalletId, setToWalletId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ amount: number; fee: number; status: string } | null>(null);

  const p = overview.data?.profile;
  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const fee = Number(overview.data?.settings?.transferFee ?? 0.01);
  const amt = Number(amount) || 0;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setDone(null);
    try {
      const res = await send.mutateAsync({ toWalletId, amount: amt, channel, note: note || undefined });
      setDone(res);
      setAmount("");
      setNote("");
      setToWalletId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transfer failed");
    }
  }

  const isWallet = channel === "wallet";

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Transfer"
          title={p?.fullName?.trim() || "Send GCC"}
          description={
            p?.fullName?.trim()
              ? `${p.fullName.trim()} — move coins to another GCC wallet, or route a transfer across connected world bank, UPI, post office or card rails. Every transfer carries a 0.01 GCC fee.`
              : "Move coins to another GCC wallet, or route a transfer across connected world bank, UPI, post office or card rails. Every transfer carries a 0.01 GCC fee."
          }
          action={
            <Badge tone="mint">Balance {fmtGcc(balance)} GCC</Badge>
          }
        />

        <Link
          href="/wallet/cross-border"
          className="flex items-center justify-between gap-3 rounded-xl border border-mint/30 bg-mint/5 px-4 py-3 transition-colors hover:bg-mint/10"
        >
          <div className="flex items-center gap-3">
            <Globe2 className="h-4 w-4 shrink-0 text-mint" />
            <div>
              <p className="text-[13px] font-semibold text-foreground">Sending money abroad?</p>
              <p className="text-[12px] text-muted-foreground">
                Convert your GCC into the destination country's own money — bank, post office, UPI, Paytm, BHIM or a
                crypto wallet.
              </p>
            </div>
          </div>
          <span className="shrink-0 text-[12px] font-medium text-mint">Cross-border →</span>
        </Link>

        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <Panel>
            <PanelHeader title="New transfer" subtitle="The fee is charged to your wallet and credited to the admin deduction account." />
            <form onSubmit={onSubmit} className="space-y-4 px-5 py-5">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Destination</Label>
                <div className="grid grid-cols-2 gap-2">
                  {TRANSFER_CHANNELS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setChannel(c.value)}
                      className={`rounded-lg border px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                        channel === c.value
                          ? "border-mint/50 bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="to" className="text-[12px]">
                  {isWallet
                    ? "GCC wallet ID"
                    : channel === "upi"
                      ? "UPI handle"
                      : channel === "card"
                        ? "Card number or token"
                        : channel === "bank"
                          ? "Account number / IBAN"
                          : "Post office account"}
                </Label>
                <Input
                  id="to"
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  placeholder={
                    isWallet
                      ? "GCC-IN-BR-00000-00000"
                      : channel === "upi"
                        ? "name@bank"
                        : channel === "card"
                          ? "Visa / Mastercard / RuPay / Amex reference"
                          : "0000 0000 0000"
                  }
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amount" className="text-[12px]">
                  Amount (GCC)
                </Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
                <p className="text-[11.5px] text-muted-foreground">
                  Fee {fmtGcc(fee)} GCC · total debit{" "}
                  <span className="num text-foreground">{fmtGcc(amt + fee)}</span> GCC
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="note" className="text-[12px]">
                  Note <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this for?" maxLength={200} />
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}

              {done && (
                <div className="flex items-start gap-2.5 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-3 text-[12.5px] text-mint">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      {done.status === "completed" ? "Transfer complete" : "Payout recorded as pending"}
                    </p>
                    <p className="mt-0.5 text-mint/80">
                      {fmtGcc(done.amount)} GCC sent · {fmtGcc(done.fee)} GCC fee
                      {done.status !== "completed" && " · queued on connected settlement rail"}
                    </p>
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={send.isPending || amt <= 0}>
                {send.isPending ? "Sending…" : `Send ${amt > 0 ? fmtGcc(amt) : ""} GCC`}
              </Button>
            </form>
          </Panel>

          <div className="space-y-4">
            <Panel>
              <PanelHeader title="How transfers work" />
              <PanelBody className="space-y-3 text-[12.5px] leading-relaxed text-muted-foreground">
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  A transfer to another GCC wallet is instant and atomic: your balance is debited, theirs
                  credited, and both ledgers written in one step.
                </p>
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-soft" />
                  <span>
                    Bank, post office, UPI and card transfers route through{" "}
                    <strong className="text-foreground">{liveRails.data?.total ?? 0} live world rails</strong>{" "}
                    and are queued as{" "}
                    <strong className="text-foreground">pending</strong> until final bank settlement clears.
                  </span>
                </p>
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  If a transfer goes wrong, file a complaint from your ledger. An upheld complaint returns
                  the amount to your wallet.
                </p>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Your transfers" subtitle="Most recent first." />
              {transfers.isLoading ? (
                <Loading />
              ) : (transfers.data ?? []).length === 0 ? (
                <EmptyState
                  icon={<ArrowLeftRight className="h-5 w-5" />}
                  title="No transfers yet"
                  body="Your first transfer will appear here with its channel, amount and status."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {(transfers.data ?? []).slice(0, 8).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <div className="min-w-0">
                        <p className="num truncate text-[12.5px] font-medium">{t.toWalletId}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {t.channel.replace("_", " ")} ·{" "}
                          {new Date(t.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="num text-[12.5px] font-semibold">{fmtGcc(t.amount)}</p>
                        <Badge tone={t.status === "completed" ? "mint" : t.status === "returned" ? "warn" : "muted"}>
                          {t.status}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        <LiveWorldRails compact />

        <p className="text-center text-[11.5px] text-muted-foreground">
          Need to reverse a transfer?{" "}
          <Link href="/wallet/ledger" className="text-mint underline underline-offset-2">
            File a complaint from the ledger
          </Link>
          .
        </p>
      </div>
    </AppShell>
  );
}
