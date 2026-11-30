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

describe("engine port matches legacy sim.js", () => {
  const cases = [
    { dests: 6, maxRun: 7, mix: 3, lanes: 9, depth: 2, seed: 7 },
    { dests: 13, maxRun: 3, mix: 1, lanes: 4, depth: 5, seed: 1 },
    { dests: 3, maxRun: 10, mix: 5, lanes: 2, depth: 1, seed: 42 },
  ];
  for (const c of cases) {
    it(JSON.stringify(c), () => {
      const a = legacy.compare({ n: 2000, ...c });
      const b = compare({ n: 2000, ...c });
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
