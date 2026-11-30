import { useT } from "../i18n/index.js";

export default function FlowLegend() {
  const t = useT();
  const steps = [1, 2, 3, 4].map((n) => ({ n, text: t(`flowLegend.step${n}`) }));
  return (
    <ol className="flow-legend">
      {steps.map((s) => (
        <li key={s.n}>
          <span className="flow-num" aria-hidden="true">
            {s.n}
          </span>
          <span>{s.text}</span>
        </li>
      ))}
    </ol>
  );
}