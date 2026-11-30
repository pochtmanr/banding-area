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

export function arrivals(n, dests, maxRun, mix, seed) {
  const r = rng(seed);
  const bags = Array.from({ length: dests }, () => []);
  const next = (d) => {
    if (!bags[d].length) {
      const b = [];
      for (let i = 0; i < mix; i++) b.push(3, 4);
      for (let i = b.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [b[i], b[j]] = [b[j], b[i]];
      }
      bags[d] = b;
    }
    return bags[d].pop();
  };
  const out = [];
  while (out.length < n) {
    const d = Math.floor(r() * dests);
    const run = 1 + Math.floor(r() * maxRun);
    for (let i = 0; i < run && out.length < n; i++) out.push({ id: out.length, d, h: next(d) });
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
  const list = arrivals(o.n || 2000, o.dests, o.maxRun, o.mix, o.seed || 1);
  const out = {};
  for (const k of Object.keys(STRATEGIES)) out[k] = { label: STRATEGIES[k].label, ...run(k, { ...o, list }) };
  return out;
}
