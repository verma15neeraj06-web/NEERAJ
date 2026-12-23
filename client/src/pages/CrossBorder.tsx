import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  Globe2,
  Info,
  Landmark,
  Send,
  ShieldCheck,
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
import {
  COUNTRIES,
  COUNTRY_BY_CODE,
  CRYPTO_NETWORKS,
  CROSS_BORDER_RAILS,
  crossBorderRail,
  fmtGcc,
  fmtUsd,
  railAvailableForCountry,
} from "@shared/gcc";
import { refundCountdownLabel, refundDueInMs } from "@shared/crossborder-refund";

const RAIL_ICON: Record<string, typeof Landmark> = {
  gcc_wallet: WalletIcon,
  bank: Landmark,
  post_office: Building2,
  upi: Smartphone,
  card: CreditCard,
  paytm: Smartphone,
  bhim: Smartphone,
  crypto: Coins,
};

const STATUS_TONE: Record<string, "mint" | "gold" | "warn" | "muted"> = {
  completed: "mint",
  pending: "gold",
  returned: "warn",
  failed: "warn",
  refunded: "warn",
};

/**
 * How a status reads to a consumer.
 *
 * `returned` is the value the refund sweep writes, and it is also what a cancel
 * writes, so it is shown as **Refunded** — the coins are back in the balance
 * either way, and that is the thing the member needs to know. The raw column
 * value is never shown, because "returned" next to a payment tells the member
 * nothing about their money.
 */
const STATUS_LABEL: Record<string, string> = {
  completed: "completed",
  pending: "pending",
  returned: "refunded",
  failed: "failed",
};

/**
 * §2.7 — cross-border payments.
 *
 * Send money across borders to a bank account, a post office, a UPI / Paytm /
 * BHIM handle, a crypto wallet, or another GCC wallet. The page is honest about
 * its own state: a currency with no rate on file cannot be priced and says so,
 * and a currency the connected gateway cannot settle is shown as queued for the
 * platform owner rather than as paid.
 */
export default function CrossBorder() {
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const settings = trpc.ref.settings.useQuery();
  const rails = trpc.ref.crossBorderRails.useQuery();
  const liveRails = trpc.ref.liveRails.useQuery();
  const networks = trpc.ref.cryptoNetworks.useQuery();
  const history = trpc.crossBorder.list.useQuery();

  const quote = trpc.crossBorder.quote.useMutation();
  const send = trpc.crossBorder.send.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      utils.crossBorder.list.invalidate();
    },
  });
  const cancel = trpc.crossBorder.cancel.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      utils.crossBorder.list.invalidate();
    },
  });

  const [rail, setRail] = useState<string>("bank");
  const [country, setCountry] = useState("IN");
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [holder, setHolder] = useState("");
  const [bankName, setBankName] = useState("");
  const [network, setNetwork] = useState("trc20");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  // A ticking clock, so a countdown on a pending payment actually counts down
  // while the page is open instead of freezing at the moment it was loaded.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [done, setDone] = useState<{
    reference: string;
    currency: string;
    local: number;
    automatic: boolean;
  } | null>(null);

  const p = overview.data?.profile;
  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const fee = Number(settings.data?.transferFee ?? 0.01);
  const gcc = Number(amount) || 0;
  const spec = crossBorderRail(rail);
  const isWallet = rail === "gcc_wallet";
  const isCrypto = rail === "crypto";
  const needsVpa = spec?.needs === "vpa";
  const needsAccount = spec?.needs === "account";

  // The rails offered for the chosen country — UPI / Paytm / BHIM are India-only.
  const offeredRails = useMemo(
    () => (rails.data ?? CROSS_BORDER_RAILS).filter((r) => railAvailableForCountry(r.value, country)),
    [rails.data, country],
  );

  // If the chosen rail is not available in the newly chosen country, fall back.
  const railOk = railAvailableForCountry(rail, country);
  const effectiveRail = railOk ? rail : "bank";
  const effectiveSpec = crossBorderRail(effectiveRail);

  const q = quote.data;
  const priced = q?.priced ?? false;
  const localAmount = q?.localAmount ?? null;
  const localRate = q?.fxRate ?? null;
  const automatic = q?.automatic ?? false;
  const destCurrency = q?.destCurrency ?? COUNTRY_BY_CODE[country]?.currency ?? "—";

  async function onQuote() {
    setError(null);
    setDone(null);
    try {
      await quote.mutateAsync({ rail: effectiveRail, destCountry: country, gccAmount: gcc });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not price that payment.");
    }
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    if (!q?.id) {
      setError("Get a quote first — the rate is frozen when you do.");
      return;
    }
    try {
      const res = await send.mutateAsync({
        quoteId: q.id,
        destAddress: address,
        holderName: holder || undefined,
        bankName: bankName || undefined,
        network: isCrypto ? network : undefined,
        note: note || undefined,
      });
      setDone({
        reference: res.transferId.slice(0, 8).toUpperCase(),
        currency: res.local.currency,
        local: res.local.amount,
        automatic: res.automatic,
      });
      setAmount("");
      setAddress("");
      setHolder("");
      setBankName("");
      setNote("");
      quote.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that payment.");
    }
  }

  const addressLabel = isWallet
    ? "GCC wallet ID"
    : isCrypto
      ? "Crypto wallet address"
      : needsVpa
        ? "UPI / wallet address"
        : rail === "card"
          ? "Card number or network reference"
          : "Account number / IBAN";

  const addressPlaceholder = isWallet
    ? "GCC-IN-BR-00000-00000"
    : isCrypto
      ? "TQ5… or 0x…"
      : needsVpa
        ? "name@bank"
        : rail === "card"
          ? "Visa / Mastercard / RuPay / Amex reference"
          : "0000 0000 0000";

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Cross-border"
          title={p?.fullName?.trim() || "Send money across borders"}
          description={
            p?.fullName?.trim()
              ? `${p.fullName.trim()} — convert your GCC into the destination country's own money and pay a bank account, a post office, a UPI / Paytm / BHIM handle, a crypto wallet, or send coins straight to another GCC wallet.`
              : "Convert your GCC into the destination country's own money and pay a bank account, a post office, a UPI / Paytm / BHIM handle, a crypto wallet — or send coins straight to another GCC wallet."
          }
          action={<Badge tone="mint">Balance {fmtGcc(balance)} GCC</Badge>}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <Stat label="Available" value={`${fmtGcc(balance)} GCC`} tone="gold" hint={fmtUsd(balance)} />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="World rails live"
              value={String(liveRails.data?.total ?? (rails.data ?? CROSS_BORDER_RAILS).length)}
              hint="Bank, UPI, card, post office, wallet & crypto"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Sent"
              value={String((history.data ?? []).length)}
              hint="Cross-border payments from this wallet"
            />
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <Panel>
            <PanelHeader
              title="New cross-border payment"
              subtitle="Pick a rail and a country, get a quote, then send. The rate is frozen when you quote, so the figure you see is the figure you get."
            />
            <form onSubmit={onSend} className="space-y-4 px-5 py-5">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Destination country</Label>
                <select
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    quote.reset();
                  }}
                  className="h-9 w-full rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} — {c.currency}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Payment rail</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {offeredRails.map((r) => {
                    const Icon = RAIL_ICON[r.value] ?? Landmark;
                    const active = effectiveRail === r.value;
                    return (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => {
                          setRail(r.value);
                          quote.reset();
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12px] font-medium transition-colors ${
                          active
                            ? "border-mint/50 bg-primary/15 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-secondary"
                        }`}
                      >
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-mint" : ""}`} />
                        <span className="truncate">{r.label}</span>
                      </button>
                    );
                  })}
                </div>
                {effectiveSpec && (
                  <p className="text-[11.5px] text-muted-foreground">{effectiveSpec.hint}</p>
                )}
              </div>

              {isCrypto && (
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Network</Label>
                  <select
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    className="h-9 w-full rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                  >
                    {(networks.data ?? CRYPTO_NETWORKS).map((n) => (
                      <option key={n.value} value={n.value}>
                        {n.label} — {n.asset}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="xb-amount" className="text-[12px]">
                  Amount (GCC)
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="xb-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      quote.reset();
                    }}
                    placeholder="0.00"
                    required
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onQuote}
                    disabled={quote.isPending || !(gcc > 0)}
                  >
                    {quote.isPending ? "Pricing…" : "Get quote"}
                  </Button>
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Fee {fmtGcc(fee)} GCC · total debit{" "}
                  <span className="num text-foreground">{fmtGcc(gcc + fee)}</span> GCC
                </p>
                {q?.limit && q.limit.limit !== null && (
                  <p className="text-[11.5px] text-muted-foreground">
                    Daily allowance on this rail:{" "}
                    <span className="num text-foreground">{fmtGcc(q.limit.remaining ?? 0)}</span> GCC left of{" "}
                    <span className="num">{fmtGcc(q.limit.limit)}</span> GCC
                    {q.limit.used > 0 ? ` · ${fmtGcc(q.limit.used)} GCC already sent today` : ""}
                  </p>
                )}
                {q?.limit?.account && q.limit.account.limit !== null && (
                  <p className="text-[11.5px] text-muted-foreground">
                    Across all rails today:{" "}
                    <span className="num text-foreground">{fmtGcc(q.limit.account.remaining ?? 0)}</span> GCC left of{" "}
                    <span className="num">{fmtGcc(q.limit.account.limit)}</span> GCC
                    {q.limit.account.used > 0 ? ` · ${fmtGcc(q.limit.account.used)} GCC sent today` : ""}
                  </p>
                )}
              </div>

              {/* ── the quote ─────────────────────────────────────────────── */}
              {q && (
                <div
                  className={`rounded-lg border px-3.5 py-3 text-[12.5px] ${
                    priced
                      ? "border-mint/30 bg-mint/10 text-mint"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-100/90"
                  }`}
                >
                  {priced ? (
                    <div className="space-y-1">
                      <p className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {isWallet
                          ? "Sends as GCC — no conversion"
                          : `The recipient receives ${destCurrency} ${Number(localAmount).toFixed(2)}`}
                      </p>
                      {!isWallet && (
                        <p className="text-mint/80">
                          1 GCC = {Number(localRate).toFixed(4)} {destCurrency}
                          {automatic
                            ? " · paid automatically through the gateway"
                            : " · converted and queued for the platform owner to settle from their own bank"}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        No exchange rate is set for <strong>{destCurrency}</strong>, so this payment cannot be priced.
                        The platform owner sets rates under Admin → Exchange rates, or turns on the live rate feed.
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="xb-address" className="text-[12px]">
                  {addressLabel}
                </Label>
                <Input
                  id="xb-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={addressPlaceholder}
                  required
                />
              </div>

              {!isWallet && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="xb-holder" className="text-[12px]">
                      Beneficiary name <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="xb-holder"
                      value={holder}
                      onChange={(e) => setHolder(e.target.value)}
                      placeholder="Name on the account"
                    />
                  </div>
                  {needsAccount && (
                    <div className="space-y-1.5">
                      <Label htmlFor="xb-bank" className="text-[12px]">
                        Bank / institution <span className="font-normal text-muted-foreground">(optional)</span>
                      </Label>
                      <Input
                        id="xb-bank"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Bank name"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="xb-note" className="text-[12px]">
                  Note <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="xb-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What is this for?"
                  maxLength={200}
                />
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}

              {done && (
                <div className="flex items-start gap-2.5 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-3 text-[12.5px] text-mint">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      {done.automatic ? "Payment sent to the gateway" : "Payment recorded as pending"}
                    </p>
                    <p className="mt-0.5 text-mint/80">
                      {done.currency} {done.local.toFixed(2)} to the recipient
                      {done.automatic
                        ? " · the gateway is moving the money"
                        : " · the coins are held until the platform owner settles it from their own bank"}
                      {" · if it is not completed, the coins come back automatically within 24 hours"}
                    </p>
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={send.isPending || !q?.id || !priced || gcc <= 0}
              >
                <Send className="h-4 w-4" />
                {send.isPending ? "Sending…" : `Send ${gcc > 0 ? fmtGcc(gcc) : ""} GCC`}
              </Button>
              {!q?.id && (
                <p className="text-center text-[11.5px] text-muted-foreground">
                  Press <span className="text-foreground">Get quote</span> first — the rate is frozen then.
                </p>
              )}
            </form>
          </Panel>

          <div className="space-y-4">
            <Panel>
              <PanelHeader title="How a cross-border payment works" />
              <PanelBody className="space-y-3 text-[12.5px] leading-relaxed text-muted-foreground">
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <span>
                    The coin is pegged at <strong className="text-foreground">2.5 USD</strong>, so 1 GCC is worth 2.5 ×
                    the destination currency's rate per US dollar. The rate is frozen onto your quote, so the figure
                    quoted and the figure paid cannot drift apart.
                  </span>
                </p>
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-soft" />
                  <span>
                    When the payout account (<strong className="text-foreground">Razorpay X / Paytm / Wise</strong>) is
                    configured, transfers settle automatically. Otherwise, the amount is converted, the coins are held,
                    and the payment is queued for the platform owner to settle from their bank. Nothing marks it paid on
                    its own.
                  </span>
                </p>
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <span>
                    A crypto payout is denominated in <strong className="text-foreground">USDT</strong>, which is pegged
                    to the dollar, so 1 GCC = 2.5 USDT on the network you choose.
                  </span>
                </p>
                <p className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <span>
                    A pending payment you have not yet handed to the gateway can be cancelled from the list below, and
                    the coins come straight back.
                  </span>
                </p>
                <p className="flex gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  <span>
                    <strong className="text-foreground">You are never left holding a failed payment.</strong> If a
                    payment fails, if the service it uses is not activated, or if it is still pending after 24 hours,
                    the coins are returned to your balance automatically — you do not have to ask, and no one has to
                    approve it. The refund appears in your ledger as a refund of that payment.
                  </span>
                </p>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Your cross-border payments" subtitle="Most recent first." />
              {history.isLoading ? (
                <Loading />
              ) : (history.data ?? []).length === 0 ? (
                <EmptyState
                  icon={<Globe2 className="h-5 w-5" />}
                  title="No cross-border payments yet"
                  body="Your first payment will appear here with its rail, the destination country, the local amount and its status."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {(history.data ?? []).slice(0, 10).map((t) => {
                    const Icon = RAIL_ICON[t.rail ?? "bank"] ?? Landmark;
                    return (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0 text-mint" />
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-medium text-foreground">
                              {crossBorderRail(t.rail ?? "")?.label ?? t.rail}
                              {t.destCountry ? ` · ${COUNTRY_BY_CODE[t.destCountry]?.name ?? t.destCountry}` : ""}
                            </p>
                            <p className="num truncate text-[11px] text-muted-foreground">
                              {t.destCurrency && t.localAmount
                                ? `${t.destCurrency} ${Number(t.localAmount).toFixed(2)}`
                                : t.destAddress}
                              {" · "}
                              {new Date(t.createdAt).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num text-[12.5px] font-semibold">{fmtGcc(t.amount)}</p>
                          <div className="mt-0.5 flex items-center justify-end gap-1.5">
                            <Badge tone={STATUS_TONE[t.status] ?? "muted"}>
                              {STATUS_LABEL[t.status] ?? t.status}
                            </Badge>
                            {t.status === "pending" && (
                              <span className="num text-[10.5px] text-muted-foreground">
                                {refundCountdownLabel(refundDueInMs(t, now))}
                              </span>
                            )}
                            {t.status === "pending" && t.settlement === "manual_fx" && (
                              <button
                                type="button"
                                onClick={() => cancel.mutate({ transferId: t.id })}
                                disabled={cancel.isPending}
                                className="text-[11px] text-muted-foreground hover:text-destructive-foreground"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelBody className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
                <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
                <p>
                  Sending to another GCC wallet is the one rail that does not leave the coin system — it is instant and
                  needs no conversion. Every other rail converts your coins into the destination country's money.
                </p>
              </PanelBody>
            </Panel>
          </div>
        </div>

        <LiveWorldRails compact />

        <Panel>
          <PanelBody className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
            <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-gold-soft" />
            <p>
              The coin and notes are platform artwork, not legal tender, and this wallet is not a licensed payment
              service. A cross-border payment is a recorded instruction; the money moves only when the gateway or the
              platform owner actually sends it.
            </p>
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
