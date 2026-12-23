import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Package,
  Printer,
  Search,
  ShoppingBasket,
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
import { printGroceryReceipt, type GroceryReceiptItem } from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

function parseItems(raw: string): GroceryReceiptItem[] {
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

export default function AdminGroceries() {
  const utils = trpc.useUtils();
  const list = trpc.groceriesAdmin.list.useQuery();
  const catalog = trpc.groceries.catalog.useQuery();

  const [statusFilter, setStatusFilter] = useState<
    "all" | "confirmed" | "packed" | "out_for_delivery" | "delivered" | "cancelled"
  >("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.groceriesAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.groceriesAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.orderRef} ${r.deliveryOtp} ${r.chainName} ${r.storeName} ${r.city} ${r.countryName} ${r.recipientName} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, statusFilter, query]);

  const metrics = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const countriesUsed = new Set(active.map((r) => r.countryCode)).size;
    const totalGcc = active.reduce((s, r) => s + Number(r.totalGcc), 0);
    const totalUsd = active.reduce((s, r) => s + Number(r.totalUsd), 0);
    return {
      totalOrders: rows.length,
      activeOrders: active.length,
      countriesUsed,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global grocery clearing ledger…" />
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
          eyebrow="Global retail clearing"
          title="Grocery stores & supermarket orders"
          description={`Monitor and settle supermarket orders across all ${COUNTRIES.length} countries (${catalog.data?.stores.length ?? 201} active stores and ${catalog.data?.products.length ?? 30} everyday essentials).`}
        />

        {/* KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total orders", value: String(metrics.totalOrders), hint: `${metrics.activeOrders} active` },
            { label: "Countries active", value: `${metrics.countriesUsed} / ${COUNTRIES.length}`, hint: "Global store network" },
            { label: "Settled GCC", value: `${fmtCompact(metrics.totalGcc)} GCC`, hint: "Net of refunds" },
            { label: "Settled USD eq.", value: fmtUsd(metrics.totalUsd), hint: "Retail clearing volume" },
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
          <PanelHeader title="Order register" subtitle={`${filtered.length} matching records`} />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search order ref, store, country, consumer, wallet ID…"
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
                <option value="packed">Packed</option>
                <option value="out_for_delivery">Out for delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<ShoppingBasket className="h-5 w-5" />}
                title="No grocery orders found"
                body="Consumer supermarket purchases across all 195 countries will appear here as they settle."
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-border bg-background/40 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {r.orderRef}
                          </span>
                          <Badge
                            tone={
                              r.status === "cancelled"
                                ? "warn"
                                : r.status === "delivered"
                                  ? "mint"
                                  : r.status === "packed" || r.status === "out_for_delivery"
                                    ? "gold"
                                    : "mint"
                            }
                          >
                            {r.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            OTP {r.deliveryOtp}
                          </span>
                        </div>
                        <p className="text-[13px] font-medium text-foreground">
                          {r.chainName} — {r.storeName} ({r.city}, {r.countryName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {r.userName || r.recipientName} ({r.userEmail}) · Wallet{" "}
                          <span className="font-mono">{r.walletId || "—"}</span> · {r.itemCount} items
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="display text-[17px] text-gold-soft">
                          {fmtGcc(Number(r.totalGcc))} GCC
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {fmtUsd(Number(r.totalUsd))} · {r.currency} {fmtGcc(Number(r.totalLocal))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          printGroceryReceipt({
                            orderRef: r.orderRef,
                            deliveryOtp: r.deliveryOtp,
                            chainName: r.chainName,
                            storeName: r.storeName,
                            city: r.city,
                            countryCode: r.countryCode,
                            countryName: r.countryName,
                            fulfilmentLabel: r.fulfilmentLabel,
                            deliveryAddress: r.deliveryAddress,
                            deliveryWindow: r.deliveryWindow,
                            recipientName: r.recipientName,
                            recipientPhone: r.recipientPhone,
                            items: parseItems(r.itemsJson),
                            subtotalUsd: fmtUsd(Number(r.subtotalUsd)),
                            deliveryFeeUsd: fmtUsd(Number(r.deliveryFeeUsd)),
                            taxUsd: fmtUsd(Number(r.taxUsd)),
                            currency: r.currency,
                            totalGcc: fmtGcc(Number(r.totalGcc)),
                            totalUsd: fmtUsd(Number(r.totalUsd)),
                            totalLocal: fmtGcc(Number(r.totalLocal)),
                            status: r.status,
                          })
                        }
                      >
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        Print receipt
                      </Button>

                      {r.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "pack" })}
                        >
                          <Package className="mr-1.5 h-3.5 w-3.5 text-gold-soft" />
                          Mark packed
                        </Button>
                      )}

                      {(r.status === "confirmed" || r.status === "packed") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "dispatch" })}
                        >
                          <Truck className="mr-1.5 h-3.5 w-3.5 text-gold-soft" />
                          Dispatch
                        </Button>
                      )}

                      {r.status !== "delivered" && r.status !== "cancelled" && (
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
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setRefundConfirmId(null)}
                            >
                              Keep
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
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
