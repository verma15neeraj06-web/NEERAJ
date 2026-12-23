import { useEffect, useState, type FormEvent } from "react";
import { AtSign, CheckCircle2, Copy, ExternalLink, Info, Mail, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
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
  DEFAULT_OFFICIAL_EMAILS,
  OFFICIAL_EMAIL_DOMAINS,
  addressesCollide,
  emailProblem,
  mailtoFor,
  type OfficialEmailRole,
} from "@shared/official-email";

/**
 * The scheme's two official email identities.
 *
 * This page exists because a published address and a working mailbox are two
 * different things, and confusing them is how a support desk goes silent without
 * anyone noticing. So the page reports both, in separate panels:
 *
 *   • what the scheme PUBLISHES (the address, saved on the policy row), and
 *   • what the domain actually DOES (its DNS mail routing, checked live).
 *
 * If the second panel says the domain has no mail exchanger, the addresses above
 * are not a help desk — they are two strings on a page — and the page says so in
 * those words rather than showing a green tick over a configured field.
 *
 * Nothing on this page sends mail. The platform has no sender
 * (`server/_core/email.ts` is signature-only and throws), so what the app can
 * honestly offer is a `mailto:` link that opens the visitor's own mail client,
 * plus a copy button. Both are labelled as exactly that.
 */
export default function AdminOfficialEmail() {
  const utils = trpc.useUtils();
  const status = trpc.admin.officialEmailStatus.useQuery({ fresh: false });
  const save = trpc.admin.setOfficialEmails.useMutation({
    onSuccess: () => {
      utils.admin.officialEmailStatus.invalidate();
      utils.ref.officialEmails.invalidate();
    },
  });

  const [form, setForm] = useState({ support: "", admin: "" });
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const addresses = status.data?.addresses;

  useEffect(() => {
    if (!addresses) return;
    setForm({ support: addresses.support, admin: addresses.admin });
  }, [addresses]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);

    // Checked against the same rule the server enforces, so the message appears
    // without a round trip — and the server still refuses anything that slips by.
    for (const role of ["support", "admin"] as OfficialEmailRole[]) {
      const problem = emailProblem(role, form[role]);
      if (problem) {
        setError(problem.message);
        return;
      }
    }
    const collision = addressesCollide(form);
    if (collision) {
      setError(collision);
      return;
    }

    try {
      await save.mutateAsync({ support: form.support, admin: form.admin });
      setMsg("Saved. Every page that shows these addresses now uses them.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the addresses.");
    }
  }

  async function onRecheck() {
    setError(null);
    setMsg(null);
    try {
      await utils.admin.officialEmailStatus.fetch({ fresh: true });
      // fetch() bypasses the cache but the rendered query still holds the old
      // answer, so invalidate to re-render with the fresh one.
      await utils.admin.officialEmailStatus.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The DNS check did not complete.");
    }
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("Your browser blocked the clipboard. Select the address and copy it by hand.");
    }
  }

  if (status.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Reading the official addresses…" />
      </AppShell>
    );
  }

  const mail = status.data?.mail;
  const dirty = !!addresses && (form.support !== addresses.support || form.admin !== addresses.admin);

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Official identities"
          title="Global Consumer Coin email"
          description={`The two addresses the scheme publishes: customer support for consumers, and the administrator's own. Both sit on ${OFFICIAL_EMAIL_DOMAINS.join(" or ")}.`}
          action={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={onRecheck} disabled={status.isFetching}>
                <RefreshCw className={`h-3.5 w-3.5 ${status.isFetching ? "animate-spin" : ""}`} />
                {status.isFetching ? "Checking…" : "Check the domain again"}
              </Button>
            </div>
          }
        />

        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}

        {/*
          The DNS verdict comes FIRST, above the addresses, because it is what
          decides whether the addresses mean anything. A configured address with
          no mail exchanger is the failure this page is built to surface.
        */}
        <Panel>
          <PanelHeader
            title="Can this domain receive mail?"
            subtitle="A DNS fact, not an outgoing test — it reports whether the domain names a mail server, not whether a message would be delivered."
            action={
              mail && (
                <Badge tone={mail.routing === "mx" ? "mint" : mail.routing === "unknown" ? "muted" : "warn"}>
                  {mail.routing === "mx"
                    ? "Mail routing found"
                    : mail.routing === "fallback"
                      ? "No mail server"
                      : mail.routing === "none"
                        ? "Cannot receive mail"
                        : "Not checked"}
                </Badge>
              )
            }
          />
          <PanelBody className="space-y-4">
            {mail ? (
              <>
                <div
                  className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 ${
                    mail.canReceiveMail
                      ? "border-mint/30 bg-mint/10"
                      : mail.routing === "unknown"
                        ? "border-border bg-secondary/40"
                        : "border-amber-500/30 bg-amber-500/10"
                  }`}
                >
                  {mail.canReceiveMail ? (
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                  ) : mail.routing === "unknown" ? (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-foreground">
                      {mail.canReceiveMail
                        ? `${mail.domain} can receive mail`
                        : mail.routing === "unknown"
                          ? "The check did not complete"
                          : `${mail.domain} cannot currently receive mail`}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{mail.summary}</p>
                  </div>
                </div>

                {mail.exchangers.length > 0 && (
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      Mail exchangers
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {mail.exchangers.map((e) => (
                        <li key={e.host} className="flex items-center gap-2 text-[12.5px]">
                          <Mail className="h-3.5 w-3.5 text-mint" />
                          <span className="num text-foreground">{e.host}</span>
                          <span className="text-[11px] text-muted-foreground">priority {e.priority}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  Checked{" "}
                  {new Date(mail.checkedAt).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {mail.cached ? " (cached for ten minutes)" : ""}. An MX record means mail{" "}
                  <em>can be routed</em> to this domain — it does not prove a mailbox exists at the address or that
                  messages are delivered. Only a real message sent and received proves that.
                </p>
              </>
            ) : (
              <EmptyState
                icon={<Mail className="h-5 w-5" />}
                title="No routing answer yet"
                body="The DNS check has not returned. Use “Check the domain again”."
              />
            )}
          </PanelBody>
        </Panel>

        <form onSubmit={onSubmit} className="space-y-4">
          <Panel>
            <PanelHeader
              title="The two published addresses"
              subtitle={`Saved on the scheme's policy row. Both must be on ${OFFICIAL_EMAIL_DOMAINS.join(" or ")} — an address on another domain would publish a mailbox the scheme does not control — and they must be two different addresses. On a shared provider like Gmail the name itself must contain the scheme's name, since anyone can hold a Gmail address.`}
            />
            <PanelBody className="space-y-5">
              {(
                [
                  {
                    role: "support" as OfficialEmailRole,
                    title: "Customer support",
                    hint: "Shown on the landing page, the login and registration pages, and in the consumer wallet. This is the address a consumer writes to when something goes wrong.",
                  },
                  {
                    role: "admin" as OfficialEmailRole,
                    title: "Administrator",
                    hint: "Shown on the administrator login page and in the admin console — the scheme's formal address for appointments, awards and correspondence.",
                  },
                ]
              ).map((row) => (
                <div key={row.role} className="space-y-1.5">
                  <Label className="text-[12px]">
                    {row.title} address <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={form[row.role]}
                      onChange={(e) => setForm((f) => ({ ...f, [row.role]: e.target.value }))}
                      placeholder={DEFAULT_OFFICIAL_EMAILS[row.role]}
                      className="h-9 max-w-sm text-[13px]"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <Button type="button" variant="ghost" size="sm" onClick={() => copy(form[row.role])}>
                      {copied === form[row.role] ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-mint" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </>
                      )}
                    </Button>
                    <a
                      href={mailtoFor(row.role, { support: form.support, admin: form.admin }, "Global Consumer Coin")}
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-mint hover:bg-secondary"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in mail app
                    </a>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">{row.hint}</p>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  This app sends no email itself — the platform has no sender. These addresses are what the scheme
                  publishes so a person can write to it from their own mail client.
                </p>
                <Button type="submit" disabled={save.isPending || !dirty}>
                  {save.isPending ? "Saving…" : dirty ? "Save addresses" : "Saved"}
                </Button>
              </div>
            </PanelBody>
          </Panel>
        </form>

        {addresses && (
          <Panel>
            <PanelHeader
              title="Where they appear"
              subtitle="Changing an address here changes it everywhere below — every page reads the policy row."
            />
            <PanelBody>
              <ul className="space-y-2.5">
                {[
                  { where: "Landing page", detail: "The support line in the footer, beside the scheme's own domain." },
                  { where: "Consumer log in", detail: "A “Trouble signing in?” line carrying the support address." },
                  { where: "Administrator log in", detail: "The administrator's own address, under the sign-in panel." },
                  { where: "Register & password recovery", detail: "The support address, for anyone who cannot get in." },
                  { where: "Consumer wallet", detail: "The support address in the wallet's help panel." },
                ].map((r) => (
                  <li key={r.where} className="flex items-start gap-2.5">
                    <AtSign className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                    <div>
                      <p className="text-[12.5px] font-medium text-foreground">{r.where}</p>
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">{r.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
