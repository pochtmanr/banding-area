// Pill track with pill segments. The track radius = pill radius + track padding (concentric).
export default function Segmented({ label, value, onChange, options, small = false, tabs = false, idBase }) {
  return (
    <div
      className={`seg${small ? " seg-small" : ""}`}
      role={tabs ? "tablist" : "radiogroup"}
      aria-label={label}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role={tabs ? "tab" : "radio"}
            id={tabs && idBase ? `${idBase}-tab-${o.value}` : undefined}
            aria-controls={tabs && idBase ? `${idBase}-panel-${o.value}` : undefined}
            aria-selected={tabs ? on : undefined}
            aria-checked={tabs ? undefined : on}
            aria-label={o.aria}
            tabIndex={on ? 0 : -1}
            className="seg-item"
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const i = options.findIndex((x) => x.value === value);
              const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              const n = options[(i + d + options.length) % options.length];
              onChange(n.value);
              const btns = e.currentTarget.parentElement.querySelectorAll("button");
              btns[(i + d + options.length) % options.length]?.focus();
            }}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
