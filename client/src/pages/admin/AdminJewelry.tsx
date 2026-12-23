import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Gem,
  Printer,
  Search,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";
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
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  printJewelryCertificate,
  type JewelryAddonItem,
  type JewelryLineItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): JewelryLineItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        brandName: String(r.brandName ?? ""),
        purity: String(r.purity ?? ""),
        certBody: String(r.certBody ?? ""),
        weightGrams: Number(r.weightGrams ?? 0),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        makingFeeUsd: Number(r.makingFeeUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function parseAddons(raw: string): JewelryAddonItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        unitLabel: String(r.unitLabel ?? ""),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "delivered") return "mint";
  if (status === "dispatched" || status === "assayed") return "gold";
  return "mint";
}

export default function AdminJewelry() {
  const utils = trpc.useUtils();
  const list = trpc.jewelryAdmin.list.useQuery();
  const catalog = trpc.jewelry.catalog.useQuery();

  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "assayed" | "dispatched" | "delivered" | "cancelled">("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.jewelryAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.jewelryAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.orderRef} ${r.assayCertNo} ${r.boutiqueName} ${r.brandName} ${r.city} ${r.countryName} ${r.recipientName} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, statusFilter, query]);

  const metrics = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const countriesUsed = new Set(active.map((r) => r.countryCode)).size;
    const totalWeight = active.reduce((sum, r) => sum + Number(r.totalWeightG), 0);
    const totalGcc = active.reduce((sum, r) => sum + Number(r.totalGcc), 0);
    const totalUsd = active.reduce((sum, r) => sum + Number(r.totalUsd), 0);
    return {
      totalOrders: rows.length,
      activeOrders: active.length,
      totalWeight,
      countriesUsed,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global gems, jewelry & bullion clearing ledger…" />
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
          eyebrow="Global luxury & bullion clearing"
          title="Gems, jewelry & ornaments"
          description={`Verify assays, dispatch armored couriers, and settle hallmarked orders across ${COUNTRIES.length} countries (${catalog.data?.boutiques.length ?? 200} salons · ${catalog.data?.brands.length ?? 26} houses).`}
        />

        {/* KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total orders", value: String(metrics.totalOrders), hint: `${metrics.activeOrders} active` },
            { label: "Gross weight cleared", value: `${metrics.totalWeight.toFixed(1)} g`, hint: `${metrics.countriesUsed} / ${COUNTRIES.length} countries` },
            { label: "Settled GCC", value: `${fmtCompact(metrics.totalGcc)} GCC`, hint: "Net of refunds" },
            { label: "Settled USD eq.", value: fmtUsdRaw(metrics.totalUsd), hint: "Metal, gems, making & tax" },
          ].map((m) => (
            <Panel key={m.label} className="px-4 py-3.5">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {m.label}
              </p>
              <p className="display mt-1 text-[19px] text-foreground">{m.value}</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{m.hint}</p>
            </Panel>
          ))}
        </div>

        {actionError && <ErrorNote>{actionError}</ErrorNote>}

        <Panel>
          <PanelHeader title="Assay & dispatch register" subtitle={`${filtered.length} matching orders`} />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search order ref, assay cert, salon, house, recipient, wallet ID…"
                  className="pl-8"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="all">All statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="assayed">Assayed</option>
                <option value="dispatched">Dispatched</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Gem className="h-5 w-5" />}
                title="No gem or jewelry orders found"
                body="Consumer orders for certified diamonds, gold ornaments, colored gemstones, and bullion bars will appear here as they settle."
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border bg-background/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {r.orderRef}
                          </span>
                          <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                          <span className="font-mono text-[11px] text-gold-soft">{r.assayCertNo}</span>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">
                          {r.boutiqueName} — {r.brandName} ({r.countryName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {r.itemCount} piece(s) · {Number(r.totalWeightG).toFixed(2)} g · {r.metalLabel} ·{" "}
                          {r.fulfillmentMode.replace(/_/g, " ")} · {r.hallmarkAuthority}
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          Owner: {r.recipientName} ({r.recipientPhone}) · {r.userName || "Member"} ({r.userEmail}) · Wallet{" "}
                          <span className="font-mono">{r.walletId || "—"}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(r.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsdRaw(Number(r.totalUsd))} · {r.currency} {fmtGcc(Number(r.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          printJewelryCertificate({
                            orderRef: r.orderRef,
                            assayCertNo: r.assayCertNo,
                            boutiqueName: r.boutiqueName,
                            brandName: r.brandName,
                            city: r.city,
                            countryCode: r.countryCode,
                            countryName: r.countryName,
                            hallmarkAuthority: r.hallmarkAuthority,
                            fulfillmentMode: r.fulfillmentMode,
                            metalLabel: r.metalLabel,
                            totalWeightG: Number(r.totalWeightG).toFixed(2),
                            recipientName: r.recipientName,
                            recipientPhone: r.recipientPhone,
                            shippingAddress: r.shippingAddress,
                            engravingNote: r.engravingNote,
                            items: parseItems(r.itemsJson),
                            addons: parseAddons(r.addonsJson),
                            subtotalUsd: fmtUsdRaw(Number(r.subtotalUsd)),
                            makingFeeUsd: fmtUsdRaw(Number(r.makingFeeUsd)),
                            addonsSubtotalUsd: fmtUsdRaw(Number(r.addonsSubtotalUsd)),
                            shippingFeeUsd: fmtUsdRaw(Number(r.shippingFeeUsd)),
                            taxPct: Number(r.taxPct),
                            taxUsd: fmtUsdRaw(Number(r.taxUsd)),
                            currency: r.currency,
                            totalGcc: fmtGcc(Number(r.totalGcc)),
                            totalUsd: fmtUsdRaw(Number(r.totalUsd)),
                            totalLocal: fmtGcc(Number(r.totalLocal)),
                            status: r.status,
                          })
                        }
                      >
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print certificate
                      </Button>

                      {r.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "assay" })}
                        >
                          <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-gold-soft" />
                          Mark assayed
                        </Button>
                      )}

                      {(r.status === "confirmed" || r.status === "assayed") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "dispatch" })}
                        >
                          <Truck className="mr-1.5 h-3.5 w-3.5 text-mint" />
                          Dispatch armored
                        </Button>
                      )}

                      {(r.status === "assayed" || r.status === "dispatched") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "deliver" })}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                          Mark delivered
                        </Button>
                      )}

                      {r.status !== "cancelled" && (
                        refundConfirmId === r.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={update.isPending}
                              onClick={() => update.mutate({ orderId: r.id, action: "refund" })}
                            >
                              Confirm 100% refund
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setRefundConfirmId(null)}>
                              Keep active
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setRefundConfirmId(r.id)}
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Issue 100% refund
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
