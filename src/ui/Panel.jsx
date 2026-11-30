import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import Segmented from "./Segmented.jsx";
import Story from "./Story.jsx";
import Numbers from "./Numbers.jsx";
import Settings from "./Settings.jsx";
import Icon from "./Icon.jsx";

// Settings first (most used), story last. Shared with the mobile dialog.
export function panelTabs(t) {
  return [
    { value: "settings", label: t("panel.settings") },
    { value: "numbers", label: t("panel.numbers") },
    { value: "story", label: t("panel.story") },
  ];
}

// Desktop side panel: tabs + tab content. Collapsible to just the tab bar so the floor plan gets the room.
export default function Panel({ model }) {
  const panel = useStore((s) => s.panel);
  const setPanel = useStore((s) => s.setPanel);
  const collapsed = useStore((s) => s.panelCollapsed);
  const setCollapsed = useStore((s) => s.setPanelCollapsed);
  const t = useT();
  const pick = (v) => {
    setPanel(v);
    if (collapsed) setCollapsed(false);
  };
  return (
    <>
      <div className="panel-tabs panel-head">
        <Segmented label={t("panel.tabsLabel")} value={panel} onChange={pick} options={panelTabs(t)} tabs idBase="sec" />
        <button
          type="button"
          className="icon-btn panel-toggle"
          aria-expanded={!collapsed}
          aria-controls="sec-body"
          aria-label={collapsed ? t("panel.expand") : t("panel.collapse")}
          title={collapsed ? t("panel.expand") : t("panel.collapse")}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name={collapsed ? "chevronDown" : "chevronUp"} />
        </button>
      </div>
      {!collapsed && (
        <div className="panel-body" id="sec-body" role="tabpanel" aria-labelledby={`sec-tab-${panel}`} tabIndex={0}>
          <div id={`sec-panel-${panel}`}>
            {panel === "story" && <Story model={model} />}
            {panel === "numbers" && <Numbers model={model} />}
            {panel === "settings" && <Settings model={model} />}
          </div>
        </div>
      )}
    </>
  );
}
