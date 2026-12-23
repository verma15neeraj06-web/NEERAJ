import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Info, KeyRound, Mail, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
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
import { DEFAULT_SALARY_FREQUENCY, SALARY_FREQUENCIES, fmtGcc } from "@shared/gcc";
import { DEFAULT_DAILY_PLANTATION, monthlyFromDaily, yearlyFromDaily } from "@shared/plantation";
import { approvalScopeLabel } from "@shared/approval";
import { signInWithGoogle } from "../../../../src/lib/firebase.ts";

const HOURLY_OPTIONS = [7, 8, 9, 10];
const PLANTATION_OPTIONS = [0, 2, 4, 8];

export default function AdminSettings() {
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const summary = trpc.admin.summary.useQuery();
  const policy = trpc.approvals.policy.useQuery();
  const overview = trpc.wallet.overview.useQuery();
  const hasPwd = trpc.auth.hasPassword.useQuery();
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [recoveryForm, setRecoveryForm] = useState({ mobile: "", recoveryEmail: "" });
  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });

  const nominate = trpc.approvals.nominateApprover.useMutation({
    onSuccess: () => {
      setGateMsg("You are now the designated approver. Every administrative change is held for your approval.");
      setGateError(null);
      utils.approvals.policy.invalidate();
    },
    onError: (e) => setGateError(e.message),
  });

  const setScope = trpc.approvals.setApprovalScope.useMutation({
    onSuccess: (p) => {
      setGateMsg(
        p.scope === "all"
          ? "The gate now covers everything — administrative changes and consumer transfers, withdrawals and other account changes."
          : "The gate is back to administrative changes only. A consumer moving their own money is theirs again.",
      );
      setGateError(null);
      utils.approvals.policy.invalidate();
    },
    onError: (e) => setGateError(e.message),
  });

  const update = trpc.admin.updateSettings.useMutation({
    onSuccess: () => {
      utils.admin.summary.invalidate();
      utils.ref.settings.invalidate();
    },
  });
  const linkGoogle = trpc.auth.linkGoogleAccount.useMutation({
    onSuccess: (res) => {
      setGateMsg(`Administrator Gmail access linked (${res.linkedEmail}).`);
      setGateError(null);
    },
    onError: (e) => setGateError(e.message),
  });
  const updateRecovery = trpc.wallet.updateRecoveryOptions.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      setGateMsg("Administrator recovery mobile number and email saved.");
      setGateError(null);
    },
    onError: (e) => setGateError(e.message),
  });
  const changePasswordM = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      utils.auth.hasPassword.invalidate();
      setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setGateMsg("Administrator login password updated.");
      setGateError(null);
    },
    onError: (e) => setGateError(e.message),
  });

  const st = summary.data?.settings;

  const [form, setForm] = useState({
    hourlyRate: "7",
    dailyPlantation: String(DEFAULT_DAILY_PLANTATION),
    salaryFrequency: DEFAULT_SALARY_FREQUENCY as string,
    reservePercent: "51",
    coinUsd: "2.5",
    transferFee: "0.01",
    accountCap: "100000000",
    advanceMaxPercent: "20",
    advanceMaxMonths: "24",
    fundingHorizonYears: "500",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!st) return;
    setForm({
      hourlyRate: String(st.hourlyRate),
      dailyPlantation: String(st.dailyPlantation),
      salaryFrequency: st.salaryFrequency,
      reservePercent: String(st.reservePercent),
      coinUsd: String(st.coinUsd),
      transferFee: String(st.transferFee),
      accountCap: String(st.accountCap),
      advanceMaxPercent: String(st.advanceMaxPercent),
      advanceMaxMonths: String(st.advanceMaxMonths),
      fundingHorizonYears: String(st.fundingHorizonYears ?? 500),
    });
  }, [st]);

  const adminProfile = overview.data?.profile;
  useEffect(() => {
    if (!adminProfile) return;
    setRecoveryForm({
      mobile: adminProfile.mobile ?? "",
      recoveryEmail: adminProfile.recoveryEmail ?? adminProfile.email ?? "",
    });
  }, [adminProfile]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await update.mutateAsync({
        hourlyRate: Number(form.hourlyRate),
        dailyPlantation: Number(form.dailyPlantation),
        salaryFrequency: form.salaryFrequency as "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly",
        reservePercent: Number(form.reservePercent),
        coinUsd: Number(form.coinUsd),
        transferFee: Number(form.transferFee),
        accountCap: Number(form.accountCap),
        advanceMaxPercent: Number(form.advanceMaxPercent),
        advanceMaxMonths: Number(form.advanceMaxMonths),
        fundingHorizonYears: Number(form.fundingHorizonYears),
      });
      setMsg("Scheme settings saved. New accruals use these rates.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }

  if (summary.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading />
      </AppShell>
    );
  }

  const hourly = Number(form.hourlyRate) || 0;
  const plantation = Number(form.dailyPlantation) || 0;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Scheme settings"
          title="The rates behind every credit"
          description="Living support, plantation, salary frequency, the reserve, the transfer fee, the account cap and the advance rules."
        />

        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}

        {/* ── §7 — the approval gate ───────────────────────────────────────── */}
        <Panel>
          <PanelHeader
            title="Approval gate"
            subtitle="Nothing in the app changes without the Ex Site Quality Manager's permission. Every administrative change is held until they approve it."
            action={
              policy.data?.active ? (
                <Badge tone="mint">Active</Badge>
              ) : (
                <Badge tone="warn">Unconfigured</Badge>
              )
            }
          />
          <PanelBody className="space-y-4">
            {gateMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">
                <CheckCircle2 className="h-4 w-4" />
                {gateMsg}
              </div>
            )}
            {gateError && <ErrorNote>{gateError}</ErrorNote>}

            {!policy.data?.active ? (
              <>
                <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  <ShieldOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  No approver is designated, so administrative changes are not being held. The gate stays off
                  rather than locking the only administrator out of their own console.
                </p>
                <Button
                  onClick={() => user && nominate.mutate({ userId: user.id })}
                  disabled={nominate.isPending || !user}
                >
                  <ShieldCheck className="mr-1.5 h-4 w-4" />
                  {nominate.isPending ? "Designating…" : "I am the Ex Site Quality Manager"}
                </Button>
              </>
            ) : (
              <>
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Approver:{" "}
                  <span className="font-medium text-foreground">
                    {policy.data.approverName ?? policy.data.approverEmail ?? "—"}
                  </span>
                  {policy.data.isApprover
                    ? " — that is you, so your own changes run directly."
                    : " — your changes are held for them."}
                </p>

                <div className="rounded-lg border border-border bg-secondary/40 p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-foreground">How wide the gate is</p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                        {approvalScopeLabel(policy.data.scope)}
                      </p>
                    </div>
                    {policy.data.isApprover ? (
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant={policy.data.scope === "admin" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setScope.mutate({ scope: "admin" })}
                          disabled={setScope.isPending || policy.data.scope === "admin"}
                        >
                          Administrative only
                        </Button>
                        <Button
                          variant={policy.data.scope === "all" ? "default" : "outline"}
                          size="sm"
                          onClick={() => setScope.mutate({ scope: "all" })}
                          disabled={setScope.isPending || policy.data.scope === "all"}
                        >
                          Everything
                        </Button>
                      </div>
                    ) : (
                      <Badge tone="muted">Only the approver can change this</Badge>
                    )}
                  </div>
                  <p className="mt-2 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Widening to everything holds consumer transfers, withdrawals, advances, cross-border sends
                    and deposit claims too. It is enforced on the server by the same gate, so it is not a label —
                    and it can be narrowed back at any time.
                  </p>
                </div>
              </>
            )}
          </PanelBody>
        </Panel>

        <form onSubmit={onSubmit} className="space-y-4">
          <Panel>
            <PanelHeader
              title="Credit streams"
              subtitle="Living support accrues hourly; plantation accrues daily. Both are computed from elapsed time when a wallet is opened — and only for accounts you have activated on the Accounts page. A consumer may lower their own plantation rate, never raise it above the scheme rate you set here."
            />
            <PanelBody className="space-y-5">
              <div>
                <Label className="text-[12px]">Living support rate (GCC per hour)</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {HOURLY_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, hourlyRate: String(v) }))}
                      className={`rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                        Number(form.hourlyRate) === v
                          ? "border-mint/50 bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {v} GCC/hr
                    </button>
                  ))}
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.hourlyRate}
                    onChange={set("hourlyRate")}
                    className="h-9 w-[110px] text-[12.5px]"
                  />
                </div>
                <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                  At {fmtGcc(hourly, 0)} GCC/hour a wallet earns{" "}
                  <span className="num text-foreground">{fmtGcc(hourly * 8760, 0)}</span> GCC a year.
                </p>
              </div>

              <div>
                <Label className="text-[12px]">Plantation rate (GCC per day)</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PLANTATION_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, dailyPlantation: String(v) }))}
                      className={`rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                        Number(form.dailyPlantation) === v
                          ? "border-mint/50 bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {v} GCC/day
                    </button>
                  ))}
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.dailyPlantation}
                    onChange={set("dailyPlantation")}
                    className="h-9 w-[110px] text-[12.5px]"
                  />
                </div>
                <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                  {fmtGcc(plantation, 0)} GCC a day is{" "}
                  <span className="num text-foreground">{fmtGcc(monthlyFromDaily(plantation), 0)}</span> GCC a
                  month and{" "}
                  <span className="num text-foreground">{fmtGcc(yearlyFromDaily(plantation), 0)}</span> GCC a
                  year. Plantation accrues daily, in whole days.
                </p>
              </div>

              <div className="max-w-xs">
                <Label className="text-[12px]">Default salary frequency</Label>
                <select
                  value={form.salaryFrequency}
                  onChange={set("salaryFrequency")}
                  className="mt-1.5 h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                >
                  {SALARY_FREQUENCIES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Coin & reserve" subtitle="The exchange rate and the share of every coin held back." />
            <PanelBody className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[12px]">1 GCC in USD</Label>
                <Input type="number" step="0.0001" min="0.0001" value={form.coinUsd} onChange={set("coinUsd")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Reserve (%)</Label>
                <Input type="number" step="0.01" min="0" max="100" value={form.reservePercent} onChange={set("reservePercent")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Transfer fee (GCC)</Label>
                <Input type="number" step="0.01" min="0" value={form.transferFee} onChange={set("transferFee")} />
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Limits" subtitle="The account cap and the advance facility." />
            <PanelBody className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[12px]">Account cap (GCC)</Label>
                <Input type="number" min="1" value={form.accountCap} onChange={set("accountCap")} />
                <p className="text-[11px] text-muted-foreground">Balances above this are deducted to the admin account.</p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Advance limit (% of balance)</Label>
                <Input type="number" step="0.01" min="0" max="100" value={form.advanceMaxPercent} onChange={set("advanceMaxPercent")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[12px]">Advance term (months)</Label>
                <Input type="number" min="1" max="120" value={form.advanceMaxMonths} onChange={set("advanceMaxMonths")} />
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Funding horizon"
              subtitle="How many years of the scheme's recurring streams the built-in bank account is funded for. The same figure is set on the current-account page; both write the one policy value."
            />
            <PanelBody className="space-y-3">
              <div className="max-w-xs space-y-1.5">
                <Label className="text-[12px]">Funding horizon (years)</Label>
                <Input
                  type="number"
                  min="1"
                  max="10000"
                  step="1"
                  value={form.fundingHorizonYears}
                  onChange={set("fundingHorizonYears")}
                />
              </div>
              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                The horizon multiplies the recurring streams (living support, plantation) only. The
                emergency and award funds are ceilings held once, so the horizon does not touch them.
                Changing it changes the funding plan — and therefore the shortfall — immediately.
              </p>
            </PanelBody>
          </Panel>

          <div className="flex items-center justify-between gap-3">
            <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Changing a rate affects future accruals only. Coins already credited stay on the ledger.
            </p>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </form>

        <Panel>
          <PanelHeader
            title="Administrator recovery & credentials"
            subtitle="Keep your mobile number, recovery email, password, and Gmail sign-in connected."
            action={
              adminProfile?.mobile && adminProfile?.recoveryEmail ? (
                <Badge tone="mint">Recovery connected</Badge>
              ) : (
                <Badge tone="warn">Recovery incomplete</Badge>
              )
            }
          />
          <PanelBody className="grid gap-6 md:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setGateError(null);
                updateRecovery.mutate({
                  mobile: recoveryForm.mobile,
                  recoveryEmail: recoveryForm.recoveryEmail,
                });
              }}
              className="space-y-3"
            >
              <p className="text-[12.5px] font-semibold text-foreground">Mobile & email recovery</p>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-[12px]">
                  <Smartphone className="h-3.5 w-3.5 text-gold-soft" />
                  Connected mobile number
                </Label>
                <Input
                  value={recoveryForm.mobile}
                  onChange={(e) => setRecoveryForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="+91 98765 43210"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-[12px]">
                  <Mail className="h-3.5 w-3.5 text-gold-soft" />
                  Connected recovery email
                </Label>
                <Input
                  type="email"
                  value={recoveryForm.recoveryEmail}
                  onChange={(e) => setRecoveryForm((f) => ({ ...f, recoveryEmail: e.target.value }))}
                  placeholder={user?.email ?? "admin@example.com"}
                  required
                />
              </div>
              <Button type="submit" variant="outline" disabled={updateRecovery.isPending}>
                {updateRecovery.isPending ? "Saving recovery options…" : "Save recovery options"}
              </Button>
            </form>

            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setGateError(null);
                  if (pwdForm.newPassword.length < 8) {
                    setGateError("New password must be at least 8 characters.");
                    return;
                  }
                  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
                    setGateError("New password and confirmation do not match.");
                    return;
                  }
                  changePasswordM.mutate({
                    currentPassword: hasPwd.data?.hasPassword ? pwdForm.currentPassword : undefined,
                    newPassword: pwdForm.newPassword,
                  });
                }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-foreground">Login password</p>
                  <Badge tone={hasPwd.data?.hasPassword ? "mint" : "muted"}>
                    {hasPwd.data?.hasPassword ? "Password set" : "Gmail only"}
                  </Badge>
                </div>
                {hasPwd.data?.hasPassword && (
                  <div className="space-y-1">
                    <Label className="text-[12px]">Current password</Label>
                    <Input
                      type="password"
                      value={pwdForm.currentPassword}
                      onChange={(e) => setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))}
                      required
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <Label className="text-[12px]">
                    {hasPwd.data?.hasPassword ? "New password" : "Set login password"}
                  </Label>
                  <Input
                    type="password"
                    minLength={8}
                    value={pwdForm.newPassword}
                    onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                    placeholder="At least 8 characters"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[12px]">Confirm password</Label>
                  <Input
                    type="password"
                    minLength={8}
                    value={pwdForm.confirmPassword}
                    onChange={(e) => setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    placeholder="Repeat password"
                    required
                  />
                </div>
                <Button type="submit" disabled={changePasswordM.isPending}>
                  <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                  {changePasswordM.isPending
                    ? "Saving password…"
                    : hasPwd.data?.hasPassword
                      ? "Update password"
                      : "Set login password"}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <p className="text-[12px] text-muted-foreground">
                  Signed in as <span className="font-medium text-foreground">{user?.email}</span>
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={linkGoogle.isPending}
                  onClick={async () => {
                    setGateError(null);
                    try {
                      const cred = await signInWithGoogle();
                      const idToken = await cred.user.getIdToken();
                      await linkGoogle.mutateAsync({ idToken });
                    } catch (err) {
                      setGateError(err instanceof Error ? err.message : "Could not link Gmail account");
                    }
                  }}
                >
                  {linkGoogle.isPending ? "Linking Gmail…" : "Link Google (Gmail) sign-in"}
                </Button>
              </div>
            </div>
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
