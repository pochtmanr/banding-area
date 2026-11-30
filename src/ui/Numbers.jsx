import { int, dec, pct, loadStatus } from "./format.js";
import { useT } from "../i18n/index.js";
import StrategyTable from "./StrategyTable.jsx";
import ToConfirm from "./ToConfirm.jsx";

function Row({ label, value, status, hint }) {
  return (
    <div className="dl-row" data-status={status}>
      <dt>
        {label}
        {hint && <span className="dl-hint">{hint}</span>}
      </dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

export default function Numbers({ model }) {
  const t = useT();
  const { kpis: k, ops, dims, layout, forklift: fk } = model;
  const policy = fk.now.policy;
  const perBand = ops.destsPerMachine ?? 3;
  const perStack = ops.destsPerStacker ?? 8;
  const perTruck = ops.destsPerTruck ?? 5;
  return (
    <div className="stack">
      <section className="card" aria-labelledby="n-demand">
        <h3 id="n-demand">{t("numbers.demand")}</h3>
        <dl className="dl">
          <Row label={t("numbers.palletsPerHr")} value={int(k.palletsPerHr)} hint={t("numbers.palletsPerHrHint", { dests: ops.activeDests, min: ops.intervalMin })} />
          <Row label={t("numbers.stacksPerHr")} value={int(k.stacksPerHr)} />
          <Row label={t("numbers.bandingsPerHr")} value={int(k.bandingsPerHr)} hint={t("numbers.bandingsPerHrHint")} />
          <Row label={t("numbers.machineCap")} value={int(k.machineCapPerHr)} hint={t("numbers.machineCapHint", { machines: ops.machines, per: perBand })} />
          <Row label={t("numbers.machineLoad")} value={pct(k.machineLoad)} status={loadStatus(k.machineLoad)} />
          <Row label={t("numbers.machinesNeeded")} value={int(k.machinesNeeded)} />
          <Row label={t("numbers.outPerHr")} value={int(k.outPerHr)} status={k.outPerHr < k.stacksPerHr - 0.5 ? "bad" : "good"} />
        </dl>
      </section>

      <section className="card" aria-labelledby="n-fk">
        <h3 id="n-fk">{t("numbers.forkliftTitle")}</h3>
        <p className="hint">{t("numbers.forkliftHint", { rule: t(`policy.${policy}`) })}</p>
        <dl className="dl">
          <Row label={t("numbers.movesToday")} value={dec(fk.today.movesPerStack)} />
          <Row label={t("numbers.movesNow")} value={dec(fk.now.movesPerStack)} status={fk.now.movesPerStack < fk.today.movesPerStack ? "good" : undefined} />
          <Row label={t("numbers.driveToday")} value={`${int(fk.today.metresPerStack)} m`} />
          <Row
            label={t("numbers.driveNow")}
            value={`${int(fk.now.metresPerStack)} m`}
            status={fk.now.metresPerStack < fk.today.metresPerStack ? "good" : "bad"}
            hint={t("numbers.driveNowHint", { pct: int(fk.now.backPct) })}
          />
          <Row label={t("numbers.digFetches")} value={`${dec(fk.today.digPct)}% → ${dec(fk.now.digPct)}%`} status={fk.now.digPct <= 0.05 ? "good" : undefined} />
        </dl>
      </section>

      <section className="card" aria-labelledby="n-floor">
        <h3 id="n-floor">{t("numbers.floorTitle")}</h3>
        <dl className="dl">
          <Row label={t("numbers.fkLoadToday")} value={pct(k.forkliftNow.load)} status={loadStatus(k.forkliftNow.load)} hint={t("numbers.fkLoadTodayHint", { n: int(k.forkliftNow.movesPerHr) })} />
          <Row label={t("numbers.fkLoadNew")} value={pct(k.forkliftProposed.load)} status={loadStatus(k.forkliftProposed.load)} hint={t("numbers.fkLoadTodayHint", { n: int(k.forkliftProposed.movesPerHr) })} />
          <Row label={t("numbers.digToday")} value={`${dec(k.forkliftNow.digMinPerHr)} min/hr`} />
          <Row label={t("numbers.digNew")} value={`${dec(k.forkliftProposed.digMinPerHr)} min/hr`} status="good" />
          <Row label={t("numbers.spots")} value={int(k.capacity)} hint={t("numbers.spotsHint", { lanes: layout.storage.length, deep: dims.laneDepthMax })} />
          <Row label={t("numbers.peakWaiting")} value={int(k.peakWaiting)} />
          <Row label={t("numbers.overflow")} value={int(k.overflow)} status={k.overflow ? "bad" : "good"} />
        </dl>
      </section>

      <section className="card" aria-labelledby="n-methods">
        <h3 id="n-methods">{t("numbers.methods")}</h3>
        <p className="hint">{t("numbers.methodsHint")}</p>
        <StrategyTable stats={model.stats} capacity={k.capacity} />
      </section>

      <section className="card" aria-labelledby="n-assume">
        <h3 id="n-assume">{t("numbers.assume")}</h3>
        <ul className="plain">
          <li>{t("numbers.assume1", { perBand, perStack, perTruck })}</li>
          <li>{t("numbers.assume2", { min: ops.moveMin, n: ops.forklifts })}</li>
          <li>{t("numbers.assume3", { max: ops.maxRun })}</li>
          <li>{t("numbers.assume4")}</li>
        </ul>
      </section>

      <section className="card" aria-labelledby="n-confirm">
        <h3 id="n-confirm">{t("numbers.confirm")}</h3>
        <ToConfirm dims={dims} />
      </section>
    </div>
  );
}