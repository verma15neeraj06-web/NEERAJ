import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Printer,
  Search,
  Ticket,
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
import { printCinemaTicket, type CinemaSnackItem } from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

function parseSeats(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

function parseSnacks(raw: string): CinemaSnackItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sku: String(r.sku ?? ""),
        name: String(r.name ?? ""),
        portionLabel: String(r.portionLabel ?? ""),
        quantity: Number(r.quantity ?? 1),
        unitPriceUsd: Number(r.unitPriceUsd ?? 0),
        lineTotalUsd: Number(r.lineTotalUsd ?? 0),
      };
    });
  } catch {
    return [];
  }
}

export default function AdminCinemas() {
  const utils = trpc.useUtils();
  const list = trpc.cinemasAdmin.list.useQuery();
  const catalog = trpc.cinemas.catalog.useQuery();

  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "checked_in" | "cancelled">("all");
  const [chainFilter, setChainFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.cinemasAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.cinemasAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];
  const chains = catalog.data?.chains ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (chainFilter !== "ALL" && r.chainCode !== chainFilter) return false;
      if (!q) return true;
      return `${r.bookingRef} ${r.entryCode} ${r.movieTitle} ${r.chainName} ${r.theaterName} ${r.city} ${r.countryName} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, statusFilter, chainFilter, query]);

  const metrics = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const countriesUsed = new Set(active.map((r) => r.countryCode)).size;
    const seatsSold = active.reduce((s, r) => s + Number(r.seatCount), 0);
    const totalGcc = active.reduce((s, r) => s + Number(r.totalGcc), 0);
    const totalUsd = active.reduce((s, r) => s + Number(r.totalUsd), 0);
    return {
      totalBookings: rows.length,
      activeBookings: active.length,
      countriesUsed,
      seatsSold,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global cinema & Cinépolis clearing ledger…" />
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
          eyebrow="Global entertainment clearing"
          title="Cinema theaters & Cinépolis bookings"
          description={`Monitor and settle ticket bookings across all ${COUNTRIES.length} countries (${catalog.data?.theaters.length ?? 205} multiplexes · ${catalog.data?.cinepolisCount ?? 0} Cinépolis locations · ${chains.length} global chains).`}
        />

        {/* KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total bookings", value: String(metrics.totalBookings), hint: `${metrics.activeBookings} active` },
            { label: "Seats issued", value: String(metrics.seatsSold), hint: `${metrics.countriesUsed} / ${COUNTRIES.length} countries` },
            { label: "Settled GCC", value: `${fmtCompact(metrics.totalGcc)} GCC`, hint: "Net of refunds" },
            { label: "Settled USD eq.", value: fmtUsd(metrics.totalUsd), hint: "Box office + snacks" },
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
          <PanelHeader title="Box office register" subtitle={`${filtered.length} matching bookings`} />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ref, movie, Cinépolis, country, consumer, wallet ID…"
                  className="pl-8"
                />
              </div>
              <select
                value={chainFilter}
                onChange={(e) => setChainFilter(e.target.value)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="ALL">All chains</option>
                {chains.map((ch) => (
                  <option key={ch.code} value={ch.code}>
                    {ch.name}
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
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Ticket className="h-5 w-5" />}
                title="No cinema bookings found"
                body="Consumer movie ticket purchases across all 195 countries will appear here as they settle."
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((r) => {
                  const seats = parseSeats(r.seatsJson);
                  return (
                    <div key={r.id} className="rounded-lg border border-border bg-background/40 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[13.5px] font-bold text-foreground">
                              {r.bookingRef}
                            </span>
                            <Badge
                              tone={
                                r.status === "cancelled"
                                  ? "warn"
                                  : r.status === "checked_in"
                                    ? "mint"
                                    : "gold"
                              }
                            >
                              {r.status.replace(/_/g, " ")}
                            </Badge>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              PIN {r.entryCode}
                            </span>
                          </div>
                          <p className="text-[13.5px] font-semibold text-foreground">
                            {r.movieTitle} ({r.formatLabel}) — {r.chainName}
                          </p>
                          <p className="text-[12px] text-muted-foreground">
                            {r.theaterName} ({r.city}, {r.countryName}) · {r.showDate} {r.showtime} · Seats{" "}
                            <span className="font-mono text-foreground">{seats.join(", ")}</span>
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
                            printCinemaTicket({
                              bookingRef: r.bookingRef,
                              entryCode: r.entryCode,
                              chainName: r.chainName,
                              theaterName: r.theaterName,
                              city: r.city,
                              countryCode: r.countryCode,
                              countryName: r.countryName,
                              movieTitle: r.movieTitle,
                              movieRating: r.movieRating,
                              language: r.language,
                              formatLabel: r.formatLabel,
                              showDate: r.showDate,
                              showtime: r.showtime,
                              screenName: r.screenName,
                              seats,
                              snacks: parseSnacks(r.snacksJson),
                              ticketSubtotalUsd: fmtUsd(Number(r.ticketSubtotalUsd)),
                              snacksSubtotalUsd: fmtUsd(Number(r.snacksSubtotalUsd)),
                              bookingFeeUsd: fmtUsd(Number(r.bookingFeeUsd)),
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
                          Print ticket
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
