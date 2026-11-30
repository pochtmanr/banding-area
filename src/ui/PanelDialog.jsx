import { useEffect, useRef } from "react";
import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import Segmented from "./Segmented.jsx";
import Story from "./Story.jsx";
import Numbers from "./Numbers.jsx";
import Settings from "./Settings.jsx";
import KpiStrip from "./KpiStrip.jsx";
import Icon from "./Icon.jsx";

// Mobile/tablet: Story / Numbers / Settings in a centered modal (native <dialog>: focus trap, Esc, top layer).
export default function PanelDialog({ model }) {
  const open = useStore((s) => s.panelOpen);
  const setOpen = useStore((s) => s.setPanelOpen);
  const panel = useStore((s) => s.panel);
  const setPanel = useStore((s) => s.setPanel);
  const t = useT();
  const ref = useRef(null);
  const bodyRef = useRef(null);
  const downOnBackdrop = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  // New tab starts at the top (except a deep link like #machines, which scrolls itself).
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [panel]);

  const TABS = [
    { value: "story", label: t("panel.story") },
    { value: "numbers", label: t("panel.numbers") },
    { value: "settings", label: t("panel.settings") },
  ];

  return (
    <dialog
      ref={ref}
      className="pdialog"
      aria-label={TABS.find((x) => x.value === panel)?.label}
      onClose={() => setOpen(false)}
      onCancel={() => setOpen(false)}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        // backdrop tap; a drag that only ends on the backdrop (text selection) must not close it
        if (e.target === ref.current && downOnBackdrop.current) setOpen(false);
        downOnBackdrop.current = false;
      }}
    >
      {open && (
        <div className="pdialog-card">
          <header className="pdialog-head">
            <div className="panel-tabs">
              <Segmented label={t("panel.tabsLabel")} value={panel} onChange={setPanel} options={TABS} tabs idBase="dlg" />
            </div>
            <button type="button" className="icon-btn pdialog-close" aria-label={t("dialog.close")} onClick={() => setOpen(false)}>
              <Icon name="close" />
            </button>
          </header>
          <div
            ref={bodyRef}
            className="pdialog-body"
            role="tabpanel"
            id={`dlg-panel-${panel}`}
            aria-labelledby={`dlg-tab-${panel}`}
            tabIndex={-1}
          >
            {panel === "story" && <Story model={model} />}
            {panel === "numbers" && (
              <div className="stack">
                <section className="card pdialog-kpis">
                  <KpiStrip kpis={model.kpis} ops={model.ops} />
                </section>
                <Numbers model={model} />
              </div>
            )}
            {panel === "settings" && <Settings model={model} />}
          </div>
        </div>
      )}
    </dialog>
  );
}
