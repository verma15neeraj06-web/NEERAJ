import { useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileJson2,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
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
  Stat,
} from "@/components/gcc/ui";
import { Button } from "@/components/ui/button";

function statusTone(status: string): "mint" | "gold" | "warn" {
  if (status === "delivered") return "mint";
  if (status === "failed") return "warn";
  return "gold";
}

export default function AdminBridge() {
  const utils = trpc.useUtils();
  const statusQuery = trpc.bridgeAdmin.status.useQuery(undefined, {
    refetchInterval: 15_000,
  });

  const [pingResult, setPingResult] = useState<{
    reachable: boolean;
    httpStatus: number | null;
    latencyMs: number;
    error: string | null;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ttlHours, setTtlHours] = useState<number>(24);
  const [copyLinks, setCopyLinks] = useState<{
    fullZipUrl: string;
    codeOnlyZipUrl: string;
    manifestUrl: string;
    expiresAt: string;
    ttlHours: number;
    epoch: number;
    usesConfiguredBridgeSecret: boolean;
  } | null>(null);

  const createCopyLinksMut = trpc.bridgeAdmin.createCopyLinks.useMutation({
    onSuccess: (res) => {
      setCopyLinks(res);
      setNotice(
        `Signed copy links generated (epoch #${res.epoch}), valid until ${new Date(res.expiresAt).toLocaleString()}.`,
      );
      void utils.bridgeAdmin.status.invalidate();
    },
    onError: (err) => {
      setNotice(`Could not generate copy links: ${err.message}`);
    },
  });

  const revokeCopyLinksMut = trpc.bridgeAdmin.revokeCopyLinks.useMutation({
    onSuccess: (res) => {
      setCopyLinks(null);
      setNotice(`All previously generated copy links have been revoked (new epoch #${res.epoch}).`);
      void utils.bridgeAdmin.status.invalidate();
    },
    onError: (err) => {
      setNotice(`Could not revoke copy links: ${err.message}`);
    },
  });

  const pingMut = trpc.bridgeAdmin.ping.useMutation({
    onSuccess: (res) => {
      setPingResult(res);
      setNotice(
        res.reachable
          ? `Target host responded HTTP ${res.httpStatus} in ${res.latencyMs} ms.`
          : `Target host check failed: ${res.error ?? "unreachable"}`,
      );
    },
  });

  const testMut = trpc.bridgeAdmin.sendTest.useMutation({
    onSuccess: (ev) => {
      setNotice(
        ev.status === "delivered"
          ? `Test task ${ev.eventId} delivered (HTTP ${ev.lastHttpStatus}).`
          : `Test task ${ev.eventId} saved with status "${ev.status}": ${ev.lastError ?? "awaiting receiver / secret"}.`,
      );
      void utils.bridgeAdmin.status.invalidate();
    },
  });

  const retryOneMut = trpc.bridgeAdmin.retry.useMutation({
    onSuccess: (ev) => {
      setNotice(`Retry ${ev.eventId}: status is now "${ev.status}".`);
      void utils.bridgeAdmin.status.invalidate();
    },
  });

  const retryAllMut = trpc.bridgeAdmin.retryPending.useMutation({
    onSuccess: (res) => {
      setNotice(`Retried ${res.attempted} event(s); ${res.delivered} delivered.`);
      void utils.bridgeAdmin.status.invalidate();
    },
  });

  async function copyText(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    } catch {
      // Clipboard may be restricted; text remains visible to copy manually.
    }
  }

  if (statusQuery.isLoading) {
    return (
      <AppShell variant="admin">
        <Loading label="Loading Teamily sync bridge console…" />
      </AppShell>
    );
  }

  if (statusQuery.error) {
    return (
      <AppShell variant="admin">
        <ErrorNote>{statusQuery.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const d = statusQuery.data!;
  const pullUrl = `${window.location.origin}${d.pullEndpointPath}`;

  const receiverSnippet = `// Receiver endpoint on https://gcc-wallet-t867dh10.teamily.run
// Route: POST /api/gcc-bridge/events
import crypto from "node:crypto";

export function verifyGccBridge(req, res) {
  const secret = process.env.TEAMILY_BRIDGE_SECRET;
  const ts = req.header("x-gcc-bridge-timestamp") || "";
  const sig = req.header("x-gcc-bridge-signature") || "";
  const rawBody = req.rawBody; // exact UTF-8 request body string
  const expected = "sha256=" + crypto
    .createHmac("sha256", secret)
    .update(\`\${ts}.\${rawBody}\`)
    .digest("hex");
  const ok =
    sig.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) return res.status(401).json({ error: "Invalid signature" });

  const event = JSON.parse(rawBody);
  // Process event.eventType, event.module, event.entityRef, event.data
  return res.status(200).json({ ok: true, received: event.eventId });
}`;

  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Cross-app real-time task synchronization · HMAC-SHA256"
          title="Teamily Sync Bridge"
          description="Automatically streams non-PII task updates (healthcare orders, electronics orders, refunds, and live 17-category catalog syncs) from globalconsumerscoins.ai.studio to gcc-wallet-t867dh10.teamily.run via signed webhooks and a Bearer-protected pull API."
        />

        {/* Topology & Status */}
        <Panel>
          <PanelBody className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Source</p>
                <p className="font-mono font-semibold text-foreground">{d.sourceOrigin}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-mint" />
              <div className="rounded-lg border border-border bg-secondary/50 px-3 py-2">
                <p className="text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">Target</p>
                <p className="font-mono font-semibold text-foreground">{d.targetOrigin}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={d.secretConfigured ? "mint" : "gold"}>
                {d.secretConfigured ? "HMAC secret active" : "Set TEAMILY_BRIDGE_SECRET in Secrets"}
              </Badge>
              {pingResult && (
                <Badge tone={pingResult.reachable ? "mint" : "warn"}>
                  {pingResult.reachable
                    ? `Target HTTP ${pingResult.httpStatus} · ${pingResult.latencyMs}ms`
                    : "Target unreachable"}
                </Badge>
              )}
            </div>
          </PanelBody>
        </Panel>

        {/* KPIs */}
        <Panel>
          <PanelBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Recent events" value={String(d.counts.total)} />
            <Stat label="Delivered" value={String(d.counts.delivered)} tone="mint" />
            <Stat label="Queued" value={String(d.counts.queued)} tone="gold" />
            <Stat label="Failed" value={String(d.counts.failed)} />
          </PanelBody>
        </Panel>

        {/* Actions */}
        <Panel>
          <PanelBody className="flex flex-wrap items-center gap-2.5">
            <Button
              size="sm"
              variant="outline"
              disabled={pingMut.isPending}
              onClick={() => pingMut.mutate()}
            >
              <Activity className="mr-1.5 h-3.5 w-3.5 text-mint" />
              {pingMut.isPending ? "Pinging…" : "Ping target host"}
            </Button>
            <Button
              size="sm"
              disabled={testMut.isPending}
              onClick={() => testMut.mutate()}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {testMut.isPending ? "Sending…" : "Send test task"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={retryAllMut.isPending}
              onClick={() => retryAllMut.mutate()}
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 text-mint ${retryAllMut.isPending ? "animate-spin" : ""}`} />
              Retry queued / failed
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => void utils.bridgeAdmin.status.invalidate()}
            >
              Refresh log
            </Button>
          </PanelBody>
        </Panel>

        {notice && (
          <div className="rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-[12.5px] text-foreground">
            {notice}
          </div>
        )}

        {/* Full-App Access & Copy Links for teamily.run */}
        <Panel>
          <PanelHeader
            title="Full-app access & copy links for gcc-wallet-t867dh10.teamily.run"
            subtitle="Generate temporary, HMAC-signed, revocable links so teamily.run can fetch the full application ZIP, code-only ZIP, or structured manifest without exposing source code publicly."
            action={<Badge tone="mint">Epoch #{d.copyLinkEpoch}</Badge>}
          />
          <PanelBody className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
              <Button size="sm" asChild>
                <a href="/api/admin/download-source?mode=full" download>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download Everything for Teamily (.zip)
                </a>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href="/api/admin/download-source?mode=code-only" download>
                  <Download className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Download Code-Only (.zip)
                </a>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href="/api/admin/download-manifest" download>
                  <FileJson2 className="mr-1.5 h-3.5 w-3.5 text-mint" />
                  Download TEAMILY_MANIFEST.json
                </a>
              </Button>
              <span className="text-[11.5px] text-muted-foreground">
                Includes all code, 52-table schema, 17 categories, images,{" "}
                <code className="font-mono text-foreground">TEAMILY_MANIFEST.json</code> &amp;{" "}
                <code className="font-mono text-foreground">TEAMILY_UPDATE_GUIDE.md</code> (zero secrets).
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center rounded-lg border border-border bg-secondary/40 p-0.5 text-[12px]">
                {[1, 24, 72].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setTtlHours(h)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      ttlHours === h
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>

              <Button
                size="sm"
                disabled={createCopyLinksMut.isPending}
                onClick={() => createCopyLinksMut.mutate({ ttlHours })}
              >
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                {createCopyLinksMut.isPending ? "Generating…" : `Generate ${ttlHours}h copy links`}
              </Button>

              <Button
                size="sm"
                variant="outline"
                disabled={revokeCopyLinksMut.isPending}
                onClick={() => revokeCopyLinksMut.mutate()}
              >
                <ShieldOff className="mr-1.5 h-3.5 w-3.5 text-amber-500" />
                {revokeCopyLinksMut.isPending ? "Revoking…" : "Revoke all active links"}
              </Button>
            </div>

            {copyLinks ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span>
                    Expires{" "}
                    <span className="font-medium text-foreground">
                      {new Date(copyLinks.expiresAt).toLocaleString()}
                    </span>
                    {" · "}
                    Signed with{" "}
                    <span className="font-medium text-foreground">
                      {copyLinks.usesConfiguredBridgeSecret ? "TEAMILY_BRIDGE_SECRET" : "server runtime key"}
                    </span>
                    .
                  </span>
                  <span className="text-[11px]">CORS locked strictly to {d.targetOrigin}</span>
                </div>

                {[
                  {
                    key: "fullZip",
                    label: "Full Application Archive (.zip — code + images + guide)",
                    url: copyLinks.fullZipUrl,
                    icon: <Download className="h-3.5 w-3.5 text-mint" />,
                  },
                  {
                    key: "codeZip",
                    label: "Code-Only Archive (.zip — lightweight source copy)",
                    url: copyLinks.codeOnlyZipUrl,
                    icon: <Download className="h-3.5 w-3.5 text-mint" />,
                  },
                  {
                    key: "manifest",
                    label: "Full Application Manifest (JSON — routes, 52 DB tables, 17 categories)",
                    url: copyLinks.manifestUrl,
                    icon: <FileJson2 className="h-3.5 w-3.5 text-mint" />,
                  },
                ].map((item) => (
                  <div key={item.key} className="rounded-lg border border-border bg-background p-3 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground">
                        {item.icon}
                        {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(item.key, item.url)}
                        className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-mint hover:underline"
                      >
                        {copiedKey === item.key ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === item.key ? "Copied" : "Copy URL"}
                      </button>
                    </div>
                    <p className="mt-1.5 break-all font-mono text-[11.5px] text-foreground">{item.url}</p>
                  </div>
                ))}

                <div className="rounded-lg border border-border bg-background p-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground">
                      One-Line Download Command (run inside teamily.run)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText("curlFull", `curl -fSL -o global-consumer-coin-full.zip "${copyLinks.fullZipUrl}"`)
                      }
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-mint hover:underline"
                    >
                      {copiedKey === "curlFull" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === "curlFull" ? "Copied" : "Copy command"}
                    </button>
                  </div>
                  <pre className="mt-1.5 overflow-x-auto font-mono text-[11.5px] text-muted-foreground">
                    {`curl -fSL -o global-consumer-coin-full.zip "${copyLinks.fullZipUrl}"`}
                  </pre>
                </div>
              </div>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">
                No copy links are displayed right now. Choose an expiry window (1h, 24h, or 72h) and click{" "}
                <span className="font-medium text-foreground">Generate copy links</span> to create fresh signed URLs for{" "}
                <span className="font-mono text-foreground">{d.targetOrigin}</span>.
              </p>
            )}

            <p className="text-[11.5px] text-muted-foreground">
              Every download excludes environment files and secrets, logs a non-PII audit event in the outbox below, and
              can be revoked immediately above. Links signed with the server runtime key also invalidate automatically on
              server restart.
            </p>
          </PanelBody>
        </Panel>

        {/* Integration Contract */}
        <Panel>
          <PanelHeader
            title="Receiver connection guide for gcc-wallet-t867dh10.teamily.run"
            subtitle="Push real-time events via webhook POST, or poll the Bearer-authenticated pull endpoint. Set TEAMILY_BRIDGE_SECRET (16+ random chars) identically on both servers."
            action={<ShieldCheck className="h-4 w-4 text-mint" />}
          />
          <PanelBody className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-border bg-background p-3 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Outbound Webhook URL (POST)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("webhook", d.webhookUrl)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-mint hover:underline"
                  >
                    {copiedKey === "webhook" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === "webhook" ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="mt-1 break-all font-mono text-foreground">{d.webhookUrl}</p>
              </div>

              <div className="rounded-lg border border-border bg-background p-3 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    Inbound Pull Feed (GET + Bearer token)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("pull", pullUrl)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-mint hover:underline"
                  >
                    {copiedKey === "pull" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === "pull" ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="mt-1 break-all font-mono text-foreground">{pullUrl}</p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  Receiver HMAC-SHA256 Verification Handler (paste on teamily.run)
                </span>
                <button
                  type="button"
                  onClick={() => copyText("snippet", receiverSnippet)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-mint hover:underline"
                >
                  {copiedKey === "snippet" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === "snippet" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="overflow-x-auto text-[11.5px] leading-relaxed text-muted-foreground font-mono">
                {receiverSnippet}
              </pre>
            </div>
          </PanelBody>
        </Panel>

        {/* Outbox Log */}
        <Panel>
          <PanelHeader
            title="Task sync outbox log"
            subtitle="Every healthcare, electronics, catalog sync, and bridge test event is persisted here for replay and audit."
          />
          <PanelBody>
            {d.events.length === 0 ? (
              <EmptyState
                icon={<Link2 className="h-5 w-5" />}
                title="No bridge events recorded yet"
                body="Click Send test task above or complete a healthcare/electronics booking or live catalog sync to populate the bridge log."
              />
            ) : (
              <div className="space-y-2.5">
                {d.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 text-[12px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num font-mono font-bold text-foreground">{ev.eventId}</span>
                        <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                        <span className="font-medium text-foreground">{ev.eventType}</span>
                        <span className="text-muted-foreground">· {ev.module} · {ev.entityRef}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Attempts: {ev.attempts}
                        {ev.lastHttpStatus ? ` · HTTP ${ev.lastHttpStatus}` : ""}
                        {ev.lastError ? ` · ${ev.lastError}` : ""}
                        {" · "}
                        {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {ev.status !== "delivered" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={retryOneMut.isPending}
                        onClick={() => retryOneMut.mutate({ eventId: ev.id })}
                      >
                        <RotateCcw className="mr-1.5 h-3 w-3" />
                        Retry
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </AppShell>
  );
}
