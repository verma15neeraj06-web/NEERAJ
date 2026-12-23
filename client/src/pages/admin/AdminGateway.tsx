import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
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
import { fmtCompact, fmtGcc } from "@shared/gcc";
import { refundCountdownLabel, refundDueInMs } from "@shared/crossborder-refund";

const STATUS_TONE: Record<string, "mint" | "gold" | "warn" | "muted"> = {
  succeeded: "mint",
  processing: "gold",
  created: "gold",
  failed: "warn",
  cancelled: "muted",
};

/**
 * The gateway console: what the payment provider has moved, what is still in
 * flight, and the exact keys the platform owner still has to add. It never
 * claims a payment succeeded — every figure comes from a settled order.
 */
export default function AdminGateway() {
  const utils = trpc.useUtils();
  const status = trpc.gatewayAdmin.status.useQuery();
  const summary = trpc.gatewayAdmin.summary.useQuery(undefined, { refetchInterval: 30_000 });
  // §payout status: re-poll the gateway every 30s so an in-flight payout settles
  // on screen without the admin having to press anything.
  const orders = trpc.gatewayAdmin.orders.useQuery({}, { refetchInterval: 30_000 });
  const sync = trpc.gatewayAdmin.syncPayout.useMutation({
    onSuccess: () => {
      utils.gatewayAdmin.orders.invalidate();
      utils.gatewayAdmin.summary.invalidate();
    },
  });

  // The webhook audit trail: the last callbacks the gateway actually sent, and
  // the console's own signed test. Both read the same table, so a test appears
  // in the list exactly like a real callback does.
  const hooks = trpc.gatewayAdmin.webhookEvents.useQuery({ limit: 10 }, { refetchInterval: 30_000 });
  const sendTest = trpc.gatewayAdmin.sendTestWebhook.useMutation({
    onSuccess: (res) => {
      utils.gatewayAdmin.webhookEvents.invalidate();
      setHookNote(res.note);
    },
    onError: (e) => setHookNote(e.message),
  });
  const [hookNote, setHookNote] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [filter, setFilter] = useState<"all" | "deposit" | "payout">("all");
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);

  // Exchange rates — the admin sets them; the app never invents one.
  const fxRates = trpc.gatewayAdmin.fxRates.useQuery();
  const setFx = trpc.gatewayAdmin.setFxRate.useMutation({
    onSuccess: () => {
      utils.gatewayAdmin.fxRates.invalidate();
      setFxNote(null);
      setFxCurrency("");
      setFxPerUsd("");
    },
  });
  const delFx = trpc.gatewayAdmin.deleteFxRate.useMutation({
    onSuccess: () => utils.gatewayAdmin.fxRates.invalidate(),
  });
  // The live feed: whether it is on, how fresh it is, and the two actions.
  const fxFeed = trpc.gatewayAdmin.fxFeed.useQuery();
  const setSource = trpc.gatewayAdmin.setFxRateSource.useMutation({
    onSuccess: () => {
      utils.gatewayAdmin.fxFeed.invalidate();
      utils.gatewayAdmin.fxRates.invalidate();
    },
  });
  const refreshFx = trpc.gatewayAdmin.refreshFxRates.useMutation({
    onSuccess: (res) => {
      utils.gatewayAdmin.fxFeed.invalidate();
      utils.gatewayAdmin.fxRates.invalidate();
      setFxNote(`Pulled ${res.updated} live rates from ${res.provider}.`);
    },
  });
  const settleManual = trpc.gatewayAdmin.settleManualPayout.useMutation({
    onSuccess: () => {
      utils.gatewayAdmin.orders.invalidate();
      utils.gatewayAdmin.summary.invalidate();
      setSettleRef(null);
      setSettleBankRef("");
    },
  });
  const settleDeposit = trpc.gatewayAdmin.settleDeposit.useMutation({
    onSuccess: () => {
      utils.gatewayAdmin.orders.invalidate();
      utils.gatewayAdmin.summary.invalidate();
      setSettleRef(null);
      setSettleBankRef("");
    },
  });
  // Cross-border payments: a non-INR one is converted and held until the admin
  // records the bank reference that actually released it.
  const xbRows = trpc.crossBorderAdmin.list.useQuery(undefined, { refetchInterval: 30_000 });
  const xbRefunded = trpc.crossBorderAdmin.autoRefunded.useQuery(undefined, { refetchInterval: 30_000 });
  const xbSettle = trpc.crossBorderAdmin.settle.useMutation({
    onSuccess: () => {
      utils.crossBorderAdmin.list.invalidate();
      setXbRef(null);
      setXbBankRef("");
    },
  });
  const [xbRef, setXbRef] = useState<string | null>(null);
  const [xbBankRef, setXbBankRef] = useState("");

  // A ticking clock, so the refund countdown on a pending cross-border payment
  // counts down while the console is open instead of freezing on load.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Cross-border daily ceilings: one per rail, plus one account-wide ceiling
  // across every rail. Both are set here; the send enforces both.
  const xbLimits = trpc.crossBorderAdmin.limits.useQuery();
  const setRailLimit = trpc.crossBorderAdmin.setLimit.useMutation({
    onSuccess: () => {
      utils.crossBorderAdmin.limits.invalidate();
      setLimitNote("Rail limit saved.");
    },
  });
  const setAccountCap = trpc.crossBorderAdmin.setAccountCap.useMutation({
    onSuccess: () => {
      utils.crossBorderAdmin.limits.invalidate();
      setLimitNote("Account-wide limit saved.");
    },
  });
  const [railDraft, setRailDraft] = useState<Record<string, string>>({});
  const [capDraft, setCapDraft] = useState<string>("");
  const [limitNote, setLimitNote] = useState<string | null>(null);
  const [fxCurrency, setFxCurrency] = useState("");
  const [fxPerUsd, setFxPerUsd] = useState("");
  const [fxNote, setFxNote] = useState<string | null>(null);
  const [settleRef, setSettleRef] = useState<string | null>(null);
  const [settleBankRef, setSettleBankRef] = useState("");

  const st = status.data;
  const rows = (orders.data ?? []).filter((o) => filter === "all" || o.direction === filter);
  const webhookPostUrl =
    typeof window !== "undefined" ? `${window.location.origin}/trpc/gateway.webhookPost` : "/trpc/gateway.webhookPost";
  const webhookStatusUrl =
    typeof window !== "undefined" ? `${window.location.origin}/trpc/gateway.webhook` : "/trpc/gateway.webhook";

  function copyWebhookUrl() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(webhookPostUrl).then(() => {
        setCopiedWebhook(true);
        setTimeout(() => setCopiedWebhook(false), 2000);
      });
    }
  }

  /**
   * Pulls the whole book as CSV and hands it to the browser as a download. The
   * file is built from the server's text, so what lands on disk is exactly what
   * the query returned — no re-serialising in the client.
   */
  async function onExport() {
    setError(null);
    setExportNote(null);
    setExporting(true);
    try {
      const res = await utils.client.gatewayAdmin.exportCsv.query(
        filter === "all" ? {} : { direction: filter },
      );
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const name = `gcc-gateway-orders-${filter}-${stamp}.csv`;
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoke on the next tick: Safari cancels the download if the URL dies first.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportNote(
        res.truncated
          ? `Downloaded ${res.rows.toLocaleString("en-US")} rows — the export stops at ${res.limit.toLocaleString("en-US")}. Narrow it to a direction to get the rest.`
          : `Downloaded ${res.rows.toLocaleString("en-US")} ${res.rows === 1 ? "order" : "orders"} as ${name}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the CSV export.");
    } finally {
      setExporting(false);
    }
  }

  async function onSync(reference: string) {
    setError(null);
    try {
      await sync.mutateAsync({ reference });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not re-poll that payout.");
    }
  }

  async function onSetFx(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFxNote(null);
    try {
      const res = await setFx.mutateAsync({
        currency: fxCurrency.trim().toUpperCase(),
        perUsd: Number(fxPerUsd),
      });
      setFxNote(`Saved ${res.currency} at ${res.perUsd} per USD — 1 GCC = ${(2.5 * res.perUsd).toFixed(2)} ${res.currency}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that rate.");
    }
  }

  async function onSettle(reference: string, failed: boolean) {
    setError(null);
    try {
      await settleManual.mutateAsync({
        reference,
        bankReference: settleBankRef || undefined,
        failed,
        reason: failed ? "The admin could not complete the local transfer." : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not settle that payout.");
    }
  }

  async function onSettleDeposit(reference: string, failed: boolean) {
    setError(null);
    try {
      await settleDeposit.mutateAsync({
        reference,
        bankReference: settleBankRef || undefined,
        failed,
        reason: failed ? "Rejected in GCC Built-in Settlement Desk." : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not settle that deposit.");
    }
  }

  async function onXbSettle(transferId: string, failed: boolean) {
    setError(null);
    try {
      await xbSettle.mutateAsync({
        transferId,
        bankReference: xbBankRef || undefined,
        failed,
        reason: failed ? "The admin could not complete the local transfer." : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not settle that cross-border payment.");
    }
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Payments"
          title="Payment gateway"
          description="Deposits in and payouts out through the aggregator — bank, post office, Paytm, BHIM and UPI."
        />

        {st && !st.configured && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-amber-100/90">
              <p className="font-semibold text-amber-200">
                Running in GCC Built-in Settlement Mode — no external gateway keys required.
              </p>
              <p className="mt-1">
                Deposits, payouts, cross-border transfers, and all 137 world payment rails work directly inside this app
                with Admin Console settlement (confirm &amp; credit deposits, mark payouts paid, or reject/refund).
                External Paytm or Razorpay keys are optional—only add ONE provider's keys in{" "}
                <span className="font-medium">AI Studio → Settings → Secrets</span> if you later want automated
                third-party checkout:
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-amber-500/20 bg-black/20 p-3">
                  <p className="font-medium text-amber-200">Option A · Paytm</p>
                  <ul className="mt-1.5 space-y-1 text-[12px]">
                    <li>
                      <code className="rounded bg-black/30 px-1">PAYTM_MID</code> —{" "}
                      <span className={st.paytm?.hasMid ? "text-mint" : "text-amber-300"}>
                        {st.paytm?.hasMid ? "set" : "missing"}
                      </span>
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">PAYTM_MERCHANT_KEY</code> —{" "}
                      <span className={st.paytm?.hasMerchantKey ? "text-mint" : "text-amber-300"}>
                        {st.paytm?.hasMerchantKey ? "set" : "missing"}
                      </span>{" "}
                      (deposits)
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">PAYTM_CLIENT_ID</code> —{" "}
                      <span className={st.paytm?.hasClientId ? "text-mint" : "text-amber-300"}>
                        {st.paytm?.hasClientId ? "set" : "missing"}
                      </span>{" "}
                      (payouts)
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">PAYTM_CLIENT_SECRET</code> —{" "}
                      <span className={st.paytm?.hasClientSecret ? "text-mint" : "text-amber-300"}>
                        {st.paytm?.hasClientSecret ? "set" : "missing"}
                      </span>{" "}
                      (payouts)
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">PAYTM_ENVIRONMENT</code> —{" "}
                      <span>{st.paytm?.isLive ? "production (live)" : "staging (test)"}</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-md border border-amber-500/20 bg-black/20 p-3">
                  <p className="font-medium text-amber-200">Option B · Razorpay</p>
                  <ul className="mt-1.5 space-y-1 text-[12px]">
                    <li>
                      <code className="rounded bg-black/30 px-1">RAZORPAY_KEY_ID</code> —{" "}
                      <span className={st.hasKeyId ? "text-mint" : "text-amber-300"}>
                        {st.hasKeyId ? "set" : "missing"}
                      </span>
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">RAZORPAY_KEY_SECRET</code> —{" "}
                      <span className={st.hasKeySecret ? "text-mint" : "text-amber-300"}>
                        {st.hasKeySecret ? "set" : "missing"}
                      </span>
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">RAZORPAY_X_ACCOUNT_NUMBER</code> —{" "}
                      <span className={st.hasPayoutAccount ? "text-mint" : "text-amber-300"}>
                        {st.hasPayoutAccount ? "set" : "missing"}
                      </span>{" "}
                      (payouts only)
                    </li>
                    <li>
                      <code className="rounded bg-black/30 px-1">RAZORPAY_WEBHOOK_SECRET</code> —{" "}
                      <span className={st.hasWebhookSecret ? "text-mint" : "text-amber-300"}>
                        {st.hasWebhookSecret ? "set" : "missing"}
                      </span>{" "}
                      (optional)
                    </li>
                  </ul>
                </div>
              </div>
              <div className="mt-3 rounded-md border border-amber-500/20 bg-black/20 p-3">
                <p className="text-[12px]">
                  Webhook URL for Razorpay dashboard (Settings → Webhooks, subscribed to{" "}
                  <code className="rounded bg-black/30 px-1">payment.captured</code> &amp;{" "}
                  <code className="rounded bg-black/30 px-1">payout.processed</code>):
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code className="num break-all select-all rounded bg-black/40 px-2 py-1 text-[11.5px]">
                    {webhookPostUrl}
                  </code>
                  <Button size="sm" variant="outline" type="button" onClick={copyWebhookUrl} className="h-7 px-2.5 text-[11px]">
                    {copiedWebhook ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
                    {copiedWebhook ? "Copied" : "Copy URL"}
                  </Button>
                  <a
                    href={webhookStatusUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-amber-200 underline hover:text-white"
                  >
                    Check GET status <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {st?.configured && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-[12px] text-muted-foreground">
            <Badge tone={st.mode === "live" ? "mint" : "gold"}>
              {st.provider === "paytm" ? "Paytm" : "Razorpay"} · {st.mode === "live" ? "Live" : "Test"}
            </Badge>
            <span>1 GCC = ₹{st.gccInrRate.toFixed(2)}</span>
            <span className="text-border">·</span>
            <span>Deposits {st.canDeposit ? "on" : "off"}</span>
            <span className="text-border">·</span>
            <span>Payouts {st.canPayout ? "on" : "off"}</span>
            <span className="text-border">·</span>
            <span>Webhook {st.hasWebhookSecret ? "configured" : "not configured"}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Panel className="px-5 py-4">
            <Stat
              label="Deposits settled"
              value={`${fmtCompact(summary.data?.deposits ?? 0)} GCC`}
              tone="mint"
              hint="Money in, confirmed by the gateway"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Payouts settled"
              value={`${fmtCompact(summary.data?.payouts ?? 0)} GCC`}
              tone="gold"
              hint="Money out, confirmed by the gateway"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="In flight"
              value={`${fmtCompact(summary.data?.inFlight ?? 0)} GCC`}
              hint="Opened or processing"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Failed"
              value={`${fmtCompact(summary.data?.failed ?? 0)} GCC`}
              hint="Refused — coins returned"
            />
          </Panel>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {exportNote && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">
            {exportNote}
          </p>
        )}

        <Panel>
          <PanelHeader
            title="Webhook callbacks"
            subtitle="The last callbacks the gateway sent to this app, newest first. A refused row means the signature did not match — check that the secret in the gateway's dashboard is the same one set here."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setHookNote(null);
                  sendTest.mutate();
                }}
                disabled={sendTest.isPending}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {sendTest.isPending ? "Sending\u2026" : "Send test webhook"}
              </Button>
            }
          />
          <PanelBody>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-[11.5px] text-muted-foreground">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">POST endpoint:</span>
                <code className="num break-all select-all text-foreground/90">{webhookPostUrl}</code>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" type="button" onClick={copyWebhookUrl} className="h-7 px-2 text-[11px]">
                  {copiedWebhook ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
                  {copiedWebhook ? "Copied" : "Copy"}
                </Button>
                <a
                  href={webhookStatusUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-mint hover:underline"
                >
                  GET status <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            {hookNote && (
              <p className="mb-3 rounded-lg border border-border bg-secondary/60 px-3 py-2 text-[12.5px] leading-relaxed text-foreground/90">
                {hookNote}
              </p>
            )}
            {hooks.isLoading ? (
              <Loading />
            ) : !hooks.data?.last ? (
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No callback has arrived yet"
                body="Nothing has ever been posted to the webhook. Send a signed test with the button above to prove the endpoint and the secret work, or wait for the gateway's first real callback."
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2.5 text-[12.5px]">
                  <span className="text-muted-foreground">Last callback</span>
                  <span className="num text-foreground">
                    {new Date(hooks.data.last.createdAt).toLocaleString()}
                  </span>
                  <span className="text-border">\u00b7</span>
                  <span className="num text-foreground/90">{hooks.data.last.event ?? "(no event name)"}</span>
                  <span className="text-border">\u00b7</span>
                  <Badge
                    tone={
                      hooks.data.last.outcome === "settled"
                        ? "mint"
                        : hooks.data.last.outcome === "ignored"
                          ? "gold"
                          : "warn"
                    }
                  >
                    {hooks.data.last.outcome}
                  </Badge>
                  {hooks.data.last.isTest && <Badge tone="muted">test</Badge>}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left">
                    <thead>
                      <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Received</th>
                        <th className="px-3 py-2 font-medium">Event</th>
                        <th className="px-3 py-2 font-medium">Outcome</th>
                        <th className="px-3 py-2 font-medium">Order</th>
                        <th className="px-3 py-2 text-right font-medium">GCC</th>
                        <th className="px-3 py-2 font-medium">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {hooks.data.events.map((h) => (
                        <tr key={h.id} className="text-[12px] hover:bg-secondary/40">
                          <td className="num whitespace-nowrap px-3 py-2 text-muted-foreground">
                            {new Date(h.createdAt).toLocaleString()}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2 text-foreground/90">
                            {h.event ?? "\u2014"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <Badge
                              tone={
                                h.outcome === "settled" ? "mint" : h.outcome === "ignored" ? "gold" : "warn"
                              }
                            >
                              {h.outcome}
                            </Badge>
                            {h.isTest && <span className="ml-1 text-[10.5px] text-muted-foreground">test</span>}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2 text-muted-foreground">
                            {h.reference ?? "\u2014"}
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2 text-right text-foreground/90">
                            {Number(h.amount) > 0 ? fmtGcc(h.amount) : "\u2014"}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{h.detail ?? "\u2014"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Gateway orders"
            subtitle="Every deposit and payout across all accounts. Refreshes every 30 seconds. Export CSV downloads the whole book, not just this page."
            action={
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  {(["all", "deposit", "payout"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] font-medium capitalize transition-colors ${
                        filter === f
                          ? "border-mint/40 bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="outline" onClick={onExport} disabled={exporting}>
                  <Download className="h-3.5 w-3.5" />
                  {exporting ? "Building\u2026" : "Export CSV"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    utils.gatewayAdmin.orders.invalidate();
                    utils.gatewayAdmin.summary.invalidate();
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </Button>
              </div>
            }
          />
          {orders.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="h-5 w-5" />}
              title="No gateway orders yet"
              body="A deposit or payout a consumer starts appears here with its reference, the rail and the gateway's status."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Reference</th>
                    <th className="px-3 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Rail</th>
                    <th className="px-3 py-2.5 text-right font-medium">GCC</th>
                    <th className="px-3 py-2.5 text-right font-medium">Gateway</th>
                    <th className="px-5 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((o) => (
                    <tr key={o.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="num whitespace-nowrap px-5 py-2.5 text-muted-foreground">{o.reference}</td>
                      <td className="px-3 py-2.5">
                        <p className="truncate text-foreground/90">{o.fullName ?? "—"}</p>
                        <p className="num truncate text-[10.5px] text-muted-foreground">{o.walletId}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge tone={o.direction === "deposit" ? "mint" : "gold"}>
                          {o.direction === "deposit" ? (
                            <span className="flex items-center gap-1">
                              <ArrowDownToLine className="h-3 w-3" /> Deposit
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <ArrowUpFromLine className="h-3 w-3" /> Payout
                            </span>
                          )}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                        {o.method}
                        {o.provider === "internal" && (
                          <span className="ml-1.5 text-[10.5px] text-mint">built-in</span>
                        )}
                        {o.payoutCurrency && o.payoutCurrency !== "INR" && (
                          <span className="ml-1 text-[10.5px] text-gold-soft">{o.payoutCurrency}</span>
                        )}
                      </td>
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
                          {o.direction === "deposit" &&
                            (o.status === "created" || o.status === "processing") &&
                            (o.provider === "internal" || !o.gatewayRef) && (
                              <button
                                onClick={() => setSettleRef(settleRef === o.reference ? null : o.reference)}
                                className="text-[11px] text-mint hover:underline"
                              >
                                Settle
                              </button>
                            )}
                          {o.direction === "payout" && (o.status === "processing" || o.status === "created") && (
                            <>
                              {o.provider === "internal" ||
                              !o.gatewayRef ||
                              (o.payoutCurrency && o.payoutCurrency !== "INR") ? (
                                <button
                                  onClick={() => setSettleRef(settleRef === o.reference ? null : o.reference)}
                                  className="text-[11px] text-gold-soft hover:underline"
                                >
                                  Settle
                                </button>
                              ) : (
                                <button
                                  onClick={() => onSync(o.reference)}
                                  className="text-[11px] text-mint hover:underline"
                                >
                                  Re-poll
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        {settleRef === o.reference && (
                          <div className="mt-1.5 flex items-center justify-end gap-1.5">
                            <input
                              value={settleBankRef}
                              onChange={(e) => setSettleBankRef(e.target.value)}
                              placeholder={o.direction === "deposit" ? "UTR / receipt ref" : "Bank reference"}
                              className="h-7 w-32 rounded border border-border bg-card px-2 text-[11px] text-foreground"
                            />
                            {o.direction === "deposit" ? (
                              <>
                                <button
                                  onClick={() => onSettleDeposit(o.reference, false)}
                                  disabled={settleDeposit.isPending}
                                  className="rounded bg-mint/20 px-2 py-1 text-[11px] text-mint hover:bg-mint/30"
                                >
                                  Confirm &amp; credit
                                </button>
                                <button
                                  onClick={() => onSettleDeposit(o.reference, true)}
                                  disabled={settleDeposit.isPending}
                                  className="rounded bg-destructive/20 px-2 py-1 text-[11px] text-destructive-foreground hover:bg-destructive/30"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => onSettle(o.reference, false)}
                                  disabled={settleManual.isPending}
                                  className="rounded bg-mint/20 px-2 py-1 text-[11px] text-mint hover:bg-mint/30"
                                >
                                  Mark paid
                                </button>
                                <button
                                  onClick={() => onSettle(o.reference, true)}
                                  disabled={settleManual.isPending}
                                  className="rounded bg-destructive/20 px-2 py-1 text-[11px] text-destructive-foreground hover:bg-destructive/30"
                                >
                                  Fail
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {o.failureReason && (
                          <p className="mt-0.5 max-w-[200px] truncate text-[10.5px] text-amber-300">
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

        <Panel>
          <PanelHeader
            title="Cross-border payments"
            subtitle="Payments that leave the coin system. An INR destination is paid by the gateway; any other currency is converted and held until you record the bank reference that released it."
          />
          {xbRows.isLoading ? (
            <Loading />
          ) : (xbRows.data ?? []).length === 0 ? (
            <EmptyState
              icon={<CreditCard className="h-5 w-5" />}
              title="No cross-border payments yet"
              body="A consumer's cross-border payment appears here with its rail, the destination country, the local amount and whether it is waiting for you to settle it."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">Rail</th>
                    <th className="px-3 py-2.5 font-medium">Destination</th>
                    <th className="px-3 py-2.5 text-right font-medium">GCC</th>
                    <th className="px-3 py-2.5 text-right font-medium">Recipient gets</th>
                    <th className="px-5 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(xbRows.data ?? []).map((t) => (
                    <tr key={t.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-5 py-2.5">
                        <p className="truncate text-foreground/90">{t.fullName ?? "—"}</p>
                        <p className="num truncate text-[10.5px] text-muted-foreground">{t.walletId}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{t.rail}</td>
                      <td className="px-3 py-2.5">
                        <p className="truncate text-foreground/90">{t.destCountry}</p>
                        <p className="num truncate text-[10.5px] text-muted-foreground">{t.destAddress}</p>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right font-semibold text-foreground">
                        {fmtGcc(t.amount)}
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                        {t.destCurrency} {Number(t.localAmount ?? 0).toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Badge tone={STATUS_TONE[t.status] ?? "muted"}>{t.status}</Badge>
                          {t.status === "pending" && (
                            <span className="num text-[10.5px] text-muted-foreground">
                              {refundCountdownLabel(refundDueInMs(t, now))}
                            </span>
                          )}
                          {t.status === "pending" && t.settlement === "manual_fx" && (
                            <button
                              onClick={() => setXbRef(xbRef === t.id ? null : t.id)}
                              className="text-[11px] text-gold-soft hover:underline"
                            >
                              Settle
                            </button>
                          )}
                        </div>
                        {xbRef === t.id && (
                          <div className="mt-1.5 flex items-center justify-end gap-1.5">
                            <input
                              value={xbBankRef}
                              onChange={(e) => setXbBankRef(e.target.value)}
                              placeholder="Bank reference"
                              className="h-7 w-32 rounded border border-border bg-card px-2 text-[11px] text-foreground"
                            />
                            <button
                              onClick={() => onXbSettle(t.id, false)}
                              disabled={xbSettle.isPending}
                              className="rounded bg-mint/20 px-2 py-1 text-[11px] text-mint hover:bg-mint/30"
                            >
                              Mark paid
                            </button>
                            <button
                              onClick={() => onXbSettle(t.id, true)}
                              disabled={xbSettle.isPending}
                              className="rounded bg-destructive/20 px-2 py-1 text-[11px] text-destructive-foreground hover:bg-destructive/30"
                            >
                              Fail
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Automatically refunded cross-border payments"
            subtitle="Payments the refund sweep returned to the member's balance without anyone asking — because they failed, because the service was not activated, or because they were still pending after 24 hours. A member's own cancel and a manual Fail are not listed here."
          />
          {xbRefunded.isLoading ? (
            <Loading />
          ) : (xbRefunded.data ?? []).length === 0 ? (
            <EmptyState
              icon={<RefreshCw className="h-5 w-5" />}
              title="No automatic refunds"
              body="When a cross-border payment does not complete, the sweep returns the coins and the payment appears here with the reason and the amount refunded."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">Rail</th>
                    <th className="px-3 py-2.5 font-medium">Destination</th>
                    <th className="px-3 py-2.5 font-medium">Reason</th>
                    <th className="px-3 py-2.5 text-right font-medium">Refunded</th>
                    <th className="px-5 py-2.5 text-right font-medium">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(xbRefunded.data ?? []).map((t) => (
                    <tr key={t.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-5 py-2.5">
                        <p className="truncate text-foreground/90">{t.fullName ?? "—"}</p>
                        <p className="num truncate text-[10.5px] text-muted-foreground">{t.walletId}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{t.rail}</td>
                      <td className="px-3 py-2.5">
                        <p className="truncate text-foreground/90">{t.destCountry}</p>
                        <p className="num truncate text-[10.5px] text-muted-foreground">
                          {t.destCurrency} {Number(t.localAmount ?? 0).toFixed(2)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Badge tone="warn">{t.reason.replace(/_/g, " ")}</Badge>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right font-semibold text-foreground">
                        {fmtGcc(t.refunded)}
                      </td>
                      <td className="num whitespace-nowrap px-5 py-2.5 text-right text-muted-foreground">
                        {new Date(t.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="Cross-border daily limits"
            subtitle="The most one account may send abroad in a rolling 24 hours. A per-rail ceiling stops one channel being drained; the account-wide ceiling stops the same money being spread across several rails to get round it. Zero means no ceiling."
          />
          <PanelBody className="space-y-4">
            {xbLimits.isLoading ? (
              <Loading />
            ) : (
              <>
                <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                        Account-wide ceiling · all rails together
                      </p>
                      <p className="num mt-0.5 text-[17px] font-semibold text-gold-soft">
                        {xbLimits.data?.accountCap
                          ? `${fmtGcc(xbLimits.data.accountCap)} GCC`
                          : "No ceiling"}
                      </p>
                    </div>
                    <div className="flex items-end gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={capDraft}
                        onChange={(e) => setCapDraft(e.target.value)}
                        placeholder={String(xbLimits.data?.accountCap ?? 0)}
                        className="h-9 w-36 rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          setLimitNote(null);
                          setAccountCap.mutate({ dailyCapGcc: Number(capDraft) });
                          setCapDraft("");
                        }}
                        disabled={setAccountCap.isPending || capDraft === "" || !(Number(capDraft) >= 0)}
                      >
                        {setAccountCap.isPending ? "Saving\u2026" : "Save ceiling"}
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    Measured on the GCC amount sent, excluding the fee, over a rolling 24 hours — not a calendar
                    day, so it cannot be reset by waiting for midnight. A pending payment counts; a returned one does
                    not.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left">
                    <thead>
                      <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Rail</th>
                        <th className="px-3 py-2 text-right font-medium">Daily ceiling</th>
                        <th className="px-3 py-2 text-right font-medium">Set to</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(xbLimits.data?.rails ?? []).map((r) => (
                        <tr key={r.rail} className="text-[12.5px]">
                          <td className="px-3 py-2">
                            <span className="text-foreground/90">{r.label}</span>
                            {!r.crossBorder && (
                              <span className="ml-2 text-[10.5px] text-muted-foreground">stays in GCC</span>
                            )}
                          </td>
                          <td className="num px-3 py-2 text-right text-muted-foreground">
                            {r.dailyLimitGcc ? `${fmtGcc(r.dailyLimitGcc)} GCC` : "No ceiling"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={railDraft[r.rail] ?? ""}
                              onChange={(e) => setRailDraft((d) => ({ ...d, [r.rail]: e.target.value }))}
                              placeholder={String(r.dailyLimitGcc ?? 0)}
                              className="h-8 w-28 rounded border border-border bg-card px-2 text-right text-[12px] text-foreground"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              onClick={() => {
                                setLimitNote(null);
                                setRailLimit.mutate({
                                  rail: r.rail,
                                  dailyLimitGcc: Number(railDraft[r.rail] ?? r.dailyLimitGcc ?? 0),
                                });
                                setRailDraft((d) => ({ ...d, [r.rail]: "" }));
                              }}
                              disabled={setRailLimit.isPending}
                              className="rounded bg-mint/20 px-2.5 py-1 text-[11px] text-mint hover:bg-mint/30"
                            >
                              Save
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {limitNote && <p className="text-[12px] text-mint">{limitNote}</p>}
              </>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Live rate feed"
            subtitle="Pull market rates automatically, or set every rate by hand. A rate you set by hand is never overwritten by the feed."
            action={
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    setFxNote(null);
                    setSource.mutate({ source: fxFeed.data?.source === "live" ? "manual" : "live" });
                  }}
                  disabled={setSource.isPending || fxFeed.isLoading}
                >
                  {fxFeed.data?.source === "live" ? "Turn off live feed" : "Turn on live feed"}
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setError(null);
                    setFxNote(null);
                    refreshFx.mutate();
                  }}
                  disabled={refreshFx.isPending || fxFeed.data?.source !== "live"}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {refreshFx.isPending ? "Pulling…" : "Refresh now"}
                </Button>
              </div>
            }
          />
          <PanelBody className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
              <Badge tone={fxFeed.data?.source === "live" ? "mint" : "muted"}>
                {fxFeed.data?.source === "live" ? "Live feed on" : "Manual rates"}
              </Badge>
              <span>{fxFeed.data?.liveCount ?? 0} from the feed</span>
              <span className="text-border">·</span>
              <span>{fxFeed.data?.manualCount ?? 0} set by hand</span>
              <span className="text-border">·</span>
              <span>
                {fxFeed.data?.lastFetchedAt
                  ? `last pulled ${new Date(fxFeed.data.lastFetchedAt).toLocaleString()}`
                  : "never pulled"}
              </span>
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Source: <span className="text-foreground">{fxFeed.data?.provider ?? "—"}</span>. The feed quotes every
              currency against the US dollar; the coin is pegged at 2.5 USD, so 1 GCC = 2.5 × the quoted figure. A
              currency the feed does not quote still needs a rate set by hand below.
            </p>
            {fxFeed.data && fxFeed.data.source !== "live" && (
              <p className="text-[12px] leading-relaxed text-amber-300">
                The live feed is off, so payouts are priced only from the rates set by hand below. Turn it on to pull
                market rates.
              </p>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Exchange rates"
            subtitle="How many units of a currency one US dollar buys. The coin is pegged at 2.5 USD, so 1 GCC = 2.5 × this figure. A currency with no rate here cannot be paid out."
          />
          <PanelBody className="space-y-4">
            <form onSubmit={onSetFx} className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <label className="text-[12px] text-muted-foreground">Currency</label>
                <input
                  value={fxCurrency}
                  onChange={(e) => setFxCurrency(e.target.value.toUpperCase().slice(0, 3))}
                  placeholder="KES"
                  className="h-9 w-24 rounded-md border border-border bg-card px-2.5 text-[13px] uppercase text-foreground"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] text-muted-foreground">Units per 1 USD</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  value={fxPerUsd}
                  onChange={(e) => setFxPerUsd(e.target.value)}
                  placeholder="129.50"
                  className="h-9 w-32 rounded-md border border-border bg-card px-2.5 text-[13px] text-foreground"
                />
              </div>
              <Button type="submit" size="sm" disabled={setFx.isPending || fxCurrency.length !== 3 || !(Number(fxPerUsd) > 0)}>
                {setFx.isPending ? "Saving…" : "Save rate"}
              </Button>
            </form>
            {fxNote && <p className="text-[12px] text-mint">{fxNote}</p>}

            {(fxRates.data ?? []).length === 0 ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title="No exchange rates set"
                body="Turn on the live feed above to pull market rates, or add a rate by hand for each currency you pay out in. Until a currency has a rate, a payout to that country cannot be priced, and the app says so rather than guessing."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Currency</th>
                      <th className="px-3 py-2 font-medium">Source</th>
                      <th className="px-3 py-2 text-right font-medium">Per 1 USD</th>
                      <th className="px-3 py-2 text-right font-medium">1 GCC =</th>
                      <th className="px-3 py-2 text-right font-medium">Updated</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(fxRates.data ?? []).map((r) => (
                      <tr key={r.currency} className="text-[12.5px]">
                        <td className="px-3 py-2 font-medium text-foreground">{r.currency}</td>
                        <td className="px-3 py-2">
                          <Badge tone={r.source === "live" ? "mint" : "muted"}>
                            {r.source === "live" ? "Live" : "Manual"}
                          </Badge>
                        </td>
                        <td className="num px-3 py-2 text-right text-muted-foreground">{r.perUsd.toFixed(4)}</td>
                        <td className="num px-3 py-2 text-right text-mint">{(2.5 * r.perUsd).toFixed(2)}</td>
                        <td className="num px-3 py-2 text-right text-[11px] text-muted-foreground">
                          {new Date(r.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            onClick={() => delFx.mutate({ currency: r.currency })}
                            className="text-[11px] text-muted-foreground hover:text-destructive-foreground"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="How the money moves" subtitle="What the app does, and what the gateway does." />
          <PanelBody className="space-y-3 text-[12.5px] leading-relaxed text-muted-foreground">
            <p className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
              <span>
                <span className="font-medium text-foreground">Deposit.</span> The app opens a gateway order and hands
                the user to the gateway's checkout. The wallet is credited only when the gateway confirms the payment
                — by signed browser callback or by a verified webhook. A refresh of the return page cannot credit
                twice.
              </span>
            </p>
            <p className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
              <span>
                <span className="font-medium text-foreground">Payout.</span> The coins are held in the wallet's
                reserved balance, then the gateway is asked to pay the registered bank, post-office, Paytm, BHIM or
                UPI destination. If it refuses, the hold is released and the coins return to the balance. If it
                accepts, the order stays processing until the gateway reports the money as sent.
              </span>
            </p>
            <p className="flex gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-soft" />
              <span>
                <span className="font-medium text-foreground">Webhook.</span> Point the gateway's webhook at{" "}
                <code className="rounded bg-secondary px-1">/trpc/gateway.webhookPost</code> and set{" "}
                <code className="rounded bg-secondary px-1">RAZORPAY_WEBHOOK_SECRET</code> to the same secret. A body
                whose signature does not verify is refused and credits nobody. Opening{" "}
                <code className="rounded bg-secondary px-1">/trpc/gateway.webhook</code> in a browser answers with a
                status page, so you can check the endpoint without posting to it.
              </span>
            </p>
          </PanelBody>
        </Panel>

        <LiveWorldRails compact />
      </div>
    </AppShell>
  );
}
