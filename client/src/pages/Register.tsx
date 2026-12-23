import { useState, type FormEvent } from "react";
import { Link, Redirect, useSearch } from "wouter";
import { useAuth } from "@/_core/useAuth";
import { trpc } from "@/_core/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Coin } from "@/components/gcc/Coin";
import { LanguagePicker } from "@/components/gcc/LanguagePicker";
import { ErrorNote, Panel } from "@/components/gcc/ui";
import { RegistrationSummary } from "@/components/gcc/RegistrationSummary";
import { PhotoPicker, usePhotoUpload } from "@/components/gcc/PhotoUpload";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import { COUNTRIES, LANGUAGES, languageLabel, stateCode, statesFor } from "@shared/gcc";
import { REGISTRATION_BLOOD_GROUPS, missingRegistrationFields } from "@shared/registration";
import { signInWithGoogle } from "../../../src/lib/firebase.ts";

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

export default function Register() {
  const { signup, user } = useAuth();
  const utils = trpc.useUtils();

  const search = useSearch();
  const refCode = (new URLSearchParams(search).get("ref") ?? "").trim().toUpperCase();
  const signupM = trpc.auth.signup.useMutation();
  const loginWithFirebase = trpc.auth.loginWithFirebase.useMutation();
  const [referralNote, setReferralNote] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    gender: "",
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
    nomineeName: "",
    nomineeRelation: "",
    nomineeContact: "",
    language: "en",
  });
  // Held as a File, not a key: the upload procedures need a session, and there is
  // no session until the account has been created a few lines below.
  const [photo, setPhoto] = useState<File | null>(null);
  const uploadPhoto = usePhotoUpload();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when a submit is refused for outstanding fields, so the summary at the
  // top of the form is highlighted and scrolled into view.
  const [showMissing, setShowMissing] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const completeRegistration = trpc.wallet.completeRegistration.useMutation();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    // A short record does NOT block the account. The account is opened either
    // way and stays pending until the administrator activates it, so a submit
    // with fields outstanding is allowed — the summary at the top of the form
    // already lists what is left, and it is highlighted so the consumer knows
    // what to come back and fill.
    const missing = missingRegistrationFields({ ...form, photoKey: photo ? "pending" : "" });
    setShowMissing(missing.length > 0);
    setBusy(true);
    try {
      // §6.10 — sign up through the procedure directly when a referral code is
      // present, so the code travels with the account creation. Without a code
      // the shared `signup` helper is used, which is the same call underneath.
      if (refCode) {
        const created = await signupM.mutateAsync({
          email: form.email,
          password: form.password,
          name: form.fullName,
          ref: refCode,
        });
        await utils.auth.me.invalidate();
        const r = (created as { referral?: { recorded: boolean; status?: string; reason?: string } }).referral;
        if (r?.recorded) {
          setReferralNote(
            r.status === "paid"
              ? "Your referrer has been credited the appreciation."
              : "Your referrer's appreciation is recorded and will be paid shortly.",
          );
        } else if (r && !r.recorded) {
          setReferralNote(
            r.reason === "self"
              ? "That is your own code, so no appreciation was counted."
              : r.reason === "already-claimed"
                ? "That code has already been used for this account."
                : "That referral code was not recognised, so no appreciation was counted.",
          );
        }
      } else {
        await signup(form.email, form.password, form.fullName);
      }
      // The account exists and the session is set — now write the §1.2 record.
      //
      // The photograph is uploaded FIRST, and only now, because the upload
      // procedures are owner-scoped and there is no owner until the account
      // exists. If the upload fails the registration still completes: a member
      // without a photograph can be issued a card (it prints a dash), whereas a
      // member whose whole registration was thrown away for a failed image is
      // simply locked out.
      let photoKey: string | undefined;
      if (photo) {
        try {
          photoKey = await uploadPhoto(photo);
        } catch {
          setReferralNote(
            "Your account is open, but the photograph did not upload. You can add it in Settings, or the administrator can attach it when issuing the card.",
          );
        }
      }
      await completeRegistration.mutateAsync({
        fullName: form.fullName.trim(),
        gender: (form.gender || undefined) as "male" | "female" | "other" | undefined,
        age: form.age ? Number(form.age) : null,
        bloodGroup: form.bloodGroup || undefined,
        photoKey,
        occupation: form.occupation.trim(),
        mobile: form.mobile.trim(),
        recoveryEmail: form.recoveryEmail.trim() || undefined,
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        countryCode: form.countryCode,
        pinCode: form.pinCode.trim(),
        nomineeName: form.nomineeName.trim(),
        nomineeRelation: form.nomineeRelation.trim(),
        nomineeContact: form.nomineeContact.trim(),
        language: form.language,
      });
      await utils.auth.me.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  if (user) return <Redirect to={user.role === "admin" ? "/admin" : "/wallet"} />;

  return (
    <div className="min-h-screen bg-background">
      <div className="fixed right-4 top-4 z-10">
        <LanguagePicker compact />
      </div>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          <Coin size={32} />
          <div>
            <p className="text-[13px] font-bold leading-tight">Global Consumer Coin</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Consumer registration</p>
          </div>
        </Link>

        <Panel className="overflow-hidden">
          <div className="border-b border-border px-6 py-5">
            <h1 className="text-[22px] font-bold tracking-tight">Create your wallet</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Your wallet ID is issued on first sign-in, in the form{" "}
              <span className="num text-foreground">GCC-CC-SS-00000-00000</span>.
            </p>
          </div>

          {/* noValidate: the summary above is the single place that says what is
              missing. Without it the browser stops at the first empty input with
              its own tooltip, which is the behaviour this replaced. */}
          <form onSubmit={onSubmit} noValidate className="space-y-6 px-6 py-6">
            {/* §6.10 — the referral this signup carries, said plainly. A code
                that was not recognised is stated as not counted, so the new
                consumer is never told an appreciation was recorded when it was
                not. */}
            {refCode && (
              <div className="rounded-lg border border-mint/30 bg-mint/10 px-3 py-2.5 text-[12px] leading-relaxed text-mint">
                <p className="font-medium">You were invited with code {refCode}</p>
                <p className="mt-0.5 text-mint/80">
                  {referralNote ??
                    "Your referrer earns the appreciation once your account is open. It is paid to them, not to you."}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-3">
              <div>
                <p className="text-[13px] font-medium text-foreground">Quick access with Gmail</p>
                <p className="text-[11.5px] text-muted-foreground">
                  Open or access your GCC wallet directly using your Google account without a separate password.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setError(null);
                  setBusy(true);
                  try {
                    const cred = await signInWithGoogle();
                    const idToken = await cred.user.getIdToken();
                    await loginWithFirebase.mutateAsync({
                      idToken,
                      ref: refCode || undefined,
                    });
                    let photoKey: string | undefined;
                    if (photo) {
                      try {
                        photoKey = await uploadPhoto(photo);
                      } catch {
                        // non-fatal
                      }
                    }
                    if (
                      form.fullName.trim() ||
                      form.mobile.trim() ||
                      form.recoveryEmail.trim() ||
                      form.address.trim() ||
                      form.nomineeName.trim() ||
                      photoKey
                    ) {
                      await completeRegistration.mutateAsync({
                        fullName: form.fullName.trim() || (cred.user.displayName ?? "GCC Member"),
                        gender: (form.gender || undefined) as "male" | "female" | "other" | undefined,
                        age: form.age ? Number(form.age) : null,
                        bloodGroup: form.bloodGroup || undefined,
                        photoKey,
                        occupation: form.occupation.trim(),
                        mobile: form.mobile.trim(),
                        recoveryEmail: form.recoveryEmail.trim() || undefined,
                        address: form.address.trim(),
                        city: form.city.trim(),
                        state: form.state.trim(),
                        countryCode: form.countryCode,
                        pinCode: form.pinCode.trim(),
                        nomineeName: form.nomineeName.trim(),
                        nomineeRelation: form.nomineeRelation.trim(),
                        nomineeContact: form.nomineeContact.trim(),
                        language: form.language,
                      });
                    }
                    await utils.auth.me.invalidate();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Google registration failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Continue with Google (Gmail)
              </Button>
            </div>

            <RegistrationSummary values={{ ...form, photoKey: photo ? "pending" : "" }} attention={showMissing} />

            <fieldset className="space-y-4">
              <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                Identity
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" required>
                  <Input value={form.fullName} onChange={set("fullName")} required placeholder="Neeraj Verma" />
                </Field>
                <Field label="Email" required>
                  <Input type="email" value={form.email} onChange={set("email")} required placeholder="you@example.com" />
                </Field>
                <Field label="Password" required hint="At least 8 characters.">
                  <Input
                    type="password"
                    value={form.password}
                    onChange={set("password")}
                    minLength={8}
                    required
                    placeholder="••••••••"
                  />
                </Field>
                <Field label="Gender" required>
                  <select
                    value={form.gender}
                    onChange={set("gender")}
                    required
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    <option value="" disabled>
                      Select your gender
                    </option>
                    {GENDERS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Age" required>
                  <Input type="number" min={1} max={120} value={form.age} onChange={set("age")} required placeholder="34" />
                </Field>
                <Field label="Blood group" required hint="Printed on your photo ID card.">
                  <select
                    value={form.bloodGroup}
                    onChange={set("bloodGroup")}
                    required
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    <option value="" disabled>
                      Select your blood group
                    </option>
                    {REGISTRATION_BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Occupation" required>
                  <Input value={form.occupation} onChange={set("occupation")} required placeholder="Site quality manager" />
                </Field>
                <Field
                  label="Mobile"
                  required
                  hint="Connected to your account for password recovery and verification."
                >
                  <Input value={form.mobile} onChange={set("mobile")} required placeholder="+91 98765 43210" />
                </Field>
                <Field
                  label="Recovery email"
                  hint="Optional — defaults to your login email if left blank."
                >
                  <Input
                    type="email"
                    value={form.recoveryEmail}
                    onChange={set("recoveryEmail")}
                    placeholder="recovery@example.com"
                  />
                </Field>
                <Field label="Preferred language" required>
                  <select
                    value={form.language}
                    onChange={set("language")}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {languageLabel(l)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t border-border pt-5">
              <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                Photograph
              </legend>
              <PhotoPicker file={photo} onPick={setPhoto} disabled={busy} />
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Required — it is printed on your photo ID card. JPEG, PNG or WebP, up to 5 MB.
              </p>
            </fieldset>

            <fieldset className="space-y-4 border-t border-border pt-5">
              <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                Address
              </legend>
              <Field label="Address" required>
                <Input value={form.address} onChange={set("address")} required placeholder="Street, building, area" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Country" required>
                  <select
                    value={form.countryCode}
                    onChange={set("countryCode")}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="State / province"
                  required
                  hint={
                    <>
                      Account number uses{" "}
                      <span className="num font-semibold text-foreground">{stateCode(form.state)}</span>
                      {" "}for this state.
                    </>
                  }
                >
                  {statesFor(form.countryCode).length > 0 ? (
                    <select
                      value={statesFor(form.countryCode).includes(form.state) ? form.state : ""}
                      onChange={set("state")}
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                      required
                    >
                      <option value="" disabled>
                        Select your state
                      </option>
                      {statesFor(form.countryCode).map((s) => (
                        <option key={s} value={s}>
                          {s} — {stateCode(s)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input value={form.state} onChange={set("state")} required placeholder="Bihar" />
                  )}
                </Field>
                <Field label="City" required>
                  <Input value={form.city} onChange={set("city")} required placeholder="Patna" />
                </Field>
                <Field label="PIN / postal code" required>
                  <Input value={form.pinCode} onChange={set("pinCode")} required placeholder="800001" />
                </Field>
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t border-border pt-5">
              <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-mint/80">
                Nominee
              </legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Nominee name" required>
                  <Input value={form.nomineeName} onChange={set("nomineeName")} required placeholder="Full name" />
                </Field>
                <Field label="Relation" required>
                  <Input value={form.nomineeRelation} onChange={set("nomineeRelation")} required placeholder="Spouse" />
                </Field>
                <Field label="Contact" required>
                  <Input value={form.nomineeContact} onChange={set("nomineeContact")} required placeholder="Phone or email" />
                </Field>
              </div>
            </fieldset>

            {error && <ErrorNote>{error}</ErrorNote>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <p className="text-[12px] text-muted-foreground">
                Already registered?{" "}
                <Link href="/login" className="text-mint underline underline-offset-2">
                  Log in
                </Link>
                <span className="mt-1 block leading-relaxed">
                  Need help? <OfficialEmailLink role="support" subject="Global Consumer Coin — registration help" />
                </span>
              </p>
              <Button type="submit" disabled={busy} size="lg">
                {busy ? "Opening account…" : "Open account"}
              </Button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  required,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  hint?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[12px] font-medium text-foreground/90">
        {label}
        {required && <span className="ml-0.5 text-mint">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
