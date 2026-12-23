import { useEffect, useState } from "react";
import { Check, Eye, FileText, Printer, Search, UserCheck, UserPlus } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_SALARY_FREQUENCY, POSTS, SALARY_FREQUENCIES, fmtGcc } from "@shared/gcc";
import { coinImageUrl } from "@/lib/currency";
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails } from "@shared/official-email";

/** §5.2 — appoint a post, with a printable letter carrying a serial number. */
export default function AdminAppointments() {
  const utils = trpc.useUtils();
  const accounts = trpc.admin.accounts.useQuery({});
  const appointments = trpc.admin.appointments.useQuery();
  const appoint = trpc.admin.appoint.useMutation({
    onSuccess: () => {
      utils.admin.appointments.invalidate();
      setMsg("Appointment issued — the letter is ready to print.");
      setForm((f) => ({ ...f, userId: "" }));
    },
  });
  const end = trpc.admin.endAppointment.useMutation({
    onSuccess: () => utils.admin.appointments.invalidate(),
  });

  /**
   * §6.9 — fix a post's salary from THIS page.
   *
   * The appointment form reads its figure from the post, which is right: an
   * appointment must not carry a number nobody set. But the only place to set it
   * was the Current account page, so an administrator who came here first hit a
   * read-only "Not set" box and a message pointing at another page — the form
   * looked broken. The blocker is now fixable where it is reported.
   */
  const setSalary = trpc.admin.setSalaryPost.useMutation({
    onSuccess: (r) => {
      utils.admin.salaryPosts.invalidate();
      utils.admin.appointments.invalidate();
      setSalaryError(null);
      setSalaryMsg(
        `${r.post} is now ${fmtGcc(r.salaryAmount)} GCC ${r.frequency.replace("_", "-")} — issue the appointment.`,
      );
    },
    onError: (e) => {
      setSalaryMsg(null);
      setSalaryError(e.message);
    },
  });

  const appointSelf = trpc.admin.appointSelf.useMutation({
    onSuccess: (r) => {
      utils.admin.appointments.invalidate();
      utils.admin.accounts.invalidate();
      setSelfMsg(
        `Appointed yourself to ${r.post} — letter ${r.serial} is ready to print.` +
          (r.activated ? " Your account was activated, so benefits start now." : ""),
      );
    },
  });

  const { user } = useAuth();
  const settings = trpc.ref.settings.useQuery();
  // §6.9 — the salary fixed for each post. The appointment form reads it, so an
  // appointment carries the figure the administrator set for that post rather
  // than a number typed into the form. A post with no salary is refused, not
  // defaulted to zero.
  const salaryPosts = trpc.admin.salaryPosts.useQuery();
  const salaryFor = (post: string) => salaryPosts.data?.posts.find((p) => p.post === post) ?? null;
  // The support address printed on the letter is the one the administrator set on
  // the Official email page — read from the same policy row, so changing it there
  // changes it on every letter issued afterwards.
  const officialEmails = trpc.ref.officialEmails.useQuery();
  const supportAddress = resolveOfficialEmails(officialEmails.data).support;
  const [form, setForm] = useState({ userId: "", post: POSTS[0], salaryAmount: "5000", frequency: DEFAULT_SALARY_FREQUENCY as string });
  const [selfForm, setSelfForm] = useState({ post: "Ex Site Quality Manager", salaryAmount: "5000", frequency: DEFAULT_SALARY_FREQUENCY as string });

  // The "Default salary frequency" chosen on the Settings page is the frequency
  // both appointment forms start on, so the default actually drives them.
  const defaultFrequency = settings.data?.salaryFrequency ?? DEFAULT_SALARY_FREQUENCY;
  useEffect(() => {
    setForm((f) => ({ ...f, frequency: defaultFrequency }));
    setSelfForm((f) => ({ ...f, frequency: defaultFrequency }));
  }, [defaultFrequency]);

  // §6.9 — when the post changes, the form takes that post's fixed salary and
  // frequency. This is what makes "salary fixed by admin" real: the figure comes
  // from the post, not from whatever was left in the box. A post with no salary
  // clears the box and the submit button refuses, rather than issuing at zero.
  const fixedForForm = salaryFor(form.post);
  const fixedForSelf = salaryFor(selfForm.post);
  useEffect(() => {
    if (!salaryPosts.data) return;
    setForm((f) => ({
      ...f,
      salaryAmount: fixedForForm?.salaryAmount != null ? String(fixedForForm.salaryAmount) : "",
      frequency: fixedForForm?.frequency ?? f.frequency,
    }));
  }, [form.post, salaryPosts.data]);
  useEffect(() => {
    if (!salaryPosts.data) return;
    setSelfForm((f) => ({
      ...f,
      salaryAmount: fixedForSelf?.salaryAmount != null ? String(fixedForSelf.salaryAmount) : "",
      frequency: fixedForSelf?.frequency ?? f.frequency,
    }));
  }, [selfForm.post, salaryPosts.data]);
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [selfMsg, setSelfMsg] = useState<string | null>(null);
  const [selfError, setSelfError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The inline "set this post's salary" control, so the blocker the form reports
  // can be cleared without leaving the page.
  const [salaryDraft, setSalaryDraft] = useState({ amount: "", frequency: DEFAULT_SALARY_FREQUENCY as string });
  const [salaryError, setSalaryError] = useState<string | null>(null);
  const [salaryMsg, setSalaryMsg] = useState<string | null>(null);

  const selected = (accounts.data ?? []).find((a) => a.userId === form.userId);

  /**
   * The letter as it would print for what is on screen right now. No serial is
   * allocated: a draft says so, and nothing is written until the appointment is issued.
   */
  const draft: Appt = {
    fullName: selected?.fullName ?? null,
    walletId: selected?.walletId ?? null,
    post: form.post,
    salaryAmount: Number(form.salaryAmount) || 0,
    frequency: form.frequency,
    serial: "— draft —",
    letterIssuedAt: new Date(),
    countryCode: selected?.countryCode ?? null,
  };

  const selfDraft: Appt = {
    fullName: user?.name ?? user?.email ?? null,
    walletId: null,
    post: selfForm.post,
    salaryAmount: Number(selfForm.salaryAmount) || 0,
    frequency: selfForm.frequency,
    serial: "— draft —",
    letterIssuedAt: new Date(),
    countryCode: null,
  };

  const filtered = (accounts.data ?? []).filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (a.fullName ?? "").toLowerCase().includes(q) ||
      (a.walletId ?? "").toLowerCase().includes(q) ||
      (a.email ?? "").toLowerCase().includes(q)
    );
  });

  /** Fix the salary for a post, from the form that needs it. */
  function saveSalary(post: string) {
    setSalaryError(null);
    setSalaryMsg(null);
    const amount = Number(salaryDraft.amount);
    if (!(amount > 0)) {
      setSalaryError("Enter a salary greater than zero — a post with no salary is left unset, not set to zero.");
      return;
    }
    setSalary.mutate({
      post,
      salaryAmount: amount,
      frequency: salaryDraft.frequency as "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly",
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    if (!form.userId) {
      setError("Choose the account to appoint.");
      return;
    }
    if (!(Number(form.salaryAmount) > 0)) {
      setError(
        `${form.post} has no salary fixed yet — set it in the box under Salary above, then issue the appointment.`,
      );
      return;
    }
    try {
      await appoint.mutateAsync({
        userId: form.userId,
        post: form.post,
        salaryAmount: Number(form.salaryAmount),
        frequency: form.frequency as "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue the appointment.");
    }
  }

  async function onAppointSelf(e: React.FormEvent) {
    e.preventDefault();
    setSelfError(null);
    setSelfMsg(null);
    if (!(Number(selfForm.salaryAmount) > 0)) {
      setSelfError(
        `${selfForm.post} has no salary fixed yet — set it in the box under Salary above, then appoint yourself.`,
      );
      return;
    }
    try {
      await appointSelf.mutateAsync({
        post: selfForm.post,
        salaryAmount: Number(selfForm.salaryAmount),
        frequency: selfForm.frequency as "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly",
      });
    } catch (err) {
      setSelfError(err instanceof Error ? err.message : "Could not appoint your account.");
    }
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Salary scheme"
          title="Appointments"
          description="Appoint a consumer to a post. The salary then credits automatically on the frequency you set, and the appointment letter prints with its serial number."
        />

        <Panel>
          <PanelHeader
            title="Appoint myself"
            subtitle="Put your own administrator account on the salary scheme in one step — the post, the salary and the letter, together."
          />
          <form onSubmit={onAppointSelf} className="space-y-4 px-5 py-4">
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[12.5px] text-muted-foreground">
              Appointing <strong className="text-foreground">{user?.name || user?.email || "your account"}</strong>
              {" — "}your wallet is created if it does not exist yet, and your account is activated so the
              salary and the other benefits start immediately.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Post</Label>
                <select
                  value={selfForm.post}
                  onChange={(e) => setSelfForm((f) => ({ ...f, post: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {POSTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Salary (GCC)</Label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={selfForm.salaryAmount}
                  readOnly
                  className="bg-secondary/40"
                  placeholder="Not set"
                />
                <p className="text-[10.5px] leading-snug text-muted-foreground">
                  {fixedForSelf?.salaryAmount != null
                    ? `Fixed for ${selfForm.post}.`
                    : `${selfForm.post} has no salary fixed yet — set it below.`}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Frequency</Label>
                <select
                  value={selfForm.frequency}
                  onChange={(e) => setSelfForm((f) => ({ ...f, frequency: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {SALARY_FREQUENCIES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {fixedForSelf?.salaryAmount == null && (
              <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2.5">
                <p className="text-[11.5px] leading-snug text-amber-200">
                  <strong className="font-semibold">{selfForm.post}</strong> has no salary fixed, so you cannot be
                  appointed to it yet. Set it here — it applies to every appointment issued for this post from now
                  on.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Salary (GCC)</Label>
                    <Input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={salaryDraft.amount}
                      onChange={(e) => setSalaryDraft((d) => ({ ...d, amount: e.target.value }))}
                      className="h-8 w-28"
                      placeholder="5000"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Frequency</Label>
                    <select
                      value={salaryDraft.frequency}
                      onChange={(e) => setSalaryDraft((d) => ({ ...d, frequency: e.target.value }))}
                      className="h-8 rounded-md border border-input bg-card px-2 text-[12px] text-foreground"
                    >
                      {SALARY_FREQUENCIES.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    disabled={setSalary.isPending}
                    onClick={() => saveSalary(selfForm.post)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {setSalary.isPending ? "Saving…" : "Set salary"}
                  </Button>
                </div>
                {salaryError && <p className="text-[11.5px] text-destructive">{salaryError}</p>}
                {salaryMsg && <p className="text-[11.5px] text-mint">{salaryMsg}</p>}
              </div>
            )}

            {selfError && <ErrorNote>{selfError}</ErrorNote>}
            {selfMsg && (
              <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{selfMsg}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={appointSelf.isPending}>
                <UserCheck className="h-4 w-4" />
                {appointSelf.isPending ? "Appointing…" : "Appoint myself and issue letter"}
              </Button>
              <Button type="button" variant="outline" onClick={() => previewLetter(selfDraft, supportAddress)}>
                <Eye className="h-4 w-4" />
                Preview letter
              </Button>
            </div>
          </form>
        </Panel>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="Issue an appointment" subtitle="§5.2 — post, salary and frequency." />
            <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Find the account</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name, wallet ID or email"
                    className="pl-8"
                  />
                </div>
                <select
                  value={form.userId}
                  onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  size={Math.min(6, Math.max(3, filtered.length))}
                >
                  {filtered.length === 0 && <option value="">No account matches</option>}
                  {filtered.slice(0, 60).map((a) => (
                    <option key={a.userId} value={a.userId}>
                      {a.fullName ?? a.email} · {a.walletId}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Post</Label>
                <select
                  value={form.post}
                  onChange={(e) => setForm((f) => ({ ...f, post: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {POSTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Salary (GCC)</Label>
                  <Input
                    type="number"
                    min={1}
                    step="0.01"
                    value={form.salaryAmount}
                    readOnly
                    className="bg-secondary/40"
                    placeholder="Not set"
                  />
                  <p className="text-[10.5px] leading-snug text-muted-foreground">
                    {fixedForForm?.salaryAmount != null
                      ? `Fixed for ${form.post}.`
                      : `${form.post} has no salary fixed yet — set it below.`}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Frequency</Label>
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    {SALARY_FREQUENCIES.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {fixedForForm?.salaryAmount == null && (
                <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2.5">
                  <p className="text-[11.5px] leading-snug text-amber-200">
                    <strong className="font-semibold">{form.post}</strong> has no salary fixed, so an appointment
                    cannot be issued against it. Set it here — it applies to every appointment issued for this post
                    from now on, and appointments already issued keep the figure they were issued with.
                  </p>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Salary (GCC)</Label>
                      <Input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={salaryDraft.amount}
                        onChange={(e) => setSalaryDraft((d) => ({ ...d, amount: e.target.value }))}
                        className="h-8 w-28"
                        placeholder="5000"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Frequency</Label>
                      <select
                        value={salaryDraft.frequency}
                        onChange={(e) => setSalaryDraft((d) => ({ ...d, frequency: e.target.value }))}
                        className="h-8 rounded-md border border-input bg-card px-2 text-[12px] text-foreground"
                      >
                        {SALARY_FREQUENCIES.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8"
                      disabled={setSalary.isPending}
                      onClick={() => saveSalary(form.post)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {setSalary.isPending ? "Saving…" : "Set salary"}
                    </Button>
                  </div>
                  {salaryError && <p className="text-[11.5px] text-destructive">{salaryError}</p>}
                  {salaryMsg && <p className="text-[11.5px] text-mint">{salaryMsg}</p>}
                </div>
              )}

              {error && <ErrorNote>{error}</ErrorNote>}
              {msg && (
                <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
              )}

              <Button type="submit" className="w-full" disabled={appoint.isPending}>
                <UserPlus className="h-4 w-4" />
                {appoint.isPending ? "Issuing…" : "Appoint and issue letter"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!form.userId}
                title={form.userId ? "See the letter before issuing it" : "Choose the account first"}
                onClick={() => previewLetter(draft, supportAddress)}
              >
                <Eye className="h-4 w-4" />
                Preview letter before issuing
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Appointment letters"
              subtitle="Every letter carries its serial, the post and the coin monogram."
            />
            {appointments.isLoading ? (
              <Loading />
            ) : (appointments.data ?? []).length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No appointments yet"
                body="Appoint a consumer on the left and their letter appears here, ready to print as a PDF."
              />
            ) : (
              <div className="divide-y divide-border">
                {(appointments.data ?? []).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-foreground">
                        {a.fullName ?? "—"} <span className="text-muted-foreground">· {a.post}</span>
                      </p>
                      <p className="num mt-0.5 truncate text-[11.5px] text-muted-foreground">
                        {a.walletId} · {a.serial} · {fmtGcc(a.salaryAmount)} GCC {a.frequency.replace("_", "-")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={a.status === "active" ? "mint" : "muted"}>{a.status}</Badge>
                      <Button variant="outline" size="sm" onClick={() => printLetter(a, supportAddress)}>
                        <Printer className="h-3.5 w-3.5" />
                        Letter
                      </Button>
                      {a.status === "active" && (
                        <Button variant="ghost" size="sm" onClick={() => end.mutate({ id: a.id })}>
                          End
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}

type Appt = {
  fullName: string | null;
  walletId: string | null;
  post: string;
  salaryAmount: number;
  frequency: string;
  serial: string;
  letterIssuedAt: string | Date;
  countryCode: string | null;
};

/**
 * The letter as HTML. One renderer for both jobs, so what you preview is what
 * prints: `preview` only adds a banner and a print button and suppresses the
 * automatic print dialog.
 */
function letterHtml(a: Appt, preview = false, supportAddress = DEFAULT_OFFICIAL_EMAILS.support): string {
  const issued = preview
    ? "Draft — not yet issued"
    : new Date(a.letterIssuedAt).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
  const banner = preview
    ? `<div class="banner">
    <div><strong>Preview — not yet issued.</strong> This is exactly how the letter will print. Nothing has been
    issued and no serial has been allocated until you press <em>Appoint and issue letter</em>.</div>
    <button onclick="window.print()">Print this draft</button>
  </div>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${preview ? "Draft" : a.serial}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #10231a; line-height: 1.6; }
  .banner { display: flex; align-items: center; justify-content: space-between; gap: 14px;
    border: 1px solid #c8b26a; background: #fdf8e8; color: #6b5720; border-radius: 6px;
    padding: 10px 14px; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 11.5px; margin-bottom: 22px; }
  .banner button { font: inherit; font-weight: 600; padding: 6px 12px; border-radius: 5px;
    border: 1px solid #6b5720; background: #6b5720; color: #fff; cursor: pointer; white-space: nowrap; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #12a150; padding-bottom: 12px; }
  .head h1 { font-size: 17px; margin: 0; letter-spacing: .04em; }
  .head p { margin: 2px 0 0; font-size: 11px; color: #4a6b58; letter-spacing: .12em; text-transform: uppercase; }
  .serial { margin-left: auto; font-family: ui-monospace, monospace; font-size: 11px; text-align: right; }
  h2 { font-size: 15px; margin: 26px 0 4px; letter-spacing: .08em; text-transform: uppercase; }
  .meta { font-size: 12px; color: #4a6b58; }
  table { width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13px; }
  td { padding: 7px 0; border-bottom: 1px solid #d8e6dd; }
  td:first-child { width: 38%; color: #4a6b58; }
  .body p { font-size: 13.5px; margin: 12px 0; }
  .sign { margin-top: 46px; display: flex; justify-content: space-between; align-items: flex-end; }
  .sign div { font-size: 12px; }
  .line { border-top: 1px solid #10231a; width: 210px; padding-top: 5px; }
  .foot { margin-top: 30px; border-top: 1px solid #d8e6dd; padding-top: 8px; font-size: 10px; color: #6b8577; }
  @media print { .banner { display: none; } }
</style></head><body>
  ${banner}
  <div class="head">
    <img src="${coinImageUrl("obverse")}" alt="Global Consumer Coin" width="52" height="52" />
    <div><h1>GLOBAL CONSUMER COIN</h1><p>Appointment letter · Salary scheme</p></div>
    <div class="serial">Serial<br><strong>${a.serial}</strong></div>
  </div>
  <h2>Letter of appointment</h2>
  <p class="meta">Issued ${issued}</p>
  <table>
    <tr><td>Name</td><td><strong>${a.fullName ?? "—"}</strong></td></tr>
    <tr><td>Wallet account ID</td><td>${a.walletId ?? "—"}</td></tr>
    <tr><td>Post</td><td><strong>${a.post}</strong></td></tr>
    <tr><td>Salary</td><td>${fmtGcc(a.salaryAmount)} GCC per ${a.frequency.replace("_", "-")} period</td></tr>
    <tr><td>Country</td><td>${a.countryCode ?? "—"}</td></tr>
  </table>
  <div class="body">
    <p>You are hereby appointed to the post of <strong>${a.post}</strong> under the Global Consumer Coin
    salary scheme. Your salary will be credited automatically to your Global Consumer Coin account
    (<strong>${a.walletId ?? "—"}</strong>) at the frequency stated above, for as long as this appointment
    remains active.</p>
    <p>This appointment is issued by the administrator of the Global Consumer Coin platform and may be
    ended by the administrator or by your resignation, in which case 50% of your balance begins to be
    credited to your account as pension.</p>
  </div>
  <div class="sign">
    <div><div class="line">Ex Site Quality Manager</div><div style="margin-top:4px;color:#4a6b58">Administrator, Global Consumer Coin</div></div>
    <div style="text-align:right"><div class="line">Date</div><div style="margin-top:4px;color:#4a6b58">${new Date().toLocaleDateString("en-GB")}</div></div>
  </div>
  <div class="foot">1 Global Consumer Coin = 2.5 USD · This letter is generated by the Global Consumer Coin platform and is valid with its serial number.<br>
  Questions about this appointment? Write to ${supportAddress} — the scheme's official support address.</div>
</body></html>`;
}

function openLetter(a: Appt, preview: boolean, supportAddress: string) {
  const w = window.open("", "_blank", "width=900,height=1000");
  if (!w) return;
  w.document.write(letterHtml(a, preview, supportAddress));
  w.document.close();
  w.focus();
  if (!preview) setTimeout(() => w.print(), 350);
}

/** The printable letter — the browser's print dialog saves it as a PDF. */
function printLetter(a: Appt, supportAddress: string) {
  openLetter(a, false, supportAddress);
}

/** The same letter, on screen, without issuing anything. */
function previewLetter(a: Appt, supportAddress: string) {
  openLetter(a, true, supportAddress);
}

