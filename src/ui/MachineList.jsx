// Machines list: every machine type with how many the work needs, how many are in use, and its load.
// Auto (default per scenario) fills in the need; − / + switches the row to manual and changes the count.
import { useStore } from "../state/store.js";
import { BANDING_MAX, MACHINE_LIMIT } from "../sim/kpis.js";
import { loadStatus, pct, statusWord } from "./format.js";
import { useT } from "../i18n/index.js";

function Row({ id, name, what, used, need, autoKey, countKey, load, note, max = MACHINE_LIMIT, t }) {
  const auto = useStore((s) => !!s.ops[autoKey]);
  const setOps = useStore((s) => s.setOps);
  const status = load != null ? loadStatus(load) : used >= need ? "good" : "bad";
  const short = Math.max(0, need - used);
  const set = (n) => setOps({ [autoKey]: false, [countKey]: Math.max(1, Math.min(max, n)) });
  return (
    <li className="mrow" data-status={status} aria-labelledby={`${id}-name`}>
      <div className="mrow-head">
        <div className="mrow-title">
          <span id={`${id}-name`} className="mrow-name">
            {name}
          </span>
          <span className="mrow-what">{what}</span>
        </div>
        <div className="mrow-step" role="group" aria-label={t("machines.inUse", { name })}>
          <button type="button" className="mrow-btn" onClick={() => set(used - 1)} disabled={used <= 1} aria-label={t("machines.less", { name })}>
            −
          </button>
          <output className="mrow-count num" aria-live="polite">
            {used}
          </output>
          <button type="button" className="mrow-btn" onClick={() => set(used + 1)} disabled={used >= max} aria-label={t("machines.more", { name })}>
            +
          </button>
        </div>
      </div>
      <div className="mrow-meta">
        <span>
          {t("machines.needed")} <strong className="num">{need}</strong>
          {short > 0 ? <span className="mrow-short">{t("machines.shortBy", { n: short })}</span> : null}
        </span>
        {load != null && (
          <span className="mrow-load">
            {t("machines.load")} <strong className="num">{pct(load)}</strong> <span className="mrow-word">{statusWord(status)}</span>
          </span>
        )}
        <button
          type="button"
          className="mrow-auto"
          aria-pressed={auto}
          onClick={() => setOps(auto ? { [autoKey]: false } : { [autoKey]: true })}
          title={auto ? t("machines.autoTitleOn") : t("machines.autoTitleOff")}
        >
          {auto ? t("machines.autoOn") : t("machines.autoOff")}
        </button>
      </div>
      {load != null && (
        <div className="meter mrow-meter" aria-hidden="true">
          <i style={{ width: `${Math.min(load, 1) * 100}%` }} />
          {load > 1 && <b className="meter-over" />}
        </div>
      )}
      {note && <p className="hint mrow-note">{note}</p>}
    </li>
  );
}

export default function MachineList({ model }) {
  const t = useT();
  const { ops, kpis: k, need } = model;
  const over = need.machines > BANDING_MAX;
  const perBand = ops.destsPerMachine ?? 3;
  const perStack = ops.destsPerStacker ?? 8;
  const perTruck = ops.destsPerTruck ?? 5;
  let bandNote;
  if (over) bandNote = t("machines.banding.noteOver", { dests: ops.activeDests, need: need.machines, max: BANDING_MAX });
  else if (ops.machines < BANDING_MAX) bandNote = ops.machines === BANDING_MAX - 1 ? t("machines.banding.noteSpareOne") : t("machines.banding.noteSpareMore");
  else bandNote = t("machines.banding.noteAll");

  return (
    <section className="card" aria-labelledby="s-machines" id="machines">
      <h3 id="s-machines">{t("machines.title")}</h3>
      <p className="hint">{t("machines.hint", { perBand, perStack, perTruck })}</p>
      <ul className="mlist">
        <Row
          id="m-band"
          name={t("machines.banding.name")}
          what={t("machines.banding.what", { n: perBand, max: BANDING_MAX })}
          max={BANDING_MAX}
          used={ops.machines}
          need={need.machines}
          autoKey="machinesAuto"
          countKey="machines"
          load={k.machineLoad}
          note={bandNote}
          t={t}
        />
        <Row
          id="m-stack"
          name={t("machines.stacker.name")}
          what={t("machines.stacker.what", { n: perStack })}
          used={ops.forklifts}
          need={need.forklifts}
          autoKey="forkliftsAuto"
          countKey="forklifts"
          load={k.forkliftProposed.load}
          t={t}
        />
        <Row
          id="m-truck"
          name={t("machines.trucks.name")}
          what={t("machines.trucks.what", { n: perTruck })}
          used={ops.trucks}
          need={need.trucks}
          autoKey="trucksAuto"
          countKey="trucks"
          load={k.truckLoad}
          t={t}
        />
      </ul>
    </section>
  );
}