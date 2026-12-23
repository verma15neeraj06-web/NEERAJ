import { useMemo, useState } from "react";
import { Check, Copy, Download, FileJson } from "lucide-react";
import { trpc } from "@/_core/trpc";
import { AppShell } from "@/components/gcc/AppShell";
import { ErrorNote, Loading, PageTitle, Panel, PanelBody, PanelHeader } from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";

/**
 * The consumer's own live data as one JSON document, ready to copy and paste
 * into another site. Everything shown here comes from `wallet.exportData`,
 * which is owner-scoped to the signed-in account.
 */
export default function ExportData() {
  const data = trpc.wallet.exportData.useQuery();
  const share = trpc.wallet.shareData.useMutation();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const json = useMemo(
    () => (data.data ? JSON.stringify(data.data, null, 2) : ""),
    [data.data],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setError(null);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setError("Your browser blocked the clipboard. Select the text below and copy it by hand.");
    }
  }

  function download() {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gcc-wallet-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell variant="consumer">
      <div className="space-y-5">
        <PageTitle
          eyebrow="Your data"
          title="Export my data"
          description="Every live figure on your account — profile, wallet, ledger, transfers, deposits, payouts, referrals, ID card and support — as one JSON document you can copy and paste into another site."
        />

        {data.isLoading ? (
          <Loading label="Assembling your data…" />
        ) : data.error ? (
          <ErrorNote>{data.error.message}</ErrorNote>
        ) : (
          <Panel>
            <PanelHeader
              title="JSON export"
              subtitle="Owner-scoped: this contains only your own account's data."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={copy} disabled={!json}>
                    {copied ? (
                      <>
                        <Check className="mr-1.5 h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy JSON
                      </>
                    )}
                  </Button>
                  <Button size="sm" variant="outline" onClick={download} disabled={!json}>
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download .json
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => share.mutate()}
                    disabled={share.isPending || !json}
                  >
                    {share.isPending ? "Sharing…" : "Share to site"}
                  </Button>
                </div>
              }
            />
            <PanelBody className="space-y-3">
              {error && <p className="text-[12px] text-red-300">{error}</p>}
              {share.data && (
                <p
                  className={`text-[12px] ${
                    share.data.shared ? "text-mint" : "text-amber-300"
                  }`}
                >
                  {share.data.shared
                    ? `Shared to ${share.data.destination} (HTTP ${share.data.status}).`
                    : `The destination did not accept the share (HTTP ${share.data.status}). ${
                        share.data.response || "No response body."
                      }`}
                </p>
              )}
              {share.error && <p className="text-[12px] text-red-300">{share.error.message}</p>}
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <FileJson className="h-4 w-4" />
                {json.length.toLocaleString()} characters
              </div>
              <textarea
                readOnly
                value={json}
                onFocus={(e) => e.currentTarget.select()}
                className="num h-[420px] w-full resize-y rounded-lg border border-border bg-background/60 p-3 text-[11.5px] leading-relaxed text-foreground"
                spellCheck={false}
              />
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                GCC is an in-app settlement unit, not legal tender. The export includes your personal
                details — share it only with a site you trust.
              </p>
            </PanelBody>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
