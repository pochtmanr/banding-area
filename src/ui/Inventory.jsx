// Inventory: every physical thing in the 3D plan, with a live preview, its size and what it is for.
import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";
import "../styles/inventory.css";

const InventoryPreview = lazy(() => import("../scene/InventoryPreview.jsx"));

const ITEM_META = [
  { id: "p3", groupKey: "Pallets", dims: [["footprint", "1.2 × 0.8 m"], ["height", "1.0 m"], ["layers", "3"]] },
  { id: "p4", groupKey: "Pallets", dims: [["footprint", "1.2 × 0.8 m"], ["height", "1.45 m"], ["layers", "4"]] },
  { id: "stack", groupKey: "Pallets", dims: [["footprint", "1.2 × 0.8 m"], ["height", "2.45 m"], ["layers", "6"]] },
  { id: "machine", groupKey: "Equipment", dims: [["size", "0.5 × 0.6 m"], ["worksIn", "1.1 m gap"], ["wallGap", "0.45 m"], ["max", "3"]] },
  { id: "forklift", groupKey: "Equipment", dims: [["size", "0.85 × 2.0 m"], ["moveTime", "1–2 min"], ["operator", "1, on foot"]] },
  { id: "truck", groupKey: "Vehicles", dims: [["forks", "1.15 m"], ["carries", "1 pallet or 1 stack"]] },
  { id: "long", groupKey: "Vehicles", dims: [["forks", "2.45 m"], ["carries", "2 in a row"]] },
  { id: "conveyor", groupKey: "Decant", dims: [["width", "0.6 m"], ["rollerHeight", "0.75 m"], ["places", "13"]] },
  { id: "closet", groupKey: "Area", dims: [["footprint", "1.0 × 0.4 m"], ["height", "1.9 m"]] },
];

function itemTextKeys(id) {
  const keys = [];
  for (let i = 0; i < 5; i++) keys.push(`inventory.item.${id}.t${i}`);
  return keys;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Inventory({ onClose }) {
  const t = useT();
  const [sel, setSel] = useState(ITEM_META[0].id);
  const dialog = useRef(null);
  const itemRefs = useRef({});
  const titleId = useId();
  const descId = useId();
  const meta = ITEM_META.find((i) => i.id === sel) || ITEM_META[0];
  const item = useMemo(
    () => ({
      id: meta.id,
      name: t(`inventory.item.${meta.id}.name`),
      short: t(`inventory.item.${meta.id}.short`),
      text: itemTextKeys(meta.id).map((k) => t(k)).filter((line) => !line.startsWith("inventory.")),
      dims: meta.dims.map(([k, v]) => [t(`inventory.dim.${k}`), v]),
      groupKey: meta.groupKey,
    }),
    [meta, t]
  );

  useEffect(() => {
    const host = dialog.current?.closest(".inv-backdrop");
    const html = document.documentElement;
    const prev = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const inerted = [];
    for (const el of document.body.children) {
      if (el === host || el.contains(host) || el.hasAttribute("inert") || el.tagName === "SCRIPT") continue;
      el.setAttribute("inert", "");
      inerted.push(el);
    }
    itemRefs.current[sel]?.focus();
    return () => {
      html.style.overflow = prev.html;
      document.body.style.overflow = prev.body;
      for (const el of inerted) el.removeAttribute("inert");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialog.current) return;
      const list = [...dialog.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const inside = dialog.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const pick = useCallback((id, focus = false) => {
    setSel(id);
    if (focus) itemRefs.current[id]?.focus();
  }, []);

  const onListKey = (e) => {
    const i = ITEM_META.findIndex((it) => it.id === sel);
    let j = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") j = (i + 1) % ITEM_META.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") j = (i - 1 + ITEM_META.length) % ITEM_META.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = ITEM_META.length - 1;
    if (j == null) return;
    e.preventDefault();
    pick(ITEM_META[j].id, true);
  };

  let lastGroup = null;

  return (
    <div
      className="inv-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialog} className="inv floating" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}>
        <header className="inv-head">
          <div>
            <h2 id={titleId} className="inv-title">
              {t("inventory.title")}
            </h2>
            <p id={descId} className="inv-sub">
              {t("inventory.subtitle")}
            </p>
          </div>
          <button type="button" className="icon-btn inv-close" onClick={onClose} aria-label={t("inventory.closeAria")} title={t("inventory.close")}>
            <Icon name="close" />
          </button>
        </header>

        <div className="inv-body">
          <ul className="inv-list" aria-label={t("inventory.listAria")} onKeyDown={onListKey}>
            {ITEM_META.map((it) => {
              const group = t(`inventory.group.${it.groupKey}`);
              const head = it.groupKey !== lastGroup ? group : null;
              lastGroup = it.groupKey;
              const on = it.id === sel;
              return (
                <li key={it.id} className="inv-li" data-group={head || undefined}>
                  {head && (
                    <span className="inv-group" aria-hidden="true">
                      {head}
                    </span>
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[it.id] = el;
                    }}
                    type="button"
                    className="inv-item"
                    aria-pressed={on}
                    tabIndex={on ? 0 : -1}
                    onClick={() => pick(it.id)}
                  >
                    <span className="inv-item-name">{t(`inventory.item.${it.id}.name`)}</span>
                    <span className="inv-item-short">{t(`inventory.item.${it.id}.short`)}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="inv-preview" role="img" aria-label={t("inventory.previewAria", { name: item.name })}>
            <Suspense fallback={<div className="inv-preview-msg inv-preview-loading">{t("inventory.previewLoading")}</div>}>
              <InventoryPreview id={item.id} />
            </Suspense>
          </div>

          <section className="inv-detail card" aria-live="polite">
            <h3 className="inv-name">{item.name}</h3>
            {item.text.map((line) => (
              <p key={line} className="inv-text">
                {line}
              </p>
            ))}
            <dl className="inv-dims">
              {item.dims.map(([k, v]) => (
                <div key={k} className="inv-dim">
                  <dt>{k}</dt>
                  <dd className="num">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}