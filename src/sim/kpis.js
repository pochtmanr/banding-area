// Capacity / bottleneck maths. Inputs come from facts.md and are editable in the UI.
export const DEFAULT_OPS = {
  activeDests: 6,
  intervalMin: 5, // each active destination sends one pallet every N minutes
  bandMin: 2.5, // 2–3 min per banding (single or stack); capacity comes from destsPerMachine
  moveMin: 1.5, // 1–2 min per double stacker move (used for digging minutes)
  destsPerMachine: 3, // floor rule: one banding machine covers 3 active destinations
  destsPerStacker: 8, // floor rule: one double stacker covers 8 active destinations
  destsPerTruck: 5, // floor rule: one long truck covers decant -> banding for 4-5 active destinations
  machines: 2, // banding machines in use
  machinesAuto: true, // true: as many as the rule needs (bandingNeeded), at most BANDING_MAX
  forklifts: 1, // double stackers in use
  forkliftsAuto: true, // true: stackersNeeded
  trucks: 2, // transport trucks decant -> rooms -> outbound (auto: 1 long truck per destsPerTruck)
  trucksAuto: true, // true: trucksNeeded
  maxRun: 7,
  mix: 3,
  seed: 7,
};

export const TARGET_LOAD = 0.85; // planned load: a machine covering its full rule share runs at 85%, room for peaks
export const MACHINE_LIMIT = 12; // UI upper bound for manual counts
export const BANDING_MAX = 3; // the area takes 3 banding machines at most (A, B and the spare from the bay)

// Floor rules (confirmed): one banding machine covers 3 active destinations, one double stacker covers 8.
// They set the capacity: a machine at its full share is at TARGET_LOAD, so 3 destinations on 1 machine is OK,
// a 4th tips it over.
export function bandingNeeded(ops) {
  return Math.max(1, Math.ceil(ops.activeDests / (ops.destsPerMachine || 3)));
}
export function stackersNeeded(ops) {
  return Math.max(1, Math.ceil(ops.activeDests / (ops.destsPerStacker || 8)));
}
export function trucksNeeded(ops) {
  return Math.max(1, Math.ceil(ops.activeDests / (ops.destsPerTruck || 5)));
}

export function capacityKpis(ops, simDest, simNow, capacity) {
  const palletsPerHr = (ops.activeDests * 60) / ops.intervalMin;
  const stacksPerHr = palletsPerHr / 2;
  const bandingsPerHr = palletsPerHr + stacksPerHr; // band 3, band 4, band the stack
  const perMachine = ops.destsPerMachine || 3;
  const machineLoad = (TARGET_LOAD * ops.activeDests) / (perMachine * ops.machines);
  const machineCapPerHr = bandingsPerHr / machineLoad; // bandings an hour the machines can do at 100%
  const machinesNeeded = bandingNeeded(ops); // may exceed BANDING_MAX: then even 3 are over capacity
  const outPerHr = Math.min(stacksPerHr, machineCapPerHr / 3);

  // Double stacker: load from the floor rule with today's practice; the rule in use scales it by its moves per
  // stack (fewer moves = less load). Digging minutes come from the simulated dig moves.
  const baseLoad = (TARGET_LOAD * ops.activeDests) / ((ops.destsPerStacker || 8) * ops.forklifts);
  const fk = (s) => {
    const movesPerHr = stacksPerHr * s.movesPerStack;
    return {
      movesPerHr,
      load: baseLoad * (s.movesPerStack / Math.max(simNow.movesPerStack, 1e-6)),
      digMinPerHr: (stacksPerHr * s.digMoves * ops.moveMin) / Math.max(s.stacks, 1),
    };
  };
  const now = fk(simNow);
  const prop = fk(simDest);
  const truckLoad = (TARGET_LOAD * ops.activeDests) / ((ops.destsPerTruck || 5) * (ops.trucks || 1));

  return {
    palletsPerHr,
    stacksPerHr,
    bandingsPerHr,
    machineCapPerHr,
    machineLoad,
    machinesNeeded,
    truckLoad,
    outPerHr,
    forkliftNow: now,
    forkliftProposed: prop,
    digMinSavedPerHr: now.digMinPerHr - prop.digMinPerHr,
    peakWaiting: simDest.maxUsed,
    capacity,
    overflow: simDest.jams,
  };
}
