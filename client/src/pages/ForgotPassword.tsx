import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, KeyRound, Mail, Smartphone } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { Coin } from "@/components/gcc/Coin";
import { LanguagePicker } from "@/components/gcc/LanguagePicker";
import { ErrorNote, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LOGIN_EMAIL_HINT, loginIdentityProblem, normalizeEmail } from "@shared/login-identity";
import { OfficialEmailLink } from "@/components/gcc/OfficialEmailLink";

/**
 * Password recovery for every login — consumer and admin alike.
 *
 * The platform has no email or SMS sender, so this page does not pretend one
 * exists. It files a real request that the administrator sees in the console,
 * and the second step redeems the one-time code the administrator issues.
 */
export default function ForgotPassword() {
  const [step, setStep] = useState<"request" | "redeem">("request");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<"email" | "mobile">("email");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [filed, setFiled] = useState(false);
  const [done, setDone] = useState(false);
  // Recovery identifies the account the same way a login does — by the email
  // address registered here. A wallet ID or a mobile number is named as such.
  const [identityError, setIdentityError] = useState<string | null>(null);

  function checkIdentity(): boolean {
    const problem = loginIdentityProblem(email);
    setIdentityError(problem ? problem.message : null);
    return problem === null;
  }

  const request = trpc.auth.requestPasswordReset.useMutation({
    onSuccess: () => setFiled(true),
  });
  const redeem = trpc.auth.resetPassword.useMutation({
    onSuccess: () => setDone(true),
  });

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="absolute inset-0 grid-lines opacity-30" />
      <div className="relative mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
        <div className="fixed right-4 top-4 z-10">
          <LanguagePicker compact />
        </div>
        <Link
          href="/login"
          className="mb-6 inline-flex items-center gap-2 text-[13px] font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>

        <div className="mb-6 flex items-center gap-3">
          <Coin size={40} />
          <div>
            <p className="text-[13px] font-bold leading-tight">Global Consumer Coin</p>
            <p className="text-[11.5px] text-muted-foreground">Password recovery</p>
          </div>
        </div>

        <Panel>
          <PanelHeader
            title={done ? "Password changed" : step === "request" ? "Recover your password" : "Enter your reset code"}
            subtitle={
              done
                ? "You can sign in with the new password now."
                : step === "request"
                  ? "Tell us how to reach you. The administrator issues a one-time code against this request."
                  : "Paste the code the administrator gave you, then choose a new password."
            }
          />
          <PanelBody className="space-y-4">
            {done ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-mint/30 bg-primary/10 px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground/90">
                  Your password has been changed. The reset code is now spent and cannot be used again.
                </div>
                <Button asChild className="w-full">
                  <Link href="/login">Sign in</Link>
                </Button>
              </div>
            ) : step === "request" ? (
              <>
                {filed ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12.5px] leading-relaxed text-amber-200">
                      <p className="font-semibold">Request filed</p>
                      <p className="mt-1 text-amber-200/80">
                        No message is sent automatically — this platform has no email or SMS sender. The
                        administrator (Ex Site Quality Manager) sees your request in the admin console and
                        issues a one-time code. Ask them for it, then come back to the next step.
                      </p>
                    </div>
                    <Button className="w-full" onClick={() => setStep("redeem")}>
                      I have my code
                    </Button>
                  </div>
                ) : (
                  <form
                    className="space-y-4"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!checkIdentity()) return;
                      request.mutate({ email: normalizeEmail(email), channel, contact });
                    }}
                  >
                    <div className="space-y-1.5">
                      <Label className="text-[12px]">Account email</Label>
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-9 text-[13px]"
                      />
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">{LOGIN_EMAIL_HINT}</p>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12px]">How should we reach you?</Label>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { value: "email", label: "Email", icon: Mail },
                            { value: "mobile", label: "Mobile message", icon: Smartphone },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setChannel(opt.value)}
                            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors ${
                              channel === opt.value
                                ? "border-mint/50 bg-primary/15 text-foreground"
                                : "border-border bg-card text-muted-foreground hover:bg-secondary"
                            }`}
                          >
                            <opt.icon className="h-3.5 w-3.5" />
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12px]">
                        {channel === "email" ? "Connected recovery email" : "Connected mobile number"}
                      </Label>
                      <Input
                        required
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder={channel === "email" ? "you@example.com" : "+91 98765 43210"}
                        className="h-9 text-[13px]"
                      />
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                        {channel === "email"
                          ? "Must match your account email or connected recovery email in Settings."
                          : "Must match the mobile number connected to your account in Settings."}
                      </p>
                    </div>

                    {identityError && <ErrorNote>{identityError}</ErrorNote>}
                    {request.error && <ErrorNote>{request.error.message}</ErrorNote>}

                    <Button type="submit" className="w-full" disabled={request.isPending}>
                      <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                      {request.isPending ? "Filing request…" : "Request a reset code"}
                    </Button>
                  </form>
                )}
              </>
            ) : (
              <form
                className="space-y-4"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!checkIdentity()) return;
                  redeem.mutate({ email: normalizeEmail(email), code, password });
                }}
              >
                <div className="space-y-1.5">
                  <Label className="text-[12px]">Account email</Label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-9 text-[13px]"
                  />
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">{LOGIN_EMAIL_HINT}</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">One-time code</Label>
                  <Input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="ABCD2345"
                    className="num h-9 text-[13px] tracking-[0.2em]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">New password</Label>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="h-9 text-[13px]"
                  />
                </div>

                {identityError && <ErrorNote>{identityError}</ErrorNote>}
                {redeem.error && <ErrorNote>{redeem.error.message}</ErrorNote>}

                <Button type="submit" className="w-full" disabled={redeem.isPending}>
                  {redeem.isPending ? "Setting password…" : "Set new password"}
                </Button>
                <button
                  type="button"
                  onClick={() => setStep("request")}
                  className="w-full text-[12px] text-muted-foreground hover:text-foreground"
                >
                  I don't have a code yet
                </button>
              </form>
            )}
          </PanelBody>
        </Panel>

        <p className="mt-5 text-center text-[11.5px] leading-relaxed text-muted-foreground">
          Codes are issued by the administrator and expire after 24 hours. This platform sends no email or
          SMS itself — the code is handed over by the administrator.
        </p>
        <p className="mt-2 text-center text-[11.5px] leading-relaxed text-muted-foreground">
          Stuck? Write to <OfficialEmailLink role="support" subject="Global Consumer Coin — password recovery" />
        </p>
      </div>
    </div>
  );
}
