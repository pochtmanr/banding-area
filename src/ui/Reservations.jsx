import { useEffect, useRef } from "react";
import { useStore, DEST_COLORS } from "../state/store.js";
import { assignLines } from "../layout/compute.js";
import { useT } from "../i18n/index.js";

export default function Reservations({ model }) {
  const t = useT();
  const { layout, ops } = model;
  const reserved = useStore((s) => s.reserved);
  const codes = useStore((s) => s.destCodes);
  const selected = useStore((s) => s.selectedLane);
  const { setReserved, clearReserved } = useStore.getState();
  const own = assignLines(layout, ops.activeDests, reserved);
  const refs = useRef({});

  useEffect(() => {
    if (selected && refs.current[selected]) {
      refs.current[selected].scrollIntoView({ block: "nearest", behavior: "smooth" });
      refs.current[selected].focus();
    }
  }, [selected]);

  return (
    <div className="reserve">
      <p className="hint" style={{ marginTop: 0 }}>
        {t("reservations.hint")}
      </p>
      <div className="reserve-grid">
        {layout.storage.map((lane, i) => {
          const pin = reserved[lane.id];
          const auto = own.store[i];
          return (
            <label key={lane.id} className={`reserve-row${selected === lane.id ? " is-selected" : ""}`}>
              <span className="reserve-id">{lane.id}</span>
              <span className="dot" aria-hidden="true" style={{ "--dot": DEST_COLORS[(pin ?? auto) % DEST_COLORS.length], opacity: pin != null ? 1 : 0.35 }} />
              <select
                ref={(el) => (refs.current[lane.id] = el)}
                className="select"
                value={pin ?? ""}
                onChange={(e) => setReserved(lane.id, e.target.value === "" ? null : +e.target.value)}
                aria-label={t("reservations.lineAria", { id: lane.id })}
              >
                <option value="">{t("reservations.autoOption", { code: codes[auto] ?? "-" })}</option>
                {Array.from({ length: ops.activeDests }, (_, d) => (
                  <option key={d} value={d}>
                    {codes[d]}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      {Object.keys(reserved).length > 0 && (
        <button type="button" className="btn" onClick={clearReserved} style={{ marginTop: 8 }}>
          {t("reservations.clear")}
        </button>
      )}
    </div>
  );
}