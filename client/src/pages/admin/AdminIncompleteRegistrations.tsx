import { useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardList, Search, Trash2 } from "lucide-react";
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
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTRY_BY_CODE, fmtGcc } from "@shared/gcc";

/**
 * §1.2 — accounts whose registration record is not complete.
 *
 * Every field of the registration record is compulsory, and the forms plus
 * `completeRegistration` enforce that on the way in. This page is the other
 * half: it shows the administrator which accounts are still short, and of what,
 * so a record that predates the rule (or was written before a field existed) is
 * visible rather than silently incomplete.
 *
 * The rule itself is not re-implemented here — the server runs the same
 * `shared/registration.ts` check the forms use, so this list and the form's
 * summary panel can never disagree about what "complete" means.
 */
export default function AdminIncompleteRegistrations() {
  const [search, setSearch] = useState("");
  const list = trpc.admin.incompleteRegistrations.useQuery({
    search: search || undefined,
  });
  const utils = trpc.useUtils();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fakeDelete = trpc.admin.fakeDeleteAccount.useMutation({
    onSuccess: (res) => {
      setError(null);
      setConfirmId(null);
      const rev = res?.reversal;
      setNote(
        rev && rev.reversed
          ? `Record hidden and ${fmtGcc(rev.total)} GCC of system-issued coins reversed (${fmtGcc(rev.recovered)} GCC recovered to the bank${rev.shortfall > 0 ? `, ${fmtGcc(rev.shortfall)} GCC already spent` : ""}).`
          : "Record hidden from the list.",
      );
      utils.admin.incompleteRegistrations.invalidate();
      utils.admin.accounts.invalidate();
      utils.admin.fakeDeletedAccounts.invalidate();
    },
    onError: (e) => {
      setConfirmId(null);
      setError(e.message);
    },
  });

  const data = list.data;
  const rows = data?.rows ?? [];
  const byField = data?.byField ?? [];

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Registration"
          title="Incomplete records"
          description="Every field of the registration record is compulsory. These accounts are still short of at least one — the list names which, so the record can be completed."
          action={
            <div className="flex items-center gap-2">
              {data && data.incompleteCount > 0 && (
                <Badge tone="warn">{data.incompleteCount} incomplete</Badge>
              )}
              {data && data.incompleteCount === 0 && <Badge tone="mint">All complete</Badge>}
            </div>
          }
        />

        {note && (
          <Panel className="border-mint/30 bg-mint/5 px-5 py-3 text-[12px] text-mint">
            {note}
          </Panel>
        )}
        {error && (
          <div className="p-1">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <Stat
              label="Incomplete"
              value={String(data?.incompleteCount ?? 0)}
              tone={data && data.incompleteCount > 0 ? "gold" : "mint"}
              hint="Accounts short of at least one field"
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Complete"
              value={String(
                data ? Math.max(0, data.totalAccounts - data.incompleteCount) : 0,
              )}
              tone="mint"
              hint={`of ${data?.totalAccounts ?? 0} accounts in total`}
            />
          </Panel>
          <Panel className="px-5 py-4">
            <Stat
              label="Fields outstanding"
              value={String(byField.length)}
              hint="Distinct fields missing somewhere"
            />
          </Panel>
        </div>

        {/* ── what is missing, across the whole register ───────────────────── */}
        {byField.length > 0 && (
          <Panel>
            <PanelHeader
              title="What is missing"
              subtitle="Each field that is outstanding somewhere, and how many accounts are short of it — most common first."
              action={<ClipboardList className="h-4 w-4 text-muted-foreground" />}
            />
            <PanelBody className="flex flex-wrap gap-2">
              {byField.map((f) => (
                <span
                  key={f.field}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 text-[11.5px] text-gold-soft"
                >
                  {f.field}
                  <span className="num rounded-full bg-gold/20 px-1.5 py-0.5 text-[10.5px] font-semibold">
                    {f.accounts}
                  </span>
                </span>
              ))}
            </PanelBody>
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Accounts"
            subtitle="Oldest first — the records most likely to predate a field being made compulsory."
            action={
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, email, wallet, state…"
                  className="h-8 w-[210px] pl-8 text-[12px]"
                />
              </div>
            }
          />

          {list.isLoading ? (
            <Loading />
          ) : list.error ? (
            <div className="p-5">
              <ErrorNote>{list.error.message}</ErrorNote>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={
                search ? (
                  <Search className="h-5 w-5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )
              }
              title={search ? "No incomplete records match" : "Every record is complete"}
              body={
                search
                  ? "Try a different search term, or clear it to see every incomplete record."
                  : "Every account has all sixteen registration fields filled. A record that falls short appears here as soon as it is saved."
              }
              action={
                search ? (
                  <Button size="sm" variant="outline" onClick={() => setSearch("")}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">Country / state</th>
                    <th className="px-3 py-2.5 font-medium">Missing</th>
                    <th className="px-3 py-2.5 text-right font-medium">Balance</th>
                    <th className="px-3 py-2.5 text-right font-medium">Registered</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.userId} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-foreground">{r.fullName}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>
                        {r.walletId && (
                          <p className="num text-[10.5px] text-muted-foreground">{r.walletId}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-foreground/90">
                          {COUNTRY_BY_CODE[r.countryCode]?.name ?? r.countryCode}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{r.state ?? "—"}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {r.missing.map((f) => (
                            <span
                              key={f}
                              className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10.5px] text-destructive"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {f}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="num px-3 py-2.5 text-right text-muted-foreground">
                        {fmtGcc(Number(r.balance ?? 0))}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[11px] text-muted-foreground">
                        {new Date(r.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {confirmId === r.userId ? (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-6 px-2 text-[10.5px]"
                              disabled={fakeDelete.isPending}
                              onClick={() => {
                                setError(null);
                                setNote(null);
                                fakeDelete.mutate({ userId: r.userId });
                              }}
                            >
                              {fakeDelete.isPending ? "Hiding…" : "Confirm"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[10.5px]"
                              disabled={fakeDelete.isPending}
                              onClick={() => setConfirmId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[10.5px] text-amber-300 hover:text-amber-200"
                            title="Fake delete — hide this record and reverse any system-issued coins without removing any row"
                            disabled={fakeDelete.isPending}
                            onClick={() => setConfirmId(r.userId)}
                          >
                            <Trash2 className="mr-1 h-3 w-3" />
                            Fake delete
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelBody className="text-[12px] leading-relaxed text-muted-foreground">
            <span className="text-foreground/80">Why this list exists.</span> An account is opened
            whether or not its registration is complete — a consumer can register with fields still
            blank and fill them in later from Settings. What an incomplete record does mean is that the
            account stays <span className="text-foreground/80">pending</span>: benefits start only when
            the administrator activates it, and this list is what to chase before doing so. The password
            is not part of the check here — a stored record holds a hash, never the password — so an
            account is never reported as missing one.
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
