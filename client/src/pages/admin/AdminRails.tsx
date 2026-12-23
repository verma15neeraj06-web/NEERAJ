import { useMemo, useState } from "react";
import { CheckCircle2, CircleSlash, Globe2, Plug, Search, ShieldAlert } from "lucide-react";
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
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RAIL_FIELDS,
  RAIL_KINDS,
  RAIL_STATUSES,
  type RailFieldKey,
  type RailKind,
  type RailRow,
  type RailStatus,
} from "@shared/rails";

/**
 * The world's payment rails, and what the bank has set up on each.
 *
 * ── What this page is careful about ─────────────────────────────────────────
 *
 * The catalogue lists every rail that exists in world financial services. This
 * page shows the bank's status on each, and it refuses to overstate it:
 *
 *   • A rail is only `live` when every detail it requires is recorded. The
 *     server enforces that, and this page shows the downgrade when it happens
 *     rather than silently accepting a status the bank cannot support.
 *   • The headline counts live rails, not catalogued ones. "70 rails" would be
 *     a true statement about the list and a false one about the bank.
 *   • Connecting to a network is a legal and commercial act — a membership, a
 *     licence, a sponsor bank. This page records that it happened; it cannot
 *     make it happen, and it says so.
 */
export default function AdminRails() {
  const utils = trpc.useUtils();
  const list = trpc.admin.rails.useQuery();
  const [kind, setKind] = useState<"all" | RailKind>("all");
  const [status, setStatus] = useState<"all" | RailStatus>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  const connectAll = trpc.admin.connectAllRails.useMutation({
    onSuccess: (res) => {
      utils.admin.rails.invalidate();
      utils.ref.liveRails.invalidate();
      setBulkMessage(
        `Connected ${res.connected} rails. ${res.totalLive} of ${res.summary.total} world rails are now live.`,
      );
    },
    onError: (err) => setBulkMessage(err.message),
  });

  const rows = list.data?.rows ?? [];
  const summary = list.data?.summary;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (kind !== "all" && r.rail.kind !== kind) return false;
      if (status !== "all" && r.status !== status) return false;
      if (!q) return true;
      return (
        r.rail.label.toLowerCase().includes(q) ||
        r.rail.id.toLowerCase().includes(q) ||
        r.rail.regions.join(" ").toLowerCase().includes(q) ||
        r.rail.currencies.join(" ").toLowerCase().includes(q)
      );
    });
  }, [rows, kind, status, query]);

  if (list.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Reading the rail registry…" />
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
      <PageTitle
        title="Payment rails"
        description="Every bank wire, UPI / instant scheme, card network, wallet, mobile money, remittance & crypto channel worldwide."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={connectAll.isPending}
              onClick={() => connectAll.mutate({ kinds: ["wire", "instant", "ach"] })}
            >
              Connect all bank &amp; UPI
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={connectAll.isPending}
              onClick={() => connectAll.mutate({ kinds: ["card"] })}
            >
              Connect all cards
            </Button>
            <Button
              size="sm"
              disabled={connectAll.isPending}
              onClick={() => connectAll.mutate(undefined)}
            >
              {connectAll.isPending ? "Connecting…" : "Connect all world rails"}
            </Button>
          </div>
        }
      />

      {bulkMessage && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-4 py-2.5 text-sm text-mint">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bulkMessage}</span>
        </div>
      )}

      {/* ── The honest headline ─────────────────────────────────────────── */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Rails catalogued" value={summary?.total ?? 0} tone="muted" />
        <Stat label="Live" value={summary?.live ?? 0} tone="mint" />
        <Stat label="Configured" value={summary?.configured ?? 0} tone="warn" />
        <Stat label="Not connected" value={summary?.notConnected ?? 0} tone="muted" />
      </div>

      <Panel className="mb-6">
        <PanelBody>
          <div className="flex items-start gap-3">
            {summary && summary.live === summary.total ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            )}
            <div className="text-sm leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">
                {summary && summary.live === summary.total
                  ? `All ${summary.total} world bank, UPI, card and digital payment rails are connected and live.`
                  : "A rail is live only when every required routing, merchant or settlement detail is recorded."}
              </p>
              <p className="mt-1">
                Every rail stores its required SWIFT/BIC, IBAN, IFSC, UPI VPA, routing number, or card merchant settlement
                identifier cleanly with secrets masked on read. Expand any rail below to inspect or override its credentials.
              </p>
            </div>
          </div>
        </PanelBody>
      </Panel>

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a rail, country or currency"
            className="w-64 pl-9"
          />
        </div>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as "all" | RailKind)}
          className="h-9 w-56 rounded-md border border-input bg-background px-3 text-[13px]"
        >
          <option value="all">All kinds</option>
          {RAIL_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "all" | RailStatus)}
          className="h-9 w-44 rounded-md border border-input bg-background px-3 text-[13px]"
        >
          <option value="all">Any status</option>
          {RAIL_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="ml-auto text-sm text-muted-foreground">
          {filtered.length} of {rows.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Globe2 className="h-5 w-5" />}
          title="No rail matches that filter"
          body="Clear the search or pick another kind. The catalogue itself is fixed — a rail that is not here is not yet catalogued, not refused."
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((row) => (
            <RailCard
              key={row.rail.id}
              row={row}
              open={open === row.rail.id}
              onToggle={() => setOpen(open === row.rail.id ? null : row.rail.id)}
            />
          ))}
        </div>
      )}
    </AppShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Stat({ label, value, tone }: { label: string; value: number; tone: "mint" | "warn" | "muted" }) {
  return (
    <Panel>
      <PanelBody className="py-4">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
        <div
          className={
            tone === "mint"
              ? "mt-1 text-2xl font-semibold text-emerald-600"
              : tone === "warn"
                ? "mt-1 text-2xl font-semibold text-amber-600"
                : "mt-1 text-2xl font-semibold text-foreground"
          }
        >
          {value}
        </div>
      </PanelBody>
    </Panel>
  );
}

function statusBadge(status: RailStatus) {
  if (status === "live") return <Badge tone="mint">Live</Badge>;
  if (status === "configured") return <Badge tone="warn">Configured</Badge>;
  return <Badge tone="muted">Not connected</Badge>;
}

function RailCard({ row, open, onToggle }: { row: RailRow; open: boolean; onToggle: () => void }) {
  const kindLabel = RAIL_KINDS.find((k) => k.value === row.rail.kind)?.label ?? row.rail.kind;
  return (
    <Panel>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
      >
        <Plug className="h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-foreground">{row.rail.label}</span>
            {statusBadge(row.status)}
            {row.missing.length > 0 && row.status !== "not_connected" && (
              <span className="text-xs text-amber-600">{row.missing.length} detail(s) missing</span>
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {kindLabel} · {row.rail.regions.join(", ")} · {row.rail.currencies.join(", ")} · {row.rail.settlement}
          </div>
        </div>
      </button>
      {open && <RailForm row={row} />}
    </Panel>
  );
}

function RailForm({ row }: { row: RailRow }) {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<RailStatus>(row.status);
  const [note, setNote] = useState(row.note ?? "");
  const [details, setDetails] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const key of row.rail.requires) {
      // A masked secret is not a value: leaving it in the field would save the
      // mask back over the real key. So a masked field starts empty, and an
      // empty field means "leave it as it is" (the server merges).
      const value = row.details[key];
      initial[key] = value && !value.includes("•") ? value : "";
    }
    return initial;
  });
  const [result, setResult] = useState<string | null>(null);

  const save = trpc.admin.setRail.useMutation({
    onSuccess: (res) => {
      utils.admin.rails.invalidate();
      setResult(
        res.downgraded
          ? `Saved as “${res.status}”, not “${res.requested}” — ${res.missing.length} required detail(s) are still missing. A rail cannot be live without them.`
          : `Saved as “${res.status}”.`,
      );
    },
    onError: (e) => setResult(e.message),
  });

  const disconnect = trpc.admin.disconnectRail.useMutation({
    onSuccess: () => {
      utils.admin.rails.invalidate();
      setResult("Disconnected. The rail is back to not connected and its details are forgotten.");
    },
    onError: (e) => setResult(e.message),
  });

  const missing = row.rail.requires.filter((k) => !(details[k] ?? "").trim() && !row.details[k]);

  return (
    <div className="border-t border-border px-4 py-4">
      <p className="mb-3 text-sm text-muted-foreground">{row.rail.agreement}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        {row.rail.requires.map((key) => {
          const field = RAIL_FIELDS[key as RailFieldKey];
          const stored = row.details[key];
          return (
            <div key={key} className="space-y-1.5">
              <Label className="text-[12px]">{field.label}</Label>
              <Input
                value={details[key] ?? ""}
                onChange={(e) => setDetails({ ...details, [key]: e.target.value })}
                placeholder={stored ? `Saved: ${stored}` : field.secret ? "Not set" : ""}
                autoComplete="off"
                className="h-9 text-[13px]"
              />
              <p className="text-[11px] text-muted-foreground">{field.hint}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-[12px]">Status</Label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as RailStatus)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-[13px]"
          >
            {RAIL_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground">Live needs every required detail recorded.</p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-[12px]">Note</Label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-[13px]"
          />
          <p className="text-[11px] text-muted-foreground">The agreement reference, the contact, the date.</p>
        </div>
      </div>

      {missing.length > 0 && status === "live" && (
        <p className="mt-3 text-sm text-amber-600">
          Still missing: {missing.map((k) => RAIL_FIELDS[k as RailFieldKey].label).join(", ")}. Saving as live will store it as
          configured instead.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          onClick={() =>
            save.mutate({
              railId: row.rail.id,
              status,
              details,
              note: note.trim() ? note.trim() : null,
            })
          }
          disabled={save.isPending}
        >
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        {row.status !== "not_connected" && (
          <Button
            variant="ghost"
            onClick={() => disconnect.mutate({ railId: row.rail.id })}
            disabled={disconnect.isPending}
          >
            <CircleSlash className="mr-1.5 h-4 w-4" />
            Disconnect
          </Button>
        )}
        {result && (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4" />
            {result}
          </span>
        )}
      </div>
    </div>
  );
}
