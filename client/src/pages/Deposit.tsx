import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Copy,
  Landmark,
  Smartphone,
  Wallet as WalletIcon,
} from "lucide-react";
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
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtGcc, fmtUsd } from "@shared/gcc";

/**
 * §2.7 — deposit through the channels the payment gateway does not cover.
 *
 * The gateway page (`/wallet/payments`) takes card / netbanking / UPI and credits
 * the wallet the moment the gateway confirms. This page is for the other rails:
 * a transfer into the bank's own account, a post-office deposit, or USDT to a
 * receiving address. Nothing calls back on those, so the consumer files a claim
 * and an administrator confirms the money landed.
 *
 * The page is explicit that a claim is not a credit. A form that said "deposit"
 * and then showed a balance that had not moved would be the worst of both.
 */
const CHANNELS = [
  { value: "bank", label: "Bank transfer", icon: Landmark, hint: "Straight into the bank's own account" },
  { value: "post_office", label: "Post office", icon: Building2, hint: "Deposit at a post office counter" },
  { value: "upi", label: "UPI", icon: Smartphone, hint: "Send to the bank's UPI handle" },
  { value: "crypto", label: "Crypto (USDT)", icon: WalletIcon, hint: "Send USDT to a receiving address" },
] as const;

const STATUS_TONE: Record<string, "mint" | "gold" | "warn" | "muted"> = {
  credited: "mint",
  pending: "gold",
  rejected: "warn",
};

export default function Deposit() {
  const utils = trpc.useUtils();
  const channels = trpc.deposit.channels.useQuery();
  const claims = trpc.deposit.claims.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();

  const fileClaim = trpc.deposit.claim.useMutation({
    onSuccess: () => {
      utils.deposit.claims.invalidate();
      setAmount("");
      setReference("");
      setNote("");
      setDone(true);
    },
  });

  const [channel, setChannel] = useState<string>("bank");
  const [network, setNetwork] = useState<string>("trc20");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const ch = channels.data;
  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const coinUsd = Number(overview.data?.settings?.coinUsd ?? 2.5);

  const selectedCrypto = useMemo(
    () => (ch?.crypto ?? []).find((c) => c.network === network) ?? null,
    [ch, network],
  );

  /** The destination the consumer must send to, for the chosen channel. */
  const destination = useMemo(() => {
    if (!ch) return null;
    if (channel === "crypto") {
      return selectedCrypto?.address
        ? { label: `${selectedCrypto.label} address`, value: selectedCrypto.address }
        : null;
    }
    return ch.bankAccount ? { label: "Account number", value: ch.bankAccount.accountNumber } : null;
  }, [ch, channel, selectedCrypto]);

  const channelOpen = Boolean(destination);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      // Clipboard access can be refused; the value is on screen to select.
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    try {
      await fileClaim.mutateAsync({
        channel: channel as "bank" | "post_office" | "crypto" | "upi",
        network: channel === "crypto" ? (network as "trc20" | "erc20" | "bep20" | "polygon") : null,
        amount: Number(amount),
        reference,
        note: note || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not file that deposit claim.");
    }
  }

  if (channels.isLoading) {
    return (
      <AppShell>
        <Loading />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Payments"
          title="Deposit funds"
          description="Send money on a channel the gateway does not cover, then tell us about it. An administrator confirms the money arrived before it is credited."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <Stat label="Wallet balance" value={`${fmtGcc(balance)} GCC`} tone="mint" hint={fmtUsd(balance)} />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="World rails live"
              value={String(liveRails.data?.total ?? 0)}
              hint="Banks, UPI schemes, cards & global rails"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Your claims"
              value={String((claims.data ?? []).length)}
              hint="Pending and decided"
            />
          </Panel>
        </div>

        {/* The bank's receiving account, or an honest statement that there is none. */}
        {!ch?.bankAccount && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="text-[12.5px] leading-relaxed text-amber-100/90">
              <p className="font-semibold text-amber-200">The bank has not opened its receiving account yet.</p>
              <p className="mt-1">
                A bank, post-office or UPI deposit cannot be confirmed until it does, so those channels are closed
                below. Card and netbanking deposits still work on the{" "}
                <a href="/wallet/payments" className="font-medium underline">
                  Deposit &amp; payout
                </a>{" "}
                page.
              </p>
            </div>
          </div>
        )}

        <Panel>
          <PanelHeader
            title="Send money, then file a claim"
            subtitle="Pick the channel you are sending on. The destination below is where the money must go."
          />
          <PanelBody className="space-y-5">
            {/* Channel picker */}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {CHANNELS.map((c) => {
                const Icon = c.icon;
                const active = channel === c.value;
                const open =
                  c.value === "crypto"
                    ? (ch?.crypto ?? []).some((n) => n.address)
                    : Boolean(ch?.bankAccount);
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => {
                      setChannel(c.value);
                      setError(null);
                      setDone(false);
                    }}
                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active ? "border-mint/40 bg-primary/10" : "border-border bg-card hover:bg-secondary/50"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-mint" : "text-muted-foreground"}`} />
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium text-foreground">{c.label}</span>
                      <span className="block text-[10.5px] leading-snug text-muted-foreground">
                        {open ? c.hint : "Not open yet"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Crypto network picker */}
            {channel === "crypto" && (
              <div className="space-y-1.5">
                <Label className="text-[12px]">Network</Label>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(ch?.crypto ?? []).map((n) => (
                    <button
                      key={n.network}
                      type="button"
                      onClick={() => setNetwork(n.network)}
                      className={`rounded-lg border px-3 py-2 text-left text-[12px] transition-colors ${
                        network === n.network
                          ? "border-mint/40 bg-primary/10 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary/50"
                      }`}
                    >
                      <span className="block font-medium">{n.label}</span>
                      <span className="block text-[10.5px]">
                        {n.address ? `${n.asset} · address saved` : "no address saved"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* The destination */}
            <div className="rounded-lg border border-border bg-secondary/30 px-4 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {destination ? `Send to — ${destination.label}` : "No destination available"}
              </p>
              {destination ? (
                <>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <code className="num break-all rounded bg-black/30 px-2 py-1 text-[13px] font-semibold text-foreground">
                      {destination.value}
                    </code>
                    <Button type="button" size="sm" variant="outline" onClick={() => copy(destination.value)}>
                      <Copy className="h-3.5 w-3.5" />
                      {copied === destination.value ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  {ch?.bankAccount && channel !== "crypto" && (
                    <div className="mt-1.5 space-y-1 text-[11.5px] text-muted-foreground">
                      <p>
                        Held by {ch.bankAccount.holderName}. Put your wallet ID in the transfer reference so the
                        deposit can be matched to you.
                      </p>
                      {/* The SWIFT code is what routes a wire from outside the
                          country, so it is shown beside the account number on
                          every bank-style channel rather than only on the login
                          screen. Same value, one source. */}
                      <p className="flex flex-wrap items-center gap-2">
                        <span>
                          SWIFT / BIC{" "}
                          <code className="num rounded bg-black/30 px-1.5 py-0.5 text-[12px] font-semibold text-foreground">
                            {ch.bankAccount.swiftCode}
                          </code>
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => copy(ch.bankAccount!.swiftCode)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copied === ch.bankAccount!.swiftCode ? "Copied" : "Copy"}
                        </Button>
                      </p>
                    </div>
                  )}
                  {channel === "crypto" && selectedCrypto && (
                    <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                      Send {selectedCrypto.asset} on {selectedCrypto.label} only. USDT sent on another network
                      cannot be recovered.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  {channel === "crypto"
                    ? "The bank has no receiving address saved for this network yet."
                    : "The bank has not opened its receiving account yet."}
                </p>
              )}
            </div>

            {error && <ErrorNote>{error}</ErrorNote>}
            {done && (
              <p className="flex items-start gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-mint">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Claim filed. It is <strong>pending</strong> — your balance has not changed. An administrator
                  confirms the money arrived, and only then is it credited.
                </span>
              </p>
            )}

            <form onSubmit={onSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Amount in GCC</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="100"
                    disabled={!channelOpen}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    ≈ {fmtUsd(Number(amount) || 0)} at {coinUsd} USD per coin
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Payment reference</Label>
                  <Input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="UTR / transaction id / tx hash"
                    disabled={!channelOpen}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    What the sender can point at to find the transfer.
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Note (optional)</Label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Anything that helps match it — sender name, date"
                  disabled={!channelOpen}
                />
              </div>
              <Button type="submit" disabled={!channelOpen || fileClaim.isPending}>
                <ArrowDownToLine className="h-4 w-4" />
                {fileClaim.isPending ? "Filing…" : "File the claim"}
              </Button>
            </form>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Your deposit claims"
            subtitle="A claim is credited only after an administrator confirms the money arrived."
          />
          {(claims.data ?? []).length === 0 ? (
            <PanelBody>
              <EmptyState
                icon={<ArrowDownToLine className="h-5 w-5" />}
                title="No claims yet"
                body="Send money on one of the channels above, then file a claim and it will appear here."
              />
            </PanelBody>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Filed</th>
                    <th className="px-3 py-2.5 font-medium">Channel</th>
                    <th className="px-3 py-2.5 text-right font-medium">GCC</th>
                    <th className="px-3 py-2.5 font-medium">Reference</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {(claims.data ?? []).map((c) => (
                    <tr key={c.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">
                        {new Date(c.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-foreground">
                        {c.channel === "crypto"
                          ? `Crypto · ${(c.network ?? "").toUpperCase()}`
                          : c.channel === "post_office"
                            ? "Post office"
                            : c.channel === "upi"
                              ? "UPI"
                              : "Bank transfer"}
                      </td>
                      <td className="num px-3 py-2.5 text-right text-foreground">{fmtGcc(Number(c.amount))}</td>
                      <td className="num px-3 py-2.5 text-muted-foreground">{c.reference}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={STATUS_TONE[c.status] ?? "muted"}>{c.status}</Badge>
                      </td>
                      <td className="px-5 py-2.5 text-muted-foreground">{c.decisionNote ?? c.note ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <LiveWorldRails compact />
      </div>
    </AppShell>
  );
}
