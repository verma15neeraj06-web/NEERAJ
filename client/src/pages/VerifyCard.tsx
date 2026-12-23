import { useMemo } from "react";
import { Link } from "wouter";
import { BadgeCheck, ShieldAlert, ShieldQuestion } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Coin } from "@/components/gcc/Coin";
import { Badge, ErrorNote, Loading, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails } from "@shared/official-email";
import { idCardValidity, idCardEffectiveValidity, idCardEffectiveExpiry } from "@shared/gcc";

/**
 * Public card verification — what a QR code on a printed card resolves to.
 *
 * No sign-in: the person checking the card is a stranger holding it, and the
 * whole point of the QR code is that they can check it. The page shows only what
 * is already printed on the card — the name, the card number and whether the
 * card is valid — and never the holder's contact details or balance.
 */
export default function VerifyCard() {
  const cardNumber = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("card") ?? "";
  }, []);

  const officialEmails = trpc.ref.officialEmails.useQuery();
  const emails = resolveOfficialEmails(officialEmails.data ?? DEFAULT_OFFICIAL_EMAILS);

  const result = trpc.ref.verifyIdCard.useQuery(
    { cardNumber },
    { enabled: cardNumber.trim().length >= 3 },
  );

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center gap-3">
          <Coin size={56} spin={false} />
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-mint/80">
              Global Consumers Coins
            </p>
            <h1 className="display text-[22px] leading-tight">Card verification</h1>
          </div>
        </div>

        <Panel>
          <PanelHeader
            title="Is this card genuine?"
            subtitle="Scanning the QR code on a member photo ID card opens this page."
          />
          <PanelBody>
            {!cardNumber ? (
              <div className="flex items-start gap-3 text-[13px] text-muted-foreground">
                <ShieldQuestion className="mt-0.5 h-5 w-5 shrink-0" />
                <p>
                  No card number was given. Scan the QR code printed on the card, or enter the card
                  number from its front.
                </p>
              </div>
            ) : result.isLoading ? (
              <Loading label="Checking the card…" />
            ) : result.error ? (
              <ErrorNote>{result.error.message}</ErrorNote>
            ) : !result.data?.found ? (
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                <div>
                  <p className="text-[14px] font-semibold text-foreground">No such card</p>
                  <p className="mt-1 text-[12.5px] text-muted-foreground">
                    No card with the number <span className="num">{cardNumber}</span> has been
                    issued. Treat the card as unverified.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  {result.data.status === "revoked" ? (
                    <>
                      <ShieldAlert className="h-5 w-5 text-destructive" />
                      <p className="text-[14px] font-semibold text-destructive">
                        This card has been revoked
                      </p>
                    </>
                  ) : idCardEffectiveValidity(result.data.expiresAt, result.data.photoUpdatedAt) ===
                    "expired" ? (
                    <>
                      <ShieldAlert className="h-5 w-5 text-destructive" />
                      <p className="text-[14px] font-semibold text-destructive">
                        This card has expired
                      </p>
                    </>
                  ) : (
                    <>
                      <BadgeCheck className="h-5 w-5 text-mint" />
                      <p className="text-[14px] font-semibold text-mint">Genuine, valid card</p>
                    </>
                  )}
                </div>
                <dl className="divide-y divide-border text-[13px]">
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">Name</dt>
                    <dd className="text-right font-medium text-foreground">
                      {result.data.printedName}
                    </dd>
                  </div>
                  {result.data.designation && (
                    <div className="flex justify-between gap-4 py-2">
                      <dt className="text-muted-foreground">Designation</dt>
                      <dd className="text-right text-foreground">{result.data.designation}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">Card number</dt>
                    <dd className="num text-right text-foreground">{result.data.cardNumber}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">Member wallet</dt>
                    <dd className="num text-right text-foreground">
                      {result.data.walletId ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">Expires</dt>
                    <dd className="text-right text-foreground">
                      {(() => {
                        const eff = idCardEffectiveExpiry(
                          result.data.expiresAt,
                          result.data.photoUpdatedAt,
                        );
                        return eff ? eff.toLocaleDateString("en-GB") : "—";
                      })()}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className="text-right">
                      <Badge
                        tone={
                          result.data.status === "revoked"
                            ? "muted"
                            : idCardValidity(result.data.expiresAt) === "expired"
                              ? "warn"
                              : "mint"
                        }
                      >
                        {result.data.status === "revoked"
                          ? result.data.status
                          : idCardValidity(result.data.expiresAt) === "expired"
                            ? "expired"
                            : result.data.status}
                      </Badge>
                    </dd>
                  </div>
                </dl>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  This page confirms only what is printed on the card. It does not show the
                  holder's contact details or balance. Questions: {emails.support}
                </p>
              </div>
            )}
          </PanelBody>
        </Panel>

        <p className="text-center text-[11.5px] text-muted-foreground">
          <Link href="/" className="underline underline-offset-2 hover:text-foreground">
            Global Consumers Coins
          </Link>{" "}
          · The card is a member document, not a payment card or a government identity document.
        </p>
      </div>
    </div>
  );
}
