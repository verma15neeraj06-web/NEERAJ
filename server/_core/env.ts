import { randomBytes } from "node:crypto";
import fs from "node:fs";

const isProd = process.env.NODE_ENV === "production";
function loadOrCreateFallbackSecret(): string {
  const secretFile = "/tmp/.gcc-runtime-jwt-secret";
  try {
    const existing = fs.readFileSync(secretFile, "utf8").trim();
    if (existing.length >= 32) return existing;
  } catch {
    // First boot
  }
  const generated = randomBytes(32).toString("hex");
  try {
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  } catch {
    // Non-fatal on read-only fs
  }
  return generated;
}
const fallbackJwtSecret = loadOrCreateFallbackSecret();

// Minimum JWT_SECRET length accepted in production. Deliberately low: it is a
// floor against an obviously weak or placeholder value, not a policy for the
// platform's generated secrets (which are far longer).
const MIN_PROD_JWT_SECRET_LENGTH = 16;
const EXAMPLE_JWT_SECRETS = new Set(["change-me-dev-only"]);

/** Same floor for the job-callback key, but only when one is set: an empty
 *  JOB_SIGNING_SECRET is valid and makes /api/_jobs/* refuse every call. A
 *  short one would make platform signatures forgeable (2026-12 re-audit). */
export function checkJobSigningSecret(secret: string, prod: boolean): string {
  if (prod && secret !== "" && secret.length < MIN_PROD_JWT_SECRET_LENGTH) {
    throw new Error(
      `JOB_SIGNING_SECRET is shorter than ${MIN_PROD_JWT_SECRET_LENGTH} characters — refusing to start in production`,
    );
  }
  return secret;
}

export type AuthProviderMode = "none" | "local" | "sso";

export function parseAuthProvider(raw: string | undefined): AuthProviderMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "" || v === "local") return "local";
  if (v === "none" || v === "sso") return v;
  // eslint-disable-next-line no-console
  console.warn(`[env] unknown AUTH_PROVIDER ${JSON.stringify(raw)} — using "local" (email/password accounts)`);
  return "local";
}

/** Refuse to start in production with a session key anyone could guess. */
export function checkJwtSecret(secret: string, prod: boolean): string {
  if (prod && (EXAMPLE_JWT_SECRETS.has(secret) || secret.length < MIN_PROD_JWT_SECRET_LENGTH)) {
    throw new Error(
      `JWT_SECRET is a placeholder or shorter than ${MIN_PROD_JWT_SECRET_LENGTH} characters — refusing to start in production`,
    );
  }
  return secret;
}

const RESERVED_ENV_KEYS = new Set([
  "DATABASE_URL", "DB_DRIVER", "DB_POOL_MAX", "JWT_SECRET", "AUTH_PROVIDER",
  "APP_SLUG", "APP_STORAGE_PRESIGN_URL", "APP_STORAGE_TOKEN",
  "NODE_ENV", "PORT", "API_PORT", "JOB_SIGNING_SECRET",
  "SQL_HOST", "SQL_USER", "SQL_PASSWORD", "SQL_DB_NAME",
  "SQL_ADMIN_USER", "SQL_ADMIN_PASSWORD",
]);

const SETTINGS_HINT =
  `Add it in Secrets (${isProd ? "prod" : "dev"})`;

function userVar(name: string): string | undefined {
  if (RESERVED_ENV_KEYS.has(name)) {
    throw new Error(
      `${name} is a platform variable — read it from env.* instead of env.config/env.secret`,
    );
  }
  return process.env[name];
}

export const env = {
  isProd,
  databaseUrl: process.env.DATABASE_URL ?? "",
  dbDriver: "tcp" as "tcp" | "http",
  dbPoolMax: Math.max(1, Number(process.env.DB_POOL_MAX) || 5),
  jwtSecret: checkJwtSecret(process.env.JWT_SECRET || fallbackJwtSecret, isProd),
  authProvider: parseAuthProvider(process.env.AUTH_PROVIDER),
  appSlug: process.env.APP_SLUG ?? "gcc-wallet",
  port: Number(process.env.PORT ?? 3000),
  apiPort: Number(process.env.API_PORT ?? 3001),
  jobSigningSecret: checkJobSigningSecret(process.env.JOB_SIGNING_SECRET ?? "", isProd),
  storage: {
    presignUrl: process.env.APP_STORAGE_PRESIGN_URL ?? "",
    token: process.env.APP_STORAGE_TOKEN ?? "",
  },

  /**
   * A user-supplied, PLAINTEXT configuration value set in the settings panel.
   * Pass `fallback` when a sensible default exists.
   *
   * Call this where you use the value, not at module top level — a top-level
   * call would let one unset variable take down the whole app, including
   * every page that does not need it.
   */
  config(name: string, fallback?: string): string {
    const v = userVar(name);
    if (v === undefined || v === "") {
      if (fallback !== undefined) return fallback;
      throw new Error(`Missing configuration: ${name}. ${SETTINGS_HINT}.`);
    }
    return v;
  },

  /**
   * A user-supplied SECRET set in the settings panel.
   *
   * Deliberately no `fallback` parameter: a secret with a default is
   * self-contradictory — falling back to a fake key would only turn "no key
   * configured" into "the third party returned 401", moving the failure as
   * far from its cause as possible.
   */
  secret(name: string): string {
    const v = userVar(name);
    if (!v) {
      throw new Error(`Missing secret: ${name}. ${SETTINGS_HINT}.`);
    }
    return v;
  },
};
