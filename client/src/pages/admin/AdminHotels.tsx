import { useMemo, useState } from "react";
import {
  BedDouble,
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
import { printHotelVoucher } from "@/lib/print";
import { fmtCompact, fmtGcc, fmtUsd } from "@shared/gcc";

export default function AdminHotels() {
  const utils = trpc.useUtils();
  const list = trpc.hotelsAdmin.list.useQuery();
  const catalog = trpc.hotels.catalog.useQuery();

  const [scopeFilter, setScopeFilter] = useState<"all" | "international" | "domestic">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "confirmed" | "checked_in" | "completed" | "cancelled">("all");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.hotelsAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.hotelsAdmin.list.invalidate();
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
      return `${r.confirmationCode} ${r.pinCode} ${r.chainName} ${r.propertyName} ${r.city} ${r.countryName} ${r.leadGuestName} ${r.guestIdDoc} ${r.userName} ${r.userEmail} ${r.walletId}`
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
      totalBookings: rows.length,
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
        <Loading label="Loading global hotels & motels hospitality clearing ledger…" />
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
          eyebrow="Global hospitality clearing"
          title="Hotels, motels & stay reservations"
          description={`Oversee domestic and international accommodation settlements across ${catalog.data?.chains.length ?? 24} global hospitality networks and ${catalog.data?.properties.length ?? 39} partner properties worldwide.`}
        />

        {actionError && <ErrorNote>{actionError}</ErrorNote>}

        {/* ── Hospitality Operations KPIs ─────────────────────────────── */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Total stay vouchers
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">{metrics.totalBookings}</p>
            <p className="num mt-1.5 text-[12px] text-muted-foreground">
              {metrics.activeCount} non-cancelled reservations
            </p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              International vs domestic
            </p>
            <p className="display mt-2 text-[28px] leading-none text-mint">
              {metrics.intlCount} / {metrics.domCount}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">Active Intl / Domestic stays</p>
          </Panel>

          <Panel className="p-5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Hospitality volume settled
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
              Connected hospitality groups
            </p>
            <p className="display mt-2 text-[28px] leading-none text-foreground">
              {catalog.data?.chains.length ?? 24}
            </p>
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              Hotels, highway motels, resorts &amp; hostels
            </p>
          </Panel>
        </div>

        {/* ── Hospitality Register ─────────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Hospitality voucher & check-in register"
            subtitle="Complete settled stays after guest checkout or issue 100% refunds for property disputes or overbookings."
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
                  placeholder="Search ref, PIN, guest, hotel, motel, city…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["all", "confirmed", "checked_in", "completed", "cancelled"] as const).map((st) => (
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
                icon={<BedDouble className="h-5 w-5" />}
                title="No matching hospitality reservations"
                body="Consumer hotel, motel, resort, and apartment reservations settled through GCC Wallet will appear here."
              />
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filtered.map((b) => {
                  const tone =
                    b.status === "checked_in" || b.status === "completed"
                      ? "mint"
                      : b.status === "confirmed"
                        ? "gold"
                        : "warn";

                  return (
                    <div key={b.id} className="space-y-2.5 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="num text-[14px] font-bold text-mint">{b.confirmationCode}</span>
                            <span className="num text-[12px] text-muted-foreground">PIN {b.pinCode}</span>
                            <Badge tone={tone}>{b.status.replace("_", " ")}</Badge>
                            <Badge tone="muted">{b.bookingScope}</Badge>
                            <Badge tone="muted">{b.propertyType.replace("_", " ")}</Badge>
                          </div>
                          <p className="text-[14.5px] font-semibold text-foreground">
                            {b.propertyName} ({b.stars}★) — {b.city}, {b.countryCode}
                          </p>
                          <p className="text-[12px] text-muted-foreground">
                            Member: <span className="text-foreground/90">{b.userName || b.userEmail}</span>
                            {b.walletId ? ` (${b.walletId})` : ""} · Lead guest:{" "}
                            <span className="text-foreground/90">{b.leadGuestName}</span> ({b.guestIdDoc}) ·{" "}
                            <span className="num text-foreground/90">
                              {b.checkInDate} → {b.checkOutDate}
                            </span>{" "}
                            ({b.nights}N · {b.roomsCount}R) · {b.roomNumber || "At desk"}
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
                            void printHotelVoucher({
                              confirmationCode: b.confirmationCode,
                              pinCode: b.pinCode,
                              bookingScope: b.bookingScope,
                              chainName: b.chainName,
                              propertyName: b.propertyName,
                              propertyType: b.propertyType,
                              stars: b.stars,
                              city: b.city,
                              countryCode: b.countryCode,
                              countryName: b.countryName,
                              checkInDate: b.checkInDate,
                              checkOutDate: b.checkOutDate,
                              nights: b.nights,
                              roomsCount: b.roomsCount,
                              guestsCount: b.guestsCount,
                              roomLabel: b.roomLabel,
                              boardLabel: b.boardLabel,
                              leadGuestName: b.leadGuestName,
                              guestIdDoc: b.guestIdDoc,
                              roomNumber: b.roomNumber,
                              specialRequest: b.specialRequest,
                              currency: b.currency,
                              totalGcc: fmtGcc(Number(b.totalGcc)),
                              totalUsd: fmtUsd(Number(b.totalGcc)),
                              totalLocal: fmtGcc(Number(b.totalLocal)),
                              status: b.status,
                            })
                          }
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          Print confirmation voucher
                        </Button>

                        {(b.status === "confirmed" || b.status === "checked_in") && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="whitespace-nowrap shrink-0"
                              disabled={update.isPending}
                              onClick={() => update.mutate({ bookingId: b.id, action: "complete" })}
                            >
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                              Mark checked-out / completed
                            </Button>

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
                                Issue 100% hospitality refund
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
