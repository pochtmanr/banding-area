import { useStore, SCENARIOS, scenarioCopy } from "../state/store.js";
import { useT } from "../i18n/index.js";

// The four-step story. A real sequence, so it is numbered.
export default function ScenarioPicker() {
  const current = useStore((s) => s.scenario);
  const setScenario = useStore((s) => s.setScenario);
  const t = useT();
  const idx = SCENARIOS.findIndex((s) => s.id === current);
  const next = SCENARIOS[idx + 1];
  const nextCopy = next ? scenarioCopy(next.id, t) : null;

  return (
    <div className="scenarios">
      <ol className="steps">
        {SCENARIOS.map((s) => {
          const active = s.id === current;
          const copy = scenarioCopy(s.id, t);
          return (
            <li key={s.id}>
              <button type="button" className="step" aria-current={active ? "step" : undefined} aria-expanded={active} onClick={() => setScenario(s.id)}>
                <span className="step-n num" aria-hidden="true">
                  {s.n}
                </span>
                <span className="step-text">
                  <span className="step-title">{copy.title}</span>
                  <span className="step-sub">{copy.sub}</span>
                </span>
              </button>
              {active && <p className="step-story">{copy.story}</p>}
            </li>
          );
        })}
      </ol>
      <div className="row">
        {nextCopy ? (
          <button type="button" className="btn btn-primary" onClick={() => setScenario(next.id)}>
            {t("scenario.next", { title: nextCopy.title.toLowerCase() })}
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => setScenario(SCENARIOS[0].id)}>
            {t("scenario.startAgain")}
          </button>
        )}
      </div>
    </div>
  );
}