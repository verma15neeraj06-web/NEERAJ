import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Printer, RotateCcw, Search, Stethoscope, Truck } from "lucide-react";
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
  printHealthcareReceipt,
  type HealthcareAddonItem,
  type HealthcareLineItem,
} from "@/lib/print";
import { fmtGcc } from "@shared/gcc";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseItems(raw: string): HealthcareLineItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as HealthcareLineItem[]) : [];
  } catch {
    return [];
  }
}

function parseAddons(raw: string): HealthcareAddonItem[] {
  try {
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? (arr as HealthcareAddonItem[]) : [];
  } catch {
    return [];
  }
}

function statusTone(status: string): "mint" | "gold" | "muted" | "warn" {
  if (status === "cancelled") return "warn";
  if (status === "completed") return "mint";
  if (status === "dispatched" || status === "verified") return "gold";
  return "mint";
}

export default function AdminHealthcare() {
  const utils = trpc.useUtils();
  const list = trpc.healthcareAdmin.list.useQuery();
  const update = trpc.healthcareAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      void utils.healthcareAdmin.list.invalidate();
    },
  });

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (typeFilter !== "all" && r.facilityType !== typeFilter) return false;
      if (!q) return true;
      return `${r.orderRef} ${r.authCode} ${r.facilityName} ${r.groupName} ${r.city} ${r.countryName} ${r.patientOrBuyerName} ${r.userEmail} ${r.walletId} ${r.regulatorStd} ${r.prescriptionRef ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, query, statusFilter, typeFilter]);

  const kpis = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const volumeGcc = active.reduce((s, r) => s + Number(r.totalGcc), 0);
    const itemTotal = active.reduce((s, r) => s + Number(r.itemCount), 0);
    const pendingVerify = rows.filter((r) => r.status === "confirmed" || r.status === "verified").length;
    return { total: rows.length, volumeGcc, itemTotal, pendingVerify };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global healthcare, pharmacy & wholesale orders…" />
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
          eyebrow="Global healthcare & medical supply fulfillment console"
          title="Hospitals, Clinics, Medical Stores & Wholesale Agencies"
          description="Verify prescriptions and authorizations, dispatch cold-chain pharmacy and WHO GDP wholesale shipments, mark visits completed, print QR invoices, or issue 100% GCC refunds across all 195 countries."
        />

        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Total orders" value={String(kpis.total)} />
            <Stat label="Active items" value={String(kpis.itemTotal)} tone="mint" />
            <Stat label="Active volume" value={`${fmtGcc(kpis.volumeGcc)} GCC`} tone="gold" />
            <Stat label="To verify / dispatch" value={String(kpis.pendingVerify)} />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelBody className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ref, auth code, Rx ref, hospital, buyer, country, regulator, wallet ID…"
                className="pl-9"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
            >
              <option value="all">All facility types</option>
              <option value="hospital">Hospitals</option>
              <option value="clinic">Clinics &amp; labs</option>
              <option value="medical_store">Medical stores</option>
              <option value="wholesale_agency">Wholesale agencies</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-[12.5px] text-foreground"
            >
              <option value="all">All statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="verified">Verified</option>
              <option value="dispatched">Dispatched</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled / refunded</option>
            </select>
          </PanelBody>
        </Panel>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Stethoscope className="h-5 w-5" />}
            title="No healthcare orders found"
            body="Consumer bookings for hospitals, clinics, diagnostic labs, medical stores, and B2B wholesale agencies across 195 countries will appear here."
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
                          Auth: <strong className="num text-gold-soft">{row.authCode}</strong>
                        </span>
                        <span className="text-[11.5px] text-muted-foreground">
                          OTP: <strong className="num text-mint">{row.handoverOtp}</strong>
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-foreground">
                        {row.facilityName} · {row.city}, {row.countryName} ({row.countryCode})
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        Patient/Buyer: {row.userName || row.patientOrBuyerName} ({row.userEmail || row.recipientPhone}) · Wallet {row.walletId || "—"}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {row.facilityType.replace(/_/g, " ")} · {row.fulfillmentMode.replace(/_/g, " ")} · {row.itemCount} item(s) · {row.regulatorStd}
                        {row.prescriptionRef ? ` · Rx: ${row.prescriptionRef}` : ""}
                        {row.coldChainRequired ? " · Cold-Chain 2–8°C" : ""}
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
                        printHealthcareReceipt({
                          orderRef: row.orderRef,
                          authCode: row.authCode,
                          handoverOtp: row.handoverOtp,
                          facilityName: row.facilityName,
                          facilityType: row.facilityType,
                          groupName: row.groupName,
                          city: row.city,
                          countryCode: row.countryCode,
                          countryName: row.countryName,
                          regulatorStd: row.regulatorStd,
                          fulfillmentMode: row.fulfillmentMode,
                          appointmentDate: row.appointmentDate,
                          prescriptionRef: row.prescriptionRef,
                          requiresPrescription: Boolean(row.requiresPrescription),
                          coldChainRequired: Boolean(row.coldChainRequired),
                          patientOrBuyerName: row.patientOrBuyerName,
                          recipientPhone: row.recipientPhone,
                          shippingAddress: row.shippingAddress,
                          clinicalNote: row.clinicalNote,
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
                      Print QR invoice
                    </Button>

                    {row.status === "confirmed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ orderId: row.id, action: "verify" })}
                      >
                        <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                        Verify Rx / auth
                      </Button>
                    )}

                    {(row.status === "confirmed" || row.status === "verified") && (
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

                    {(row.status === "confirmed" || row.status === "verified" || row.status === "dispatched") && (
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
