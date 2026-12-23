import { useState } from "react";
import { Check, KeyRound, Mail, Smartphone, X } from "lucide-react";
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

/**
 * Password recovery — the administrator's side. The platform has no email or
 * SMS sender, so the administrator issues a one-time code here and hands it to
 * the person out of band; the user redeems it on /forgot-password.
 */
export default function AdminPasswordResets() {
  const resets = trpc.admin.passwordResets.useQuery();
  const utils = trpc.useUtils();
  const [issued, setIssued] = useState<Record<string, string>>({});

  const issue = trpc.admin.issuePasswordReset.useMutation({
    onSuccess: (data, vars) => {
      if (data.code) setIssued((m) => ({ ...m, [vars.id]: data.code as string }));
      utils.admin.passwordResets.invalidate();
    },
  });
  const reject = trpc.admin.rejectPasswordReset.useMutation({
    onSuccess: () => utils.admin.passwordResets.invalidate(),
  });

  const rows = resets.data ?? [];
  const pending = rows.filter((r) => r.status === "pending" || r.status === "issued");

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Password recovery"
          title="Reset requests"
          description="Every consumer and admin can ask for a password reset. Issue a one-time code here and hand it over — this platform sends no email or SMS itself."
          action={<Badge tone={pending.length ? "warn" : "mint"}>{pending.length} open</Badge>}
        />

        <Panel>
          <PanelHeader
            title="Requests"
            subtitle="Codes are valid for 24 hours and can be redeemed once, on the Forgot password page."
          />
          {resets.isLoading ? (
            <Loading />
          ) : resets.error ? (
            <div className="p-5">
              <ErrorNote>{resets.error.message}</ErrorNote>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="h-5 w-5" />}
              title="No reset requests"
              body="When someone uses “Forgot password” on the sign-in page, their request appears here for you to issue a code against."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Account</th>
                    <th className="px-3 py-2.5 font-medium">Reach by</th>
                    <th className="px-3 py-2.5 font-medium">Contact</th>
                    <th className="px-3 py-2.5 font-medium">Code</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const code = issued[r.id] ?? r.code;
                    return (
                      <tr key={r.id} className="text-[12.5px] hover:bg-secondary/40">
                        <td className="px-5 py-2.5">
                          <p className="font-medium text-foreground">{r.name ?? r.email}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {r.email} · {r.role}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            {r.channel === "email" ? (
                              <Mail className="h-3 w-3" />
                            ) : (
                              <Smartphone className="h-3 w-3" />
                            )}
                            {r.channel === "email" ? "Email" : "Mobile"}
                          </span>
                        </td>
                        <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">
                          <p className="text-foreground">{r.contact}</p>
                          <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                            On file:{" "}
                            {r.channel === "mobile"
                              ? (r.connectedMobile ?? "none")
                              : (r.connectedRecoveryEmail ?? r.email)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          {code ? (
                            <span className="num rounded bg-primary/15 px-2 py-1 text-[12px] font-semibold tracking-[0.16em] text-foreground">
                              {code}
                            </span>
                          ) : (
                            <span className="text-[11.5px] text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge
                            tone={
                              r.status === "used"
                                ? "mint"
                                : r.status === "rejected"
                                  ? "muted"
                                  : r.status === "issued"
                                    ? "gold"
                                    : "warn"
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {r.status === "used" || r.status === "rejected" ? (
                            <span className="text-[11px] text-muted-foreground">Closed</span>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                className="h-6 px-2 text-[10.5px]"
                                disabled={issue.isPending}
                                onClick={() => issue.mutate({ id: r.id })}
                              >
                                <Check className="mr-1 h-3 w-3" />
                                {r.status === "issued" ? "Reissue" : "Issue code"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-muted-foreground"
                                title="Reject this request"
                                disabled={reject.isPending}
                                onClick={() => reject.mutate({ id: r.id })}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelBody className="text-[12px] leading-relaxed text-muted-foreground">
            <span className="text-foreground/80">How this works.</span> The person asks for a reset on the
            sign-in page and gives an email or mobile number. You issue a code here and pass it to them
            directly — by phone, in person, or however you already reach them. They enter it with a new
            password on the Forgot password page. No message is sent by the platform, and the code stops
            working after 24 hours or once it has been used.
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
