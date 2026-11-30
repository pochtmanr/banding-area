import { Suspense, lazy, useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../state/store.js";
import { LOCALES, setLocale, useLocale, useT } from "../i18n/index.js";
import { useFullscreen } from "./hooks.js";
import Icon from "./Icon.jsx";
import Segmented from "./Segmented.jsx";

// The Inventory dialog pulls three.js and the scene models, so it loads only when asked for.
const loadInventory = () => import("./Inventory.jsx");
const Inventory = lazy(loadInventory);

export default function Toolbar({ compact = false }) {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const setPrinting = useStore((s) => s.setPrinting);
  const fs = useFullscreen();
  const [invOpen, setInvOpen] = useState(false);
  const invBtn = useRef(null);
  const locale = useLocale();
  const t = useT();
  const closeInv = useCallback(() => {
    setInvOpen(false);
    requestAnimationFrame(() => invBtn.current?.focus());
  }, []);

  return (
    <div className={`toolbar${compact ? " toolbar-compact" : ""}`} role="toolbar" aria-label={t("toolbar.aria")}>
      <div className="lang-switch" role="group" aria-label={t("lang.aria")}>
        {LOCALES.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`lang-btn${locale === l.id ? " is-on" : ""}`}
            aria-pressed={locale === l.id}
            aria-label={t(`lang.${l.id}`)}
            onClick={() => setLocale(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
      <Segmented
        label={t("toolbar.camera.label")}
        value={view}
        onChange={setView}
        small
        options={[
          { value: "orbit", label: t("toolbar.camera.3d"), icon: compact ? null : <Icon name="cube" size={16} />, aria: t("toolbar.camera.3dAria") },
          { value: "top", label: t("toolbar.camera.plan"), icon: compact ? null : <Icon name="plan" size={16} />, aria: t("toolbar.camera.planAria") },
        ]}
      />
      {fs.supported && (
        <button
          type="button"
          className="icon-btn icon-btn-float"
          onClick={fs.toggle}
          aria-label={fs.active ? t("toolbar.fullscreen.exit") : t("toolbar.fullscreen.enter")}
          title={fs.active ? t("toolbar.fullscreen.exit") : t("toolbar.fullscreen.enter")}
        >
          <Icon name={fs.active ? "shrink" : "expand"} />
        </button>
      )}
      <button
        ref={invBtn}
        type="button"
        className="btn btn-float"
        onClick={() => setInvOpen(true)}
        onPointerEnter={loadInventory}
        onFocus={loadInventory}
        aria-label={t("toolbar.inventory.aria")}
        aria-haspopup="dialog"
        aria-expanded={invOpen}
        title={compact ? t("toolbar.inventory.title") : undefined}
      >
        <Icon name="box" />
        {!compact && <span>{t("toolbar.inventory.label")}</span>}
      </button>
      <button type="button" className="btn btn-float" onClick={() => setPrinting(true)} aria-label={t("toolbar.print.aria")}>
        <Icon name="print" />
        {!compact && <span>{t("toolbar.print.label")}</span>}
      </button>
      {invOpen &&
        createPortal(
          <Suspense fallback={null}>
            <Inventory onClose={closeInv} />
          </Suspense>,
          document.body
        )}
    </div>
  );
}