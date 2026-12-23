import { useMemo, useState } from "react";
import { Check, Pencil, Search, Trash2, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Badge, EmptyState, ErrorNote, Loading, Panel, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SALARY_FREQUENCIES, fmtGcc, frequencyLabel } from "@shared/gcc";

/**
 * §6.9 — the salary fixed for each post, set from the current-account page.
 *
 * The scheme says "salary fixed by admin", and a post is the unit that salary
 * belongs to. This panel is that decision, in one place: every post the scheme
 * offers, the figure it is set to, and how many active appointments it covers.
 *
 * Three things it is careful about:
 *
 * 1. **A post with no salary is "not set", not zero.** Zero is a real salary and
 *    a wrong one; "not set" is the truth, and it is what the appointment form
 *    refuses to issue against.
 *
 * 2. **Changing a post's salary does not rewrite appointments already issued.**
 *    An appointment is a contract at the figure it was issued with. The panel
 *    says so next to the count of appointments it will not touch, because the
 *    opposite assumption — that raising a post raises everyone on it — is the
 *    one an administrator would make.
 *
 * 3. **The frequency is part of the salary, not a separate setting.** "5,000 GCC
 *    weekly" and "5,000 GCC monthly" are different salaries, so they are saved
 *    together and shown together.
 */
export function SalaryPostsPanel() {
  const utils = trpc.useUtils();
  const data = trpc.admin.salaryPosts.useQuery();

  const [search, setSearch] = useState("");
  const [onlyUnset, setOnlyUnset] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ salaryAmount: "", frequency: "weekly", note: "" });
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const save = trpc.admin.setSalaryPost.useMutation({
    onSuccess: (r) => {
      utils.admin.salaryPosts.invalidate();
      utils.admin.appointments.invalidate();
      setMsg(`${r.post} is now ${fmtGcc(r.salaryAmount)} GCC ${frequencyLabel(r.frequency).toLowerCase()}.`);
      setEditing(null);
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const clear = trpc.admin.clearSalaryPost.useMutation({
    onSuccess: (r) => {
      utils.admin.salaryPosts.invalidate();
      setMsg(`${r.post} no longer has a fixed salary. Appointments already issued keep theirs.`);
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const posts = data.data?.posts ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (onlyUnset && p.salaryAmount !== null) return false;
      if (!q) return true;
      return p.post.toLowerCase().includes(q);
    });
  }, [posts, search, onlyUnset]);

  function startEdit(post: string, salaryAmount: number | null, frequency: string | null) {
    setEditing(post);
    setForm({
      salaryAmount: salaryAmount === null ? "" : String(salaryAmount),
      frequency: frequency ?? data.data?.defaultFrequency ?? "weekly",
      note: "",
    });
    setError(null);
    setMsg(null);
  }

  function submit(post: string) {
    const amount = Number(form.salaryAmount);
    if (!(amount > 0)) {
      setError("Enter a salary greater than zero — a post with no salary is left unset, not set to zero.");
      return;
    }
    save.mutate({
      post,
      salaryAmount: amount,
      frequency: form.frequency as "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly",
      note: form.note.trim() || undefined,
    });
  }

  const fixed = data.data?.fixed ?? 0;
  const unset = data.data?.unset ?? 0;

  return (
    <Panel>
      <PanelHeader
        title="Salary fixed per post"
        subtitle="What each post earns. An appointment reads its post's figure, so a salary is set once here rather than typed into every appointment."
      />

      <div className="space-y-3 px-5 py-4">
        {error && <ErrorNote>{error}</ErrorNote>}
        {msg && (
          <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a post"
              className="pl-8"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyUnset((v) => !v)}
            className={`rounded-md border px-2.5 py-1.5 text-[11.5px] transition-colors ${
              onlyUnset
                ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {onlyUnset ? "Showing unset only" : `Show unset only (${unset})`}
          </button>
          <span className="num text-[11.5px] text-muted-foreground">
            {fixed} of {posts.length} posts set
          </span>
        </div>

        {data.isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={onlyUnset ? "Every post has a salary" : "No post matches"}
            body={
              onlyUnset
                ? "All the scheme's posts have a figure fixed. Clear the filter to see them."
                : "Try a different word, or clear the search to see every post."
            }
          />
        ) : (
          <div className="max-h-[420px] overflow-y-auto rounded-lg border border-border">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-card">
                <tr className="border-b border-border text-left text-[10.5px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Post</th>
                  <th className="px-3 py-2 text-right font-medium">Salary</th>
                  <th className="px-3 py-2 font-medium">Frequency</th>
                  <th className="px-3 py-2 text-right font-medium">On it</th>
                  <th className="px-3 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((p) => {
                  const isEditing = editing === p.post;
                  return (
                    <tr key={p.post} className={isEditing ? "bg-secondary/40" : undefined}>
                      <td className="px-3 py-2 text-foreground/90">{p.post}</td>

                      {isEditing ? (
                        <>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={form.salaryAmount}
                              onChange={(e) => setForm((f) => ({ ...f, salaryAmount: e.target.value }))}
                              className="h-8 w-28 text-right"
                              autoFocus
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={form.frequency}
                              onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}
                              className="h-8 w-full rounded-md border border-input bg-card px-2 text-[12px] text-foreground"
                            >
                              {SALARY_FREQUENCIES.map((f) => (
                                <option key={f.value} value={f.value}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="num px-3 py-2 text-right text-muted-foreground">
                            {p.activeAppointments}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                className="h-7 px-2"
                                onClick={() => submit(p.post)}
                                disabled={save.isPending}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2"
                                onClick={() => {
                                  setEditing(null);
                                  setError(null);
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="num px-3 py-2 text-right">
                            {p.salaryAmount === null ? (
                              <span className="text-[11.5px] text-amber-300">not set</span>
                            ) : (
                              <span className="text-foreground">{fmtGcc(p.salaryAmount)} GCC</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {p.frequency === null ? (
                              <span className="text-[11.5px] text-muted-foreground">—</span>
                            ) : (
                              <Badge tone="muted">{frequencyLabel(p.frequency)}</Badge>
                            )}
                          </td>
                          <td className="num px-3 py-2 text-right text-muted-foreground">
                            {p.activeAppointments > 0 ? p.activeAppointments : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(p.post, p.salaryAmount, p.frequency)}
                                className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                title={p.salaryAmount === null ? "Set a salary" : "Change the salary"}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {p.salaryAmount !== null && (
                                <button
                                  type="button"
                                  onClick={() => clear.mutate({ post: p.post })}
                                  disabled={clear.isPending}
                                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  title="Remove the fixed salary"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          Changing a post's salary applies to appointments issued from now on. Appointments already issued keep the
          figure they were issued with — the count in <span className="text-foreground">On it</span> is how many are
          unaffected. A post with no salary is left unset rather than defaulted to zero, and the appointment form
          refuses to issue against it.
        </p>
      </div>
    </Panel>
  );
}
