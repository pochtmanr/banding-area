import { useLayoutEffect, useRef, useState } from "react";
import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";

// Draggable bottom sheet for <1024px. Peek shows `peek`; expanded also shows `children`.
export default function BottomSheet({ peek, children }) {
  const open = useStore((s) => s.sheetOpen);
  const setOpen = useStore((s) => s.setSheetOpen);
  const t = useT();
  const sheetRef = useRef(null);
  const headRef = useRef(null);
  const [h, setH] = useState({ sheet: 0, peek: 0 });
  const [drag, setDrag] = useState(null);
  const start = useRef(null);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      setH({ sheet: sheetRef.current?.offsetHeight || 0, peek: headRef.current?.offsetHeight || 0 });
    });
    ro.observe(sheetRef.current);
    ro.observe(headRef.current);
    return () => ro.disconnect();
  }, []);

  const travel = Math.max(0, h.sheet - h.peek);
  const base = open ? 0 : travel;
  const y = drag == null ? base : Math.min(travel, Math.max(0, base + drag));

  const onDown = (e) => {
    if (e.button !== 0) return;
    start.current = { y: e.clientY, t: performance.now(), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    if (Math.abs(dy) > 4) start.current.moved = true;
    if (start.current.moved) setDrag(dy);
  };
  const onUp = (e) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) {
      setDrag(null);
      setOpen(!open);
      return;
    }
    const dy = e.clientY - s.y;
    const v = dy / Math.max(1, performance.now() - s.t); // px per ms
    const threshold = Math.min(80, travel / 4);
    if (dy < -threshold || v < -0.5) setOpen(true);
    else if (dy > threshold || v > 0.5) setOpen(false);
    setDrag(null);
  };

  return (
    <div
      ref={sheetRef}
      className="sheet"
      data-open={open || undefined}
      data-dragging={drag != null || undefined}
      style={{ transform: `translate3d(0, ${y}px, 0)` }}
    >
      <div ref={headRef} className="sheet-head">
        <button
          type="button"
          className="sheet-grab"
          aria-expanded={open}
          aria-label={open ? t("sheet.collapse") : t("sheet.expand")}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            start.current = null;
            setDrag(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(!open);
            }
          }}
        >
          <span aria-hidden="true" />
        </button>
        {peek}
      </div>
      <div className="sheet-body" inert={!open}>
        {children}
      </div>
    </div>
  );
}