// Banding-area storage simulator — ES module port of legacy/sim.js.
// Decision logic is unchanged. Additions:
//   - `caps` (optional): per-lane capacity array, so lanes from the layout can have different depths.
//     If omitted, every lane has capacity `depth` (identical to legacy behaviour).
//   - `record: true` returns an event log + per-step lane snapshots for 3D playback.

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pallet arrivals at the banding area, modelled on how station 1 really works (facts.md):
//   - Every active destination is its own build stream. Station 1 builds ALL active destinations in parallel,
//     each one sends a pallet about every `intervalMin` minutes (own random phase, +-30% jitter), in the order
//     3, 4, 3, 4 ... So pallets of different destinations interleave; no destination is "shipped" in one block.
//   - Same height twice in a row (3,3 or 4,4): now and then one pallet of a stream is held back at the build
//     station and comes out 1..`mix` pallets later. Its partner then arrives without it (4,4) and it arrives
//     after its own next twin (3,3). The extra pallet waits for its partner and takes a spot.
//     `mix` ("how shuffled 3s and 4s are") = how far a pallet can be held back AND how often it happens:
//     mix 1 = almost always 3,4,3,4 (rare single swaps), mix 5 = frequent swaps, up to 5 pallets late.
//     Because a held pallet only moves later in its own stream, each destination's 3s and 4s stay balanced
//     (never more than about `mix` pallets of one height ahead), so stacks always complete.
//   - Driver drops: the trucks from station 1 do not bring pallets one by one. Each trip takes every pallet that
//     is ready (oldest first, any destinations) up to `maxRun` pallets and unloads them together, in any order.
//     `maxRun` = most pallets in one drop (burstiness). maxRun 1 = pallets come one by one in build order.
// Signature and output order are unchanged for callers: n pallets {id, d, h, t}, id = arrival index,
// t = arrival (drop) time in minutes. Deterministic for a given seed. `opts.intervalMin` only scales t.
export const HOLD_BASE = 0.04; // chance a pallet is held back, per unit of mix (mix 3 -> 12%)
export function arrivals(n, dests, maxRun, mix, seed, { intervalMin = 5 } = {}) {
  const r = rng(seed);
  const D = Math.max(1, Math.floor(dests) || 1);
  const K = Math.max(1, Math.floor(mix) || 1);
  const B = Math.max(1, Math.floor(maxRun) || 1);
  const I = intervalMin > 0 ? intervalMin : 5;
  const pHold = Math.min(0.5, HOLD_BASE * K);

  // 1. build streams: pallet i of destination d is ready at phase + i*I (+ jitter, + hold-back)
  const per = Math.ceil(n / D) + 2 * K + 4;
  const ready = [];
  for (let d = 0; d < D; d++) {
    const phase = r() * I;
    for (let i = 0; i < per; i++) {
      let t = phase + i * I + (r() - 0.5) * 0.6 * I; // jitter < I/2 never reorders a stream by itself
      if (r() < pHold) t += (1 + Math.floor(r() * K) + 0.5) * I; // held back 1..K pallets
      ready.push({ d, h: i % 2 ? 4 : 3, t });
    }
  }
  ready.sort((a, b) => a.t - b.t || a.d - b.d);

  // 2. driver drops: a trip about every (mean drop / pallet rate) minutes takes up to B ready pallets
  const meanGap = (B + 1) / 2 / (D / I);
  const out = [];
  let k = 0;
  let tTrip = 0;
  while (out.length < n && k < ready.length) {
    tTrip += meanGap * (0.5 + r());
    const drop = [];
    while (drop.length < B && k < ready.length && ready[k].t <= tTrip) drop.push(ready[k++]);
    // unload in any order across destinations, but a destination's own pallets keep their build order
    const order = drop.map((p) => p.d);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const byDest = new Map();
    for (const p of drop) (byDest.get(p.d) || byDest.set(p.d, []).get(p.d)).push(p);
    for (const d of order) {
      const p = byDest.get(d).shift();
      if (out.length >= n) break;
      out.push({ id: out.length, d: p.d, h: p.h, t: Math.round(tTrip * 100) / 100 });
    }
  }
  return out;
}

export const STRATEGIES = {
  anywhere: { label: "Anywhere free (today)", short: "Anywhere", key: () => null },
  height: { label: "3-lines and 4-lines", short: "3/4 lines", key: (p) => "h" + p.h },
  dest: { label: "Destination lines + pair first", short: "Dest. lines", key: (p) => "d" + p.d },
};

export function run(strategy, opts) {
  const { lanes: L, depth: K, seed, record = false } = opts;
  const caps = opts.caps || Array.from({ length: L }, () => K);
  const r = rng(seed + 99);
  const S = STRATEGIES[strategy];
  const lanes = caps.map((cap) => ({ tag: null, cap, p: [] }));
  const res = { pallets: 0, stacks: 0, moves: 0, digMoves: 0, fetches: 0, digFetches: 0, mixed: 0, jams: 0, maxUsed: 0 };
  const overflow = [];
  const events = record ? [] : null;
  const snapshots = record ? [] : null;

  for (const p of opts.list) {
    res.pallets++;
    let ev = null;
    let best = null;
    lanes.forEach((ln, li) =>
      ln.p.forEach((q, qi) => {
        if (q.d === p.d && q.h !== p.h) {
          const blockers = ln.p.length - 1 - qi;
          if (!best || blockers < best.blockers) best = { li, qi, blockers };
        }
      })
    );
    const oi = overflow.findIndex((q) => q.d === p.d && q.h !== p.h);
    if (oi >= 0 && (!best || best.blockers > 0)) {
      const partner = overflow.splice(oi, 1)[0];
      best = { over: true, blockers: 0, partner };
    }
    if (best) {
      let partner = best.partner;
      let blockerIds = [];
      if (!best.over) {
        const ln = lanes[best.li];
        blockerIds = ln.p.slice(best.qi + 1).map((q) => q.id);
        partner = ln.p.splice(best.qi, 1)[0];
        if (!ln.p.length) ln.tag = null;
      }
      res.fetches++;
      res.moves += 2 + 2 * best.blockers;
      res.digMoves += 2 * best.blockers;
      if (best.blockers) res.digFetches++;
      res.stacks++;
      if (record) ev = { type: best.blockers ? "dig" : "stack", p, partner, lane: best.over ? null : best.li, slot: best.over ? null : best.qi, fromOverflow: !!best.over, blockers: blockerIds };
    } else {
      const key = S.key(p);
      const free = (ln) => ln.p.length < ln.cap;
      let li = -1;
      let mixed = false;
      if (key) {
        li = lanes.findIndex((ln) => ln.tag === key && free(ln));
        if (li < 0) li = lanes.findIndex((ln) => !ln.p.length);
        if (li < 0) {
          li = lanes.findIndex(free);
          if (li >= 0) { res.mixed++; mixed = true; }
        }
      } else {
        const c = lanes.map((ln, i) => (free(ln) ? i : -1)).filter((i) => i >= 0);
        if (c.length) li = c[Math.floor(r() * c.length)];
      }
      res.moves += 1;
      if (li < 0) {
        res.jams++;
        overflow.push(p);
        if (record) ev = { type: "overflow", p };
      } else {
        const ln = lanes[li];
        if (!ln.p.length) ln.tag = key;
        ln.p.push(p);
        if (record) ev = { type: "store", p, lane: li, slot: ln.p.length - 1, mixed };
      }
    }
    const used = lanes.reduce((s, ln) => s + ln.p.length, 0) + overflow.length;
    if (used > res.maxUsed) res.maxUsed = used;
    if (record) {
      events.push(ev);
      snapshots.push({ lanes: lanes.map((ln) => ln.p.map((q) => q.id)), overflow: overflow.map((q) => q.id), used });
    }
  }
  res.movesPerStack = res.moves / Math.max(res.stacks, 1);
  res.digPct = (100 * res.digFetches) / Math.max(res.fetches, 1);
  if (record) { res.events = events; res.snapshots = snapshots; }
  return res;
}

export function compare(o) {
  const list = o.list || arrivals(o.n || 2000, o.dests, o.maxRun, o.mix, o.seed || 1);
  const out = {};
  for (const k of Object.keys(STRATEGIES)) out[k] = { label: STRATEGIES[k].label, ...run(k, { ...o, list }) };
  return out;
}
