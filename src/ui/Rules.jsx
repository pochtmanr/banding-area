import { rules } from "./content.js";
import { useT } from "../i18n/index.js";

export default function Rules() {
  const t = useT();
  const list = rules(t);
  return (
    <ol className="rules">
      {list.map((r, i) => (
        <li key={i}>
          <span className="rule-n num" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <strong>{r.title}.</strong> {r.text}
          </div>
        </li>
      ))}
    </ol>
  );
}