// ──────────────────────────────────────────────────────────────────────────────
// Is the scheme's official email domain actually able to receive mail?
//
// This is the one question `shared/official-email.ts` cannot answer. That module
// checks that an address is *shaped* right and sits on the scheme's own domain;
// it says nothing about whether mail sent there would arrive. The difference
// matters, because the console must never show "support@globalconsumercoin.com"
// as a working help desk when the domain has no mail exchanger — a consumer
// writing to it would get silence and conclude the scheme ignores them.
//
// So this service asks DNS, and reports what DNS said:
//
//   • MX records present  → the domain names a mail server; mail can be routed.
//   • No MX, but an A/AAAA → mail falls back to that host per RFC 5321 §5.1.
//     Reported as "fallback", not as "live", because a web host is not a
//     mailbox and most such hosts drop port 25.
//   • Neither             → nothing can receive mail at that domain.
//
// It is a DNS fact, not a delivery test: it does not open an SMTP connection and
// send a message. A domain can have MX records and still bounce every message.
// The console says exactly that, so nobody reads a green tick as "mail works".
//
// Lookups go over DNS-over-HTTPS (Google's resolver) through the sanctioned
// `outboundFetch`, because a container's own resolver is not guaranteed to be
// reachable and DoH is a plain HTTPS call. Results are cached in-process for a
// few minutes: MX records change rarely, and the console re-reads this on every
// page load.
// ──────────────────────────────────────────────────────────────────────────────

import { outboundFetch } from "../_core/fetch";
import { OFFICIAL_DOMAIN } from "../../shared/official-email";

export type MailRouting =
  /** MX records exist — the domain names a mail server. */
  | "mx"
  /** No MX, but the domain resolves — RFC 5321 fallback to that host. */
  | "fallback"
  /** Neither MX nor an address record — nothing can receive mail here. */
  | "none"
  /** The lookup itself failed (network, resolver, timeout). Not a verdict. */
  | "unknown";

export type MailRoutingReport = {
  domain: string;
  routing: MailRouting;
  /** The mail exchangers, lowest preference first. Empty unless routing is "mx". */
  exchangers: { host: string; priority: number }[];
  /** One sentence a person can read, matching `routing`. */
  summary: string;
  /** True only when routing is "mx" — the one case mail can be routed. */
  canReceiveMail: boolean;
  /** When this answer was obtained (ISO). */
  checkedAt: string;
  /** True when the answer came from the cache rather than a fresh lookup. */
  cached: boolean;
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; report: MailRoutingReport }>();

type DohAnswer = { name: string; type: number; TTL: number; data: string };
type DohResponse = { Status: number; Answer?: DohAnswer[] };

const TYPE_MX = 15;
const TYPE_A = 1;
const TYPE_AAAA = 28;

async function doh(name: string, type: number): Promise<DohAnswer[]> {
  const url = `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`;
  const res = await outboundFetch(url, {
    timeoutMs: 6000,
    headers: { accept: "application/dns-json" },
  });
  if (!res.ok) throw new Error(`DNS lookup failed (${res.status})`);
  const body = (await res.json()) as DohResponse;
  // Status 3 is NXDOMAIN — a real answer ("no such name"), not a failure.
  if (body.Status !== 0 && body.Status !== 3) {
    throw new Error(`DNS lookup returned status ${body.Status}`);
  }
  return body.Answer ?? [];
}

function summarize(routing: MailRouting, domain: string, exchangers: { host: string }[]): string {
  switch (routing) {
    case "mx":
      return `${domain} names ${exchangers.length === 1 ? "a mail server" : `${exchangers.length} mail servers`} (${exchangers
        .map((e) => e.host)
        .join(", ")}), so mail sent to this domain can be routed.`;
    case "fallback":
      return `${domain} has no MX record. Mail would fall back to the domain's own host, which is a web server, not a mailbox — most such hosts refuse mail. Set up MX records before publishing these addresses.`;
    case "none":
      return `${domain} has no MX record and does not resolve, so nothing can receive mail at this domain. These addresses would silently drop every message.`;
    default:
      return `The DNS lookup for ${domain} did not complete, so whether mail can be received is unknown. This is not a verdict — try again.`;
  }
}

/**
 * Checks whether `domain` can receive mail. Cached for ten minutes; pass
 * `fresh` to bypass the cache (the console's "Check again" button).
 */
export async function checkMailRouting(domain: string = OFFICIAL_DOMAIN, fresh = false): Promise<MailRoutingReport> {
  const key = domain.toLowerCase();
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.report, cached: true };
  }

  let routing: MailRouting = "unknown";
  let exchangers: { host: string; priority: number }[] = [];

  try {
    const mx = await doh(key, TYPE_MX);
    exchangers = mx
      .filter((a) => a.type === TYPE_MX)
      .map((a) => {
        // DoH returns MX data as "10 mail.example.com."
        const [priority, host] = a.data.trim().split(/\s+/);
        return { host: (host ?? "").replace(/\.$/, ""), priority: Number(priority) || 0 };
      })
      .filter((e) => e.host)
      .sort((a, b) => a.priority - b.priority);

    if (exchangers.length > 0) {
      routing = "mx";
    } else {
      const [a, aaaa] = await Promise.all([doh(key, TYPE_A), doh(key, TYPE_AAAA)]);
      const resolves = [...a, ...aaaa].some((r) => r.type === TYPE_A || r.type === TYPE_AAAA);
      routing = resolves ? "fallback" : "none";
    }
  } catch {
    routing = "unknown";
    exchangers = [];
  }

  const report: MailRoutingReport = {
    domain: key,
    routing,
    exchangers,
    summary: summarize(routing, key, exchangers),
    canReceiveMail: routing === "mx",
    checkedAt: new Date().toISOString(),
    cached: false,
  };

  // Only cache a real verdict. Caching "unknown" would pin a transient network
  // failure for ten minutes and make the console look broken after it recovered.
  if (routing !== "unknown") cache.set(key, { at: Date.now(), report });

  return report;
}

/** Test seam — clears the in-process cache. */
export function clearMailRoutingCache(): void {
  cache.clear();
}
