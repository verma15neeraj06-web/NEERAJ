import { useState } from "react";
import { Check, Copy, QrCode as QrCodeIcon, Trash2, Wallet } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { QrCode } from "@/components/gcc/Coin";
import { Badge, EmptyState, ErrorNote, Loading, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CRYPTO_NETWORKS, checkCryptoAddress, cryptoNetwork } from "@shared/gcc";

type CryptoNetworkValue = (typeof CRYPTO_NETWORKS)[number]["value"];

/**
 * Crypto receiving addresses — the address an exchange sends USDT to.
 *
 * One component, used by the consumer Settings page and by the admin console,
 * so the two cannot drift: the administrator holds an account like any
 * consumer, and both read and write the same owner-scoped procedures.
 *
 * WHAT THIS IS NOT: the app does not watch any chain. Saving an address here
 * does not make a deposit appear, and nothing credits a GCC balance when coins
 * arrive. The panel says that in as many words rather than implying a credit
 * that never happened.
 */
export function CryptoAddresses({ variant = "consumer" }: { variant?: "consumer" | "admin" }) {
  const utils = trpc.useUtils();
  const list = trpc.wallet.cryptoAddresses.useQuery();
  const save = trpc.wallet.saveCryptoAddress.useMutation({
    onSuccess: () => {
      utils.wallet.cryptoAddresses.invalidate();
      setMsg("Address saved.");
      setError(null);
      setAddress("");
      setLabel("");
    },
    onError: (e) => {
      setError(e.message);
      setMsg(null);
    },
  });
  const remove = trpc.wallet.deleteCryptoAddress.useMutation({
    onSuccess: () => {
      utils.wallet.cryptoAddresses.invalidate();
      setMsg("Address removed.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const [network, setNetwork] = useState<CryptoNetworkValue>("trc20");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // Which address is showing its QR code at full size. One at a time, so the
  // list stays scannable and a phone camera is never pointed at two codes.
  const [zoomed, setZoomed] = useState<string | null>(null);

  const rows = list.data ?? [];
  const shape = checkCryptoAddress(network, address);
  const spec = cryptoNetwork(network);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    if (!shape.ok) {
      setError(shape.reason);
      return;
    }
    await save.mutateAsync({ network, address: address.trim(), label: label.trim() || undefined });
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Could not copy — select the address and copy it by hand.");
    }
  }

  return (
    <div className="space-y-4">
      <Panel>
        <PanelHeader
          title="Crypto receiving addresses"
          subtitle={
            variant === "admin"
              ? "The addresses an exchange should send USDT to for the administrator's own account. One address per network."
              : "Give an exchange one of these when you withdraw USDT, and the coins arrive in your own wallet. One address per network."
          }
          action={<Badge tone="gold">{rows.length} saved</Badge>}
        />
        <PanelBody className="space-y-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12px] leading-relaxed text-amber-200">
            <p className="font-semibold">These are your own external wallet addresses</p>
            <p className="mt-1 text-amber-200/80">
              This app does not watch any blockchain. Coins sent to these addresses arrive in your
              external wallet — they do not appear here and no GCC balance is credited automatically.
              Send the wrong network and the coins are lost, so check the network before you copy.
            </p>
          </div>

          {list.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No crypto address saved yet"
              body="Add the address your exchange should send USDT to. You can save one per network."
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((r) => {
                const net = cryptoNetwork(r.network);
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {/* The QR encodes the address itself, so a phone wallet can
                          scan it instead of typing 34 or 42 characters by hand. */}
                      <button
                        type="button"
                        onClick={() => setZoomed(zoomed === r.address ? null : r.address)}
                        className="shrink-0 rounded-md border border-border bg-[#e8f2ec] p-1 transition hover:border-gold/60"
                        aria-label={
                          zoomed === r.address
                            ? `Hide the QR code for the ${net?.label ?? r.network} address`
                            : `Show the QR code for the ${net?.label ?? r.network} address`
                        }
                        aria-expanded={zoomed === r.address}
                      >
                        <QrCode value={r.address} size={zoomed === r.address ? 168 : 64} />
                      </button>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-[12.5px] font-medium text-foreground">
                          {net?.label ?? r.network}
                          <Badge tone="muted">{net?.asset ?? "USDT"}</Badge>
                          {r.label && <span className="text-[11.5px] text-muted-foreground">· {r.label}</span>}
                        </p>
                        <p className="num mt-0.5 break-all text-[12px] text-muted-foreground">{r.address}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {zoomed === r.address
                            ? "Scan this with the sending wallet — check the network matches before you send."
                            : "Tap the code to enlarge it for scanning."}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => copy(r.address)}>
                        {copied === r.address ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === r.address ? "Copied" : "Copy"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setZoomed(zoomed === r.address ? null : r.address)}
                        aria-label={`QR code for the ${net?.label ?? r.network} address`}
                      >
                        <QrCodeIcon className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => remove.mutate({ id: r.id })}
                        disabled={remove.isPending}
                        aria-label={`Remove ${net?.label ?? r.network} address`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader
          title="Add or replace an address"
          subtitle="Saving a network you already have replaces that address — it never leaves two behind."
        />
        <form onSubmit={onSave} className="space-y-4 px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-[12px]">Network</Label>
              <select
                value={network}
                onChange={(e) => setNetwork(e.target.value as CryptoNetworkValue)}
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
              >
                {CRYPTO_NETWORKS.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.label} — {n.asset}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[12px]">Label (optional)</Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Binance withdrawals"
                maxLength={60}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[12px]">Address on {spec?.label ?? "the chosen network"}</Label>
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={network === "trc20" ? "TQ5…" : "0x…"}
              maxLength={120}
              className="num"
            />
            <p className="text-[11.5px] text-muted-foreground">
              {address.trim() && !shape.ok ? (
                <span className="text-amber-300">{shape.reason}</span>
              ) : (
                "Checked for the right shape before it is saved. Only you can confirm it is the right wallet."
              )}
            </p>
          </div>

          {error && <ErrorNote>{error}</ErrorNote>}
          {msg && (
            <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
          )}

          <Button type="submit" disabled={save.isPending || !shape.ok}>
            {save.isPending ? "Saving…" : "Save address"}
          </Button>
        </form>
      </Panel>
    </div>
  );
}
