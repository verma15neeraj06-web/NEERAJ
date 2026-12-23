import { useState } from "react";
import { Inbox, RefreshCw } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import {
  Badge,
  EmptyState,
  ErrorNote,
  Loading,
  PageTitle,
  Panel,
  PanelHeader,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";

/**
 * Consumer data received from another GCC Wallet site.
 *
 * The "Share to site" button on a consumer's Export data page posts their
 * export document to this site's `consumerData.receive` endpoint. This page
 * lists what arrived and lets an administrator open one document to read it.
 * Nothing here is merged into an account, wallet or ledger on this side.
 */
export default function AdminConsumerIntake() {
  const list = trpc.consumerData.list.useQuery();
  const [openId, setOpenId] = useState<string | null>(null);
  const detail = trpc.consumerData.get.useQuery(
    { id: openId ?? "00000000-0000-0000-0000-000000000000" },
    { enabled: !!openId },
  );

  const rows = list.data ?? [];

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Shared consumer data"
          title="Received from other sites"
          description="Documents sent here by the “Share to site” button on another GCC Wallet deployment. They are kept as received and are not merged into any account on this site."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => list.refetch()}
              disabled={list.isFetching}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
          }
        />

        <Panel>
          <PanelHeader
            title="Received documents"
            subtitle="Newest first. Open a row to read the full document that was sent."
          />
          {list.isLoading ? (
            <Loading />
          ) : list.error ? (
            <div className="p-5">
              <ErrorNote>{list.error.message}</ErrorNote>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="Nothing received yet"
              body="When a consumer on another GCC Wallet site uses “Share to site” on their Export data page, the document they send appears here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Consumer</th>
                    <th className="px-3 py-2.5 font-medium">Wallet</th>
                    <th className="px-3 py-2.5 font-medium">Received</th>
                    <th className="px-3 py-2.5 font-medium">From</th>
                    <th className="px-3 py-2.5 font-medium">Size</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.id} className="text-[12.5px] hover:bg-secondary/40">
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-foreground">
                          {r.sourceName ?? r.sourceEmail ?? "Unnamed consumer"}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {r.sourceEmail ?? "—"}
                        </p>
                      </td>
                      <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">
                        {r.sourceWalletId ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-muted-foreground">
                        {new Date(r.receivedAt).toLocaleString()}
                      </td>
                      <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">
                        {r.receivedFrom ?? "—"}
                      </td>
                      <td className="num px-3 py-2.5 text-[11.5px] text-muted-foreground">
                        {r.bytes.toLocaleString()} B
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10.5px]"
                          onClick={() => setOpenId(openId === r.id ? null : r.id)}
                        >
                          {openId === r.id ? "Hide" : "View"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {openId && (
          <Panel>
            <PanelHeader
              title="Document"
              subtitle="Exactly as received from the sending site."
              action={
                detail.data ? (
                  <Badge tone="muted">v{detail.data.version}</Badge>
                ) : undefined
              }
            />
            <div className="p-5">
              {detail.isLoading ? (
                <Loading />
              ) : detail.error ? (
                <ErrorNote>{detail.error.message}</ErrorNote>
              ) : detail.data ? (
                <pre className="max-h-[520px] overflow-auto rounded-lg border border-border bg-secondary/40 p-4 text-[11.5px] leading-relaxed text-foreground">
                  {JSON.stringify(detail.data.document, null, 2)}
                </pre>
              ) : null}
            </div>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
