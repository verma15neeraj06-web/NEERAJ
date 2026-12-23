import { Fragment, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Eye, EyeOff, Lock, Search, ShieldOff, Trash2, Undo2, Unlock, Users } from "lucide-react";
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
import { BANK_SWIFT_CODE, COUNTRY_BY_CODE, COUNTRIES, fmtGcc, fmtUsd, formatIban, stateCode, walletIban } from "@shared/gcc";
import { adminOverrideProblem, monthlyFromDaily } from "@shared/plantation";

export default function AdminAccounts() {
  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("");
  // The register hides fake-deleted accounts, which is the point of a fake
  // delete — but a hidden account nobody can see is one nobody can bring back.
  // This toggle opens the hidden side of the register, with a Restore per row.
  const [showDeleted, setShowDeleted] = useState(false);
  // Which row's submitted registration record is open. One at a time keeps the
  // register readable: the table stays a register, the detail is on demand.
  const [expanded, setExpanded] = useState<string | null>(null);
  const accounts = trpc.admin.accounts.useQuery({
    search: search || undefined,
    countryCode: country || undefined,
  });

  const rows = accounts.data ?? [];
  const utils = trpc.useUtils();
  const [activateError, setActivateError] = useState<string | null>(null);
  // Set when an account was activated while its registration was still short of
  // a field. Activation is the administrator's decision, so it is not refused —
  // but the console says plainly what the record is still missing, because the
  // consumer's benefits have now started on an incomplete record.
  const [activateNote, setActivateNote] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("Activated, with a short record.");
  const activate = trpc.admin.activateAccount.useMutation({
    onSuccess: (res) => {
      utils.admin.accounts.invalidate();
      const missing = res?.missing ?? [];
      setNoteTitle("Activated, with a short record.");
      setActivateNote(
        res?.activated && missing.length > 0
          ? `Account activated with ${missing.length} registration field${missing.length === 1 ? "" : "s"} still missing (${missing.join(", ")}). Benefits have started; ask the consumer to complete the record.`
          : null,
      );
    },
    onError: (e) => setActivateError(e.message),
  });
  const deactivate = trpc.admin.deactivateAccount.useMutation({
    onSuccess: () => utils.admin.accounts.invalidate(),
  });
  // "Fake delete": hide the account from the register. Nothing is removed — the
  // row, its balance and its ledger stay exactly as they are.
  const fakeDelete = trpc.admin.fakeDeleteAccount.useMutation({
    onSuccess: (res) => {
      setActivateError(null);
      const rev = res?.reversal;
      setNoteTitle("Fake delete.");
      setActivateNote(
        rev && rev.reversed
          ? `Account hidden and ${fmtGcc(rev.total)} GCC of system-issued coins reversed (${fmtGcc(rev.recovered)} GCC recovered to the bank${rev.shortfall > 0 ? `, ${fmtGcc(rev.shortfall)} GCC already spent` : ""}).`
          : "Account hidden from the register.",
      );
      utils.admin.accounts.invalidate();
    },
    onError: (e) => setActivateError(e.message),
  });
  const reverseAll = trpc.admin.reverseFakeDeletedAccounts.useMutation({
    onSuccess: (res) => {
      setActivateError(null);
      setNoteTitle("Coin reversal.");
      setActivateNote(
        res.accounts === 0
          ? "No fake-deleted accounts are waiting for a coin reversal."
          : `Checked ${res.accounts} fake-deleted account${res.accounts === 1 ? "" : "s"}: ${res.reversed} reversed, ${fmtGcc(res.total)} GCC reversed, ${fmtGcc(res.recovered)} GCC recovered to the bank.`,
      );
      utils.admin.accounts.invalidate();
    },
    onError: (e) => setActivateError(e.message),
  });
  const deleted = trpc.admin.fakeDeletedAccounts.useQuery(undefined, { enabled: showDeleted });
  const restore = trpc.admin.restoreAccount.useMutation({
    onSuccess: (res) => {
      setActivateError(null);
      setNoteTitle("Restored.");
      setActivateNote(
        res?.coinsReversedAt
          ? "Account restored to the register. Its reversed coin is not re-issued — that reversal is a completed ledger fact — and benefits stay off until you click Activate."
          : "Account restored to the register. Benefits stay off until you click Activate.",
      );
      utils.admin.accounts.invalidate();
      utils.admin.fakeDeletedAccounts.invalidate();
    },
    onError: (e) => setActivateError(e.message),
  });
  const locked = trpc.admin.lockedAccounts.useQuery();
  const unlock = trpc.admin.clearLockout.useMutation({
    onSuccess: () => utils.admin.lockedAccounts.invalidate(),
  });
  const totals = useMemo(() => {
    const coins = rows.reduce((a, r) => a + Number(r.balance), 0);
    const pending = rows.filter((r) => !r.activatedAt).length;
    const incomplete = rows.filter((r) => (r.missing?.length ?? 0) > 0).length;
    return { coins, count: rows.length, pending, incomplete };
  }, [rows]);

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Accounts"
          title="Every account, mapped"
          description="The full register of wallets — and everything each consumer submitted on the registration form. Open a row to read their identity, address and nominee details."
          action={
            <div className="flex items-center gap-2">
              {totals.incomplete > 0 && <Badge tone="warn">{totals.incomplete} incomplete</Badge>}
              {totals.pending > 0 && <Badge tone="warn">{totals.pending} pending</Badge>}
              <Badge tone="mint">{totals.count} shown</Badge>
              <Button
                size="sm"
                variant={showDeleted ? "default" : "outline"}
                className="h-7 px-2 text-[11px]"
                title={
                  showDeleted
                    ? "Hide the fake-deleted accounts again"
                    : "Show the accounts a fake delete is hiding, with a Restore button on each"
                }
                onClick={() => setShowDeleted((v) => !v)}
              >
                {showDeleted ? (
                  <EyeOff className="mr-1 h-3 w-3" />
                ) : (
                  <Eye className="mr-1 h-3 w-3" />
                )}
                {showDeleted ? "Hide fake-deleted" : "Show fake-deleted"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                disabled={reverseAll.isPending}
                title="Reverse system-issued coins on every fake-deleted account not yet reversed"
                onClick={() => reverseAll.mutate()}
              >
                Reverse coins on fake-deleted
              </Button>
            </div>
          }
        />

        {activateError && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-[12.5px] text-destructive">
            <span className="font-semibold">Not activated. </span>
            {activateError}
          </div>
        )}

        {activateNote && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[12.5px] leading-relaxed text-amber-200">
            <span>
              <span className="font-semibold">{noteTitle} </span>
              {activateNote}
            </span>
            <button
              type="button"
              onClick={() => setActivateNote(null)}
              className="shrink-0 rounded px-1 text-[11px] text-amber-200/70 hover:text-amber-100"
              aria-label="Dismiss"
            >
              Dismiss
            </button>
          </div>
        )}

        <Panel>
          <PanelHeader
            title="Register"
            subtitle={`${fmtGcc(totals.coins)} GCC held across the accounts shown.`}
            action={
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name, email, wallet, state…"
                    className="h-8 w-[210px] pl-8 text-[12px]"
                  />
                </div>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="h-8 rounded-md border border-border bg-card px-2 text-[12px]"
                >
                  <option value="">All countries</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            }
          />

          {accounts.isLoading ? (
            <Loading />
          ) : accounts.error ? (
            <div className="p-5">
              <ErrorNote>{accounts.error.message}</ErrorNote>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title={search || country ? "No accounts match" : "No accounts yet"}
              body={
                search || country
                  ? "Try a different search term or clear the country filter."
                  : "Consumers appear here as soon as they register and open a wallet."
              }
              action={
                search || country ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setCountry("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="w-8 px-2 py-2.5" />
                    <th className="px-3 py-2.5 font-medium">Name</th>
                    <th className="px-3 py-2.5 font-medium">Country / state</th>
                    <th className="px-3 py-2.5 font-medium">Age</th>
                    <th className="px-3 py-2.5 font-medium">Sex</th>
                    <th className="px-3 py-2.5 font-medium">Account no.</th>
                    <th className="px-3 py-2.5 text-right font-medium">Balance</th>
                    <th className="px-3 py-2.5 text-right font-medium">Benefits</th>
                    <th className="px-3 py-2.5 text-right font-medium">Registration</th>
                    <th className="px-3 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const open = expanded === r.userId;
                    const missing = r.missing ?? [];
                    return (
                    <Fragment key={r.userId}>
                    <tr className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-2 py-2.5 align-top">
                        <button
                          type="button"
                          onClick={() => setExpanded(open ? null : r.userId)}
                          aria-expanded={open}
                          aria-label={open ? "Hide registration details" : "Show registration details"}
                          className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-9 w-7 shrink-0 overflow-hidden rounded border border-border bg-secondary">
                            {r.photoKey ? (
                              <img
                                src={`/app-storage/${r.photoKey}`}
                                alt={`${r.fullName} photograph`}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span
                                className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground"
                                title="No photograph on file"
                              >
                                —
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">{r.fullName}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-foreground/90">{COUNTRY_BY_CODE[r.countryCode]?.name ?? r.countryCode}</p>
                        <p className="text-[11px] text-muted-foreground">{r.state ?? "—"}</p>
                      </td>
                      <td className="num px-3 py-2.5 text-muted-foreground">{r.age ?? "—"}</td>
                      <td className="px-3 py-2.5 capitalize text-muted-foreground">{r.gender}</td>
                      <td className="px-3 py-2.5 text-[11.5px] text-muted-foreground">
                        <p className="num">{r.walletId}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10.5px]">
                          <span
                            className="num rounded bg-secondary px-1 py-0.5 font-semibold text-foreground/80"
                            title={`State code for ${r.state ?? "no state on the record"}`}
                          >
                            {stateCode(r.state)}
                          </span>
                          <span className="truncate">{r.state ?? "no state on the record"}</span>
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <p className="num font-semibold">{fmtGcc(r.balance)}</p>
                        <p className="text-[10.5px] text-muted-foreground">{fmtUsd(r.balance)}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {r.activatedAt ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Badge tone="mint">Active</Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-[10.5px] text-muted-foreground"
                              title="Stop benefits for this account"
                              disabled={deactivate.isPending}
                              onClick={() => deactivate.mutate({ userId: r.userId })}
                            >
                              <ShieldOff className="h-3 w-3" />
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            className="h-6 px-2 text-[10.5px]"
                            disabled={activate.isPending}
                            title={
                              missing.length > 0
                                ? `Activate anyway — ${missing.length} registration field${missing.length === 1 ? " is" : "s are"} still missing`
                                : "Start benefits for this account"
                            }
                            onClick={() => {
                              setActivateError(null);
                              setActivateNote(null);
                              activate.mutate({ userId: r.userId });
                            }}
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Activate
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-1 h-6 px-1.5 text-[10.5px] text-amber-300 hover:text-amber-200"
                          title="Fake delete — hide this account from the register without removing any data"
                          disabled={fakeDelete.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Fake delete ${r.fullName} (${r.email})? The account is hidden from the register and every coin the system issued to it is reversed. No row is removed.`,
                              )
                            ) {
                              setActivateError(null);
                              fakeDelete.mutate({ userId: r.userId });
                            }
                          }}
                        >
                          <Trash2 className="mr-1 h-3 w-3" />
                          Fake delete
                        </Button>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {missing.length === 0 ? (
                          <Badge tone="mint">Complete</Badge>
                        ) : (
                          <Badge tone="warn">{missing.length} missing</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Badge tone={r.status === "active" ? "mint" : r.status === "resigned" ? "warn" : "muted"}>
                          {r.status}
                        </Badge>
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-secondary/25">
                        <td />
                        <td colSpan={9} className="px-3 pb-4 pt-1">
                          <RegistrationDetail row={r} missing={missing} />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {showDeleted && (
          <Panel>
            <PanelHeader
              title="Fake-deleted accounts"
              subtitle="Hidden from the register by a fake delete. Nothing was removed — the row, its ledger and its history are intact — so any of them can be restored. Restoring does not re-issue the coin that was reversed, and benefits stay off until you click Activate."
              action={
                deleted.data && deleted.data.length > 0 ? (
                  <Badge tone="warn">
                    {deleted.data.length} hidden ·{" "}
                    {fmtGcc(deleted.data.reduce((a, r) => a + Number(r.reversedTotal ?? 0), 0))} GCC
                    reversed
                  </Badge>
                ) : undefined
              }
            />
            {deleted.isLoading ? (
              <Loading />
            ) : deleted.error ? (
              <div className="p-5">
                <ErrorNote>{deleted.error.message}</ErrorNote>
              </div>
            ) : (deleted.data ?? []).length === 0 ? (
              <EmptyState
                icon={<EyeOff className="h-5 w-5" />}
                title="No fake-deleted accounts"
                body="An account you fake delete from the register appears here, with what it still holds and how much of its coin was reversed, and a Restore button to bring it back."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <thead>
                    <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                      <th className="px-5 py-2.5 font-medium">Name</th>
                      <th className="px-3 py-2.5 font-medium">Country / state</th>
                      <th className="px-3 py-2.5 font-medium">Account no.</th>
                      <th className="px-3 py-2.5 text-right font-medium">Balance left</th>
                      <th className="px-3 py-2.5 text-right font-medium">Coins reversed</th>
                      <th className="px-3 py-2.5 text-right font-medium">Hidden</th>
                      <th className="px-3 py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(deleted.data ?? []).map((r) => (
                      <tr key={r.userId} className="text-[12.5px] hover:bg-secondary/40">
                        <td className="px-5 py-2.5">
                          <p className="font-medium text-foreground">{r.fullName}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{r.email}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-foreground/90">
                            {COUNTRY_BY_CODE[r.countryCode]?.name ?? r.countryCode}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{r.state ?? "—"}</p>
                        </td>
                        <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">
                          {r.walletId ?? "no wallet"}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <p className="num font-semibold">{fmtGcc(Number(r.balance ?? 0))}</p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {fmtUsd(Number(r.balance ?? 0))}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <p className="num font-semibold text-amber-300">
                            {fmtGcc(Number(r.reversedTotal ?? 0))}
                          </p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {r.coinsReversedAt ? "reversed" : "not reversed yet"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right text-[11.5px] text-muted-foreground">
                          {r.deletedAt ? new Date(r.deletedAt).toLocaleDateString() : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10.5px]"
                            disabled={restore.isPending}
                            title="Bring this account back into the register"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Restore ${r.fullName} (${r.email}) to the register? The coin already reversed is not re-issued, and benefits stay off until you activate the account.`,
                                )
                              ) {
                                setActivateError(null);
                                restore.mutate({ userId: r.userId });
                              }
                            }}
                          >
                            <Undo2 className="mr-1 h-3 w-3" />
                            Restore
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Locked out"
            subtitle="Accounts the sign-in throttle is currently refusing. A lockout lifts by itself when the cooldown ends."
            action={
              locked.data && locked.data.length > 0 ? (
                <Badge tone="warn">{locked.data.length} locked</Badge>
              ) : undefined
            }
          />
          {locked.isLoading ? (
            <Loading />
          ) : locked.error ? (
            <div className="p-5">
              <ErrorNote>{locked.error.message}</ErrorNote>
            </div>
          ) : (locked.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Lock className="h-5 w-5" />}
              title="No accounts are locked out"
              body="Five failed sign-ins from one address lock that account for 15 minutes. A lockout in force appears here, with the address it came from and how long is left."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">From address</th>
                    <th className="px-3 py-2.5 text-right font-medium">Failures</th>
                    <th className="px-3 py-2.5 text-right font-medium">Lifts in</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(locked.data ?? []).map((l) => (
                    <tr key={l.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-foreground">{l.accountName ?? l.email}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {l.email}
                          {l.hasAccount ? ` · ${l.accountRole}` : " · no account with this address"}
                        </p>
                      </td>
                      <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">{l.ip}</td>
                      <td className="num px-3 py-2.5 text-right text-muted-foreground">{l.failCount}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Badge tone="warn">{l.minutesLeft} min</Badge>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10.5px]"
                          disabled={unlock.isPending}
                          title="Lift this lockout now"
                          onClick={() => unlock.mutate({ id: l.id })}
                        >
                          <Unlock className="mr-1 h-3 w-3" />
                          Unlock
                        </Button>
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
            Showing up to 300 accounts, ordered by balance. Use the search box to narrow by name, email,
            wallet ID or state. <span className="text-foreground/80">Activate</span> starts living support,
            plantation, salary and pension for that account from the moment you click it — nothing accrues
            before then, and the clocks start at activation so no one is credited for time spent pending.
            An account whose registration is still short of a field is opened and stays pending like any
            other: activation is your decision, and the console tells you what the record is missing when
            you make it. Open a row with the arrow to read the registration record that consumer submitted.
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}

/**
 * The registration record a consumer submitted, as the administrator reads it.
 *
 * Every field the form asks for is shown, in the form's own order, with an
 * explicit "Not provided" where the stored value is empty — a blank cell would
 * be ambiguous between "not filled in" and "not loaded", and the whole point of
 * this panel is that the administrator can tell those apart.
 */
function RegistrationDetail({
  row,
  missing,
}: {
  row: {
    userId: string;
    fullName: string;
    email: string;
    gender: string;
    age: number | null;
    occupation: string | null;
    mobile: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    countryCode: string;
    pinCode: string | null;
    nomineeName: string | null;
    nomineeRelation: string | null;
    nomineeContact: string | null;
    language: string;
    walletId: string | null;
    plantationDailyOverride: number | null;
    createdAt: string | Date;
  };
  missing: string[];
}) {
  const groups: { title: string; fields: { label: string; value: string | null | undefined }[] }[] = [
    {
      title: "Identity",
      fields: [
        { label: "Full name", value: row.fullName },
        { label: "Email", value: row.email },
        { label: "Gender", value: row.gender },
        { label: "Age", value: row.age == null ? null : String(row.age) },
        { label: "Occupation", value: row.occupation },
        { label: "Preferred language", value: row.language },
      ],
    },
    {
      title: "Contact & address",
      fields: [
        { label: "Mobile", value: row.mobile },
        { label: "Address", value: row.address },
        { label: "City", value: row.city },
        { label: "State / province", value: row.state },
        { label: "Country", value: COUNTRY_BY_CODE[row.countryCode]?.name ?? row.countryCode },
        { label: "PIN / postal code", value: row.pinCode },
      ],
    },
    {
      title: "Nominee",
      fields: [
        { label: "Nominee name", value: row.nomineeName },
        { label: "Relation", value: row.nomineeRelation },
        { label: "Nominee contact", value: row.nomineeContact },
      ],
    },
  ];

  return (
    <div className="rounded-lg border border-border bg-card/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Registration record submitted
        </p>
        {missing.length === 0 ? (
          <Badge tone="mint">Every field provided</Badge>
        ) : (
          <Badge tone="warn">
            {missing.length} field{missing.length === 1 ? "" : "s"} outstanding
          </Badge>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-gold-soft">
              {g.title}
            </p>
            <dl className="space-y-1">
              {g.fields.map((f) => {
                const empty = !String(f.value ?? "").trim();
                return (
                  <div key={f.label} className="flex items-baseline justify-between gap-3">
                    <dt className="shrink-0 text-[11px] text-muted-foreground">{f.label}</dt>
                    <dd
                      className={
                        empty
                          ? "text-right text-[11.5px] italic text-amber-300"
                          : "text-right text-[11.5px] text-foreground/90"
                      }
                    >
                      {empty ? "Not provided" : f.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </div>

      {missing.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <span className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Outstanding</span>
          {missing.map((m) => (
            <span
              key={m}
              className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10.5px] text-amber-300"
            >
              {m}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[10.5px] text-muted-foreground">
        <span>
          Wallet <span className="num text-foreground/80">{row.walletId ?? "not issued"}</span>
          {row.walletId && (
            <>
              {" · IBAN "}
              <span className="num text-foreground/90">{formatIban(walletIban(row.countryCode, row.walletId))}</span>
            </>
          )}
          {" · SWIFT "}
          <span className="num text-foreground/80">{BANK_SWIFT_CODE}</span>
          {" · "}
          {COUNTRY_BY_CODE[row.countryCode]?.currency ?? "USD"}
        </span>
        <span>Registered {new Date(row.createdAt).toLocaleDateString()}</span>
      </div>

      <AccountPlantationRate userId={row.userId} override={row.plantationDailyOverride} />
    </div>
  );
}

/**
 * One account's own plantation rate, set by the administrator.
 *
 * This is the only place a rate may be raised ABOVE the scheme rate — a
 * consumer can only lower theirs. Clearing the field puts the account back on
 * the scheme rate, which is what most accounts use.
 */
function AccountPlantationRate({ userId, override }: { userId: string; override: number | null }) {
  const utils = trpc.useUtils();
  const [value, setValue] = useState(override === null ? "" : String(override));
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scheme = trpc.admin.plantationRate.useQuery();
  const save = trpc.admin.setAccountPlantationRate.useMutation({
    onSuccess: () => {
      utils.admin.accounts.invalidate();
      utils.admin.plantationRate.invalidate();
      setMsg("Rate saved.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const schemeDaily = scheme.data?.schemeDaily ?? 0;
  const effective = override === null ? schemeDaily : override;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setError(null);
    const trimmed = value.trim();
    const daily = trimmed === "" ? null : Number(trimmed);
    const problem = adminOverrideProblem(daily);
    if (problem) {
      setError(problem.message);
      return;
    }
    save.mutate({ userId, daily });
  }

  return (
    <form onSubmit={submit} className="mt-3 border-t border-border pt-3">
      <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-gold-soft">
        Plantation rate
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">GCC per day</label>
          <Input
            type="number"
            step="0.01"
            min="0"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={`scheme rate (${schemeDaily})`}
            className="h-8 w-[150px] text-[12px]"
          />
        </div>
        <Button type="submit" size="sm" variant="outline" className="h-8 text-[11.5px]" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save rate"}
        </Button>
        <p className="text-[11px] text-muted-foreground">
          Now {effective} GCC/day · {monthlyFromDaily(effective)} GCC/month
          {override === null ? " · scheme rate" : " · this account's own rate"}
        </p>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground">
        Leave the field empty to put the account back on the scheme rate. You may set a rate above the
        scheme rate; the consumer cannot.
      </p>
      {msg && <p className="mt-1.5 text-[11px] text-mint">{msg}</p>}
      {error && <p className="mt-1.5 text-[11px] text-amber-300">{error}</p>}
    </form>
  );
}
