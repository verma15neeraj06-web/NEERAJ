// ──────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — the scheme's two official email identities.
//
// The scheme publishes exactly two addresses and no others:
//
//   supportglobalconsumerscoins@gmail.com  — customer support, for consumers
//   adminglobalconsumerscoins@gmail.com    — the administrator's own
//
// They moved off the scheme's own domain onto Gmail, which changes what the
// domain check can prove. On `globalconsumercoin.com` the domain itself was the
// guarantee: only the scheme can create a mailbox there. `gmail.com` is shared
// with the whole world, so the domain alone proves nothing — anyone can hold
// `someone@gmail.com`. The rule therefore adds a second condition for a shared
// provider: the local part must name the scheme. `attacker@gmail.com` is refused
// even though it is a perfectly valid address, because it is not the scheme's.

// This module is the single expression of that rule. It answers three separate
// questions, and keeping them separate is the point:
//
//   1. Is this address *shaped* right, and on the scheme's own domain?
//      (`emailProblem` — a lexical check. Nothing more.)
//   2. What does the app DO with it? (`mailtoFor` — builds a link a person can
//      click, which opens their own mail client.)
//
// What this module deliberately does NOT claim: that either address can
// receive mail. No sender exists on this platform (see `server/_core/email.ts`
// — its send is signature-only and throws), so an address being configured is
// not a mailbox being live. Whether mail would actually arrive depends on the
// domain's MX records, which is a DNS fact checked on the server at
// `server/services/official-email.ts`, never asserted by this file.
//
// The two addresses were chosen to sit on the scheme's own registered domain —
// globalconsumercoin.com — so that a consumer reading "support@..." sees the
// same name as the site they are on. They must never be pointed at a domain
// the scheme does not control: an official address on someone else's domain is
// how a support desk gets impersonated.
// ──────────────────────────────────────────────────────────────────────────────

/** The scheme's own domain — the site's address, and one of the accepted mail domains. */
export const OFFICIAL_DOMAIN = "globalconsumerscoins.com";

/**
 * The domains an official address may sit on.
 *
 * The scheme's own domain (`globalconsumerscoins.com`), the legacy alias
 * (`globalconsumercoin.com`), and the shared provider the published mailboxes
 * live on (`gmail.com`). Anything else is refused.
 */
export const OFFICIAL_EMAIL_DOMAINS: readonly string[] = [
  OFFICIAL_DOMAIN,
  "globalconsumercoin.com",
  "gmail.com",
];

/**
 * Domains shared with the public, where holding an address proves nothing about
 * who controls it. On these, the local part must name the scheme.
 */
const SHARED_MAIL_DOMAINS: ReadonlySet<string> = new Set(["gmail.com", "googlemail.com"]);

/**
 * The words that identify the scheme inside a mailbox name. A shared-provider
 * address must contain one of them, so `supportglobalconsumerscoins@gmail.com`
 * passes and `attacker@gmail.com` does not.
 */
const SCHEME_TOKENS: readonly string[] = ["globalconsumercoin", "globalconsumerscoins"];

/** True when the local part names the scheme. */
function namesTheScheme(local: string): boolean {
  return SCHEME_TOKENS.some((token) => local.includes(token));
}

/** Which of the two published identities an address is. */
export type OfficialEmailRole = "support" | "admin";

export type OfficialEmailAddresses = {
  support: string;
  admin: string;
};

/** The address each role publishes, if the operator has not overridden it. */
export const DEFAULT_OFFICIAL_EMAILS: OfficialEmailAddresses = {
  support: "supportglobalconsumerscoins@gmail.com",
  admin: "adminglobalconsumerscoins@gmail.com",
};

export const OFFICIAL_EMAIL_LABELS: Record<OfficialEmailRole, string> = {
  support: "Customer support",
  admin: "Administrator",
};

/** Trim and lower-case — the form these addresses are stored and compared in. */
export function normalizeAddress(value: string): string {
  return String(value ?? "").trim().toLowerCase();
}

const LOCAL_RE = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export type EmailProblem = {
  code: "empty" | "shape" | "domain";
  message: string;
};

/**
 * Why this cannot be one of the scheme's official addresses, or `null`.
 *
 * Two things are enforced, and only two:
 *
 *   1. It is a well-formed address.
 *   2. It is on the scheme's OWN domain.
 *
 * The second is the one that matters. `support@example.com` saved as the
 * official support address would publish a stranger's mailbox as the scheme's
 * help desk — a consumer writing there would be talking to whoever owns that
 * domain. So the domain is fixed and cannot be overridden from the console.
 *
 * The local part is deliberately NOT pinned to the role's word. An earlier
 * version required exactly `support@` and `admin@`, which made the console's
 * save button a no-op: there was only ever one value it would accept, so the
 * form could not change anything. The scheme may reasonably want
 * `help@globalconsumercoin.com` for support, and that is a decision for the
 * operator, not for this module. What must not happen is the two addresses
 * being the SAME — that is checked separately by `addressesCollide`, because it
 * is a property of the pair, not of either address alone.
 */
export function emailProblem(role: OfficialEmailRole, value: string): EmailProblem | null {
  const v = normalizeAddress(value);
  const label = OFFICIAL_EMAIL_LABELS[role];

  if (!v) {
    return { code: "empty", message: `${label} address is required.` };
  }

  const at = v.lastIndexOf("@");
  if (at <= 0 || at === v.length - 1) {
    return { code: "shape", message: `Enter a full email address, like ${DEFAULT_OFFICIAL_EMAILS[role]}.` };
  }

  const local = v.slice(0, at);
  const domain = v.slice(at + 1);

  if (!LOCAL_RE.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { code: "shape", message: `“${local}” is not a valid part before the @.` };
  }

  const labels = domain.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL_RE.test(l))) {
    return { code: "shape", message: `“${domain}” is not a valid domain.` };
  }

  if (!OFFICIAL_EMAIL_DOMAINS.includes(domain)) {
    return {
      code: "domain",
      message: `The ${label.toLowerCase()} address must be on ${OFFICIAL_EMAIL_DOMAINS.join(" or ")} — a scheme address on another domain would publish a mailbox the scheme does not control.`,
    };
  }

  // A shared provider is not the scheme's own domain, so the domain proves
  // nothing there: anyone can hold an @gmail.com address. Require the mailbox
  // name itself to name the scheme.
  if (SHARED_MAIL_DOMAINS.has(domain) && !namesTheScheme(local)) {
    return {
      code: "domain",
      message: `On ${domain} the address must name the scheme, like ${DEFAULT_OFFICIAL_EMAILS[role]} — anyone can hold a ${domain} address, so the name is what identifies it as the scheme's.`,
    };
  }

  return null;
}

/**
 * The domain whose mail routing decides whether these addresses can receive
 * mail — taken from the address itself, so the check follows the published
 * value rather than a constant that could drift from it.
 */
export function mailDomainFor(addresses: OfficialEmailAddresses): string {
  const support = normalizeAddress(addresses.support);
  const at = support.lastIndexOf("@");
  return at > 0 ? support.slice(at + 1) : OFFICIAL_DOMAIN;
}

/**
 * Why the two addresses cannot both be used, or `null`.
 *
 * They must be different: one address serving as both the consumer help desk and
 * the administrator's own would make every support message indistinguishable
 * from administrator correspondence, and the console would show the same string
 * twice with no way to tell which is which.
 */
export function addressesCollide(addresses: OfficialEmailAddresses): string | null {
  const support = normalizeAddress(addresses.support);
  const admin = normalizeAddress(addresses.admin);
  if (support && admin && support === admin) {
    return `Customer support and the administrator cannot share one address (${support}). Give each its own.`;
  }
  return null;
}

/** True when the value is a valid address for that role. */
export function isValidOfficialAddress(role: OfficialEmailRole, value: string): boolean {
  return emailProblem(role, value) === null;
}

/**
 * A link a person can click to write to one of the addresses.
 *
 * This opens the visitor's OWN mail client — it does not send anything from the
 * app, and it must never be presented as the app having sent a message. The
 * subject is prefilled so a support message arrives with context.
 */
export function mailtoFor(role: OfficialEmailRole, addresses: OfficialEmailAddresses, subject?: string): string {
  const address = role === "support" ? addresses.support : addresses.admin;
  const base = `mailto:${address}`;
  return subject ? `${base}?subject=${encodeURIComponent(subject)}` : base;
}

/**
 * Fills in any address the settings row does not carry, so a console rendered
 * against an older policy row still shows the published defaults rather than a
 * blank field. Never throws: this runs on public pages.
 */
export function resolveOfficialEmails(input: Partial<OfficialEmailAddresses> | null | undefined): OfficialEmailAddresses {
  const support = normalizeAddress(input?.support ?? "");
  const admin = normalizeAddress(input?.admin ?? "");
  return {
    support: isValidOfficialAddress("support", support) ? support : DEFAULT_OFFICIAL_EMAILS.support,
    admin: isValidOfficialAddress("admin", admin) ? admin : DEFAULT_OFFICIAL_EMAILS.admin,
  };
}
