import { describe, it, expect } from "vitest";
import { computeLayout, bandCount, assignLines, destPaths, machinesFor, MACHINE_MAX, COLUMN } from "./compute.js";

describe("band spacing (tongue 0.45 at walls, 1.1 between)", () => {
  it("R1 4.5 m fits 2 bandable columns either way", () => {
    expect(bandCount(4.5, 0.8, 1.1, 0.45, 0.45)).toBe(2); // 3.6 m used; 3 would need 5.05 m
    expect(bandCount(4.5, 1.2, 1.1, 0.45, 0.45)).toBe(2); // 4.4 m used
  });
  it("R2 3.7 m fits 2 (short face) or 1 (long face)", () => {
    expect(bandCount(3.7, 0.8, 1.1, 0.45, 0.45)).toBe(2);
    expect(bandCount(3.7, 1.2, 1.1, 0.45, 0.45)).toBe(1);
  });
});

describe("computeLayout defaults", () => {
  const L = computeLayout();
  it("R3 9.35 m packs 11 lanes (short face)", () => {
    expect(L.storage.filter((l) => l.room === "R3")).toHaveLength(11);
  });
  it("R3 packs 7 lanes with long face", () => {
    expect(computeLayout({ orientation: "long" }).storage).toHaveLength(7);
  });
  it("every line holds 4 packed pallets: capacity = 11 lanes x 4", () => {
    expect(L.capacity).toBe(11 * 4);
    const lane = L.storage[0];
    expect(lane.slots).toHaveLength(4);
    expect(L.storage[1].x - lane.x).toBeCloseTo(L.fp.w); // no gap between lanes
  });
  it("Rooms 1 and 2: 2 lines x 4, packed front to back, 1.1 m machine gap between lines", () => {
    for (const g of [L.band.r1, L.band.r2]) {
      expect(g.spots).toHaveLength(8);
      const col = g.spots.filter((s) => s.col === 0).sort((a, b) => b.z - a.z);
      expect(col[0].z - col[1].z).toBeCloseTo(L.fp.l);
      const row = g.spots.filter((s) => s.row === 0).sort((a, b) => a.x - b.x);
      expect(row[1].x - row[0].x - L.fp.w).toBeCloseTo(1.1);
    }
  });
  it("back passage behind the lines runs through all rooms into outbound", () => {
    expect(L.lineDepth).toBeCloseTo(4.8);
    expect(L.backPassage.z1).toBeCloseTo(-4.8);
    expect(L.backPassage.x1).toBeCloseTo(L.outbound.x + L.outbound.w);
  });
  it("destination lines: Room 3 split over active dests; Rooms 1/2 only on quiet days", () => {
    const six = assignLines(L, 6);
    expect(new Set(six.store).size).toBe(6);
    expect(Object.keys(six.band)).toHaveLength(0);
    const two = assignLines(L, 2);
    expect(two.store.filter((d) => d === 0).length).toBeGreaterThanOrEqual(5);
    expect(Object.values(two.band)).toEqual([0, 1, 0, 1]);
  });
  it("decant: 13 places, one per destination, split over two lines with the conveyor between", () => {
    const P = L.decant.positions;
    expect(P).toHaveLength(13);
    expect(new Set(P.map((p) => p.dest)).size).toBe(13);
    const A = P.filter((p) => p.line === "A"), B = P.filter((p) => p.line === "B");
    expect(A).toHaveLength(7);
    expect(B).toHaveLength(6);
    expect(P[0].line).not.toBe(P[1].line); // destinations alternate sides
    const cv = L.decant.conveyor;
    expect(cv.x).toBeGreaterThan(B[0].x);
    expect(cv.x + cv.w).toBeLessThan(A[0].x);
    const r1 = L.rooms[0];
    expect(L.decant.x + L.decant.w).toBeLessThanOrEqual(r1.x);
    expect(L.decant.z).toBeGreaterThan(L.dims.aisle);
  });
  it("destination paths: one per active destination, starting at its decant place", () => {
    const P = destPaths(L, 6);
    expect(P.map((p) => p.d)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const { d, paths } of P) {
      const place = L.decant.positions[d];
      expect(paths.length).toBeGreaterThan(0);
      expect(paths[0][0][1]).toBeCloseTo(place.z);
      expect(paths[0].at(-1)[1]).toBeLessThan(0); // ends inside a room line
    }
  });
  it("big-4 back route: walkway between trash cans and Room 1, then the back passage", () => {
    const P = destPaths(L, 6, assignLines(L, 6), { back: true });
    const r1 = L.rooms[0];
    const svRight = L.service.x + L.service.w;
    for (const { paths, ends } of P) {
      const bi = ends.indexOf("back");
      expect(bi).toBeGreaterThanOrEqual(0);
      const pts = paths[bi];
      const down = pts.at(-3); // turn into the back passage
      expect(down[0]).toBeGreaterThan(svRight);
      expect(down[0]).toBeLessThan(r1.x);
      expect(down[1]).toBeLessThan(-L.lineDepth);
      expect(down[1]).toBeGreaterThan(-L.dims.depth);
      expect(pts.at(-1)[1]).toBeLessThan(-L.lineDepth + 0.01); // reaches the back end of the line
    }
  });
  it("truck loop visits decant, Room 1, Room 2 and outbound", () => {
    const loop = L.tracks.loop;
    expect(loop.filter((p) => p.at === "pick")).toHaveLength(2);
    expect(loop.filter((p) => p.at === "drop")).toHaveLength(2);
    expect(loop.some((p) => p.x > L.outbound.x && p.x < L.outbound.x + L.outbound.w)).toBe(true);
  });
  it("band spots keep the tongue gap from walls", () => {
    const r1 = L.rooms[0];
    for (const s of L.band.r1.spots) {
      expect(s.x - s.w / 2 - r1.x).toBeGreaterThanOrEqual(0.45 - 1e-9);
      expect(r1.x + r1.w - (s.x + s.w / 2)).toBeGreaterThanOrEqual(0.45 - 1e-9);
    }
  });
  it("extra lanes add a proposed area and capacity", () => {
    const X = computeLayout({ extraLanes: 4 });
    expect(X.rooms.at(-1).proposed).toBe(true);
    expect(X.capacity).toBe(15 * 4);
  });
  it("outbound starts straight after Room 3; proposed lanes go after outbound", () => {
    const X = computeLayout({ extraLanes: 4 });
    const r3 = X.rooms[2];
    expect(X.outbound.x).toBeCloseTo(r3.x + r3.w);
    expect(X.rooms.at(-1).x).toBeGreaterThan(X.outbound.x + X.outbound.w);
  });
  it("decant line runs down the plan with a 2-pallet gap between positions", () => {
    const a = L.decant.positions.filter((p) => p.line === "A");
    expect(a[1].x).toBeCloseTo(a[0].x);
    expect(a[1].z - a[0].z - L.fp.w).toBeCloseTo(2 * L.fp.w);
  });
  it("5 m walkway decant -> pick; rooms face the pick area across the aisle", () => {
    const r1 = L.rooms[0];
    expect(L.pick.x - (L.decant.x + L.decant.w)).toBeCloseTo(5);
    expect(L.pick.z).toBeGreaterThanOrEqual(5); // >= 5 m clear in front of the room fronts (z = 0)
    expect(L.pick.x).toBeCloseTo(r1.x);
    expect(L.picks).toHaveLength(1);
  });
  it("empty pallets + trash cans zone sits in front of the decant, a walkway away", () => {
    expect(L.decant.z - (L.service.z + L.service.d)).toBeGreaterThanOrEqual(L.dims.walkway);
    expect(L.service.x).toBeCloseTo(L.decant.x);
  });
  it("empty pallets + trash cans line up with the rooms (z = -depth ... 0)", () => {
    const r1 = L.rooms[0];
    expect(L.service.z).toBeCloseTo(r1.z);
    expect(L.service.d).toBeCloseTo(r1.d);
    expect(L.service.z + L.service.d).toBeCloseTo(0);
  });
  it("spare-machine bay: outside Room 1's wall, right of the corridor trucks", () => {
    const r1 = L.rooms[0];
    const { bay } = L;
    const xu = Math.max(...L.tracks.loop.filter((p) => p.x < r1.x).map((p) => p.x)); // truck lane up the corridor
    expect(bay.x + bay.w).toBeLessThanOrEqual(r1.x - COLUMN + 1e-9);
    expect(bay.x).toBeGreaterThan(xu + 0.4 - 1e-9); // clear of a 0.8 m truck body
    expect(bay.x).toBeGreaterThan(L.decant.x + L.decant.w); // inside the left corridor
    expect(bay.z).toBeCloseTo(-L.lineDepth);
    expect(bay.z + bay.d).toBeCloseTo(0);
    const c = bay.closet;
    expect(c.l).toBeCloseTo(1.0);
    expect(c.w).toBeCloseTo(0.4);
    expect(c.x + c.w / 2).toBeCloseTo(r1.x - COLUMN); // against the wall
    expect(c.z - c.l / 2).toBeGreaterThanOrEqual(bay.z);
    const C = L.machines.find((m) => m.id === "C");
    expect(C.park.x).toBeGreaterThan(bay.x);
    expect(C.park.x).toBeLessThan(bay.x + bay.w);
    expect(Math.abs(C.park.z - c.z)).toBeGreaterThan(c.l / 2 + 0.4); // does not overlap the closet
  });
  it("machine C works Room 1's second line next to A", () => {
    const [A, , C] = L.machines;
    expect(L.machines.map((m) => m.id)).toEqual(["A", "B", "C"]);
    expect(C.x).toBeCloseTo(L.band.r1.spots.find((s) => s.col === 1).x);
    expect(C.z).toBeCloseTo(A.z);
  });
  it("machine rule: 1-4 -> 1, 5-10 -> 2, 11+ -> 3", () => {
    expect([1, 4, 5, 10, 11, 13].map(machinesFor)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(machinesFor(40)).toBe(MACHINE_MAX);
  });
  it("table area sits in front of the decant, inside the walkway tape", () => {
    const { table, decant, service } = L;
    expect(table.z + table.d).toBeLessThanOrEqual(decant.z);
    expect(table.z).toBeGreaterThan(service.z + service.d);
    expect(table.cx).toBeCloseTo(decant.x + decant.w / 2);
    expect(L.bounds.maxZ).toBeGreaterThanOrEqual(table.z + table.d);
  });
  it("pallet flows run decant -> R1 -> storage -> R2 -> outbound", () => {
    expect(L.flows.map((f) => f.id)).toEqual(["decant", "store", "pair", "direct", "out", "out-back"]);
    const out = L.flows.find((f) => f.id === "out").pts.at(-1);
    expect(out[0]).toBeGreaterThan(L.outbound.x);
  });
});
