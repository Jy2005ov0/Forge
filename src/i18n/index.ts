import { actions, getState, useStore } from "../lib/store";
import type { Dict, Lang } from "./dict";

// Malay and Chinese load only when needed: someone using English never downloads or parses them.
let DICTS: Partial<Record<Lang, Dict>> = {};
let loading: Promise<void> | null = null;
export function loadTranslations(): Promise<void> {
  loading ??= import("./dict").then((m) => {
    DICTS = m.DICTS;
  });
  return loading;
}
/** Change the language once its words have loaded, so nothing flashes in English first. */
export async function chooseLanguage(lang: Lang) {
  if (lang !== "en") await loadTranslations();
  actions.setLanguage(lang);
}

export type { Lang };

export const LANGUAGES: { value: Lang; label: string; locale: string }[] = [
  { value: "en", label: "English", locale: "en-MY" },
  { value: "ms", label: "Bahasa Melayu", locale: "ms-MY" },
  { value: "zh", label: "中文", locale: "zh-CN" },
];

/**
 * Translate an English UI string. The English text is the key, so untranslated strings
 * still read correctly. `{name}` placeholders are filled from `params`.
 */
/** A word that means something else on its own ("Back" the muscles, not "go back"): looks up "Back (muscle)" first. */
export function tIn(context: string, s: string): string {
  const lang = getState().language ?? "en";
  return lang === "en" ? s : (DICTS[lang]?.[`${s} (${context})`] ?? DICTS[lang]?.[s] ?? s);
}

export function t(s: string, params?: Record<string, string | number>): string {
  const lang = getState().language ?? "en";
  const out = lang === "en" ? s : (DICTS[lang]?.[s] ?? s);
  return params ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : out;
}

/** Re-render the calling component when the language changes. */
export function useLanguage() {
  return useStore((s) => s.language ?? "en");
}

/** Locale for dates and numbers in the chosen language. */
export function locale() {
  return LANGUAGES.find((l) => l.value === getState().language)?.locale ?? "en-MY";
}
