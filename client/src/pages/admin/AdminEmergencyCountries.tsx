import { useMemo, useState } from "react";
import { ArrowUpDown, Download, Globe2, Search, Users, Zap } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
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
import { fmtCompact, fmtGcc } from "@shared/gcc";

/**
 * §6.1 — the 2-trillion ceiling, country by country.
 *
 * The Emergency fund page releases for ONE country at a time, which is the right
 * shape for the action. This is the register an administrator plans with: all
 * 195 countries side by side, each with its ceiling, what it has drawn this year,
 * what is left, and how many accounts are there to receive a release.
 *
 * The reason this page exists at all: a ceiling that is only visible one country
 * at a time is a ceiling that quietly runs out. Here a country at 100% is a row
 * you can see, not a refusal you discover when a release fails.
 *
 * Every country is listed, including the ones with nothing released. A country
 * missing from the list would read as "no ceiling", and the ceiling is the same
 * 2 trillion for all of them.
 */
export default function AdminEmergencyCountries() {
  const utils = trpc.useUtils();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const yearNum = Number(year) || new Date().getFullYear();

  const data = trpc.admin.emergencyByCountry.useQuery({ year: yearNum });
  const summary = trpc.admin.summary.useQuery();

  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("all");
  const [sort, setSort] = useState<"released" | "remaining" | "accounts" | "name">("released");
  const [onlyTouched, setOnlyTouched] = useState(false);

  // The release panel, for the country selected in the table.
  const [selected, setSelected] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    credited: number;
    creditedAccounts: number;
    unplaced: number;
    countryCode: string;
    year: number;
  } | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const preview = trpc.admin.emergencyCountry.useQuery(
    { countryCode: selected ?? "IN", year: yearNum },
    { enabled: !!selected },
  );

  const transfer = trpc.admin.transferEmergency.useMutation({
    onSuccess: (r) => {
      setResult(r);
      setError(null);
      utils.admin.emergencyByCountry.invalidate();
      utils.admin.emergency.invalidate();
      utils.admin.summary.invalidate();
      utils.admin.emergencyCountry.invalidate();
    },
    onError: (e) => {
      setResult(null);
      setError(e.message);
    },
  });

  const rows = data.data?.rows ?? [];
  const regions = useMemo(() => {
    const set = new Set(rows.map((r) => r.region));
    return ["all", ...[...set].sort()];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (onlyTouched && r.released <= 0) return false;
      if (region !== "all" && r.region !== region) return false;
      if (!q) return true;
      return r.countryName.toLowerCase().includes(q) || r.countryCode.toLowerCase().includes(q);
    });
    const sorted = [...list];
    if (sort === "released") sorted.sort((a, b) => b.released - a.released);
    else if (sort === "remaining") sorted.sort((a, b) => a.remaining - b.remaining);
    else if (sort === "accounts") sorted.sort((a, b) => b.accounts - a.accounts);
    else sorted.sort((a, b) => a.countryName.localeCompare(b.countryName));
    return sorted;
  }, [rows, search, region, sort, onlyTouched]);

  const p = preview.data;
  const maxReleasable = p?.maxReleasable ?? 0;
  const amountNum = Number(amount) || 0;
  const overCap = amountNum > maxReleasable + 0.0001;

  const st = summary.data?.settings;
  const fundBalance = st ? Number(st.emergencyBalance) : (data.data?.fundBalance ?? 0);

  function selectCountry(code: string) {
    setSelected(code);
    setAmount("");
    setNote("");
    setError(null);
    setResult(null);
  }

  function release() {
    setError(null);
    setResult(null);
    if (!selected) return;
    if (!(amountNum > 0)) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (overCap) {
      setError(
        `One release can place at most ${fmtGcc(maxReleasable, 0)} GCC here — that is the tightest of the fund, the country's remaining 2-trillion allocation and the wallets' headroom.`,
      );
      return;
    }
    transfer.mutate({ countryCode: selected, year: yearNum, amount: amountNum, note: note.trim() || undefined });
  }

  /**
   * Downloads the whole per-country register as CSV. The file is built on the
   * server from the same `emergencyByCountry()` this page reads, so it cannot
   * disagree with the screen — and it is EVERY country, not the filtered view,
   * which the note says out loud so nobody assumes the search narrowed the file.
   */
  async function onExport() {
    setExportError(null);
    setExportNote(null);
    setExporting(true);
    try {
      const res = await utils.client.admin.emergencyByCountryCsv.query({ year: yearNum });
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const name = `gcc-emergency-by-country-${yearNum}-${stamp}.csv`;
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoke on the next tick: Safari cancels the download if the URL dies first.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportNote(
        `Downloaded all ${res.rows.toLocaleString("en-US")} countries for ${res.year} as ${name} — every country, not just the rows on screen.`,
      );
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not build the CSV export.");
    } finally {
      setExporting(false);
    }
  }

  const selectedRow = rows.find((r) => r.countryCode === selected) ?? null;

  return (
    <AppShell variant="admin">
      <div className="space-y-5">
        <PageTitle
          eyebrow="Emergency reserve"
          title="Emergency fund by country"
          description="390 trillion GCC for the 195 countries — a maximum of 2 trillion per country per year. This is every country's ceiling side by side, so a country that has drawn its allocation is a row you can see rather than a refusal you discover."
        />

        {/* The fund's own position, above the register. */}
        <div className="grid gap-3 sm:grid-cols-4">
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Fund remaining</p>
            <p className="display mt-1 text-[19px] text-mint">{fmtCompact(fundBalance)} GCC</p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Released in {yearNum}</p>
            <p className="display mt-1 text-[19px] text-foreground">
              {fmtCompact(data.data?.totalReleased ?? 0)} GCC
            </p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Countries drawn on</p>
            <p className="display mt-1 text-[19px] text-gold-soft">
              {data.data?.countriesTouched ?? 0}
              <span className="text-[13px] text-muted-foreground"> / {data.data?.countries ?? 195}</span>
            </p>
          </Panel>
          <Panel className="px-4 py-3">
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Ceiling per country</p>
            <p className="display mt-1 text-[19px] text-foreground">2T GCC</p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">per year, every country</p>
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
          {/* The register. */}
          <Panel>
            <PanelHeader
              title="Every country's ceiling"
              subtitle="Sorted by what has been released. A country at 100% cannot take another release this year."
              action={
                <Button size="sm" variant="outline" onClick={onExport} disabled={exporting}>
                  <Download className="h-3.5 w-3.5" />
                  {exporting ? "Building…" : "Export CSV"}
                </Button>
              }
            />
            <div className="space-y-3 px-5 py-3">
              {exportError && <ErrorNote>{exportError}</ErrorNote>}
              {exportNote && (
                <p className="rounded-md border border-mint/30 bg-mint/5 px-3 py-2 text-[11.5px] leading-snug text-foreground/90">
                  {exportNote}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Find a country"
                    className="pl-8"
                  />
                </div>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-[12.5px] text-foreground"
                >
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r === "all" ? "All regions" : r}
                    </option>
                  ))}
                </select>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-[12.5px] text-foreground"
                >
                  <option value="released">Most released</option>
                  <option value="remaining">Least remaining</option>
                  <option value="accounts">Most accounts</option>
                  <option value="name">Name</option>
                </select>
                <Input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="h-9 w-24"
                  title="Year"
                />
                <button
                  type="button"
                  onClick={() => setOnlyTouched((v) => !v)}
                  className={`rounded-md border px-2.5 py-1.5 text-[11.5px] transition-colors ${
                    onlyTouched
                      ? "border-mint/40 bg-mint/10 text-mint"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {onlyTouched ? "Drawn only" : "Drawn only"}
                </button>
              </div>

              {data.isLoading ? (
                <Loading />
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={<Globe2 className="h-5 w-5" />}
                  title="No country matches"
                  body="Try a different name, or clear the region and the drawn-only filter to see every country."
                />
              ) : (
                <div className="max-h-[560px] overflow-y-auto rounded-lg border border-border">
                  <table className="w-full text-[12px]">
                    <thead className="sticky top-0 z-10 bg-card">
                      <tr className="border-b border-border text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Country</th>
                        <th className="px-2 py-2 text-right font-medium">Released</th>
                        <th className="px-2 py-2 font-medium">Of 2T</th>
                        <th className="px-2 py-2 text-right font-medium">Remaining</th>
                        <th className="px-2 py-2 text-right font-medium">Accts</th>
                        <th className="px-3 py-2 text-right font-medium" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filtered.map((r) => {
                        const full = r.remaining <= 0.0001;
                        const isSel = selected === r.countryCode;
                        return (
                          <tr
                            key={r.countryCode}
                            className={isSel ? "bg-secondary/50" : undefined}
                          >
                            <td className="px-3 py-2">
                              <p className="text-foreground/90">{r.countryName}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {r.countryCode} · {r.region}
                              </p>
                            </td>
                            <td className="num px-2 py-2 text-right text-foreground">
                              {r.released > 0 ? fmtCompact(r.released) : "—"}
                            </td>
                            <td className="px-2 py-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                                <div
                                  className={`h-full rounded-full ${full ? "bg-destructive" : "bg-gold"}`}
                                  style={{ width: `${Math.max(0, Math.min(100, r.usedPercent))}%` }}
                                />
                              </div>
                            </td>
                            <td className="num px-2 py-2 text-right">
                              {full ? (
                                <span className="text-[11px] text-destructive">exhausted</span>
                              ) : (
                                <span className="text-muted-foreground">{fmtCompact(r.remaining)}</span>
                              )}
                            </td>
                            <td className="num px-2 py-2 text-right text-muted-foreground">
                              {r.accounts > 0 ? r.accounts : "—"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => selectCountry(r.countryCode)}
                                disabled={full || r.accounts === 0}
                                title={
                                  full
                                    ? "This country has used its 2-trillion allocation for the year"
                                    : r.accounts === 0
                                      ? "No active account is mapped to this country"
                                      : "Release to this country"
                                }
                                className="rounded px-2 py-1 text-[11px] text-mint hover:bg-mint/10 disabled:cursor-not-allowed disabled:text-muted-foreground/50 disabled:hover:bg-transparent"
                              >
                                Release
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                {filtered.length} of {rows.length} countries shown. A country with no active account has nobody to
                receive a release, so its button is disabled rather than failing on the click.
              </p>
            </div>
          </Panel>

          {/* The release panel for the selected country. */}
          <Panel>
            <PanelHeader
              title={selectedRow ? `Release to ${selectedRow.countryName}` : "Release"}
              subtitle={
                selectedRow
                  ? `${selectedRow.accounts} active account${selectedRow.accounts === 1 ? "" : "s"} · ${fmtCompact(selectedRow.remaining)} GCC left of the 2T ceiling for ${yearNum}`
                  : "Pick a country in the register to release to it."
              }
            />
            {!selectedRow ? (
              <div className="px-5 py-8 text-center text-[12.5px] text-muted-foreground">
                Choose a country on the left. The release credits every active account mapped to it, split equally,
                and is bounded by the fund, the country's remaining ceiling and each wallet's cap.
              </div>
            ) : (
              <div className="space-y-3 px-5 py-4">
                {preview.isLoading ? (
                  <Loading />
                ) : p ? (
                  <div className="space-y-1.5 rounded-lg border border-border bg-secondary/40 px-3 py-2.5">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Users className="h-3 w-3" /> Active accounts
                      </span>
                      <span className="num text-foreground">{p.accounts}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-muted-foreground">Room under the per-account cap</span>
                      <span className="num text-foreground">{fmtCompact(p.headroom)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-muted-foreground">Left of the 2T for {p.year}</span>
                      <span className="num text-foreground">{fmtCompact(p.remaining)}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-border pt-1.5 text-[12px]">
                      <span className="font-medium text-foreground">One release can place</span>
                      <span className="num font-semibold text-mint">{fmtCompact(p.maxReleasable)}</span>
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label className="text-[12px]">Amount to release (GCC)</Label>
                  <Input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={maxReleasable > 0 ? String(maxReleasable) : "0"}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {p && p.accounts > 0 && amountNum > 0
                      ? `Split equally: ${fmtGcc(amountNum / p.accounts, 2)} GCC per account. Accounts already at the cap take less, and the rest is re-split.`
                      : "Leave blank to see the most this country can take in one release."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[12px]">Note (optional)</Label>
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Flood relief, Bihar"
                  />
                </div>

                {error && <ErrorNote>{error}</ErrorNote>}
                {result && (
                  <div className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2.5 text-[12px] leading-relaxed text-mint">
                    <p className="font-semibold">
                      {fmtGcc(result.credited, 2)} GCC credited to {result.creditedAccounts}{" "}
                      {result.creditedAccounts === 1 ? "account" : "accounts"} in {selectedRow.countryName}.
                    </p>
                    {result.unplaced > 0.0001 && (
                      <p className="mt-1 text-mint/80">
                        {fmtGcc(result.unplaced, 2)} GCC could not be placed — those wallets are at their cap. It
                        stayed in the fund.
                      </p>
                    )}
                  </div>
                )}

                <Button
                  type="button"
                  className="w-full"
                  onClick={release}
                  disabled={transfer.isPending || !p || p.accounts === 0 || amountNum <= 0}
                >
                  <Zap className="h-4 w-4" />
                  {transfer.isPending ? "Releasing…" : "Release in one click"}
                </Button>

                <div className="rounded-lg border border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  <p className="flex items-center gap-1.5 font-medium text-foreground">
                    <ArrowUpDown className="h-3 w-3" /> What the ceiling means
                  </p>
                  <p className="mt-1">
                    The 2 trillion is a ceiling for the country for the year, not money in anyone's wallet. A release
                    draws it down; the fund's own balance is separate and is what actually pays. Both are checked on
                    the click, so a stale screen cannot over-release.
                  </p>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <p className="px-1 text-[11.5px] leading-relaxed text-muted-foreground">
          The emergency reserve is a scheme allocation, not a licensed deposit or insurance product. A release credits
          GCC wallets inside this application; it does not move money to a bank account.
        </p>
      </div>
    </AppShell>
  );
}
