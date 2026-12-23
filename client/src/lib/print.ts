import {
  BANK_SWIFT_CODE,
  BANKNOTE_SPECS,
  banknoteSerial,
  idCardEffectiveExpiry,
  idCardEffectiveValidity,
  idCardPhotoExpiry,
} from "@shared/gcc";
import { coinImageUrl, noteImageUrl } from "@/lib/currency";

/**
 * Printable artwork for the coin and the banknotes (§1.1, §6.9).
 *
 * These live outside the page component so the page keeps a single default
 * export (a page that also exports helpers breaks React Fast Refresh). Every
 * sheet is laid out for a chosen paper size and printed through the browser's
 * own PDF dialog — the platform has no server-side PDF renderer.
 *
 * The bank's SWIFT/BIC is printed ON the artwork itself, not only in the page
 * around it: a note or coin sheet that leaves the building has to carry the code
 * a sender needs, and it reads the same `BANK_SWIFT_CODE` constant as the login
 * screen and the deposit instructions, so the printed code cannot drift from the
 * one shown on screen.
 *
 * The HTML is built by the exported `*Html` functions, which return a string and
 * touch no browser API — that is what lets the test suite assert the code is
 * really on the sheet. The `print*` wrappers only open a window and print.
 */

/** Paper sizes in millimetres, portrait. */
export const PAPERS = [
  { id: "A2", w: 420, h: 594 },
  { id: "A3", w: 297, h: 420 },
  { id: "A4", w: 210, h: 297 },
  { id: "A5", w: 148, h: 210 },
  { id: "Letter", w: 216, h: 279 },
] as const;

export type PaperId = (typeof PAPERS)[number]["id"];

async function assetToPrintDataUrl(url: string, maxDim = 512): Promise<string> {
  if (typeof window === "undefined" || !url) return url;
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return url;
    const blob = await res.blob();
    // Rasterize large PNG artwork cleanly into a crisp bounded square so
    // print spoolers never drop or timeout on oversized assets.
    if (typeof createImageBitmap === "function") {
      try {
        const bmp = await createImageBitmap(blob);
        const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
        const w = Math.max(1, Math.round(bmp.width * scale));
        const h = Math.max(1, Math.round(bmp.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bmp, 0, 0, w, h);
          bmp.close();
          return canvas.toDataURL("image/png");
        }
        bmp.close();
      } catch {
        // Fall through to FileReader below
      }
    }
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

async function waitImagesReady(doc: Document): Promise<void> {
  const imgs = Array.from(doc.images);
  await Promise.race([
    Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        if (typeof img.decode === "function") {
          try {
            await img.decode();
          } catch {
            /* ignore decode errors */
          }
        }
      }),
    ),
    new Promise<void>((resolve) => setTimeout(resolve, 8000)),
  ]);
}

function openPrint(html: string, _w = 900, _h = 1000) {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("gcc-print-frame");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "gcc-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => iframe.remove(), 500);
  };
  win.addEventListener("afterprint", cleanup, { once: true });

  void waitImagesReady(doc).then(() => {
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        cleanup();
      }
      // Fallback cleanup if the browser omits afterprint inside an iframe.
      setTimeout(cleanup, 60_000);
    }, 150);
  });
}

function paperCss(paper: PaperId) {
  return `@page { size: ${paper}; margin: 12mm; }`;
}

/** A sheet with both coin faces at the chosen diameter, plus the specification. */
export function coinSheetHtml(
  country: string,
  state: string,
  paper: PaperId = "A4",
  coinMm = 60,
): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Global Consumer Coin — coin sheet</title>
<style>
  ${paperCss(paper)}
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; }
  h1 { font-size: 15px; letter-spacing: .18em; text-transform: uppercase; margin: 0 0 2mm; }
  .meta { font-size: 10.5px; color: #4a6b58; margin-bottom: 10mm; }
  .row { display: flex; gap: 14mm; align-items: flex-start; margin-bottom: 12mm; }
  .row img { width: ${coinMm}mm; height: ${coinMm}mm; display: block; }
  .cap { font-size: 9px; letter-spacing: .2em; text-transform: uppercase; color: #4a6b58; margin-top: 3mm; text-align: center; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 4mm; }
  td { padding: 5px 0; border-bottom: 1px solid #d8e6dd; }
  td:first-child { width: 40%; color: #4a6b58; }
  .swift { font-family: ui-monospace, monospace; letter-spacing: .06em; }
  .foot { margin-top: 10mm; border-top: 1px solid #d8e6dd; padding-top: 3mm; font-size: 9px; color: #6b8577; }
</style></head><body>
  <h1>Global Consumer Coin — coin design</h1>
  <p class="meta">Obverse: numeral 1 in green metallic tones. Reverse: world map. 1 GCC = 2.5 USD. Coin ${coinMm} mm · ${paper} sheet · SWIFT/BIC <span class="swift">${BANK_SWIFT_CODE}</span>.</p>
  <div class="row">
    <div><img src="${coinImageUrl("obverse")}" alt="obverse"><div class="cap">Obverse</div></div>
    <div><img src="${coinImageUrl("reverse")}" alt="reverse"><div class="cap">Reverse</div></div>
  </div>
  <table>
    <tr><td>Denomination</td><td>1 GCC</td></tr>
    <tr><td>Value</td><td>2.5 USD</td></tr>
    <tr><td>Obverse</td><td>Numeral 1, green metallic, brushed-gold rim, milled edge</td></tr>
    <tr><td>Reverse</td><td>World map, 195 countries</td></tr>
    <tr><td>Diameter</td><td>${coinMm} mm</td></tr>
    <tr><td>Issuing country / state</td><td>${country} / ${state}</td></tr>
    <tr><td>SWIFT / BIC</td><td class="swift">${BANK_SWIFT_CODE}</td></tr>
    <tr><td>Issued</td><td>${new Date().toLocaleDateString("en-GB")}</td></tr>
  </table>
  <p class="foot">Design artwork for the Global Consumer Coin platform. Not legal tender; not issued by a central bank.</p>
</body></html>`;
}

/** A note's printed size in millimetres. */
export type NoteSize = { w: number; h: number };

/** Per-denomination print sizes, keyed by denomination. */
export type NoteSizes = Record<number, NoteSize>;

/** The size a denomination prints at: its own entry when set, else the fallback. */
export function noteSizeFor(sizes: NoteSizes | undefined, denomination: number, fallbackW: number, fallbackH: number): NoteSize {
  const s = sizes?.[denomination];
  return s && Number.isFinite(s.w) && Number.isFinite(s.h) ? s : { w: fallbackW, h: fallbackH };
}

/** One sheet with every denomination, front and back, at the chosen mm size (or per-denomination sizes). */
export function noteSheetHtml(
  country: string,
  state: string,
  paper: PaperId = "A4",
  noteW = 160,
  noteH = 80,
  sizes?: NoteSizes,
): string {
  const notes = BANKNOTE_SPECS.map((s) => {
    const sz = noteSizeFor(sizes, s.denomination, noteW, noteH);
    return noteBlock(s, country, state, sz.w, sz.h);
  }).join("");
  const sizeLine = sizes
    ? BANKNOTE_SPECS.map((s) => {
        const sz = noteSizeFor(sizes, s.denomination, noteW, noteH);
        return `${s.denomination}: ${sz.w} \u00d7 ${sz.h} mm`;
      }).join(" \u00b7 ")
    : `${noteW} \u00d7 ${noteH} mm`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>GCC banknotes</title>
<style>
  ${paperCss(paper)}
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; }
  h1 { font-size: 14px; letter-spacing: .18em; text-transform: uppercase; margin: 0 0 2mm; }
  .meta { font-size: 10px; color: #4a6b58; margin-bottom: 6mm; }
  .pair { display: flex; gap: 4mm; margin-bottom: 4mm; page-break-inside: avoid; }
  .face { position: relative; border-radius: 2mm; overflow: hidden; }
  .face img { width: 100%; height: 100%; display: block; object-fit: cover; }
  .lbl { position: absolute; left: 2mm; bottom: 1.5mm; font-size: 6.5px; letter-spacing: .18em; text-transform: uppercase; color: #fff; text-shadow: 0 0 2px rgba(0,0,0,.6); }
  .den { position: absolute; right: 2mm; top: 1.5mm; font-size: 9px; font-weight: 800; color: #fff; text-shadow: 0 0 2px rgba(0,0,0,.6); }
  .key { position: absolute; left: 2mm; top: 1.5mm; font-family: ui-monospace, monospace; font-size: 6px; color: #fff; text-shadow: 0 0 2px rgba(0,0,0,.6); }
  .swift { position: absolute; right: 2mm; bottom: 1.5mm; font-family: ui-monospace, monospace; font-size: 5.5px; letter-spacing: .06em; color: #fff; text-shadow: 0 0 2px rgba(0,0,0,.6); }
  .foot { margin-top: 4mm; border-top: 1px solid #d8e6dd; padding-top: 2mm; font-size: 8px; color: #6b8577; }
</style></head><body>
  <h1>Global Consumer Coin — banknotes</h1>
  <p class="meta">Denominations 1, 2, 5, 10, 20, 50, 100, 200 and 500 · front and back · ${sizeLine} · ${paper} sheet · identifier GCN-${country}-${state}-00000-00001 · SWIFT/BIC ${BANK_SWIFT_CODE}</p>
  ${notes}
  <p class="foot">Design artwork for the Global Consumer Coin platform. Not legal tender; not issued by a central bank.</p>
</body></html>`;
}

function noteBlock(
  spec: { denomination: number; color: string; hex: string },
  country: string,
  state: string,
  w: number,
  h: number,
) {
  const serial = banknoteSerial(country, state, spec.denomination, 1);
  const key = `KEY-${country}-${state}-${String(spec.denomination).padStart(3, "0")}-${serial.slice(-5)}`;
  const face = (label: string, side: "front" | "back") => `
    <div class="face" style="width: ${w}mm; height: ${h}mm;">
      <img src="${noteImageUrl(spec.denomination, side)}" alt="${spec.denomination} GCC ${side}">
      <span class="key">${key}</span>
      <span class="den">${spec.denomination}</span>
      <span class="lbl">${label} · ${spec.color}</span>
      <span class="swift">SWIFT ${BANK_SWIFT_CODE}</span>
    </div>`;
  return `<div class="pair">${face("Front", "front")}${face("Back", "back")}</div>`;
}

/** A single denomination, front and back, on its own sheet. */
export function noteHtml(
  spec: { denomination: number; color: string; hex: string },
  country: string,
  state: string,
  paper: PaperId = "A4",
  noteW = 160,
  noteH = 80,
): string {
  const serial = banknoteSerial(country, state, spec.denomination, 1);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${serial}</title>
<style>
  ${paperCss(paper)}
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; }
  h1 { font-size: 15px; letter-spacing: .16em; text-transform: uppercase; margin: 0 0 2mm; }
  .meta { font-size: 10.5px; color: #4a6b58; margin-bottom: 8mm; }
  .face { position: relative; width: ${noteW}mm; height: ${noteH}mm; border-radius: 3mm; overflow: hidden; margin-bottom: 6mm; }
  .face img { width: 100%; height: 100%; display: block; object-fit: cover; }
  .lbl { position: absolute; left: 3mm; bottom: 2mm; font-size: 7.5px; letter-spacing: .18em; text-transform: uppercase; color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.7); }
  .den { position: absolute; right: 3mm; top: 2mm; font-size: 12px; font-weight: 800; color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.7); }
  .key { position: absolute; left: 3mm; top: 2mm; font-family: ui-monospace, monospace; font-size: 7px; color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.7); }
  .swift { position: absolute; right: 3mm; bottom: 2mm; font-family: ui-monospace, monospace; font-size: 7px; letter-spacing: .06em; color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.7); }
  .foot { font-size: 9px; color: #6b8577; border-top: 1px solid #d8e6dd; padding-top: 3mm; }
</style></head><body>
  <h1>Global Consumer Coin — ${spec.denomination} GCC banknote</h1>
  <p class="meta">${spec.color} · ${noteW} × ${noteH} mm · ${paper} sheet · identifier ${serial} · standard-length key on both faces · SWIFT/BIC ${BANK_SWIFT_CODE}</p>
  ${["front", "back"]
    .map(
      (side) => `<div class="face">
        <img src="${noteImageUrl(spec.denomination, side as "front" | "back")}" alt="${spec.denomination} GCC ${side}">
        <span class="key">KEY-${country}-${state}-${String(spec.denomination).padStart(3, "0")}-${serial.slice(-5)}</span>
        <span class="den">${spec.denomination}</span>
        <span class="lbl">${side === "front" ? "Front" : "Back"} · ${spec.color}</span>
        <span class="swift">SWIFT ${BANK_SWIFT_CODE}</span>
      </div>`,
    )
    .join("")}
  <p class="foot">Design artwork for the Global Consumer Coin platform. Not legal tender; not issued by a central bank.</p>
</body></html>`;
}

/** Open the coin sheet in a print window. */
export function printCoinSheet(country: string, state: string, paper: PaperId = "A4", coinMm = 60) {
  openPrint(coinSheetHtml(country, state, paper, coinMm));
}

/** Open the all-denominations sheet in a print window. */
export function printNoteSheet(
  country: string,
  state: string,
  paper: PaperId = "A4",
  noteW = 160,
  noteH = 80,
  sizes?: NoteSizes,
) {
  openPrint(noteSheetHtml(country, state, paper, noteW, noteH, sizes), 1000, 1200);
}

/** Open one denomination's sheet in a print window. */
export function printNote(
  spec: { denomination: number; color: string; hex: string },
  country: string,
  state: string,
  paper: PaperId = "A4",
  noteW = 160,
  noteH = 80,
) {
  openPrint(noteHtml(spec, country, state, paper, noteW, noteH));
}

// ─────────────────────────────────────────────────────────────────────────────
// Member Photo ID card
//
// A CR80 card (85.6 × 54 mm — the size of a bank card), front and back. The front
// carries the member's photograph, name, designation, card number, the coin
// branding and a QR code; the back carries the verification address, the bank's
// SWIFT/BIC and the official contact addresses.
//
// The QR code is generated by the caller and passed in as an SVG string, because
// `qrcode` is asynchronous and this function must stay pure — that is what lets
// the test suite assert what the printed card actually contains.
// ─────────────────────────────────────────────────────────────────────────────

export type IdCardData = {
  cardNumber: string;
  printedName: string;
  designation?: string | null;
  walletId?: string | null;
  countryCode?: string | null;
  issuedAt?: string | Date | null;
  /** When the card stops being valid; printed on both faces. */
  expiresAt?: string | Date | null;
  /**
   * When the photograph on file was last replaced. The photograph has its own
   * five-year clock, and a card whose photo has lapsed is not valid even when
   * its own date has not passed — so the printed expiry is the EARLIER of the
   * two, and the photo's own date is printed beside it.
   */
  photoUpdatedAt?: string | Date | null;
  revision?: number;
  status?: string;
  /** Absolute URL of the member's photograph, or null for the placeholder. */
  photoUrl?: string | null;
  /** Optional preloaded obverse/reverse coin URLs (or data URLs for print). */
  coinObverseUrl?: string;
  coinReverseUrl?: string;
  /** The verification URL the QR code encodes. */
  verifyUrl: string;
  /** The QR code as an inline SVG string. */
  qrSvg: string;
  supportEmail: string;
  adminEmail: string;
  /** Personal details printed on the card. A missing value prints a dash. */
  fatherName?: string | null;
  age?: number | null;
  sex?: string | null;
  bloodGroup?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  countryName?: string | null;
};

/** The card's own dimensions, in millimetres (ISO/IEC 7810 ID-1). */
export const ID_CARD_MM = { w: 85.6, h: 54 } as const;

function idCardFace(d: IdCardData, side: "front" | "back"): string {
  const issued =
    d.issuedAt instanceof Date
      ? d.issuedAt.toLocaleDateString("en-GB")
      : d.issuedAt
        ? new Date(d.issuedAt).toLocaleDateString("en-GB")
        : new Date().toLocaleDateString("en-GB");

  // The expiry printed is the date the card ACTUALLY stops being valid: its own
  // expiry, or its photograph's five-year clock, whichever comes first. A card
  // that printed "valid until 2031" while its photo lapsed in 2029 would be a
  // card that lies about itself. A card with no date at all (an older row)
  // prints "—" rather than a date it does not have.
  const effective = idCardEffectiveExpiry(d.expiresAt, d.photoUpdatedAt);
  const expires = effective ? effective.toLocaleDateString("en-GB") : "—";
  const photoExpiry = idCardPhotoExpiry(d.photoUpdatedAt);
  const photoExpires = photoExpiry ? photoExpiry.toLocaleDateString("en-GB") : "—";
  const validity = idCardEffectiveValidity(d.expiresAt, d.photoUpdatedAt);
  const expired = validity === "expired";

  const obvUrl = d.coinObverseUrl || coinImageUrl("obverse");
  const revUrl = d.coinReverseUrl || coinImageUrl("reverse");

  const fullAddress = [d.address, d.city, d.state, d.countryName || d.countryCode].filter(Boolean).join(", ") || "—";

  if (side === "back") {
    return `
    <div class="card card--back">
      <div class="bk-top">
        <img class="bk-coin" src="${revUrl}" alt="Global Consumer Coin rear">
        <div>
          <p class="bk-brand">Global Consumers Coins</p>
          <p class="bk-sub">Member identification card · Reverse</p>
        </div>
      </div>
      <p class="bk-line">This card identifies the holder as a member of the Global Consumers Coins scheme. It is not a payment card, credit card or government ID, and carries no monetary value.</p>
      <div class="bk-grid">
        <div class="bk-cell"><span class="bk-k">Card no.</span> <span class="mono">${d.cardNumber}</span></div>
        <div class="bk-cell"><span class="bk-k">Wallet</span> <span class="mono">${d.walletId ?? "—"}</span></div>
        <div class="bk-cell"><span class="bk-k">Father</span> <span>${d.fatherName || "—"}</span></div>
        <div class="bk-cell"><span class="bk-k">Age / Sex · Blood</span> <span>${d.age != null ? d.age : "—"} / ${d.sex || "—"} · ${d.bloodGroup || "—"}</span></div>
        <div class="bk-cell"><span class="bk-k">Issued</span> <span>${issued}${d.revision && d.revision > 1 ? ` · rev ${d.revision}` : ""}</span></div>
        <div class="bk-cell"><span class="bk-k">Expires · Photo</span> <span class="mono">${expires} · ${photoExpires}</span></div>
        <div class="bk-cell bk-full"><span class="bk-k">Address</span> <span>${fullAddress}</span></div>
        <div class="bk-cell"><span class="bk-k">SWIFT / BIC</span> <span class="mono">${BANK_SWIFT_CODE}</span></div>
        <div class="bk-cell"><span class="bk-k">Country</span> <span>${d.countryName || d.countryCode || "—"}</span></div>
        <div class="bk-cell bk-full"><span class="bk-k">Customer support</span> <span class="bk-email">${d.supportEmail}</span></div>
        <div class="bk-cell bk-full"><span class="bk-k">Administrator</span> <span class="bk-email">${d.adminEmail}</span></div>
      </div>
      <p class="bk-foot">Verify: ${d.verifyUrl}</p>
    </div>`;
  }

  return `
    <div class="card card--front">
      <div class="fr-head">
        <img class="fr-coin" src="${obvUrl}" alt="Global Consumer Coin front">
        <div class="fr-headtext">
          <p class="fr-brand">Global Consumers Coins</p>
          <p class="fr-sub">Member photo ID card · Front</p>
        </div>
      </div>
      <div class="fr-body">
        <div class="fr-photo">
          ${
            d.photoUrl
              ? `<img src="${d.photoUrl}" alt="Member photograph">`
              : `<div class="fr-photo-empty">PHOTO</div>`
          }
        </div>
        <div class="fr-details">
          <p class="fr-name">${d.printedName}</p>
          ${d.designation ? `<p class="fr-desig">${d.designation}</p>` : ""}
          <p class="fr-label">Member wallet</p>
          <p class="fr-wallet mono">${d.walletId ?? "—"}</p>
          <p class="fr-label">Card number</p>
          <p class="fr-number mono">${d.cardNumber}</p>
          <p class="fr-label">Father's name</p>
          <p class="fr-wallet">${d.fatherName || "—"}</p>
          <p class="fr-label">Age / Sex · Blood group</p>
          <p class="fr-wallet">${d.age != null ? d.age : "—"} / ${d.sex || "—"} · ${d.bloodGroup || "—"}</p>
        </div>
        <div class="fr-qr">${d.qrSvg}</div>
      </div>
      <div class="fr-foot">
        <span>Issued ${issued}</span>
        <span>Expires ${expires}</span>
        <span>Photo ${photoExpires}</span>
        <span class="mono">${BANK_SWIFT_CODE}</span>
        <span>${d.status === "revoked" ? "REVOKED" : expired ? "EXPIRED" : "Valid"}</span>
      </div>
    </div>`;
}

/** The printable sheet: the card's front and back, at true CR80 size. */
export function idCardHtml(d: IdCardData, paper: PaperId = "A4"): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${d.cardNumber} — member photo ID card</title>
<style>
  ${paperCss(paper)}
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  @media print {
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
  }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .card {
    position: relative; width: ${ID_CARD_MM.w}mm; height: ${ID_CARD_MM.h}mm;
    border-radius: 3.2mm; overflow: hidden; page-break-inside: avoid;
    margin-bottom: 6mm; color: #eaf6ef;
    background-color: #0b2419;
    background-image: linear-gradient(135deg, #07130e 0%, #0d2a1d 55%, #123a27 100%);
    border: 0.4mm solid #c9a227;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  /* ── front ── */
  .fr-head { display: flex; align-items: center; gap: 2.4mm; padding: 2.6mm 3.4mm 1.6mm; }
  .fr-coin {
    width: 8.5mm; height: 8.5mm; display: block; object-fit: contain; border-radius: 50%;
    -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
  }
  .fr-brand { margin: 0; font-size: 8.4px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #e6c65c; }
  .fr-sub { margin: 0.4mm 0 0; font-size: 6.2px; letter-spacing: .16em; text-transform: uppercase; color: #8fb8a2; }
  .fr-body { display: flex; gap: 2.6mm; padding: 0 3.4mm; align-items: flex-start; }
  .fr-photo {
    width: 20mm; height: 25mm; border-radius: 1.6mm; overflow: hidden; flex: 0 0 auto;
    background: #0a1c14; border: 0.3mm solid #2c5a44;
  }
  .fr-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .fr-photo-empty {
    width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
    font-size: 6px; letter-spacing: .2em; color: #4d7a63;
  }
  .fr-details { flex: 1 1 auto; min-width: 0; }
  .fr-name { margin: 0; font-size: 10.4px; font-weight: 700; line-height: 1.15; color: #ffffff; }
  .fr-desig { margin: 0.6mm 0 0; font-size: 6.6px; color: #9fd0b6; }
  .fr-label { margin: 1.1mm 0 0.2mm; font-size: 5.2px; letter-spacing: .18em; text-transform: uppercase; color: #6f9a84; }
  .fr-number { margin: 0; font-size: 7.4px; font-weight: 700; color: #e6c65c; letter-spacing: .02em; }
  .fr-wallet { margin: 0; font-size: 6.4px; color: #cfe6da; }
  .fr-qr { flex: 0 0 auto; width: 17mm; height: 17mm; background: #e8f2ec; border-radius: 1.2mm; padding: 1mm; }
  .fr-qr svg { width: 100%; height: 100%; display: block; }
  .fr-foot {
    position: absolute; left: 0; right: 0; bottom: 0; display: flex; justify-content: space-between;
    padding: 1.4mm 3.4mm; font-size: 5.6px; letter-spacing: .1em; text-transform: uppercase;
    color: #8fb8a2; background: rgba(0,0,0,.28); border-top: 0.3mm solid #1f4a36;
    -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
  }
  /* ── back ── */
  .card--back {
    padding: 2.4mm 3.2mm 2mm; position: relative; overflow: hidden;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .bk-top, .bk-line, .bk-grid, .bk-foot { position: relative; z-index: 1; }
  .bk-top { display: flex; align-items: center; gap: 2mm; margin-bottom: 1mm; }
  .bk-coin {
    width: 8mm; height: 8mm; display: block; object-fit: contain; border-radius: 50%;
    -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
  }
  .bk-brand { margin: 0; font-size: 7.6px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #e6c65c; }
  .bk-sub { margin: 0.2mm 0 0; font-size: 5.4px; letter-spacing: .15em; text-transform: uppercase; color: #8fb8a2; }
  .bk-line { margin: 0 0 1mm; font-size: 4.9px; line-height: 1.25; color: #b9d6c6; }
  .bk-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45mm 2.4mm; font-size: 5.1px; line-height: 1.25; color: #dcefe4;
  }
  .bk-cell {
    padding: 0.35mm 0; border-bottom: 0.18mm solid #1f4a36;
    word-break: break-word; overflow-wrap: anywhere;
  }
  .bk-full { grid-column: 1 / -1; }
  .bk-k { color: #7fa894; margin-right: 0.8mm; }
  .bk-email { word-break: break-all; }
  .bk-foot { margin: 0.8mm 0 0; font-size: 4.7px; color: #7fa894; word-break: break-all; }
</style></head><body>
  ${idCardFace(d, "front")}
  ${idCardFace(d, "back")}
</body></html>`;
}

/** Open the card in a print window. The QR code and coin artwork are preloaded first. */
export async function printIdCard(d: Omit<IdCardData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const [qrSvg, coinObverseUrl, coinReverseUrl, photoDataUrl] = await Promise.all([
    QRCode.toString(d.verifyUrl, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#04140c", light: "#e8f2ec" },
    }),
    assetToPrintDataUrl(d.coinObverseUrl || coinImageUrl("obverse"), 512),
    assetToPrintDataUrl(d.coinReverseUrl || coinImageUrl("reverse"), 512),
    d.photoUrl ? assetToPrintDataUrl(d.photoUrl, 640) : Promise.resolve(null),
  ]);
  openPrint(
    idCardHtml(
      {
        ...d,
        qrSvg,
        coinObverseUrl,
        coinReverseUrl,
        photoUrl: photoDataUrl ?? d.photoUrl,
      },
      paper,
    ),
    900,
    1000,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// International Banking Wallet Statement
// ─────────────────────────────────────────────────────────────────────────────

function escHtml(v: string | number | null | undefined): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type WalletStatementEntry = {
  date: string;
  kind: string;
  detail: string;
  amount: string;
  balanceAfter: string;
};

export type WalletStatementData = {
  holderName: string;
  walletId: string;
  ibanFormatted: string;
  swiftCode: string;
  settlementCurrency: string;
  location: string;
  status: string;
  balanceGcc: string;
  balanceUsd: string;
  selectedCurrency?: string;
  selectedCurrencyValue?: string;
  coinUsd: string;
  pensionGcc: string;
  reservedGcc: string;
  advanceGcc: string;
  bankAccountNumber?: string | null;
  bankHolderName?: string | null;
  liveRailsCount: number;
  entries: WalletStatementEntry[];
};

export function walletStatementHtml(d: WalletStatementData, paper: PaperId = "A4"): string {
  const rowsHtml =
    d.entries.length === 0
      ? `<tr><td colspan="5" style="text-align:center;color:#5d7468;padding:12px;">No ledger movements recorded yet.</td></tr>`
      : d.entries
          .map(
            (e) => `<tr>
              <td>${escHtml(e.date)}</td>
              <td>${escHtml(e.kind)}</td>
              <td>${escHtml(e.detail)}</td>
              <td class="num">${escHtml(e.amount)}</td>
              <td class="num">${escHtml(e.balanceAfter)}</td>
            </tr>`,
          )
          .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.walletId)} — Account Statement</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d2a1d; padding-bottom: 10px; margin-bottom: 14px; }
  .brand { font-size: 16px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #0d2a1d; margin: 0; }
  .sub { font-size: 10px; color: #4a6b58; margin: 2px 0 0; }
  .meta-right { text-align: right; font-size: 10px; color: #4a6b58; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { font-variant-numeric: tabular-nums; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 20px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 12px; margin-bottom: 14px; background: #f8fbf9; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .1em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; color: #10231a; margin: 2px 0 0; word-break: break-word; }
  .balances { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
  .bal-box { border: 1px solid #d8e6dd; border-radius: 6px; padding: 9px 10px; }
  .bal-big { font-size: 14px; font-weight: 700; color: #0d2a1d; margin: 3px 0 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 6px 4px; }
  th.num { text-align: right; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; }
  .foot { margin-top: 16px; border-top: 1px solid #d8e6dd; padding-top: 8px; font-size: 9px; color: #5d7468; display: flex; justify-content: space-between; gap: 12px; }
</style></head><body>
  <div class="head">
    <div>
      <p class="brand">Global Consumer Coin — International Banking Wallet</p>
      <p class="sub">Account confirmation &amp; multi-currency statement · ISO 13616 / ISO 9362 reference</p>
    </div>
    <div class="meta-right">
      <div>Generated ${escHtml(new Date().toLocaleString("en-GB"))}</div>
      <div class="mono">SWIFT/BIC: ${escHtml(d.swiftCode)}</div>
    </div>
  </div>

  <div class="grid">
    <div><p class="lbl">Account holder</p><p class="val">${escHtml(d.holderName)}</p></div>
    <div><p class="lbl">Wallet ID</p><p class="val mono">${escHtml(d.walletId)}</p></div>
    <div><p class="lbl">International Wallet IBAN</p><p class="val mono">${escHtml(d.ibanFormatted)}</p></div>
    <div><p class="lbl">SWIFT / BIC</p><p class="val mono">${escHtml(d.swiftCode)}</p></div>
    <div><p class="lbl">Home settlement currency</p><p class="val">${escHtml(d.settlementCurrency)} · ${escHtml(d.location)}</p></div>
    <div><p class="lbl">Account status</p><p class="val">${escHtml(d.status)}</p></div>
    ${
      d.bankAccountNumber
        ? `<div><p class="lbl">Clearing bank account</p><p class="val mono">${escHtml(d.bankAccountNumber)}</p></div>
           <div><p class="lbl">Clearing beneficiary</p><p class="val">${escHtml(d.bankHolderName || "Global Consumers Coins")}</p></div>`
        : ""
    }
  </div>

  <div class="balances">
    <div class="bal-box">
      <p class="lbl">Available balance</p>
      <p class="bal-big num">${escHtml(d.balanceGcc)} GCC</p>
    </div>
    <div class="bal-box">
      <p class="lbl">USD value (1 GCC = ${escHtml(d.coinUsd)} USD)</p>
      <p class="bal-big num">${escHtml(d.balanceUsd)}</p>
    </div>
    <div class="bal-box">
      <p class="lbl">${escHtml(d.selectedCurrency ? `${d.selectedCurrency} equivalent` : "Reserved / Hold")}</p>
      <p class="bal-big num">${escHtml(d.selectedCurrencyValue ?? `${d.reservedGcc} GCC`)}</p>
    </div>
    <div class="bal-box">
      <p class="lbl">Pension · Advance due</p>
      <p class="bal-big num">${escHtml(d.pensionGcc)} / ${escHtml(d.advanceGcc)} GCC</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Type</th>
        <th>Counterparty / Note</th>
        <th class="num">Amount (GCC)</th>
        <th class="num">Balance After</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="foot">
    <span>globalconsumerscoins.com · Connected to ${d.liveRailsCount} live bank, UPI, card &amp; global payment rails · 1 GCC = ${escHtml(d.coinUsd)} USD</span>
    <span>SWIFT/BIC ${escHtml(d.swiftCode)}</span>
  </div>
</body></html>`;
}

export function printWalletStatement(d: WalletStatementData, paper: PaperId = "A4") {
  openPrint(walletStatementHtml(d, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// IATA e-Ticket Itinerary Receipt & Boarding Pass
// ─────────────────────────────────────────────────────────────────────────────

export type FlightTicketData = {
  pnr: string;
  eticketNumber: string;
  bookingType: string;
  tripType: string;
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  aircraftModel: string;
  originIata: string;
  originCity: string;
  originCountry: string;
  destIata: string;
  destCity: string;
  destCountry: string;
  departureDate: string;
  returnDate?: string | null;
  departureTime: string;
  arrivalTime: string;
  nextDayArrival?: boolean;
  durationLabel: string;
  distanceKm: number;
  stops: number;
  viaAirport?: string | null;
  terminal: string;
  gate: string;
  cabinClass: string;
  baggageAllowance: string;
  passengers: { fullName: string; passportOrId: string; nationality: string; seat: string }[];
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function flightTicketHtml(d: FlightTicketData, paper: PaperId = "A4"): string {
  const paxRows = d.passengers
    .map(
      (p, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(p.fullName)}</strong></td>
        <td class="mono">${escHtml(p.passportOrId)}</td>
        <td>${escHtml(p.nationality)}</td>
        <td class="mono"><strong>${escHtml(p.seat)}</strong></td>
      </tr>`,
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.pnr)} — IATA e-Ticket &amp; Boarding Pass</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .ticket { border: 1.5px solid #0d2a1d; border-radius: 8px; overflow: hidden; margin-bottom: 14px; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .12em; }
  .pnr-box { text-align: right; }
  .pnr-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .pnr-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .14em; }
  .route { display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; align-items: center; padding: 16px 18px; border-bottom: 1px solid #d8e6dd; background: #f8fbf9; }
  .iata { font-size: 28px; font-weight: 800; letter-spacing: .04em; color: #0d2a1d; line-height: 1; }
  .city { font-size: 11.5px; font-weight: 600; margin-top: 3px; }
  .time { font-size: 15px; font-weight: 700; color: #0d2a1d; margin-top: 4px; }
  .mid { text-align: center; color: #4a6b58; font-size: 10px; }
  .mid-flight { font-size: 13px; font-weight: 700; color: #0d2a1d; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 14px; padding: 14px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .pax-wrap { display: grid; grid-template-columns: 1fr 100px; gap: 16px; padding: 14px 18px; align-items: start; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; }
  .qr { width: 92px; height: 92px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 5px; background: #fff; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="ticket">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Aviation Clearing · IATA Electronic Ticket</p>
        <p class="hdr-sub">${escHtml(d.bookingType)} · ${escHtml(d.tripType.replace("_", " "))} · Status: ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="pnr-box">
        <div class="pnr-lbl">Booking PNR</div>
        <div class="pnr-val mono">${escHtml(d.pnr)}</div>
      </div>
    </div>

    <div class="route">
      <div>
        <div class="iata mono">${escHtml(d.originIata)}</div>
        <div class="city">${escHtml(d.originCity)}, ${escHtml(d.originCountry)}</div>
        <div class="time mono">${escHtml(d.departureDate)} · ${escHtml(d.departureTime)}</div>
      </div>
      <div class="mid">
        <div class="mid-flight mono">${escHtml(d.airlineCode)} / ${escHtml(d.flightNumber)}</div>
        <div>${escHtml(d.durationLabel)} · ${d.distanceKm.toLocaleString("en-US")} km</div>
        <div>${d.stops === 0 ? "Non-stop" : `1 stop via ${escHtml(d.viaAirport ?? "hub")}`}</div>
      </div>
      <div style="text-align:right">
        <div class="iata mono">${escHtml(d.destIata)}</div>
        <div class="city">${escHtml(d.destCity)}, ${escHtml(d.destCountry)}</div>
        <div class="time mono">${escHtml(d.arrivalTime)}${d.nextDayArrival ? " (+1d)" : ""}</div>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Carrier</p><p class="val">${escHtml(d.airlineName)}</p></div>
      <div><p class="lbl">Aircraft equipment</p><p class="val">${escHtml(d.aircraftModel)}</p></div>
      <div><p class="lbl">e-Ticket number</p><p class="val mono">${escHtml(d.eticketNumber)}</p></div>
      <div><p class="lbl">Cabin &amp; Baggage</p><p class="val">${escHtml(d.cabinClass.replace("_", " "))} · ${escHtml(d.baggageAllowance)}</p></div>
      <div><p class="lbl">Departure terminal</p><p class="val mono">${escHtml(d.terminal)}</p></div>
      <div><p class="lbl">Boarding gate</p><p class="val mono">${escHtml(d.gate)}</p></div>
      <div><p class="lbl">Return segment</p><p class="val mono">${escHtml(d.returnDate || "One-way")}</p></div>
      <div><p class="lbl">Settled via GCC Wallet</p><p class="val mono">${escHtml(d.totalGcc)} GCC (${escHtml(d.totalUsd)} / ${escHtml(d.currency)} ${escHtml(d.totalLocal)})</p></div>
    </div>

    <div class="pax-wrap">
      <div>
        <table>
          <thead>
            <tr><th>#</th><th>Passenger</th><th>Passport / ID</th><th>Nationality</th><th>Seat</th></tr>
          </thead>
          <tbody>${paxRows}</tbody>
        </table>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Aviation Platform · globalconsumerscoins.com · SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
      <span>Present valid photo ID / passport at airport check-in 180 min prior to international departure.</span>
    </div>
  </div>
</body></html>`;
}

export async function printFlightTicket(d: Omit<FlightTicketData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-ETKT|PNR:${d.pnr}|TKT:${d.eticketNumber}|FLT:${d.flightNumber}|${d.originIata}-${d.destIata}|${d.departureDate}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(flightTicketHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// Forecourt Fuel Pump Authorization & Purchase Receipt
// ─────────────────────────────────────────────────────────────────────────────

export type FuelReceiptData = {
  receiptNumber: string;
  authCode: string;
  purchaseScope: string;
  brandName: string;
  stationName: string;
  city: string;
  countryCode: string;
  countryName: string;
  fuelLabel: string;
  unitLabel: string;
  quantityUnits: string;
  unitPriceUsd: string;
  pumpNumber: string;
  vehiclePlate?: string | null;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  issuedAt: string;
  qrSvg: string;
};

export function fuelReceiptHtml(d: FuelReceiptData, paper: PaperId = "A4"): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.receiptNumber)} — Forecourt Fuel Voucher</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .voucher { border: 1.5px solid #0d2a1d; border-radius: 8px; overflow: hidden; max-width: 175mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .12em; }
  .pin-box { text-align: right; }
  .pin-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .pin-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .1em; }
  .station-bar { padding: 14px 18px; background: #f8fbf9; border-bottom: 1px solid #d8e6dd; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .st-name { font-size: 15px; font-weight: 700; color: #0d2a1d; margin: 0; }
  .st-loc { font-size: 11px; color: #4a6b58; margin: 2px 0 0; }
  .bay { font-size: 16px; font-weight: 800; color: #0d2a1d; border: 1px solid #0d2a1d; border-radius: 6px; padding: 6px 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 14px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 18px; }
  .qr { width: 92px; height: 92px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 5px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="voucher">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Energy Clearing · Forecourt Pump Voucher</p>
        <p class="hdr-sub">${escHtml(d.purchaseScope)} fuel settlement · Receipt ${escHtml(d.receiptNumber)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="pin-box">
        <div class="pin-lbl">Pump Auth Code</div>
        <div class="pin-val mono">${escHtml(d.authCode)}</div>
      </div>
    </div>

    <div class="station-bar">
      <div>
        <p class="st-name">${escHtml(d.brandName)} — ${escHtml(d.stationName)}</p>
        <p class="st-loc">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)}) · Issued ${escHtml(d.issuedAt)}</p>
      </div>
      <div class="bay mono">${escHtml(d.pumpNumber)}</div>
    </div>

    <div class="grid">
      <div><p class="lbl">Fuel / Energy Grade</p><p class="val">${escHtml(d.fuelLabel)}</p></div>
      <div><p class="lbl">Authorized Volume</p><p class="val mono">${escHtml(d.quantityUnits)} ${escHtml(d.unitLabel)}</p></div>
      <div><p class="lbl">Pump Unit Rate</p><p class="val mono">$${escHtml(d.unitPriceUsd)} / ${escHtml(d.unitLabel)}</p></div>
      <div><p class="lbl">Vehicle / Fleet Plate</p><p class="val mono">${escHtml(d.vehiclePlate || "Walk-in / Unspecified")}</p></div>
      <div><p class="lbl">Settled Amount (GCC)</p><p class="val mono">${escHtml(d.totalGcc)} GCC</p></div>
      <div><p class="lbl">Fiat / FX Equivalent</p><p class="val mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</p></div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Forecourt Dispenser Instructions</p>
        <p style="margin:0;">Scan this QR voucher or enter the 8-digit Pump Auth Code on the automated forecourt keypad at ${escHtml(d.pumpNumber)}. Unused authorizations can be cancelled for a 100% GCC refund before dispensing.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Energy Network · globalconsumerscoins.com · SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
      <span>ISO 20022 Forecourt Settlement Receipt</span>
    </div>
  </div>
</body></html>`;
}

export async function printFuelReceipt(d: Omit<FuelReceiptData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-FUEL|RCPT:${d.receiptNumber}|AUTH:${d.authCode}|${d.countryCode}|${d.pumpNumber}|QTY:${d.quantityUnits}${d.unitLabel}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(fuelReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International Hospitality Stay Confirmation & Check-In PIN Voucher
// ─────────────────────────────────────────────────────────────────────────────

export type HotelVoucherData = {
  confirmationCode: string;
  pinCode: string;
  bookingScope: string;
  chainName: string;
  propertyName: string;
  propertyType: string;
  stars: number;
  city: string;
  countryCode: string;
  countryName: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  roomsCount: number;
  guestsCount: number;
  roomLabel: string;
  boardLabel: string;
  leadGuestName: string;
  guestIdDoc: string;
  roomNumber?: string | null;
  specialRequest?: string | null;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function hotelVoucherHtml(d: HotelVoucherData, paper: PaperId = "A4"): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.confirmationCode)} — Hospitality Confirmation Voucher</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .voucher { border: 1.5px solid #0d2a1d; border-radius: 8px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .12em; }
  .pin-box { text-align: right; }
  .pin-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .pin-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .12em; }
  .prop-bar { padding: 14px 18px; background: #f8fbf9; border-bottom: 1px solid #d8e6dd; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .prop-name { font-size: 15px; font-weight: 700; color: #0d2a1d; margin: 0; }
  .prop-loc { font-size: 11px; color: #4a6b58; margin: 2px 0 0; }
  .room-tag { font-size: 14px; font-weight: 800; color: #0d2a1d; border: 1px solid #0d2a1d; border-radius: 6px; padding: 6px 12px; white-space: nowrap; }
  .dates { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; background: #fcfefd; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 14px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 18px; }
  .qr { width: 92px; height: 92px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 5px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="voucher">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Hospitality Clearing · Stay Voucher</p>
        <p class="hdr-sub">${escHtml(d.bookingScope)} ${escHtml(d.propertyType.replace("_", " "))} · Ref ${escHtml(d.confirmationCode)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="pin-box">
        <div class="pin-lbl">Check-In Key PIN</div>
        <div class="pin-val mono">${escHtml(d.pinCode)}</div>
      </div>
    </div>

    <div class="prop-bar">
      <div>
        <p class="prop-name">${escHtml(d.propertyName)} (${d.stars}★)</p>
        <p class="prop-loc">${escHtml(d.chainName)} · ${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p>
      </div>
      <div class="room-tag mono">${escHtml(d.roomNumber || "At Reception")}</div>
    </div>

    <div class="dates">
      <div><p class="lbl">Check-In</p><p class="val mono">${escHtml(d.checkInDate)}</p></div>
      <div><p class="lbl">Check-Out</p><p class="val mono">${escHtml(d.checkOutDate)}</p></div>
      <div><p class="lbl">Duration &amp; Allocation</p><p class="val mono">${d.nights} night(s) · ${d.roomsCount} room(s) · ${d.guestsCount} guest(s)</p></div>
    </div>

    <div class="grid">
      <div><p class="lbl">Lead Guest</p><p class="val">${escHtml(d.leadGuestName)}</p></div>
      <div><p class="lbl">Passport / Gov ID</p><p class="val mono">${escHtml(d.guestIdDoc)}</p></div>
      <div><p class="lbl">Room Category</p><p class="val">${escHtml(d.roomLabel)}</p></div>
      <div><p class="lbl">Board &amp; Meals</p><p class="val">${escHtml(d.boardLabel)}</p></div>
      <div><p class="lbl">Settled Amount (GCC)</p><p class="val mono">${escHtml(d.totalGcc)} GCC</p></div>
      <div><p class="lbl">Fiat / FX Equivalent</p><p class="val mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</p></div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Reception &amp; Self-Service Check-In Instructions</p>
        <p style="margin:0;">Present this confirmation voucher with passport/ID (${escHtml(d.guestIdDoc)}) at reception or smart check-in kiosk. ${d.specialRequest ? `Guest note: ${escHtml(d.specialRequest)}` : "90% GCC refund available upon cancellation prior to checkout."}</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Hospitality Network · globalconsumerscoins.com · SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
      <span>Confirmed Accommodation Voucher · Prepaid via GCC Wallet</span>
    </div>
  </div>
</body></html>`;
}

export async function printHotelVoucher(d: Omit<HotelVoucherData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-HTL|CONF:${d.confirmationCode}|PIN:${d.pinCode}|PROP:${d.propertyName}|IN:${d.checkInDate}|OUT:${d.checkOutDate}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(hotelVoucherHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International & Domestic Cab / Taxi Dispatch Voucher & Ride OTP Receipt
// ─────────────────────────────────────────────────────────────────────────────

export type CabVoucherData = {
  bookingRef: string;
  rideOtp: string;
  bookingScope: string;
  operatorName: string;
  rideTypeLabel: string;
  vehicleLabel: string;
  city: string;
  countryCode: string;
  countryName: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupDateTime: string;
  distanceKm: string;
  passengersCount: number;
  riderName: string;
  riderPhone: string;
  driverName: string;
  vehiclePlate: string;
  vehicleModel: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function cabVoucherHtml(d: CabVoucherData, paper: PaperId = "A4"): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.bookingRef)} — Cab &amp; Taxi Dispatch Pass</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .voucher { border: 1.5px solid #0d2a1d; border-radius: 8px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .12em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 20px; font-weight: 800; color: #e6c65c; letter-spacing: .18em; }
  .op-bar { padding: 14px 18px; background: #f8fbf9; border-bottom: 1px solid #d8e6dd; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .op-name { font-size: 15px; font-weight: 700; color: #0d2a1d; margin: 0; }
  .op-loc { font-size: 11px; color: #4a6b58; margin: 2px 0 0; }
  .plate { font-size: 14px; font-weight: 800; color: #0d2a1d; border: 1px solid #0d2a1d; border-radius: 6px; padding: 6px 12px; white-space: nowrap; }
  .route { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; background: #fcfefd; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 14px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 18px; }
  .qr { width: 92px; height: 92px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 5px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="voucher">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Mobility Clearing · Cab &amp; Taxi Dispatch Pass</p>
        <p class="hdr-sub">${escHtml(d.bookingScope)} · ${escHtml(d.rideTypeLabel)} · Ref ${escHtml(d.bookingRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Boarding OTP</div>
        <div class="otp-val mono">${escHtml(d.rideOtp)}</div>
      </div>
    </div>

    <div class="op-bar">
      <div>
        <p class="op-name">${escHtml(d.operatorName)} — ${escHtml(d.vehicleLabel)}</p>
        <p class="op-loc">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)}) · Chauffeur: ${escHtml(d.driverName)} (${escHtml(d.vehicleModel)})</p>
      </div>
      <div class="plate mono">${escHtml(d.vehiclePlate)}</div>
    </div>

    <div class="route">
      <div><p class="lbl">Pickup Location</p><p class="val">${escHtml(d.pickupAddress)}</p></div>
      <div><p class="lbl">Drop-off Destination</p><p class="val">${escHtml(d.dropoffAddress)}</p></div>
    </div>

    <div class="grid">
      <div><p class="lbl">Rider Name &amp; Phone</p><p class="val">${escHtml(d.riderName)} · ${escHtml(d.riderPhone)}</p></div>
      <div><p class="lbl">Schedule / Dispatch</p><p class="val mono">${escHtml(d.pickupDateTime)}</p></div>
      <div><p class="lbl">Distance &amp; Party</p><p class="val mono">${escHtml(d.distanceKm)} km · ${d.passengersCount} pax</p></div>
      <div><p class="lbl">Settled Amount (GCC)</p><p class="val mono">${escHtml(d.totalGcc)} GCC</p></div>
      <div><p class="lbl">Fiat / FX Equivalent</p><p class="val mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</p></div>
      <div><p class="lbl">Settlement Rail</p><p class="val">Prepaid GCC Wallet</p></div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Driver Verification &amp; Boarding Instructions</p>
        <p style="margin:0;">Verify license plate <span class="mono">${escHtml(d.vehiclePlate)}</span> and provide Boarding OTP <span class="mono">${escHtml(d.rideOtp)}</span> to start your ride. Rides cancelled prior to trip start qualify for an instant 100% GCC refund.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Mobility Network · globalconsumerscoins.com · SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
      <span>Prepaid Cab &amp; Taxi Clearing Receipt</span>
    </div>
  </div>
</body></html>`;
}

export async function printCabVoucher(d: Omit<CabVoucherData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-CAB|REF:${d.bookingRef}|OTP:${d.rideOtp}|PLATE:${d.vehiclePlate}|${d.city}|${d.countryCode}|KM:${d.distanceKm}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(cabVoucherHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International Grocery & Supermarket Tax Invoice / Receipt (195 Countries)
// ─────────────────────────────────────────────────────────────────────────────

export type GroceryReceiptItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type GroceryReceiptData = {
  orderRef: string;
  deliveryOtp: string;
  chainName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  fulfilmentLabel: string;
  deliveryAddress: string;
  deliveryWindow: string;
  recipientName: string;
  recipientPhone: string;
  items: GroceryReceiptItem[];
  subtotalUsd: string;
  deliveryFeeUsd: string;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function groceryReceiptHtml(d: GroceryReceiptData, paper: PaperId = "A4"): string {
  const rowsHtml = d.items
    .map(
      (item, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(item.name)}</strong><div class="sub mono">${escHtml(item.sku)} · ${escHtml(item.unitLabel)}</div></td>
        <td class="num mono">${item.quantity}</td>
        <td class="num mono">$${item.unitPriceUsd.toFixed(2)}</td>
        <td class="num mono"><strong>$${item.lineTotalUsd.toFixed(2)}</strong></td>
      </tr>`,
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Grocery Store Tax Receipt</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .voucher { border: 1.5px solid #0d2a1d; border-radius: 8px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 14px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .12em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 20px; font-weight: 800; color: #e6c65c; letter-spacing: .18em; }
  .store-bar { padding: 14px 18px; background: #f8fbf9; border-bottom: 1px solid #d8e6dd; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .store-name { font-size: 15px; font-weight: 700; color: #0d2a1d; margin: 0; }
  .store-loc { font-size: 11px; color: #4a6b58; margin: 2px 0 0; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  table { width: 100%; border-collapse: collapse; }
  .items-wrap { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 6px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9px; color: #5d7468; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 220px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 88px; height: 88px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="voucher">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Retail Clearing · International Grocery Receipt</p>
        <p class="hdr-sub">${escHtml(d.fulfilmentLabel)} · Ref ${escHtml(d.orderRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Handover OTP</div>
        <div class="otp-val mono">${escHtml(d.deliveryOtp)}</div>
      </div>
    </div>

    <div class="store-bar">
      <div>
        <p class="store-name">${escHtml(d.chainName)} — ${escHtml(d.storeName)}</p>
        <p class="store-loc">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p>
      </div>
      <div class="mono" style="font-size:12px; font-weight:700; color:#0d2a1d;">${escHtml(d.orderRef)}</div>
    </div>

    <div class="grid">
      <div><p class="lbl">Recipient</p><p class="val">${escHtml(d.recipientName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div><p class="lbl">Delivery / Pickup Address</p><p class="val">${escHtml(d.deliveryAddress)}</p></div>
      <div><p class="lbl">Window</p><p class="val">${escHtml(d.deliveryWindow)}</p></div>
    </div>

    <div class="items-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:28px;">#</th>
            <th>Item</th>
            <th class="num" style="width:46px;">Qty</th>
            <th class="num" style="width:74px;">Unit (USD)</th>
            <th class="num" style="width:82px;">Total (USD)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Fiat / Local Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
      </div>
      <div>
        <div class="tot-row"><span>Subtotal</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Delivery fee</span><span class="mono">${escHtml(d.deliveryFeeUsd)}</span></div>
        <div class="tot-row"><span>VAT / Tax</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Handover &amp; Refund Policy</p>
        <p style="margin:0;">Share Handover OTP <span class="mono">${escHtml(d.deliveryOtp)}</span> with the delivery courier or pickup desk upon receipt. Orders cancelled prior to packing receive an instant 100% GCC refund back to your wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Retail Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printGroceryReceipt(d: Omit<GroceryReceiptData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-GROCERY|REF:${d.orderRef}|OTP:${d.deliveryOtp}|${d.storeName}|${d.countryCode}|ITEMS:${d.items.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(groceryReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International Cinema / Cinépolis e-Ticket & Gate Pass
// ─────────────────────────────────────────────────────────────────────────────

export type CinemaSnackItem = {
  sku: string;
  name: string;
  portionLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type CinemaTicketData = {
  bookingRef: string;
  entryCode: string;
  chainName: string;
  theaterName: string;
  city: string;
  countryCode: string;
  countryName: string;
  movieTitle: string;
  movieRating: string;
  language: string;
  formatLabel: string;
  showDate: string;
  showtime: string;
  screenName: string;
  seats: string[];
  snacks: CinemaSnackItem[];
  ticketSubtotalUsd: string;
  snacksSubtotalUsd: string;
  bookingFeeUsd: string;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function cinemaTicketHtml(d: CinemaTicketData, paper: PaperId = "A4"): string {
  const snacksHtml =
    d.snacks.length === 0
      ? ""
      : `<div class="snacks-wrap">
          <p class="lbl" style="margin-bottom:5px;">Concessions &amp; Snacks</p>
          <table>
            <thead><tr><th>Item</th><th class="num" style="width:46px;">Qty</th><th class="num" style="width:74px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.snacks
                .map(
                  (s) => `<tr>
                    <td><strong>${escHtml(s.name)}</strong> <span class="sub">(${escHtml(s.portionLabel)})</span></td>
                    <td class="num mono">${s.quantity}</td>
                    <td class="num mono">$${s.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.bookingRef)} — Cinema e-Ticket</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .stub { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .pin-box { text-align: right; }
  .pin-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .pin-val { font-size: 20px; font-weight: 800; color: #e6c65c; letter-spacing: .16em; }
  .movie-bar { padding: 16px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; justify-content: space-between; gap: 14px; align-items: center; }
  .movie-title { font-size: 20px; font-weight: 800; color: #0d2a1d; margin: 0; }
  .movie-meta { font-size: 11px; color: #4a6b58; margin: 3px 0 0; }
  .seats-badge { background: #0d2a1d; color: #e6c65c; padding: 8px 14px; border-radius: 7px; text-align: right; flex-shrink: 0; }
  .seats-lbl { font-size: 8.5px; text-transform: uppercase; letter-spacing: .12em; color: #9fd0b6; }
  .seats-val { font-size: 15px; font-weight: 800; letter-spacing: .06em; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 11px 16px; padding: 13px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .snacks-wrap { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 5px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; }
  .sub { font-size: 9.5px; color: #5d7468; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 220px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="stub">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Entertainment Clearing · Cinema Admit Pass</p>
        <p class="hdr-sub">${escHtml(d.chainName)} · Ref ${escHtml(d.bookingRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="pin-box">
        <div class="pin-lbl">Gate Entry PIN</div>
        <div class="pin-val mono">${escHtml(d.entryCode)}</div>
      </div>
    </div>

    <div class="movie-bar">
      <div>
        <p class="movie-title">${escHtml(d.movieTitle)}</p>
        <p class="movie-meta">${escHtml(d.movieRating)} · ${escHtml(d.language)} · <strong>${escHtml(d.formatLabel)}</strong></p>
      </div>
      <div class="seats-badge">
        <div class="seats-lbl">Seats (${d.seats.length})</div>
        <div class="seats-val mono">${escHtml(d.seats.join(", "))}</div>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Cinema / Multiplex</p><p class="val">${escHtml(d.theaterName)}</p></div>
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Auditorium / Screen</p><p class="val">${escHtml(d.screenName)}</p></div>
      <div><p class="lbl">Show Date</p><p class="val mono">${escHtml(d.showDate)}</p></div>
      <div><p class="lbl">Showtime</p><p class="val mono">${escHtml(d.showtime)}</p></div>
      <div><p class="lbl">Booking Ref</p><p class="val mono">${escHtml(d.bookingRef)}</p></div>
    </div>

    ${snacksHtml}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Fiat / Local Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
      </div>
      <div>
        <div class="tot-row"><span>Tickets (${d.seats.length})</span><span class="mono">${escHtml(d.ticketSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Concessions</span><span class="mono">${escHtml(d.snacksSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Convenience fee</span><span class="mono">${escHtml(d.bookingFeeUsd)}</span></div>
        <div class="tot-row"><span>Entertainment Tax / VAT</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Entry &amp; Cancellation Policy</p>
        <p style="margin:0;">Scan this QR pass or quote Gate Entry PIN <span class="mono">${escHtml(d.entryCode)}</span> at the theater kiosk or usher desk. Confirmed bookings cancelled before check-in receive a 100% GCC refund back to your wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Cinema Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printCinemaTicket(d: Omit<CinemaTicketData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-CINEMA|REF:${d.bookingRef}|PIN:${d.entryCode}|${d.theaterName}|${d.movieTitle}|${d.showDate} ${d.showtime}|SEATS:${d.seats.join(",")}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(cinemaTicketHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International Sea Ship, Cruise & Ferry Boarding Pass (IMO Manifest)
// ─────────────────────────────────────────────────────────────────────────────

export type ShipPassengerItem = {
  fullName: string;
  passportOrId: string;
  nationality: string;
};

export type ShipAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type ShipBoardingPassData = {
  bookingRef: string;
  boardingPassNo: string;
  voyageName: string;
  operatorName: string;
  vesselType: string;
  vesselName: string;
  originPortName: string;
  originCountryCode: string;
  destPortName: string;
  destCountryCode: string;
  departureDate: string;
  returnDate?: string | null;
  tripType: string;
  cabinLabel: string;
  distanceNm: number;
  durationLabel: string;
  passengers: ShipPassengerItem[];
  addons: ShipAddonItem[];
  baseFareUsd: string;
  addonsSubtotalUsd: string;
  portFeeUsd: string;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function shipBoardingPassHtml(d: ShipBoardingPassData, paper: PaperId = "A4"): string {
  const paxRows = d.passengers
    .map(
      (p, i) => `<tr>
        <td>${i + 1}</td>
        <td><strong>${escHtml(p.fullName)}</strong></td>
        <td class="mono">${escHtml(p.passportOrId)}</td>
        <td>${escHtml(p.nationality)}</td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Onboard Add-Ons &amp; Services</p>
          <table>
            <thead><tr><th>Package</th><th class="num" style="width:46px;">Qty</th><th class="num" style="width:76px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.bookingRef)} — Maritime Boarding Pass</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .pass { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #06181e 0%, #0d2a2f 55%, #123c36 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .ref-box { text-align: right; }
  .ref-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .ref-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .12em; }
  .route { display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; align-items: center; padding: 15px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; }
  .port-cc { font-size: 20px; font-weight: 800; color: #0d2a1d; line-height: 1; }
  .port-name { font-size: 11px; font-weight: 600; margin-top: 3px; color: #244034; }
  .mid { text-align: center; font-size: 10px; color: #4a6b58; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 5px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; }
  .sub { font-size: 9.5px; color: #5d7468; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 220px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="pass">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Maritime Clearing · Sea Boarding Pass</p>
        <p class="hdr-sub">${escHtml(d.operatorName)} · ${escHtml(d.vesselName)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="ref-box">
        <div class="ref-lbl">IMO Boarding Pass</div>
        <div class="ref-val mono">${escHtml(d.boardingPassNo)}</div>
      </div>
    </div>

    <div class="route">
      <div>
        <div class="port-cc mono">${escHtml(d.originCountryCode)}</div>
        <div class="port-name">${escHtml(d.originPortName)}</div>
        <div class="sub mono">Departs: ${escHtml(d.departureDate)}</div>
      </div>
      <div class="mid">
        <div style="font-weight:700;color:#0d2a1d;">${d.distanceNm.toLocaleString("en-US")} NM</div>
        <div>${escHtml(d.durationLabel)}</div>
        <div>${escHtml(d.tripType.replace("_", " "))}</div>
      </div>
      <div style="text-align:right;">
        <div class="port-cc mono">${escHtml(d.destCountryCode)}</div>
        <div class="port-name">${escHtml(d.destPortName)}</div>
        <div class="sub mono">${d.returnDate ? `Return: ${escHtml(d.returnDate)}` : "One-way sailing"}</div>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Voyage</p><p class="val">${escHtml(d.voyageName)}</p></div>
      <div><p class="lbl">Vessel &amp; Type</p><p class="val">${escHtml(d.vesselName)} (${escHtml(d.vesselType.replace("_", " "))})</p></div>
      <div><p class="lbl">Cabin / Class</p><p class="val">${escHtml(d.cabinLabel)}</p></div>
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Passenger Manifest (${d.passengers.length})</p>
      <table>
        <thead><tr><th style="width:28px;">#</th><th>Passenger Name</th><th>Passport / ID</th><th>Nationality</th></tr></thead>
        <tbody>${paxRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Fiat / Local Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
      </div>
      <div>
        <div class="tot-row"><span>Cabin &amp; passage (${d.passengers.length})</span><span class="mono">${escHtml(d.baseFareUsd)}</span></div>
        <div class="tot-row"><span>Onboard add-ons</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Port &amp; terminal dues</span><span class="mono">${escHtml(d.portFeeUsd)}</span></div>
        <div class="tot-row"><span>Maritime Tax / VAT</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Embarkation Notice</p>
        <p style="margin:0;">Present this QR boarding pass (${escHtml(d.bookingRef)}) with valid photo ID/passport at the terminal gate at least 90 minutes before cruise departure or 45 minutes before ferry boarding. Confirmed bookings cancelled before check-in receive a 100% GCC refund.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Maritime Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printShipBoardingPass(d: Omit<ShipBoardingPassData, "qrSvg">, paper: PaperId = "A4") {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-SHIP|REF:${d.bookingRef}|IMO:${d.boardingPassNo}|${d.vesselName}|${d.originCountryCode}->${d.destCountryCode}|${d.departureDate}|PAX:${d.passengers.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(shipBoardingPassHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// Google Services & Global Cloud/Digital License Activation Receipt
// ─────────────────────────────────────────────────────────────────────────────

export type DigitalServiceAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type DigitalServiceReceiptData = {
  orderRef: string;
  licenseKey: string;
  providerName: string;
  serviceName: string;
  planName: string;
  billingCycle: string;
  quantity: number;
  countryCode: string;
  countryName: string;
  billingEntity: string;
  cloudRegion: string;
  targetAccountEmail: string;
  organizationName?: string | null;
  domainName?: string | null;
  startDate: string;
  renewalDate?: string | null;
  addons: DigitalServiceAddonItem[];
  planSubtotalUsd: string;
  addonsSubtotalUsd: string;
  taxLabel: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function digitalServiceReceiptHtml(d: DigitalServiceReceiptData, paper: PaperId = "A4"): string {
  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Added Modules &amp; Enterprise SLA</p>
          <table>
            <thead><tr><th>Add-on</th><th class="num" style="width:48px;">Qty</th><th class="num" style="width:80px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Digital Service Activation Certificate</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .ref-box { text-align: right; }
  .ref-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .ref-val { font-size: 17px; font-weight: 800; color: #e6c65c; letter-spacing: .1em; }
  .keybar { padding: 12px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .keyval { font-size: 15px; font-weight: 800; color: #0d2a1d; letter-spacing: .08em; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 5px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; }
  .sub { font-size: 9.5px; color: #5d7468; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 220px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Digital Services · Activation Certificate</p>
        <p class="hdr-sub">${escHtml(d.providerName)} · ${escHtml(d.serviceName)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="ref-box">
        <div class="ref-lbl">Order Ref</div>
        <div class="ref-val mono">${escHtml(d.orderRef)}</div>
      </div>
    </div>

    <div class="keybar">
      <div>
        <p class="lbl">Provisioning License / Voucher Key</p>
        <p class="keyval mono">${escHtml(d.licenseKey)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">Billing Region</p>
        <p class="val">${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Plan &amp; Cycle</p><p class="val">${escHtml(d.planName)} · ${escHtml(d.billingCycle.replace("_", " "))}</p></div>
      <div><p class="lbl">Seats / Units</p><p class="val mono">${d.quantity}</p></div>
      <div><p class="lbl">Target Account</p><p class="val mono">${escHtml(d.targetAccountEmail)}</p></div>
      <div><p class="lbl">Billing Entity</p><p class="val">${escHtml(d.billingEntity)}</p></div>
      <div><p class="lbl">Cloud Residency Region</p><p class="val mono">${escHtml(d.cloudRegion)}</p></div>
      <div><p class="lbl">Term Dates</p><p class="val mono">${escHtml(d.startDate)}${d.renewalDate ? ` → ${escHtml(d.renewalDate)}` : " (one-time)"}</p></div>
      ${d.organizationName ? `<div><p class="lbl">Organization</p><p class="val">${escHtml(d.organizationName)}</p></div>` : ""}
      ${d.domainName ? `<div><p class="lbl">Primary Domain</p><p class="val mono">${escHtml(d.domainName)}</p></div>` : ""}
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
      </div>
      <div>
        <div class="tot-row"><span>Service plan (${d.quantity})</span><span class="mono">${escHtml(d.planSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Add-ons &amp; SLA</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>${escHtml(d.taxLabel)} (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Activation &amp; Refund Policy</p>
        <p style="margin:0;">Redeem or verify this license key (${escHtml(d.licenseKey)}) for ${escHtml(d.targetAccountEmail)}. Active orders cancelled before provisioning qualify for a 100% GCC refund back to the originating wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Digital Clearing · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printDigitalServiceReceipt(
  d: Omit<DigitalServiceReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-DIGI|REF:${d.orderRef}|KEY:${d.licenseKey}|SKU:${d.serviceName}|CC:${d.countryCode}|ACCT:${d.targetAccountEmail}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(digitalServiceReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// Gems, Jewelry, Bullion & Ornaments Assay Certificate & Hallmarked Invoice
// ─────────────────────────────────────────────────────────────────────────────

export type JewelryLineItem = {
  sku: string;
  name: string;
  brandName: string;
  purity: string;
  certBody: string;
  weightGrams: number;
  quantity: number;
  unitPriceUsd: number;
  makingFeeUsd: number;
  lineTotalUsd: number;
};

export type JewelryAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type JewelryCertificateData = {
  orderRef: string;
  assayCertNo: string;
  boutiqueName: string;
  brandName: string;
  city: string;
  countryCode: string;
  countryName: string;
  hallmarkAuthority: string;
  fulfillmentMode: string;
  metalLabel: string;
  totalWeightG: string;
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  engravingNote?: string | null;
  items: JewelryLineItem[];
  addons: JewelryAddonItem[];
  subtotalUsd: string;
  makingFeeUsd: string;
  addonsSubtotalUsd: string;
  shippingFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function jewelryCertificateHtml(d: JewelryCertificateData, paper: PaperId = "A4"): string {
  const itemRows = d.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(i.name)}</strong><br><span class="sub">${escHtml(i.brandName)} · ${escHtml(i.purity)} · ${escHtml(i.certBody)}</span></td>
        <td class="num mono">${i.weightGrams.toFixed(2)} g</td>
        <td class="num mono">${i.quantity}</td>
        <td class="num mono">$${i.lineTotalUsd.toFixed(2)}</td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Bespoke Services &amp; Protection</p>
          <table>
            <thead><tr><th>Service</th><th class="num" style="width:48px;">Qty</th><th class="num" style="width:82px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Assay Certificate &amp; Tax Invoice</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 2px solid #8a6c1c; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #10100c 0%, #26200d 55%, #0d2a1d 100%); color: #f6f1de; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #d9cfa9; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .ref-box { text-align: right; }
  .ref-lbl { font-size: 9px; color: #d9cfa9; text-transform: uppercase; letter-spacing: .12em; }
  .ref-val { font-size: 17px; font-weight: 800; color: #e6c65c; letter-spacing: .1em; }
  .bar { padding: 12px 18px; background: #fcfaf2; border-bottom: 1px dashed #c8b57c; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .certval { font-size: 15px; font-weight: 800; color: #403208; letter-spacing: .08em; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #e4dec8; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #6c644b; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #e4dec8; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #6c644b; border-bottom: 1px solid #d5c9a1; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #f0ece0; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9.5px; color: #6c644b; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #e4dec8; display: grid; grid-template-columns: 1fr 230px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #3d351d; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #10100c; border-top: 1.5px solid #8a6c1c; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 92px; height: 92px; border: 1px solid #d5c9a1; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f8f5ea; border-top: 1px solid #e4dec8; display: flex; justify-content: space-between; font-size: 9.5px; color: #6c644b; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Royal Gem &amp; Bullion Assay Certificate</p>
        <p class="hdr-sub">${escHtml(d.brandName)} · ${escHtml(d.hallmarkAuthority)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="ref-box">
        <div class="ref-lbl">Order Ref</div>
        <div class="ref-val mono">${escHtml(d.orderRef)}</div>
      </div>
    </div>

    <div class="bar">
      <div>
        <p class="lbl">Assay / Hallmarking Serial</p>
        <p class="certval mono">${escHtml(d.assayCertNo)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">Gross Weight</p>
        <p class="val mono">${escHtml(d.totalWeightG)} g</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Issuing Salon</p><p class="val">${escHtml(d.boutiqueName)}</p></div>
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Fulfillment</p><p class="val">${escHtml(d.fulfillmentMode.replace(/_/g, " "))}</p></div>
      <div><p class="lbl">Metal Specification</p><p class="val">${escHtml(d.metalLabel)}</p></div>
      <div><p class="lbl">Registered Owner</p><p class="val">${escHtml(d.recipientName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div><p class="lbl">Delivery / Vault</p><p class="val">${escHtml(d.shippingAddress || "Boutique collection / Allocated vault")}</p></div>
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Certified Pieces &amp; Hallmarked Items</p>
      <table>
        <thead><tr><th style="width:24px;">#</th><th>Item &amp; Certification</th><th class="num" style="width:68px;">Weight</th><th class="num" style="width:36px;">Qty</th><th class="num" style="width:78px;">Price (USD)</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#5a5035;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.engravingNote ? `<p style="margin:4px 0 0;"><strong>Engraving:</strong> ${escHtml(d.engravingNote)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Gems &amp; metal value</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Making &amp; assay charge</span><span class="mono">${escHtml(d.makingFeeUsd)}</span></div>
        <div class="tot-row"><span>Bespoke add-ons</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Armored delivery / vault</span><span class="mono">${escHtml(d.shippingFeeUsd)}</span></div>
        <div class="tot-row"><span>GST / VAT (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#3d351d;">
        <p style="margin:0 0 4px; font-weight:700; color:#10100c;">Authenticity &amp; Buyer Protection</p>
        <p style="margin:0;">Every diamond, colored stone, ornament, and bullion bar ships with tamper-evident packaging verified by ${escHtml(d.hallmarkAuthority)}. Confirmed orders cancelled prior to assay sealing qualify for a 100% GCC refund.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Luxury Clearing · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printJewelryCertificate(
  d: Omit<JewelryCertificateData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-GEM|REF:${d.orderRef}|ASSAY:${d.assayCertNo}|${d.countryCode}|WT:${d.totalWeightG}g|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#10100c", light: "#ffffff" },
  });
  openPrint(jewelryCertificateHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// International Clothes, Hosiery & Bags Tax Invoice / QR Packing Pass
// ─────────────────────────────────────────────────────────────────────────────

export type ApparelLineItem = {
  sku: string;
  name: string;
  brandName: string;
  audience: string;
  fabric: string;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type ApparelAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type ApparelReceiptData = {
  orderRef: string;
  handoverOtp: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  textileStandard: string;
  fulfillmentMode: string;
  preferredDate?: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  tailoringNote?: string | null;
  items: ApparelLineItem[];
  addons: ApparelAddonItem[];
  subtotalUsd: string;
  addonsSubtotalUsd: string;
  shippingFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function apparelReceiptHtml(d: ApparelReceiptData, paper: PaperId = "A4"): string {
  const itemRows = d.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(i.name)}</strong><div class="sub">${escHtml(i.brandName)} · ${escHtml(i.audience.toUpperCase())} · ${escHtml(i.fabric)} · Size ${escHtml(i.selectedSize)} · ${escHtml(i.selectedColor)}</div></td>
        <td class="num mono">${i.quantity}</td>
        <td class="num mono">$${i.unitPriceUsd.toFixed(2)}</td>
        <td class="num mono"><strong>$${i.lineTotalUsd.toFixed(2)}</strong></td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Tailoring, Gift &amp; Care Services</p>
          <table>
            <thead><tr><th>Service</th><th class="num" style="width:46px;">Qty</th><th class="num" style="width:78px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Apparel &amp; Bags Tax Invoice</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 19px; font-weight: 800; color: #e6c65c; letter-spacing: .16em; }
  .bar { padding: 12px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9.2px; color: #5d7468; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 230px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Apparel, Hosiery &amp; Bags Tax Invoice</p>
        <p class="hdr-sub">${escHtml(d.brandName)} · Ref ${escHtml(d.orderRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Handover OTP</div>
        <div class="otp-val mono">${escHtml(d.handoverOtp)}</div>
      </div>
    </div>

    <div class="bar">
      <div>
        <p class="lbl">Issuing Flagship Store</p>
        <p class="val">${escHtml(d.storeName)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">Textile Standard</p>
        <p class="val">${escHtml(d.textileStandard)}</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Fulfillment</p><p class="val">${escHtml(d.fulfillmentMode.replace(/_/g, " "))}</p></div>
      <div><p class="lbl">Preferred Date</p><p class="val mono">${escHtml(d.preferredDate || "Standard dispatch")}</p></div>
      <div><p class="lbl">Recipient</p><p class="val">${escHtml(d.recipientName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div style="grid-column: span 2;"><p class="lbl">Delivery / Fitting Address</p><p class="val">${escHtml(d.shippingAddress || "Flagship store pickup counter")}</p></div>
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Garments, Hosiery &amp; Bags</p>
      <table>
        <thead><tr><th style="width:24px;">#</th><th>Item, Size &amp; Fabric</th><th class="num" style="width:36px;">Qty</th><th class="num" style="width:74px;">Unit (USD)</th><th class="num" style="width:80px;">Total (USD)</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.tailoringNote ? `<p style="margin:4px 0 0;"><strong>Tailoring / Size Note:</strong> ${escHtml(d.tailoringNote)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Apparel &amp; bags subtotal</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Tailoring &amp; gift services</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Delivery / fitting fee</span><span class="mono">${escHtml(d.shippingFeeUsd)}</span></div>
        <div class="tot-row"><span>VAT / GST (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Handover &amp; Return Guarantee</p>
        <p style="margin:0;">Present this QR invoice and Handover OTP <span class="mono">${escHtml(d.handoverOtp)}</span> upon delivery, pickup, or fitting visit. Confirmed orders cancelled prior to packing receive an instant 100% GCC refund.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Retail Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printApparelReceipt(
  d: Omit<ApparelReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-APPAREL|REF:${d.orderRef}|OTP:${d.handoverOtp}|${d.countryCode}|ITEMS:${d.items.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(apparelReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ── Cosmetics, Skincare, Grooming, Children's Care & Salon Booking Pass ──────
export type CosmeticLineItem = {
  sku: string;
  name: string;
  brandName: string;
  audience: string;
  selectedVariant: string;
  selectedVolume: string;
  safetyStandard: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type CosmeticAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type CosmeticReceiptData = {
  orderRef: string;
  handoverOtp: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  regulatoryStd: string;
  fulfillmentMode: string;
  appointmentDate?: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  skinNote?: string | null;
  items: CosmeticLineItem[];
  addons: CosmeticAddonItem[];
  subtotalUsd: string;
  addonsSubtotalUsd: string;
  shippingFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function cosmeticReceiptHtml(d: CosmeticReceiptData, paper: PaperId = "A4"): string {
  const itemRows = d.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(i.name)}</strong><div class="sub">${escHtml(i.brandName)} · ${escHtml(i.audience.toUpperCase())} · ${escHtml(i.selectedVariant)} · ${escHtml(i.selectedVolume)} · ${escHtml(i.safetyStandard)}</div></td>
        <td class="num mono">${i.quantity}</td>
        <td class="num mono">$${i.unitPriceUsd.toFixed(2)}</td>
        <td class="num mono"><strong>$${i.lineTotalUsd.toFixed(2)}</strong></td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Gift Packaging, Consultation &amp; Transit Care</p>
          <table>
            <thead><tr><th>Service</th><th class="num" style="width:46px;">Qty</th><th class="num" style="width:78px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Cosmetics &amp; Beauty Tax Invoice</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 19px; font-weight: 800; color: #e6c65c; letter-spacing: .16em; }
  .bar { padding: 12px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9.2px; color: #5d7468; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 230px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Cosmetics, Beauty &amp; Care Tax Invoice</p>
        <p class="hdr-sub">${escHtml(d.brandName)} · Ref ${escHtml(d.orderRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Handover / Salon OTP</div>
        <div class="otp-val mono">${escHtml(d.handoverOtp)}</div>
      </div>
    </div>

    <div class="bar">
      <div>
        <p class="lbl">Issuing Beauty Flagship / Salon</p>
        <p class="val">${escHtml(d.storeName)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">GMP &amp; Safety Compliance</p>
        <p class="val">${escHtml(d.regulatoryStd)}</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Fulfillment / Booking</p><p class="val">${escHtml(d.fulfillmentMode.replace(/_/g, " "))}</p></div>
      <div><p class="lbl">Appointment / Date</p><p class="val mono">${escHtml(d.appointmentDate || "Standard dispatch")}</p></div>
      <div><p class="lbl">Recipient</p><p class="val">${escHtml(d.recipientName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div style="grid-column: span 2;"><p class="lbl">Delivery Address / Counter</p><p class="val">${escHtml(d.shippingAddress || "Flagship store pickup / beauty salon counter")}</p></div>
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Cosmetics, Skincare, Grooming &amp; Children's Care Items</p>
      <table>
        <thead><tr><th style="width:24px;">#</th><th>Item, Shade/Scent, Volume &amp; Safety Std.</th><th class="num" style="width:36px;">Qty</th><th class="num" style="width:74px;">Unit (USD)</th><th class="num" style="width:80px;">Total (USD)</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.skinNote ? `<p style="margin:4px 0 0;"><strong>Skin / Allergy / Gift Note:</strong> ${escHtml(d.skinNote)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Products subtotal</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Gift, consult &amp; seal care</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Delivery / salon fee</span><span class="mono">${escHtml(d.shippingFeeUsd)}</span></div>
        <div class="tot-row"><span>VAT / GST (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">GMP Authenticity &amp; Cancellation Guarantee</p>
        <p style="margin:0;">Present this QR invoice and OTP <span class="mono">${escHtml(d.handoverOtp)}</span> for delivery handover, store pickup, or salon appointment check-in. Confirmed orders cancelled prior to packing receive an instant 100% GCC refund.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Beauty &amp; Personal Care Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printCosmeticReceipt(
  d: Omit<CosmeticReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-COSMETICS|REF:${d.orderRef}|OTP:${d.handoverOtp}|${d.countryCode}|ITEMS:${d.items.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(cosmeticReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

// ─────────────────────────────────────────────────────────────────────────────
// Mobile Phone, DTH, Broadband, Data/eSIM & VoIP Recharge Receipt & Voucher
// ─────────────────────────────────────────────────────────────────────────────

export type RechargeAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type RechargeReceiptData = {
  orderRef: string;
  voucherPin: string;
  operatorName: string;
  operatorCode: string;
  category: string;
  countryCode: string;
  countryName: string;
  dialCode: string;
  regulatorStd: string;
  targetNumber: string;
  circleOrRegion?: string | null;
  planName: string;
  validityLabel: string;
  planDataLabel: string;
  monthsQty: number;
  customerName: string;
  customerEmail?: string | null;
  note?: string | null;
  addons: RechargeAddonItem[];
  subtotalUsd: string;
  addonsSubtotalUsd: string;
  convenienceFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  deliveryMode?: string | null;
  provider?: string | null;
  providerTxnId?: string | null;
  qrSvg: string;
};

export function rechargeStatusLabel(status: string): string {
  if (status === "confirmed") return "Queued — awaiting dispatch";
  if (status === "processing") return "Processing dispatch";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled & refunded";
  return status;
}

export function rechargeReceiptHtml(d: RechargeReceiptData, paper: PaperId = "A4"): string {
  const isQueued = d.status === "confirmed" || d.status === "processing";
  const isCancelled = d.status === "cancelled";
  const isLive = d.deliveryMode === "live_api" && Boolean(d.providerTxnId);
  const statusBanner = isLive
    ? `<div class="status-banner ok">
        <strong>Live Carrier Dispatch (${escHtml((d.provider || "API").toUpperCase())}):</strong> Submitted to ${escHtml(d.operatorName)} for <span class="mono">${escHtml(d.dialCode)} ${escHtml(d.targetNumber)}</span> · Carrier Txn ID: <span class="mono"><strong>${escHtml(d.providerTxnId || "")}</strong></span>.
      </div>`
    : isQueued
      ? `<div class="status-banner warn">
          <strong>Not yet sent to ${escHtml(d.operatorName)}:</strong> This order is <strong>queued for manual admin dispatch</strong> under GCC Built-in Settlement Mode. Your GCC wallet has been debited, and the tracking PIN below is for GCC receipt verification only (it is not a carrier redemption code). No live airtime or data has been transmitted to ${escHtml(d.dialCode)} ${escHtml(d.targetNumber)} yet.
        </div>`
      : isCancelled
        ? `<div class="status-banner err">
            <strong>Cancelled &amp; Refunded:</strong> This recharge order was cancelled and 100% of the GCC amount (${escHtml(d.totalGcc)} GCC) was returned to your wallet.
          </div>`
        : `<div class="status-banner ok">
            <strong>Marked Completed:</strong> This recharge order has been marked completed in the GCC Telecom Dispatch Console.
          </div>`;

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Boosters &amp; Value-Added Services</p>
          <table>
            <thead><tr><th>Service</th><th class="num" style="width:48px;">Qty</th><th class="num" style="width:82px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(d.orderRef)} — Telecom &amp; DTH Recharge Receipt</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; padding: 12px; font-size: 11px; line-height: 1.45; background: #fff; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; margin: 0 auto; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .08em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 14px; font-weight: 800; color: #e6c65c; letter-spacing: .08em; }
  .status-banner { padding: 9px 18px; font-size: 10px; line-height: 1.45; border-bottom: 1px solid #d8e6dd; }
  .status-banner.warn { background: #fffbeb; color: #92400e; border-bottom-color: #fde68a; }
  .status-banner.err { background: #fef2f2; color: #991b1b; border-bottom-color: #fecaca; }
  .status-banner.ok { background: #ecfdf5; color: #065f46; border-bottom-color: #a7f3d0; }
  .bar { padding: 12px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9.2px; color: #5d7468; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 230px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; font-size: 9.5px; color: #4a6b58; }
  @media (max-width: 600px) {
    body { padding: 6px; }
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .totals { grid-template-columns: 1fr; }
    .otp-box { text-align: left; }
  }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Telecom &amp; DTH Order Receipt</p>
        <p class="hdr-sub">${escHtml(d.operatorName)} · Ref ${escHtml(d.orderRef)} · ${escHtml(rechargeStatusLabel(d.status).toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">GCC Tracking PIN</div>
        <div class="otp-val mono">${escHtml(d.voucherPin)}</div>
      </div>
    </div>

    ${statusBanner}

    <div class="bar">
      <div>
        <p class="lbl">Subscriber / Target Account</p>
        <p class="val mono">${escHtml(d.dialCode)} ${escHtml(d.targetNumber)}${d.circleOrRegion ? ` (${escHtml(d.circleOrRegion)})` : ""}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">Telecom Regulator</p>
        <p class="val">${escHtml(d.regulatorStd)}</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Country</p><p class="val">${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Service Category</p><p class="val">${escHtml(d.category.replace(/_/g, " "))}</p></div>
      <div><p class="lbl">Cycles / Qty</p><p class="val mono">${d.monthsQty} × (${escHtml(d.validityLabel)})</p></div>
      <div><p class="lbl">Plan / Bouquet</p><p class="val">${escHtml(d.planName)}</p></div>
      <div><p class="lbl">Allowance</p><p class="val">${escHtml(d.planDataLabel)}</p></div>
      <div><p class="lbl">Account Holder</p><p class="val">${escHtml(d.customerName)}${d.customerEmail ? ` · ${escHtml(d.customerEmail)}` : ""}</p></div>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.note ? `<p style="margin:4px 0 0;"><strong>Subscriber Note:</strong> ${escHtml(d.note)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Plan (${d.monthsQty} cycle${d.monthsQty > 1 ? "s" : ""})</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Boosters &amp; VAS</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Clearing fee</span><span class="mono">${escHtml(d.convenienceFeeUsd)}</span></div>
        <div class="tot-row"><span>VAT / GST / Telecom tax (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Built-in Settlement &amp; Refund Policy</p>
        <p style="margin:0;">Reference <span class="mono">${escHtml(d.orderRef)}</span> and tracking PIN <span class="mono">${escHtml(d.voucherPin)}</span> identify this order in the GCC Telecom Dispatch queue. Live carrier top-up requires manual admin fulfillment or a connected telecom aggregator API. Queued orders cancelled prior to dispatch receive an instant 100% GCC refund back to the originating wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Telecom &amp; DTH Clearing · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function generateRechargeQrSvg(d: Omit<RechargeReceiptData, "qrSvg">): Promise<string> {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-RECHARGE|REF:${d.orderRef}|PIN:${d.voucherPin}|OP:${d.operatorCode}|${d.countryCode}|NUM:${d.dialCode}${d.targetNumber}|GCC:${d.totalGcc}|STATUS:${d.status}${d.providerTxnId ? `|PTX:${d.providerTxnId}` : ""}`;
  return QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
}

export async function printRechargeReceipt(
  d: Omit<RechargeReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const qrSvg = await generateRechargeQrSvg(d);
  openPrint(rechargeReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

export async function downloadRechargeReceipt(
  d: Omit<RechargeReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const qrSvg = await generateRechargeQrSvg(d);
  const html = rechargeReceiptHtml({ ...d, qrSvg }, paper);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `GCC-Recharge-${d.orderRef}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Mobile Phones, Smartphones, Android, Laptops & Computers Warranty Invoice
// ─────────────────────────────────────────────────────────────────────────────

export type ElectronicsLineItem = {
  sku: string;
  name: string;
  brandName: string;
  category: string;
  selectedStorage: string;
  selectedColor: string;
  warrantyMonths: number;
  safetyStandard: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type ElectronicsAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type ElectronicsReceiptData = {
  orderRef: string;
  warrantySerial: string;
  handoverOtp: string;
  brandName: string;
  storeName: string;
  city: string;
  countryCode: string;
  countryName: string;
  safetyStd: string;
  fulfillmentMode: string;
  appointmentDate?: string | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  deviceNote?: string | null;
  items: ElectronicsLineItem[];
  addons: ElectronicsAddonItem[];
  subtotalUsd: string;
  addonsSubtotalUsd: string;
  shippingFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

export function electronicsReceiptHtml(d: ElectronicsReceiptData, paper: PaperId = "A4"): string {
  const itemRows = d.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(i.name)}</strong><br><span class="sub">${escHtml(i.brandName)} · ${escHtml(i.selectedStorage)} · ${escHtml(i.selectedColor)} · ${i.warrantyMonths}m Warranty · ${escHtml(i.safetyStandard)}</span></td>
        <td class="num mono">${i.quantity}</td>
        <td class="num mono">$${i.unitPriceUsd.toFixed(2)}</td>
        <td class="num mono">$${i.lineTotalUsd.toFixed(2)}</td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Protection Plans, Setup &amp; Accessories</p>
          <table>
            <thead><tr><th>Service / Add-on</th><th class="num" style="width:48px;">Qty</th><th class="num" style="width:82px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${a.lineTotalUsd.toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — Electronics Tax Invoice &amp; Warranty</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #07130e 0%, #0d2a1d 60%, #143f2b 100%); color: #eaf6ef; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #9fd0b6; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #9fd0b6; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .14em; }
  .bar { padding: 12px 18px; background: #f8fbf9; border-bottom: 1px dashed #9fc0ae; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d8e6dd; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #5d7468; margin: 0; }
  .val { font-size: 11.5px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d8e6dd; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #4a6b58; border-bottom: 1.5px solid #c3d9cc; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e6f0ea; font-size: 10.5px; vertical-align: top; }
  .sub { font-size: 9.2px; color: #5d7468; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d8e6dd; display: grid; grid-template-columns: 1fr 230px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #314d3e; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0d2a1d; border-top: 1.5px solid #0d2a1d; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d8e6dd; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f2f7f4; border-top: 1px solid #d8e6dd; display: flex; justify-content: space-between; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">GCC Electronics &amp; Computing Warranty Invoice</p>
        <p class="hdr-sub">${escHtml(d.brandName)} · Ref ${escHtml(d.orderRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Handover OTP</div>
        <div class="otp-val mono">${escHtml(d.handoverOtp)}</div>
      </div>
    </div>

    <div class="bar">
      <div>
        <p class="lbl">Warranty Certificate Serial</p>
        <p class="val mono">${escHtml(d.warrantySerial)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">Compliance &amp; Radio Safety</p>
        <p class="val">${escHtml(d.safetyStd)}</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Authorized Tech Hub</p><p class="val">${escHtml(d.storeName)}</p></div>
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Fulfillment</p><p class="val">${escHtml(d.fulfillmentMode.replace(/_/g, " "))}${d.appointmentDate ? ` · ${escHtml(d.appointmentDate)}` : ""}</p></div>
      <div><p class="lbl">Registered Owner</p><p class="val">${escHtml(d.recipientName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div style="grid-column: span 2;"><p class="lbl">Delivery Address / Pickup Counter</p><p class="val">${escHtml(d.shippingAddress || "Flagship store pickup / trade-in desk")}</p></div>
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Mobile Phones, Smartphones, Android, Laptops &amp; Computers</p>
      <table>
        <thead><tr><th style="width:24px;">#</th><th>Device, Storage, Color &amp; Certification</th><th class="num" style="width:36px;">Qty</th><th class="num" style="width:74px;">Unit (USD)</th><th class="num" style="width:80px;">Total (USD)</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#4a6b58;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.deviceNote ? `<p style="margin:4px 0 0;"><strong>Order / Trade-In Note:</strong> ${escHtml(d.deviceNote)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Devices subtotal</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Care+ &amp; accessories</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Insured delivery</span><span class="mono">${escHtml(d.shippingFeeUsd)}</span></div>
        <div class="tot-row"><span>VAT / GST (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.5px; color:#314d3e;">
        <p style="margin:0 0 4px; font-weight:700; color:#0d2a1d;">Global Warranty &amp; Refund Guarantee</p>
        <p style="margin:0;">Keep warranty serial <span class="mono">${escHtml(d.warrantySerial)}</span> and present OTP <span class="mono">${escHtml(d.handoverOtp)}</span> on delivery or pickup. Confirmed orders cancelled prior to packing receive an instant 100% GCC refund back to the originating wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Electronics &amp; Computing Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printElectronicsReceipt(
  d: Omit<ElectronicsReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-ELECTRONICS|REF:${d.orderRef}|WRN:${d.warrantySerial}|OTP:${d.handoverOtp}|${d.countryCode}|ITEMS:${d.items.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#07130e", light: "#ffffff" },
  });
  openPrint(electronicsReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}

export type HealthcareLineItem = {
  sku: string;
  name: string;
  category: string;
  groupName: string;
  packOrUnit: string;
  regulatoryCode: string;
  accreditationStd: string;
  prescriptionRequired: boolean;
  coldChain: boolean;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type HealthcareAddonItem = {
  sku: string;
  name: string;
  unitLabel: string;
  quantity: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
};

export type HealthcareReceiptData = {
  orderRef: string;
  authCode: string;
  handoverOtp: string;
  facilityName: string;
  facilityType: string;
  groupName: string;
  city: string;
  countryCode: string;
  countryName: string;
  regulatorStd: string;
  fulfillmentMode: string;
  appointmentDate?: string | null;
  prescriptionRef?: string | null;
  requiresPrescription: boolean;
  coldChainRequired: boolean;
  patientOrBuyerName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  clinicalNote?: string | null;
  items: HealthcareLineItem[];
  addons: HealthcareAddonItem[];
  subtotalUsd: string;
  addonsSubtotalUsd: string;
  shippingFeeUsd: string;
  taxPct: number;
  taxUsd: string;
  currency: string;
  totalGcc: string;
  totalUsd: string;
  totalLocal: string;
  status: string;
  qrSvg: string;
};

function facilityDocTitle(facilityType: string): string {
  if (facilityType === "hospital") return "Hospital Care Authorization & Tax Invoice";
  if (facilityType === "clinic") return "Clinic Appointment, Lab Slip & Tax Invoice";
  if (facilityType === "wholesale_agency") return "WHO GDP Wholesale Medical Manifest & Invoice";
  return "Licensed Pharmacy Receipt & Tax Invoice";
}

export function healthcareReceiptHtml(d: HealthcareReceiptData, paper: PaperId = "A4"): string {
  const itemRows = d.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escHtml(i.name)}</strong><br><span class="sub">${escHtml(i.groupName)} · ${escHtml(i.packOrUnit)} · ${escHtml(i.regulatoryCode)} · ${escHtml(i.accreditationStd)}${i.prescriptionRequired ? " · Rx Required" : ""}${i.coldChain ? " · Cold-Chain 2–8°C" : ""}</span></td>
        <td class="num mono">${i.quantity}</td>
        <td class="num mono">$${Number(i.unitPriceUsd).toFixed(2)}</td>
        <td class="num mono">$${Number(i.lineTotalUsd).toFixed(2)}</td>
      </tr>`,
    )
    .join("");

  const addonRows =
    d.addons.length === 0
      ? ""
      : `<div class="sec">
          <p class="lbl" style="margin-bottom:4px;">Clinical Support, Cold-Chain Logistics &amp; Documentation</p>
          <table>
            <thead><tr><th>Service / Add-on</th><th class="num" style="width:48px;">Qty</th><th class="num" style="width:82px;">Total (USD)</th></tr></thead>
            <tbody>
              ${d.addons
                .map(
                  (a) => `<tr>
                    <td>${escHtml(a.name)} <span class="sub">(${escHtml(a.unitLabel)})</span></td>
                    <td class="num mono">${a.quantity}</td>
                    <td class="num mono">$${Number(a.lineTotalUsd).toFixed(2)}</td>
                  </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`;

  const complianceFlags = [
    d.requiresPrescription ? `Rx Ref: ${d.prescriptionRef || "Pending pharmacist check"}` : "No Rx required / Care booking",
    d.coldChainRequired ? "Cold-Chain Verified (2–8°C)" : "Standard ambient / In-facility",
  ].join(" · ");

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(d.orderRef)} — ${escHtml(facilityDocTitle(d.facilityType))}</title>
<style>
  ${paperCss(paper)}
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #10231a; margin: 0; font-size: 11px; line-height: 1.45; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .cert { border: 1.5px solid #0d2a1d; border-radius: 10px; overflow: hidden; max-width: 185mm; }
  .hdr { background: linear-gradient(135deg, #071915 0%, #0d332a 55%, #124c3e 100%); color: #eaf6f3; padding: 15px 18px; display: flex; justify-content: space-between; align-items: center; }
  .hdr-brand { font-size: 13px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #e6c65c; margin: 0; }
  .hdr-sub { font-size: 10px; color: #a7dfd0; margin: 2px 0 0; text-transform: uppercase; letter-spacing: .1em; }
  .otp-box { text-align: right; }
  .otp-lbl { font-size: 9px; color: #a7dfd0; text-transform: uppercase; letter-spacing: .12em; }
  .otp-val { font-size: 18px; font-weight: 800; color: #e6c65c; letter-spacing: .14em; }
  .bar { padding: 11px 18px; background: #f3faf7; border-bottom: 1px dashed #9fc8bc; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 14px; padding: 12px 18px; border-bottom: 1px solid #d5e6e0; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: .09em; color: #4d6f64; margin: 0; }
  .val { font-size: 11.3px; font-weight: 600; margin: 2px 0 0; word-break: break-word; }
  .sec { padding: 10px 18px; border-bottom: 1px solid #d5e6e0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .08em; color: #3c6558; border-bottom: 1.5px solid #bcd8ce; padding: 5px 4px; }
  td { padding: 6px 4px; border-bottom: 1px solid #e4f0ec; font-size: 10.3px; vertical-align: top; }
  .sub { font-size: 9.1px; color: #547268; margin-top: 1px; }
  .totals { padding: 12px 18px; border-bottom: 1px solid #d5e6e0; display: grid; grid-template-columns: 1fr 235px; gap: 16px; align-items: end; }
  .tot-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #2b4c41; }
  .tot-grand { display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; color: #0b2c22; border-top: 1.5px solid #0b2c22; margin-top: 5px; padding-top: 5px; }
  .qr-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 18px; }
  .qr { width: 90px; height: 90px; border: 1px solid #d5e6e0; border-radius: 6px; padding: 4px; background: #fff; flex-shrink: 0; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .foot { padding: 10px 18px; background: #f0f8f5; border-top: 1px solid #d5e6e0; display: flex; justify-content: space-between; font-size: 9.4px; color: #4a6b5f; }
</style></head><body>
  <div class="cert">
    <div class="hdr">
      <div>
        <p class="hdr-brand">${escHtml(facilityDocTitle(d.facilityType))}</p>
        <p class="hdr-sub">${escHtml(d.groupName)} · Ref ${escHtml(d.orderRef)} · ${escHtml(d.status.toUpperCase())}</p>
      </div>
      <div class="otp-box">
        <div class="otp-lbl">Handover OTP</div>
        <div class="otp-val mono">${escHtml(d.handoverOtp)}</div>
      </div>
    </div>

    <div class="bar">
      <div>
        <p class="lbl">Medical Authorization Code</p>
        <p class="val mono">${escHtml(d.authCode)}</p>
      </div>
      <div style="text-align:right;">
        <p class="lbl">National Regulator &amp; Accreditation</p>
        <p class="val">${escHtml(d.regulatorStd)}</p>
      </div>
    </div>

    <div class="grid">
      <div><p class="lbl">Accredited Facility</p><p class="val">${escHtml(d.facilityName)}</p></div>
      <div><p class="lbl">Location</p><p class="val">${escHtml(d.city)}, ${escHtml(d.countryName)} (${escHtml(d.countryCode)})</p></div>
      <div><p class="lbl">Fulfillment / Visit</p><p class="val">${escHtml(d.fulfillmentMode.replace(/_/g, " "))}${d.appointmentDate ? ` · ${escHtml(d.appointmentDate)}` : ""}</p></div>
      <div><p class="lbl">Patient / Authorized Buyer</p><p class="val">${escHtml(d.patientOrBuyerName)} · ${escHtml(d.recipientPhone)}</p></div>
      <div style="grid-column: span 2;"><p class="lbl">Compliance &amp; Handling</p><p class="val">${escHtml(complianceFlags)}</p></div>
      ${d.shippingAddress ? `<div style="grid-column: span 3;"><p class="lbl">Delivery / Receiving Warehouse Address</p><p class="val">${escHtml(d.shippingAddress)}</p></div>` : ""}
    </div>

    <div class="sec">
      <p class="lbl" style="margin-bottom:4px;">Clinical Services, Diagnostics, Medicines &amp; Wholesale Medical Supplies</p>
      <table>
        <thead><tr><th style="width:24px;">#</th><th>Item, Regulatory Code &amp; Standard</th><th class="num" style="width:36px;">Qty</th><th class="num" style="width:74px;">Unit (USD)</th><th class="num" style="width:80px;">Total (USD)</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>

    ${addonRows}

    <div class="totals">
      <div style="font-size:10px; color:#45685c;">
        <p style="margin:0 0 3px;"><strong>Settled from GCC Wallet:</strong> <span class="mono">${escHtml(d.totalGcc)} GCC</span></p>
        <p style="margin:0;"><strong>Local FX Equivalent:</strong> <span class="mono">${escHtml(d.currency)} ${escHtml(d.totalLocal)} (${escHtml(d.totalUsd)})</span></p>
        ${d.clinicalNote ? `<p style="margin:4px 0 0;"><strong>Clinical / Dispatch Note:</strong> ${escHtml(d.clinicalNote)}</p>` : ""}
      </div>
      <div>
        <div class="tot-row"><span>Items &amp; services subtotal</span><span class="mono">${escHtml(d.subtotalUsd)}</span></div>
        <div class="tot-row"><span>Support &amp; documentation</span><span class="mono">${escHtml(d.addonsSubtotalUsd)}</span></div>
        <div class="tot-row"><span>Delivery / cold-chain freight</span><span class="mono">${escHtml(d.shippingFeeUsd)}</span></div>
        <div class="tot-row"><span>Medical VAT / GST (${d.taxPct}%)</span><span class="mono">${escHtml(d.taxUsd)}</span></div>
        <div class="tot-grand"><span>Total</span><span class="mono">${escHtml(d.totalUsd)}</span></div>
      </div>
    </div>

    <div class="qr-row">
      <div style="font-size:10.3px; color:#2f4e43;">
        <p style="margin:0 0 4px; font-weight:700; color:#0b2c22;">International Healthcare Verification &amp; Refund Policy</p>
        <p style="margin:0;">Present authorization <span class="mono">${escHtml(d.authCode)}</span> and OTP <span class="mono">${escHtml(d.handoverOtp)}</span> at check-in, pharmacy counter, or freight receiving dock. Confirmed orders cancelled prior to verification or dispatch receive an automatic 100% GCC refund back to the originating wallet.</p>
      </div>
      <div class="qr">${d.qrSvg}</div>
    </div>

    <div class="foot">
      <span>Global Consumer Coin Healthcare &amp; Medical Network · globalconsumerscoins.com</span>
      <span>SWIFT/BIC ${escHtml(BANK_SWIFT_CODE)}</span>
    </div>
  </div>
</body></html>`;
}

export async function printHealthcareReceipt(
  d: Omit<HealthcareReceiptData, "qrSvg">,
  paper: PaperId = "A4",
) {
  const QRCode = (await import("qrcode")).default;
  const payload = `GCC-HEALTHCARE|REF:${d.orderRef}|AUTH:${d.authCode}|OTP:${d.handoverOtp}|${d.countryCode}|TYPE:${d.facilityType}|ITEMS:${d.items.length}|GCC:${d.totalGcc}`;
  const qrSvg = await QRCode.toString(payload, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#071915", light: "#ffffff" },
  });
  openPrint(healthcareReceiptHtml({ ...d, qrSvg }, paper), 920, 1080);
}
