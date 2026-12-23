import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { trpc } from "./trpc";
import { useAuth } from "./useAuth";
import { LANGUAGES, LANGUAGE_BY_CODE, isRtl, type Language } from "@shared/languages";

// ─────────────────────────────────────────────────────────────────────────────
// The app's international language layer (195 countries / 205 languages).
//
// Features:
//   1. Keeps the selected language in localStorage and syncs it to the
//      signed-in user's profile across devices.
//   2. Caches translations per language in localStorage for instant switching
//      and page navigation (backed permanently by PostgreSQL on the server).
//   3. Uses POST batch translation (no GET URL-length limits) with normalized
//      keys so multi-line JSX nodes always match server cache keys 1:1.
//   4. Guards against stale in-flight responses when switching languages fast.
//   5. Walks text nodes, placeholder/title/aria-label attributes, and <title>.
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY = "gcc_lang";
const CACHE_PREFIX = "gcc_i18n_v2_";
const MAX_LOCAL_CACHE_ENTRIES = 1200;
const CLIENT_BATCH_SIZE = 120;

/** Elements whose text is never translated. */
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE"]);
/** A code-like string (wallet ID, serial, IBAN, IATA, currency) — never translated. */
const CODE_LIKE = /^[A-Z0-9][A-Z0-9\-_/.:#]*$/;
const HAS_LETTER = /[A-Za-z]/;
/** Attributes that carry user-visible text. */
const TEXT_ATTRS = ["placeholder", "title", "aria-label"] as const;

interface I18nContextValue {
  lang: string;
  setLang: (code: string) => void;
  t: (text: string) => string;
  languages: Language[];
  ready: boolean;
  translating: boolean;
  translationError: string | null;
  clearTranslationError: () => void;
  userCountryCode: string | null;
  translatedCount: number;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function normKey(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function detectInitial(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGE_BY_CODE[saved]) return saved;
  } catch {
    /* storage blocked */
  }
  const nav = typeof navigator !== "undefined" ? navigator.language : "en";
  if (nav) {
    if (LANGUAGE_BY_CODE[nav]) return nav;
    const base = nav.split("-")[0];
    if (LANGUAGE_BY_CODE[base]) return base;
  }
  return "en";
}

function loadLocalDict(code: string): Record<string, string> {
  if (!code || code === "en") return {};
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${code}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function saveLocalDict(code: string, dict: Record<string, string>): void {
  if (!code || code === "en") return;
  try {
    const entries = Object.entries(dict);
    const trimmed =
      entries.length > MAX_LOCAL_CACHE_ENTRIES
        ? Object.fromEntries(entries.slice(entries.length - MAX_LOCAL_CACHE_ENTRIES))
        : dict;
    localStorage.setItem(`${CACHE_PREFIX}${code}`, JSON.stringify(trimmed));
  } catch {
    /* quota full or private browsing — rely on server cache */
  }
}

/** Should this string be sent for translation? */
function translatable(s: string): boolean {
  const k = normKey(s);
  if (k.length < 2 || k.length > 1200) return false;
  if (!HAS_LETTER.test(k)) return false;
  if (CODE_LIKE.test(k)) return false;
  return true;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const translateBatch = trpc.i18n.translateBatch.useMutation();
  const setMyLanguage = trpc.i18n.setMyLanguage.useMutation();

  const [lang, setLangState] = useState<string>(() => detectInitial());
  const initialDictRef = useRef<Record<string, string> | null>(null);
  if (initialDictRef.current === null) {
    initialDictRef.current = loadLocalDict(lang);
  }
  const [ready, setReady] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translatedCount, setTranslatedCount] = useState<number>(() =>
    Object.keys(initialDictRef.current ?? {}).length,
  );

  // Dictionary and bookkeeping Refs for idempotent DOM updates.
  const langRef = useRef<string>(lang);
  const generationRef = useRef<number>(0);
  const dictRef = useRef<Record<string, string>>(initialDictRef.current);
  const pendingRef = useRef<Set<string>>(new Set());
  const attemptsRef = useRef<Map<string, number>>(new Map());
  const inflightRef = useRef(false);
  const textOriginals = useRef<Map<Text, string>>(new Map());
  const lastApplied = useRef<WeakMap<Text, string>>(new WeakMap());
  const attrOriginals = useRef<Map<Element, Record<string, string>>>(new Map());
  const titleOriginal = useRef<string | null>(null);
  const frameRef = useRef<number | null>(null);
  const translateMutateRef = useRef(translateBatch.mutateAsync);
  translateMutateRef.current = translateBatch.mutateAsync;
  const setMyLanguageMutateRef = useRef(setMyLanguage.mutate);
  setMyLanguageMutateRef.current = setMyLanguage.mutate;

  // Keep langRef synced for async guards.
  langRef.current = lang;

  // Load saved profile language & country for signed-in users.
  const prefs = trpc.i18n.myPreferences.useQuery(undefined, { enabled: Boolean(user) });
  const profileLang = prefs.data?.language ?? null;
  const userCountryCode = prefs.data?.countryCode ?? null;
  const adoptedRef = useRef(false);

  const restoreOriginals = useCallback(() => {
    for (const [node, src] of textOriginals.current) {
      if (node.isConnected && node.nodeValue !== src) node.nodeValue = src;
    }
    for (const [el, store] of attrOriginals.current) {
      if (!el.isConnected) continue;
      for (const [attr, val] of Object.entries(store)) el.setAttribute(attr, val);
    }
    if (titleOriginal.current && document.title !== titleOriginal.current) {
      document.title = titleOriginal.current;
    }
  }, []);

  const applyLanguageLocally = useCallback(
    (code: string) => {
      if (!LANGUAGE_BY_CODE[code]) return;
      generationRef.current += 1;
      restoreOriginals();
      langRef.current = code;
      setLangState(code);
      setTranslationError(null);
      setTranslating(false);
      inflightRef.current = false;

      try {
        localStorage.setItem(STORAGE_KEY, code);
      } catch {
        /* ignore */
      }

      const cached = loadLocalDict(code);
      dictRef.current = cached;
      setTranslatedCount(Object.keys(cached).length);
      pendingRef.current = new Set();
      attemptsRef.current = new Map();
      textOriginals.current = new Map();
      lastApplied.current = new WeakMap();
      attrOriginals.current = new Map();
      titleOriginal.current = null;
    },
    [restoreOriginals],
  );

  useEffect(() => {
    if (adoptedRef.current || !profileLang) return;
    adoptedRef.current = true;
    if (LANGUAGE_BY_CODE[profileLang] && profileLang !== lang) {
      applyLanguageLocally(profileLang);
    }
  }, [profileLang, lang, applyLanguageLocally]);

  const setLang = useCallback(
    (code: string) => {
      if (!LANGUAGE_BY_CODE[code]) return;
      applyLanguageLocally(code);
      if (user) {
        setMyLanguageMutateRef.current({ lang: code });
      }
    },
    [applyLanguageLocally, user],
  );

  const clearTranslationError = useCallback(() => setTranslationError(null), []);

  // Direction + document language metadata.
  useEffect(() => {
    const rtl = isRtl(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
    document.documentElement.classList.toggle("lang-rtl", rtl);
  }, [lang]);

  const t = useCallback(
    (text: string) => {
      if (lang === "en") return text;
      return dictRef.current[normKey(text)] ?? text;
    },
    [lang],
  );

  const scheduleRef = useRef<() => void>(() => {});

  /** One pass over the DOM: apply cached translations and queue missing strings. */
  const runPass = useCallback(() => {
    const activeLang = langRef.current;
    if (activeLang === "en") {
      setTranslating(false);
      setReady(true);
      return;
    }

    const dict = dictRef.current;
    const unknown = new Set<string>();

    const consider = (raw: string): string | null => {
      const k = normKey(raw);
      if (!translatable(k)) return null;
      const hit = dict[k];
      if (hit) return hit;
      if (!pendingRef.current.has(k)) unknown.add(k);
      return null;
    };

    // 1. Text nodes.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = (node as Text).parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest("[data-no-i18n]")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes: Text[] = [];
    let n: Node | null = walker.nextNode();
    while (n) {
      nodes.push(n as Text);
      n = walker.nextNode();
    }

    for (const node of nodes) {
      const current = node.nodeValue ?? "";
      const last = lastApplied.current.get(node);
      if (last !== undefined && current !== last) {
        textOriginals.current.set(node, current);
      }
      if (!textOriginals.current.has(node)) {
        textOriginals.current.set(node, current);
      }
      const src = textOriginals.current.get(node) ?? current;

      if (!translatable(src)) continue;
      const translated = consider(src);
      if (translated) {
        const lead = src.match(/^\s*/)?.[0] ?? "";
        const trail = src.match(/\s*$/)?.[0] ?? "";
        const next = `${lead}${translated}${trail}`;
        if (current !== next) node.nodeValue = next;
        lastApplied.current.set(node, next);
      } else {
        lastApplied.current.set(node, current);
      }
    }

    // 2. Text-bearing attributes.
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      if (el.closest("[data-no-i18n]")) continue;
      let store = attrOriginals.current.get(el);
      for (const attr of TEXT_ATTRS) {
        const val = el.getAttribute(attr);
        if (!val) continue;
        if (!store) {
          store = {};
          attrOriginals.current.set(el, store);
        }
        if (store[attr] === undefined) store[attr] = val;
        const src = store[attr];
        if (!translatable(src)) continue;
        const translated = consider(src);
        if (translated) {
          const lead = src.match(/^\s*/)?.[0] ?? "";
          const trail = src.match(/\s*$/)?.[0] ?? "";
          const next = `${lead}${translated}${trail}`;
          if (val !== next) el.setAttribute(attr, next);
        }
      }
    }

    // 3. Document title.
    if (document.title) {
      if (titleOriginal.current === null) titleOriginal.current = document.title;
      const src = titleOriginal.current;
      if (translatable(src)) {
        const translated = consider(src);
        if (translated && document.title !== translated) {
          document.title = translated;
        }
      }
    }

    // 4. Ask the server via POST batch mutation for anything not yet translated.
    if (unknown.size > 0 && !inflightRef.current) {
      const targetLang = activeLang;
      const gen = generationRef.current;
      const texts = Array.from(unknown).slice(0, CLIENT_BATCH_SIZE);
      for (const s of texts) pendingRef.current.add(s);
      inflightRef.current = true;
      setTranslating(true);

      translateMutateRef
        .current({ lang: targetLang, texts })
        .then((res) => {
          if (generationRef.current !== gen || langRef.current !== targetLang) return;
          const map = res?.translations ?? {};
          let added = 0;
          for (const [source, target] of Object.entries(map)) {
            const k = normKey(source);
            if (target && dictRef.current[k] !== target) {
              dictRef.current[k] = target;
              added++;
            }
          }
          if (added > 0) {
            setTranslationError(null);
            saveLocalDict(targetLang, dictRef.current);
            setTranslatedCount(Object.keys(dictRef.current).length);
          } else if (res?.error) {
            setTranslationError("Translation service temporarily unavailable. Showing English fallback.");
          }
        })
        .catch(() => {
          if (generationRef.current !== gen || langRef.current !== targetLang) return;
          for (const s of texts) pendingRef.current.delete(s);
          setTranslationError("Translation request failed. Will retry automatically.");
        })
        .finally(() => {
          if (generationRef.current !== gen || langRef.current !== targetLang) return;
          inflightRef.current = false;
          for (const s of texts) {
            if (dictRef.current[s]) {
              pendingRef.current.delete(s);
              continue;
            }
            const tries = (attemptsRef.current.get(s) ?? 0) + 1;
            attemptsRef.current.set(s, tries);
            if (tries >= 2) pendingRef.current.add(s);
          }
          setTranslating(false);
          setReady(true);
          scheduleRef.current();
        });
    } else if (!inflightRef.current) {
      setTranslating(false);
      setReady(true);
    }
  }, []);

  const schedule = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      runPass();
    });
  }, [runPass]);

  scheduleRef.current = schedule;

  // Trigger a pass when language changes.
  useEffect(() => {
    schedule();
  }, [lang, schedule]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      if (langRef.current === "en") return;
      schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [schedule]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t,
      languages: LANGUAGES,
      ready,
      translating,
      translationError,
      clearTranslationError,
      userCountryCode,
      translatedCount,
    }),
    [
      lang,
      setLang,
      t,
      ready,
      translating,
      translationError,
      clearTranslationError,
      userCountryCode,
      translatedCount,
    ],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within <I18nProvider>");
  return ctx;
}
