import { useMemo, useState } from "react";
import { Laptop, PackageCheck, Printer, RotateCcw, Search, Truck } from "lucide-react";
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
  printElectronicsReceipt,
  type ElectronicsAddonItem,
  type ElectronicsLineItem,
} from "@/lib/print";
import { fmtGcc } from "@shared/gcc";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): ElectronicsLineItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as ElectronicsLineItem[]) : [];
  } catch {
    return [];
  }
}

function parseAddons(raw: string): ElectronicsAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as ElectronicsAddonItem[]) : [];
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "delivered") return "mint";
  if (status === "dispatched" || status === "packed") return "gold";
  return "mint";
}

export default function AdminElectronics() {
  const utils = trpc.useUtils();
  const list = trpc.electronicsAdmin.list.useQuery();
  const update = trpc.electronicsAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      utils.electronicsAdmin.list.invalidate();
    },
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
      return `${r.orderRef} ${r.warrantySerial} ${r.storeName} ${r.brandName} ${r.city} ${r.countryName} ${r.recipientName} ${r.userEmail} ${r.walletId} ${r.safetyStd}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, query, statusFilter]);

  const kpis = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const volumeGcc = active.reduce((s, r) => s + Number(r.totalGcc), 0);
    const devicesSold = active.reduce((s, r) => s + Number(r.itemCount), 0);
    const pendingFulfill = rows.filter((r) => r.status === "confirmed" || r.status === "packed").length;
    return { total: rows.length, volumeGcc, devicesSold, pendingFulfill };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global electronics & computing orders…" />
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
          eyebrow="Global electronics & computing fulfillment console"
          title="Phones, Laptops & Computers"
          description="Manage and fulfill unlocked smartphones, Android devices, mobile phones, laptops, desktop workstations, tablets, and accessories across all 195 countries — pack, dispatch, deliver, print warranty tax invoices, or issue 100% GCC refunds."
        />

        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Total orders" value={String(kpis.total)} />
            <Stat label="Active devices" value={String(kpis.devicesSold)} tone="mint" />
            <Stat label="Active volume" value={`${fmtGcc(kpis.volumeGcc)} GCC`} tone="gold" />
            <Stat label="To pack / dispatch" value={String(kpis.pendingFulfill)} />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelBody className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ref, warranty serial, buyer, store, country, BIS/FCC/CE, wallet ID…"
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
            >
              <option value="all">All statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="packed">Packed</option>
              <option value="dispatched">Dispatched</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled / refunded</option>
            </select>
          </PanelBody>
        </Panel>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Laptop className="h-5 w-5" />}
            title="No electronics orders found"
            body="Consumer purchases of mobile phones, smartphones, Android devices, laptops, computers, and accessories across 195 countries will appear here."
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
                        <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                        <span className="text-[11.5px] text-muted-foreground">
                          Warranty: <strong className="num text-gold-soft">{row.warrantySerial}</strong>
                        </span>
                        <span className="text-[11.5px] text-muted-foreground">
                          OTP: <strong className="num text-mint">{row.handoverOtp}</strong>
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-foreground">
                        {row.storeName} · {row.city}, {row.countryName} ({row.countryCode})
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        Buyer: {row.userName || row.recipientName} ({row.userEmail || row.recipientPhone}) · Wallet {row.walletId || "—"}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {row.fulfillmentMode.replace(/_/g, " ")} · {row.itemCount} device(s) · {row.safetyStd}
                      </p>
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
                        printElectronicsReceipt({
                          orderRef: row.orderRef,
                          warrantySerial: row.warrantySerial,
                          handoverOtp: row.handoverOtp,
                          brandName: row.brandName,
                          storeName: row.storeName,
                          city: row.city,
                          countryCode: row.countryCode,
                          countryName: row.countryName,
                          safetyStd: row.safetyStd,
                          fulfillmentMode: row.fulfillmentMode,
                          appointmentDate: row.appointmentDate,
                          recipientName: row.recipientName,
                          recipientPhone: row.recipientPhone,
                          shippingAddress: row.shippingAddress,
                          deviceNote: row.deviceNote,
                          items: parseItems(row.itemsJson),
                          addons: parseAddons(row.addonsJson),
                          subtotalUsd: fmtUsdRaw(Number(row.subtotalUsd)),
                          addonsSubtotalUsd: fmtUsdRaw(Number(row.addonsSubtotalUsd)),
                          shippingFeeUsd: fmtUsdRaw(Number(row.shippingFeeUsd)),
                          taxPct: Number(row.taxPct),
                          taxUsd: fmtUsdRaw(Number(row.taxUsd)),
                          currency: row.currency,
                          totalGcc: fmtGcc(Number(row.totalGcc)),
                          totalUsd: fmtUsdRaw(Number(row.totalUsd)),
                          totalLocal: Number(row.totalLocal).toFixed(2),
                          status: row.status,
                        })
                      }
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print warranty invoice
                    </Button>

                    {row.status === "confirmed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "pack" })}
                      >
                        <PackageCheck className="mr-1.5 h-3.5 w-3.5" />
                        Mark packed
                      </Button>
                    )}

                    {(row.status === "confirmed" || row.status === "packed") && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "dispatch" })}
                      >
                        <Truck className="mr-1.5 h-3.5 w-3.5" />
                        Dispatch order
                      </Button>
                    )}

                    {(row.status === "packed" || row.status === "dispatched") && (
                      <Button
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "deliver" })}
                      >
                        Mark delivered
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
