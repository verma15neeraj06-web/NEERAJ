import "dotenv/config";
import express from "express";
import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { createHonoApp } from "./server/app.ts";
import { backfillEncryptedRecords } from "./server/db.ts";
import { startCatalogAutoSync } from "./server/services/catalogSync.ts";

const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 3000);

async function start() {
  const app = express();
  app.set("trust proxy", true);

  const honoApp = createHonoApp();
  const honoListener = getRequestListener(honoApp.fetch);

  app.use((req, res, next) => {
    if (
      req.path.startsWith("/trpc") ||
      req.path.startsWith("/app-storage") ||
      req.path.startsWith("/api")
    ) {
      return honoListener(req, res);
    }
    return next();
  });

  if (!isProd) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const publicDir = path.resolve(import.meta.dirname, "dist/public");
    app.use(express.static(publicDir, { index: false }));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(publicDir, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`[server] listening on 0.0.0.0:${port} (${isProd ? "prod" : "dev"})`);
    startCatalogAutoSync();
    void backfillEncryptedRecords()
      .then((res) => {
        if (res.profilesEncrypted > 0 || res.walletsEncrypted > 0) {
          console.log(
            `[vault] backfilled ${res.profilesEncrypted} profile(s) and ${res.walletsEncrypted} wallet(s)`,
          );
        }
      })
      .catch((err) => {
        console.warn("[vault] startup backfill skipped:", err instanceof Error ? err.message : String(err));
      });
  });
}

start().catch((err) => {
  console.error("[server] failed to start:", err);
  process.exit(1);
});
