import { useState } from "react";
import { Printer, Ruler } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Badge, Loading, PageTitle, Panel, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { BANKNOTE_SPECS, banknoteSerial, fmtGcc } from "@shared/gcc";
import { noteImageUrl } from "@/lib/currency";
import { PAPERS, printNote, printNoteSheet, type NoteSizes, type PaperId } from "@/lib/print";

const DEFAULT_W = 160;
const DEFAULT_H = 80;

/** §6.9 — the nine denominations, each printable front and back as a PDF. */
export default function AdminBanknotes() {
  const notes = trpc.admin.banknotes.useQuery();
  const [country, setCountry] = useState("IN");
  const [state, setState] = useState("MP");
  const [paper, setPaper] = useState<PaperId>("A4");
  /** Each denomination keeps its own print size, in millimetres. */
  const [sizes, setSizes] = useState<NoteSizes>(() =>
    Object.fromEntries(BANKNOTE_SPECS.map((s) => [s.denomination, { w: DEFAULT_W, h: DEFAULT_H }])),
  );

  const paperSpec = PAPERS.find((p) => p.id === paper) ?? PAPERS[2];
  const maxW = paperSpec.w - 20;

  const sizeOf = (denomination: number) => sizes[denomination] ?? { w: DEFAULT_W, h: DEFAULT_H };

  const setWidth = (denomination: number, mm: number) => {
    const w = Math.max(40, Math.min(maxW, mm));
    setSizes((prev) => ({ ...prev, [denomination]: { w, h: Math.round(w / 2) } }));
  };
  const setHeight = (denomination: number, mm: number) => {
    const h = Math.max(20, mm);
    setSizes((prev) => ({ ...prev, [denomination]: { w: Math.round(h * 2), h } }));
  };

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Currency"
          title="Banknotes"
          description="Denominations 1, 2, 5, 10, 20, 50, 100, 200 and 500 in their own colours. Each note prints front and back with a standard-length key and the GCN identifier."
        />

        <Panel>
          <PanelHeader
            title="Issue parameters"
            subtitle="The identifier is GCN-CC-SS-00000-00001 — country, state, denomination, serial."
          />
          <div className="flex flex-wrap items-end gap-3 px-5 py-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-foreground/90">Country code</label>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))}
                className="num h-9 w-24 rounded-md border border-input bg-card px-3 text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-foreground/90">State code</label>
              <input
                value={state}
                onChange={(e) => setState(e.target.value.toUpperCase().slice(0, 2))}
                className="num h-9 w-24 rounded-md border border-input bg-card px-3 text-[13px]"
              />
            </div>
            <p className="num pb-2 text-[12px] text-muted-foreground">
              Preview: {banknoteSerial(country || "IN", state || "MP", 1, 1)}
            </p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Print size"
            subtitle="Each denomination has its own size in millimetres. Set the paper the PDF is laid out for."
            action={
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <Ruler className="h-3.5 w-3.5" />
                {paperSpec.w} × {paperSpec.h} mm
              </span>
            }
          />
          <div className="flex flex-wrap items-end gap-3 px-5 py-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-foreground/90">Print PDF paper size</label>
              <div className="flex flex-wrap gap-1.5">
                {PAPERS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaper(p.id)}
                    className={`rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      paper === p.id
                        ? "border-mint/50 bg-primary/15 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {p.id}
                  </button>
                ))}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mb-0.5"
              onClick={() => printNoteSheet(country || "IN", state || "MP", paper, DEFAULT_W, DEFAULT_H, sizes)}
            >
              <Printer className="h-3.5 w-3.5" />
              All nine, front and back
            </Button>
          </div>
        </Panel>

        {notes.isLoading ? (
          <Loading />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {BANKNOTE_SPECS.map((spec) => {
              const row = (notes.data ?? []).find((n) => n.denomination === spec.denomination);
              const sz = sizeOf(spec.denomination);
              return (
                <Panel key={spec.denomination} className="overflow-hidden">
                  <img
                    src={noteImageUrl(spec.denomination, "front")}
                    alt={`${spec.denomination} GCC banknote, front`}
                    className="block h-auto w-full"
                  />
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-[13px] font-semibold text-foreground">{spec.denomination} GCC</p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {fmtGcc(spec.denomination * 2.5)} USD · {row ? "issued" : "not yet issued"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone="muted">{spec.color}</Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          printNote(spec, country || "IN", state || "MP", paper, sz.w, sz.h)
                        }
                      >
                        <Printer className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-3 border-t border-border px-4 py-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Width (mm)
                      </label>
                      <input
                        type="number"
                        min={40}
                        max={maxW}
                        value={sz.w}
                        onChange={(e) => setWidth(spec.denomination, Number(e.target.value))}
                        className="num h-8 w-20 rounded-md border border-input bg-card px-2 text-[12.5px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Height (mm)
                      </label>
                      <input
                        type="number"
                        min={20}
                        value={sz.h}
                        onChange={(e) => setHeight(spec.denomination, Number(e.target.value))}
                        className="num h-8 w-20 rounded-md border border-input bg-card px-2 text-[12.5px]"
                      />
                    </div>
                    <span className="num pb-1.5 text-[11.5px] text-muted-foreground">
                      {sz.w} × {sz.h} mm
                    </span>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}

        <Panel>
          <PanelHeader title="Note register" subtitle="The nine denominations held in the currency table." />
          <div className="divide-y divide-border">
            {(notes.data ?? []).map((n) => (
              <div key={n.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="num text-[12.5px] text-foreground">
                  {n.denomination} GCC · {n.color}
                </span>
                <span className="num text-[11.5px] text-muted-foreground">{n.serial}</span>
              </div>
            ))}
            {(notes.data ?? []).length === 0 && (
              <p className="px-5 py-6 text-[13px] text-muted-foreground">
                No denominations in the register yet.
              </p>
            )}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
