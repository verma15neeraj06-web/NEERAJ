import { useMemo, useState } from "react";
import { CheckCircle2, Download, PlayCircle, Printer, RotateCcw, Search, Send, Smartphone } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  downloadRechargeReceipt,
  printRechargeReceipt,
  rechargeStatusLabel,
  type RechargeAddonItem,
} from "@/lib/print";
import { fmtGcc } from "@shared/gcc";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseAddons(raw: string): RechargeAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as RechargeAddonItem[]) : [];
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "completed") return "mint";
  if (status === "processing") return "gold";
  return "gold";
}

export default function AdminRecharges() {
  const utils = trpc.useUtils();
  const list = trpc.rechargesAdmin.list.useQuery();
  const railStatus = trpc.rechargesAdmin.providerStatus.useQuery();
  const [actionError, setActionError] = useState<string | null>(null);
  const update = trpc.rechargesAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.rechargesAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });
  const dispatchLive = trpc.rechargesAdmin.dispatchLive.useMutation({
    onSuccess: () => {
      setActionError(null);
      utils.rechargesAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.orderRef} ${r.voucherPin} ${r.operatorName} ${r.targetNumber} ${r.countryName} ${r.planName} ${r.customerName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, query, statusFilter]);

  const kpis = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const volumeGcc = active.reduce((s, r) => s + Number(r.totalGcc), 0);
    const pendingDispatch = rows.filter((r) => r.status === "confirmed" || r.status === "processing").length;
    const completed = rows.filter((r) => r.status === "completed").length;
    return { total: rows.length, volumeGcc, pendingDispatch, completed };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global mobile, DTH & broadband recharge queue…" />
      </AppShell>
    );
  }

  if (list.error) {
    return (
      <AppShell variant="admin">
        <ErrorNote>{list.error.message}</ErrorNote>
      </AppShell>
    );
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global telecom & DTH dispatch console"
          title="Mobile, DTH & Telecom Recharges"
          description="Dispatch and manage mobile prepaid/postpaid, DTH satellite TV, fiber broadband, eSIM data, and VoIP recharge orders across all 195 countries — mark processing, completed, print QR receipts, or issue 100% GCC refunds."
        />

        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Total orders" value={String(kpis.total)} />
            <Stat label="Pending dispatch" value={String(kpis.pendingDispatch)} tone="gold" />
            <Stat label="Completed" value={String(kpis.completed)} tone="mint" />
            <Stat label="Active volume" value={`${fmtGcc(kpis.volumeGcc)} GCC`} tone="mint" />
          </PanelBody>
        </Panel>

        {actionError && <ErrorNote>{actionError}</ErrorNote>}

        {railStatus.data && (
          <Panel>
            <PanelBody className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-foreground">
                    Live Telecom &amp; BBPS Carrier Connectors (195 countries)
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Add your funded merchant credentials in AI Studio → Settings → Secrets (read-only status here; no keys shown).
                  </p>
                </div>
                <Badge tone={railStatus.data.anyLiveConnected ? "mint" : "gold"}>
                  {railStatus.data.anyLiveConnected ? "Live API active" : "Manual queue mode"}
                </Badge>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {railStatus.data.providers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-border bg-secondary/30 p-3 text-[11.5px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{p.name}</p>
                      <Badge tone={p.configured ? "mint" : "muted"}>
                        {p.configured ? p.environment : "Not set"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">{p.coverage}</p>
                    <p className="num mt-1.5 text-[10px] text-gold-soft/90">
                      {p.requiredEnv.join(" · ")}
                    </p>
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>
        )}

        <Panel>
          <PanelBody className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ref, PIN, mobile/DTH number, operator, country, wallet ID…"
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
            >
              <option value="all">All statuses</option>
              <option value="confirmed">Queued — awaiting dispatch</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled / refunded</option>
            </select>
          </PanelBody>
        </Panel>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Smartphone className="h-5 w-5" />}
            title="No recharge orders found"
            body="Consumer mobile phone, DTH satellite TV, broadband, eSIM, and VoIP recharge orders across 195 countries will appear here."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((row) => (
              <Panel key={row.id}>
                <PanelBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num text-[14px] font-bold text-foreground">{row.orderRef}</span>
                        <Badge tone={statusTone(row.status)}>{rechargeStatusLabel(row.status)}</Badge>
                        <span className="text-[11.5px] text-muted-foreground">
                          Tracking PIN: <strong className="num text-gold-soft">{row.voucherPin}</strong>
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-foreground">
                        {row.operatorName} · {row.planName} ·{" "}
                        <span className="num font-medium">{row.dialCode} {row.targetNumber}</span>
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        Member: {row.userName || row.customerName} ({row.userEmail || "—"}) · Wallet {row.walletId || "—"}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {row.countryName} ({row.countryCode}) · {row.category.replace(/_/g, " ")} · {row.monthsQty}× ({row.validityLabel}) · {row.regulatorStd}
                      </p>
                      {(row.providerTxnId || row.providerMessage) && (
                        <p className="num mt-1 text-[11px] text-gold-soft">
                          Rail: {(row.provider || "internal").toUpperCase()}
                          {row.providerTxnId ? ` · Txn ${row.providerTxnId}` : ""}
                          {row.providerStatus ? ` (${row.providerStatus})` : ""}
                          {row.providerMessage ? ` — ${row.providerMessage}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="num text-[15px] font-bold text-mint">{fmtGcc(Number(row.totalGcc))} GCC</p>
                      <p className="num text-[11.5px] text-muted-foreground">
                        {fmtUsdRaw(Number(row.totalUsd))} · {row.currency} {Number(row.totalLocal).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        printRechargeReceipt({
                          orderRef: row.orderRef,
                          voucherPin: row.voucherPin,
                          operatorName: row.operatorName,
                          operatorCode: row.operatorCode,
                          category: row.category,
                          countryCode: row.countryCode,
                          countryName: row.countryName,
                          dialCode: row.dialCode,
                          regulatorStd: row.regulatorStd,
                          targetNumber: row.targetNumber,
                          circleOrRegion: row.circleOrRegion,
                          planName: row.planName,
                          validityLabel: row.validityLabel,
                          planDataLabel: row.planDataLabel,
                          monthsQty: row.monthsQty,
                          customerName: row.customerName,
                          customerEmail: row.customerEmail,
                          note: row.note,
                          addons: parseAddons(row.addonsJson),
                          subtotalUsd: fmtUsdRaw(Number(row.subtotalUsd)),
                          addonsSubtotalUsd: fmtUsdRaw(Number(row.addonsSubtotalUsd)),
                          convenienceFeeUsd: fmtUsdRaw(Number(row.convenienceFeeUsd)),
                          taxPct: Number(row.taxPct),
                          taxUsd: fmtUsdRaw(Number(row.taxUsd)),
                          currency: row.currency,
                          totalGcc: fmtGcc(Number(row.totalGcc)),
                          totalUsd: fmtUsdRaw(Number(row.totalUsd)),
                          totalLocal: Number(row.totalLocal).toFixed(2),
                          status: row.status,
                          deliveryMode: row.deliveryMode,
                          provider: row.provider,
                          providerTxnId: row.providerTxnId,
                        })
                      }
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print receipt
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void downloadRechargeReceipt({
                          orderRef: row.orderRef,
                          voucherPin: row.voucherPin,
                          operatorName: row.operatorName,
                          operatorCode: row.operatorCode,
                          category: row.category,
                          countryCode: row.countryCode,
                          countryName: row.countryName,
                          dialCode: row.dialCode,
                          regulatorStd: row.regulatorStd,
                          targetNumber: row.targetNumber,
                          circleOrRegion: row.circleOrRegion,
                          planName: row.planName,
                          validityLabel: row.validityLabel,
                          planDataLabel: row.planDataLabel,
                          monthsQty: row.monthsQty,
                          customerName: row.customerName,
                          customerEmail: row.customerEmail,
                          note: row.note,
                          addons: parseAddons(row.addonsJson),
                          subtotalUsd: fmtUsdRaw(Number(row.subtotalUsd)),
                          addonsSubtotalUsd: fmtUsdRaw(Number(row.addonsSubtotalUsd)),
                          convenienceFeeUsd: fmtUsdRaw(Number(row.convenienceFeeUsd)),
                          taxPct: Number(row.taxPct),
                          taxUsd: fmtUsdRaw(Number(row.taxUsd)),
                          currency: row.currency,
                          totalGcc: fmtGcc(Number(row.totalGcc)),
                          totalUsd: fmtUsdRaw(Number(row.totalUsd)),
                          totalLocal: Number(row.totalLocal).toFixed(2),
                          status: row.status,
                          deliveryMode: row.deliveryMode,
                          provider: row.provider,
                          providerTxnId: row.providerTxnId,
                        })
                      }
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download
                    </Button>

                    {row.status === "confirmed" && railStatus.data?.anyLiveConnected && (
                      <Button
                        size="sm"
                        disabled={dispatchLive.isPending}
                        onClick={() => dispatchLive.mutate({ orderId: row.id })}
                      >
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                        Send via live API
                      </Button>
                    )}

                    {row.status === "confirmed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "process" })}
                      >
                        <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                        Mark processing
                      </Button>
                    )}

                    {(row.status === "confirmed" || row.status === "processing") && (
                      <Button
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "complete" })}
                      >
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                        Mark completed
                      </Button>
                    )}

                    {row.status !== "cancelled" &&
                      (refundConfirmId === row.id ? (
                        <div className="ml-auto flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={update.isPending}
                            onClick={() => update.mutate({ orderId: row.id, action: "refund" })}
                          >
                            Confirm 100% refund
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setRefundConfirmId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-auto"
                          onClick={() => setRefundConfirmId(row.id)}
                        >
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Issue 100% refund
                        </Button>
                      ))}
                  </div>
                </PanelBody>
              </Panel>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
