import { useStore, DEST_COLORS } from "../state/store.js";
import { useOwners } from "../state/owners.js";
import { useT } from "../i18n/index.js";

export default function DestFocus({ model }) {
  const t = useT();
  const { layout, ops, playback } = model;
  const focus = useStore((s) => s.focusDest);
  const show = useStore((s) => s.showDestPaths);
  const codes = useStore((s) => s.destCodes);
  const { setFocusDest, setShowDestPaths } = useStore.getState();
  const own = useOwners(layout, ops.activeDests, playback);
  const d = focus != null && focus < ops.activeDests ? focus : null;

  let info = null;
  if (d != null) {
    const place = layout.decant.positions.find((p) => p.dest === d);
    const lanes = layout.storage.filter((_, i) => own.store[i] === d).map((l) => l.id);
    const band = Object.entries(own.band)
      .filter(([, v]) => v === d)
      .map(([k]) => k.replace("-", " line ").replace(/line (\d)/, (_, c) => `line ${+c + 1}`));
    const code = codes[d];
    const laneSpan = lanes.length ? `${lanes[0]}${lanes.length > 1 ? `–${lanes.at(-1)}` : ""}` : "";
    info = (
      <ul className="small dest-info">
        <li>{t("destFocus.decant", { code: `${code} · ${place.line}${place.slot + 1}` })}</li>
        {lanes.length > 0 && <li>{t("destFocus.room3", { lines: `${laneSpan} (${lanes.length * 4} spots)` })}</li>}
        {band.length > 0 && <li>{t("destFocus.quietBand")}</li>}
        <li className="muted">{t("destFocus.muted")}</li>
      </ul>
    );
  }

  return (
    <div className="dest-focus">
      <div className="field">
        <label className="field-label" htmlFor="dest-focus">
          {t("destFocus.label")}
        </label>
        <select id="dest-focus" className="select" value={d ?? ""} onChange={(e) => setFocusDest(e.target.value === "" ? (d ?? null) : +e.target.value)}>
          <option value="">{t("destFocus.none")}</option>
          {Array.from({ length: ops.activeDests }, (_, i) => (
            <option key={i} value={i}>
              {codes[i]}
            </option>
          ))}
        </select>
      </div>
      {d != null && (
        <p className="small" style={{ margin: "6px 0 2px", color: DEST_COLORS[d], fontWeight: 600 }}>
          {codes[d]}
        </p>
      )}
      {info}
      <label className="small check">
        <input type="checkbox" checked={show} onChange={(e) => setShowDestPaths(e.target.checked)} /> {t("destFocus.showPaths")}
      </label>
      <p className="hint">{t("destFocus.tip")}</p>
    </div>
  );
}