import { useState, type FormEvent } from "react";
import { Link, Redirect } from "wouter";
import { ShieldCheck } from "lucide-react";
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
import { COUNTRIES, LANGUAGES, languageLabel } from "@shared/gcc";
import { REGISTRATION_BLOOD_GROUPS, missingRegistrationFields } from "@shared/registration";
import { signInWithGoogle } from "../../../src/lib/firebase.ts";

/**
 * §1.8 section three — administrator registration. The platform has a single
 * administrator (§4.8), so this form closes once one exists.
 */
export default function AdminRegister() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const exists = trpc.auth.adminExists.useQuery();
  const registerAdmin = trpc.auth.registerAdmin.useMutation();
  const registerAdminWithFirebase = trpc.auth.registerAdminWithFirebase.useMutation();
  const completeRegistration = trpc.wallet.completeRegistration.useMutation();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    gender: "",
    age: "",
    bloodGroup: "",
    occupation: "Ex Site Quality Manager",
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
  // Held as a File: the upload procedures are owner-scoped, and the administrator
  // has no owner row until `registerAdmin` has run.
  const [photo, setPhoto] = useState<File | null>(null);
  const uploadPhoto = usePhotoUpload();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set when a submit is refused for outstanding fields, so the summary at the
  // top of the form is highlighted and scrolled into view.
  const [showMissing, setShowMissing] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    // A short record does not block the account: it is opened either way and
    // stays pending until the administrator activates it. The summary at the
    // top of the form lists what is left and is highlighted on submit.
    const missing = missingRegistrationFields({ ...form, photoKey: photo ? "pending" : "" });
    setShowMissing(missing.length > 0);
    setBusy(true);
    try {
      await registerAdmin.mutateAsync({ email: form.email, password: form.password, name: form.fullName });
      // Uploaded only now: the procedure is owner-scoped and the administrator's
      // row does not exist until the line above has run. A failed upload does not
      // throw the registration away — the photograph can be added in Settings.
      let photoKey: string | undefined;
      if (photo) {
        try {
          photoKey = await uploadPhoto(photo);
        } catch {
          setError("The account was created but the photograph did not upload — you can add it in Settings.");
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

  if (user?.role === "admin") return <Redirect to="/admin" />;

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
            <p className="text-[10px] uppercase tracking-[0.16em] text-gold-soft">Administrator registration</p>
          </div>
        </Link>

        <Panel className="overflow-hidden">
          <div className="border-b border-border px-6 py-5">
            <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-tight">
              <ShieldCheck className="h-5 w-5 text-gold-soft" />
              Register the administrator
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              One administrator holds the console — the Ex Site Quality Manager. Once registered,
              this form closes and the console is reached by log in only.
            </p>
          </div>

          {exists.data?.exists ? (
            <div className="space-y-4 px-6 py-8">
              <p className="text-[13.5px] leading-relaxed text-foreground/85">
                An administrator is already registered on this platform. There is only one, so a second
                cannot be created here.
              </p>
              <Button asChild>
                <Link href="/admin/login">Go to the administrator log in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-6 px-6 py-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/30 bg-gold/10 px-4 py-3">
                <div>
                  <p className="text-[13px] font-medium text-foreground">Register administrator with Gmail</p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Claim the single administrator console directly with your Google (Gmail) account.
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
                      await registerAdminWithFirebase.mutateAsync({
                        idToken,
                        name: form.fullName.trim() || undefined,
                      });
                      let photoKey: string | undefined;
                      if (photo) {
                        try {
                          photoKey = await uploadPhoto(photo);
                        } catch {
                          // non-fatal
                        }
                      }
                      await completeRegistration.mutateAsync({
                        fullName: form.fullName.trim() || (cred.user.displayName ?? "Ex Site Quality Manager"),
                        gender: (form.gender || undefined) as "male" | "female" | "other" | undefined,
                        age: form.age ? Number(form.age) : null,
                        bloodGroup: form.bloodGroup || undefined,
                        photoKey,
                        occupation: form.occupation.trim() || "Ex Site Quality Manager",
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
                      setError(err instanceof Error ? err.message : "Google administrator registration failed");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Register with Google (Gmail)
                </Button>
              </div>

              <RegistrationSummary values={{ ...form, photoKey: photo ? "pending" : "" }} tone="gold" attention={showMissing} />

              <fieldset className="space-y-4">
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold/80">
                  Identity
                </legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Full name" required>
                    <Input value={form.fullName} onChange={set("fullName")} required />
                  </Field>
                  <Field label="Email" required>
                    <Input type="email" value={form.email} onChange={set("email")} required />
                  </Field>
                  <Field label="Password" required hint="At least 8 characters.">
                    <Input
                      type="password"
                      value={form.password}
                      onChange={set("password")}
                      minLength={8}
                      required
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
                        Select gender
                      </option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                  <Field label="Age" required>
                    <Input type="number" min={1} max={120} value={form.age} onChange={set("age")} required />
                  </Field>
                  <Field label="Blood group" required>
                    <select
                      value={form.bloodGroup}
                      onChange={set("bloodGroup")}
                      required
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] text-foreground"
                    >
                      <option value="" disabled>
                        Select blood group
                      </option>
                      {REGISTRATION_BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Occupation" required>
                    <Input value={form.occupation} onChange={set("occupation")} required />
                  </Field>
                  <Field
                    label="Mobile"
                    required
                    hint="Connected to your account for password recovery."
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
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold/80">
                  Photograph
                </legend>
                <PhotoPicker file={photo} onPick={setPhoto} disabled={busy} />
              </fieldset>

              <fieldset className="space-y-4 border-t border-border pt-5">
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold/80">
                  Address
                </legend>
                <Field label="Address" required>
                  <Input value={form.address} onChange={set("address")} required />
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
                  <Field label="State / province" required>
                    <Input value={form.state} onChange={set("state")} required />
                  </Field>
                  <Field label="City" required>
                    <Input value={form.city} onChange={set("city")} required />
                  </Field>
                  <Field label="PIN / postal code" required>
                    <Input value={form.pinCode} onChange={set("pinCode")} required />
                  </Field>
                </div>
              </fieldset>

              <fieldset className="space-y-4 border-t border-border pt-5">
                <legend className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold/80">
                  Nominee
                </legend>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Nominee name" required>
                    <Input value={form.nomineeName} onChange={set("nomineeName")} required />
                  </Field>
                  <Field label="Relation" required>
                    <Input value={form.nomineeRelation} onChange={set("nomineeRelation")} required />
                  </Field>
                  <Field label="Contact" required>
                    <Input value={form.nomineeContact} onChange={set("nomineeContact")} required />
                  </Field>
                </div>
              </fieldset>

              {error && <ErrorNote>{error}</ErrorNote>}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                <p className="text-[12px] text-muted-foreground">
                  Already registered?{" "}
                  <Link href="/admin/login" className="text-gold-soft underline underline-offset-2">
                    Log in
                  </Link>
                </p>
                <Button type="submit" size="lg" disabled={busy}>
                  {busy ? "Registering…" : "Register administrator"}
                </Button>
              </div>
            </form>
          )}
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
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[12px] font-medium text-foreground/90">
        {label}
        {required && <span className="ml-0.5 text-gold">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
