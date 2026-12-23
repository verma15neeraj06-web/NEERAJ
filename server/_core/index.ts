import "dotenv/config"; // load .env into process.env before env.ts reads it.
// No-op when .env is absent (platform injects real env) and never overrides
// already-set vars — so it's safe in prod. MUST stay the first import.
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { trpcRequestGuards } from "./trpc-guards";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveAppStorage } from "./storage";
import { handleJobCallback } from "./jobs";
import { mountClient } from "./serve";
import { env } from "./env";
import * as rails from "../rails";
import { TRPC_MAX_BATCH_SIZE } from "../../shared/constants";

// Single process: tRPC API + scoped storage proxy + job callbacks + (prod) SPA.
void rails.ensureWorldRailsConnected().catch((err) => {
  console.warn("[rails] bootstrap failed:", err);
});
const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true }));

// tRPC — all app business endpoints live under /trpc (agent writes routers.ts).
// Two bounds on what one anonymous request can cost, both from the 2026-12
// audit. The body cap keeps input decoding small (uploads never pass through
// here: the browser PUTs straight to object storage). maxBatchSize stops one
// `?batch=1` URL from carrying ~1400 auth.login calls — 75 s of bcrypt CPU —
// past every per-request limit. The client splits batches at the same shared
// number (client/src/_core/trpc.ts), so legitimate pages never hit it.
const TRPC_MAX_BODY_BYTES = 128 * 1024;
app.use("/trpc/*", trpcRequestGuards); // JSON-only POSTs (logout CSRF) + no-store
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

// Scoped per-app file storage (DESIGN §5.6): 307 → short-lived signed S3 URL.
app.all("/app-storage/*", (c) => serveAppStorage(c));

// Platform-signed scheduled-job callback (DESIGN §8.4). The body runs in THIS
// app's runtime; the platform only triggers on schedule. handleJobCallback
// verifies the HMAC signature and refuses everything while no secret is set.
app.post("/api/_jobs/:name", (c) => handleJobCallback(c, env.jobSigningSecret));

// Client: prod serves built SPA here; dev is served by Vite (which proxies API).
mountClient(app);

const port = env.isProd ? env.port : env.apiPort;
serve({ fetch: app.fetch, port });
// eslint-disable-next-line no-console
console.log(`[server] listening on :${port} (${env.isProd ? "prod" : "dev-api"})`);
