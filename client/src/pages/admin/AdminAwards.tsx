import { useState } from "react";
import { Award as AwardIcon, Printer, Sparkles } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { coinImageUrl } from "@/lib/currency";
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
import { AWARD_FIELDS, fmtCompact, fmtGcc } from "@shared/gcc";
import { DEFAULT_OFFICIAL_EMAILS, resolveOfficialEmails } from "@shared/official-email";

/** §6.3 / §6.4 — annual awards from the 1-trillion fund, with a printable certificate. */
export default function AdminAwards() {
  const utils = trpc.useUtils();
  const summary = trpc.admin.summary.useQuery();
  const awards = trpc.admin.awards.useQuery();
  const accounts = trpc.admin.accounts.useQuery({});
  // The support address on the certificate comes from the same policy row the
  // Official email page writes, so it is never a second copy to keep in step.
  const officialEmails = trpc.ref.officialEmails.useQuery();
  const supportAddress = resolveOfficialEmails(officialEmails.data).support;
  const issue = trpc.admin.issueAward.useMutation({
    onSuccess: () => {
      utils.admin.awards.invalidate();
      utils.admin.summary.invalidate();
      setMsg("Award issued — the certificate is ready to print.");
    },
  });

  const [form, setForm] = useState({
    userId: "",
    recipientName: "",
    field: AWARD_FIELDS[0],
    amount: "100000",
    signature: "Ex Site Quality Manager",
  });
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const st = summary.data?.settings;
  const fund = st ? Number(st.awardBalance) : 0;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await issue.mutateAsync({
        userId: form.userId || undefined,
        recipientName: form.recipientName,
        field: form.field,
        amount: Number(form.amount),
        signature: form.signature || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue the award.");
    }
  }

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Annual awards"
          title="Awards"
          description="Awards across art, literature, medicine, sport, industry and public service. Each carries a prize from the award fund and a printable certificate."
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Award fund</p>
            <p className="display mt-1.5 text-[22px] text-gold-soft">{fmtCompact(fund)} GCC</p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">1 trillion GCC, credited each year</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Awards issued</p>
            <p className="display mt-1.5 text-[22px] text-mint">{(awards.data ?? []).length}</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Paid out</p>
            <p className="display mt-1.5 text-[22px] text-foreground">
              {fmtCompact((awards.data ?? []).reduce((a, r) => a + Number(r.amount), 0))} GCC
            </p>
          </Panel>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader title="Issue an award" subtitle="§6.3 — field, prize and recipient." />
            <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Recipient name</Label>
                <Input
                  value={form.recipientName}
                  onChange={(e) => setForm((f) => ({ ...f, recipientName: e.target.value }))}
                  required
                  placeholder="Name of the person or organisation"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Field</Label>
                <select
                  value={form.field}
                  onChange={(e) => setForm((f) => ({ ...f, field: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  {AWARD_FIELDS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Prize (GCC)</Label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Credit to an account (optional)</Label>
                <select
                  value={form.userId}
                  onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                >
                  <option value="">Do not credit an account</option>
                  {(accounts.data ?? []).slice(0, 80).map((a) => (
                    <option key={a.userId} value={a.userId}>
                      {a.fullName ?? a.email} · {a.walletId}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Signature</Label>
                <Input
                  value={form.signature}
                  onChange={(e) => setForm((f) => ({ ...f, signature: e.target.value }))}
                />
              </div>

              {error && <ErrorNote>{error}</ErrorNote>}
              {msg && (
                <p className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2 text-[12.5px] text-mint">{msg}</p>
              )}

              <Button type="submit" className="w-full" disabled={issue.isPending}>
                <Sparkles className="h-4 w-4" />
                {issue.isPending ? "Issuing…" : "Issue award"}
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader title="Award register" subtitle="Every certificate carries a serial and a coin number." />
            {awards.isLoading ? (
              <Loading />
            ) : (awards.data ?? []).length === 0 ? (
              <EmptyState
                icon={<AwardIcon className="h-5 w-5" />}
                title="No awards issued yet"
                body="Issue the first award on the left. The certificate prints with the coin, the serial, the field and the administrator's signature."
              />
            ) : (
              <div className="divide-y divide-border">
                {(awards.data ?? []).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-foreground">
                        {a.recipientName} <span className="text-muted-foreground">· {a.field}</span>
                      </p>
                      <p className="num mt-0.5 truncate text-[11.5px] text-muted-foreground">
                        {a.serial} · coin {a.coinNumber} · {fmtGcc(a.amount)} GCC
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="gold">{a.status}</Badge>
                      <Button variant="outline" size="sm" onClick={() => printCertificate(a, supportAddress)}>
                        <Printer className="h-3.5 w-3.5" />
                        Certificate
                      </Button>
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

type Award = {
  recipientName: string;
  field: string;
  amount: number;
  serial: string;
  coinNumber: string;
  signature: string;
  awardedAt: string | Date;
};

function printCertificate(a: Award, supportAddress = DEFAULT_OFFICIAL_EMAILS.support) {
  const when = new Date(a.awardedAt).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${a.serial}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  body { margin: 0; font-family: Georgia, "Times New Roman", serif; color: #10231a; }
  .sheet { width: 297mm; height: 210mm; box-sizing: border-box; padding: 16mm 20mm; position: relative;
           background: radial-gradient(circle at 50% 0%, #f4fbf6 0%, #ffffff 60%); }
  .frame { position: absolute; inset: 8mm; border: 2px solid #c9a227; }
  .frame:after { content: ""; position: absolute; inset: 3mm; border: 1px solid #12a150; }
  .inner { position: relative; height: 100%; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .brand { font-size: 11px; letter-spacing: .34em; text-transform: uppercase; color: #4a6b58; margin-top: 4mm; }
  h1 { font-size: 30px; letter-spacing: .1em; margin: 3mm 0 1mm; text-transform: uppercase; }
  .sub { font-size: 12px; letter-spacing: .2em; text-transform: uppercase; color: #12a150; }
  .coin { margin: 5mm 0 3mm; }
  .name { font-size: 27px; font-weight: 700; margin: 2mm 0 1mm; }
  .field { font-size: 14px; color: #4a6b58; }
  .prize { margin-top: 4mm; font-size: 15px; }
  .prize strong { font-size: 20px; color: #0b6b36; }
  .row { margin-top: auto; width: 100%; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: #4a6b58; }
  .line { border-top: 1px solid #10231a; padding-top: 4px; width: 62mm; color: #10231a; font-size: 12px; }
  .serial { font-family: ui-monospace, monospace; font-size: 10.5px; }
  .foot { position: absolute; left: 0; right: 0; bottom: 1mm; text-align: center; font-size: 9.5px; color: #4a6b58; }
</style></head><body>
  <div class="sheet"><div class="frame"></div><div class="inner">
    <div class="brand">Global Consumer Coin</div>
    <h1>Annual Award</h1>
    <div class="sub">${a.field}</div>
    <div class="coin">
      <img src="${coinImageUrl("obverse")}" alt="Global Consumer Coin" width="150" height="150" />
    </div>
    <div class="name">${a.recipientName}</div>
    <div class="field">is awarded for distinguished achievement in ${a.field}</div>
    <div class="prize">Prize <strong>${fmtGcc(a.amount)} GCC</strong> &nbsp;·&nbsp; ${fmtCompact(a.amount * 2.5)} USD equivalent</div>
    <div class="row">
      <div style="text-align:left"><div class="line">${a.signature}</div>Administrator, Global Consumer Coin</div>
      <div class="serial">Serial ${a.serial}<br>Coin no. ${a.coinNumber}<br>${when}</div>
      <div style="text-align:right"><div class="line">Date</div>${new Date(a.awardedAt).toLocaleDateString("en-GB")}</div>
    </div>
    <div class="foot">Questions about this award? Write to ${supportAddress} — the scheme's official support address.</div>
  </div></div>
</body></html>`;
  const w = window.open("", "_blank", "width=1200,height=900");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 350);
}
