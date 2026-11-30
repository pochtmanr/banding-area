import { int, dec } from "./format.js";
import { useT } from "../i18n/index.js";

const ORDER = ["anywhere", "height", "dest"];

export default function StrategyTable({ stats, capacity }) {
  const t = useT();
  const rows = ORDER.map((k) => ({ k, ...stats[k] }));
  const best = Math.min(...rows.map((r) => r.movesPerStack));
  const d = stats.dest;
  let note;
  if (d.jams) note = { status: "bad", text: t("strategyTable.noteOverflow", { n: int(d.jams) }) };
  else if (d.mixed) note = { status: "warn", text: t("strategyTable.noteMixed") };
  else note = { status: "good", text: t("strategyTable.noteGood") };
  const per100 = (r) => Math.round((100 * r.digMoves) / Math.max(r.stacks, 1));

  return (
    <div className="strategy">
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">{t("strategyTable.captionSr")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("strategyTable.method")}</th>
              <th scope="col">{t("strategyTable.digs")}</th>
              <th scope="col">{t("strategyTable.digMoves")}</th>
              <th scope="col">{t("strategyTable.moves")}</th>
              <th scope="col">{t("strategyTable.noSpot")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className={r.movesPerStack === best ? "is-best" : undefined}>
                <th scope="row">{t(`engineStrategy.${r.k}`)}</th>
                <td>{dec(r.digPct, 0)}%</td>
                <td>{per100(r)}</td>
                <td>{dec(r.movesPerStack, 2)}</td>
                <td>{int(r.jams)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note" data-status={note.status}>
        {note.text}
      </p>
      <p className="hint">{t("strategyTable.hint")}</p>
    </div>
  );
}