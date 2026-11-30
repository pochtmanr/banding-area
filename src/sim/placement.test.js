import { describe, it, expect } from "vitest";
import { computeLayout } from "../layout/compute.js";
import { arrivals, run } from "./engine.js";
import { runPolicy, recommend, route, buildGeo, POLICIES, linesPerDest } from "./placement.js";

const L = computeLayout();
const G = buildGeo(L);

describe("baselines reproduce engine.js decisions", () => {
  for (const k of ["anywhere", "height", "dest"]) {
    it(k, () => {
      const list = arrivals(2000, 6, 7, 3, 7);
      const a = run(k, { list, lanes: L.caps.length, caps: L.caps, seed: 7 });
      const b = runPolicy(k, { list, layout: L, seed: 7 });
      for (const f of ["pallets", "stacks", "moves", "digMoves", "jams", "maxUsed", "fetches", "digFetches"]) expect(b[f]).toBe(a[f]);
    });
  }
});

describe("recommended policy", () => {
  const conds = [
    { activeDests: 3, maxRun: 7, mix: 3 },
    { activeDests: 6, maxRun: 7, mix: 3 },
    { activeDests: 7, maxRun: 7, mix: 4 },
    { activeDests: 11, maxRun: 3, mix: 2 },
  ];
  for (const c of conds) {
    it(`never digs and never overflows: ${JSON.stringify(c)}`, () => {
      const rec = recommend({ ...c, layout: L, n: 600, seeds: [1] });
      expect(POLICIES[rec.policy]).toBeTruthy();
      expect(rec.rule.length).toBeGreaterThan(2);
      for (const s of [1, 2, 3]) {
        const r = runPolicy(rec.policy, { list: arrivals(2000, c.activeDests, c.maxRun, c.mix, s), layout: L, seed: s });
        expect(r.digMoves).toBe(0);
        expect(r.jams).toBe(0);
        expect(r.movesPerStack).toBeLessThan(3);
      }
    });
  }
  it("beats today's practice on both moves and metres", () => {
    const list = arrivals(2000, 6, 7, 3, 1);
    const today = runPolicy("anywhere", { list, layout: L, seed: 1 });
    const best = runPolicy("ends-r2", { list, layout: L, seed: 1 });
    expect(best.movesPerStack).toBeLessThan(today.movesPerStack);
    expect(best.metresPerStack).toBeLessThan(today.metresPerStack);
  });
  it("lines-per-destination formula", () => {
    expect(linesPerDest({ activeDests: 6, mix: 3, lanes: 11 })).toMatchObject({ endsPerDest: 2, linesPerDest: 1, sharedLines: false });
    expect(linesPerDest({ activeDests: 13, mix: 3, lanes: 11 })).toMatchObject({ endsPerDest: 1, linesPerDest: 0.5, sharedLines: true });
    expect(linesPerDest({ activeDests: 6, mix: 1, lanes: 11 })).toMatchObject({ endsPerDest: 1 });
  });
});

describe("front/back slot bookkeeping", () => {
  const list = arrivals(400, 7, 7, 4, 3);
  for (const pol of ["dest-fb", "ends", "ends-r2", "dest"]) {
    it(`${pol}: snapshots match events, slots are physical and unique`, () => {
      const r = runPolicy(pol, { list, layout: L, seed: 3, record: true });
      expect(r.events).toHaveLength(list.length);
      expect(r.snapshots).toHaveLength(list.length);
      r.events.forEach((ev, i) => {
        const snap = r.snapshots[i];
        for (const lane of snap.lanes) {
          const slots = lane.map((q) => q.slot);
          expect(new Set(slots).size).toBe(slots.length);
          for (const q of lane) {
            expect(q.slot).toBeGreaterThanOrEqual(0);
            expect(q.slot).toBeLessThan(4);
            expect(q.z).toBeCloseTo(-(q.slot * L.fp.l + L.fp.l / 2));
          }
        }
        if (ev.type === "store" && ev.where !== "R1") {
          const here = snap.lanes[ev.lane].find((q) => q.id === ev.p.id);
          expect(here.slot).toBe(ev.slot);
          // stored from an end means nothing sits between it and that end
          const between = snap.lanes[ev.lane].filter((q) => (ev.side === "front" ? q.slot < ev.slot : q.slot > ev.slot));
          expect(between).toHaveLength(0);
        }
        if (ev.type !== "overflow") expect(["front", "back"]).toContain(ev.side);
        const used = snap.lanes.reduce((s, l) => s + l.length, 0) + snap.r1.reduce((s, l) => s + l.length, 0) + snap.holds.length + snap.overflow.length;
        expect(used).toBe(snap.used);
      });
    });
  }
  it("dest-fb stores 3s from the front and 4s from the back", () => {
    const r = runPolicy("dest-fb", { list, layout: L, seed: 3, record: true });
    const stores = r.events.filter((e) => e.type === "store");
    expect(stores.length).toBeGreaterThan(10);
    for (const e of stores) expect(e.side).toBe(e.p.h === 3 ? "front" : "back");
    expect(stores.some((e) => e.side === "back")).toBe(true);
  });
  it("a lane shared front/back by two destinations needs no digging", () => {
    // two destinations, alternating singles that never pair: A=3s only, B=4s only
    const lst = [];
    for (let i = 0; i < 6; i++) lst.push({ id: lst.length, d: 0, h: 3 }, { id: lst.length + 1, d: 1, h: 4 });
    const lay = computeLayout({ roomWidths: [4.5, 3.7, 0.8] }); // one single lane in Room 3
    expect(lay.storage).toHaveLength(1);
    const r = runPolicy("ends", { list: lst.slice(0, 4), layout: lay, record: true });
    const sides = r.events.map((e) => e.side);
    expect(sides).toContain("front");
    expect(sides).toContain("back");
    const r2 = runPolicy("ends", { list: [...lst.slice(0, 4), { id: 90, d: 0, h: 4 }, { id: 91, d: 1, h: 3 }], layout: lay, record: true });
    expect(r2.digMoves).toBe(0);
    expect(r2.stacks).toBe(2);
  });
});

describe("reserved lanes", () => {
  it("pinned lanes only hold their destination and keep their tag when empty", () => {
    const list = arrivals(1500, 7, 7, 4, 5);
    for (const pol of ["anywhere", "dest", "dest-fb", "ends", "ends-r2"]) {
      const r = runPolicy(pol, { list, layout: L, reserved: { 0: 1, 5: 3 }, seed: 5, record: true });
      let usedPinned = 0;
      r.snapshots.forEach((s) => {
        for (const q of s.lanes[0]) { expect(q.d).toBe(1); usedPinned++; }
        for (const q of s.lanes[5]) expect(q.d).toBe(3);
        expect(s.tags[0]).toBe("pin1");
        expect(s.tags[5]).toBe("pin3");
      });
      expect(usedPinned).toBeGreaterThan(0);
    }
  });
  it("accepts lane ids as keys too", () => {
    const list = arrivals(500, 6, 7, 3, 2);
    const r = runPolicy("ends", { list, layout: L, reserved: { L3: 0 }, record: true });
    r.snapshots.forEach((s) => s.lanes[2].forEach((q) => expect(q.d).toBe(0)));
  });
});

describe("distances", () => {
  it("routes are positive, symmetric and Manhattan-consistent with their polyline", () => {
    const pts = [G.drops[0], ...G.r2spots, { x: L.storage[4].x, z: -1.2, side: "front" }, { x: L.storage[4].x, z: -3.6, side: "back" }];
    for (const a of pts) for (const b of pts) {
      const r = route(G, a, b);
      const back = route(G, b, a);
      expect(r.m).toBeCloseTo(back.m);
      let m = 0;
      for (let i = 1; i < r.pts.length; i++) m += Math.abs(r.pts[i][0] - r.pts[i - 1][0]) + Math.abs(r.pts[i][1] - r.pts[i - 1][1]);
      expect(m).toBeCloseTo(r.m);
      if (a !== b) expect(r.m).toBeGreaterThan(0);
    }
  });
  it("back access is longer than front access but still a real route", () => {
    const x = L.storage[0].x;
    const fr = route(G, G.drops[0], { x, z: -1.2, side: "front" }).m;
    const bk = route(G, G.drops[0], { x, z: -3.6, side: "back" }).m;
    expect(bk).toBeGreaterThan(fr);
    // crossing through the Room 1 / 2 machine gaps shortens it
    const Gg = buildGeo(L, { crossGaps: true });
    expect(route(Gg, G.drops[0], { x, z: -3.6, side: "back" }).m).toBeLessThan(bk);
  });
  it("metres add up: total = sum of event legs = loaded + empty + dig, paths are continuous", () => {
    const list = arrivals(300, 6, 7, 3, 4);
    for (const pol of ["anywhere", "ends-r2", "dest-fb"]) {
      const r = runPolicy(pol, { list, layout: L, seed: 4, record: true });
      const sum = r.events.reduce((s, e) => s + e.metres, 0);
      expect(sum).toBeCloseTo(r.metres, 6);
      expect(r.loadedMetres + r.emptyMetres + r.digMetres).toBeCloseTo(r.metres, 6);
      expect(r.metresPerStack).toBeGreaterThan(0);
      for (const e of r.events) {
        expect(e.metres).toBeGreaterThan(0);
        expect(e.path.length).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < e.legs.length; i++) expect(e.legs[i].path[0]).toEqual(e.legs[i - 1].path[e.legs[i - 1].path.length - 1]);
      }
    }
  });
  it("digging adds metres and moves (today's practice)", () => {
    const r = runPolicy("anywhere", { list: arrivals(2000, 9, 7, 3, 1), layout: L, seed: 1, record: true });
    expect(r.digMoves).toBeGreaterThan(0);
    expect(r.digMetres).toBeGreaterThan(0);
    const d = r.events.find((e) => e.type === "dig");
    expect(d.blockers.length).toBeGreaterThan(0);
  });
});
