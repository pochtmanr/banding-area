import { useId, useState, useEffect } from "react";
import Icon from "./Icon.jsx";
import { useT } from "../i18n/index.js";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const roundTo = (v, step) => Math.round(v / step) * step;

// Label + − / input / + . Commits on blur or Enter; steppers commit immediately.
export default function NumberField({ label, value, onChange, min = 0, max = 999, step = 1, unit, hint, confirm, disabled = false }) {
  const id = useId();
  const t = useT();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const decimals = (String(step).split(".")[1] || "").length;
  const commit = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return setDraft(String(value));
    const next = +clamp(roundTo(n, step), min, max).toFixed(decimals);
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <div className={`field${disabled ? " is-disabled" : ""}`}>
      <label className="field-label" htmlFor={id}>
        {label}
        {confirm && <span className="flag">{t("field.toConfirm")}</span>}
      </label>
      <div className="numfield">
        <button type="button" className="icon-btn" aria-label={t("field.decrease", { label })} onClick={() => commit(value - step)} disabled={disabled || value <= min}>
          <Icon name="minus" />
        </button>
        <span className="numfield-input">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={min}
            max={max}
            step={step}
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
          />
          {unit && <span className="unit">{unit}</span>}
        </span>
        <button type="button" className="icon-btn" aria-label={t("field.increase", { label })} onClick={() => commit(value + step)} disabled={disabled || value >= max}>
          <Icon name="plus" />
        </button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}