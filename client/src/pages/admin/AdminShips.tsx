import { useMemo, useState } from "react";
import {
  Anchor,
  ArrowRight,
  CheckCircle2,
  Printer,
  Search,
  Ship,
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
  printShipBoardingPass,
  type ShipAddonItem,
  type ShipPassengerItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

function parsePassengers(raw: string): ShipPassengerItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        fullName: String(r.fullName ?? ""),
        passportOrId: String(r.passportOrId ?? ""),
        nationality: String(r.nationality ?? ""),
      };
    });
  } catch {
    return [];
  }
}

function parseAddons(raw: string): ShipAddonItem[] {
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
  if (status === "boarded") return "mint";
  if (status === "checked_in") return "gold";
  return "mint";
}

export default function AdminShips() {
  const utils = trpc.useUtils();
  const list = trpc.shipsAdmin.list.useQuery();
  const catalog = trpc.ships.catalog.useQuery();

  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "checked_in" | "boarded" | "cancelled">("all");
  const [vesselFilter, setVesselFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.shipsAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.shipsAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];
  const vesselTypes = catalog.data?.vesselTypes ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (vesselFilter !== "all" && r.vesselType !== vesselFilter) return false;
      if (!q) return true;
      return `${r.bookingRef} ${r.boardingPassNo} ${r.voyageName} ${r.operatorName} ${r.vesselName} ${r.originPortName} ${r.destPortName} ${r.originCountryCode} ${r.destCountryCode} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, statusFilter, vesselFilter, query]);

  const metrics = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const countriesUsed = new Set(
      active.flatMap((r) => [r.originCountryCode, r.destCountryCode]),
    ).size;
    const passengers = active.reduce((sum, r) => sum + Number(r.passengersCount), 0);
    const totalGcc = active.reduce((sum, r) => sum + Number(r.totalGcc), 0);
    const totalUsd = active.reduce((sum, r) => sum + Number(r.totalUsd), 0);
    return {
      totalBookings: rows.length,
      activeBookings: active.length,
      passengers,
      countriesUsed,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global maritime clearing ledger…" />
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
          eyebrow="Global maritime clearing"
          title="Sea ships, cruises & ferries"
          description={`Monitor and settle ocean voyages, ferries, river cruises, expeditions, and yacht charters across ${COUNTRIES.length} countries (${catalog.data?.ports.length ?? 205} terminals · ${catalog.data?.operators.length ?? 32} operators).`}
        />

        {/* KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total bookings", value: String(metrics.totalBookings), hint: `${metrics.activeBookings} active` },
            { label: "Passengers carried", value: String(metrics.passengers), hint: `${metrics.countriesUsed} / ${COUNTRIES.length} countries` },
            { label: "Settled GCC", value: `${fmtCompact(metrics.totalGcc)} GCC`, hint: "Net of refunds" },
            { label: "Settled USD eq.", value: fmtUsd(metrics.totalUsd), hint: "Passage, add-ons & dues" },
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
          <PanelHeader title="Maritime passenger register" subtitle={`${filtered.length} matching bookings`} />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ref, IMO pass, voyage, vessel, port, consumer, wallet ID…"
                  className="pl-8"
                />
              </div>
              <select
                value={vesselFilter}
                onChange={(e) => setVesselFilter(e.target.value)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="all">All vessel types</option>
                {vesselTypes.map((vt) => (
                  <option key={vt.id} value={vt.id}>
                    {vt.label}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="all">All statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="checked_in">Checked in</option>
                <option value="boarded">Boarded</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Ship className="h-5 w-5" />}
                title="No maritime bookings found"
                body="Consumer cruise, ferry, river cruise, expedition, and yacht bookings across all 195 countries will appear here as they settle."
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border bg-background/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[13.5px] font-bold text-foreground">
                            {r.bookingRef}
                          </span>
                          <Badge tone={statusTone(r.status)}>
                            {r.status.replace(/_/g, " ")}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            Pass {r.boardingPassNo}
                          </span>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">
                          {r.voyageName} — {r.operatorName}
                        </p>
                        <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                          <span>{r.originPortName} ({r.originCountryCode})</span>
                          <ArrowRight className="h-3 w-3" />
                          <span>{r.destPortName} ({r.destCountryCode})</span>
                          <span>·</span>
                          <span>{r.departureDate}</span>
                          <span>·</span>
                          <span>{r.cabinLabel}</span>
                          <span>·</span>
                          <span>{r.passengersCount} guest(s)</span>
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {r.userName || "Member"} ({r.userEmail}) · Wallet{" "}
                          <span className="font-mono">{r.walletId || "—"}</span>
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
                          printShipBoardingPass({
                            bookingRef: r.bookingRef,
                            boardingPassNo: r.boardingPassNo,
                            voyageName: r.voyageName,
                            operatorName: r.operatorName,
                            vesselName: r.vesselName,
                            vesselType: r.vesselType,
                            originPortName: r.originPortName,
                            originCountryCode: r.originCountryCode,
                            destPortName: r.destPortName,
                            destCountryCode: r.destCountryCode,
                            departureDate: r.departureDate,
                            returnDate: r.returnDate,
                            tripType: r.tripType,
                            cabinLabel: r.cabinLabel,
                            distanceNm: Number(r.distanceNm),
                            durationLabel: r.durationLabel,
                            passengers: parsePassengers(r.passengersJson),
                            addons: parseAddons(r.addonsJson),
                            baseFareUsd: fmtUsd(Number(r.baseFareUsd)),
                            addonsSubtotalUsd: fmtUsd(Number(r.addonsSubtotalUsd)),
                            portFeeUsd: fmtUsd(Number(r.portFeeUsd)),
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
                        Print boarding pass
                      </Button>

                      {r.status === "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ bookingId: r.id, action: "check_in" })}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                          Check in
                        </Button>
                      )}

                      {(r.status === "confirmed" || r.status === "checked_in") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ bookingId: r.id, action: "board" })}
                        >
                          <Anchor className="mr-1.5 h-3.5 w-3.5 text-gold-soft" />
                          Mark boarded
                        </Button>
                      )}

                      {r.status !== "cancelled" && (
                        refundConfirmId === r.id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={update.isPending}
                              onClick={() => update.mutate({ bookingId: r.id, action: "refund" })}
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
