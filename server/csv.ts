// ──────────────────────────────────────────────────────────────────────────────
// AGENT-OWNED: CSV serialisation, shared by every export.
//
// One implementation, so a file exported from the pension register and one
// exported from the gateway console quote and escape identically. Two copies of
// this would drift, and the drift would show up as a spreadsheet that silently
// splits a name on a comma.
// ──────────────────────────────────────────────────────────────────────────────

/**
 * One CSV field. RFC 4180: wrap in quotes when the value holds a comma, a quote
 * or a newline, and double any quote inside. A leading `=`, `+`, `-` or `@` is
 * prefixed with a tab so a spreadsheet reads it as text rather than a formula —
 * a reference or a note is user-supplied text, and a CSV opened in Excel is the
 * one place where that text gets executed.
 */
export function csvField(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `\t${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(
  rows: Record<string, unknown>[],
  columns: { key: string; label: string }[],
): string {
  const head = columns.map((c) => csvField(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => csvField(r[c.key])).join(","));
  // CRLF is what RFC 4180 specifies and what Excel expects.
  return [head, ...body].join("\r\n") + "\r\n";
}
