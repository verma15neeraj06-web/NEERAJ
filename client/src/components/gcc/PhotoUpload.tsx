import { useEffect, useRef, useState } from "react";
import { Crop, ImagePlus, Loader2, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { registrationPhotoProblem, REGISTRATION_PHOTO_TYPES } from "@shared/registration";
import { PhotoCropper } from "@/components/gcc/PhotoCropper";

/**
 * The most base64 characters one upload may carry.
 *
 * tRPC's body cap is 128 KB for the whole request (`_core/index.ts`), and base64
 * inflates bytes by a third, so the image itself has to be small. 84 KB of
 * encoded data leaves room for the JSON envelope and the other fields in the
 * same call. A photograph is printed at 58×72 px on a CR80 card, so this is far
 * more resolution than the card can show.
 */
const MAX_ENCODED_CHARS = 84 * 1024;

/**
 * Downscale and re-encode a chosen photograph so it fits one upload.
 *
 * Two reasons this is not optional. The obvious one is size: a phone photo is
 * several megabytes and the request cap is 128 KB. The less obvious one is that
 * re-encoding through a canvas strips EXIF — including the GPS coordinates a
 * phone camera writes into every picture. A member's home address should not
 * travel to a card-printing pipeline because they attached a selfie.
 *
 * The loop lowers quality first, then dimensions, until the encoded string fits.
 * It gives up rather than sending something the server will refuse.
 */
async function preparePhoto(file: File): Promise<{ data: string; contentType: "image/jpeg" }> {
  const bitmap = await createImageBitmap(file);
  let maxSide = 720;
  let quality = 0.82;

  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot prepare the photograph.");
    // White behind the image: a transparent PNG flattened onto black would print
    // as a dark rectangle on the card.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
    if (data.length <= MAX_ENCODED_CHARS) {
      bitmap.close?.();
      return { data, contentType: "image/jpeg" };
    }
    // Shrink the picture before dropping quality further: a slightly smaller
    // sharp image reads better on a card than a full-size blurry one.
    if (attempt % 2 === 0) maxSide = Math.round(maxSide * 0.8);
    else quality = Math.max(0.4, quality - 0.12);
  }

  bitmap.close?.();
  throw new Error("That photograph could not be reduced enough to upload. Try a smaller image.");
}

/**
 * Put a photograph into storage and return its key.
 *
 * The bytes go to THIS app's server (`files.uploadPhoto`), which writes them to
 * storage. The template's browser-direct PUT cannot be used here: the signed URL
 * points at the object bucket, and that bucket answers no CORS preflight, so a
 * browser PUT fails with "Failed to fetch" before a byte is sent.
 *
 * Both upload procedures are `protectedProcedure`, which is why a FORM THAT IS
 * STILL CREATING THE ACCOUNT cannot call this: there is no session yet.
 * `Register` and `AdminRegister` therefore collect the File with `PhotoPicker`
 * and call this once the account exists.
 */
export function usePhotoUpload() {
  const uploadPhoto = trpc.files.uploadPhoto.useMutation();

  return async function upload(file: File): Promise<string> {
    const { data, contentType } = await preparePhoto(file);
    const res = await uploadPhoto.mutateAsync({
      name: file.name.replace(/\.[^.]+$/, "") + ".jpg",
      contentType,
      data,
    });
    return res.key;
  };
}

const ACCEPT = REGISTRATION_PHOTO_TYPES.join(",");

/** The framed preview, shared by both pickers. */
function PhotoFrame({ src, busy }: { src: string | null; busy: boolean }) {
  return (
    <div
      className={cn(
        "relative flex h-[104px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-md border bg-secondary/40",
        src ? "border-border" : "border-dashed border-border",
      )}
    >
      {src ? (
        <img src={src} alt="Your photograph" className="h-full w-full object-cover" />
      ) : (
        <ImagePlus className="h-6 w-6 text-muted-foreground/60" />
      )}
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/70">
          <Loader2 className="h-4 w-4 animate-spin text-mint" />
        </div>
      )}
    </div>
  );
}

function PhotoHint({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] leading-snug text-muted-foreground">{children}</p>;
}

/**
 * Pick a photograph and hand the File upward, WITHOUT uploading it.
 *
 * For a form that is still creating the account. It validates the same limits the
 * uploader enforces, so a 12 MB HEIC is refused on the spot instead of failing
 * after the account has already been opened.
 */
export function PhotoPicker({
  file,
  onPick,
  label = "Recent photograph",
  hint,
  disabled,
}: {
  file: File | null;
  onPick: (file: File | null) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // One object URL per chosen file; the previous one is revoked as it is
  // replaced, and the last one when the component goes away.
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(next: File | undefined) {
    if (!next) return;
    const problem = registrationPhotoProblem(next);
    if (problem) {
      setError(problem);
      onPick(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError(null);
    onPick(next);
    if (inputRef.current) inputRef.current.value = "";
  }

  function clear() {
    setError(null);
    onPick(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-[12px] font-medium text-foreground/90">{label}</Label>
      <div className="flex items-start gap-3">
        <PhotoFrame src={preview} busy={false} />
        <div className="min-w-0 flex-1 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            disabled={disabled}
            onChange={(e) => choose(e.target.files?.[0])}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              {file ? "Replace photograph" : "Choose photograph"}
            </Button>
            {file && (
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={clear}>
                <X className="mr-1 h-3 w-3" />
                Remove
              </Button>
            )}
          </div>
          {file && <p className="truncate text-[11.5px] text-foreground/70">{file.name}</p>}
          <PhotoHint>
            {hint ??
              "Required — a card cannot be issued without one. A recent passport-style photo, JPEG, PNG or WebP up to 5 MB; it is printed on your photo ID card and is good for five years."}
          </PhotoHint>
          {error && <p className="text-[11.5px] leading-snug text-destructive-foreground">{error}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * One photograph upload, for a page where the member is already signed in.
 *
 * It owns the three things a caller should not have to repeat: the pre-flight
 * size/type refusal, the object-URL preview, and revoking that URL so a re-render
 * does not leak it. It reports the committed KEY upward; `null` means "no new
 * photograph chosen", which a caller with a picture already on file should read
 * as "leave the one there alone".
 */
export function PhotoUpload({
  value,
  onChange,
  existingUrl,
  existingKey,
  label = "Recent photograph",
  hint,
  disabled,
}: {
  /** The committed storage key, or null when nothing new has been chosen. */
  value: string | null;
  onChange: (key: string | null) => void;
  /** A photograph already on file, shown until a new one is chosen. */
  existingUrl?: string | null;
  /**
   * The storage key of the photograph on file, so it can be re-framed.
   *
   * Separate from `existingUrl` because the two answer different questions: the
   * URL is what the frame displays, the key is what the server needs to hand the
   * bytes back for the cropper. A caller that has only a URL still gets the
   * upload path, just not the re-frame button.
   */
  existingKey?: string | null;
  label?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const uploadPhoto = usePhotoUpload();
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  // Set when the member removes the picture already on file. Without it, clearing
  // the preview would fall straight back to `existingUrl` and the picture would
  // reappear — the removal would look like it had failed.
  const [cleared, setCleared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The picture waiting to be framed. Choosing a file opens the cropper rather
  // than uploading straight away: the card prints a 4:5 window, and a phone photo
  // is almost never 4:5, so an uncropped upload is a face with its chin or its
  // forehead cut off. Nothing is uploaded until the member confirms the framing.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // `readOwnPhoto` is a query, but it is called imperatively here (on a click),
  // so it goes through the utils client's `fetch` rather than a `useQuery` that
  // would run on every render.
  const utils = trpc.useUtils();

  // The object URL belongs to this component, so it is revoked here — both when
  // it is replaced and when the component unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  // What the frame shows: the picture just chosen, otherwise the one on file
  // unless it has been removed here.
  const shown = preview ?? (cleared ? null : (existingUrl ?? null));

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);

    const problem = registrationPhotoProblem(file);
    if (problem) {
      setError(problem);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    // Hand the file to the cropper; `onPhoto` runs only once the member has
    // framed it. A file that cannot be decoded is refused there, before upload.
    setCropSource(null);
    setCropFile(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  /**
   * Re-frame the photograph already on file.
   *
   * The member's own upload is whatever their phone produced — often a portrait
   * shot with the head small in the frame, or sideways — and this is the only way
   * to fix that without asking them to take another picture. The bytes come from
   * `files.readOwnPhoto`, NOT from `fetch('/app-storage/…')`: the stored object is
   * on the platform's bucket, a different origin, so a browser fetch of it fails
   * and an `<img>` of it taints the canvas, which makes the framed result
   * impossible to export. The server reads it same-origin and returns a data URL.
   */
  async function cropExisting(key: string) {
    setError(null);
    setBusy(true);
    try {
      const { dataUrl, contentType } = await utils.files.readOwnPhoto.fetch({ key });
      const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
      const blob = await (await fetch(dataUrl)).blob();
      setCropSource("on file");
      setCropFile(new File([blob], `photograph.${ext}`, { type: contentType }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photograph on file could not be read.");
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(file: File) {
    setError(null);
    setBusy(true);
    setCleared(false);
    setPreview(URL.createObjectURL(file));
    setFileName(cropSource ? `Framed from the photograph ${cropSource}` : file.name);

    try {
      const key = await uploadPhoto(file);
      onChange(key);
    } catch (e) {
      // A failed upload must not leave a preview implying the picture is saved.
      setPreview(null);
      setFileName(null);
      setError(e instanceof Error ? e.message : "The photograph could not be uploaded.");
    } finally {
      setBusy(false);
      setCropSource(null);
    }
  }

  function clear() {
    setPreview(null);
    setFileName(null);
    setError(null);
    setCleared(true);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-[12px] font-medium text-foreground/90">{label}</Label>
      <div className="flex items-start gap-3">
        <PhotoFrame src={shown} busy={busy} />
        <div className="min-w-0 flex-1 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            disabled={disabled || busy}
            onChange={(e) => choose(e.target.files?.[0])}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? "Uploading…" : shown ? "Replace photograph" : "Choose photograph"}
            </Button>
            {shown && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || busy}
                onClick={() => void cropExisting(value ?? existingKey ?? "")}
              >
                <Crop className="mr-1 h-3 w-3" />
                Crop / rotate
              </Button>
            )}
            {shown && (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={clear}>
                <X className="mr-1 h-3 w-3" />
                Remove
              </Button>
            )}
          </div>
          {fileName && <p className="truncate text-[11.5px] text-foreground/70">{fileName}</p>}
          {/* Which of the three states this is, said plainly — an uploaded picture
              that has not been saved yet must not read as if it were already on
              file, and a removal must not read as if it had not happened. */}
          {cleared ? (
            <p className="text-[11.5px] text-foreground/70">
              The photograph will be removed when you save.
            </p>
          ) : value ? (
            <p className="text-[11.5px] text-foreground/70">
              A new photograph is uploaded — save the profile to use it.
            </p>
          ) : existingUrl ? (
            <p className="text-[11.5px] text-foreground/70">A photograph is already on file.</p>
          ) : null}
          <PhotoHint>
            {hint ??
              "A recent passport-style photo, JPEG, PNG or WebP up to 5 MB. It is printed on your photo ID card and is good for five years. Every photograph is framed to the card's 4:5 window before it is uploaded, and can be turned a quarter at a time."}
          </PhotoHint>
          {error && <p className="text-[11.5px] leading-snug text-destructive-foreground">{error}</p>}
        </div>
      </div>

      {/* The cropper sits above the page, not inside the form: it is a modal step
          between choosing a file and uploading it, and a form submit while it is
          open would save the profile with the previous photograph. */}
      {cropFile && (
        <PhotoCropper
          file={cropFile}
          title={cropSource ? "Crop your photograph on file" : "Crop your photograph"}
          onCancel={() => {
            setCropFile(null);
            setCropSource(null);
          }}
          onConfirm={(cropped) => {
            setCropFile(null);
            void onPhoto(cropped);
          }}
        />
      )}
    </div>
  );
}
