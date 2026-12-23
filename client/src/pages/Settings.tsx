import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, KeyRound, LogOut, Mail, ShieldCheck, Smartphone, UserRound, UserX } from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/_core/trpc";
import { useAuth } from "@/_core/useAuth";
import { useI18n } from "@/_core/i18n";
import { AppShell } from "@/components/gcc/AppShell";
import { LanguagePicker } from "@/components/gcc/LanguagePicker";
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
import { COUNTRIES } from "@shared/gcc";
import { consumerRateProblem, monthlyFromDaily, yearlyFromDaily } from "@shared/plantation";
import { CryptoAddresses } from "@/components/gcc/CryptoAddresses";
import { PhotoUpload } from "@/components/gcc/PhotoUpload";
import { REGISTRATION_BLOOD_GROUPS } from "@shared/registration";
import { signInWithGoogle } from "../../../src/lib/firebase.ts";

export default function Settings() {
  const { user, logout } = useAuth();
  const { lang } = useI18n();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const overview = trpc.wallet.overview.useQuery();
  const hasPwd = trpc.auth.hasPassword.useQuery();
  const updateProfile = trpc.wallet.updateProfile.useMutation({
    onSuccess: () => utils.wallet.overview.invalidate(),
  });
  const updateRecovery = trpc.wallet.updateRecoveryOptions.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      setMsg("Recovery mobile number and email updated.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });
  const changePasswordM = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      utils.auth.hasPassword.invalidate();
      setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setMsg("Login password saved. You can sign in using your email and password anytime.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });
  const updateNominee = trpc.wallet.updateNominee.useMutation({
    onSuccess: () => utils.wallet.overview.invalidate(),
  });
  const resign = trpc.wallet.resign.useMutation({
    onSuccess: () => utils.wallet.overview.invalidate(),
  });
  const signOutAll = trpc.auth.signOutAllSessions.useMutation({
    onSuccess: () => {
      setMsg("Every other device has been signed out. This one stays signed in.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });
  const setRate = trpc.wallet.setPlantationRate.useMutation({
    onSuccess: () => {
      utils.wallet.overview.invalidate();
      setMsg("Plantation rate saved.");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });
  const linkGoogle = trpc.auth.linkGoogleAccount.useMutation({
    onSuccess: (res) => {
      setMsg(`Gmail access linked (${res.linkedEmail}). You can now sign in with Google.`);
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const p = overview.data?.profile;

  const [form, setForm] = useState({
    fullName: "",
    gender: "other",
    age: "",
    bloodGroup: "",
    occupation: "",
    mobile: "",
    recoveryEmail: "",
    address: "",
    city: "",
    state: "",
    countryCode: "IN",
    pinCode: "",
  });
  const [recoveryForm, setRecoveryForm] = useState({
    mobile: "",
    recoveryEmail: "",
  });
  const [pwdForm, setPwdForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  // A key chosen in this session, or null. Null means "leave the photograph on
  // file alone" — the same value also means "nothing chosen yet", which is why
  // `existingUrl` is what tells the two apart on screen.
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  // True once the member clears the photograph on file. Distinct from `photoKey`
  // being null, which only means "nothing new chosen".
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [nominee, setNominee] = useState({ nomineeName: "", nomineeRelation: "", nomineeContact: "" });
  const [rateInput, setRateInput] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;
    setForm({
      fullName: p.fullName ?? "",
      gender: p.gender ?? "other",
      age: p.age != null ? String(p.age) : "",
      bloodGroup: p.bloodGroup ?? "",
      occupation: p.occupation ?? "",
      mobile: p.mobile ?? "",
      recoveryEmail: p.recoveryEmail ?? p.email ?? "",
      address: p.address ?? "",
      city: p.city ?? "",
      state: p.state ?? "",
      countryCode: p.countryCode ?? "IN",
      pinCode: p.pinCode ?? "",
    });
    setRecoveryForm({
      mobile: p.mobile ?? "",
      recoveryEmail: p.recoveryEmail ?? p.email ?? "",
    });
    setNominee({
      nomineeName: p.nomineeName ?? "",
      nomineeRelation: p.nomineeRelation ?? "",
      nomineeContact: p.nomineeContact ?? "",
    });
  }, [p]);

  const pl = overview.data?.plantation;
  useEffect(() => {
    if (!pl) return;
    setRateInput(String(pl.overrideDaily ?? pl.schemeDaily));
  }, [pl?.overrideDaily, pl?.schemeDaily]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await updateProfile.mutateAsync({
        fullName: form.fullName,
        gender: form.gender as "male" | "female" | "other",
        age: form.age ? Number(form.age) : null,
        // An empty selection clears the stored blood group rather than leaving the
        // old one in place — a member correcting a mistaken entry needs a way to
        // take it back off the card.
        bloodGroup: form.bloodGroup || null,
        // Only a NEW upload is sent. Sending the existing key again would re-stamp
        // `photoUpdatedAt` and restart the five-year clock on a picture that has
        // not changed, so a lapsed photograph would look current forever.
        ...(photoKey ? { photoKey } : {}),
        ...(!photoKey && photoRemoved ? { removePhoto: true } : {}),
        occupation: form.occupation || null,
        mobile: form.mobile || null,
        recoveryEmail: form.recoveryEmail || null,
        address: form.address || null,
        city: form.city || null,
        state: form.state || null,
        countryCode: form.countryCode,
        pinCode: form.pinCode || null,
        language: lang,
      });
      setMsg("Profile saved.");
      // The upload (or removal) is now the stored state, so the local selection is
      // cleared and the preview follows the refreshed record.
      setPhotoKey(null);
      setPhotoRemoved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }

  async function saveRecovery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    await updateRecovery.mutateAsync({
      mobile: recoveryForm.mobile,
      recoveryEmail: recoveryForm.recoveryEmail,
    });
  }

  async function savePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    if (pwdForm.newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    await changePasswordM.mutateAsync({
      currentPassword: hasPwd.data?.hasPassword ? pwdForm.currentPassword : undefined,
      newPassword: pwdForm.newPassword,
    });
  }

  async function saveNominee(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await updateNominee.mutateAsync(nominee);
      setMsg("Nominee updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the nominee");
    }
  }

  async function saveRate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const value = Number(rateInput);
    const scheme = pl?.schemeDaily ?? 0;
    const problem = consumerRateProblem(value, scheme);
    if (problem) {
      setError(problem.message);
      return;
    }
    try {
      // Saving the scheme rate itself clears the override, so the account simply
      // follows the scheme again rather than pinning today's number.
      await setRate.mutateAsync({ daily: value === scheme ? null : value });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the rate");
    }
  }

  async function submitResignation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await resign.mutateAsync({ reason });
      setReason("");
      setMsg("Resignation submitted for review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit the resignation");
    }
  }

  if (overview.isLoading) {
    return (
      <AppShell>
        <Loading />
      </AppShell>
    );
  }

  const pending = overview.data?.pendingResignation;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="Settings"
          title={p?.fullName?.trim() || "Your details"}
          description="Update your registration record, your nominee, and your password. A resignation request is reviewed by the administrator."
        />

        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-mint/30 bg-mint/10 px-3.5 py-2.5 text-[12.5px] text-mint">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel>
            <PanelHeader title="Profile" subtitle="These fields are your registration record." />
            <form onSubmit={saveProfile} className="space-y-4 px-5 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Full name</Label>
                  <Input value={form.fullName} onChange={set("fullName")} required />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Email</Label>
                  <Input value={user?.email ?? ""} disabled />
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                    This is your login. It cannot be changed here.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Gender</Label>
                  <select
                    value={form.gender}
                    onChange={set("gender")}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Age</Label>
                  <Input type="number" min={0} max={120} value={form.age} onChange={set("age")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Blood group</Label>
                  <select
                    value={form.bloodGroup}
                    onChange={set("bloodGroup")}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                  >
                    <option value="">Not stated</option>
                    {REGISTRATION_BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    Printed on your photo ID card.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Occupation</Label>
                  <Input value={form.occupation} onChange={set("occupation")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Mobile</Label>
                  <Input value={form.mobile} onChange={set("mobile")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Recovery email</Label>
                  <Input
                    type="email"
                    value={form.recoveryEmail}
                    onChange={set("recoveryEmail")}
                    placeholder={user?.email ?? "recovery@example.com"}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px]">Address</Label>
                <Input value={form.address} onChange={set("address")} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Country</Label>
                  <select
                    value={form.countryCode}
                    onChange={set("countryCode")}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px]"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">State / province</Label>
                  <Input value={form.state} onChange={set("state")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">City</Label>
                  <Input value={form.city} onChange={set("city")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">PIN / postal code</Label>
                  <Input value={form.pinCode} onChange={set("pinCode")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Language</Label>
                  <LanguagePicker className="w-full" />
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    Every feature of the app is shown in this language.
                  </p>
                </div>
              </div>

              <fieldset className="space-y-3 border-t border-border pt-4">
                <legend className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                  Photograph
                </legend>
                <PhotoUpload
                  value={photoKey}
                  onChange={(key) => {
                    setPhotoKey(key);
                    if (key) setPhotoRemoved(false);
                    else if (p?.photoKey) setPhotoRemoved(true);
                  }}
                  existingUrl={!photoRemoved && p?.photoKey ? `/app-storage/${p.photoKey}` : null}
                  existingKey={!photoRemoved ? (p?.photoKey ?? null) : null}
                  disabled={updateProfile.isPending}
                  hint={
                    p?.photoUpdatedAt
                      ? "Printed on your photo ID card and good for five years from when it was uploaded. Replace it to start a new five-year term."
                      : "Printed on your photo ID card and good for five years. A photograph is required before a card can be issued, so add one here."
                  }
                />
                {p?.photoUpdatedAt && (
                  <p className="text-[11.5px] text-muted-foreground">
                    Photograph on file since {new Date(p.photoUpdatedAt).toLocaleDateString()} — save the
                    profile to keep it, or upload a new one above.
                  </p>
                )}
              </fieldset>

              <Button type="submit" disabled={updateProfile.isPending}>
                {updateProfile.isPending ? "Saving…" : "Save profile"}
              </Button>
            </form>
          </Panel>

          <div className="space-y-4">
            <Panel>
              <PanelHeader title="Nominee" subtitle="Who the balance is released to." />
              <form onSubmit={saveNominee} className="space-y-3 px-5 py-4">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Nominee name</Label>
                  <Input
                    value={nominee.nomineeName}
                    onChange={(e) => setNominee((n) => ({ ...n, nomineeName: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Relation</Label>
                  <Input
                    value={nominee.nomineeRelation}
                    onChange={(e) => setNominee((n) => ({ ...n, nomineeRelation: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Contact</Label>
                  <Input
                    value={nominee.nomineeContact}
                    onChange={(e) => setNominee((n) => ({ ...n, nomineeContact: e.target.value }))}
                    required
                  />
                </div>
                <Button type="submit" variant="outline" className="w-full" disabled={updateNominee.isPending}>
                  {updateNominee.isPending ? "Saving…" : "Save nominee"}
                </Button>
              </form>
            </Panel>

            <Panel>
              <PanelHeader
                title="Plantation rate"
                subtitle="Your own rate, in GCC per day. You can lower it or set it to zero; only the administrator can raise it above the scheme rate."
              />
              <form onSubmit={saveRate} className="space-y-3 px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-medium">Your rate</p>
                    <p className="text-[11.5px] text-muted-foreground">
                      {pl ? `${pl.effectiveDaily} GCC/day · ${monthlyFromDaily(pl.effectiveDaily)} GCC/month` : "—"}
                    </p>
                  </div>
                  {pl?.overrideDaily !== null && pl?.overrideDaily !== undefined && (
                    <Badge tone="mint">your own rate</Badge>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">GCC per day</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max={pl?.schemeDaily ?? undefined}
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                  />
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    The scheme rate is {pl?.schemeDaily ?? 0} GCC a day. Setting your rate to the scheme rate
                    clears your own override. At {pl?.effectiveDaily ?? 0} GCC a day you earn{" "}
                    {yearlyFromDaily(pl?.effectiveDaily ?? 0)} GCC a year.
                  </p>
                </div>
                <Button type="submit" variant="outline" className="w-full" disabled={setRate.isPending}>
                  {setRate.isPending ? "Saving…" : "Save plantation rate"}
                </Button>
              </form>
            </Panel>

            <Panel>
              <PanelHeader
                title="Recovery options"
                subtitle="Connect both your mobile number and recovery email for account recovery."
                action={
                  p?.mobile && p?.recoveryEmail ? (
                    <Badge tone="mint">Connected</Badge>
                  ) : (
                    <Badge tone="warn">Incomplete</Badge>
                  )
                }
              />
              <form onSubmit={saveRecovery} className="space-y-3 px-5 py-4">
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 text-[12px]">
                    <Smartphone className="h-3.5 w-3.5 text-mint" />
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
                    <Mail className="h-3.5 w-3.5 text-mint" />
                    Connected recovery email
                  </Label>
                  <Input
                    type="email"
                    value={recoveryForm.recoveryEmail}
                    onChange={(e) => setRecoveryForm((f) => ({ ...f, recoveryEmail: e.target.value }))}
                    placeholder={user?.email ?? "recovery@example.com"}
                    required
                  />
                </div>
                <Button type="submit" variant="outline" className="w-full" disabled={updateRecovery.isPending}>
                  {updateRecovery.isPending ? "Saving recovery options…" : "Save recovery options"}
                </Button>
              </form>
            </Panel>

            <Panel>
              <PanelHeader
                title="Password & Gmail access"
                subtitle={
                  hasPwd.data?.hasPassword
                    ? "Sign in with your email and password or with Gmail."
                    : "Set a password so this account opens with email and password as well as Gmail."
                }
                action={
                  <Badge tone={hasPwd.data?.hasPassword ? "mint" : "muted"}>
                    {hasPwd.data?.hasPassword ? "Password set" : "Gmail only"}
                  </Badge>
                }
              />
              <PanelBody className="space-y-3">
                <form onSubmit={savePassword} className="space-y-2.5">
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
                  <Button type="submit" className="w-full" disabled={changePasswordM.isPending}>
                    <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                    {changePasswordM.isPending
                      ? "Saving password…"
                      : hasPwd.data?.hasPassword
                        ? "Update login password"
                        : "Set login password"}
                  </Button>
                </form>

                <div className="space-y-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={linkGoogle.isPending}
                    onClick={async () => {
                      setError(null);
                      try {
                        const cred = await signInWithGoogle();
                        const idToken = await cred.user.getIdToken();
                        await linkGoogle.mutateAsync({ idToken });
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not link Gmail account");
                      }
                    }}
                  >
                    {linkGoogle.isPending ? "Linking Gmail…" : "Link Google (Gmail) sign-in"}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={async () => {
                      await logout();
                      navigate("/login");
                    }}
                  >
                    <LogOut className="mr-1.5 h-3.5 w-3.5" />
                    Sign out and re-authenticate
                  </Button>
                </div>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader
                title="Sessions"
                subtitle="Sign out of every device at once."
              />
              <PanelBody className="space-y-3">
                <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
                  If you have signed in on a device you no longer have, or think someone else has your
                  password, this ends every session except this one. Every other device is signed out
                  immediately and must sign in again.
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={signOutAll.isPending}
                  onClick={() => signOutAll.mutate()}
                >
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                  {signOutAll.isPending ? "Signing out other devices…" : "Sign out all other sessions"}
                </Button>
              </PanelBody>
            </Panel>

            <CryptoAddresses />

            <Panel>
              <PanelHeader title="Resignation" subtitle="50% of your balance becomes pension if accepted." />
              <div className="space-y-3 px-5 py-4">
                {pending ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[12px] text-amber-200">
                    <UserX className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p>Your resignation is under review. The administrator will accept or remove it.</p>
                  </div>
                ) : (
                  <form onSubmit={submitResignation} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Reason</Label>
                      <Input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Why are you resigning?"
                        maxLength={500}
                        required
                      />
                    </div>
                    <Button type="submit" variant="outline" className="w-full" disabled={resign.isPending}>
                      {resign.isPending ? "Submitting…" : "Request resignation"}
                    </Button>
                  </form>
                )}
                <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  On acceptance, half of your current balance moves to a pension balance and the wallet
                  stops accruing living support.
                </p>
              </div>
            </Panel>
          </div>
        </div>

        <Panel>
          <PanelBody className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Wallet ID</p>
              <p className="num mt-1 text-[14px] font-semibold">{overview.data?.wallet?.walletId ?? "—"}</p>
            </div>
            <Badge tone={overview.data?.wallet?.status === "active" ? "mint" : "warn"}>
              {overview.data?.wallet?.status ?? "—"}
            </Badge>
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
