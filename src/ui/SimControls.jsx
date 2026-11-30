import { useStore, PLAYBACK_N } from "../state/store.js";
import { useT } from "../i18n/index.js";
import Icon from "./Icon.jsx";
import Segmented from "./Segmented.jsx";

export const SPEEDS = [0.5, 1, 2, 4];

export function caption(ev, codes, layout, t) {
  if (!ev) return t("player.idle");
  const code = codes[ev.p.d] ?? `D${ev.p.d + 1}`;
  const pallet = `${code} ${ev.p.h === 4 ? t("player.palletBig") : t("player.palletSmall")}`;
  const lane =
    ev.lane != null
      ? ev.where === "R1"
        ? t("player.room1Line", { n: ev.lane + 1 })
        : t("player.lineId", { id: layout.storage[ev.lane]?.id })
      : null;
  const end = ev.side === "back" ? t("player.back") : t("player.front");
  const cost =
    ev.moves != null
      ? t("player.cost", { moves: ev.moves, metres: Math.round(ev.metres || 0) })
      : "";
  const laneLabel = lane ?? t("player.itsLine");
  const laneA = lane ?? t("player.aLine");
  switch (ev.type) {
    case "dig":
      return t("player.dig", { pallet, n: ev.blockers.length, cost });
    case "stack":
      return ev.fromHold
        ? t("player.stackHold", { pallet, cost })
        : t("player.stackLine", { pallet, end, lane: laneLabel, cost });
    case "hold":
      return t("player.hold", { pallet, cost });
    case "overflow":
      return t("player.overflow", { pallet, cost });
    case "store":
      return t("player.store", {
        pallet,
        end,
        lane: laneA,
        mixed: ev.mixed ? t("player.sharedLine") : "",
        cost,
      });
    default:
      return pallet;
  }
}

// Playback state shared by the desktop player and the mobile dock.
export function usePlayback(model) {
  const step = useStore((s) => s.step);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const codes = useStore((s) => s.destCodes);
  const { setStep, setPlaying, setSpeed } = useStore.getState();
  const done = step >= PLAYBACK_N;
  const evs = model.playback.events || [];
  const ev = step > 0 ? evs[step - 1] : null;
  let mv = 0,
    m = 0,
    st = 0;
  for (let i = 0; i < Math.min(step, evs.length); i++) {
    mv += evs[i].moves || 0;
    m += evs[i].metres || 0;
    if (evs[i].type === "stack" || evs[i].type === "dig") st++;
  }
  const togglePlay = () => {
    if (done) setStep(0);
    setPlaying(!playing || done);
  };
  const scrubTo = (v) => {
    setPlaying(false);
    setStep(v);
  };
  return { step, playing, speed, codes, done, ev, mv, m, st, togglePlay, scrubTo, setStep, setPlaying, setSpeed };
}

export function playLabel(p, t) {
  return p.playing ? t("player.pause") : p.done ? t("player.replay") : t("player.play");
}

export function playIcon(p) {
  return p.playing ? "pause" : p.done ? "restart" : "play";
}

export default function SimControls({ model }) {
  const p = usePlayback(model);
  const { step, speed, codes, done, ev, mv, m, st, togglePlay, scrubTo, setStep, setPlaying, setSpeed } = p;
  const t = useT();

  const scrubInput = (
    <input
      type="range"
      min={0}
      max={PLAYBACK_N}
      step={1}
      value={step}
      onChange={(e) => scrubTo(+e.target.value)}
      aria-label={t("player.scrubAria")}
      aria-valuetext={t("player.scrubValue", { step, total: PLAYBACK_N })}
      style={{ "--p": `${(step / PLAYBACK_N) * 100}%` }}
    />
  );

  return (
    <section className="player" aria-label={t("player.aria")}>
      <div className="player-buttons">
        <button type="button" className="btn btn-primary player-play" onClick={togglePlay} aria-label={playLabel(p, t)}>
          <Icon name={playIcon(p)} />
          <span>{playLabel(p, t)}</span>
        </button>
        <button type="button" className="icon-btn" aria-label={t("player.back")} onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }} disabled={step <= 0}>
          <Icon name="back" />
        </button>
        <button type="button" className="icon-btn" aria-label={t("player.forward")} onClick={() => { setPlaying(false); setStep(Math.min(PLAYBACK_N, step + 1)); }} disabled={done}>
          <Icon name="step" />
        </button>
        <button type="button" className="icon-btn" aria-label={t("player.restart")} onClick={() => { setStep(0); setPlaying(true); }}>
          <Icon name="restart" />
        </button>
      </div>

      <div className="scrub">
        {scrubInput}
        <div className="scrub-meta">
          <span className="num scrub-count">
            {step}
            <span className="muted"> / {PLAYBACK_N}</span>
          </span>
          <span className="scrub-caption" aria-live="off">
            {caption(ev, codes, model.layout, t)}
          </span>
          {step > 0 && (
            <span className="scrub-caption muted num" aria-live="off">
              {t("player.forkliftSoFar", { mv, m: Math.round(m), st })}
            </span>
          )}
        </div>
      </div>

      <Segmented
        label={t("player.speed")}
        value={speed}
        onChange={setSpeed}
        options={SPEEDS.map((v) => ({ value: v, label: `${v}×`, aria: t("player.speedAria", { v }) }))}
        small
      />
    </section>
  );
}