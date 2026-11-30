import { useEffect } from "react";
import { flushSync } from "react-dom";
import { useStore, useModel, SCENARIOS, PLAYBACK_N, scenarioCopy } from "../state/store.js";
import { useT } from "../i18n/index.js";
import { useMediaQuery } from "./hooks.js";
import KpiStrip from "./KpiStrip.jsx";
import SimControls from "./SimControls.jsx";
import Toolbar from "./Toolbar.jsx";
import MobileTop from "./MobileTop.jsx";
import Panel from "./Panel.jsx";
import MobileDock from "./MobileDock.jsx";
import PanelDialog from "./PanelDialog.jsx";
import { markMenuPrint } from "./PrintView.jsx";
import Icon from "./Icon.jsx";

function TitleBlock({ scenario }) {
  const t = useT();
  const s = scenarioCopy(scenario, t);
  const subLower = s ? s.sub.charAt(0).toLowerCase() + s.sub.slice(1) : "";
  return (
    <header className="title-block">
      <h1>{t("app.title")}</h1>
      <p>
        {s ? (
          <>
            <span className="num">{s.n}</span> {s.title}: {subLower}
          </>
        ) : (
          t("app.subtitleFallback")
        )}
      </p>
    </header>
  );
}

// Mobile/tablet: top strip, scenario dock at the bottom, Story/Numbers/Settings in a centered dialog.
function MobileChrome({ model, scenario }) {
  return (
    <>
      <MobileTop scenario={scenario} />
      <MobileDock model={model} />
      <PanelDialog model={model} />
    </>
  );
}

// Presenter shortcuts: Space play/pause, arrows step, 1–4 scenario.
function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      if (t.closest?.("input, textarea, select, button, [role=tab], [role=radio], [contenteditable=true], .print-view")) return;
      const st = useStore.getState();
      if (st.printing || document.querySelector("dialog[open]")) return;
      if (e.key === " " || e.key === "k") {
        e.preventDefault();
        if (st.step >= PLAYBACK_N) st.setStep(0);
        st.setPlaying(!st.playing || st.step >= PLAYBACK_N);
      } else if (e.key === "ArrowRight") {
        st.setPlaying(false);
        st.setStep(Math.min(PLAYBACK_N, st.step + 1));
      } else if (e.key === "ArrowLeft") {
        st.setPlaying(false);
        st.setStep(Math.max(0, st.step - 1));
      } else if (/^[1-4]$/.test(e.key)) {
        st.setScenario(SCENARIOS[+e.key - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

// Printing always goes through the report: Cmd/Ctrl+P opens it (instead of printing the bare app), and
// printing from the browser menu mounts it synchronously in beforeprint (the plan image may be missing there).
function usePrintShortcut() {
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || (e.key !== "p" && e.key !== "P")) return;
      if (useStore.getState().printing) return; // report open: the browser prints it as is
      e.preventDefault();
      useStore.getState().setPrinting(true);
    };
    const onBefore = () => {
      if (useStore.getState().printing) return;
      markMenuPrint();
      flushSync(() => useStore.getState().setPrinting(true));
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeprint", onBefore);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeprint", onBefore);
    };
  }, []);
}

export default function Shell() {
  const model = useModel();
  const desktop = useMediaQuery("(min-width: 1024px)");
  const scenario = useStore((s) => s.scenario);
  const printing = useStore((s) => s.printing);
  const panelOpen = useStore((s) => s.panelOpen);
  const panelCollapsed = useStore((s) => s.panelCollapsed);
  const kpiCompactPref = useStore((s) => s.kpiCompact);
  // 13–14" laptops (≈1280–1470 × 800–956): the full KPI tiles eat the floor plan, so default to the compact row.
  const laptop = useMediaQuery("(max-width: 1535.98px), (max-height: 900px)");
  const kpiCompact = kpiCompactPref ?? laptop;
  const t = useT();
  useShortcuts();
  // The mobile dialog flag can be set from shared code (KPI "Adjust", lane click); it means nothing on desktop.
  useEffect(() => {
    if (desktop && panelOpen) useStore.getState().setPanelOpen(false);
  }, [desktop, panelOpen]);
  usePrintShortcut();

  return (
    <>
      <div className="shell" data-layout={desktop ? "desktop" : "mobile"} inert={printing}>
        {desktop ? (
          <>
            <TitleBlock scenario={scenario} />
            <aside className="side-panel floating" data-collapsed={panelCollapsed || undefined} aria-label={t("shell.panelAria")}>
              <Panel model={model} />
            </aside>
            <div className="top-right">
              <Toolbar />
              <div className="floating kpi-panel" data-compact={kpiCompact || undefined}>
                <KpiStrip kpis={model.kpis} ops={model.ops} compact={kpiCompact} />
                <button
                  type="button"
                  className="icon-btn kpi-toggle"
                  aria-pressed={!kpiCompact}
                  aria-label={kpiCompact ? t("kpi.showDetails") : t("kpi.showCompact")}
                  title={kpiCompact ? t("kpi.showDetails") : t("kpi.showCompact")}
                  onClick={() => useStore.getState().setKpiCompact(!kpiCompact)}
                >
                  <Icon name={kpiCompact ? "expand" : "shrink"} size={16} />
                </button>
              </div>
            </div>
            <div className="playbar floating">
              <SimControls model={model} />
            </div>
          </>
        ) : (
          <MobileChrome model={model} scenario={scenario} />
        )}
      </div>
      <div className="print-fallback" aria-hidden="true">
        <strong>{t("print.fallbackTitle")}</strong>
        <p>{t("print.fallbackBody")}</p>
      </div>
    </>
  );
}