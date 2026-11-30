import { useRef } from "react";
import { useStore, SCENARIOS, SCENARIO_FOCUS, PLAYBACK_N, scenarioCopy } from "../state/store.js";
import { useT } from "../i18n/index.js";
import { int, dec, pct, loadStatus, storageStatus, statusWord } from "./format.js";
import { SPEEDS, caption, usePlayback, playIcon, playLabel } from "./SimControls.jsx";
import Icon from "./Icon.jsx";

// One focus number: full label, value, optional unit/sub, status dot.
function focusStat(key, model, t) {
  const { kpis: k, ops, forklift: fk } = model;
  const now = k.forkliftNow.digMinPerHr;
  const prop = k.forkliftProposed.digMinPerHr;
  switch (key) {
    case "digging":
      return { label: t("dock.focus.digging"), value: dec(now), unit: t("dock.focus.unitMinHr"), status: now > 1 ? "bad" : now > 0.2 ? "warn" : "good" };
    case "diggingDrop":
      return { label: t("dock.focus.diggingDrop"), value: `${dec(now)} → ${dec(prop)}`, unit: t("dock.focus.unitMinHr"), status: prop < now ? "good" : undefined };
    case "drive":
      return {
        label: t("dock.focus.drive"),
        value: `${int(fk.today.metresPerStack)} → ${int(fk.now.metresPerStack)}`,
        unit: t("dock.focus.unitM"),
        status: fk.now.metresPerStack < fk.today.metresPerStack ? "good" : "bad",
      };
    case "load":
      return { label: t("dock.focus.load"), value: pct(k.machineLoad), unit: t("dock.focus.machines", { n: ops.machines }), status: loadStatus(k.machineLoad) };
    case "bandings":
      return {
        label: t("dock.focus.bandings"),
        value: int(k.bandingsPerHr),
        unit: t("dock.focus.ofCap", { cap: int(k.machineCapPerHr) }),
        status: k.bandingsPerHr > k.machineCapPerHr ? "bad" : "good",
      };
    case "storage":
      return { label: t("dock.focus.storage"), value: int(k.peakWaiting), unit: t("dock.focus.ofSpots", { spots: int(k.capacity) }), status: storageStatus(k) };
    default:
      return null;
  }
}

function openPanel(panel) {
  const st = useStore.getState();
  st.setPanel(panel);
  st.setPanelOpen(true);
}

// Mobile/tablet bottom dock, built around the 4-step story:
// which scenario am I on, what does it show (2 numbers), watch it play, then read / check / change in a dialog.
export default function MobileDock({ model }) {
  const t = useT();
  const scenario = useStore((s) => s.scenario);
  const setScenario = useStore((s) => s.setScenario);
  const p = usePlayback(model);
  const idx = Math.max(0, SCENARIOS.findIndex((s) => s.id === scenario));
  const copy = scenarioCopy(scenario, t);
  const go = (d) => {
    const n = SCENARIOS[idx + d];
    if (n) setScenario(n.id);
  };

  // Horizontal swipe on the scenario header switches scenario.
  const swipe = useRef(null);
  const onDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      go(dx < 0 ? 1 : -1);
      swipe.current = "swiped";
    }
  };

  const stats = (SCENARIO_FOCUS[scenario] || []).map((k) => [k, focusStat(k, model, t)]).filter(([, s]) => s);
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(p.speed) + 1) % SPEEDS.length];

  return (
    <section className="mdock" aria-label={t("dock.aria")}>
      <div
        className="mdock-scn"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (swipe.current = null)}
        onClickCapture={(e) => {
          // the click that ends a swipe must not also open the story
          if (swipe.current === "swiped") {
            swipe.current = null;
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <button type="button" className="icon-btn mdock-arrow" aria-label={t("dock.prev")} onClick={() => go(-1)} disabled={idx <= 0}>
          <Icon name="chevronLeft" />
        </button>
        <button
          type="button"
          className="mdock-title"
          aria-label={`${copy.title}. ${t("dock.openStory")}`}
          onClick={() => openPanel("story")}
        >
          <span className="mdock-kicker">
            <span className="num">{t("dock.of", { n: idx + 1, total: SCENARIOS.length })}</span>
            <span className="mdock-dots" aria-hidden="true">
              {SCENARIOS.map((s, i) => (
                <i key={s.id} data-on={i === idx || undefined} />
              ))}
            </span>
          </span>
          <span className="mdock-name">{copy.title}</span>
          <span className="mdock-sub">{copy.sub}</span>
        </button>
        <button type="button" className="icon-btn mdock-arrow" aria-label={t("dock.next")} onClick={() => go(1)} disabled={idx >= SCENARIOS.length - 1}>
          <Icon name="chevronRight" />
        </button>
      </div>

      {stats.length > 0 && (
        <button type="button" className="mdock-stats" onClick={() => openPanel("numbers")}>
          <span className="sr-only">{t("dock.openNumbers")}: </span>
          {stats.map(([k, s]) => (
            <span key={k} className="mdock-stat" data-status={s.status}>
              <span className="mdock-stat-label">{s.label}</span>
              <span className="mdock-stat-value">
                <span className="num">{s.value}</span>
                {s.unit && <span className="mdock-stat-unit">{s.unit}</span>}
                {s.status && (
                  <span className="mdock-stat-dot" title={statusWord(s.status)}>
                    <span className="sr-only">{statusWord(s.status)}</span>
                  </span>
                )}
              </span>
            </span>
          ))}
        </button>
      )}

      <div className="mdock-player" aria-label={t("player.aria")} role="group">
        <button type="button" className="btn btn-primary mdock-play" onClick={p.togglePlay} aria-label={playLabel(p, t)}>
          <Icon name={playIcon(p)} />
        </button>
        <div className="mdock-track">
          <div className="mdock-scrub">
            <input
              type="range"
              min={0}
              max={PLAYBACK_N}
              step={1}
              value={p.step}
              onChange={(e) => p.scrubTo(+e.target.value)}
              aria-label={t("player.scrubAria")}
              aria-valuetext={t("player.scrubValue", { step: p.step, total: PLAYBACK_N })}
              style={{ "--p": `${(p.step / PLAYBACK_N) * 100}%` }}
            />
            <span className="num mdock-count" aria-hidden="true">
              {p.step}
              <span className="muted">/{PLAYBACK_N}</span>
            </span>
          </div>
          <p className="mdock-caption" aria-live="off">
            {caption(p.ev, p.codes, model.layout, t)}
          </p>
        </div>
        <button
          type="button"
          className="mdock-speed num"
          onClick={() => p.setSpeed(nextSpeed)}
          aria-label={t("dock.speedCycle", { v: p.speed })}
        >
          {p.speed}×
        </button>
      </div>

      <nav className="mdock-nav" aria-label={t("panel.tabsLabel")}>
        {[
          ["settings", "sliders"],
          ["numbers", "numbers"],
          ["story", "story"],
        ].map(([id, icon]) => (
          <button key={id} type="button" className="mdock-nav-btn" onClick={() => openPanel(id)}>
            <Icon name={icon} size={18} />
            <span>{t(`panel.${id}`)}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}
