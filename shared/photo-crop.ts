// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — photograph crop geometry (client + tests).
//
// The card prints the member's photograph in a 20 × 25 mm frame, so the crop is
// 4:5. That number is not a taste decision: it is the shape of the hole the
// picture goes into, and a crop of any other shape either leaves white bars on
// the card or cuts the face off. `CARD_PHOTO_ASPECT` is therefore derived from
// the same 20 × 25 the print sheet uses, and a test pins the two together.
//
// The geometry lives here, away from the canvas, for one reason: it is the part
// that can be wrong in a way nobody notices until a card is printed. Keeping it
// pure means the test suite can check that the crop always lands inside the
// picture, always has the card's shape, and always respects the rotation —
// without a browser.
// ─────────────────────────────────────────────────────────────────────────────

/** The card's photograph frame: 20 mm wide by 25 mm tall. */
export const CARD_PHOTO_MM = { w: 20, h: 25 } as const;

/** Width ÷ height of the card's photograph frame — 4:5. */
export const CARD_PHOTO_ASPECT = CARD_PHOTO_MM.w / CARD_PHOTO_MM.h;

/**
 * The size the crop is rendered at before upload.
 *
 * The card prints the picture at 20 × 25 mm, which at 300 dpi is 236 × 295 px.
 * 240 × 300 is that, rounded up, so the printed card is as sharp as the printer
 * can make it and no sharper — a larger canvas would only cost upload bytes.
 */
export const CARD_PHOTO_OUT_W = 240;
export const CARD_PHOTO_OUT_H = 300;

/** Quarter turns only. A free angle would resample the face and blur it. */
export type PhotoRotation = 0 | 90 | 180 | 270;

export type PhotoCropState = {
  rotation: PhotoRotation;
  /** 1 = the largest 4:5 rectangle that fits; 4 = four times tighter. */
  zoom: number;
  /** −1 = hard left/top, 0 = centred, 1 = hard right/bottom. */
  panX: number;
  panY: number;
};

export const DEFAULT_PHOTO_CROP: PhotoCropState = {
  rotation: 0,
  zoom: 1,
  panX: 0,
  panY: 0,
};

/**
 * Clamp a number into a range.
 *
 * NaN is the case this exists for: a slider that has not been touched yet, or a
 * pan computed from a zero-width element, can produce one, and `Math.min`/
 * `Math.max` propagate NaN straight through into a canvas transform — which
 * silently draws nothing. NaN therefore becomes the lower bound, a definite
 * value. The infinities are ordinary clamps: +∞ is above the range, not below it.
 */
export function clamp(value: number, lo: number, hi: number): number {
  if (Number.isNaN(value)) return lo;
  return Math.min(hi, Math.max(lo, value));
}

/** The next quarter turn, in the given direction. */
export function nextRotation(current: PhotoRotation, direction: 1 | -1): PhotoRotation {
  const steps = [0, 90, 180, 270] as const;
  const i = steps.indexOf(current);
  const next = (i + direction + steps.length) % steps.length;
  return steps[next];
}

export type PhotoCropRect = {
  /** The picture's dimensions AFTER rotation — a quarter turn swaps them. */
  rotatedW: number;
  rotatedH: number;
  /** The crop rectangle, in rotated-picture pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * Where the 4:5 crop sits on the (rotated) picture.
 *
 * The crop is the largest 4:5 rectangle that fits, divided by the zoom, then
 * slid by the pan. Pan is expressed as a fraction of the slack rather than in
 * pixels so that the same state means the same framing at any zoom level and on
 * any picture size — which is what lets the small preview and the exported
 * canvas be drawn by the same function and agree exactly.
 */
export function cropRect(state: PhotoCropState, srcW: number, srcH: number): PhotoCropRect {
  const swap = state.rotation === 90 || state.rotation === 270;
  const rotatedW = Math.max(1, swap ? srcH : srcW);
  const rotatedH = Math.max(1, swap ? srcW : srcH);

  const zoom = clamp(state.zoom, 1, 4);

  // The largest 4:5 rectangle that fits inside the rotated picture.
  let baseW = rotatedW;
  let baseH = baseW / CARD_PHOTO_ASPECT;
  if (baseH > rotatedH) {
    baseH = rotatedH;
    baseW = baseH * CARD_PHOTO_ASPECT;
  }

  const w = baseW / zoom;
  const h = baseH / zoom;

  // Whatever is left over after the crop is the room the pan can use. At zoom 1
  // one axis has none, so panning along it does nothing rather than pushing the
  // crop off the picture.
  const slackX = Math.max(0, rotatedW - w);
  const slackY = Math.max(0, rotatedH - h);

  const x = (slackX / 2) * (1 + clamp(state.panX, -1, 1));
  const y = (slackY / 2) * (1 + clamp(state.panY, -1, 1));

  return { rotatedW, rotatedH, x, y, w, h };
}
