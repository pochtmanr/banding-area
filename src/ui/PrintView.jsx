import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore, useModel, scenarioCopy, strategyOptions } from "../state/store.js";
import { rules, toConfirm } from "./content.js";
import { int, dec, pct, loadStatus, storageStatus, statusWord } from "./format.js";
import { localeTag, useT } from "../i18n/index.js";
import StrategyTable from "./StrategyTable.jsx";
import PrintLegend from "./PrintLegend.jsx";
import Icon from "./Icon.jsx";

// A4 landscape report, 3 pages. Screen: full-screen preview with paper sheets at real size (scaled down
// on small screens). Print: the only thing on paper, one sheet per page.

const PAGES = 3;
// Floor plan frame on page 2, in mm. The capture is rendered at the same aspect ratio, ~300 dpi.
const FRAME_MM = { w: 200, h: 152 };
const PX_PER_MM = 12;
const SCALE_BAR_M = 5;
const SHEET_PX = (297 / 25.4) * 96; // A4 landscape width in CSS px
const FIT_MIN = 0.8; // smallest font scale the auto-fit may use

// Browser-menu printing (Shell's beforeprint handler) mounts the report while the print is already
// under way: no auto-print then, and the plan is captured synchronously so it has a chance to appear.
let menuPrint = false;
export function markMenuPrint() {
  menuPrint = true;
}

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const CAPTURE_OPTS = { width: FRAME_MM.w * PX_PER_MM, height: FRAME_MM.h * PX_PER_MM, background: "#ffffff" };

function syncCapture() {
  try {
    const r = useStore.getState().capture?.({ ...CAPTURE_OPTS, sync: true });
    return r && r.url ? r : null;
  } catch {
    return null;
  }
}

function Status({ status, children }) {
  return (
    <span className="pstat" data-status={status}>
      <span className="pstat-dot" aria-hidden="true" />
      {children}
    </span>
  );
}

function Sheet({ n, title, kicker, foot, credit, children, t }) {
  return (
    <section className="pg" aria-label={t("print.pageAria", { n, total: PAGES, title })}>
      <header className="pg-head">
        <div className="pg-title">
          <div className="pg-kicker">{kicker}</div>
          <h2>{title}</h2>
        </div>
        <div className="pg-meta">
          <div className="pg-meta-s">{foot.scenario}</div>
          <div>{foot.date}</div>
        </div>
      </header>
      <div className="pg-body">{children}</div>
      <footer className="pg-foot">
        <span>{t("print.footLine", { scenario: foot.scenario, date: foot.date })}</span>
        {credit && <span className="pg-credit">{credit}</span>}
        <span className="num">{t("print.pageOf", { n, total: PAGES })}</span>
      </footer>
    </section>
  );
}

export default function PrintView() {
  const t = useT();
  const model = useModel();
  const { kpis: k, ops, dims, layout, strategy } = model;
  const scenario = useStore((s) => s.scenario);
  const codes = useStore((s) => s.destCodes);
  const setPrinting = useStore((s) => s.setPrinting);
  const captureFn = useStore((s) => s.capture);
  const djMoussa = useStore((s) => !!s.djMoussa);
  const ruleList = rules(t);
  const confirmList = toConfirm(dims, t);
  const stratOpts = strategyOptions(t);

  // undefined = capturing, null = unavailable, else { url, mPerPx, box, width, height }
  const [img, setImg] = useState(() => (menuPrint ? syncCapture() : undefined));
  const [decoded, setDecoded] = useState(false);
  const [fontsReady, setFontsReady] = useState(() => !document.fonts);
  const [zoom, setZoom] = useState(1);
  const printed = useRef(menuPrint);
  const closeRef = useRef(null);
  const reportRef = useRef(null);
  const planRef = useRef(null);
  const thumbRef = useRef(null);

  const sc = scenarioCopy(scenario, t);
  const now = new Date();
  const date = now.toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" });
  const scenarioLabel = sc ? `${t("print.titleScenario")} ${sc.n} ${sc.title}` : t("print.titleScenario");
  const foot = { scenario: scenarioLabel, date };
  const kicker = t("print.kicker");
  const docTitle = t("print.docTitle", { scenario: sc?.title ?? scenario, date: isoDate(now) });

  // Plan image. Waits a few seconds for the 3D scene to register its capture if it is still loading.
  useEffect(() => {
    if (img !== undefined) return;
    if (!captureFn) {
      const t = setTimeout(() => setImg((v) => (v === undefined ? null : v)), 5000);
      return () => clearTimeout(t);
    }
    let alive = true;
    (async () => {
      let r = null;
      try {
        r = await Promise.resolve(captureFn(CAPTURE_OPTS));
      } catch {
        r = null;
      }
      if (!alive) {
        if (r?.url?.startsWith("blob:")) URL.revokeObjectURL(r.url);
        return;
      }
      setImg(r && r.url ? r : null);
    })();
    return () => {
      alive = false;
    };
  }, [captureFn, img]);

  // Revoke the object URL when the image changes or the report closes.
  const url = img?.url;
  useEffect(
    () => () => {
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    },
    [url]
  );

  // Decode the plan images before printing so they are on paper, not blank boxes.
  useEffect(() => {
    if (!url) {
      setDecoded(img === null);
      return;
    }
    setDecoded(false);
    let alive = true;
    const els = [planRef.current, thumbRef.current].filter(Boolean);
    const one = (el) =>
      typeof el.decode === "function"
        ? el.decode().catch(() => {})
        : new Promise((res) => {
            if (el.complete) return res();
            el.addEventListener("load", res, { once: true });
            el.addEventListener("error", res, { once: true });
          });
    Promise.all(els.map(one)).then(() => alive && setDecoded(true));
    return () => {
      alive = false;
    };
  }, [url, img]);

  useEffect(() => {
    let alive = true;
    document.fonts?.ready.then(() => alive && setFontsReady(true), () => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Good PDF file name: browsers use the document title.
  useEffect(() => {
    const prev = document.title;
    document.title = `Banding area plan – ${scenarioLabel} – ${isoDate(new Date())}`;
    return () => {
      document.title = prev;
    };
  }, [scenarioLabel]);

  useEffect(() => {
    const done = () => setPrinting(false);
    const esc = (e) => e.key === "Escape" && done();
    window.addEventListener("afterprint", done);
    window.addEventListener("keydown", esc);
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("afterprint", done);
      window.removeEventListener("keydown", esc);
      menuPrint = false;
    };
  }, [setPrinting]);

  // Screen preview: real-size sheets, scaled down to fit narrow windows.
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, Math.max(0.2, (window.innerWidth - 32) / SHEET_PX)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Auto-fit: if a page's content is taller than its sheet, step its type down until it fits,
  // so nothing is clipped and nothing spills onto an extra page.
  useLayoutEffect(() => {
    const bodies = reportRef.current?.querySelectorAll(".pg-body") ?? [];
    bodies.forEach((b) => {
      let f = 1;
      b.style.setProperty("--fit", "1");
      while (b.scrollHeight > b.clientHeight + 1 && f > FIT_MIN) {
        f = Math.round((f - 0.03) * 100) / 100;
        b.style.setProperty("--fit", String(f));
      }
    });
  }, [fontsReady, img, decoded, zoom, model]);

  const ready = img !== undefined && decoded && fontsReady;

  useEffect(() => {
    if (!ready || printed.current) return;
    let cancelled = false;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (cancelled || printed.current) return;
        printed.current = true;
        window.print();
      })
    );
    return () => {
      cancelled = true;
    };
  }, [ready]);

  const extraMachines = Math.max(0, k.machinesNeeded - ops.machines);
  const store = storageStatus(k);
  const load = loadStatus(k.machineLoad);
  const digNow = k.forkliftNow.digMinPerHr;
  const digNew = k.forkliftProposed.digMinPerHr;
  const active = codes.slice(0, ops.activeDests);

  // Plan scale (the image fills FRAME_MM exactly, same aspect ratio).
  const worldW = img ? img.mPerPx * img.width : 0;
  const barPct = img ? Math.min(100, (SCALE_BAR_M / worldW) * 100) : 0;
  const scaleN = img ? Math.round((worldW * 1000) / FRAME_MM.w / 10) * 10 : 0;

  const planCaption = t("print.planCaption", {
    lanes: layout.storage.length,
    spots: int(layout.capacity),
    widths: dims.roomWidths.join(" m, "),
    depth: dims.depth,
  });

  const placeholder = (
    <div className="plan-empty">
      <span>{img === undefined ? t("print.rendering") : t("print.preparing")}</span>
    </div>
  );

  useEffect(() => {
    if (docTitle) document.title = docTitle;
  }, [docTitle]);

  return (
    <div className="print-view" role="dialog" aria-modal="true" aria-label={t("print.aria")}>
      <div className="print-toolbar">
        <div className="print-toolbar-text">
          <strong>{t("print.toolbarTitle")}</strong>
          <span>{t("print.toolbarSub")}</span>
        </div>
        <div className="row">
          <span className="print-state" aria-live="polite">
            {ready ? "" : img === undefined ? t("print.rendering") : t("print.preparing")}
          </span>
          <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={!ready}>
            <Icon name="print" />
            {t("print.printBtn")}
          </button>
          <button ref={closeRef} type="button" className="btn" onClick={() => setPrinting(false)}>
            <Icon name="close" />
            {t("print.close")}
          </button>
        </div>
      </div>

      <article className="report" ref={reportRef} style={{ "--zoom": zoom }}>
        {/* Page 1: summary */}
        <Sheet n={1} title={t("print.page1Title")} kicker={kicker} foot={foot} t={t}>
          <div className="p1">
            <div className="p1-lead">
              <h1>{t("print.fallbackTitle")}</h1>
              <p className="p-lead">{k.machineLoad > 1 ? t("print.leadOver") : t("print.leadOk")}</p>
            </div>

            <div className="pks">
              <div className="pk" data-status={load}>
                <div className="pk-label">{t("print.machineLoad")}</div>
                <div className="pk-value num">{pct(k.machineLoad)}</div>
                <Status status={load}>{statusWord(load)}</Status>
                <p className="pk-sub">{t("print.machineLoadSub", { need: int(k.bandingsPerHr), machines: ops.machines, cap: int(k.machineCapPerHr) })}</p>
              </div>
              <div className="pk" data-status={extraMachines ? "bad" : "good"}>
                <div className="pk-label">{t("numbers.machinesNeeded")}</div>
                <div className="pk-value num">{k.machinesNeeded}</div>
                <Status status={extraMachines ? "bad" : "good"}>{extraMachines ? t("print.shortBy", { n: extraMachines }) : t("print.covered")}</Status>
              </div>
              <div className="pk" data-status={store}>
                <div className="pk-label">{t("print.peakWaiting")}</div>
                <div className="pk-value num">
                  {int(k.peakWaiting)} <span className="pk-unit">{t("print.peakUnit", { spots: int(k.capacity) })}</span>
                </div>
                <Status status={store}>{statusWord(store)}</Status>
                <p className="pk-sub">{k.overflow ? t("print.peakOverflow", { n: int(k.overflow) }) : t("print.peakOk")}</p>
              </div>
              <div className="pk" data-status="good">
                <div className="pk-label">{t("print.digging")}</div>
                <div className="pk-value num">
                  {dec(digNow)} <span className="pk-unit">{t("kpi.digging.unitToday")}</span>
                </div>
                <Status status="good">{digNew < digNow ? t("print.improved") : t("print.noChange")}</Status>
              </div>
            </div>

            <div className="p1-grid">
              <div className="p1-left">
                <div className="ask">
                  <h3>{t("print.askTitle")}</h3>
                  <ol className="ask-list">
                    <li>{t("print.askMachines", { need: k.machinesNeeded, used: ops.machines })}</li>
                    <li>{t("print.askStackers", { need: model.need.forklifts, used: ops.forklifts })}</li>
                    <li>{t("print.askTrucks", { need: model.need.trucks, used: ops.trucks })}</li>
                    <li>
                      {dims.extraLanes
                        ? t("print.askLanesExtra", { n: dims.extraLanes, spots: int(k.capacity) })
                        : store === "good"
                          ? t("print.askLanesOk", { spots: int(k.capacity), peak: int(k.peakWaiting) })
                          : t("print.askLanesMore", { peak: int(k.peakWaiting), spots: int(k.capacity) })}
                    </li>
                  </ol>
                </div>
                {sc && (
                  <div className="scenario-box">
                    <h3>
                      {sc.n}: {sc.title}
                    </h3>
                    <div className="scenario-sub">{sc.sub}</div>
                    <p>{sc.story}</p>
                  </div>
                )}
              </div>
              <figure className="thumb">
                <div className="thumb-frame">{img ? <img ref={thumbRef} src={img.url} alt="" /> : placeholder}</div>
                <figcaption>
                  <strong>{t("print.page2Title")}</strong>. {planCaption}
                </figcaption>
              </figure>
            </div>
          </div>
        </Sheet>

        {/* Page 2: floor plan */}
        <Sheet n={2} title={t("print.page2Title")} kicker={kicker} foot={foot} credit={djMoussa ? t("print.djCredit") : null} t={t}>
          <div className="p2">
            <figure className="plan">
              <div className="plan-frame">
                {img ? (
                  <>
                    <img ref={planRef} src={img.url} alt={t("print.planAlt")} />
                    <div className="scalebar" style={{ "--bar": `${barPct}%` }} aria-label={t("print.scaleBarAria")}>
                      <div className="scalebar-track">
                        {Array.from({ length: SCALE_BAR_M }, (_, i) => (
                          <span key={i} />
                        ))}
                      </div>
                      <div className="scalebar-labels num">
                        <span>0</span>
                        <span>{SCALE_BAR_M} m</span>
                      </div>
                    </div>
                  </>
                ) : (
                  placeholder
                )}
              </div>
            </figure>

            <aside className="p2-side">
              <PrintLegend codes={active} />
              <table className="titleblock">
                <tbody>
                  <tr>
                    <th scope="row">{t("print.titleProject")}</th>
                    <td>{t("app.title")}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleDrawing")}</th>
                    <td>{t("print.page2Title")}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleScenario")}</th>
                    <td>{sc ? `${sc.n} · ${sc.title}` : t("format.emDash")}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleLayout")}</th>
                    <td>{t("print.layoutValue", { lanes: layout.storage.length, spots: int(layout.capacity) })}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleRooms")}</th>
                    <td>{t("print.roomsValue", { widths: dims.roomWidths.join(" / "), depth: dims.depth })}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleScale")}</th>
                    <td className="num">{img ? t("print.scaleApprox", { n: int(scaleN) }) : t("format.emDash")}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleDate")}</th>
                    <td>{date}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.titleSheet")}</th>
                    <td className="num">{t("print.pageOf", { n: 2, total: PAGES })}</td>
                  </tr>
                </tbody>
              </table>
            </aside>
          </div>
        </Sheet>

        {/* Page 3: rules and method */}
        <Sheet n={3} title={t("print.page3Title")} kicker={kicker} foot={foot} t={t}>
          <div className="p3">
            <div className="p3-col">
              <h3>{t("print.rulesHeading")}</h3>
              <ol className="prules">
                {ruleList.map((r, i) => (
                  <li key={i}>
                    <span className="prule-n num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <strong>{r.title}.</strong> {r.text}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="p3-col">
              <h3>{t("print.methodHeading")}</h3>
              <StrategyTable stats={model.stats} capacity={k.capacity} />
              <h3>{t("print.assumptionsHeading")}</h3>
              <table className="table table-settings">
                <tbody>
                  <tr>
                    <th scope="row">{t("print.settings.activeDests")}</th>
                    <td>
                      {ops.activeDests}: {active.join(", ")}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.arrivals")}</th>
                    <td>{t("print.settings.arrivalsValue", { min: ops.intervalMin, max: ops.maxRun })}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.times")}</th>
                    <td>
                      {t("print.settings.timesValue", {
                        perBand: ops.destsPerMachine ?? 3,
                        perStack: ops.destsPerStacker ?? 8,
                        perTruck: ops.destsPerTruck ?? 5,
                        move: ops.moveMin,
                      })}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.machines")}</th>
                    <td>{t("print.settings.machinesValue", { machines: ops.machines, forklifts: ops.forklifts })}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.rooms")}</th>
                    <td>
                      {t("print.settings.roomsValue", { depth: dims.depth, aisle: dims.aisle, orient: dims.orientation })}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.lanes")}</th>
                    <td>{t("print.settings.lanesValue", { deep: dims.laneDepthMax, extra: dims.extraLanes })}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.method")}</th>
                    <td>{stratOpts.find((o) => o.value === strategy)?.aria ?? strategy}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t("print.settings.simulation")}</th>
                    <td>{t("print.settings.simulationValue", { seed: ops.seed, mix: ops.mix })}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="p3-col">
              <h3>{t("print.confirmHeading")}</h3>
              <ul className="pconfirm">
                {confirmList.map((c) => (
                  <li key={c.title}>
                    <strong>{c.title}.</strong> {c.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Sheet>
      </article>
    </div>
  );
}
