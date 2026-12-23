import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Fuel,
  Printer,
  Search,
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
import { printFuelReceipt } from "@/lib/print";
import { fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

export default function AdminFuel() {
  const utils = trpc.useUtils();
  const list = trpc.fuelAdmin.list.useQuery();
  const catalog = trpc.fuel.catalog.useQuery();

  const [scopeFilter, setScopeFilter] = useState<"all" | "international" | "domestic">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "authorized" | "dispensed" | "completed" | "cancelled">("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.fuelAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.fuelAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (scopeFilter !== "all" && r.purchaseScope !== scopeFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.receiptNumber} ${r.authCode} ${r.brandName} ${r.stationName} ${r.city} ${r.countryName} ${r.fuelLabel} ${r.vehiclePlate ?? ""} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, scopeFilter, statusFilter, query]);

  const metrics = useMemo(() => {
    const activeRows = rows.filter((r) => r.status !== "cancelled");
    const intlCount = activeRows.filter((r) => r.purchaseScope === "international").length;
    const domCount = activeRows.filter((r) => r.purchaseScope === "domestic").length;
    const totalGcc = activeRows.reduce((s, r) => s + Number(r.totalGcc), 0);
    const totalUsd = activeRows.reduce((s, r) => s + Number(r.totalUsd), 0);
    return {
      totalVouchers: rows.length,
      activeCount: activeRows.length,
      intlCount,
      domCount,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global petrol & gas station clearing ledger…" />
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
          eyebrow="Global fuel & energy clearing"
          title="Petrol, gas & energy station purchases"
          description={`Track domestic and international forecourt authorizations settled through GCC Wallet across ${catalog.data?.brands.length ?? 36} oil & gas networks and ${catalog.data?.stations.length ?? 35} flagship stations worldwide.`}
        />

        {actionError && <ErrorNote>{actionError}</ErrorNote>}

        {/* ── Energy Operations KPIs ──────────────────────────────────── */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Total pump vouchers
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">{metrics.totalVouchers}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {metrics.activeCount} non-cancelled purchases
            </p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              International vs domestic
            </p>
            <p className="display mt-2 text-[28px] leading-none text-mint">
              {metrics.intlCount} / {metrics.domCount}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">Active Intl / Domestic refuels</p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Fuel volume settled
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">
              {fmtCompact(metrics.totalGcc)} <span className="text-[14px] text-mint">GCC</span>
            </p>
            <p className="num mt-1.5 text-[12px] gold">
              ${metrics.totalUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })} USD
            </p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Connected fuel chains
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">
              {catalog.data?.brands.length ?? 36}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              Petrol, Diesel, CNG, LPG, EV &amp; H2 grades
            </p>
          </Panel>
        </div>

        {/* ── Forecourt Vouchers Register ─────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Forecourt authorization & receipt register"
            subtitle="Settle dispensed transactions with station partners or issue 100% refunds for pump failures or short dispenses."
            action={
              <div className="flex flex-wrap gap-1.5">
                {(["all", "international", "domestic"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScopeFilter(sc)}
                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11.5px] font-medium capitalize ${
                      scopeFilter === sc
                        ? "border-mint/50 bg-primary/20 text-foreground"
                        : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            }
          />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search receipt, PIN, brand, city, plate, member…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["all", "authorized", "dispensed", "completed", "cancelled"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium capitalize ${
                      statusFilter === st
                        ? "border-mint/50 bg-primary/20 text-foreground"
                        : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Fuel className="h-5 w-5" />}
                title="No matching fuel purchases"
                body="Consumer petrol, CNG, LPG, EV, and diesel station authorizations will appear here once issued."
              />
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filtered.map((p) => {
                  const tone =
                    p.status === "dispensed" || p.status === "completed"
                      ? "mint"
                      : p.status === "authorized"
                        ? "gold"
                        : "warn";

                  return (
                    <div key={p.id} className="space-y-2.5 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-mint">{p.receiptNumber}</span>
                            <span className="num text-[12px] text-muted-foreground">PIN {p.authCode}</span>
                            <Badge tone={tone}>{p.status}</Badge>
                            <Badge tone="muted">{p.purchaseScope}</Badge>
                          </div>
                          <p className="text-[14.5px] font-semibold text-foreground">
                            {p.brandName} — {p.stationName} ({p.city}, {p.countryCode})
                          </p>
                          <p className="text-[12px] text-muted-foreground">
                            Member: <span className="text-foreground/90">{p.userName || p.userEmail}</span>
                            {p.walletId ? ` (${p.walletId})` : ""} ·{" "}
                            <span className="num text-foreground/90">
                              {fmtGcc(Number(p.quantityUnits))} {p.unitLabel}
                            </span>{" "}
                            {p.fuelLabel} · <span className="num">{p.pumpNumber}</span>
                            {p.vehiclePlate ? ` · Plate ${p.vehiclePlate}` : ""}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="num text-[15px] font-bold text-foreground">
                            {fmtGcc(Number(p.totalGcc))} <span className="text-[12px] text-mint">GCC</span>
                          </p>
                          <p className="num text-[11.5px] text-muted-foreground">
                            {p.currency} {fmtGcc(Number(p.totalLocal))} · {fmtUsd(Number(p.totalGcc))}
                          </p>
                          {Number(p.refundedGcc) > 0 && (
                            <p className="num text-[11px] text-amber-300">
                              Refunded {fmtGcc(Number(p.refundedGcc))} GCC
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          onClick={() =>
                            void printFuelReceipt({
                              receiptNumber: p.receiptNumber,
                              authCode: p.authCode,
                              purchaseScope: p.purchaseScope,
                              brandName: p.brandName,
                              stationName: p.stationName,
                              city: p.city,
                              countryCode: p.countryCode,
                              countryName: p.countryName,
                              fuelLabel: p.fuelLabel,
                              unitLabel: p.unitLabel,
                              quantityUnits: fmtGcc(Number(p.quantityUnits)),
                              unitPriceUsd: Number(p.unitPriceUsd).toFixed(3),
                              pumpNumber: p.pumpNumber,
                              vehiclePlate: p.vehiclePlate,
                              currency: p.currency,
                              totalGcc: fmtGcc(Number(p.totalGcc)),
                              totalUsd: fmtUsd(Number(p.totalGcc)),
                              totalLocal: fmtGcc(Number(p.totalLocal)),
                              status: p.status,
                              issuedAt: new Date(p.createdAt).toLocaleString("en-GB"),
                            })
                          }
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          Print forecourt receipt
                        </Button>

                        {(p.status === "authorized" || p.status === "dispensed") && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="whitespace-nowrap shrink-0"
                              disabled={update.isPending}
                              onClick={() => update.mutate({ purchaseId: p.id, action: "complete" })}
                            >
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                              Mark partner settled
                            </Button>

                            {refundConfirmId === p.id ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={update.isPending}
                                  onClick={() => update.mutate({ purchaseId: p.id, action: "refund" })}
                                >
                                  Confirm 100% refund ({fmtGcc(Number(p.totalGcc))} GCC)
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setRefundConfirmId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="whitespace-nowrap shrink-0 text-amber-300 hover:text-amber-200"
                                onClick={() => setRefundConfirmId(p.id)}
                              >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Issue 100% station refund
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
