import { useMemo, useState } from "react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, ErrorNote, Loading, PageTitle, Panel, PanelHeader } from "@/components/gcc/ui";
import { COUNTRIES, QUALITY_PARAMETERS } from "@shared/gcc";

/** Page 8 — the 15-parameter country quality index. */
export default function AdminQualityIndex() {
  const utils = trpc.useUtils();
  const [country, setCountry] = useState("IN");
  const rows = trpc.admin.quality.useQuery({ countryCode: country });
  const setScore = trpc.admin.setQuality.useMutation({
    onSuccess: () => utils.admin.quality.invalidate(),
  });
  const [error, setError] = useState<string | null>(null);

  const byParam = useMemo(() => {
    const map = new Map<number, number>();
    for (const r of rows.data ?? []) map.set(r.parameterNo, r.score);
    return map;
  }, [rows.data]);

  const scored = QUALITY_PARAMETERS.filter((_, i) => byParam.has(i + 1));
  const average =
    scored.length > 0
      ? scored.reduce((a, _, i) => a + (byParam.get(i + 1) ?? 0), 0) / scored.length
      : 0;

  async function onSave(parameterNo: number, value: string) {
    setError(null);
    const score = Number(value);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setError("A score must be a whole number between 0 and 100.");
      return;
    }
    try {
      await setScore.mutateAsync({ countryCode: country, parameterNo, score: Math.round(score) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the score.");
    }
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Country quality"
          title="Quality index"
          description="Fifteen parameters scored 0–100 for each country. The index is what the platform reports on living standards across the 195 countries."
        />

        <Panel>
          <PanelHeader
            title="Country"
            subtitle="Pick a country to score its fifteen parameters."
            action={
              <Badge tone={scored.length === 15 ? "mint" : "muted"}>
                {scored.length}/15 scored · avg {average.toFixed(0)}
              </Badge>
            }
          />
          <div className="px-5 py-4">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="h-9 w-full max-w-sm rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </Panel>

        {error && <ErrorNote>{error}</ErrorNote>}

        <Panel>
          <PanelHeader title="Parameters" subtitle="Enter a score and press save." />
          {rows.isLoading ? (
            <Loading />
          ) : (
            <div className="divide-y divide-border">
              {QUALITY_PARAMETERS.map((p, i) => {
                const no = i + 1;
                const current = byParam.get(no);
                return (
                  <div key={p} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                    <span className="num w-6 shrink-0 text-[11.5px] text-muted-foreground">
                      {String(no).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{p}</span>
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-mint"
                        style={{ width: `${current ?? 0}%` }}
                      />
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={current ?? ""}
                      onBlur={(e) => {
                        if (e.target.value !== "" && Number(e.target.value) !== current) {
                          onSave(no, e.target.value);
                        }
                      }}
                      className="num h-8 w-16 rounded-md border border-input bg-card px-2 text-[12.5px]"
                      placeholder="—"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
