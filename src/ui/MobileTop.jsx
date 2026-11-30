import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore, scenarioCopy } from "../state/store.js";
import { LOCALES, setLocale, useLocale, useT } from "../i18n/index.js";
import { useFullscreen } from "./hooks.js";
import Icon from "./Icon.jsx";
import Segmented from "./Segmented.jsx";

const loadInventory = () => import("./Inventory.jsx");
const Inventory = lazy(loadInventory);

// One top strip on phones: brand + camera, with secondary actions in a pop menu.
export default function MobileTop({ scenario }) {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const setPrinting = useStore((s) => s.setPrinting);
  const fs = useFullscreen();
  const locale = useLocale();
  const t = useT();
  const s = scenarioCopy(scenario, t);
  const [moreOpen, setMoreOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const moreBtn = useRef(null);
  const menuRef = useRef(null);
  const invBtn = useRef(null);
  const menuId = useId();

  const closeMore = useCallback(() => {
    setMoreOpen(false);
    requestAnimationFrame(() => moreBtn.current?.focus());
  }, []);

  const closeInv = useCallback(() => {
    setInvOpen(false);
    requestAnimationFrame(() => moreBtn.current?.focus());
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMore();
      }
    };
    const onPointer = (e) => {
      if (menuRef.current?.contains(e.target) || moreBtn.current?.contains(e.target)) return;
      setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [moreOpen, closeMore]);

  return (
    <div className="mobile-top">
      <header className="mobile-brand">
        <h1>{t("app.title")}</h1>
        {s && (
          <p>
            <span className="num">{s.n}</span> {s.title}
          </p>
        )}
      </header>

      <div className="mobile-top-actions" role="toolbar" aria-label={t("toolbar.aria")}>
        <Segmented
          label={t("toolbar.camera.label")}
          value={view}
          onChange={setView}
          small
          options={[
            { value: "orbit", label: t("toolbar.camera.3d"), aria: t("toolbar.camera.3dAria") },
            { value: "top", label: t("toolbar.camera.plan"), aria: t("toolbar.camera.planAria") },
          ]}
        />
        <button
          ref={moreBtn}
          type="button"
          className={`icon-btn mobile-more-btn${moreOpen ? " is-on" : ""}`}
          aria-label={moreOpen ? t("toolbar.more.close") : t("toolbar.more.open")}
          aria-expanded={moreOpen}
          aria-controls={menuId}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <Icon name={moreOpen ? "close" : "more"} />
        </button>
      </div>

      {moreOpen && (
        <div ref={menuRef} id={menuId} className="mobile-more" role="menu" aria-label={t("toolbar.more.menu")}>
          <div className="mobile-more-row" role="none">
            <span className="mobile-more-label">{t("lang.aria")}</span>
            <div className="lang-switch" role="group" aria-label={t("lang.aria")}>
              {LOCALES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="menuitemradio"
                  className={`lang-btn${locale === l.id ? " is-on" : ""}`}
                  aria-checked={locale === l.id}
                  aria-label={t(`lang.${l.id}`)}
                  onClick={() => setLocale(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <button
            ref={invBtn}
            type="button"
            role="menuitem"
            className="mobile-more-item"
            onClick={() => {
              setMoreOpen(false);
              setInvOpen(true);
            }}
            onPointerEnter={loadInventory}
            onFocus={loadInventory}
          >
            <Icon name="box" />
            <span>{t("toolbar.inventory.label")}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="mobile-more-item"
            onClick={() => {
              setMoreOpen(false);
              setPrinting(true);
            }}
          >
            <Icon name="print" />
            <span>{t("toolbar.print.label")}</span>
          </button>

          {fs.supported && (
            <button
              type="button"
              role="menuitem"
              className="mobile-more-item"
              onClick={() => {
                fs.toggle();
                setMoreOpen(false);
              }}
            >
              <Icon name={fs.active ? "shrink" : "expand"} />
              <span>{fs.active ? t("toolbar.fullscreen.exit") : t("toolbar.fullscreen.enter")}</span>
            </button>
          )}
        </div>
      )}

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
