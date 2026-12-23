import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Printer, Ruler } from "lucide-react";
import { Coin } from "@/components/gcc/Coin";
import { WorldMap } from "@/components/gcc/WorldMap";
import { Badge, PageTitle, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { BANKNOTE_SPECS, banknoteSerial, fmtGcc } from "@shared/gcc";
import { noteImageUrl } from "@/lib/currency";
import { PAPERS, printCoinSheet, printNote, printNoteSheet, type PaperId } from "@/lib/print";

/**
 * The coin and banknote designs, as real printable artwork (§1.1, §6.9).
 *
 * Admin only — the route is wrapped in <AdminOnly>. The note faces are the
 * supplied note artwork, tinted per denomination; the coin faces are the
 * supplied coin photographs. Sizes are set in millimetres and the sheet is
 * printed at a chosen paper size (A2/A3/A4/A5/Letter), through the browser's
 * own PDF dialog.
 */

/** ISO 216 note proportions: 2:1, the shape of the supplied artwork. */
const NOTE_RATIO = 0.5;

export default function Currency() {
  const [country, setCountry] = useState("IN");
  const [state, setState] = useState("MP");
  const [paper, setPaper] = useState<PaperId>("A4");
  const [noteW, setNoteW] = useState(160);
  const [noteH, setNoteH] = useState(80);
  const [coinMm, setCoinMm] = useState(60);

  const paperSpec = PAPERS.find((p) => p.id === paper) ?? PAPERS[2];

  /** Keep the note at the artwork's 2:1 shape when the width changes. */
  function setWidth(mm: number) {
    const w = Math.max(40, Math.min(paperSpec.w - 20, mm));
    setNoteW(w);
    setNoteH(Math.round(w * NOTE_RATIO));
  }
  function setHeight(mm: number) {
    const h = Math.max(20, Math.min((paperSpec.h - 40) / 2, mm));
    setNoteH(h);
    setNoteW(Math.round(h / NOTE_RATIO));
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Admin console
          </Link>
          <div className="flex items-center gap-2">
            <Badge tone="gold">Admin only</Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => printCoinSheet(country, state, paper, coinMm)}
            >
              <Printer className="h-3.5 w-3.5" />
              Coin sheet
            </Button>
            <Button size="sm" onClick={() => printNoteSheet(country, state, paper, noteW, noteH)}>
              <Printer className="h-3.5 w-3.5" />
              All banknotes
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <PageTitle
          eyebrow="Currency design"
          title="The coin and the notes"
          description="The Global Consumer Coin carries the numeral 1 in green metallic tones on the obverse and a world map on the reverse. Nine banknote denominations follow, each in its own colour with a standard-length key on both faces."
        />

        {/* ── print settings ─────────────────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Print settings"
            subtitle="Set the note size in millimetres and the paper the PDF is laid out for."
            action={
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                <Ruler className="h-3.5 w-3.5" />
                {paperSpec.w} × {paperSpec.h} mm
              </span>
            }
          />
          <PanelBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground/90">Country code</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))}
                  className="num h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground/90">State code</label>
                <input
                  value={state}
                  onChange={(e) => setState(e.target.value.toUpperCase().slice(0, 2))}
                  className="num h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground/90">Note width (mm)</label>
                <input
                  type="number"
                  min={40}
                  max={paperSpec.w - 20}
                  value={noteW}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="num h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground/90">Note height (mm)</label>
                <input
                  type="number"
                  min={20}
                  max={Math.round((paperSpec.h - 40) / 2)}
                  value={noteH}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="num h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-foreground/90">Coin diameter (mm)</label>
                <input
                  type="number"
                  min={20}
                  max={Math.min(paperSpec.w - 40, 120)}
                  value={coinMm}
                  onChange={(e) => setCoinMm(Math.max(20, Number(e.target.value)))}
                  className="num h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                />
              </div>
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
            </div>

            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              The note keeps the artwork's 2:1 shape — changing the width sets the height, and the other
              way round. The sheet is laid out for {paper} ({paperSpec.w} × {paperSpec.h} mm); in the
              browser's print dialog choose “Save as PDF” and match the paper size to {paper}.
            </p>
          </PanelBody>
        </Panel>

        {/* ── the coin ───────────────────────────────────────────────────── */}
        <Panel className="overflow-hidden">
          <PanelHeader
            title="The coin"
            subtitle="§1.1 — obverse: numeral 1, green metallic. Reverse: world map."
            action={<Badge tone="gold">1 GCC = 2.5 USD</Badge>}
          />
          <div className="relative">
            <WorldMap className="pointer-events-none absolute inset-0 h-full w-full" opacity={0.1} />
            <div className="relative grid gap-8 px-6 py-10 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:items-center">
              <div className="flex flex-col items-center gap-3">
                {/* One coin, both faces — the full 360° turn reveals the reverse.
                    Sized with clamp() so it is large on a desktop and still fits a
                    phone: 240px floor, 30vw in between, 360px ceiling. */}
                <div className="gcc-currency-coin aspect-square w-[clamp(240px,30vw,360px)]">
                  <Coin size={360} fluid className="drop-shadow-2xl" />
                </div>
                <p className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground">
                  Obverse &amp; reverse
                </p>
                <p className="max-w-[320px] text-center text-[12.5px] leading-relaxed text-muted-foreground">
                  A single coin turning a full 360° on its axis: the numeral 1 in green metallic tones on the
                  obverse, the world map of the 195 issuing countries on the reverse.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-card/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">Obverse</p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    The numeral 1 in green metallic tones, the rim in brushed gold, the milled edge struck
                    around the face.
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-soft">Reverse</p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    A world map across the face, marking the 195 countries the coin is issued in.
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card/60 p-4 sm:col-span-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    For print
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    The printable sheet below lays both faces flat, side by side, so a printed coin is never
                    caught mid-turn.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Panel>

        {/* ── the notes ──────────────────────────────────────────────────── */}
        <div>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">Banknotes</h2>
              <p className="text-[12px] text-muted-foreground">
                Nine denominations, each in its own colour · identifier{" "}
                <span className="num">{banknoteSerial(country || "IN", state || "MP", 1, 1)}</span>
              </p>
            </div>
            <span className="num text-[11.5px] text-muted-foreground">
              {noteW} × {noteH} mm
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {BANKNOTE_SPECS.map((spec) => (
              <Panel key={spec.denomination} className="overflow-hidden">
                <div className="relative bg-secondary/40 p-3">
                  <img
                    src={noteImageUrl(spec.denomination, "front")}
                    alt={`${spec.denomination} GCC note, front`}
                    className="w-full rounded-[3px] shadow-sm ring-1 ring-black/10"
                    style={{ aspectRatio: "2 / 1", objectFit: "cover" }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">
                      {spec.denomination} GCC
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {fmtGcc(spec.denomination * 2.5)} USD · {spec.color}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      printNote(spec, country || "IN", state || "MP", paper, noteW, noteH)
                    }
                  >
                    <Printer className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                </div>
              </Panel>
            ))}
          </div>
        </div>

        <p className="pb-6 text-center text-[11.5px] leading-relaxed text-muted-foreground">
          These are the platform's own currency designs. They are not legal tender in any country and are
          not issued by a central bank.
        </p>
      </main>
    </div>
  );
}
