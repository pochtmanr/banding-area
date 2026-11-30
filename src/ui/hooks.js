import { useSyncExternalStore } from "react";

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
export const fullscreenSupported = () =>
  typeof document !== "undefined" &&
  !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
  !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);

export function useFullscreen() {
  const active = useSyncExternalStore(
    (cb) => {
      document.addEventListener("fullscreenchange", cb);
      document.addEventListener("webkitfullscreenchange", cb);
      return () => {
        document.removeEventListener("fullscreenchange", cb);
        document.removeEventListener("webkitfullscreenchange", cb);
      };
    },
    () => !!fsEl(),
    () => false
  );
  const toggle = () => {
    const el = document.documentElement;
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  };
  return { active, toggle, supported: fullscreenSupported() };
}
