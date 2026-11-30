import { create } from "zustand";
import { useMemo } from "react";
import { DEFAULT_DIMS, computeLayout } from "../layout/compute.js";
import { BANDING_MAX, DEFAULT_OPS, MACHINE_LIMIT, bandingNeeded, capacityKpis, stackersNeeded, trucksNeeded } from "../sim/kpis.js";
import { arrivals, compare } from "../sim/engine.js";
import { runPolicy } from "../sim/placement.js";

// Storage rules the 3D playback can run (src/sim/placement.js). "best" = the recommended rule set:
// destination ends + first 3 waits on its Room 2 spot; on quiet days (<= 3 destinations) Room 1 lines too.
const STRATEGY_VALUES = ["anywhere", "dest", "dest-fb", "best"];

export function strategyOptions(t) {
  return STRATEGY_VALUES.map((value) => ({
    value,
    title: t(`strategy.${value}.title`),
    label: t(`strategy.${value}.label`),
    aria: t(`strategy.${value}.aria`),
    desc: t(`strategy.${value}.desc`),
    ...(value === "best" ? { recommended: true } : {}),
  }));
}
export const policyFor = (strategy, activeDests) => (strategy === "best" ? (activeDests <= 3 ? "ends-quiet" : "ends-r2") : strategy);

export const DEST_CODES = ["DUS4", "FRA7", "SCN2", "LCY3", "MUC1", "HAM2", "BER3", "CGN1", "STR2", "LEJ1", "NUE4", "DTM2", "HAJ1"];
// 13 distinguishable destination hues (OKLCH-ish, mid lightness, readable on light ground)
export const DEST_COLORS = ["#d9822b", "#2f7fc1", "#3a9d5d", "#c4463a", "#8a5cc2", "#1f9e9a", "#b5892a", "#d0568f", "#5b6fd6", "#7a8c2e", "#a8572f", "#3f8fb0", "#9b4d7a"];

export const SCENARIOS = [
  { id: "today", n: 1, strategy: "anywhere", ops: {}, dims: { extraLanes: 0 } },
  { id: "rules", n: 2, strategy: "best", ops: {}, dims: { extraLanes: 0 } },
  { id: "peak", n: 3, strategy: "best", ops: { activeDests: 7, maxRun: 7, mix: 4 }, dims: { extraLanes: 0 } },
  { id: "invest", n: 4, strategy: "best", ops: { activeDests: 7, maxRun: 7, mix: 4 }, dims: { extraLanes: 4 } },
];

// Mobile dock: the two numbers that tell each scenario's point (keys read in src/ui/MobileDock.jsx).
export const SCENARIO_FOCUS = {
  today: ["digging", "load"],
  rules: ["diggingDrop", "drive"],
  peak: ["load", "bandings"],
  invest: ["load", "storage"],
};

export function scenarioCopy(id, t) {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) return null;
  return {
    n: s.n,
    title: t(`scenario.${id}.title`),
    sub: t(`scenario.${id}.sub`),
    story: t(`scenario.${id}.story`),
  };
}

// Desktop layout choices survive a reload (per browser).
const pref = (k, d) => {
  try {
    const v = localStorage.getItem(`banding.${k}`);
    return v == null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const savePref = (k, v) => {
  try {
    localStorage.setItem(`banding.${k}`, JSON.stringify(v));
  } catch {
    /* private mode: keep it for this visit only */
  }
};

const base = { dims: { ...DEFAULT_DIMS }, ops: { ...DEFAULT_OPS } };

const clampCount = (n) => Math.max(1, Math.min(MACHINE_LIMIT, Math.round(n) || 1));

// Auto rows follow the floor rules (1 banding machine per 3 destinations, at most 3; 1 double stacker per 8;
// trucks 2, 3 at peak); manual rows keep what the user set.
function withMachines(ops) {
  return {
    ...ops,
    machines: Math.min(BANDING_MAX, ops.machinesAuto ? bandingNeeded(ops) : clampCount(ops.machines)),
    forklifts: ops.forkliftsAuto ? stackersNeeded(ops) : clampCount(ops.forklifts ?? 1),
    trucks: ops.trucksAuto ? trucksNeeded(ops) : clampCount(ops.trucks ?? 2),
  };
}

function applyScenario(s) {
  let ops = { ...base.ops, ...s.ops };
  ops = withMachines(ops);
  return {
    scenario: s.id,
    strategy: s.strategy,
    dims: { ...base.dims, ...s.dims },
    ops,
    step: 0,
  };
}

export const useStore = create((set, get) => ({
  ...applyScenario(SCENARIOS[0]),
  destCodes: [...DEST_CODES],
  playing: false,
  speed: 1, // pallets per second
  view: "orbit", // "orbit" | "top"
  printing: false,
  djMoussa: false, // easter egg: a DJ at the table area
  setDjMoussa: (djMoussa) => set({ djMoussa: !!djMoussa }),
  showDestPaths: true, // thin destination-colour lines on the floor, decant -> its room lines
  reserved: {}, // user-pinned lines: { laneId: destIndex }, e.g. { L1: 1 } = Room 3 line 1 is for FRA7
  setReserved: (laneId, dest) =>
    set((st) => {
      const r = { ...st.reserved };
      if (dest == null) delete r[laneId];
      else r[laneId] = dest;
      return { reserved: r };
    }),
  clearReserved: () => set({ reserved: {} }),
  selectedLane: null, // Room 3 line clicked in the 3D view (opens its reservation picker)
  selectLane: (id) => set({ selectedLane: id, panel: "story", panelOpen: true, panelCollapsed: false }),
  hover: null, // pallet under the pointer: { d, h, info, flag, x, y, z }
  setHover: (hover) => set({ hover }),
  focusDest: null, // destination picked in the 3D view (index) or null
  setShowDestPaths: (showDestPaths) => set({ showDestPaths }),
  setFocusDest: (d) => set((st) => ({ focusDest: st.focusDest === d ? null : d })),
  panelOpen: false, // mobile: the centered Story / Numbers / Settings dialog
  panel: "settings", // settings | numbers | story
  panelCollapsed: pref("panelCollapsed", false), // desktop side panel: tabs only
  setPanelCollapsed: (panelCollapsed) => {
    savePref("panelCollapsed", panelCollapsed);
    set({ panelCollapsed });
  },
  kpiCompact: pref("kpiCompact", null), // desktop KPI panel: null = auto (compact on laptop screens), true / false = user choice
  setKpiCompact: (kpiCompact) => {
    savePref("kpiCompact", kpiCompact);
    set({ kpiCompact });
  },
  capture: null, // set by the Scene: () => PNG data URL of a top-down render (used by print)
  setCapture: (capture) => set({ capture }),

  setScenario: (id) => set({ ...applyScenario(SCENARIOS.find((s) => s.id === id)), playing: true }),
  setDims: (patch) => set((st) => ({ dims: { ...st.dims, ...patch }, step: 0 })),
  setOps: (patch) => set((st) => ({ ops: withMachines({ ...st.ops, ...patch }), step: 0 })),
  setStrategy: (strategy) => set({ strategy, step: 0 }),
  setDestCode: (i, code) => set((st) => ({ destCodes: st.destCodes.map((c, j) => (j === i ? code : c)) })),
  setStep: (step) => set({ step }),
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  setView: (view) => set({ view }),
  setPanel: (panel) => set({ panel }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setPrinting: (printing) => set(printing ? { printing, panelOpen: false } : { printing }),
  reset: () => set(applyScenario(SCENARIOS.find((s) => s.id === get().scenario))),
}));

export const PLAYBACK_N = 240; // pallets animated per scenario run
const STATS_N = 2000; // pallets for the statistics

// Derived model: layout + recorded playback run + statistics + KPIs. Memoised on inputs.
export function useModel() {
  const dims = useStore((s) => s.dims);
  const ops = useStore((s) => s.ops);
  const strategy = useStore((s) => s.strategy);
  const reserved = useStore((s) => s.reserved);

  const layout = useMemo(() => computeLayout(dims), [dims]);
  const policy = policyFor(strategy, ops.activeDests);

  const playback = useMemo(() => {
    const list = arrivals(PLAYBACK_N, ops.activeDests, ops.maxRun, ops.mix, ops.seed);
    return { list, policy, ...runPolicy(policy, { list, layout, reserved, seed: ops.seed, activeDests: ops.activeDests, record: true }) };
  }, [layout, ops.activeDests, ops.maxRun, ops.mix, ops.seed, policy, reserved]);

  // Forklift work per finished stack: today's practice vs the rule in use (same arrivals).
  const forklift = useMemo(() => {
    const list = arrivals(STATS_N, ops.activeDests, ops.maxRun, ops.mix, ops.seed);
    const o = { list, layout, reserved, seed: ops.seed, activeDests: ops.activeDests };
    return { today: runPolicy("anywhere", o), now: runPolicy(policy, o), policy };
  }, [layout, ops.activeDests, ops.maxRun, ops.mix, ops.seed, policy, reserved]);

  const stats = useMemo(
    () => compare({ n: STATS_N, dests: ops.activeDests, maxRun: ops.maxRun, mix: ops.mix, lanes: layout.caps.length, caps: layout.caps, seed: ops.seed }),
    [layout, ops.activeDests, ops.maxRun, ops.mix, ops.seed]
  );

  const kpis = useMemo(() => capacityKpis(ops, stats.dest, stats.anywhere, layout.capacity), [ops, stats, layout.capacity]);
  const need = useMemo(() => ({ machines: bandingNeeded(ops), forklifts: stackersNeeded(ops), trucks: trucksNeeded(ops) }), [ops]);

  return { layout, playback, stats, kpis, forklift, dims, ops, need, strategy, policy };
}
