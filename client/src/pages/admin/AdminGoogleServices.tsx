import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  PauseCircle,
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
import {
  printDigitalServiceReceipt,
  type DigitalServiceAddonItem,
} from "@/lib/print";
import { COUNTRIES, fmtCompact, fmtGcc } from "@shared/gcc";

const fmtUsdRaw = (n: number): string =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function parseAddons(raw: string): DigitalServiceAddonItem[] {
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
  if (status === "cancelled" || status === "suspended") return "warn";
  if (status === "provisioned") return "mint";
  return "gold";
}

export default function AdminGoogleServices() {
  const utils = trpc.useUtils();
  const list = trpc.googleServicesAdmin.list.useQuery();
  const catalog = trpc.googleServices.catalog.useQuery();

  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "provisioned" | "suspended" | "cancelled">("all");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const update = trpc.googleServicesAdmin.update.useMutation({
    onSuccess: () => {
      setRefundConfirmId(null);
      setActionError(null);
      utils.googleServicesAdmin.list.invalidate();
    },
    onError: (e) => setActionError(e.message),
  });

  const rows = list.data ?? [];
  const providers = catalog.data?.providers ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (providerFilter !== "ALL" && r.providerCode !== providerFilter) return false;
      if (!q) return true;
      return `${r.orderRef} ${r.licenseKey} ${r.serviceName} ${r.planName} ${r.providerName} ${r.targetAccountEmail} ${r.countryName} ${r.userName} ${r.userEmail} ${r.walletId}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, statusFilter, providerFilter, query]);

  const metrics = useMemo(() => {
    const active = rows.filter((r) => r.status !== "cancelled");
    const countriesUsed = new Set(active.map((r) => r.countryCode)).size;
    const totalUnits = active.reduce((sum, r) => sum + Number(r.quantity), 0);
    const totalGcc = active.reduce((sum, r) => sum + Number(r.totalGcc), 0);
    const totalUsd = active.reduce((sum, r) => sum + Number(r.totalUsd), 0);
    return {
      totalOrders: rows.length,
      activeOrders: active.length,
      totalUnits,
      countriesUsed,
      totalGcc,
      totalUsd,
    };
  }, [rows]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading global Google & digital services clearing ledger…" />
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
          eyebrow="Global cloud & digital clearing"
          title="Google Services & digital subscriptions"
          description={`Provision, manage, and settle Google Workspace, Cloud, One, YouTube, Play, Ads, Maps API, Fi, Fiber, Pixel, and global SaaS orders across ${COUNTRIES.length} countries (${catalog.data?.plans.length ?? 26} plans · ${providers.length} providers).`}
        />

        {/* KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total orders", value: String(metrics.totalOrders), hint: `${metrics.activeOrders} active` },
            { label: "Seats / units issued", value: String(metrics.totalUnits), hint: `${metrics.countriesUsed} / ${COUNTRIES.length} countries` },
            { label: "Settled GCC", value: `${fmtCompact(metrics.totalGcc)} GCC`, hint: "Net of refunds" },
            { label: "Settled USD eq.", value: fmtUsdRaw(metrics.totalUsd), hint: "Plans, add-ons & DST/VAT" },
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
          <PanelHeader title="License & subscription register" subtitle={`${filtered.length} matching orders`} />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search order ref, license key, Google service, target email, country, wallet ID…"
                  className="pl-8"
                />
              </div>
              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="ALL">All providers</option>
                {providers.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="provisioned">Provisioned</option>
                <option value="suspended">Suspended</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<Cloud className="h-5 w-5" />}
                title="No digital service orders found"
                body="Consumer bookings for Google Services and global cloud subscriptions across all 195 countries will appear here as they settle."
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
                          <span className="font-mono text-[11px] text-gold-soft">{r.licenseKey}</span>
                        </div>
                        <p className="text-[13.5px] font-semibold text-foreground">
                          {r.serviceName} — {r.planName} ({r.providerName})
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {r.quantity} unit(s) · {r.billingCycle.replace("_", " ")} · Target:{" "}
                          <span className="font-mono text-foreground">{r.targetAccountEmail}</span>
                        </p>
                        <p className="text-[11.5px] text-muted-foreground">
                          {r.countryName} ({r.countryCode}) · {r.billingEntity} · {r.userName || "Member"} ({r.userEmail}) · Wallet{" "}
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
                          printDigitalServiceReceipt({
                            orderRef: r.orderRef,
                            licenseKey: r.licenseKey,
                            providerName: r.providerName,
                            serviceName: r.serviceName,
                            planName: r.planName,
                            billingCycle: r.billingCycle,
                            quantity: Number(r.quantity),
                            countryCode: r.countryCode,
                            countryName: r.countryName,
                            billingEntity: r.billingEntity,
                            cloudRegion: r.cloudRegion,
                            targetAccountEmail: r.targetAccountEmail,
                            organizationName: r.organizationName,
                            domainName: r.domainName,
                            startDate: r.startDate,
                            renewalDate: r.renewalDate,
                            addons: parseAddons(r.addonsJson),
                            planSubtotalUsd: fmtUsdRaw(Number(r.planSubtotalUsd)),
                            addonsSubtotalUsd: fmtUsdRaw(Number(r.addonsSubtotalUsd)),
                            taxLabel: r.taxLabel,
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

                      {(r.status === "active" || r.status === "suspended") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "provision" })}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                          Mark provisioned
                        </Button>
                      )}

                      {(r.status === "active" || r.status === "provisioned") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => update.mutate({ orderId: r.id, action: "suspend" })}
                        >
                          <PauseCircle className="mr-1.5 h-3.5 w-3.5 text-gold-soft" />
                          Suspend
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
