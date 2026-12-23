import { useState } from "react";
import { Building2, Plus, Trash2 } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COUNTRIES, COUNTRY_BY_CODE, SECTORS } from "@shared/gcc";
import {
  CUSTOM_SECTOR_VALUE,
  resolveSector,
  sectorOptions,
  sectorProblem,
} from "@shared/partners";

/** §3.5 — the service sectors, platforms and companies that accept GCC. */
export default function AdminPartners() {
  const utils = trpc.useUtils();
  const partners = trpc.admin.partners.useQuery();
  const add = trpc.admin.addPartner.useMutation({
    onSuccess: () => {
      utils.admin.partners.invalidate();
      setForm((f) => ({ ...f, name: "" }));
    },
  });
  const remove = trpc.admin.removePartner.useMutation({
    onSuccess: () => utils.admin.partners.invalidate(),
  });

  const [form, setForm] = useState({ name: "", sector: SECTORS[0], countryCode: "IN", acceptsGcc: true });
  // The manual-entry path. `custom` holds what was typed; it is only used when
  // the select is on the custom option, so switching back to a listed sector
  // does not silently submit the typed text.
  const [custom, setCustom] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const sector = resolveSector(form.sector, custom);
    if (!sector) {
      setError(sectorProblem(form.sector === CUSTOM_SECTOR_VALUE ? custom : form.sector)?.message ?? "Enter a sector.");
      return;
    }
    try {
      await add.mutateAsync({ ...form, sector });
      setCustom("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the partner.");
    }
  }

  const rows = partners.data ?? [];
  // The options are the built-in list PLUS every sector already in use, so a
  // sector typed once is selectable next time rather than retyped into a
  // near-duplicate.
  const options = sectorOptions(rows.map((r) => r.sector));

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Acceptance network"
          title="Partners"
          description="The service sectors, platforms and companies that accept the Global Consumer Coin. The list and its status are what consumers see."
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="Add a partner" subtitle="Name, sector and country. The sector may be chosen from the list or typed in." />
            <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  placeholder="Company or platform"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Sector</Label>
                <select
                  value={form.sector}
                  onChange={(e) => setForm((f) => ({ ...f, sector: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {options.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value={CUSTOM_SECTOR_VALUE}>Other — type a sector…</option>
                </select>
                {form.sector === CUSTOM_SECTOR_VALUE && (
                  <Input
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                    placeholder="Type the sector"
                    maxLength={80}
                    className="mt-1.5"
                  />
                )}
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Choose a listed sector, or pick “Other” and type one. A sector you type is added to this
                  list for next time.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Country</Label>
                <select
                  value={form.countryCode}
                  onChange={(e) => setForm((f) => ({ ...f, countryCode: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-foreground/90">
                <input
                  type="checkbox"
                  checked={form.acceptsGcc}
                  onChange={(e) => setForm((f) => ({ ...f, acceptsGcc: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[#12a150]"
                />
                Accepts GCC today
              </label>

              {error && <ErrorNote>{error}</ErrorNote>}

              <Button type="submit" className="w-full" disabled={add.isPending}>
                <Plus className="h-4 w-4" />
                {add.isPending ? "Adding…" : "Add partner"}
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Acceptance list"
              subtitle={`${rows.length} partner${rows.length === 1 ? "" : "s"} · ${rows.filter((r) => r.acceptsGcc).length} accepting GCC`}
            />
            {partners.isLoading ? (
              <Loading />
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title="No partners yet"
                body="Add the first company or platform that accepts the coin. Consumers see this list, with each partner's status."
              />
            ) : (
              <div className="divide-y divide-border">
                {rows.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">{p.name}</p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {p.sector} · {COUNTRY_BY_CODE[p.countryCode]?.name ?? p.countryCode}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={p.acceptsGcc ? "mint" : "muted"}>
                        {p.acceptsGcc ? "accepts GCC" : "not accepting"}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => remove.mutate({ id: p.id })}
                        aria-label={`Remove ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
