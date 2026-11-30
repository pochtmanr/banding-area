import { C } from "../theme.js";
import { DEST_COLORS } from "../state/store.js";
import { useT } from "../i18n/index.js";

function Swatch({ children }) {
  return (
    <svg className="lg-sw" viewBox="0 0 24 14" width="24" height="14" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function PrintLegend({ codes }) {
  const t = useT();
  const MARKS = [
    {
      key: "tape",
      sw: (
        <>
          <line x1="1" y1="3" x2="23" y2="3" stroke={C.lane} strokeWidth="2" />
          <line x1="1" y1="11" x2="23" y2="11" stroke={C.lane} strokeWidth="2" />
        </>
      ),
    },
    { key: "walkway", sw: <rect x="2" y="2" width="20" height="10" fill="none" stroke={C.muted} strokeWidth="1.5" strokeDasharray="2 2" /> },
    { key: "machine", sw: <rect x="7" y="2" width="10" height="10" rx="1.5" fill={C.machine} /> },
    {
      key: "bay",
      sw: (
        <>
          <rect x="2" y="2" width="20" height="10" fill="none" stroke={C.tape} strokeWidth="1.6" strokeDasharray="3 2" />
          <rect x="9" y="4.5" width="6" height="5" rx="1" fill={C.machine} opacity="0.55" />
        </>
      ),
    },
    { key: "closet", sw: <rect x="5" y="3" width="14" height="8" fill={C.wall} stroke={C.graphite} strokeWidth="0.8" /> },
    { key: "stacker", sw: <rect x="6" y="2" width="12" height="10" rx="1" fill={C.truck} opacity="0.8" /> },
    { key: "truck", sw: <rect x="4" y="4" width="16" height="6" rx="1" fill={C.truck} /> },
  ];
  const flows = [1, 2, 3, 4].map((n) => t(`printLegend.flow${n}`));

  return (
    <div className="legend">
      <section className="lg-group">
        <h3>{t("printLegend.dests")}</h3>
        <ul className="lg-dests">
          {codes.map((code, i) => (
            <li key={i}>
              <span className="lg-chip" style={{ "--c": DEST_COLORS[i % DEST_COLORS.length] }} aria-hidden="true" />
              <span className="num">{code}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="lg-group">
        <h3>{t("printLegend.marks")}</h3>
        <ul className="lg-list">
          {MARKS.map((m) => (
            <li key={m.key}>
              <Swatch>{m.sw}</Swatch>
              <span>{t(`printLegend.mark.${m.key}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="lg-group">
        <h3>{t("printLegend.flows")}</h3>
        <ol className="lg-flows">
          {flows.map((text, i) => (
            <li key={i}>
              <span className="lg-flow-n" aria-hidden="true">
                {i + 1}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}