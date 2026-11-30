import ScenarioPicker from "./ScenarioPicker.jsx";
import DestinationToggle from "./DestinationToggle.jsx";
import Rules from "./Rules.jsx";
import FlowLegend from "./FlowLegend.jsx";
import DestFocus from "./DestFocus.jsx";
import Reservations from "./Reservations.jsx";
import { fbNote } from "./content.js";
import { int } from "./format.js";
import { useT } from "../i18n/index.js";

export default function Story({ model }) {
  const t = useT();
  const { kpis: k, ops } = model;
  const short = k.bandingsPerHr > k.machineCapPerHr;
  return (
    <div className="stack">
      <p className="lead">
        {short ? (
          <>{t("story.leadOver", { dests: ops.activeDests, bandings: int(k.bandingsPerHr), machines: ops.machines, cap: int(k.machineCapPerHr) })}</>
        ) : (
          <>{t("story.leadOk", { dests: ops.activeDests, bandings: int(k.bandingsPerHr), machines: ops.machines, cap: int(k.machineCapPerHr) })}</>
        )}
      </p>
      <ScenarioPicker />
      <section className="card" aria-labelledby="st-dest">
        <h3 id="st-dest" className="sr-only">
          {t("story.destinationsSr")}
        </h3>
        <DestinationToggle />
        <DestFocus model={model} />
      </section>
      <section className="card" aria-labelledby="st-reserve">
        <h3 id="st-reserve">{t("story.reserveTitle")}</h3>
        <Reservations model={model} />
      </section>
      <section aria-labelledby="st-flow">
        <h3 id="st-flow">{t("story.flowTitle")}</h3>
        <p className="muted small">{t("story.flowDescription")}</p>
        <FlowLegend />
      </section>
      <section aria-labelledby="st-rules">
        <h3 id="st-rules">{t("story.rulesTitle")}</h3>
        <Rules />
        <p className="hint">{fbNote(t)}</p>
      </section>
    </div>
  );
}