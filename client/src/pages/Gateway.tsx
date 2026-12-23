import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Building2,
  CheckCircle2,
  CreditCard,
  Globe2,
  Landmark,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Wallet as WalletIcon,
} from "lucide-react";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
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
import { PAYOUT_CHANNELS, COUNTRIES, COUNTRY_BY_CODE, fmtGcc, fmtUsd } from "@shared/gcc";

const CHANNEL_ICON: Record<string, typeof Landmark> = {
  bank: Landmark,
  post_office: Building2,
  paytm: Smartphone,
  bhim: Smartphone,
  upi: Smartphone,
};

const STATUS_TONE: Record<string, "mint" | "gold" | "warn" | "muted"> = {
  succeeded: "mint",
  processing: "gold",
  created: "gold",
  failed: "warn",
  cancelled: "muted",
};

/**
 * §2.7 / §4.9 — deposits in and payouts out through the payment gateway.
 *
 * The page is honest about its own state: when no gateway key is configured it
 * says so at the top and disables both forms, rather than accepting an amount
 * and failing at the last step.
 */
export default function Gateway() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const status = trpc.gateway.status.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const destinations = trpc.gateway.destinations.useQuery();
  // §6.5 — the transfer fee is a policy value, so read it rather than hardcode it.
  const settings = trpc.ref.settings.useQuery();
  // Payout status auto-refresh: an in-flight payout settles on screen within 30s.
  const orders = trpc.gateway.orders.useQuery(undefined, { refetchInterval: 30_000 });

  const addDest = trpc.gateway.addDestination.useMutation({
    onSuccess: () => {
      utils.gateway.destinations.invalidate();
      setShowAdd(false);
      resetDest();
    },
  });
  const removeDest = trpc.gateway.removeDestination.useMutation({
    onSuccess: () => utils.gateway.destinations.invalidate(),
  });
  const setDefault = trpc.gateway.setDefaultDestination.useMutation({
    onSuccess: () => utils.gateway.destinations.invalidate(),
  });
  const startDeposit = trpc.gateway.startDeposit.useMutation();
  const startPayout = trpc.gateway.startPayout.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.wallet.ledger.invalidate();
      utils.gateway.orders.invalidate();
    },
  });
  const syncPayout = trpc.gateway.syncPayout.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      utils.gateway.orders.invalidate();
    },
  });

  const [tab, setTab] = useState<"deposit" | "payout">("deposit");
  const [depositGcc, setDepositGcc] = useState("100");
  const [payoutGcc, setPayoutGcc] = useState("");
  const [payoutDest, setPayoutDest] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [dLabel, setDLabel] = useState("");
  const [dChannel, setDChannel] = useState<string>("bank");
  const [dHolder, setDHolder] = useState("");
  const [dVpa, setDVpa] = useState("");
  const [dAccount, setDAccount] = useState("");
  const [dIfsc, setDIfsc] = useState("");
  const [dSwift, setDSwift] = useState("");
  const [dCountry, setDCountry] = useState("IN");
  const [dBank, setDBank] = useState("");

  const st = status.data;
  const balance = Number(overview.data?.wallet?.balance ?? 0);
  const rate = st?.gccInrRate ?? 0;
  const depositInr = useMemo(() => (Number(depositGcc) || 0) * rate, [depositGcc, rate]);
  const fee = Number(settings.data?.transferFee ?? 0);
  const payoutTotal = (Number(payoutGcc) || 0) + fee;
  const needsVpa = PAYOUT_CHANNELS.find((c) => c.value === dChannel)?.needs === "vpa";

  // The destination's country decides the money the user actually receives.
  const selectedDest = (destinations.data ?? []).find((d) => d.id === payoutDest);
  const destCountry = selectedDest?.countryCode ?? "IN";
  const destCurrency = COUNTRY_BY_CODE[destCountry]?.currency ?? "INR";
  const quote = trpc.gateway.quotePayout.useQuery(
    { gcc: Number(payoutGcc) || 0, countryCode: destCountry },
    { enabled: Boolean(payoutDest) && (Number(payoutGcc) || 0) > 0 },
  );
  const localAmount = quote.data?.amount ?? null;
  const localRate = quote.data?.rate ?? null;
  const localAutomatic = quote.data?.automatic ?? false;
  const canSubmitPayout = Boolean(
    selectedDest && Number(payoutGcc) > 0 && localAmount !== null && (st?.canPayout || !localAutomatic),
  );

  function resetDest() {
    setDLabel("");
    setDHolder("");
    setDVpa("");
    setDAccount("");
    setDIfsc("");
    setDSwift("");
    setDCountry("IN");
    setDBank("");
    setDChannel("bank");
  }

  async function onDeposit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await startDeposit.mutateAsync({ gccAmount: Number(depositGcc) });
      // The gateway's checkout is a hosted page. Hand the user to it; the
      // wallet is credited only when the gateway confirms the payment.
      if (res.checkout?.checkoutUrl) {
        window.location.href = res.checkout.checkoutUrl;
        return;
      }
      setNotice(
        res.builtIn
          ? `Built-in deposit order ${res.order.reference} opened for ${fmtGcc(res.order.amount)} GCC (₹${Number(
              res.order.gatewayAmount,
            ).toFixed(2)}). It is queued in GCC Built-in Settlement — your balance is credited once the administrator confirms receipt.`
          : `Deposit order ${res.order.reference} opened for ${fmtGcc(res.order.amount)} GCC (₹${Number(
              res.order.gatewayAmount,
            ).toFixed(2)}). Complete the payment at the gateway — your balance is credited only once it confirms.`,
      );
      utils.gateway.orders.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the deposit.");
    }
  }

  async function onPayout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!payoutDest) {
      setError("Choose a payout destination first.");
      return;
    }
    try {
      const res = await startPayout.mutateAsync({
        payoutAccountId: payoutDest,
        gccAmount: Number(payoutGcc),
      });
      setNotice(
        localAutomatic && st?.canPayout
          ? `Payout ${res.order.reference} sent to the gateway (${res.gatewayStatus}). The coins are held until it confirms — check the status below.`
          : `Payout ${res.order.reference} queued for bank settlement. Your coins are held until the administrator records completion — check the status below.`,
      );
      setPayoutGcc("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the payout.");
    }
  }

  async function onAddDest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await addDest.mutateAsync({
        label: dLabel,
        channel: dChannel as "bank" | "post_office" | "paytm" | "bhim" | "upi",
        holderName: dHolder,
        vpa: needsVpa ? dVpa : null,
        accountNumber: needsVpa ? null : dAccount,
        ifsc: needsVpa || dCountry !== "IN" ? null : dIfsc || null,
        swiftCode: needsVpa || dCountry === "IN" ? null : dSwift || null,
        countryCode: dCountry,
        bankName: needsVpa ? null : dBank || null,
        makeDefault: (destinations.data ?? []).length === 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that destination.");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Payments"
          title="Deposit & payout"
          description="Move money in and out through the payment gateway — bank accounts, post office accounts, Paytm, BHIM and UPI."
        />

        {st && !st.configured && (
          <div className="flex items-start gap-3 rounded-lg border border-mint/30 bg-mint/10 px-4 py-3.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
            <div className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-foreground/90">
              <p className="font-semibold text-mint">
                GCC Built-in Settlement Mode is active — no external gateway keys required.
              </p>
              <p className="mt-1 text-muted-foreground">
                Deposits, payouts, and cross-border transfers all work directly inside this app using the built-in
                settlement ledger. Orders stay queued until the administrator confirms or settles them from the Admin
                Console — nothing is credited or marked paid automatically without verification.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/deposit">
                    <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5" />
                    Deposit via Bank / UPI / Crypto
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/withdraw">
                    <ArrowUpFromLine className="mr-1.5 h-3.5 w-3.5" />
                    Withdraw &amp; advance
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href="/wallet/cross-border">
                    <Globe2 className="mr-1.5 h-3.5 w-3.5" />
                    Cross-border transfer
                  </Link>
                </Button>
              </div>
              {isAdmin && (
                <div className="mt-3 rounded-md border border-amber-500/20 bg-black/25 p-3 text-[12px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-amber-200">
                      Platform admin: add ONE provider's keys under AI Studio → Settings → Secrets (or runtime{" "}
                      <code className="rounded bg-black/30 px-1">.env</code>)
                    </p>
                    <Link
                      href="/admin/gateway"
                      className="inline-flex items-center gap-1 font-medium text-mint hover:underline"
                    >
                      Open Admin Payment gateway <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <p className="mt-1.5">
                    <span className="font-medium text-amber-200">Paytm:</span>{" "}
                    <code className="rounded bg-black/30 px-1">PAYTM_MID</code> ({st.paytm?.hasMid ? "set" : "missing"}),{" "}
                    <code className="rounded bg-black/30 px-1">PAYTM_MERCHANT_KEY</code> (
                    {st.paytm?.hasMerchantKey ? "set" : "missing"}) for deposits;{" "}
                    <code className="rounded bg-black/30 px-1">PAYTM_CLIENT_ID</code> (
                    {st.paytm?.hasClientId ? "set" : "missing"}),{" "}
                    <code className="rounded bg-black/30 px-1">PAYTM_CLIENT_SECRET</code> (
                    {st.paytm?.hasClientSecret ? "set" : "missing"}) for payouts.
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-amber-200">Razorpay:</span>{" "}
                    <code className="rounded bg-black/30 px-1">RAZORPAY_KEY_ID</code> (
                    {st.hasKeyId ? "set" : "missing"}),{" "}
                    <code className="rounded bg-black/30 px-1">RAZORPAY_KEY_SECRET</code> (
                    {st.hasKeySecret ? "set" : "missing"}),{" "}
                    <code className="rounded bg-black/30 px-1">RAZORPAY_X_ACCOUNT_NUMBER</code> (
                    {st.hasPayoutAccount ? "set" : "missing"}) for payouts.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {st?.configured && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-[12px] text-muted-foreground">
            <Badge tone={st.mode === "live" ? "mint" : "gold"}>{st.mode === "live" ? "Live keys" : "Test keys"}</Badge>
            <span>
              1 GCC = ₹{st.gccInrRate.toFixed(2)} (2.5 USD at ₹{st.usdInrRate}/USD)
            </span>
            <span className="text-border">·</span>
            <span>Deposits {st.canDeposit ? "enabled" : "off"}</span>
            <span className="text-border">·</span>
            <span>
              Payouts{" "}
              {st.canPayout
                ? "enabled"
                : st.provider === "paytm"
                  ? "need PAYTM_CLIENT_ID + PAYTM_CLIENT_SECRET"
                  : "need RAZORPAY_X_ACCOUNT_NUMBER"}
            </span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <Stat label="Wallet balance" value={`${fmtGcc(balance)} GCC`} tone="mint" hint={fmtUsd(balance)} />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Destinations"
              value={String((destinations.data ?? []).length)}
              hint="Bank, post office, Paytm, BHIM, UPI"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Gateway orders"
              value={String((orders.data ?? []).length)}
              hint="Deposits and payouts"
            />
          </Panel>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-mint">
            {notice}
          </p>
        )}

        <Panel>
          <div className="flex gap-1 border-b border-border px-3 py-2">
            <TabButton active={tab === "deposit"} onClick={() => setTab("deposit")} icon={ArrowDownToLine}>
              Deposit
            </TabButton>
            <TabButton active={tab === "payout"} onClick={() => setTab("payout")} icon={ArrowUpFromLine}>
              Withdraw / payout
            </TabButton>
          </div>

          {tab === "deposit" ? (
            <PanelBody className="space-y-4">
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                {st?.canDeposit
                  ? "Pay through the gateway and the coins land in your wallet once it confirms the payment. The rate is fixed at 1 GCC = 2.5 USD, priced into the gateway's currency."
                  : "Open a built-in deposit order right here with no external gateway keys needed. The administrator verifies receipt and credits your wallet from Admin → Payment gateway. Rate is fixed at 1 GCC = 2.5 USD."}
              </p>
              <form onSubmit={onDeposit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Amount in GCC</Label>
                    <Input
                      type="number"
                      min={st?.canDeposit ? "1" : "0.001"}
                      step="any"
                      value={depositGcc}
                      onChange={(e) => setDepositGcc(e.target.value)}
                      disabled={!(rate > 0)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">You pay</Label>
                    <div className="flex h-9 items-center rounded-md border border-border bg-secondary/50 px-3 text-[13px] text-foreground">
                      ₹{depositInr.toFixed(2)}
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        ≈ {fmtUsd(Number(depositGcc) || 0)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={startDeposit.isPending || !(rate > 0)}>
                    <CreditCard className="h-4 w-4" />
                    {startDeposit.isPending
                      ? "Opening…"
                      : st?.canDeposit
                        ? "Pay with the gateway"
                        : "Open built-in deposit order"}
                  </Button>
                  {/* A ₹1.00 order is the smallest deposit accepted — the smoke test. */}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={startDeposit.isPending || !(rate > 0)}
                    onClick={() => setDepositGcc((1 / rate).toFixed(4))}
                  >
                    Test ₹1 deposit
                  </Button>
                  {!st?.canDeposit && (
                    <Button asChild type="button" variant="outline">
                      <Link href="/wallet/deposit">
                        <ArrowDownToLine className="h-4 w-4" />
                        Deposit via Bank / UPI / Crypto
                      </Link>
                    </Button>
                  )}
                </div>
              </form>
            </PanelBody>
          ) : (
            <PanelBody className="space-y-4">
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                Withdraw to a destination you have registered. The coins are held while the gateway moves the money;
                if it refuses, they come straight back to your balance.
              </p>

              {(destinations.data ?? []).length === 0 ? (
                <EmptyState
                  icon={<Landmark className="h-5 w-5" />}
                  title="No payout destination yet"
                  body="Register a bank account, post office account, Paytm wallet, BHIM address or UPI ID to withdraw to."
                  action={
                    <Button size="sm" onClick={() => setShowAdd(true)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add a destination
                    </Button>
                  }
                />
              ) : (
                <form onSubmit={onPayout} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-[12px]">Send to</Label>
                    <div className="space-y-1.5">
                      {(destinations.data ?? []).map((d) => {
                        const Icon = CHANNEL_ICON[d.channel] ?? Landmark;
                        return (
                          <label
                            key={d.id}
                            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                              payoutDest === d.id
                                ? "border-mint/40 bg-primary/10"
                                : "border-border bg-card hover:bg-secondary/50"
                            }`}
                          >
                            <input
                              type="radio"
                              name="dest"
                              className="accent-emerald-500"
                              checked={payoutDest === d.id}
                              onChange={() => setPayoutDest(d.id)}
                            />
                            <Icon className="h-4 w-4 shrink-0 text-mint" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12.5px] font-medium text-foreground">{d.label}</p>
                              <p className="num truncate text-[11px] text-muted-foreground">
                                {d.vpa ?? d.accountNumber} · {d.holderName}
                              </p>
                              <p className="truncate text-[10.5px] text-muted-foreground">
                                {COUNTRY_BY_CODE[d.countryCode]?.name ?? d.countryCode} ·{" "}
                                {COUNTRY_BY_CODE[d.countryCode]?.currency ?? "INR"}
                              </p>
                            </div>
                            {d.isDefault && <Badge tone="mint">default</Badge>}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Amount in GCC</Label>
                      <Input
                        type="number"
                        min="1"
                        step="0.01"
                        value={payoutGcc}
                        onChange={(e) => setPayoutGcc(e.target.value)}
                        placeholder={balance > 0 ? `up to ${fmtGcc(balance)}` : "0.00"}
                        disabled={!selectedDest}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">The gateway pays</Label>
                      <div className="flex h-9 items-center rounded-md border border-border bg-secondary/50 px-3 text-[13px] text-foreground">
                        {localAmount === null ? (
                          <span className="text-[12px] text-muted-foreground">
                            {payoutDest ? `No ${destCurrency} rate set` : "Choose a destination"}
                          </span>
                        ) : (
                          <>
                            {destCurrency} {localAmount.toFixed(2)}
                            <span className="ml-2 text-[11px] text-muted-foreground">
                              @ {localRate?.toFixed(2)}/{destCurrency} per GCC
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* §6.5 — the fee is shown on its own line, before confirming. */}
                  <dl className="space-y-1.5 rounded-lg border border-border bg-secondary/30 px-3.5 py-3 text-[12.5px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">Amount</dt>
                      <dd className="num text-foreground">{fmtGcc(Number(payoutGcc) || 0)} GCC</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">
                        Gateway fee <span className="text-[11px]">(§6.5, to the admin deduction account)</span>
                      </dt>
                      <dd className="num text-gold-soft">{fmtGcc(fee)} GCC</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5">
                      <dt className="font-medium text-foreground">Total debited from your wallet</dt>
                      <dd className="num font-semibold text-foreground">{fmtGcc(payoutTotal)} GCC</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">You receive</dt>
                      <dd className="num text-mint">
                        {localAmount === null
                          ? `— ${destCurrency}`
                          : `${destCurrency} ${localAmount.toFixed(2)}`}
                      </dd>
                    </div>
                  </dl>

                  {payoutDest && localAmount === null && (
                    <p className="text-[12px] text-amber-300">
                      No exchange rate is set for {destCurrency}, so this payout cannot be priced yet. The platform
                      owner sets rates under Admin → Exchange rates.
                    </p>
                  )}

                  {payoutDest && localAmount !== null && !localAutomatic && (
                    <p className="text-[12px] leading-relaxed text-amber-300">
                      Automated aggregator payouts are not active for {destCurrency} — this payout is converted and
                      queued for bank settlement from the Admin Console. Your coins are held until settlement is
                      recorded; nothing is marked paid on its own.
                    </p>
                  )}

                  {payoutTotal > balance && (
                    <p className="text-[12px] text-amber-300">
                      That is more than your balance of {fmtGcc(balance)} GCC once the fee is added.
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={!canSubmitPayout || startPayout.isPending}>
                      <ArrowUpFromLine className="h-4 w-4" />
                      {startPayout.isPending
                        ? "Sending…"
                        : selectedDest && !localAutomatic
                          ? "Queue bank-settled payout"
                          : "Withdraw through the gateway"}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setShowAdd((v) => !v)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add destination
                    </Button>
                    {!st?.canPayout && (
                      <Button asChild type="button" variant="outline">
                        <Link href="/wallet/withdraw">
                          Withdraw via Bank / UPI / Card
                        </Link>
                      </Button>
                    )}
                  </div>
                </form>
              )}

              {showAdd && (
                <form onSubmit={onAddDest} className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                  <p className="text-[12.5px] font-semibold text-foreground">New payout destination</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Label</Label>
                      <Input value={dLabel} onChange={(e) => setDLabel(e.target.value)} placeholder="My salary account" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Rail</Label>
                      <select
                        value={dChannel}
                        onChange={(e) => setDChannel(e.target.value)}
                        className="h-9 w-full rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                      >
                        {PAYOUT_CHANNELS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Country of the account</Label>
                      <select
                        value={dCountry}
                        onChange={(e) => setDCountry(e.target.value)}
                        className="h-9 w-full rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} — {c.currency}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        The payout is made in this country's money.
                      </p>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-[12px]">Account holder name</Label>
                      <Input value={dHolder} onChange={(e) => setDHolder(e.target.value)} placeholder="As printed on the account" />
                    </div>
                    {needsVpa ? (
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="text-[12px]">UPI / wallet address</Label>
                        <Input value={dVpa} onChange={(e) => setDVpa(e.target.value)} placeholder="name@paytm" />
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <Label className="text-[12px]">Account number</Label>
                          <Input value={dAccount} onChange={(e) => setDAccount(e.target.value)} placeholder="6–20 digits" />
                        </div>
                        {dCountry === "IN" ? (
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">IFSC</Label>
                            <Input value={dIfsc} onChange={(e) => setDIfsc(e.target.value)} placeholder="SBIN0001234" />
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <Label className="text-[12px]">SWIFT / BIC</Label>
                            <Input value={dSwift} onChange={(e) => setDSwift(e.target.value)} placeholder="SBININBB123" />
                          </div>
                        )}
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-[12px]">Bank / post office name</Label>
                          <Input value={dBank} onChange={(e) => setDBank(e.target.value)} placeholder="State Bank of India" />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={addDest.isPending}>
                      {addDest.isPending ? "Saving…" : "Save destination"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setShowAdd(false)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </PanelBody>
          )}
        </Panel>

        {(destinations.data ?? []).length > 0 && (
          <Panel>
            <PanelHeader title="Your payout destinations" subtitle="Where your coins can be sent." />
            <ul className="divide-y divide-border">
              {(destinations.data ?? []).map((d) => {
                const Icon = CHANNEL_ICON[d.channel] ?? Landmark;
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <Icon className="h-4 w-4 shrink-0 text-mint" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-foreground">{d.label}</p>
                      <p className="num truncate text-[11px] text-muted-foreground">
                        {d.vpa ?? d.accountNumber}
                        {d.ifsc ? ` · ${d.ifsc}` : ""}
                        {d.swiftCode ? ` · ${d.swiftCode}` : ""} · {d.holderName}
                      </p>
                      <p className="truncate text-[10.5px] text-muted-foreground">
                        {COUNTRY_BY_CODE[d.countryCode]?.name ?? d.countryCode} ·{" "}
                        {COUNTRY_BY_CODE[d.countryCode]?.currency ?? "INR"}
                      </p>
                    </div>
                    {d.isDefault ? (
                      <Badge tone="mint">default</Badge>
                    ) : (
                      <button
                        onClick={() => setDefault.mutate({ id: d.id })}
                        className="text-[11.5px] text-muted-foreground hover:text-foreground"
                      >
                        Make default
                      </button>
                    )}
                    <button
                      onClick={() => removeDest.mutate({ id: d.id })}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive-foreground"
                      aria-label="Remove destination"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Gateway orders"
            subtitle="Every deposit and payout, with the gateway's own status."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  utils.gateway.orders.invalidate();
                  utils.wallet.overview.invalidate();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            }
          />
          {orders.isLoading ? (
            <Loading />
          ) : (orders.data ?? []).length === 0 ? (
            <EmptyState
              icon={<WalletIcon className="h-5 w-5" />}
              title="No gateway orders yet"
              body="A deposit or a payout you start appears here with its reference and the gateway's status."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Reference</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Rail</th>
                    <th className="px-3 py-2.5 text-right font-medium">GCC</th>
                    <th className="px-3 py-2.5 text-right font-medium">Gateway</th>
                    <th className="px-5 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(orders.data ?? []).map((o) => (
                    <tr key={o.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="num whitespace-nowrap px-5 py-2.5 text-muted-foreground">{o.reference}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge tone={o.direction === "deposit" ? "mint" : "gold"}>
                          {o.direction === "deposit" ? "Deposit" : "Payout"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{o.method}</td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right font-semibold text-foreground">
                        {fmtGcc(o.amount)}
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                        {o.payoutCurrency && o.payoutCurrency !== "INR"
                          ? `${o.payoutCurrency} ${Number(o.gatewayAmount).toFixed(2)}`
                          : `₹${Number(o.gatewayAmount).toFixed(2)}`}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Badge tone={STATUS_TONE[o.status] ?? "muted"}>{o.status}</Badge>
                          {o.direction === "payout" &&
                            (o.status === "processing" || o.status === "created") &&
                            o.provider !== "internal" &&
                            o.gatewayRef && (
                              <button
                                onClick={() => syncPayout.mutate({ reference: o.reference })}
                                className="text-[11px] text-mint hover:underline"
                              >
                                Check
                              </button>
                            )}
                        </div>
                        {o.failureReason && (
                          <p className="mt-0.5 max-w-[220px] truncate text-[10.5px] text-amber-300">
                            {o.failureReason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <LiveWorldRails compact />

        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          <CheckCircle2 className="mr-1 inline h-3 w-3 text-mint" />
          A deposit is credited only after the gateway confirms the payment, and a payout is final only after it
          reports the money as sent. If a payout fails, the held coins return to your balance automatically.
        </p>
      </div>
    </AppShell>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Landmark;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
        active ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}
