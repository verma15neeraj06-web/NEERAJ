import { IdCard, Printer, ShieldCheck, ShieldOff, CalendarClock, AlertTriangle, RefreshCw } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { Coin, QrCode } from "@/components/gcc/Coin";
import {
  Badge,
  EmptyState,
  Loading,
  PageTitle,
  Panel,
  PanelBody,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails } from "@shared/official-email";
import {
  BANK_SWIFT_CODE,
  idCardDaysLeft,
  idCardEffectiveValidity,
  idCardEffectiveExpiry,
  idCardPhotoExpiry,
  idCardPhotoValidity,
  COUNTRY_BY_CODE,
} from "@shared/gcc";
import { printIdCard } from "@/lib/print";

/**
 * The member's own photo ID card.
 *
 * The administrator issues the card (Admin → Photo ID cards); this is the
 * member's side of it — see the card that was issued to them and print it.
 *
 * Two things it is careful about:
 *
 * 1. **It reads only the caller's own card.** The procedure takes no id, so
 *    there is nothing to tamper with; a member cannot ask for someone else's.
 * 2. **It prints the same document the administrator prints.** Both call the
 *    same `printIdCard`, so the card in the member's hand and the one on the
 *    administrator's screen cannot diverge — including the SWIFT/BIC, which
 *    comes from the shared `BANK_SWIFT_CODE` constant.
 *
 * A member with no card yet gets an empty state that says who issues it, not an
 * error: not having been issued a card is not a failure.
 */
export default function MyIdCard() {
  const card = trpc.wallet.myIdCard.useQuery();
  const officialEmails = trpc.ref.officialEmails.useQuery();
  const emails = resolveOfficialEmails(officialEmails.data ?? DEFAULT_OFFICIAL_EMAILS);

  const c = card.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const verifyUrl = c ? `${origin}/verify-card?card=${encodeURIComponent(c.cardNumber)}` : "";
  const cardCountryName = c
    ? (COUNTRY_BY_CODE[c.cardCountryCode ?? c.countryCode ?? ""]?.name ?? c.cardCountryCode ?? c.countryCode ?? null)
    : null;

  function onPrint() {
    if (!c) return;
    void printIdCard({
      cardNumber: c.cardNumber,
      printedName: c.printedName,
      designation: c.designation,
      walletId: c.walletId,
      countryCode: c.countryCode,
      issuedAt: c.issuedAt,
      expiresAt: c.expiresAt,
      photoUpdatedAt: c.photoUpdatedAt,
      revision: c.revision,
      status: c.status,
      photoUrl: c.photoKey ? `${origin}/app-storage/${c.photoKey}` : null,
      verifyUrl,
      supportEmail: emails.support,
      adminEmail: emails.admin,
      fatherName: c.fatherName,
      age: c.age,
      sex: c.sex,
      bloodGroup: c.bloodGroup,
      address: c.address,
      city: c.city,
      state: c.state,
      countryName: cardCountryName,
    });
  }

  const issued =
    c?.issuedAt != null ? new Date(c.issuedAt).toLocaleDateString("en-GB") : null;
  // The date the card ACTUALLY stops being valid: its own expiry, or its
  // photograph's five-year clock, whichever comes first.
  const effectiveExpiry = idCardEffectiveExpiry(c?.expiresAt, c?.photoUpdatedAt);
  const expires = effectiveExpiry ? effectiveExpiry.toLocaleDateString("en-GB") : null;
  const validity = idCardEffectiveValidity(c?.expiresAt, c?.photoUpdatedAt);
  const daysLeft = idCardDaysLeft(effectiveExpiry);
  const photoExpiry = idCardPhotoExpiry(c?.photoUpdatedAt);
  const photoExpires = photoExpiry ? photoExpiry.toLocaleDateString("en-GB") : null;
  const photoValidity = idCardPhotoValidity(c?.photoUpdatedAt);
  const photoDaysLeft = idCardDaysLeft(photoExpiry);

  return (
    <AppShell variant="consumer">
      <div className="space-y-5">
        <PageTitle
          eyebrow="Member documents"
          title="My photo ID card"
          description="Your Global Consumers Coins member photo ID card. Print it at bank-card size, front and back — it carries your photograph, your card number, both faces of the Global Consumer Coin and a QR code that verifies it."
        />

        {card.isLoading ? (
          <Loading />
        ) : !c ? (
          <Panel>
            <EmptyState
              icon={<IdCard className="h-5 w-5" />}
              title="No card has been issued to you yet"
              body="Your photo ID card is issued by the scheme's administrator. Once it is issued it appears here, ready to print — you do not need to request it from this page."
            />
          </Panel>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <Panel>
              <PanelHeader
                title="Your card"
                subtitle="Front (with coin obverse) and back (with Global Consumer Coin rear emblem) — prints at CR80 bank-card size."
              />
              <PanelBody>
                {/* Screen previews of both front and back faces matching `printIdCard`. */}
                <div className="grid gap-4 xl:grid-cols-2">
                  {/* Front face */}
                  <div>
                    <p className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Front · Coin obverse
                    </p>
                    <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-xl border border-gold/40 bg-gradient-to-br from-[#07130e] via-[#0d2a1d] to-[#123a27] text-[#eaf6ef] shadow-lg">
                      <div className="flex items-center gap-2.5 px-4 pt-3.5">
                        <Coin size={30} face="obverse" spin={false} />
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#e6c65c]">
                            Global Consumers Coins
                          </p>
                          <p className="text-[8.5px] uppercase tracking-[0.16em] text-[#8fb8a2]">
                            Member photo ID card · Front
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3 px-4 pt-3">
                        <div className="h-[100px] w-[78px] shrink-0 overflow-hidden rounded-md border border-[#2c5a44] bg-[#0a1c14]">
                          {c.photoKey ? (
                            <img
                              src={`/app-storage/${c.photoKey}`}
                              alt="Member photograph"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[8px] tracking-[0.2em] text-[#4d7a63]">
                              PHOTO
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold leading-tight text-white">
                            {c.printedName}
                          </p>
                          {c.designation && (
                            <p className="mt-0.5 truncate text-[9.5px] text-[#9fd0b6]">
                              {c.designation}
                            </p>
                          )}
                          <p className="mt-2 text-[7px] uppercase tracking-[0.18em] text-[#6f9a84]">
                            Member wallet
                          </p>
                          <p className="num truncate text-[9px] text-[#cfe6da]">
                            {c.walletId ?? "—"}
                          </p>
                          <p className="mt-1 text-[7px] uppercase tracking-[0.18em] text-[#6f9a84]">
                            Card number
                          </p>
                          <p className="num text-[10.5px] font-bold tracking-tight text-[#e6c65c]">
                            {c.cardNumber}
                          </p>
                        </div>
                        <div className="shrink-0 rounded bg-[#e8f2ec] p-1">
                          <QrCode value={verifyUrl} size={58} />
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-[#1f4a36] bg-black/25 px-4 py-1.5 text-[8px] uppercase tracking-[0.1em] text-[#8fb8a2]">
                        <span>Issued {issued}</span>
                        <span>Expires {expires ?? "—"}</span>
                        <span className="num">{BANK_SWIFT_CODE}</span>
                        <span>
                          {c.status === "revoked"
                            ? "REVOKED"
                            : validity === "expired"
                              ? "EXPIRED"
                              : "Valid"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Back face */}
                  <div>
                    <p className="mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Back · Coin rear (World map)
                    </p>
                    <div className="relative mx-auto flex min-h-[214px] w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-xl border border-gold/40 bg-gradient-to-br from-[#07130e] via-[#0d2a1d] to-[#123a27] px-4 py-3 text-[#eaf6ef] shadow-lg">
                      <div className="relative z-10">
                        <div className="flex items-center gap-2.5">
                          <Coin size={34} face="reverse" spin={false} />
                          <div>
                            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#e6c65c]">
                              Global Consumers Coins
                            </p>
                            <p className="text-[8px] uppercase tracking-[0.16em] text-[#8fb8a2]">
                              Member identification card · Reverse
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 text-[8.5px] leading-snug text-[#b9d6c6]">
                          This card identifies the holder as a member of the Global Consumers Coins
                          scheme. It is not a payment card or government identity document.
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#1f4a36] pt-2 text-[8.5px]">
                          <div className="truncate">
                            <span className="text-[#7fa894]">Father: </span>
                            <span>{c.fatherName || "—"}</span>
                          </div>
                          <div className="truncate">
                            <span className="text-[#7fa894]">Age / Sex: </span>
                            <span>
                              {c.age != null ? c.age : "—"} / {c.sex || "—"}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-[#7fa894]">Blood: </span>
                            <span>{c.bloodGroup || "—"}</span>
                          </div>
                          <div className="truncate">
                            <span className="text-[#7fa894]">SWIFT: </span>
                            <span className="num">{BANK_SWIFT_CODE}</span>
                          </div>
                          <div className="col-span-2 break-words">
                            <span className="text-[#7fa894]">Address: </span>
                            <span>
                              {[c.address, c.city, c.state, cardCountryName].filter(Boolean).join(", ") || "—"}
                            </span>
                          </div>
                          <div className="col-span-2 break-all">
                            <span className="text-[#7fa894]">Customer support: </span>
                            <span>{emails.support}</span>
                          </div>
                          <div className="col-span-2 break-all">
                            <span className="text-[#7fa894]">Administrator: </span>
                            <span>{emails.admin}</span>
                          </div>
                        </div>
                      </div>
                      <p className="relative z-10 mt-2 break-all border-t border-[#1f4a36] pt-1 text-[8px] text-[#7fa894]">
                        Verify at /verify-card?card={c.cardNumber}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <Button onClick={onPrint}>
                    <Printer className="h-4 w-4" />
                    Print my card
                  </Button>
                  <Badge tone={c.status === "revoked" ? "muted" : "mint"}>
                    {c.status === "revoked" ? (
                      <>
                        <ShieldOff className="mr-1 h-3 w-3" /> Revoked
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="mr-1 h-3 w-3" /> Valid
                      </>
                    )}
                  </Badge>
                  {c.revision > 1 && (
                    <span className="text-[11.5px] text-muted-foreground">
                      Revision {c.revision}
                    </span>
                  )}
                </div>

                {c.status === "revoked" && (
                  <p className="mt-3 rounded-lg border border-border bg-secondary px-3 py-2 text-[12px] text-muted-foreground">
                    This card has been revoked. It prints marked REVOKED and no longer verifies as
                    valid. Ask the administrator to re-issue it.
                  </p>
                )}

                {/* Renewal reminder. Shown from the shared renewal window, and
                    computed from the printed date — never a stored flag, so the
                    reminder cannot disagree with the date on the card. */}
                {c.status !== "revoked" && validity === "expired" && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    <div className="text-[12px] leading-relaxed text-foreground">
                      <p className="font-medium">This card expired on {expires}.</p>
                      <p className="text-muted-foreground">
                        It no longer verifies as valid. Ask the administrator to renew it — a
                        renewal issues a fresh term from the day it is re-issued.
                      </p>
                    </div>
                  </div>
                )}
                {c.status !== "revoked" && validity === "expiring" && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div className="text-[12px] leading-relaxed text-foreground">
                      <p className="font-medium">
                        This card expires on {expires}
                        {daysLeft != null ? ` — ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : ""}.
                      </p>
                      <p className="text-muted-foreground">
                        Ask the administrator to renew it before then. A renewal issues a fresh
                        term from the day it is re-issued.
                      </p>
                    </div>
                  </div>
                )}

                {/* The photograph's own five-year clock. Separate from the card's
                    expiry: a card re-issued for a lost card keeps the old photo,
                    but a photo that is five years old no longer shows the person
                    holding the card. */}
                {c.status !== "revoked" && photoValidity === "expired" && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    <div className="text-[12px] leading-relaxed text-foreground">
                      <p className="font-medium">
                        Your photograph expired on {photoExpires}.
                      </p>
                      <p className="text-muted-foreground">
                        A photograph is valid for five years. Until it is replaced this card does
                        not verify as valid, even if its own expiry date has not passed. Request a
                        renewal with a new photograph.
                      </p>
                    </div>
                  </div>
                )}
                {c.status !== "revoked" && photoValidity === "expiring" && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2.5">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div className="text-[12px] leading-relaxed text-foreground">
                      <p className="font-medium">
                        Your photograph expires on {photoExpires}
                        {photoDaysLeft != null
                          ? ` — ${photoDaysLeft} day${photoDaysLeft === 1 ? "" : "s"} left`
                          : ""}
                        .
                      </p>
                      <p className="text-muted-foreground">
                        A photograph is valid for five years. Request a renewal with a new
                        photograph before then.
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                  <Button variant="outline" asChild>
                    <Link href="/wallet/id-card/renew">
                      <RefreshCw className="h-4 w-4" />
                      Request a renewal
                    </Link>
                  </Button>
                  <span className="text-[11.5px] text-muted-foreground">
                    The administrator issues the card; this asks them to renew it.
                  </span>
                </div>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="What the card carries" subtitle="Front and back." />
              <PanelBody>
                <ul className="space-y-2 text-[12.5px] text-muted-foreground">
                  <li>· Your photograph, name and designation</li>
                  <li>· Your card number and member wallet ID</li>
                  <li>· A QR code that opens the public verification page</li>
                  <li>· The bank's SWIFT/BIC and the official contact addresses on the back</li>
                </ul>
                <div className="mt-4 space-y-1.5 border-t border-border pt-3 text-[11.5px] text-muted-foreground">
                  <p>
                    Address:{" "}
                    <span className="text-foreground">
                      {[c.address, c.city, c.state, cardCountryName].filter(Boolean).join(", ") || "—"}
                    </span>
                  </p>
                  <p>Issued {issued}</p>
                  <p>Expires {expires ?? "—"}</p>
                  <p>Photograph valid until {photoExpires ?? "—"}</p>
                  <p className="break-all">
                    Verify at{" "}
                    <span className="num text-foreground">
                      /verify-card?card={c.cardNumber}
                    </span>
                  </p>
                  <p className="break-all">
                    Customer support: <span className="text-foreground">{emails.support}</span>
                  </p>
                  <p className="break-all">
                    Administrator: <span className="text-foreground">{emails.admin}</span>
                  </p>
                </div>
                <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                  This card identifies you as a member of the scheme. It is not a payment card, a
                  credit card or a government identity document, and it carries no monetary value.
                </p>
              </PanelBody>
            </Panel>
          </div>
        )}
      </div>
    </AppShell>
  );
}
