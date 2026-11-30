import { int, dec, pct, loadStatus, storageStatus, statusWord } from "./format.js";
import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";

// Open Settings at the Machines list (desktop side panel or the mobile dialog).
function openMachines() {
  const st = useStore.getState();
  st.setPanel("settings");
  if (st.panelCollapsed) st.setPanelCollapsed(false);
  st.setPanelOpen(true);
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("machines")?.scrollIntoView({ behavior: "smooth", block: "start" })));
}

function Tile({ status, label, value, unit, children, meter }) {
  return (
    <div className="kpi" data-status={status}>
      <div className="kpi-label">
        <span className="kpi-label-text" title={label}>
          {label}
        </span>
      </div>
      <div className="kpi-value">
        <span className="num">{value}</span>
        {unit && <span className="kpi-unit">{unit}</span>}
        {status && (
          <span className="kpi-chip" title={statusWord(status)}>
            <span className="sr-only">: </span>
            {statusWord(status)}
          </span>
        )}
      </div>
      {meter != null && (
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${Math.min(meter, 1) * 100}%` }} />
          {meter > 1 && <b className="meter-over" />}
        </div>
      )}
      <div className="kpi-sub">{children}</div>
    </div>
  );
}

// The resource case in four numbers. `kpis` from useModel().
// `compact` = dense row (print / small spaces).
export default function KpiStrip({ kpis, ops, compact = false }) {
  const t = useT();
  const load = loadStatus(kpis.machineLoad);
  const store = storageStatus(kpis);
  const gap = kpis.bandingsPerHr - kpis.machineCapPerHr;
  const now = kpis.forkliftNow.digMinPerHr;
  const prop = kpis.forkliftProposed.digMinPerHr;
  const extra = Math.max(0, kpis.machinesNeeded - ops.machines);

  return (
    <section className={`kpis${compact ? " kpis-compact" : ""}`} aria-label={t("kpi.stripAria")}>
      <Tile status={load} label={t("kpi.machineLoad.label")} value={pct(kpis.machineLoad)} meter={kpis.machineLoad}>
        {kpis.machinesNeeded > 3 ? (
          <>{t("kpi.machineLoad.needsMax", { n: kpis.machinesNeeded })} </>
        ) : extra > 0 ? (
          <>{t("kpi.machineLoad.needsUsed", { n: kpis.machinesNeeded, used: ops.machines })} </>
        ) : (
          <>{t("kpi.machineLoad.underTarget", { used: ops.machines })} </>
        )}
        <button type="button" className="kpi-link" onClick={openMachines}>
          {t("kpi.adjustMachines")}
        </button>
      </Tile>
      <Tile status={gap > 0 ? "bad" : "good"} label={t("kpi.bandings.label")} value={int(kpis.bandingsPerHr)} unit={t("kpi.bandings.unit", { cap: int(kpis.machineCapPerHr) })}>
        {gap > 0 ? <>{t("kpi.bandings.over", { gap: int(gap) })}</> : <>{t("kpi.bandings.ok")}</>}
      </Tile>
      <Tile status={store} label={t("kpi.peak.label")} value={int(kpis.peakWaiting)} unit={t("kpi.peak.unit", { spots: int(kpis.capacity) })} meter={kpis.peakWaiting / Math.max(kpis.capacity, 1)}>
        {kpis.overflow > 0 ? <>{t("kpi.peak.overflow", { n: int(kpis.overflow) })}</> : <>{t("kpi.peak.ok")}</>}
      </Tile>
      <Tile status={prop < now ? "good" : undefined} label={t("kpi.digging.label")} value={dec(now)} unit={t("kpi.digging.unitToday")}>
        {prop < now ? <>{t("kpi.digging.drops", { n: dec(prop) })}</> : <>{t("kpi.digging.same", { n: dec(prop) })}</>}
      </Tile>
    </section>
  );
}
