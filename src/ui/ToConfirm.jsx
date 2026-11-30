import { toConfirm } from "./content.js";
import { useT } from "../i18n/index.js";

export default function ToConfirm({ dims }) {
  const t = useT();
  return (
    <ul className="plain">
      {toConfirm(dims, t).map((c) => (
        <li key={c.title}>
          <strong>{c.title}.</strong> {c.text}
        </li>
      ))}
    </ul>
  );
}