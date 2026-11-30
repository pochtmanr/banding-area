// Lightweight EN/DE i18n. Nested message objects; keys are dotted paths.
// Default (basic) locale is German; a manual EN/DE choice still persists in localStorage.

import en from "./en.js";
import de from "./de.js";

export const LOCALES = [
  { id: "de", label: "DE", name: "Deutsch" },
  { id: "en", label: "EN", name: "English" },
];

const CATALOGS = { en, de };
const STORAGE_KEY = "banding-locale";
const DEFAULT_LOCALE = "de";

let locale = detectLocale();
const listeners = new Set();

function detectLocale() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "de") return saved;
  } catch {
    /* private mode */
  }
  return DEFAULT_LOCALE;
}

function lookup(dict, path) {
  const parts = path.split(".");
  let cur = dict;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return typeof cur === "string" ? cur : undefined;
}

/** Interpolate `{name}` placeholders. */
export function format(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => (params[k] != null ? String(params[k]) : `{${k}}`));
}

export function getLocale() {
  return locale;
}

export function setLocale(next) {
  if (next !== "en" && next !== "de") return;
  if (next === locale) return;
  locale = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  applyDocumentLang();
  for (const fn of listeners) fn(locale);
}

export function subscribeLocale(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, params) {
  const raw = lookup(CATALOGS[locale], key) ?? lookup(en, key) ?? key;
  return format(raw, params);
}

/** BCP 47 tag for dates/numbers. */
export function localeTag() {
  return locale === "de" ? "de-DE" : "en-GB";
}

export function applyDocumentLang() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  const title = t("app.documentTitle");
  if (title && title !== "app.documentTitle") document.title = title;
}

// Sync <html lang> and boot splash copy as early as this module loads.
applyDocumentLang();

// React hook without importing react in every consumer path for non-UI modules.
import { useSyncExternalStore } from "react";

export function useLocale() {
  return useSyncExternalStore(subscribeLocale, getLocale, () => DEFAULT_LOCALE);
}

export function useT() {
  const loc = useLocale();
  return (key, params) => {
    void loc; // re-render when locale changes
    return t(key, params);
  };
}
