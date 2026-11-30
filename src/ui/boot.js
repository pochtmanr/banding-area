// Boot splash controller. No dependencies (only the lazy Scene import); drives the inline splash in index.html (#boot).
//
// Stages, in the order they usually finish:
//   app    – React has mounted the shell
//   engine – the 3D chunk (Scene.jsx + three + r3f) has downloaded
//   fonts  – the UI webfonts are ready (or gave up)
//   frame  – the scene has rendered its first frames (src/scene/Ready.jsx)
//
// Every call is idempotent, so React StrictMode double effects and HMR re-runs are harmless.

import { t, applyDocumentLang } from "../i18n/index.js";

const STAGES = ["app", "engine", "fonts", "frame"];
const SLOW_AFTER_MS = 8000; // show the "slow connection" hint
const GIVE_UP_AFTER_MS = 25000; // reveal the UI anyway; the stage keeps its own skeleton
const FONT_TIMEOUT_MS = 3000; // fonts use font-display: swap, never block on them for long
const FADE_MS = 320;
const APP_THEME_COLOR = "#E4E6E3"; // the app's html/body background in index.html

const hasDOM = typeof window !== "undefined" && typeof document !== "undefined";
const done = new Set();
let dismissed = false;
let timersStarted = false;

const el = () => (hasDOM ? document.getElementById("boot") : null);
const reducedMotion = () =>
  hasDOM && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Measure from navigation start, so a slow HTML/JS download counts towards the timeouts.
const sinceStart = () => (hasDOM && window.performance ? performance.now() : 0);

function stageStatus(stage) {
  return t(`boot.stage.${stage}`);
}

export function syncBootCopy() {
  const root = el();
  if (!root) return;
  applyDocumentLang();
  const h1 = root.querySelector(".boot-title");
  if (h1) h1.textContent = t("boot.title");
  const sub = root.querySelector(".boot-sub");
  if (sub) sub.textContent = t("boot.subtitle");
  const bar = root.querySelector(".boot-bar");
  if (bar) bar.setAttribute("aria-label", t("boot.progressAria"));
  const slow = root.querySelector(".boot-slow");
  if (slow) slow.textContent = t("boot.slow");
  const noscript = root.querySelector(".boot-noscript");
  if (noscript) noscript.textContent = t("boot.noscript");
  render();
}

function render() {
  const root = el();
  if (!root || dismissed) return;
  const p = done.size >= STAGES.length ? 1 : 0.08 + (0.92 * done.size) / STAGES.length;
  root.style.setProperty("--p", p.toFixed(3));
  const bar = root.querySelector(".boot-bar");
  if (bar) bar.setAttribute("aria-valuenow", String(Math.round(p * 100)));
  const next = STAGES.find((s) => !done.has(s));
  const status = root.querySelector(".boot-status");
  if (status) {
    if (next) status.textContent = stageStatus(next);
    else if (done.size >= STAGES.length) status.textContent = t("boot.status");
  }
}

function dismiss() {
  if (dismissed) return;
  dismissed = true;
  const root = el();
  if (!root) return;
  root.setAttribute("aria-hidden", "true");
  // Removing aria-busy also drops the navy html/body background the splash uses (see index.html).
  document.documentElement.removeAttribute("aria-busy");
  // The splash is navy; the app is concrete. Hand the browser chrome back to the app colour.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", APP_THEME_COLOR);
  const remove = () => root.remove();
  if (reducedMotion()) return remove();
  // Let the bar visibly reach 100% before fading.
  root.style.setProperty("--p", "1");
  window.setTimeout(() => {
    root.classList.add("is-out");
    root.addEventListener("transitionend", remove, { once: true });
    window.setTimeout(remove, FADE_MS + 200); // transitionend is not guaranteed (hidden tab, Safari)
  }, 140);
}

function startTimers() {
  if (timersStarted || !hasDOM) return;
  timersStarted = true;
  const t0 = sinceStart();
  window.setTimeout(() => el()?.classList.add("is-slow"), Math.max(0, SLOW_AFTER_MS - t0));
  window.setTimeout(dismiss, Math.max(0, GIVE_UP_AFTER_MS - t0));
}

function watchFonts() {
  const fonts = hasDOM ? document.fonts : null;
  if (!fonts || typeof fonts.load !== "function") return markBoot("fonts");
  const loads = ['400 1em "Barlow"', '600 1em "Barlow"', '600 1em "Barlow Condensed"'].map((f) =>
    fonts.load(f).catch(() => null)
  );
  const ready = Promise.all(loads).then(() => fonts.ready);
  const timeout = new Promise((r) => window.setTimeout(r, FONT_TIMEOUT_MS));
  Promise.race([ready, timeout]).then(
    () => markBoot("fonts"),
    () => markBoot("fonts")
  );
}

/** Mark a boot stage as finished: "app" | "engine" | "fonts" | "frame". */
export function markBoot(stage) {
  if (!STAGES.includes(stage) || done.has(stage)) return;
  done.add(stage);
  if (stage === "app") watchFonts(); // @font-face rules are in the document once React has mounted
  render();
  if (done.size === STAGES.length) dismiss();
}

/** The 3D view cannot start (no WebGL, chunk failed, render error). The stage shows its own
 * message, so the splash simply gets out of the way and the rest of the UI stays usable. */
export function bootFailed(message) {
  if (message && typeof console !== "undefined") console.warn("[boot]", message);
  const status = el()?.querySelector(".boot-status");
  if (status && message) status.textContent = message;
  dismiss();
}

/** One shared download of the 3D chunk (Scene.jsx + three + r3f + drei). main.jsx calls it before
 * React renders so the chunk downloads in parallel with React; App.jsx's lazy() reuses the promise.
 * `force` starts a fresh import (the Retry button). */
let scenePromise = null;
export function loadScene(force = false) {
  if (!scenePromise || force) {
    scenePromise = import("../scene/Scene.jsx").then((m) => {
      markBoot("engine");
      return m;
    });
    // Keep an early failure from being an unhandled rejection; the scene error boundary reports it.
    scenePromise.catch(() => {});
  }
  return scenePromise;
}

/** Probe WebGL once, then release the probe context (Safari caps live contexts per page). */
let webgl = null;
export function hasWebGL() {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement("canvas");
    const gl = window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"));
    webgl = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

/** True once the splash has been dismissed (all stages done, failure, or the give-up timeout). */
export function bootDismissed() {
  return dismissed;
}

startTimers();
syncBootCopy();