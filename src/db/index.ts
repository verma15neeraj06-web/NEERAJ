import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_CODES = new Set(["ECONNRESET", "EPIPE", "ETIMEDOUT", "57P01", "57P02", "57P03", "08006", "08003"]);

function isTransientIdleError(err: Error & { code?: string }): boolean {
  if (err.code && TRANSIENT_CODES.has(err.code)) return true;
  const msg = String(err.message ?? "");
  return (
    msg.includes("Connection terminated unexpectedly") ||
    msg.includes("Connection terminated due to connection timeout") ||
    msg.includes("Client has encountered a connection error")
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env["SQL_HOST"],
      user: process.env["SQL_USER"],
      password: process.env["SQL_PASSWORD"],
      database: process.env["SQL_DB_NAME"],
      max: Math.max(1, Number(process.env["DB_POOL_MAX"]) || 5),
      connectionTimeoutMillis: 15000,
      // Release idle clients promptly before Cloud SQL / proxy tears down silent sockets.
      idleTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5000,
      allowExitOnIdle: true,
      maxUses: 500,
    });

    global._postgresPool.on("error", (err: Error & { code?: string }) => {
      // pg.Pool automatically removes an errored idle client and opens a fresh one
      // on the next query, so benign idle disconnects are recoverable.
      if (isTransientIdleError(err)) {
        console.warn("[db] Idle SQL connection closed; pool will reconnect:", err.message);
        return;
      }
      console.error("[db] Unexpected error on idle SQL pool client:", err.message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
export { schema };
