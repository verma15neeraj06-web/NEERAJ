import { useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { ErrorNote, Panel, PanelHeader, Badge } from "@/components/gcc/ui";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SUPPORT_TOPICS,
  SUPPORT_MESSAGE_MAX,
  SUPPORT_MESSAGE_MIN,
  SUPPORT_SUBJECT_MAX,
  SUPPORT_SUBJECT_MIN,
  supportRequestProblem,
  supportTopicLabel,
} from "@shared/support";

/**
 * The consumer's own filings, with the administrator's answer where one exists.
 *
 * Reads `wallet.complaints`, which is scoped server-side to the signed-in user.
 * Disputes are filtered out here: a dispute already has its own list on the
 * ledger, and showing it twice under a heading that says "messages" would invite
 * the reader to think a refund had been promised by this form.
 */
export function SupportMessagesPanel() {
  const complaints = trpc.wallet.complaints.useQuery();
  const rows = (complaints.data ?? []).filter((c) => c.category === "support");
  if (rows.length === 0) return null;

  return (
    <Panel>
      <PanelHeader
        title="Your messages"
        subtitle={`${rows.length} sent to support. An answered message carries the reply underneath.`}
      />
      <ul className="divide-y divide-border">
        {rows.map((c) => (
          <li key={c.id} className="px-5 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12.5px] font-medium text-foreground/90">
                  {c.subject ?? supportTopicLabel(c.topic)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {supportTopicLabel(c.topic)} ·{" "}
                  {new Date(c.createdAt).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <p className="mt-1.5 line-clamp-2 text-[12px] text-muted-foreground">{c.reason}</p>
                {c.decisionNote && (
                  <p className="mt-2 rounded-md border border-mint/30 bg-mint/10 px-3 py-2 text-[11.5px] text-foreground/90">
                    <span className="font-semibold text-mint">Reply: </span>
                    {c.decisionNote}
                  </p>
                )}
              </div>
              <Badge tone={c.status === "open" ? "warn" : "mint"}>{c.status}</Badge>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * The wallet's contact form.
 *
 * It files a support request into the complaints queue the administrator already
 * works (`wallet.fileSupportRequest` writes a `complaints` row with
 * `category = 'support'`), so a question does not sit in a second inbox nobody
 * opens. It deliberately does NOT offer to dispute a transaction — that is the
 * ledger's Complain action, which picks the debit and can actually refund it.
 *
 * The rule is checked here and re-checked on the server through the same
 * `supportRequestProblem`, so the button's disabled state and the server's
 * refusal cannot disagree.
 */
export function SupportRequestForm() {
  const utils = trpc.useUtils();
  const file = trpc.wallet.fileSupportRequest.useMutation({
    onSuccess: () => {
      utils.wallet.complaints.invalidate();
      utils.admin.complaints.invalidate();
      setSent(true);
      setForm({ topic: SUPPORT_TOPICS[0].value, subject: "", message: "" });
    },
  });
  const [form, setForm] = useState({
    topic: SUPPORT_TOPICS[0].value as string,
    subject: "",
    message: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const problem = supportRequestProblem(form);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSent(false);
    if (problem) {
      setError(problem);
      return;
    }
    try {
      await file.mutateAsync(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request.");
    }
  }

  return (
    <Panel>
      <PanelHeader
        title="Contact support"
        subtitle="Send a message to the scheme's support desk. It arrives in the administrator's queue, and the answer appears below once it is given."
      />
      <form onSubmit={submit} className="space-y-3.5 px-5 py-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <Label className="text-[12px]">What is it about?</Label>
            <select
              value={form.topic}
              onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
            >
              {SUPPORT_TOPICS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[12px]">Subject</Label>
            <Input
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              placeholder="One line — what do you need help with?"
              maxLength={SUPPORT_SUBJECT_MAX}
            />
            <p className="text-[11px] text-muted-foreground">
              {form.subject.trim().length < SUPPORT_SUBJECT_MIN
                ? `At least ${SUPPORT_SUBJECT_MIN} characters.`
                : "This is the line the administrator sees first."}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[12px]">Message</Label>
          <textarea
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            rows={4}
            maxLength={SUPPORT_MESSAGE_MAX}
            placeholder="What happened, and what would you like done? Include the date and amount if it is about a payment."
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[11px] text-muted-foreground">
              {form.message.trim().length < SUPPORT_MESSAGE_MIN
                ? `At least ${SUPPORT_MESSAGE_MIN} characters.`
                : "Enough detail to answer without writing back to ask."}
            </p>
            <p className="num shrink-0 text-[11px] text-muted-foreground">
              {form.message.length} / {SUPPORT_MESSAGE_MAX}
            </p>
          </div>
        </div>

        {problem && (form.subject || form.message) && (
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[11.5px] text-muted-foreground">
            {problem}
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        {sent && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">
            Sent. Your request is in the administrator&rsquo;s queue, and the answer will appear under
            &ldquo;Your messages&rdquo; below.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="submit" disabled={file.isPending || problem !== null}>
            <Send className="h-4 w-4" />
            {file.isPending ? "Sending…" : "Send to support"}
          </Button>
          <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
            <span>
              Prefer email? Write to <OfficialEmailLink role="support" subject="Global Consumer Coin — support request" />
            </span>
          </p>
        </div>
      </form>
    </Panel>
  );
}
