import fs from "node:fs";
import "dotenv/config";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { trpcRequestGuards } from "./_core/trpc-guards";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { serveAppStorage } from "./_core/storage";
import { handleJobCallback } from "./_core/jobs";
import { env } from "./_core/env";
import * as rails from "./rails";
import { limitRequest } from "./services/rate-limit";
import { buildSourceZip } from "./services/sourceExport";
import {
  BRIDGE_SOURCE_ORIGIN,
  BRIDGE_TARGET_ORIGIN,
  buildAppManifest,
  emitBridgeEvent,
  isBridgeSecretConfigured,
  listBridgePullTasks,
  resolveTrustedPublicOrigin,
  verifyBridgeBearer,
  verifySignedCopyToken,
} from "./services/teamilyBridge";
import { TRPC_MAX_BATCH_SIZE } from "../shared/constants";

export function createHonoApp() {
  void rails.ensureWorldRailsConnected().catch((err) => {
    console.warn("[rails] bootstrap failed:", err);
  });
  const app = new Hono();
  app.get("/api/health", (c) => c.json({ ok: true }));

  const TRPC_MAX_BODY_BYTES = 128 * 1024;
  app.use("/trpc/*", trpcRequestGuards);
  app.use(
    "/trpc/*",
    bodyLimit({
      maxSize: TRPC_MAX_BODY_BYTES,
      onError: (c) => c.json({ error: { message: "request body too large" } }, 413),
    }),
  );
  const trpcHandler = trpcServer({
    router: appRouter,
    createContext: (_opts, c) => createContext(c),
    maxBatchSize: TRPC_MAX_BATCH_SIZE,
  });
  app.use("/trpc/*", async (c, next) => {
    void c.res;
    const res = await trpcHandler(c, next);
    if (res) {
      c.res = res;
    }
    return c.res;
  });

  app.get("/api/admin/download-source", async (c) => {
    const ctx = await createContext(c);
    if (!ctx.user) {
      return c.json({ error: "Authentication required" }, 401);
    }
    if (ctx.user.role !== "admin") {
      return c.json({ error: "Administrator access required" }, 403);
    }

    const gate = limitRequest(`source-zip:${ctx.user.id}`, 10, 60_000);
    if (!gate.ok) {
      return c.json(
        { error: `Export rate limit reached. Try again in ${gate.retryAfterMinutes} minute(s).` },
        429,
      );
    }

    const modeParam = c.req.query("mode");
    const mode = modeParam === "code-only" ? "code-only" : "full";

    try {
      const archive = await buildSourceZip(mode);
      const buffer = await fs.promises.readFile(archive.filePath);
      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${archive.fileName}"`,
          "Content-Length": String(buffer.byteLength),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (err) {
      console.error("[source-export] failed:", err);
      return c.json({ error: "Failed to generate source archive" }, 500);
    }
  });

  app.get("/api/admin/download-manifest", async (c) => {
    const ctx = await createContext(c);
    if (!ctx.user) {
      return c.json({ error: "Authentication required" }, 401);
    }
    if (ctx.user.role !== "admin") {
      return c.json({ error: "Administrator access required" }, 403);
    }
    const baseOrigin = resolveTrustedPublicOrigin({
      forwardedProto: c.req.header("x-forwarded-proto"),
      forwardedHost: c.req.header("x-forwarded-host"),
      host: c.req.header("host"),
    });
    const body = JSON.stringify(buildAppManifest(baseOrigin), null, 2);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="TEAMILY_MANIFEST.json"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  app.get("/api/bridge/health", (c) =>
    c.json({
      ok: true,
      protocol: "gcc-bridge-v1",
      source: BRIDGE_SOURCE_ORIGIN,
      target: BRIDGE_TARGET_ORIGIN,
      secretConfigured: isBridgeSecretConfigured(),
    }),
  );

  app.get("/api/bridge/tasks", async (c) => {
    const auth = verifyBridgeBearer(c.req.header("authorization"));
    if (!auth.ok) {
      if (auth.reason === "unconfigured") {
        return c.json({ error: "Bridge secret not configured on source server" }, 503);
      }
      return c.json({ error: "Invalid or missing bridge Bearer token" }, 401);
    }

    const sinceParam = c.req.query("since")?.trim();
    const limitRaw = Number(c.req.query("limit") ?? 100);
    const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, Math.floor(limitRaw))) : 100;

    const tasks = await listBridgePullTasks({ sinceIso: sinceParam, limit });
    return c.json(
      {
        protocol: "gcc-bridge-v1",
        source: BRIDGE_SOURCE_ORIGIN,
        target: BRIDGE_TARGET_ORIGIN,
        count: tasks.length,
        tasks,
      },
      200,
      { "Cache-Control": "no-store" },
    );
  });

  const teamilyCorsHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": BRIDGE_TARGET_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };

  const clientRateKey = (c: { req: { header: (name: string) => string | undefined } }) => {
    const fwd = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    return fwd && fwd.length <= 64 ? fwd : "unknown";
  };

  app.options("/api/bridge/manifest", () => new Response(null, { status: 204, headers: teamilyCorsHeaders }));
  app.options("/api/bridge/copy", () => new Response(null, { status: 204, headers: teamilyCorsHeaders }));

  app.get("/api/bridge/manifest", (c) => {
    const gate = limitRequest(`bridge-manifest:${clientRateKey(c)}`, 60, 60_000);
    if (!gate.ok) {
      return c.json(
        { error: `Rate limit reached. Try again in ${gate.retryAfterMinutes} minute(s).` },
        429,
        { ...teamilyCorsHeaders, "Cache-Control": "no-store" },
      );
    }

    const check = verifySignedCopyToken({
      scope: "manifest",
      expRaw: c.req.query("exp"),
      sigRaw: c.req.query("sig"),
    });
    if (!check.ok) {
      const msg =
        check.reason === "expired"
          ? "Manifest access link has expired. Generate a fresh link in Admin Bridge."
          : "Valid signed access token required.";
      return c.json({ error: msg }, 403, {
        ...teamilyCorsHeaders,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
    }

    const baseOrigin = resolveTrustedPublicOrigin({
      forwardedProto: c.req.header("x-forwarded-proto"),
      forwardedHost: c.req.header("x-forwarded-host"),
      host: c.req.header("host"),
    });
    return c.json(buildAppManifest(baseOrigin), 200, {
      ...teamilyCorsHeaders,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
  });

  app.get("/api/bridge/copy", async (c) => {
    const gate = limitRequest(`bridge-copy:${clientRateKey(c)}`, 12, 60_000);
    if (!gate.ok) {
      return c.json(
        { error: `Download rate limit reached. Try again in ${gate.retryAfterMinutes} minute(s).` },
        429,
        { ...teamilyCorsHeaders, "Cache-Control": "no-store" },
      );
    }

    const modeParam = c.req.query("mode") ?? "full";
    if (modeParam !== "full" && modeParam !== "code-only") {
      return c.json({ error: 'Invalid mode. Expected "full" or "code-only".' }, 400, {
        ...teamilyCorsHeaders,
        "Cache-Control": "no-store",
      });
    }

    const check = verifySignedCopyToken({
      scope: modeParam,
      expRaw: c.req.query("exp"),
      sigRaw: c.req.query("sig"),
    });
    if (!check.ok) {
      const msg =
        check.reason === "expired"
          ? "Copy link has expired. Generate a fresh link in Admin Bridge."
          : "Valid signed access token required.";
      return c.json({ error: msg }, 403, {
        ...teamilyCorsHeaders,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
    }

    try {
      const archive = await buildSourceZip(modeParam);
      const buffer = await fs.promises.readFile(archive.filePath);

      void emitBridgeEvent({
        eventType: "bridge.copy.downloaded",
        module: "bridge",
        entityRef: `COPY-${modeParam.toUpperCase()}`,
        payload: {
          mode: modeParam,
          fileName: archive.fileName,
          sizeBytes: buffer.byteLength,
          targetOrigin: BRIDGE_TARGET_ORIGIN,
        },
      });

      return new Response(buffer, {
        status: 200,
        headers: {
          ...teamilyCorsHeaders,
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${archive.fileName}"`,
          "Content-Length": String(buffer.byteLength),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (err) {
      console.error("[bridge-copy] failed:", err);
      return c.json({ error: "Failed to generate application archive" }, 500, {
        ...teamilyCorsHeaders,
        "Cache-Control": "no-store",
      });
    }
  });

  app.all("/app-storage/*", (c) => serveAppStorage(c));
  app.post("/api/_jobs/:name", (c) => handleJobCallback(c, env.jobSigningSecret));

  return app;
}
