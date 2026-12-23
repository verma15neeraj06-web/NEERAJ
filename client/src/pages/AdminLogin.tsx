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
import { LOGIN_EMAIL_HINT, loginIdentityProblem, normalizeEmail } from "@shared/login-identity";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";
import { signInWithGoogle } from "../../../src/lib/firebase.ts";

/** §1.8 section three — administrator log in. */
export default function AdminLogin() {
  const { login, logout, user } = useAuth();
  const utils = trpc.useUtils();
  const loginWithFirebase = trpc.auth.loginWithFirebase.useMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    // Same rule as the consumer form: the administrator account is identified
    // by the email address it was registered with here, and nothing else.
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
        return;
      }
      if (me.role !== "admin") {
        await logout();
        setError("That account is a consumer account. Use the consumer log in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  if (user?.role === "admin") return <Redirect to="/admin" />;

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
            <p className="text-[10px] uppercase tracking-[0.16em] text-gold-soft">Administrator</p>
          </div>
        </Link>

        <Panel className="overflow-hidden">
          <div className="border-b border-border px-6 py-5">
            <h1 className="flex items-center gap-2 text-[20px] font-bold tracking-tight">
              <ShieldCheck className="h-4.5 w-4.5 text-gold-soft" />
              Administrator log in
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              The Ex Site Quality Manager holds the single administrator account.
            </p>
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
              {busy ? "Logging in…" : "Log in to the console"}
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
                  await loginWithFirebase.mutateAsync({ idToken, requireAdmin: true });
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
              No administrator yet?{" "}
              <Link href="/admin/register" className="text-gold-soft underline underline-offset-2">
                Register the administrator
              </Link>
            </p>
            <p>
              <Link href="/login" className="text-mint hover:underline">
                Consumer log in
              </Link>
            </p>
            <p className="border-t border-border pt-2 leading-relaxed">
              Administrator correspondence:{" "}
              <OfficialEmailLink role="admin" subject="Global Consumer Coin — administrator" />
            </p>
            <p className="leading-relaxed">
              Consumer support:{" "}
              <OfficialEmailLink role="support" subject="Global Consumer Coin — support" />
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
