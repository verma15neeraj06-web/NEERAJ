import { useState } from "react";
import { Check, Printer, UserCog, X } from "lucide-react";
import { trpc } from "@/_core/trpc";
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
import { fmtGcc } from "@shared/gcc";

/** §3.6 — resignations: accept (50% becomes pension) or remove. */
export default function AdminResignations() {
  const utils = trpc.useUtils();
  const list = trpc.admin.resignations.useQuery();
  const decide = trpc.admin.decideResignation.useMutation({
    onSuccess: () => {
      utils.admin.resignations.invalidate();
      utils.admin.summary.invalidate();
    },
  });
  const [error, setError] = useState<string | null>(null);

  async function onDecide(id: string, decision: "accepted" | "removed") {
    setError(null);
    try {
      await decide.mutateAsync({ id, decision });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the decision.");
    }
  }

  const rows = list.data ?? [];
  const pending = rows.filter((r) => r.status === "pending");

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Pension"
          title="Resignations"
          description="Accepting a resignation converts 50% of the balance into pension and ends the appointment. The resignation letter prints as a PDF."
        />

        {error && <ErrorNote>{error}</ErrorNote>}

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Pending</p>
            <p className="display mt-1.5 text-[24px] text-gold-soft">{pending.length}</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Accepted</p>
            <p className="display mt-1.5 text-[24px] text-mint">{rows.filter((r) => r.status === "accepted").length}</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Removed</p>
            <p className="display mt-1.5 text-[24px] text-foreground">{rows.filter((r) => r.status === "removed").length}</p>
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Resignation queue" subtitle="Newest first." />
          {list.isLoading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<UserCog className="h-5 w-5" />}
              title="No resignations filed"
              body="When a consumer resigns from an appointed post, the request appears here with their balance and the pension it would create."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((r) => (
                <div key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-foreground">{r.fullName ?? "—"}</p>
                      <p className="num mt-0.5 text-[11.5px] text-muted-foreground">
                        {r.walletId} · balance {fmtGcc(r.balance)} GCC · pension would be{" "}
                        {fmtGcc((r.balance ?? 0) / 2)} GCC
                      </p>
                      <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-foreground/80">{r.reason}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={r.status === "pending" ? "warn" : r.status === "accepted" ? "mint" : "muted"}>
                        {r.status}
                      </Badge>
                      <Button variant="outline" size="sm" onClick={() => printResignation(r)}>
                        <Printer className="h-3.5 w-3.5" />
                        Letter
                      </Button>
                      {r.status === "pending" && (
                        <>
                          <Button size="sm" onClick={() => onDecide(r.id, "accepted")} disabled={decide.isPending}>
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onDecide(r.id, "removed")}
                            disabled={decide.isPending}
                          >
                            <X className="h-3.5 w-3.5" />
                            Remove
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}

type Resignation = {
  fullName: string | null;
  walletId: string | null;
  balance: number | null;
  reason: string;
  status: string;
  createdAt: string | Date;
  decidedAt: string | Date | null;
  note: string | null;
};

function printResignation(r: Resignation) {
  const filed = new Date(r.createdAt).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Resignation letter</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #10231a; line-height: 1.65; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #12a150; padding-bottom: 12px; }
  .head h1 { font-size: 17px; margin: 0; letter-spacing: .04em; }
  .head p { margin: 2px 0 0; font-size: 11px; color: #4a6b58; letter-spacing: .12em; text-transform: uppercase; }
  h2 { font-size: 15px; margin: 26px 0 4px; letter-spacing: .08em; text-transform: uppercase; }
  .meta { font-size: 12px; color: #4a6b58; }
  table { width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13px; }
  td { padding: 7px 0; border-bottom: 1px solid #d8e6dd; }
  td:first-child { width: 38%; color: #4a6b58; }
  .body p { font-size: 13.5px; margin: 12px 0; }
  .sign { margin-top: 46px; display: flex; justify-content: space-between; align-items: flex-end; }
  .line { border-top: 1px solid #10231a; width: 210px; padding-top: 5px; font-size: 12px; }
  .foot { margin-top: 30px; border-top: 1px solid #d8e6dd; padding-top: 8px; font-size: 10px; color: #6b8577; }
</style></head><body>
  <div class="head">
    <svg width="46" height="46" viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="#c9a227"/><circle cx="100" cy="100" r="86" fill="#12a150"/><text x="100" y="122" text-anchor="middle" font-size="72" font-weight="800" fill="#f4f9f6" font-family="Inter,sans-serif">1</text></svg>
    <div><h1>GLOBAL CONSUMER COIN</h1><p>Resignation letter · Pension scheme</p></div>
  </div>
  <h2>Resignation from appointed post</h2>
  <p class="meta">Filed ${filed}</p>
  <table>
    <tr><td>Name</td><td><strong>${r.fullName ?? "—"}</strong></td></tr>
    <tr><td>Wallet account ID</td><td>${r.walletId ?? "—"}</td></tr>
    <tr><td>Balance at filing</td><td>${fmtGcc(r.balance)} GCC</td></tr>
    <tr><td>Pension (50% of balance)</td><td>${fmtGcc((r.balance ?? 0) / 2)} GCC</td></tr>
    <tr><td>Status</td><td>${r.status}</td></tr>
  </table>
  <div class="body">
    <p><strong>Stated reason</strong></p>
    <p>${r.reason.replace(/</g, "&lt;")}</p>
    <p>On acceptance of this resignation, 50% of the balance held in the account above begins to be
    credited to the same Global Consumer Coin account as pension, and the appointment is ended.</p>
  </div>
  <div class="sign">
    <div><div class="line">Ex Site Quality Manager</div><div style="margin-top:4px;color:#4a6b58;font-size:11px">Administrator, Global Consumer Coin</div></div>
    <div style="text-align:right"><div class="line">Date</div><div style="margin-top:4px;color:#4a6b58;font-size:11px">${new Date().toLocaleDateString("en-GB")}</div></div>
  </div>
  <div class="foot">1 Global Consumer Coin = 2.5 USD · Generated by the Global Consumer Coin platform.</div>
</body></html>`;
  const w = window.open("", "_blank", "width=900,height=1000");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 350);
}
