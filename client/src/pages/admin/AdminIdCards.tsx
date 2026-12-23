import { useMemo, useState } from "react";
import { Crop, IdCard, Printer, Search, ShieldOff, Upload, UserSquare2, RefreshCw, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Coin } from "@/components/gcc/Coin";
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
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails } from "@shared/official-email";
import { idCardDaysLeft, COUNTRY_BY_CODE, COUNTRIES, idCardEffectiveValidity, idCardEffectiveExpiry, idCardPhotoExpiry, idCardPhotoValidity } from "@shared/gcc";
import { printIdCard } from "@/lib/print";
import { usePhotoUpload } from "@/components/gcc/PhotoUpload";
import { PhotoCropper } from "@/components/gcc/PhotoCropper";

/**
 * The filter chips above the issued-cards list. "Photo lapsed" and "Photo
 * missing" are the two the administrator needs most: a card whose photograph is
 * more than five years old is not valid even when its own expiry date has not
 * passed, and a card with no photograph at all is not a photo ID — so each has
 * to be findable on its own rather than only as a side effect of the card's date.
 */
const CARD_FILTERS = [
  { id: "all", label: "All cards" },
  { id: "photo_missing", label: "Photo missing" },
  { id: "photo_lapsed", label: "Photo lapsed" },
  { id: "expiring", label: "Renewal due" },
  { id: "expired", label: "Expired" },
] as const;
type CardFilterId = (typeof CARD_FILTERS)[number]["id"];

/**
 * Member Photo ID cards.
 *
 * The administrator picks a member, uploads their photograph, and issues the
 * card. The card is a printable CR80 document (front and back) carrying the
 * member's photo, name, card number, the coin branding and a QR code that
 * resolves to the public verification page.
 *
 * Issuing and revoking are administrative changes, so they are HELD by the
 * approval gate like every other one — a card is a document, not a coin release,
 * so the §7.1 coin-publishing exemption does not reach it. The page says so
 * rather than letting the administrator wonder why nothing happened.
 */
export default function AdminIdCards() {
  const utils = trpc.useUtils();
  const cards = trpc.admin.idCards.useQuery();
  const renewals = trpc.admin.idCardRenewals.useQuery();
  const accounts = trpc.admin.accounts.useQuery({});
  const officialEmails = trpc.ref.officialEmails.useQuery();
  const emails = resolveOfficialEmails(officialEmails.data ?? DEFAULT_OFFICIAL_EMAILS);

  const [search, setSearch] = useState("");
  const [cardFilter, setCardFilter] = useState<CardFilterId>("all");
  const [form, setForm] = useState({
    userId: "",
    printedName: "",
    designation: "",
    fatherName: "",
    age: "",
    sex: "",
    bloodGroup: "",
    address: "",
    city: "",
    state: "",
    countryCode: "",
  });
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  // The selected member's photograph from their registration record, shown so the
  // administrator can see what the card will print before issuing it.
  const [accountPhotoKey, setAccountPhotoKey] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  // The picture waiting to be framed. Choosing a file opens the cropper rather
  // than uploading straight away: the card prints a 4:5 frame, and a phone photo
  // is almost never 4:5, so an uncropped upload is a face with its chin or its
  // forehead cut off. Nothing is uploaded until the administrator confirms.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const uploadPhoto = usePhotoUpload();
  // `readPhoto` is a query, but it is called imperatively here (on a click), so
  // it goes through the utils client's `fetch` rather than a `useQuery` that
  // would run on every render.
  const readPhoto = utils.files.readPhoto;

  const issue = trpc.admin.issueIdCard.useMutation({
    onSuccess: (r) => {
      utils.admin.idCards.invalidate();
      setMsg(`Card ${r.cardNumber} issued — ready to print.`);
      setForm({
        userId: "",
        printedName: "",
        designation: "",
        fatherName: "",
        age: "",
        sex: "",
        bloodGroup: "",
        address: "",
        city: "",
        state: "",
        countryCode: "",
      });
      setPhotoKey(null);
      setAccountPhotoKey(null);
      setPhotoName(null);
    },
  });

  const revoke = trpc.admin.revokeIdCard.useMutation({
    onSuccess: () => {
      utils.admin.idCards.invalidate();
      setMsg("Card revoked.");
    },
  });

  const decline = trpc.admin.declineIdCardRenewal.useMutation({
    onSuccess: () => {
      utils.admin.idCardRenewals.invalidate();
      setMsg("Renewal request declined.");
    },
  });

  const members = useMemo(() => {
    const rows = accounts.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows.slice(0, 60);
    return rows
      .filter(
        (a) =>
          (a.fullName ?? "").toLowerCase().includes(q) ||
          (a.email ?? "").toLowerCase().includes(q) ||
          (a.walletId ?? "").toLowerCase().includes(q),
      )
      .slice(0, 60);
  }, [accounts.data, search]);

  /** The issued cards, narrowed by the active filter chip. A revoked card is
   *  never in a renewal state, so it is excluded from every non-"all" filter. */
  const filteredCards = useMemo(() => {
    const rows = cards.data ?? [];
    if (cardFilter === "all") return rows;
    return rows.filter((c) => {
      if (c.status === "revoked") return false;
      if (cardFilter === "photo_missing") return !c.photoKey;
      if (cardFilter === "photo_lapsed") return idCardPhotoValidity(c.photoUpdatedAt) === "expired";
      if (cardFilter === "expiring")
        return idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expiring";
      if (cardFilter === "expired")
        return idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expired";
      return true;
    });
  }, [cards.data, cardFilter]);

  /** How many cards each chip would show, so the administrator sees the count
   *  before clicking. Revoked cards are excluded, as above. */
  const filterCounts = useMemo(() => {
    const rows = (cards.data ?? []).filter((c) => c.status !== "revoked");
    return {
      photo_missing: rows.filter((c) => !c.photoKey).length,
      photo_lapsed: rows.filter((c) => idCardPhotoValidity(c.photoUpdatedAt) === "expired").length,
      expiring: rows.filter(
        (c) => idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expiring",
      ).length,
      expired: rows.filter(
        (c) => idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expired",
      ).length,
    };
  }, [cards.data]);

  /** Pick a member: prefill the name and the details their record already has. */
  function pickMember(userId: string) {
    const a = (accounts.data ?? []).find((r) => r.userId === userId);
    setForm((f) => ({
      ...f,
      userId,
      printedName: f.printedName || a?.fullName || "",
      age: f.age || (a?.age != null ? String(a.age) : ""),
      sex: f.sex || a?.gender || "",
      // Blood group and photograph come from the registration record too — the
      // member already gave them on the form, so the administrator should not have
      // to type them again (or forget to, leaving the card printing a dash).
      bloodGroup: f.bloodGroup || a?.bloodGroup || "",
      address: f.address || a?.address || "",
      city: f.city || a?.city || "",
      state: f.state || a?.state || "",
      countryCode: f.countryCode || a?.countryCode || "",
    }));
    // The member's own photograph, kept separate from `photoKey` (which is an
    // upload the administrator made for THIS card). The server uses the member's
    // on-file picture — with its original upload date — when no new one is given,
    // so the card is not left printing a dash for a member who already supplied a
    // photo at registration.
    if (!photoKey) setAccountPhotoKey(a?.photoKey ?? null);
  }

  /**
   * Re-frame a photograph that is already on file.
   *
   * The member's own upload is whatever their phone produced — often a portrait
   * shot with the head small in the frame, or sideways. Running it through the
   * same cropper is what lets the administrator fix that without asking the
   * member to re-upload. The result is a NEW upload, so it starts a fresh
   * five-year term, which the hint under the frame says.
   *
   * The bytes come from `files.readPhoto`, NOT from `fetch('/app-storage/…')`.
   * The stored object is on the platform's bucket — a different origin — so a
   * browser `fetch` of it fails outright and an `<img>` of it taints the canvas,
   * which makes the cropped result impossible to export. Both were reproduced in
   * the sandbox. The server reads it same-origin and hands back a data URL.
   */
  async function cropExisting(key: string) {
    setError(null);
    try {
      const { dataUrl, contentType } = await readPhoto.fetch({ key });
      const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
      const blob = await (await fetch(dataUrl)).blob();
      setCropSource("on file");
      setCropFile(new File([blob], `photograph.${ext}`, { type: contentType }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photograph on file could not be read.");
    }
  }

  async function onPhoto(file: File) {
    setError(null);
    setUploading(true);
    try {
      // Same path as the member's own upload: the bytes go to this app's server,
      // which writes them to storage. The browser-direct PUT the template ships
      // cannot work here — the bucket answers no CORS preflight, so it fails with
      // "Failed to fetch" before a byte is sent.
      const key = await uploadPhoto(file);
      setPhotoKey(key);
      setPhotoName(cropSource ? `Cropped from the photograph ${cropSource}` : file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photograph could not be uploaded.");
    } finally {
      setUploading(false);
      setCropSource(null);
    }
  }

  async function onIssue(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    if (!form.userId) {
      setError("Choose the member this card belongs to.");
      return;
    }
    try {
      await issue.mutateAsync({
        userId: form.userId,
        printedName: form.printedName.trim(),
        designation: form.designation.trim() || undefined,
        photoKey: photoKey ?? undefined,
        fatherName: form.fatherName.trim() || undefined,
        age: form.age.trim() ? Number(form.age) : undefined,
        sex: (form.sex || undefined) as "male" | "female" | "other" | undefined,
        bloodGroup: form.bloodGroup.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        countryCode: form.countryCode.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue the card.");
    }
  }

  function onPrint(card: NonNullable<typeof cards.data>[number]) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    void printIdCard({
      cardNumber: card.cardNumber,
      printedName: card.printedName,
      designation: card.designation,
      walletId: card.walletId,
      countryCode: card.countryCode,
      issuedAt: card.issuedAt,
      expiresAt: card.expiresAt,
      photoUpdatedAt: card.photoUpdatedAt,
      revision: card.revision,
      status: card.status,
      photoUrl: card.photoKey ? `${origin}/app-storage/${card.photoKey}` : null,
      verifyUrl: `${origin}/verify-card?card=${encodeURIComponent(card.cardNumber)}`,
      supportEmail: emails.support,
      adminEmail: emails.admin,
      fatherName: card.fatherName,
      age: card.age,
      sex: card.sex,
      bloodGroup: card.bloodGroup,
      address: card.address,
      city: card.city,
      state: card.state,
      countryName: COUNTRY_BY_CODE[card.cardCountryCode ?? card.countryCode ?? ""]?.name ?? null,
    });
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Member documents"
          title="Photo ID cards"
          description="Issue a printable member photo ID card — photograph, name, card number, coin branding and a QR code that verifies the card. Front and back, at bank-card size."
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader
              title="Issue a card"
              subtitle="Choose the member, add their photograph, then issue."
            />
            <form onSubmit={onIssue} className="space-y-4 px-5 py-4">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Find a member</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name, email or wallet ID"
                    className="pl-8"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Member</Label>
                <select
                  value={form.userId}
                  onChange={(e) => pickMember(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">Select a member…</option>
                  {members.map((a) => (
                    <option key={a.userId} value={a.userId}>
                      {a.fullName ?? a.email} · {a.walletId ?? "no wallet"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Name printed on the card</Label>
                <Input
                  value={form.printedName}
                  onChange={(e) => setForm((f) => ({ ...f, printedName: e.target.value }))}
                  required
                  placeholder="Full name as it should appear"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Designation (optional)</Label>
                <Input
                  value={form.designation}
                  onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                  placeholder="e.g. Site Quality Manager"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Father's name (optional)</Label>
                <Input
                  value={form.fatherName}
                  onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))}
                  placeholder="Father's full name"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Age (optional)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="130"
                    value={form.age}
                    onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                    placeholder="e.g. 34"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Sex (optional)</Label>
                  <select
                    value={form.sex}
                    onChange={(e) => setForm((f) => ({ ...f, sex: e.target.value }))}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    <option value="">Not stated</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Blood group (optional)</Label>
                <Input
                  value={form.bloodGroup}
                  onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                  placeholder="e.g. O+"
                  maxLength={8}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Address (optional)</Label>
                <Input
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="House, street, area"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">City (optional)</Label>
                  <Input
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="City"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">State (optional)</Label>
                  <Input
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    placeholder="State"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Country (optional)</Label>
                <select
                  value={form.countryCode}
                  onChange={(e) => setForm((f) => ({ ...f, countryCode: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">Not stated</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Photograph</Label>
                <div className="flex items-center gap-3">
                  {(photoKey || accountPhotoKey) && (
                    <img
                      src={`/app-storage/${photoKey ?? accountPhotoKey}`}
                      alt="Photograph on the card"
                      className="h-[72px] w-[58px] shrink-0 rounded border border-border object-cover"
                    />
                  )}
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
                        if (f) {
                          setCropSource(null);
                          setCropFile(f);
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {(photoKey || accountPhotoKey) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploading}
                      onClick={() => void cropExisting((photoKey ?? accountPhotoKey) as string)}
                    >
                      <Crop className="h-3.5 w-3.5" />
                      Crop / rotate
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {photoKey
                    ? "A new photograph — it starts a fresh five-year term on the card."
                    : accountPhotoKey
                      ? "The member's photograph from registration is used, keeping its own five-year date. Upload one here to replace it."
                      : "This member has no photograph on file, so a card cannot be issued. Ask them to add one in Settings, or upload one here."}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Every photograph is framed to the card's 4:5 window before it is uploaded, and can be turned a
                  quarter at a time — a sideways phone photo is fixed here, not on the printed card.
                </p>
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}
              {msg && (
                <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">
                  {msg}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={issue.isPending || uploading || (!photoKey && !accountPhotoKey)}>
                <IdCard className="h-4 w-4" />
                {issue.isPending ? "Issuing…" : "Issue card"}
              </Button>
              {!photoKey && !accountPhotoKey && form.userId && (
                <p className="text-[11px] leading-relaxed text-amber-300">
                  A photograph is required before this card can be issued — upload one above, or ask the member to add
                  one in Settings.
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Issuing a card is an administrative change, so it is held for the Ex Site Quality
                Manager's approval before it takes effect — like every other administrative change.
              </p>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Issued cards"
              subtitle="Every card carries its own number and a QR code that verifies it."
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  {CARD_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCardFilter(f.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        cardFilter === f.id
                          ? "border-gold/40 bg-gold/10 text-gold-soft"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {f.label}
                      {f.id !== "all" && (
                        <span className="ml-1.5 text-muted-foreground">{filterCounts[f.id]}</span>
                      )}
                    </button>
                  ))}
                </div>
              }
            />
            {cards.isLoading ? (
              <Loading />
            ) : (cards.data ?? []).length === 0 ? (
              <EmptyState
                icon={<UserSquare2 className="h-5 w-5" />}
                title="No cards issued yet"
                body="Issue the first member photo ID card on the left. It prints front and back at bank-card size, with the member's photograph, card number and a QR code."
              />
            ) : filteredCards.length === 0 ? (
              <EmptyState
                icon={<UserSquare2 className="h-5 w-5" />}
                title="No cards match this filter"
                body="No issued card is in this state right now. Choose “All cards” to see every card."
              />
            ) : (
              <div className="divide-y divide-border">
                {filteredCards.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-11 w-9 shrink-0 overflow-hidden rounded border border-border bg-secondary">
                        {c.photoKey ? (
                          <img
                            src={`/app-storage/${c.photoKey}`}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[9px] text-muted-foreground">
                            —
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-foreground">
                          {c.printedName}
                          {c.designation && (
                            <span className="text-muted-foreground"> · {c.designation}</span>
                          )}
                        </p>
                        <p className="num mt-0.5 truncate text-[11.5px] text-muted-foreground">
                          {c.cardNumber} · {c.walletId ?? "no wallet"}
                          {c.revision > 1 ? ` · rev ${c.revision}` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {(() => {
                            const eff = idCardEffectiveExpiry(c.expiresAt, c.photoUpdatedAt);
                            return eff ? `Expires ${eff.toLocaleDateString("en-GB")}` : "No expiry set";
                          })()}
                          {(() => {
                            const v = idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt);
                            const d = idCardDaysLeft(
                              idCardEffectiveExpiry(c.expiresAt, c.photoUpdatedAt),
                            );
                            if (v === "expired") return " · expired";
                            if (v === "expiring" && d != null)
                              return ` · renews in ${d} day${d === 1 ? "" : "s"}`;
                            return "";
                          })()}
                          {c.photoUpdatedAt
                            ? ` · photo ${idCardPhotoExpiry(c.photoUpdatedAt)?.toLocaleDateString("en-GB") ?? "—"}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.status === "revoked" ? "muted" : "mint"}>{c.status}</Badge>
                      {c.status !== "revoked" && idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expiring" && (
                        <Badge tone="gold">renew</Badge>
                      )}
                      {c.status !== "revoked" && idCardEffectiveValidity(c.expiresAt, c.photoUpdatedAt) === "expired" && (
                        <Badge tone="warn">expired</Badge>
                      )}
                      <Button variant="outline" size="sm" onClick={() => onPrint(c)}>
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </Button>
                      {c.status !== "revoked" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => revoke.mutate({ id: c.id })}
                          disabled={revoke.isPending}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <Panel>
          <PanelHeader
            title="Renewal requests"
            subtitle="Members asking for their card to be renewed. Issuing the card closes the request automatically."
          />
          {renewals.isLoading ? (
            <Loading />
          ) : (renewals.data ?? []).filter((r) => r.status === "pending").length === 0 ? (
            <EmptyState
              icon={<RefreshCw className="h-5 w-5" />}
              title="No renewal requests waiting"
              body="A member asks for a renewal from their own card page. Their request appears here with the reason and, when the photograph is what lapsed, the replacement photograph."
            />
          ) : (
            <div className="divide-y divide-border">
              {(renewals.data ?? [])
                .filter((r) => r.status === "pending")
                .map((r) => (
                  <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-foreground">
                        {r.fullName ?? r.email ?? "Member"}
                        <span className="text-muted-foreground">
                          {" "}
                          · {r.cardNumber ?? "no card"}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                        {r.reason === "photo_expired"
                          ? "Photograph more than five years old"
                          : r.reason === "expired"
                            ? "Card expired"
                            : r.reason === "lost"
                              ? "Card lost"
                              : r.reason === "details"
                                ? "Details changed"
                                : "Other"}
                        {" · asked "}
                        {new Date(r.createdAt).toLocaleDateString("en-GB")}
                        {r.cardPhotoUpdatedAt
                          ? ` · photo expires ${idCardPhotoExpiry(r.cardPhotoUpdatedAt)?.toLocaleDateString("en-GB") ?? "—"}`
                          : ""}
                      </p>
                      {r.note && (
                        <p className="mt-1 text-[11.5px] italic text-muted-foreground">“{r.note}”</p>
                      )}
                      {r.photoKey && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-11 w-9 overflow-hidden rounded border border-border bg-secondary">
                            <img
                              src={`/app-storage/${r.photoKey}`}
                              alt="Replacement photograph"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            Replacement photograph attached
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          // Prefill the issue form with this member and their new
                          // photograph, so the re-issue is one step.
                          pickMember(r.userId);
                          if (r.photoKey) {
                            setPhotoKey(r.photoKey);
                            setPhotoName("From the renewal request");
                          }
                          setMsg(
                            `Prefilled the issue form for ${r.fullName ?? r.email ?? "the member"} — issue the card to complete the renewal.`,
                          );
                        }}
                      >
                        <IdCard className="h-3.5 w-3.5" />
                        Issue renewal
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const note = window.prompt("Why is this request being declined?");
                          if (note && note.trim().length >= 3) {
                            decline.mutate({ id: r.id, note: note.trim() });
                          }
                        }}
                        disabled={decline.isPending}
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="What the card carries"
            subtitle="The same coin and the same bank details as the rest of the app."
          />
          <PanelBody>
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="text-center">
                  <Coin size={64} face="obverse" spin={false} />
                  <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    Front
                  </p>
                </div>
                <div className="text-center">
                  <Coin size={64} face="reverse" spin={false} />
                  <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    Rear
                  </p>
                </div>
              </div>
              <ul className="space-y-1.5 text-[12.5px] text-muted-foreground">
                <li>· The member's photograph, name and designation</li>
                <li>· The card number and the member's wallet ID</li>
                <li>· Front carries the coin obverse; back carries the rear world-map coin</li>
                <li>· A QR code that opens the public verification page</li>
                <li>· The bank's SWIFT/BIC and the official contact addresses on the back</li>
                <li>· The issue and expiry dates, and a renewal reminder before it lapses</li>
              </ul>
            </div>
          </PanelBody>
        </Panel>
      </div>

      {/* The cropper sits above the page, not inside the form: it is a modal
          step between choosing a file and uploading it, and a form submit while
          it is open would issue a card with the previous photograph. */}
      {cropFile && (
        <PhotoCropper
          file={cropFile}
          title={cropSource ? "Crop the photograph on file" : "Crop the photograph"}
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
    </AppShell>
  );
}
