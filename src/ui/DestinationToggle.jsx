import { useStore, DEST_COLORS } from "../state/store.js";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";

const MIN = 2;
const MAX = 13;

export default function DestinationToggle() {
  const n = useStore((s) => s.ops.activeDests);
  const codes = useStore((s) => s.destCodes);
  const setOps = useStore((s) => s.setOps);
  const interval = useStore((s) => s.ops.intervalMin);
  const t = useT();
  const set = (v) => setOps({ activeDests: Math.max(MIN, Math.min(MAX, v)) });

  return (
    <div className="dests">
      <div className="dests-head">
        <span className="field-label" id="dests-label">
          {t("destinations.label")}
        </span>
        <div className="stepper" role="group" aria-labelledby="dests-label">
          <button type="button" className="icon-btn" onClick={() => set(n - 1)} disabled={n <= MIN} aria-label={t("destinations.fewer")}>
            <Icon name="minus" />
          </button>
          <output className="num stepper-value" aria-live="polite">
            {n}
          </output>
          <button type="button" className="icon-btn" onClick={() => set(n + 1)} disabled={n >= MAX} aria-label={t("destinations.more")}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <div className="chips" role="group" aria-label={t("destinations.chipsAria")}>
        {codes.map((code, k) => {
          const on = k < n;
          return (
            <button
              key={k}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() => set(k + 1)}
              title={on ? t("destinations.activeTitle", { code }) : t("destinations.activateTitle", { n: k + 1 })}
              style={{ "--dot": DEST_COLORS[k] }}
            >
              <span className="dot" aria-hidden="true" />
              {code}
            </button>
          );
        })}
      </div>
      <p className="hint">{t("destinations.intervalHint", { min: interval })}</p>
    </div>
  );
}