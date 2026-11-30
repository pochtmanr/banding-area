import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import Segmented from "./Segmented.jsx";
import Story from "./Story.jsx";
import Numbers from "./Numbers.jsx";
import Settings from "./Settings.jsx";

// Tabs + tab content. Used by the desktop side panel (the mobile dialog has its own tabs: PanelDialog.jsx).
export default function Panel({ model }) {
  const panel = useStore((s) => s.panel);
  const setPanel = useStore((s) => s.setPanel);
  const t = useT();
  const TABS = [
    { value: "story", label: t("panel.story") },
    { value: "numbers", label: t("panel.numbers") },
    { value: "settings", label: t("panel.settings") },
  ];
  return (
    <>
      <div className="panel-tabs">
        <Segmented label={t("panel.tabsLabel")} value={panel} onChange={setPanel} options={TABS} tabs idBase="sec" />
      </div>
      <div className="panel-body" role="tabpanel" id={`sec-panel-${panel}`} aria-labelledby={`sec-tab-${panel}`} tabIndex={0}>
        {panel === "story" && <Story model={model} />}
        {panel === "numbers" && <Numbers model={model} />}
        {panel === "settings" && <Settings model={model} />}
      </div>
    </>
  );
}