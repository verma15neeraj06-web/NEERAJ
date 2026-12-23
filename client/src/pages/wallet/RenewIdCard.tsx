import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, CalendarClock, CheckCircle2, RefreshCw, Upload } from "lucide-react";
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
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  idCardEffectiveExpiry,
  idCardEffectiveValidity,
  idCardPhotoExpiry,
  idCardPhotoValidity,
  idCardDaysLeft,
} from "@shared/gcc";

/**
 * A member asks for their photo ID card to be renewed.
 *
 * The member cannot issue a card — that is the administrator's act, and it is
 * held by the approval gate. What this page does is put the ask in the
 * administrator's queue, with the reason and, when the photograph is what
 * lapsed, the replacement photograph, so the re-issue needs no second round
 * trip.
 *
 * The photograph has its own five-year clock, separate from the card's expiry:
 * a card re-issued for a lost card keeps the old photo, but a photo that is five
 * years old no longer shows the person holding the card. This page says which
 * of the two has run out, because the member needs to know whether to bring a
 * new photograph.
 */

const REASONS: { value: string; label: string; hint: string }[] = [
  { value: "expired", label: "My card has expired", hint: "The card's own validity date has passed." },
  {
    value: "photo_expired",
    label: "My photograph is more than five years old",
    hint: "A photograph is valid for five years, whatever the card's own date says.",
  },
  { value: "lost", label: "I lost my card", hint: "A replacement card with the same number." },
  {
    value: "details",
    label: "My details have changed",
    hint: "A new name, designation, address or other printed detail.",
  },
  { value: "other", label: "Something else", hint: "Tell the administrator below." },
];

export default function RenewIdCard() {
  const utils = trpc.useUtils();
  const card = trpc.wallet.myIdCard.useQuery();
  const open = trpc.wallet.myIdCardRenewal.useQuery();

  const [reason, setReason] = useState("expired");
  const [note, setNote] = useState("");
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const uploadUrl = trpc.files.uploadUrl.useMutation();
  const commit = trpc.files.commit.useMutation();

  const submit = trpc.wallet.requestIdCardRenewal.useMutation({
    onSuccess: () => {
      utils.wallet.myIdCardRenewal.invalidate();
      setSent(true);
      setNote("");
      setPhotoKey(null);
      setPhotoName(null);
    },
  });

  const c = card.data;

  async function onPhoto(file: File) {
    setError(null);
    setUploading(true);
    try {
      const { key, uploadUrl: put } = await uploadUrl.mutateAsync({
        name: file.name,
        contentType: file.type || "image/jpeg",
      });
      const res = await fetch(put, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!res.ok) throw new Error("The photograph could not be uploaded.");
      await commit.mutateAsync({ key, name: file.name });
      setPhotoKey(key);
      setPhotoName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photograph could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await submit.mutateAsync({
        reason: reason as "expired" | "photo_expired" | "lost" | "details" | "other",
        note: note.trim() || undefined,
        photoKey: photoKey ?? undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request could not be sent.");
    }
  }

  const effectiveExpiry = idCardEffectiveExpiry(c?.expiresAt, c?.photoUpdatedAt);
  const validity = idCardEffectiveValidity(c?.expiresAt, c?.photoUpdatedAt);
  const photoExpiry = idCardPhotoExpiry(c?.photoUpdatedAt);
  const photoValidity = idCardPhotoValidity(c?.photoUpdatedAt);
  const photoDaysLeft = idCardDaysLeft(photoExpiry);

  return (
    <AppShell variant="consumer">
      <div className="space-y-5">
        <div>
          <Link
            href="/wallet/id-card"
            className="mb-2 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to my card
          </Link>
          <PageTitle
            eyebrow="Member documents"
            title="Request a card renewal"
            description="Ask the scheme's administrator to renew your photo ID card. They issue the card; this puts your request in their queue with everything they need."
          />
        </div>

        {card.isLoading || open.isLoading ? (
          <Loading />
        ) : !c ? (
          <Panel>
            <EmptyState
              icon={<RefreshCw className="h-5 w-5" />}
              title="You have no card to renew yet"
              body="Your first photo ID card is issued by the administrator. Once it is issued you can ask for a renewal from here."
            />
          </Panel>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <Panel>
              <PanelHeader
                title="Your request"
                subtitle="One open request at a time — the administrator sees it on their Photo ID cards page."
              />
              <PanelBody>
                {sent || open.data ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 rounded-lg border border-mint/30 bg-mint/10 px-3 py-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                      <div className="text-[12.5px] leading-relaxed text-foreground">
                        <p className="font-medium">Your renewal request is with the administrator.</p>
                        <p className="text-muted-foreground">
                          Nothing has changed on your card yet. When the administrator re-issues it,
                          the new card appears on your card page with a fresh term — and, if you
                          sent a new photograph, a fresh five-year photo clock.
                        </p>
                      </div>
                    </div>
                    {open.data && (
                      <div className="space-y-1 text-[12px] text-muted-foreground">
                        <p>
                          Sent{" "}
                          {new Date(open.data.createdAt).toLocaleDateString("en-GB")} · reason:{" "}
                          {REASONS.find((r) => r.value === open.data?.reason)?.label ??
                            open.data.reason}
                        </p>
                        {open.data.note && <p>Your note: {open.data.note}</p>}
                        {open.data.photoKey && <p>A replacement photograph is attached.</p>}
                      </div>
                    )}
                    <Button variant="outline" asChild>
                      <Link href="/wallet/id-card">Back to my card</Link>
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={onSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Why are you asking?</Label>
                      <select
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      >
                        {REASONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        {REASONS.find((r) => r.value === reason)?.hint}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12px]">A note for the administrator (optional)</Label>
                      <Input
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Anything they should know"
                        maxLength={500}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12px]">A new photograph (optional)</Label>
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border bg-card px-3 py-2.5 text-[12.5px] text-muted-foreground hover:bg-secondary">
                        <Upload className="h-4 w-4" />
                        <span className="truncate">
                          {uploading ? "Uploading…" : photoName ?? "Choose a photo (JPG or PNG)"}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void onPhoto(f);
                          }}
                        />
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        A photograph is valid for five years. Send a new one if yours has run out —
                        the administrator can re-issue with it in one step.
                      </p>
                    </div>

                    {error && <ErrorNote>{error}</ErrorNote>}

                    <Button type="submit" className="w-full" disabled={submit.isPending || uploading}>
                      <RefreshCw className="h-4 w-4" />
                      {submit.isPending ? "Sending…" : "Send renewal request"}
                    </Button>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      This is a request, not an issue. The administrator issues the card, and the
                      issue is held for the Ex Site Quality Manager's approval like every other
                      administrative change.
                    </p>
                  </form>
                )}
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Where your card stands" subtitle="Both clocks, side by side." />
              <PanelBody>
                <dl className="space-y-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Card number</dt>
                    <dd className="num text-right text-foreground">{c.cardNumber}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Card expires</dt>
                    <dd className="text-right text-foreground">
                      {c.expiresAt
                        ? new Date(c.expiresAt).toLocaleDateString("en-GB")
                        : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">Photograph expires</dt>
                    <dd className="text-right text-foreground">
                      {photoExpiry ? photoExpiry.toLocaleDateString("en-GB") : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
                    <dt className="text-muted-foreground">Valid until</dt>
                    <dd className="text-right font-medium text-foreground">
                      {effectiveExpiry ? effectiveExpiry.toLocaleDateString("en-GB") : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge
                    tone={
                      validity === "expired"
                        ? "warn"
                        : validity === "expiring"
                          ? "gold"
                          : validity === "valid"
                            ? "mint"
                            : "muted"
                    }
                  >
                    {validity === "expired"
                      ? "Card expired"
                      : validity === "expiring"
                        ? "Card expiring"
                        : validity === "valid"
                          ? "Card valid"
                          : "No expiry set"}
                  </Badge>
                  <Badge
                    tone={
                      photoValidity === "expired"
                        ? "warn"
                        : photoValidity === "expiring"
                          ? "gold"
                          : photoValidity === "valid"
                            ? "mint"
                            : "muted"
                    }
                  >
                    {photoValidity === "expired"
                      ? "Photo expired"
                      : photoValidity === "expiring"
                        ? "Photo expiring"
                        : photoValidity === "valid"
                          ? "Photo valid"
                          : "No photo on file"}
                  </Badge>
                </div>

                {photoValidity === "expiring" && photoDaysLeft != null && (
                  <p className="mt-3 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
                    Your photograph expires in {photoDaysLeft} day
                    {photoDaysLeft === 1 ? "" : "s"}. A card whose photograph has run out does not
                    verify as valid, even if its own date has not passed.
                  </p>
                )}
                {photoValidity === "expired" && (
                  <p className="mt-3 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                    Your photograph has run out, so the card no longer verifies as valid. Send a new
                    photograph with your request.
                  </p>
                )}
              </PanelBody>
            </Panel>
          </div>
        )}
      </div>
    </AppShell>
  );
}
