import { useStore, DEST_COLORS, strategyOptions } from "../state/store.js";
import { useT } from "../i18n/index.js";
import NumberField from "./NumberField.jsx";
import Segmented from "./Segmented.jsx";
import ChoiceList from "./ChoiceList.jsx";
import MachineList from "./MachineList.jsx";
import DestinationToggle from "./DestinationToggle.jsx";

export default function Settings({ model }) {
  const t = useT();
  const { dims, ops, layout } = model;
  const strategy = useStore((s) => s.strategy);
  const codes = useStore((s) => s.destCodes);
  const djMoussa = useStore((s) => s.djMoussa);
  const { setDims, setOps, setStrategy, setDestCode, setDjMoussa, reset } = useStore.getState();

  return (
    <div className="stack">
      <MachineList model={model} />

      <section className="card" aria-labelledby="s-dest">
        <h3 id="s-dest">{t("settings.destinations")}</h3>
        <DestinationToggle />
        <details className="codes">
          <summary>{t("settings.editCodes")}</summary>
          <div className="code-grid">
            {codes.map((c, i) => (
              <label key={i} className="code" style={{ "--dot": DEST_COLORS[i] }}>
                <span className="dot" aria-hidden="true" />
                <span className="sr-only">{t("settings.destCodeSr", { n: i + 1 })}</span>
                <input value={c} maxLength={8} onChange={(e) => setDestCode(i, e.target.value.toUpperCase())} />
              </label>
            ))}
          </div>
        </details>
      </section>

      <section className="card" aria-labelledby="s-room">
        <h3 id="s-room">{t("settings.rooms")}</h3>
        <NumberField label={t("settings.roomDepth")} confirm unit={t("settings.unitM")} value={dims.depth} min={3} max={20} step={0.1} onChange={(v) => setDims({ depth: v })} hint={t("settings.roomDepthHint")} />
        <NumberField label={t("settings.aisle")} confirm unit={t("settings.unitM")} value={dims.aisle} min={2} max={8} step={0.1} onChange={(v) => setDims({ aisle: v })} />
        <div className="field">
          <span className="field-label" id="s-orient">
            {t("settings.orientation")}
            <span className="flag">{t("field.toConfirm")}</span>
          </span>
          <Segmented
            label={t("settings.orientation")}
            value={dims.orientation}
            onChange={(v) => setDims({ orientation: v })}
            options={[
              { value: "short", label: t("settings.orientShort") },
              { value: "long", label: t("settings.orientLong") },
            ]}
          />
        </div>
        <NumberField
          label={t("settings.laneDepth")}
          unit={t("settings.laneDepthUnit")}
          value={dims.laneDepthMax}
          min={1}
          max={6}
          onChange={(v) => setDims({ laneDepthMax: v })}
          hint={t("settings.laneDepthHint")}
        />
        <NumberField
          label={t("settings.extraLanes")}
          value={dims.extraLanes}
          min={0}
          max={16}
          onChange={(v) => setDims({ extraLanes: v })}
          hint={t("settings.extraLanesHint", { lanes: layout.storage.length, spots: layout.capacity })}
        />
      </section>

      <section className="card" aria-labelledby="s-ops">
        <h3 id="s-ops">{t("settings.operations")}</h3>
        <NumberField label={t("settings.interval")} unit={t("settings.unitMin")} value={ops.intervalMin} min={1} max={30} step={0.5} onChange={(v) => setOps({ intervalMin: v })} />
        <NumberField label={t("settings.destsPerMachine")} value={ops.destsPerMachine ?? 3} min={1} max={6} onChange={(v) => setOps({ destsPerMachine: v })} hint={t("settings.destsPerMachineHint")} />
        <NumberField label={t("settings.destsPerStacker")} value={ops.destsPerStacker ?? 8} min={1} max={13} onChange={(v) => setOps({ destsPerStacker: v })} hint={t("settings.destsPerStackerHint")} />
        <NumberField label={t("settings.destsPerTruck")} value={ops.destsPerTruck ?? 5} min={1} max={13} onChange={(v) => setOps({ destsPerTruck: v })} hint={t("settings.destsPerTruckHint")} />
        <NumberField label={t("settings.moveMin")} unit={t("settings.unitMin")} value={ops.moveMin} min={0.5} max={10} step={0.5} onChange={(v) => setOps({ moveMin: v })} hint={t("settings.moveMinHint")} />
        <NumberField label={t("settings.maxRun")} value={ops.maxRun} min={1} max={15} onChange={(v) => setOps({ maxRun: v })} hint={t("settings.maxRunHint")} />
        <NumberField label={t("settings.mix")} value={ops.mix} min={1} max={5} onChange={(v) => setOps({ mix: v })} hint={t("settings.mixHint")} />
        <NumberField label={t("settings.seed")} value={ops.seed} min={1} max={999} onChange={(v) => setOps({ seed: v })} />
        <div className="field">
          <ChoiceList legend={t("settings.storageMethod")} name="strategy" value={strategy} onChange={setStrategy} options={strategyOptions(t)} />
        </div>
      </section>

      <details className="card advanced">
        <summary>
          <span>{t("settings.advanced")}</span>
          <svg className="advanced-chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className="advanced-body">
          <label className="switch-row">
            <span className="switch-text">
              <span className="switch-title">{t("settings.djMoussa")}</span>
              <span className="hint">{t("settings.djMoussaHint")}</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={djMoussa} onChange={(e) => setDjMoussa(e.target.checked)} />
          </label>
        </div>
      </details>

      <div className="row">
        <button type="button" className="btn" onClick={reset}>
          {t("settings.reset")}
        </button>
      </div>
    </div>
  );
}