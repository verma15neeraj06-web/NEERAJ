import { useMemo, useState } from "react";
import {
  Car,
  CheckCircle2,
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
import { printCabVoucher } from "@/lib/print";
import { fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

export default function AdminCabs() {
  const utils = trpc.useUtils();
  const list = trpc.cabsAdmin.list.useQuery();
  const catalog = trpc.cabs.catalog.useQuery();

  const [scopeFilter, setScopeFilter] = useState<"all" | "international" | "domestic">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "dispatched" | "on_trip" | "completed" | "cancelled">("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.cabsAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.cabsAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (scopeFilter !== "all" && r.bookingScope !== scopeFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.bookingRef} ${r.rideOtp} ${r.operatorName} ${r.city} ${r.countryName} ${r.driverName} ${r.vehiclePlate} ${r.riderName} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, scopeFilter, statusFilter, query]);

  const metrics = useMemo(() => {
    const activeRows = rows.filter((r) => r.status !== "cancelled");
    const intlCount = activeRows.filter((r) => r.bookingScope === "international").length;
    const domCount = activeRows.filter((r) => r.bookingScope === "domestic").length;
    const totalGcc = activeRows.reduce((s, r) => s + Number(r.totalGcc), 0);
    const totalUsd = activeRows.reduce((s, r) => s + Number(r.totalUsd), 0);
    return {
      totalRides: rows.length,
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
        <Loading label="Loading global cab, taxi & ride-hailing clearing ledger…" />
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
          eyebrow="Global mobility clearing"
          title="Cabs, taxis & ride-hailing dispatch"
          description={`Track domestic and international Ola, Uber, Lyft, Grab, Bolt, Careem, and metered taxi trips settled via GCC Wallet across ${catalog.data?.operators.length ?? 26} global operators and ${catalog.data?.fleets.length ?? 40} city fleets.`}
        />

        {actionError && <ErrorNote>{actionError}</ErrorNote>}

        {/* ── Mobility Operations KPIs ────────────────────────────────── */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Total cab dispatches
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">{metrics.totalRides}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {metrics.activeCount} non-cancelled trips
            </p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              International vs domestic
            </p>
            <p className="display mt-2 text-[28px] leading-none text-mint">
              {metrics.intlCount} / {metrics.domCount}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">Active Intl / Domestic rides</p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Mobility volume settled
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
              Connected cab operators
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">
              {catalog.data?.operators.length ?? 26}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              App-hail, airport shuttle &amp; city metered taxis
            </p>
          </Panel>
        </div>

        {/* ── Ride Dispatch Register ───────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Cab & taxi dispatch register"
            subtitle="Mark trips settled with partner fleets or issue 100% refunds for driver no-shows or fare disputes."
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
                  placeholder="Search ref, OTP, Ola, Uber, plate, driver, member…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["all", "dispatched", "on_trip", "completed", "cancelled"] as const).map((st) => (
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
                    {st.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Car className="h-5 w-5" />}
                title="No matching cab dispatches"
                body="Consumer Ola, Uber, airport transfer, and taxi rides settled through GCC Wallet will appear here."
              />
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filtered.map((b) => {
                  const tone =
                    b.status === "completed" || b.status === "on_trip"
                      ? "mint"
                      : b.status === "dispatched"
                        ? "gold"
                        : "warn";

                  return (
                    <div key={b.id} className="space-y-2.5 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-mint">{b.bookingRef}</span>
                            <span className="num text-[12px] text-muted-foreground">OTP {b.rideOtp}</span>
                            <Badge tone={tone}>{b.status.replace("_", " ")}</Badge>
                            <Badge tone="muted">{b.bookingScope}</Badge>
                          </div>
                          <p className="text-[14.5px] font-semibold text-foreground">
                            {b.operatorName} — {b.vehicleLabel} ({b.city}, {b.countryCode})
                          </p>
                          <p className="text-[12px] text-muted-foreground">
                            Member: <span className="text-foreground/90">{b.userName || b.userEmail}</span>
                            {b.walletId ? ` (${b.walletId})` : ""} · Driver:{" "}
                            <span className="text-foreground/90">{b.driverName}</span> (
                            <span className="num">{b.vehiclePlate}</span>) ·{" "}
                            <span className="num">{fmtGcc(Number(b.distanceKm), 1)} km</span> · {b.pickupAddress} →{" "}
                            {b.dropoffAddress}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="num text-[15px] font-bold text-foreground">
                            {fmtGcc(Number(b.totalGcc))} <span className="text-[12px] text-mint">GCC</span>
                          </p>
                          <p className="num text-[11.5px] text-muted-foreground">
                            {b.currency} {fmtGcc(Number(b.totalLocal))} · {fmtUsd(Number(b.totalGcc))}
                          </p>
                          {Number(b.refundedGcc) > 0 && (
                            <p className="num text-[11px] text-amber-300">
                              Refunded {fmtGcc(Number(b.refundedGcc))} GCC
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
                            void printCabVoucher({
                              bookingRef: b.bookingRef,
                              rideOtp: b.rideOtp,
                              bookingScope: b.bookingScope,
                              operatorName: b.operatorName,
                              rideTypeLabel: b.rideTypeLabel,
                              vehicleLabel: b.vehicleLabel,
                              city: b.city,
                              countryCode: b.countryCode,
                              countryName: b.countryName,
                              pickupAddress: b.pickupAddress,
                              dropoffAddress: b.dropoffAddress,
                              pickupDateTime: b.pickupDateTime,
                              distanceKm: fmtGcc(Number(b.distanceKm), 1),
                              passengersCount: b.passengersCount,
                              riderName: b.riderName,
                              riderPhone: b.riderPhone,
                              driverName: b.driverName,
                              vehiclePlate: b.vehiclePlate,
                              vehicleModel: b.vehicleModel,
                              currency: b.currency,
                              totalGcc: fmtGcc(Number(b.totalGcc)),
                              totalUsd: fmtUsd(Number(b.totalGcc)),
                              totalLocal: fmtGcc(Number(b.totalLocal)),
                              status: b.status,
                            })
                          }
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          Print ride pass
                        </Button>

                        {(b.status === "dispatched" || b.status === "on_trip") && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="whitespace-nowrap shrink-0"
                            disabled={update.isPending}
                            onClick={() => update.mutate({ bookingId: b.id, action: "complete" })}
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                            Mark partner settled
                          </Button>
                        )}

                        {b.status !== "cancelled" && (
                          <>
                            {refundConfirmId === b.id ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={update.isPending}
                                  onClick={() => update.mutate({ bookingId: b.id, action: "refund" })}
                                >
                                  Confirm 100% refund ({fmtGcc(Number(b.totalGcc))} GCC)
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
                                onClick={() => setRefundConfirmId(b.id)}
                              >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Issue 100% ride refund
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
