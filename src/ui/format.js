import { t, localeTag } from "../i18n/index.js";

export const int = (n) => Math.round(n).toLocaleString(localeTag());
export const dec = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : t("format.emDash"));
export const pct = (x) => `${Math.round(x * 100)}%`;

// Machine load status: red over 100%, amber over 85%, green otherwise.
export const loadStatus = (load) => (load > 1 ? "bad" : load > 0.85 ? "warn" : "good");

export function storageStatus(k) {
  if (k.overflow > 0 || k.peakWaiting > k.capacity) return "bad";
  if (k.peakWaiting > k.capacity * 0.85) return "warn";
  return "good";
}

export function statusWord(s) {
  return t(`status.${s}`);
}
