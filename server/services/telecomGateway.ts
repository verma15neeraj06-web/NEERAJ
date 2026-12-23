import { env } from "../_core/env";
import { outboundFetch } from "../_core/fetch";

export type TelecomProviderId = "internal" | "reloadly" | "ding" | "dtone" | "bbps";

export interface TelecomProviderInfo {
  id: Exclude<TelecomProviderId, "internal">;
  name: string;
  coverage: string;
  environment: "live" | "sandbox" | "unconfigured";
  configured: boolean;
  requiredEnv: string[];
  supportsIndiaBbps: boolean;
}

export interface LiveDispatchRequest {
  orderRef: string;
  operatorCode: string;
  operatorName: string;
  category: string;
  countryCode: string;
  dialCode: string;
  targetNumber: string;
  amountUsd: number;
  amountLocal: number;
  currency: string;
  customerName: string;
  customerEmail?: string | null;
}

export type LiveDispatchResult =
  | {
      ok: true;
      provider: Exclude<TelecomProviderId, "internal">;
      providerTxnId: string;
      providerStatus: string;
      providerMessage: string;
      completed: boolean;
    }
  | {
      ok: false;
      provider: Exclude<TelecomProviderId, "internal">;
      providerStatus: string;
      providerMessage: string;
    };

function safeSecret(name: string): string | undefined {
  try {
    const v = env.secret(name)?.trim();
    return v ? v : undefined;
  } catch {
    return undefined;
  }
}

function safeConfig(name: string, fallback = ""): string {
  try {
    return env.config(name, fallback).trim();
  } catch {
    return fallback;
  }
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h.endsWith(".local") ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      /^169\.254\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function cleanPhoneDigits(dialCode: string, rawNumber: string): { e164Digits: string; localDigits: string; dialDigits: string } {
  const dialDigits = dialCode.replace(/\D/g, "");
  const numDigits = rawNumber.replace(/\D/g, "");
  const localDigits =
    dialDigits && numDigits.startsWith(dialDigits) && numDigits.length > dialDigits.length + 5
      ? numDigits.slice(dialDigits.length)
      : numDigits;
  return {
    dialDigits,
    localDigits,
    e164Digits: `${dialDigits}${localDigits}`,
  };
}

function reloadlyCfg() {
  const clientId = safeSecret("RELOADLY_CLIENT_ID") ?? (safeConfig("RELOADLY_CLIENT_ID") || undefined);
  const clientSecret = safeSecret("RELOADLY_CLIENT_SECRET");
  const modeRaw = safeConfig("RELOADLY_ENV", "live").toLowerCase();
  const mode: "live" | "sandbox" = modeRaw === "sandbox" ? "sandbox" : "live";
  const baseUrl =
    mode === "sandbox" ? "https://topups-sandbox.reloadly.com" : "https://topups.reloadly.com";
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    mode,
    baseUrl,
  };
}

function dingCfg() {
  const apiKey = safeSecret("DING_API_KEY");
  return {
    configured: Boolean(apiKey),
    apiKey,
    mode: "live" as const,
    baseUrl: "https://api.dingconnect.com/api/V1",
  };
}

function dtoneCfg() {
  const apiKey = safeSecret("DTONE_API_KEY");
  const apiSecret = safeSecret("DTONE_API_SECRET");
  const modeRaw = safeConfig("DTONE_ENV", "live").toLowerCase();
  const mode: "live" | "sandbox" = modeRaw === "sandbox" ? "sandbox" : "live";
  const baseUrl =
    mode === "sandbox" ? "https://preprod-dvs-api.dtone.com/v1" : "https://dvs-api.dtone.com/v1";
  return {
    configured: Boolean(apiKey && apiSecret),
    apiKey,
    apiSecret,
    mode,
    baseUrl,
  };
}

function bbpsCfg() {
  const baseUrlRaw = safeConfig("BBPS_BASE_URL") || safeSecret("BBPS_BASE_URL") || "";
  const apiKey = safeSecret("BBPS_API_KEY");
  const agentId = safeConfig("BBPS_AGENT_ID") || safeSecret("BBPS_AGENT_ID") || "";
  const validUrl = baseUrlRaw ? isSafeHttpsUrl(baseUrlRaw) : false;
  return {
    configured: Boolean(validUrl && apiKey && agentId),
    baseUrl: baseUrlRaw.replace(/\/+$/, ""),
    apiKey,
    agentId,
    mode: "live" as const,
  };
}

export function getTelecomProviderStatus(): {
  anyLiveConnected: boolean;
  mode: "live_api" | "manual_queue";
  providers: TelecomProviderInfo[];
} {
  const r = reloadlyCfg();
  const d = dingCfg();
  const dt = dtoneCfg();
  const b = bbpsCfg();

  const providers: TelecomProviderInfo[] = [
    {
      id: "bbps",
      name: "BBPS India (NPCI Operating Unit)",
      coverage: "India — mobile prepaid/postpaid, DTH, fiber broadband & landline",
      environment: b.configured ? b.mode : "unconfigured",
      configured: b.configured,
      requiredEnv: ["BBPS_BASE_URL", "BBPS_API_KEY", "BBPS_AGENT_ID"],
      supportsIndiaBbps: true,
    },
    {
      id: "reloadly",
      name: "Reloadly Global Topups",
      coverage: "170+ countries · 900+ mobile operators & data bundles",
      environment: r.configured ? r.mode : "unconfigured",
      configured: r.configured,
      requiredEnv: ["RELOADLY_CLIENT_ID", "RELOADLY_CLIENT_SECRET"],
      supportsIndiaBbps: false,
    },
    {
      id: "ding",
      name: "Ding Connect",
      coverage: "150+ countries · 600+ telecom & bill-pay operators",
      environment: d.configured ? d.mode : "unconfigured",
      configured: d.configured,
      requiredEnv: ["DING_API_KEY"],
      supportsIndiaBbps: false,
    },
    {
      id: "dtone",
      name: "DT One Global Value",
      coverage: "160+ countries · mobile airtime, data, eSIM & vouchers",
      environment: dt.configured ? dt.mode : "unconfigured",
      configured: dt.configured,
      requiredEnv: ["DTONE_API_KEY", "DTONE_API_SECRET"],
      supportsIndiaBbps: false,
    },
  ];

  const anyLiveConnected = providers.some((p) => p.configured);
  return {
    anyLiveConnected,
    mode: anyLiveConnected ? "live_api" : "manual_queue",
    providers,
  };
}

export function pickLiveProviderForOrder(
  countryCode: string,
  _category?: string,
): Exclude<TelecomProviderId, "internal"> | null {
  const cc = countryCode.trim().toUpperCase();
  if (cc === "IN" && bbpsCfg().configured) return "bbps";
  if (reloadlyCfg().configured) return "reloadly";
  if (dingCfg().configured) return "ding";
  if (dtoneCfg().configured) return "dtone";
  return null;
}

// ── Reloadly OAuth2 Token Cache ──────────────────────────────────────────────
let reloadlyTokenCache: { token: string; audience: string; expiresAt: number } | null = null;

async function getReloadlyToken(): Promise<string> {
  const cfg = reloadlyCfg();
  if (!cfg.configured || !cfg.clientId || !cfg.clientSecret) {
    throw new Error("Reloadly credentials are not configured.");
  }
  if (
    reloadlyTokenCache &&
    reloadlyTokenCache.audience === cfg.baseUrl &&
    Date.now() < reloadlyTokenCache.expiresAt - 60_000
  ) {
    return reloadlyTokenCache.token;
  }

  const res = await outboundFetch("https://auth.reloadly.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "client_credentials",
      audience: cfg.baseUrl,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== "string") {
    throw new Error(String(data.message || data.error_description || `Reloadly auth failed (${res.status}).`));
  }
  const expiresIn = Math.max(300, Number(data.expires_in) || 3600);
  reloadlyTokenCache = {
    token: data.access_token,
    audience: cfg.baseUrl,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return data.access_token;
}

async function dispatchViaReloadly(req: LiveDispatchRequest): Promise<LiveDispatchResult> {
  const cfg = reloadlyCfg();
  try {
    const token = await getReloadlyToken();
    const { localDigits, dialDigits } = cleanPhoneDigits(req.dialCode, req.targetNumber);
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/com.reloadly.topups-v1+json",
      "Content-Type": "application/json",
    };

    // Detect operator via Reloadly live auto-detect endpoint.
    const detectUrl = `${cfg.baseUrl}/operators/auto-detect/phone/${encodeURIComponent(
      `${dialDigits}${localDigits}`,
    )}/countries/${encodeURIComponent(req.countryCode.toUpperCase())}?suggestedAmountsMap=false`;
    const detectRes = await outboundFetch(detectUrl, { method: "GET", headers });
    let operatorId: number | null = null;
    if (detectRes.ok) {
      const detected = (await detectRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (typeof detected.operatorId === "number") operatorId = detected.operatorId;
    }

    if (!operatorId) {
      const listRes = await outboundFetch(
        `${cfg.baseUrl}/operators/countries/${encodeURIComponent(req.countryCode.toUpperCase())}?size=50`,
        { method: "GET", headers },
      );
      const listData = (await listRes.json().catch(() => ([]))) as Array<Record<string, unknown>>;
      const needle = req.operatorName.toLowerCase().split(" ")[0] ?? "";
      const match =
        (Array.isArray(listData)
          ? listData.find((op) => String(op.name ?? "").toLowerCase().includes(needle))
          : undefined) ?? (Array.isArray(listData) ? listData[0] : undefined);
      if (match && typeof match.operatorId === "number") {
        operatorId = match.operatorId;
      }
    }

    if (!operatorId) {
      return {
        ok: false,
        provider: "reloadly",
        providerStatus: "OPERATOR_NOT_FOUND",
        providerMessage: `Reloadly could not auto-detect an operator for ${req.countryCode} (${req.operatorName}).`,
      };
    }

    const topupRes = await outboundFetch(`${cfg.baseUrl}/topups`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        operatorId,
        amount: Number(req.amountUsd.toFixed(2)),
        useLocalAmount: false,
        customIdentifier: req.orderRef,
        recipientEmail: req.customerEmail || undefined,
        recipientPhone: {
          countryCode: req.countryCode.toUpperCase(),
          number: localDigits,
        },
      }),
    });

    const data = (await topupRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!topupRes.ok) {
      return {
        ok: false,
        provider: "reloadly",
        providerStatus: String(data.errorCode || `HTTP_${topupRes.status}`),
        providerMessage: String(data.message || `Reloadly rejected top-up (${topupRes.status}).`),
      };
    }

    const txnId = String(data.transactionId ?? req.orderRef);
    const st = String(data.status ?? "SUCCESSFUL").toUpperCase();
    return {
      ok: true,
      provider: "reloadly",
      providerTxnId: txnId,
      providerStatus: st,
      providerMessage: `Submitted via Reloadly (${cfg.mode}) — Transaction ID ${txnId}.`,
      completed: st === "SUCCESSFUL" || st === "COMPLETED",
    };
  } catch (err) {
    return {
      ok: false,
      provider: "reloadly",
      providerStatus: "NETWORK_ERROR",
      providerMessage: err instanceof Error ? err.message : "Reloadly request failed.",
    };
  }
}

async function dispatchViaDing(req: LiveDispatchRequest): Promise<LiveDispatchResult> {
  const cfg = dingCfg();
  if (!cfg.configured || !cfg.apiKey) {
    return {
      ok: false,
      provider: "ding",
      providerStatus: "UNCONFIGURED",
      providerMessage: "DING_API_KEY is not configured.",
    };
  }
  try {
    const { e164Digits } = cleanPhoneDigits(req.dialCode, req.targetNumber);
    const headers = {
      api_key: cfg.apiKey,
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    const prodRes = await outboundFetch(
      `${cfg.baseUrl}/GetProducts?countryIsos=${encodeURIComponent(req.countryCode.toUpperCase())}&benefits=Mobile`,
      { method: "GET", headers },
    );
    const prodData = (await prodRes.json().catch(() => ({}))) as {
      Items?: Array<{ SkuCode?: string; ProviderCode?: string; Minimum?: { SendValue?: number }; Maximum?: { SendValue?: number } }>;
    };
    const items = Array.isArray(prodData.Items) ? prodData.Items : [];
    const amount = Number(req.amountUsd.toFixed(2));
    const chosen =
      items.find(
        (it) =>
          it.SkuCode &&
          (it.Minimum?.SendValue ?? 0) <= amount &&
          (it.Maximum?.SendValue ?? Infinity) >= amount,
      ) ?? items[0];

    if (!chosen?.SkuCode) {
      return {
        ok: false,
        provider: "ding",
        providerStatus: "PRODUCT_NOT_FOUND",
        providerMessage: `Ding Connect returned no eligible product SKU for ${req.countryCode}.`,
      };
    }

    const sendRes = await outboundFetch(`${cfg.baseUrl}/SendTransfer`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        SkuCode: chosen.SkuCode,
        SendValue: amount,
        AccountNumber: e164Digits,
        DistributorRef: req.orderRef,
        ValidateOnly: false,
      }),
    });

    const data = (await sendRes.json().catch(() => ({}))) as {
      ResultCode?: number;
      ErrorCodes?: Array<{ Code?: string; Context?: string }>;
      TransferRecord?: { TransferId?: { TransferRef?: string }; ProcessingState?: string };
    };

    const transferRef = data.TransferRecord?.TransferId?.TransferRef;
    if (!sendRes.ok || !transferRef || (data.ResultCode && data.ResultCode > 2)) {
      const firstErr = data.ErrorCodes?.[0];
      return {
        ok: false,
        provider: "ding",
        providerStatus: String(firstErr?.Code || `HTTP_${sendRes.status}`),
        providerMessage: String(firstErr?.Context || `Ding Connect rejected transfer (${sendRes.status}).`),
      };
    }

    const state = String(data.TransferRecord?.ProcessingState || "Complete");
    return {
      ok: true,
      provider: "ding",
      providerTxnId: transferRef,
      providerStatus: state.toUpperCase(),
      providerMessage: `Submitted via Ding Connect — Transfer Ref ${transferRef}.`,
      completed: state.toLowerCase() === "complete" || state.toLowerCase() === "completed",
    };
  } catch (err) {
    return {
      ok: false,
      provider: "ding",
      providerStatus: "NETWORK_ERROR",
      providerMessage: err instanceof Error ? err.message : "Ding Connect request failed.",
    };
  }
}

async function dispatchViaDtOne(req: LiveDispatchRequest): Promise<LiveDispatchResult> {
  const cfg = dtoneCfg();
  if (!cfg.configured || !cfg.apiKey || !cfg.apiSecret) {
    return {
      ok: false,
      provider: "dtone",
      providerStatus: "UNCONFIGURED",
      providerMessage: "DTONE_API_KEY and DTONE_API_SECRET are not configured.",
    };
  }
  try {
    const { e164Digits } = cleanPhoneDigits(req.dialCode, req.targetNumber);
    const basic = Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString("base64");
    const headers = {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    // Fetch matching product for target country.
    const prodRes = await outboundFetch(
      `${cfg.baseUrl}/products?country_iso_code=${encodeURIComponent(req.countryCode.toUpperCase())}&per_page=25`,
      { method: "GET", headers },
    );
    const prods = (await prodRes.json().catch(() => ([]))) as Array<{ id?: number; name?: string }>;
    const needle = req.operatorName.toLowerCase().split(" ")[0] ?? "";
    const chosen =
      (Array.isArray(prods) ? prods.find((p) => String(p.name ?? "").toLowerCase().includes(needle)) : undefined) ??
      (Array.isArray(prods) ? prods[0] : undefined);

    if (!chosen?.id) {
      return {
        ok: false,
        provider: "dtone",
        providerStatus: "PRODUCT_NOT_FOUND",
        providerMessage: `DT One returned no matching product for ${req.countryCode}.`,
      };
    }

    const txRes = await outboundFetch(`${cfg.baseUrl}/async/transactions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        external_id: req.orderRef,
        product_id: chosen.id,
        auto_confirm: true,
        credit_party_identifier: {
          mobile_number: `+${e164Digits}`,
        },
        beneficiary: {
          last_name: req.customerName.slice(0, 60),
        },
      }),
    });

    const data = (await txRes.json().catch(() => ({}))) as {
      id?: number;
      status?: { message?: string };
      errors?: Array<{ message?: string; code?: number }>;
    };

    if (!txRes.ok || !data.id) {
      const errMsg = data.errors?.[0]?.message || `DT One rejected transaction (${txRes.status}).`;
      return {
        ok: false,
        provider: "dtone",
        providerStatus: `HTTP_${txRes.status}`,
        providerMessage: errMsg,
      };
    }

    const st = String(data.status?.message || "SUBMITTED").toUpperCase();
    return {
      ok: true,
      provider: "dtone",
      providerTxnId: String(data.id),
      providerStatus: st,
      providerMessage: `Submitted via DT One (${cfg.mode}) — Transaction ID ${data.id}.`,
      completed: st.includes("COMPLET") || st.includes("SUCCESS"),
    };
  } catch (err) {
    return {
      ok: false,
      provider: "dtone",
      providerStatus: "NETWORK_ERROR",
      providerMessage: err instanceof Error ? err.message : "DT One request failed.",
    };
  }
}

async function dispatchViaBbps(req: LiveDispatchRequest): Promise<LiveDispatchResult> {
  const cfg = bbpsCfg();
  if (!cfg.configured || !cfg.apiKey) {
    return {
      ok: false,
      provider: "bbps",
      providerStatus: "UNCONFIGURED",
      providerMessage: "BBPS_BASE_URL (https), BBPS_API_KEY, and BBPS_AGENT_ID are required.",
    };
  }
  try {
    const { localDigits } = cleanPhoneDigits(req.dialCode, req.targetNumber);
    const res = await outboundFetch(`${cfg.baseUrl}/billpay`, {
      method: "POST",
      headers: {
        "X-Api-Key": cfg.apiKey,
        "X-Agent-Id": cfg.agentId,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        orderRef: req.orderRef,
        agentId: cfg.agentId,
        billerCategory: req.category,
        operatorCode: req.operatorCode,
        operatorName: req.operatorName,
        subscriberId: localDigits,
        amount: Number(req.amountLocal.toFixed(2)),
        currency: req.currency,
        customerName: req.customerName,
        customerEmail: req.customerEmail || undefined,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const txnId = String(data.txnRefId ?? data.transactionId ?? data.referenceId ?? "");
    const statusStr = String(data.status ?? "").toUpperCase();
    if (!res.ok || !txnId || statusStr === "FAILED" || statusStr === "FAILURE") {
      return {
        ok: false,
        provider: "bbps",
        providerStatus: statusStr || `HTTP_${res.status}`,
        providerMessage: String(data.message || data.error || `BBPS OU rejected billpay request (${res.status}).`),
      };
    }

    return {
      ok: true,
      provider: "bbps",
      providerTxnId: txnId,
      providerStatus: statusStr || "SUBMITTED",
      providerMessage: `Submitted via BBPS India — Txn Ref ${txnId}.`,
      completed: statusStr === "SUCCESS" || statusStr === "COMPLETED",
    };
  } catch (err) {
    return {
      ok: false,
      provider: "bbps",
      providerStatus: "NETWORK_ERROR",
      providerMessage: err instanceof Error ? err.message : "BBPS request failed.",
    };
  }
}

export async function dispatchRechargeLive(
  req: LiveDispatchRequest,
  forcedProvider?: Exclude<TelecomProviderId, "internal">,
): Promise<LiveDispatchResult> {
  const provider = forcedProvider ?? pickLiveProviderForOrder(req.countryCode, req.category);
  if (!provider) {
    return {
      ok: false,
      provider: "reloadly",
      providerStatus: "UNCONFIGURED",
      providerMessage:
        "No live telecom or BBPS API credentials are configured in environment secrets.",
    };
  }
  if (provider === "bbps") return dispatchViaBbps(req);
  if (provider === "reloadly") return dispatchViaReloadly(req);
  if (provider === "ding") return dispatchViaDing(req);
  return dispatchViaDtOne(req);
}
