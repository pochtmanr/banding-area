import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { compare, run, arrivals } from "./engine.js";

// legacy/sim.js is a UMD-ish script; evaluate it with a CommonJS-style `module`.
const legacySrc = readFileSync(new URL("../../legacy/sim.js", import.meta.url), "utf8");
const sandbox = { module: { exports: {} } };
vm.runInNewContext(legacySrc, sandbox);
const legacy = sandbox.module.exports;

const strip = (o) => {
  const { events, snapshots, label, ...rest } = o;
  return rest;
};

// The arrival model changed (parallel build streams + driver drops), so the decision logic is checked on the
// legacy generator's own pallet list: same pallets in, same decisions out.
describe("engine port matches legacy sim.js", () => {
  const cases = [
    { dests: 6, maxRun: 7, mix: 3, lanes: 9, depth: 2, seed: 7 },
    { dests: 13, maxRun: 3, mix: 1, lanes: 4, depth: 5, seed: 1 },
    { dests: 3, maxRun: 10, mix: 5, lanes: 2, depth: 1, seed: 42 },
  ];
  for (const c of cases) {
    it(JSON.stringify(c), () => {
      const a = legacy.compare({ n: 2000, ...c });
      const list = legacy.arrivals(2000, c.dests, c.maxRun, c.mix, c.seed);
      const b = compare({ n: 2000, ...c, list });
      for (const k of Object.keys(a)) expect(strip(b[k])).toEqual(strip(a[k]));
    });
  }
});

describe("recording", () => {
  it("emits one event and snapshot per pallet, consistent with stats", () => {
    const list = arrivals(300, 6, 7, 3, 7);
    const r = run("anywhere", { list, lanes: 9, depth: 2, seed: 7, record: true });
    expect(r.events).toHaveLength(300);
    expect(r.snapshots).toHaveLength(300);
    expect(r.events.filter((e) => e.type === "dig").length).toBe(r.digFetches);
    expect(r.events.filter((e) => e.type === "overflow").length).toBe(r.jams);
  });
  it("per-lane caps equal uniform depth gives identical stats", () => {
    const list = arrivals(1000, 6, 7, 3, 3);
    const a = run("dest", { list, lanes: 5, depth: 3, seed: 3 });
    const b = run("dest", { list, lanes: 5, depth: 99, caps: [3, 3, 3, 3, 3], seed: 3 });
    expect(b).toEqual(a);
  });
});

describe("arrivals: parallel build streams + driver drops", () => {
  const conds = [
    { dests: 6, maxRun: 7, mix: 3 },
    { dests: 7, maxRun: 7, mix: 4 },
    { dests: 6, maxRun: 1, mix: 1 },
    { dests: 13, maxRun: 3, mix: 2 },
  ];
  it("keeps the output shape: n pallets, id = index, d in range, h 3 or 4, t non-decreasing minutes", () => {
    for (const c of conds) {
      const list = arrivals(2000, c.dests, c.maxRun, c.mix, 7);
      expect(list).toHaveLength(2000);
      list.forEach((p, i) => {
        expect(p.id).toBe(i);
        expect(p.d).toBeGreaterThanOrEqual(0);
        expect(p.d).toBeLessThan(c.dests);
        expect([3, 4]).toContain(p.h);
        if (i) expect(p.t).toBeGreaterThanOrEqual(list[i - 1].t);
      });
    }
  });
  it("is deterministic per seed and differs between seeds", () => {
    expect(arrivals(500, 6, 7, 3, 7)).toEqual(arrivals(500, 6, 7, 3, 7));
    expect(arrivals(500, 6, 7, 3, 8)).not.toEqual(arrivals(500, 6, 7, 3, 7));
  });
  it("destinations are built together: with 6 destinations every 12 consecutive pallets hold at least 4 of them", () => {
    for (const seed of [1, 2, 3, 4, 5, 7]) {
      const list = arrivals(2000, 6, 7, 3, seed);
      for (let i = 12; i <= list.length; i++) expect(new Set(list.slice(i - 12, i).map((p) => p.d)).size).toBeGreaterThanOrEqual(4);
      // and never a long single-destination block (the old generator gave 20+)
      let run = 1, longest = 1;
      for (let i = 1; i < list.length; i++) { run = list[i].d === list[i - 1].d ? run + 1 : 1; longest = Math.max(longest, run); }
      expect(longest).toBeLessThanOrEqual(5);
    }
  });
  it("every destination gets its share: about one pallet per interval each", () => {
    const list = arrivals(2400, 6, 7, 3, 3);
    const n = Array(6).fill(0);
    for (const p of list) n[p.d]++;
    for (const k of n) expect(Math.abs(k - 400)).toBeLessThanOrEqual(12);
    // 6 destinations x 12 pallets/hr = 72/hr: 2400 pallets take about 2400/72 h
    expect(list[list.length - 1].t / 60).toBeGreaterThan(2400 / 72 - 1);
    expect(list[list.length - 1].t / 60).toBeLessThan(2400 / 72 + 1);
  });
  it("3s and 4s stay balanced per destination (imbalance never above mix + 1)", () => {
    for (const c of conds) for (const seed of [1, 2, 3]) {
      const list = arrivals(2000, c.dests, c.maxRun, c.mix, seed);
      const ex = Array(c.dests).fill(0);
      for (const p of list) {
        ex[p.d] += p.h === 3 ? 1 : -1;
        expect(Math.abs(ex[p.d])).toBeLessThanOrEqual(c.mix + 1);
      }
    }
  });
  it("same height twice in a row happens sometimes, more often with a higher mix, mostly 3 then 4", () => {
    const rate = (mix) => {
      let rep = 0, adj = 0;
      for (const seed of [1, 2, 3]) {
        const last = {};
        for (const p of arrivals(2000, 6, 7, mix, seed)) {
          if (last[p.d] != null) { adj++; if (last[p.d] === p.h) rep++; }
          last[p.d] = p.h;
        }
      }
      return rep / adj;
    };
    const r1 = rate(1), r3 = rate(3), r5 = rate(5);
    expect(r1).toBeGreaterThan(0.02);
    expect(r1).toBeLessThan(r3);
    expect(r3).toBeLessThan(r5);
    expect(r5).toBeLessThan(0.4);
  });
  it("maxRun = most pallets in one driver drop; maxRun 1 delivers one pallet per trip", () => {
    const drops = (list) => { const m = new Map(); for (const p of list) m.set(p.t, (m.get(p.t) || 0) + 1); return [...m.values()]; };
    const big = drops(arrivals(1000, 6, 7, 3, 2));
    expect(Math.max(...big)).toBeLessThanOrEqual(7);
    expect(big.filter((k) => k > 1).length).toBeGreaterThan(big.length / 2); // drops usually bring several pallets
    expect(Math.max(...drops(arrivals(1000, 6, 1, 3, 2)))).toBe(1);
  });
  it("intervalMin only scales the clock, not the order", () => {
    const a = arrivals(300, 6, 7, 3, 4);
    const b = arrivals(300, 6, 7, 3, 4, { intervalMin: 10 });
    expect(b.map(({ d, h }) => [d, h])).toEqual(a.map(({ d, h }) => [d, h]));
    expect(b[299].t).toBeCloseTo(2 * a[299].t, 0);
  });
});
