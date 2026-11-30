import { useId } from "react";
import { useT } from "../i18n/index.js";

// Vertical list of native radio cards: title, optional description and "Recommended" badge.
// Native <input type="radio"> gives arrow-key navigation and screen-reader semantics for free.
export default function ChoiceList({ legend, value, onChange, options, name }) {
  const auto = useId();
  const group = name || `choice-${auto}`;
  const t = useT();
  return (
    <fieldset className="choice-list">
      <legend className="field-label">{legend}</legend>
      {options.map((o) => {
        const id = `${group}-${o.value}`;
        const on = o.value === value;
        return (
          <label key={String(o.value)} htmlFor={id} className={`choice${on ? " is-on" : ""}`}>
            <input
              id={id}
              type="radio"
              name={group}
              value={o.value}
              checked={on}
              onChange={() => onChange(o.value)}
              aria-describedby={o.desc ? `${id}-d` : undefined}
            />
            <span className="choice-mark" aria-hidden="true" />
            <span className="choice-text">
              <span className="choice-title">
                {o.title ?? o.label}
                {o.recommended && <span className="choice-badge">{t("choice.recommended")}</span>}
              </span>
              {o.desc && (
                <span className="choice-desc" id={`${id}-d`}>
                  {o.desc}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}