import { useState, type FormEvent } from "react";
import { Link, Redirect } from "wouter";
import { Landmark, ShieldCheck } from "lucide-react";
import { useAuth } from "@/_core/useAuth";
import { trpc } from "@/_core/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Coin } from "@/components/gcc/Coin";
import { LanguagePicker } from "@/components/gcc/LanguagePicker";
import { ErrorNote, Panel } from "@/components/gcc/ui";
import { LOGIN_EMAIL_HINT, loginIdentityProblem, normalizeEmail } from "@shared/login-identity";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import { signInWithGoogle } from "../../../src/lib/firebase.ts";

/** Consumer login (§1.1). */
export default function Login() {
  const { login, user } = useAuth();
  const utils = trpc.useUtils();
  const loginWithFirebase = trpc.auth.loginWithFirebase.useMutation();
  const bank = trpc.ref.bankAccount.useQuery();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    // The account is identified by the email address registered here — nothing
    // else. Checked before the request so a wallet ID or a mobile number is
    // named as such instead of coming back as "invalid email or password".
    const problem = loginIdentityProblem(email);
    if (problem) {
      setError(problem.message);
      return;
    }
    setBusy(true);
    try {
      await login(normalizeEmail(email), password);
      const me = await utils.auth.me.fetch();
      if (!me) {
        setError("Signed in, but your browser did not retain the session. Please refresh and try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  if (user) return <Redirect to={user.role === "admin" ? "/admin" : "/wallet"} />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="fixed right-4 top-4 z-10">
        <LanguagePicker compact />
      </div>
      <div className="w-full max-w-[400px]">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2.5">
          <Coin size={36} />
          <div>
            <p className="text-[13px] font-bold leading-tight">Global Consumer Coin</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Consumer wallet</p>
          </div>
        </Link>

        <Panel className="overflow-hidden">
          <div className="border-b border-border px-6 py-5">
            <h1 className="text-[20px] font-bold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">Log in to open your wallet.</p>
          </div>
          <form onSubmit={onSubmit} noValidate className="space-y-4 px-6 py-6">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[12px]">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
              />
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{LOGIN_EMAIL_HINT}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[12px]">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Logging in…" : "Log in"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={async () => {
                setError(null);
                setBusy(true);
                try {
                  const cred = await signInWithGoogle();
                  const idToken = await cred.user.getIdToken();
                  await loginWithFirebase.mutateAsync({ idToken });
                  await utils.auth.me.invalidate();
                  const me = await utils.auth.me.fetch();
                  if (!me) {
                    setError("Google sign-in verified, but your browser did not retain the session.");
                  }
                } catch (err) {
                  const code = (err as { code?: string } | null)?.code;
                  if (code === "auth/popup-blocked") {
                    setError("Pop-up blocked by browser. Allow pop-ups for this site or sign in with email and password.");
                  } else if (code === "auth/popup-closed-by-user") {
                    setError("Google sign-in window was closed before completing.");
                  } else {
                    setError(err instanceof Error ? err.message : "Google sign-in failed");
                  }
                } finally {
                  setBusy(false);
                }
              }}
            >
              Continue with Google (Gmail)
            </Button>
            <p className="text-center text-[12px]">
              <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground hover:underline">
                Forgot your password?
              </Link>
            </p>
          </form>
          <div className="space-y-2 border-t border-border px-6 py-4 text-[12.5px] text-muted-foreground">
            <p>
              No wallet yet?{" "}
              <Link href="/register" className="text-mint underline underline-offset-2">
                Register
              </Link>
            </p>
            <p>
              <Link href="/admin/login" className="inline-flex items-center gap-1.5 text-gold-soft hover:underline">
                <ShieldCheck className="h-3.5 w-3.5" />
                Administrator log in
              </Link>
            </p>
            <p className="border-t border-border pt-2 leading-relaxed">
              Trouble signing in? Write to{" "}
              <OfficialEmailLink role="support" subject="Global Consumer Coin — sign-in help" />
            </p>
          </div>
        </Panel>

        {/*
          The bank's own receiving details, on the login screen because this is
          where someone who has not signed in yet — or cannot — looks first. A
          deposit needs the account number and the SWIFT code for a transfer from
          abroad, and neither is private: they are the bank's published details.
          Shown only when an account is open, and the SWIFT line only when one has
          actually been issued — a blank or invented code would send a wire
          nowhere.
        */}
        {bank.data && (
          <Panel className="mt-4 px-6 py-4">
            <div className="flex items-center gap-2">
              <Landmark className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Bank details for deposits
              </p>
            </div>
            <dl className="mt-2.5 space-y-1.5 text-[12.5px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Account holder</dt>
                <dd className="text-right font-medium text-foreground">{bank.data.holderName}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Account number</dt>
                <dd className="num text-right font-semibold text-foreground">{bank.data.accountNumber}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">SWIFT / BIC</dt>
                <dd className="num text-right font-semibold text-foreground">
                  {bank.data.swiftCode ?? (
                    <span className="font-normal text-muted-foreground">not issued yet</span>
                  )}
                </dd>
              </div>
            </dl>
            <p className="mt-2.5 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
              For a transfer from outside the country, quote the SWIFT code. Put your wallet ID in the transfer
              reference so the deposit can be matched to you.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
