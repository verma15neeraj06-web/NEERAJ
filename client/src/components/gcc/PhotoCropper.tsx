import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CARD_PHOTO_OUT_H,
  CARD_PHOTO_OUT_W,
  DEFAULT_PHOTO_CROP,
  clamp,
  cropRect,
  nextRotation,
  type PhotoCropState,
} from "@shared/photo-crop";

/**
 * Draw the cropped photograph into a canvas.
 *
 * The same function draws the on-screen preview and the exported file, which is
 * the whole point: a preview drawn by CSS and an export drawn by canvas are two
 * implementations of one geometry, and they drift. Here there is one.
 *
 * The transform chain, in order:
 *   1. scale by `outW / crop.w`, so the crop rectangle becomes the canvas;
 *   2. translate by `-crop.x, -crop.y` (in that scaled space), so the crop's
 *      top-left corner lands on the canvas origin;
 *   3. move to the centre of the ROTATED picture and rotate — the picture is
 *      drawn centred on that point, so a quarter turn swaps its bounding box
 *      exactly onto the rotated dimensions `cropRect` reported.
 */
function drawCrop(
  canvas: HTMLCanvasElement,
  img: ImageBitmap,
  state: PhotoCropState,
  outW: number,
  outH: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = outW;
  canvas.height = outH;

  // White behind the picture: a transparent PNG flattened onto black would print
  // as a dark rectangle on the card.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);

  const r = cropRect(state, img.width, img.height);
  const scale = outW / r.w;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-r.x, -r.y);
  ctx.translate(r.rotatedW / 2, r.rotatedH / 2);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
  ctx.restore();
}

/** The size the preview is displayed at, in CSS pixels. 4:5, like the card. */
const PREVIEW_W = 220;
const PREVIEW_H = 275;

/**
 * Crop and rotate a photograph before it is uploaded.
 *
 * The card prints the picture in a 20 × 25 mm frame, so the crop is 4:5 and the
 * frame on screen is 4:5 — what the administrator frames here is what the card
 * prints, not an approximation of it.
 *
 * Rotation is quarter turns only. A free angle would resample the face and blur
 * it at card size, and a crooked passport photo is almost always a phone held
 * sideways rather than a genuinely tilted head.
 */
export function PhotoCropper({
  file,
  title = "Crop the photograph",
  onCancel,
  onConfirm,
}: {
  file: File;
  title?: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<PhotoCropState>(DEFAULT_PHOTO_CROP);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  // Decode the chosen picture once. `createImageBitmap` is what the uploader
  // already uses, so a format it cannot open is refused here rather than after
  // the administrator has framed a crop that can never be saved.
  useEffect(() => {
    let cancelled = false;
    let bitmap: ImageBitmap | null = null;
    setImg(null);
    setProblem(null);
    setState(DEFAULT_PHOTO_CROP);

    createImageBitmap(file)
      .then((b) => {
        if (cancelled) {
          b.close?.();
          return;
        }
        bitmap = b;
        setImg(b);
      })
      .catch(() => {
        if (!cancelled) {
          setProblem("This picture could not be opened. Use a JPEG, PNG or WebP image.");
        }
      });

    return () => {
      cancelled = true;
      bitmap?.close?.();
    };
  }, [file]);

  // Redraw the preview whenever the picture or the framing changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    drawCrop(canvas, img, state, CARD_PHOTO_OUT_W, CARD_PHOTO_OUT_H);
  }, [img, state]);

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const start = dragRef.current;
    if (!start || !img) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    dragRef.current = { x: e.clientX, y: e.clientY };

    const r = cropRect(state, img.width, img.height);
    const slackX = Math.max(0, r.rotatedW - r.w);
    const slackY = Math.max(0, r.rotatedH - r.h);
    const perDisplayX = r.w / Math.max(1, rect.width);
    const perDisplayY = r.h / Math.max(1, rect.height);

    // Dragging the picture right shows more of its left side, which means the
    // crop window moves left — hence the minus. Pan is a fraction of the slack,
    // so the same drag means the same thing at every zoom level.
    setState((s) => ({
      ...s,
      panX: slackX > 0 ? clamp(s.panX - (2 * dx * perDisplayX) / slackX, -1, 1) : s.panX,
      panY: slackY > 0 ? clamp(s.panY - (2 * dy * perDisplayY) / slackY, -1, 1) : s.panY,
    }));
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  async function confirm() {
    if (!img) return;
    setBusy(true);
    setProblem(null);
    try {
      const canvas = document.createElement("canvas");
      drawCrop(canvas, img, state, CARD_PHOTO_OUT_W, CARD_PHOTO_OUT_H);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (!blob) throw new Error("The cropped photograph could not be prepared.");
      const base = file.name.replace(/\.[^.]+$/, "") || "photograph";
      onConfirm(new File([blob], `${base}.jpg`, { type: "image/jpeg" }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The cropped photograph could not be prepared.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-[420px] rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <div>
            <p className="text-[13.5px] font-semibold text-foreground">{title}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              The card prints the photograph at 20 × 25 mm, so the frame is 4:5.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div className="flex justify-center">
            <div
              className="overflow-hidden rounded-md border border-border bg-secondary"
              style={{ width: PREVIEW_W, height: PREVIEW_H }}
            >
              {img ? (
                <canvas
                  ref={canvasRef}
                  width={CARD_PHOTO_OUT_W}
                  height={CARD_PHOTO_OUT_H}
                  style={{
                    width: PREVIEW_W,
                    height: PREVIEW_H,
                    display: "block",
                    touchAction: "none",
                  }}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center px-4 text-center text-[11.5px] text-muted-foreground">
                  {problem ?? "Opening the photograph…"}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setState((s) => ({ ...s, rotation: nextRotation(s.rotation, -1) }))}
              disabled={!img}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Left
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setState((s) => ({ ...s, rotation: nextRotation(s.rotation, 1) }))}
              disabled={!img}
            >
              <RotateCw className="h-3.5 w-3.5" />
              Right
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setState(DEFAULT_PHOTO_CROP)}
              disabled={!img}
            >
              Reset
            </Button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <ZoomOut className="h-3.5 w-3.5" />
                Zoom
              </span>
              <span className="num">{state.zoom.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={state.zoom}
              disabled={!img}
              onChange={(e) => setState((s) => ({ ...s, zoom: Number(e.target.value) }))}
              className="w-full accent-[hsl(var(--mint))]"
              aria-label="Zoom"
            />
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ZoomIn className="h-3 w-3" />
              Drag the picture to move it inside the frame.
            </p>
          </div>

          {problem && img && (
            <p className="text-[11.5px] leading-snug text-destructive-foreground">{problem}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={() => void confirm()} disabled={!img || busy}>
            <Check className="h-3.5 w-3.5" />
            {busy ? "Preparing…" : "Use this photograph"}
          </Button>
        </div>
      </div>
    </div>
  );
}
