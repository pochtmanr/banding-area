// Banding-area storage simulator. Works in the browser (window.BandSim) and in node (module.exports).
// Model:
// - Pallets arrive one by one. A random destination sends a run of 1..maxRun pallets in a row.
// - Station 1 always builds pairs, so for each destination the 3s and 4s balance out, but the
//   order is shuffled in blocks of `mix` pairs (mix=1 -> 3,4 or 4,3; mix=4 -> e.g. 4,4,4,3,4,3,3,3).
// - Every pallet is banded on arrival in room 1. Then:
//   - if its partner (same destination, other height) is in storage -> fetch it and make the stack;
//   - otherwise it goes into storage, using the strategy's rule.
// - Storage = `lanes` lanes, each `depth` pallets deep. Only the front pallet can be taken out.
//   Taking a pallet that has N pallets in front costs 2N extra moves (move each away, put it back).
(function (root) {
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function arrivals(n, dests, maxRun, mix, seed) {
    const r = rng(seed);
    const bags = Array.from({ length: dests }, () => []);
    const next = (d) => {
      if (!bags[d].length) {
        const b = [];
        for (let i = 0; i < mix; i++) b.push(3, 4);
        for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
        bags[d] = b;
      }
      return bags[d].pop();
    };
    const out = [];
    while (out.length < n) {
      const d = Math.floor(r() * dests);
      const run = 1 + Math.floor(r() * maxRun);
      for (let i = 0; i < run && out.length < n; i++) out.push({ d, h: next(d) });
    }
    return out;
  }

  const STRATEGIES = {
    // Today: put it wherever there is room.
    anywhere: { label: "Anywhere free (today)", key: () => null },
    // Lines by height: 3-lines and 4-lines, destinations mixed.
    height: { label: "3-lines and 4-lines", key: (p) => "h" + p.h },
    // Lines by destination, and always pair straight away.
    dest: { label: "Destination lines", key: (p) => "d" + p.d },
  };

  function run(strategy, opts) {
    const { lanes: L, depth: K, seed } = opts;
    const r = rng(seed + 99);
    const S = STRATEGIES[strategy];
    const lanes = Array.from({ length: L }, () => ({ tag: null, p: [] }));
    const res = { pallets: 0, stacks: 0, moves: 0, digMoves: 0, fetches: 0, digFetches: 0, mixed: 0, jams: 0, maxUsed: 0 };
    const overflow = []; // pallets with nowhere to go (blocking room 1 / the aisle)

    for (const p of opts.list) {
      res.pallets++;
      // 1) partner in storage? take the one with the fewest pallets in front of it
      let best = null;
      lanes.forEach((ln, li) => ln.p.forEach((q, qi) => {
        if (q.d === p.d && q.h !== p.h) {
          const blockers = ln.p.length - 1 - qi;
          if (!best || blockers < best.blockers) best = { li, qi, blockers };
        }
      }));
      const oi = overflow.findIndex((q) => q.d === p.d && q.h !== p.h);
      if (oi >= 0 && (!best || best.blockers > 0)) { overflow.splice(oi, 1); best = { over: true, blockers: 0 }; }
      if (best) {
        if (!best.over) {
          const ln = lanes[best.li];
          ln.p.splice(best.qi, 1);
          if (!ln.p.length) ln.tag = null;
        }
        res.fetches++;
        res.moves += 2 + 2 * best.blockers; // incoming -> stack spot, partner -> stack spot, + digging
        res.digMoves += 2 * best.blockers;
        if (best.blockers) res.digFetches++;
        res.stacks++;
      } else {
        // 2) store it
        const key = S.key(p);
        const free = (ln) => ln.p.length < K;
        let li = -1;
        if (key) {
          li = lanes.findIndex((ln) => ln.tag === key && free(ln));
          if (li < 0) li = lanes.findIndex((ln) => !ln.p.length);
          if (li < 0) { li = lanes.findIndex(free); if (li >= 0) res.mixed++; } // no clean line left
        } else {
          const c = lanes.map((ln, i) => (free(ln) ? i : -1)).filter((i) => i >= 0);
          if (c.length) li = c[Math.floor(r() * c.length)];
        }
        res.moves += 1;
        if (li < 0) { res.jams++; overflow.push(p); }
        else {
          const ln = lanes[li];
          if (!ln.p.length) ln.tag = key;
          ln.p.push(p);
        }
      }
      const used = lanes.reduce((s, ln) => s + ln.p.length, 0) + overflow.length;
      if (used > res.maxUsed) res.maxUsed = used;
    }
    res.movesPerStack = res.moves / Math.max(res.stacks, 1);
    res.digPct = (100 * res.digFetches) / Math.max(res.fetches, 1);
    return res;
  }

  function compare(o) {
    const list = arrivals(o.n || 2000, o.dests, o.maxRun, o.mix, o.seed || 1);
    const out = {};
    for (const k of Object.keys(STRATEGIES)) out[k] = Object.assign({ label: STRATEGIES[k].label }, run(k, Object.assign({ list }, o)));
    return out;
  }

  const api = { compare, arrivals, STRATEGIES };
  if (typeof module !== "undefined") module.exports = api; else root.BandSim = api;
})(this);
