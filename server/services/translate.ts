// ─────────────────────────────────────────────────────────────────────────────
// Machine translation for the Global Consumer Coin (195 countries / 205 langs).
//
// Every English string rendered across the wallet, admin console, flights,
// fuel stations, hotels, and cabs platforms is translated on demand and cached
// permanently in PostgreSQL (`translations`):
//
//   1. Check PostgreSQL cache first (instant hit for repeat views & users).
//   2. Translate only uncached strings server-side via Gemini Interactions API
//      with strict structured JSON output matching input array order 1:1.
//   3. Persist freshly translated pairs cleanly (deduplicated against existing
//      rows) so each (lang, source) string is translated only once.
//   4. Preserve banking, aviation, brand, and ISO codes intact.
// ─────────────────────────────────────────────────────────────────────────────
import { GoogleGenAI } from "@google/genai";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../_core/db";
import { outboundFetch } from "../_core/fetch";
import { translations } from "../../drizzle/schema";
import { LANGUAGES, LANGUAGE_BY_CODE } from "../../shared/languages";
import { COUNTRIES } from "../../shared/gcc";

const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
const GEMINI_MODEL = "gemini-3.5-flash-lite";

/** Strings per Gemini structured-JSON batch call. */
const CHUNK = 40;
/** Max parallel batch calls per request to stay responsive and avoid bursts. */
const CONCURRENCY = 3;
/** Longest single string we will translate. */
const MAX_LEN = 1200;
/** Max strings accepted in a single request. */
const MAX_STRINGS = 400;

export type TranslationMap = Record<string, string>;

export interface TranslateResult {
  translations: TranslationMap;
  cachedCount: number;
  freshCount: number;
  failedCount: number;
  provider: "cache" | "gemini" | "legacy" | "none";
  error: string | null;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: ["items"],
} as const;

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return aiClient;
}

/** Normalise a string to the cache key: trimmed, whitespace collapsed. */
function key(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== "object") return "";
  const obj = interaction as {
    output_text?: unknown;
    steps?: unknown;
    outputs?: unknown;
  };
  // @google/genai v2+ provides `output_text` directly.
  if (typeof obj.output_text === "string" && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }
  // Inspect `steps` for `model_output` entries.
  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i] as { type?: string; content?: unknown } | undefined;
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j--) {
          const part = step.content[j] as { type?: string; text?: string } | undefined;
          if (part?.type === "text" && typeof part.text === "string" && part.text.trim()) {
            return part.text;
          }
        }
      }
    }
  }
  // Legacy `outputs` shape fallback.
  if (Array.isArray(obj.outputs)) {
    for (let i = obj.outputs.length - 1; i >= 0; i--) {
      const out = obj.outputs[i] as { type?: string; text?: string } | undefined;
      if (out?.type === "text" && typeof out.text === "string" && out.text.trim()) {
        return out.text;
      }
    }
  }
  return "";
}

function parseTranslationArray(raw: string): string[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as { items?: unknown };
    if (parsed && Array.isArray(parsed.items)) {
      return parsed.items.map((item) => (typeof item === "string" ? item : String(item ?? "")));
    }
  } catch {
    // Strip markdown code fence if the model wrapped JSON unexpectedly.
    const fenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      const parsed = JSON.parse(fenced) as { items?: unknown };
      if (parsed && Array.isArray(parsed.items)) {
        return parsed.items.map((item) => (typeof item === "string" ? item : String(item ?? "")));
      }
    } catch {
      return null;
    }
  }
  return null;
}

function buildSystemInstruction(lang: string): string {
  const meta = LANGUAGE_BY_CODE[lang];
  const label = meta
    ? `${meta.name} (native endonym: ${meta.native}, BCP-47 code: ${meta.code}${meta.rtl ? ", right-to-left script" : ""})`
    : `language code "${lang}"`;

  return [
    `You are an expert banking, fintech, and global travel UI translator.`,
    `Translate every English UI string in the provided JSON array into ${label}.`,
    `Rules:`,
    `- Return a JSON object matching {"items": [...]} with EXACTLY the same number of elements and exact same order as the input array.`,
    `- Use authentic, natural, formal-professional terminology appropriate for an international banking wallet, flight booking, fuel station, hotel booking, and ride-hailing platform.`,
    `- Preserve brand names, acronyms, codes, tickers, URLs, emails, and numeric formats intact when appropriate: Global Consumer Coin, GCC, IBAN, SWIFT, BIC, PNR, OTP, PIN, QR, UPI, KYC, AML, ISO, EV, CO2, IATA, ICAO, USD, EUR, GBP, INR, Ola, Uber, Lyft, Grab, DiDi, Bolt, Careem, BluSmart, Rapido, Paytm, Razorpay, BHIM.`,
    `- Preserve punctuation, leading/trailing meaning, symbols (%, $, +, -, ·, /), and template variables ({...}) faithfully.`,
    `- Write strictly in the target language's authentic native writing system; NEVER mix characters from unrelated scripts (e.g., never mix Burmese/Khmer/Thai into Tibetan/Dzongkha, or Hebrew/Latin into Thaana/Dhivehi except preserved acronyms like GCC).`,
    `- Never add explanations, notes, numbering, or extra array items. Output strictly valid JSON.`,
  ].join("\n");
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /429|500|502|503|504|rate|quota|timeout|temporar|overloaded|ECONNRESET/i.test(msg);
}

/** Translate one chunk with Gemini; splits in half if returned array length mismatches. */
async function translateChunkWithGemini(
  client: GoogleGenAI,
  chunk: string[],
  lang: string,
  systemInstruction: string,
): Promise<TranslationMap> {
  if (chunk.length === 0) return {};

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const interaction = await client.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        system_instruction: systemInstruction,
        input: JSON.stringify(chunk),
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: RESPONSE_SCHEMA as unknown as Record<string, unknown>,
        },
      });

      const text = extractTextFromInteraction(interaction);
      const items = parseTranslationArray(text);

      if (items && items.length === chunk.length) {
        const map: TranslationMap = {};
        for (let i = 0; i < chunk.length; i++) {
          const translated = items[i]?.trim();
          if (translated && translated.length > 0) {
            map[chunk[i]] = translated;
          }
        }
        return map;
      }

      // Only split recursively when the model returned a valid JSON array with a
      // mismatched count (never explode calls on empty/unparseable responses).
      if (items && items.length > 0 && chunk.length > 1) {
        const mid = Math.ceil(chunk.length / 2);
        const [left, right] = await Promise.all([
          translateChunkWithGemini(client, chunk.slice(0, mid), lang, systemInstruction),
          translateChunkWithGemini(client, chunk.slice(mid), lang, systemInstruction),
        ]);
        return { ...left, ...right };
      }

      throw new Error(`Translation response parse/length failure for ${lang}`);
    } catch (err) {
      lastErr = err;
      if (attempt < 2 && isRetryableError(err)) {
        await sleep(400 * (attempt + 1) + Math.floor(Math.random() * 150));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr ?? new Error("Translation failed");
}

/** Secondary fallback using MyMemory free translation API (per-string, bounded). */
async function translateChunkMyMemory(chunk: string[], lang: string): Promise<TranslationMap> {
  const map: TranslationMap = {};
  const targetLang = lang === "zh" ? "zh-CN" : lang;
  const settled = await runWithConcurrency(chunk, 4, async (source) => {
    const params = new URLSearchParams();
    params.set("q", source);
    params.set("langpair", `en|${targetLang}`);
    const res = await outboundFetch(`${MYMEMORY_ENDPOINT}?${params.toString()}`, {
      timeoutMs: 10_000,
      headers: { accept: "application/json" },
    });
    if (!res.ok) throw new Error(`mymemory returned ${res.status}`);
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    const translated = data?.responseData?.translatedText?.trim();
    if (translated && translated.length > 0 && data.responseStatus === 200) {
      return [source, translated] as const;
    }
    return null;
  });
  for (const r of settled) {
    if (r.status === "fulfilled" && r.value) {
      map[r.value[0]] = r.value[1];
    }
  }
  return map;
}

/** Run async tasks over `items` with bounded concurrency. */
async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) return;
      try {
        results[idx] = { status: "fulfilled", value: await fn(items[idx]) };
      } catch (reason) {
        results[idx] = { status: "rejected", reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/** Persist fresh rows cleanly while preventing duplicate `(lang, source)` entries. */
async function persistTranslations(
  lang: string,
  freshMap: TranslationMap,
): Promise<void> {
  const entries = Object.entries(freshMap);
  if (entries.length === 0) return;

  try {
    const sources = entries.map(([source]) => source);
    const existing = await db
      .select({ source: translations.source })
      .from(translations)
      .where(and(eq(translations.lang, lang), inArray(translations.source, sources)));
    const existingSet = new Set(existing.map((r) => r.source));

    const toInsert = entries
      .filter(([source, target]) => !existingSet.has(source) && target.trim().length > 0)
      .map(([source, target]) => ({ lang, source, target }));

    if (toInsert.length > 0) {
      await db.insert(translations).values(toInsert);
    }
  } catch (err) {
    console.warn("[i18n] Failed to persist cached translations:", err instanceof Error ? err.message : err);
  }
}

/**
 * Translate a list of strings into `lang`, returning full metadata (counts,
 * provider, and any upstream error if translation could not complete).
 */
export async function translateStringsWithMeta(
  texts: string[],
  lang: string,
): Promise<TranslateResult> {
  const resultMap: TranslationMap = {};
  if (!lang || lang === "en") {
    return {
      translations: resultMap,
      cachedCount: 0,
      freshCount: 0,
      failedCount: 0,
      provider: "none",
      error: null,
    };
  }

  // Deduplicate and normalise.
  const wanted: string[] = [];
  const seen = new Set<string>();
  for (const raw of texts) {
    if (typeof raw !== "string") continue;
    const k = key(raw);
    if (!k || k.length > MAX_LEN) continue;
    if (seen.has(k)) continue;
    seen.add(k);
    wanted.push(k);
    if (wanted.length >= MAX_STRINGS) break;
  }

  if (wanted.length === 0) {
    return {
      translations: resultMap,
      cachedCount: 0,
      freshCount: 0,
      failedCount: 0,
      provider: "none",
      error: null,
    };
  }

  // 1. Database cache lookup.
  const have = new Set<string>();
  try {
    const cached = await db
      .select({ source: translations.source, target: translations.target })
      .from(translations)
      .where(and(eq(translations.lang, lang), inArray(translations.source, wanted)));
    for (const row of cached) {
      if (row.target && row.target.trim().length > 0) {
        resultMap[row.source] = row.target;
        have.add(row.source);
      }
    }
  } catch (err) {
    console.warn("[i18n] Cache lookup failed:", err instanceof Error ? err.message : err);
  }

  const cachedCount = have.size;
  const missing = wanted.filter((t) => !have.has(t));

  if (missing.length === 0) {
    return {
      translations: resultMap,
      cachedCount,
      freshCount: 0,
      failedCount: 0,
      provider: "cache",
      error: null,
    };
  }

  // 2. Translate uncached strings via Gemini (or legacy endpoint if no key).
  const chunks: string[][] = [];
  for (let i = 0; i < missing.length; i += CHUNK) {
    chunks.push(missing.slice(i, i + CHUNK));
  }

  const gemini = getGeminiClient();
  const systemInstruction = gemini ? buildSystemInstruction(lang) : "";
  let provider: "gemini" | "legacy" = gemini ? "gemini" : "legacy";

  const settled = await runWithConcurrency(chunks, CONCURRENCY, async (chunk) => {
    if (gemini) {
      try {
        return await translateChunkWithGemini(gemini, chunk, lang, systemInstruction);
      } catch (geminiErr) {
        // Fallback to MyMemory if Gemini is temporarily rate-limited or fails.
        console.warn(
          `[i18n] Gemini chunk failed for ${lang}, trying MyMemory fallback:`,
          geminiErr instanceof Error ? geminiErr.message : geminiErr,
        );
        const fb = await translateChunkMyMemory(chunk, lang);
        if (Object.keys(fb).length > 0) {
          provider = "legacy";
          return fb;
        }
        throw geminiErr;
      }
    }
    return translateChunkMyMemory(chunk, lang);
  });

  const freshMap: TranslationMap = {};
  let firstError: string | null = null;
  let failedCount = 0;

  for (let i = 0; i < settled.length; i++) {
    const outcome = settled[i];
    if (outcome.status === "fulfilled") {
      for (const [source, target] of Object.entries(outcome.value)) {
        resultMap[source] = target;
        freshMap[source] = target;
      }
      const chunkMissing = chunks[i].length - Object.keys(outcome.value).length;
      if (chunkMissing > 0) failedCount += chunkMissing;
    } else {
      failedCount += chunks[i].length;
      if (!firstError) {
        const msg = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
        firstError = msg;
        console.error(`[i18n] ${provider} translation chunk failed for ${lang}:`, msg);
      }
    }
  }

  // 3. Persist fresh translations in PostgreSQL.
  const freshCount = Object.keys(freshMap).length;
  if (freshCount > 0) {
    await persistTranslations(lang, freshMap);
  }

  return {
    translations: resultMap,
    cachedCount,
    freshCount,
    failedCount,
    provider,
    error: freshCount === 0 && cachedCount === 0 && firstError ? firstError : null,
  };
}

/** Backwards-compatible map-only translator for GET callers. */
export async function translateStrings(texts: string[], lang: string): Promise<TranslationMap> {
  const res = await translateStringsWithMeta(texts, lang);
  return res.translations;
}

/** Translation coverage summary across the 195-country language registry. */
export async function getTranslationCoverage(): Promise<{
  totalCountries: number;
  totalLanguages: number;
  cachedLanguagesCount: number;
  cachedStringsCount: number;
  topLanguages: { lang: string; count: number }[];
}> {
  try {
    const [totals] = await db
      .select({
        cachedStringsCount: sql<number>`count(*)::int`,
        cachedLanguagesCount: sql<number>`count(distinct ${translations.lang})::int`,
      })
      .from(translations);

    const topRows = await db
      .select({
        lang: translations.lang,
        count: sql<number>`count(*)::int`,
      })
      .from(translations)
      .groupBy(translations.lang)
      .orderBy(sql`count(*) desc`)
      .limit(12);

    return {
      totalCountries: COUNTRIES.length,
      totalLanguages: LANGUAGES.length,
      cachedLanguagesCount: Number(totals?.cachedLanguagesCount ?? 0),
      cachedStringsCount: Number(totals?.cachedStringsCount ?? 0),
      topLanguages: topRows.map((r) => ({ lang: r.lang, count: Number(r.count) })),
    };
  } catch {
    return {
      totalCountries: COUNTRIES.length,
      totalLanguages: LANGUAGES.length,
      cachedLanguagesCount: 0,
      cachedStringsCount: 0,
      topLanguages: [],
    };
  }
}

/** True when the code is one the app knows how to translate into. */
export function isSupportedLanguage(code: string): boolean {
  return code === "en" || Boolean(LANGUAGE_BY_CODE[code]);
}
