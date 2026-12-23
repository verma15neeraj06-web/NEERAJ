import { useState } from "react";
import { Coins, Globe2, Landmark, ShieldCheck, Wallet } from "lucide-react";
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
import { ACCEPTANCE_KINDS, type AcceptanceKind } from "@shared/acceptance";

const KIND_ICON: Record<AcceptanceKind, typeof Coins> = {
  coin: Coins,
  currency: Globe2,
  crypto: Wallet,
};

/**
 * §6.1 — the bank's acceptance board.
 *
 * Every channel the bank can receive value on: the coin itself, the national
 * currency of all 195 countries, and cryptocurrency. A channel is ACTIVE when
 * the bank has somewhere to receive on it — an administrator crypto address for
 * that network, or an exchange rate on file for that currency.
 *
 * That is a configuration fact and the page says so. It is NOT a claim that
 * money can move: a deposit still needs the payment gateway's keys, and a crypto
 * deposit still needs the sender to actually send. The two are shown apart so a
 * configured channel is never mistaken for a working one.
 */
export default function AdminAcceptance() {
  const board = trpc.admin.acceptance.useQuery();
  const [filter, setFilter] = useState<"all" | AcceptanceKind>("all");

  if (board.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Reading the acceptance board…" />
      </AppShell>
    );
  }
  if (board.error) {
    return (
      <AppShell variant="admin">
        <ErrorNote>{board.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const b = board.data!;
  const rows = b.channels.filter((c) => filter === "all" || c.kind === filter);
  const byKind = (kind: AcceptanceKind) => b.channels.filter((c) => c.kind === kind);
  const activeOf = (kind: AcceptanceKind) => byKind(kind).filter((c) => c.active).length;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Global Consumer Coin Bank"
          title="Acceptance channels"
          description="Every channel the bank can receive value on — the coin, the national currency of all 195 countries, and cryptocurrency. A channel is active when the bank has somewhere to receive on it."
          action={
            <Badge tone={b.active === b.total ? "mint" : "gold"}>
              {b.active} of {b.total} active
            </Badge>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Coin</p>
            <p className="display mt-1.5 text-[22px] text-gold-soft">
              {activeOf("coin")}/{byKind("coin").length}
            </p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">The bank's own unit</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Currencies</p>
            <p className="display mt-1.5 text-[22px] text-mint">
              {activeOf("currency")}/{byKind("currency").length}
            </p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">One per national currency</p>
          </Panel>
          <Panel className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Crypto networks</p>
            <p className="display mt-1.5 text-[22px] text-foreground">
              {activeOf("crypto")}/{byKind("crypto").length}
            </p>
            <p className="mt-1 text-[11.5px] text-muted-foreground">USDT receiving addresses</p>
          </Panel>
        </div>

        <Panel>
          <PanelHeader
            title="What the bank accepts"
            subtitle="A channel is active when the bank has somewhere to receive on it. That is a configuration fact — it is not a claim that money can move, which still needs the gateway's keys and, for crypto, the sender actually sending."
            action={
              <div className="flex flex-wrap gap-1.5">
                {(["all", ...ACCEPTANCE_KINDS.map((k) => k.value)] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setFilter(v as "all" | AcceptanceKind)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      filter === v
                        ? "border-mint/40 bg-mint/10 text-mint"
                        : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {v === "all" ? "All" : ACCEPTANCE_KINDS.find((k) => k.value === v)?.label}
                  </button>
                ))}
              </div>
            }
          />
          {rows.length === 0 ? (
            <EmptyState
              icon={<Landmark className="h-5 w-5" />}
              title="Nothing on this channel"
              body="Choose another channel, or add a receiving address or exchange rate to activate one."
            />
          ) : (
            <div className="max-h-[560px] overflow-y-auto scroll-thin">
              <table className="w-full text-left text-[12.5px]">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-2 font-medium">Channel</th>
                    <th className="px-3 py-2 font-medium">Detail</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-5 py-2 font-medium">What that means</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((c) => {
                    const Icon = KIND_ICON[c.kind];
                    return (
                      <tr key={c.key}>
                        <td className="px-5 py-2.5">
                          <span className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="font-medium text-foreground">{c.label}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{c.detail}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={c.active ? "mint" : "muted"}>
                            {c.active ? "active" : "not set up"}
                          </Badge>
                        </td>
                        <td className="px-5 py-2.5 text-muted-foreground">{c.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title="How a channel becomes active"
            subtitle="Two settings, both already on this console, decide the board above."
          />
          <PanelBody className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-lg border border-border bg-card/60 px-4 py-3">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
              <div>
                <p className="text-[12.5px] font-medium text-foreground">Crypto networks</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  Save a receiving address for a network under{" "}
                  <span className="text-foreground/80">Crypto addresses</span>. The bank can then receive USDT on
                  that network. The app does not watch any chain and credits nothing automatically.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg border border-border bg-card/60 px-4 py-3">
              <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
              <div>
                <p className="text-[12.5px] font-medium text-foreground">National currencies</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  Set an exchange rate for a currency under{" "}
                  <span className="text-foreground/80">Payment gateway → Exchange rates</span>. A currency with no
                  rate cannot be converted, so it cannot be accepted.
                </p>
              </div>
            </div>
          </PanelBody>
        </Panel>

        <p className="flex items-start gap-2 px-1 text-[11.5px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Deposits, transfers and exchanges run through the payment gateway and the current account, which are
            separate pages. This board is the inventory of what the bank can receive on — it moves no money and
            credits no one.
          </span>
        </p>
      </div>
    </AppShell>
  );
}
