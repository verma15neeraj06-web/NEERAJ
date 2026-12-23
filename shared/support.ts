// ────────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — a support request filed from the wallet.
//
// A support request IS a row in the complaints queue (`complaints` table), which
// is what the administrator works from: the wallet's contact form writes there
// with `category = 'support'`, so a consumer's question appears in
// `/admin/complaints` next to the disputes, in one place, with one queue.
//
// What it is NOT is a dispute. A complaint (§6.5) is always about ONE debit in
// the consumer's own ledger, and upholding it returns that money — it has an
// amount attached. A support request has no transaction and nothing to refund,
// so it carries no `ledgerId` and cannot reach the refund path. The `category`
// column is what tells the queue which of the two it is looking at, rather than
// the administrator having to infer it from whether an amount happens to be
// zero.
//
// This module owns the support request's own shape: which topics exist, and what
// makes one fileable.
// ────────────────────────────────────────────────────────────────────────────────

/** The topics a consumer can pick. The list is closed so the queue can be read. */
export const SUPPORT_TOPICS = [
  { value: "account", label: "Account & registration" },
  { value: "payments", label: "Transfer, deposit or payout" },
  { value: "wallet", label: "Wallet balance or credits" },
  { value: "technical", label: "Something not working" },
  { value: "other", label: "Something else" },
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number]["value"];

export const SUPPORT_TOPIC_VALUES = SUPPORT_TOPICS.map((t) => t.value) as unknown as [
  SupportTopic,
  ...SupportTopic[],
];

/** The human label for a stored topic, falling back to the raw value. */
export function supportTopicLabel(topic: string | null | undefined): string {
  return SUPPORT_TOPICS.find((t) => t.value === topic)?.label ?? "Support";
}

/** Bounds the form enforces and the server re-checks. */
export const SUPPORT_SUBJECT_MIN = 4;
export const SUPPORT_SUBJECT_MAX = 120;
export const SUPPORT_MESSAGE_MIN = 15;
export const SUPPORT_MESSAGE_MAX = 2000;

export type SupportDraft = {
  subject: string;
  message: string;
  topic: string;
};

/**
 * Why this cannot be filed, or `null`.
 *
 * Trimmed before measuring, so a subject of four spaces is empty rather than
 * long enough — the mistake a `min(4)` on the raw string would let through.
 */
export function supportRequestProblem(draft: SupportDraft): string | null {
  const subject = (draft.subject ?? "").trim();
  const message = (draft.message ?? "").trim();
  const topic = (draft.topic ?? "").trim();

  if (!SUPPORT_TOPICS.some((t) => t.value === topic)) {
    return "Choose what the request is about.";
  }
  if (subject.length < SUPPORT_SUBJECT_MIN) {
    return `Give the request a short subject of at least ${SUPPORT_SUBJECT_MIN} characters — it is the line the administrator sees first.`;
  }
  if (subject.length > SUPPORT_SUBJECT_MAX) {
    return `Keep the subject under ${SUPPORT_SUBJECT_MAX} characters.`;
  }
  if (message.length < SUPPORT_MESSAGE_MIN) {
    return `Describe the problem in at least ${SUPPORT_MESSAGE_MIN} characters, so it can be answered without writing back to ask what happened.`;
  }
  if (message.length > SUPPORT_MESSAGE_MAX) {
    return `Keep the message under ${SUPPORT_MESSAGE_MAX} characters.`;
  }
  return null;
}
