import { Mail } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails, type OfficialEmailRole } from "@shared/official-email";

/**
 * The scheme's official address, wherever a page offers one.
 *
 * Every surface that shows an address goes through this component, for the same
 * reason the wallet's complaint affordance is one module: "the same address
 * everywhere" is then true by construction, not by five files happening to agree.
 * It reads `ref.officialEmails`, so the administrator changing an address in the
 * console changes it here with no rebuild.
 *
 * The fallback is the published default rather than an empty string, so a slow or
 * failed query never leaves a consumer without a way to reach support — the
 * moment they most need it is the moment a blank line is worst.
 *
 * What it renders is a `mailto:` link: it opens the visitor's own mail client.
 * Nothing is sent from the app, and the label never implies otherwise.
 */
export function OfficialEmailLink({
  role = "support",
  label,
  className,
  subject,
  showIcon = false,
}: {
  role?: OfficialEmailRole;
  /** Text before the address, e.g. "Support" — rendered as a muted lead-in. */
  label?: string;
  className?: string;
  /** Prefilled subject on the link, so the message arrives with context. */
  subject?: string;
  showIcon?: boolean;
}) {
  const query = trpc.ref.officialEmails.useQuery(undefined, {
    // The policy row changes rarely; a stale minute is worth not blocking the
    // page on a request, and the address is still correct in almost every case.
    staleTime: 60_000,
    retry: false,
  });

  const addresses = resolveOfficialEmails(query.data ?? DEFAULT_OFFICIAL_EMAILS);
  const address = role === "support" ? addresses.support : addresses.admin;
  const href = subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`;

  return (
    <span className={className}>
      {label && <span className="text-muted-foreground">{label} </span>}
      <a href={href} className="inline-flex items-center gap-1.5 underline underline-offset-2 hover:text-foreground">
        {showIcon && <Mail className="h-3 w-3" />}
        {address}
      </a>
    </span>
  );
}
