// Placement + retrieval policies for the storage lines, measured in forklift MOVES and METRES.
//
// Pure module (no React / no store). Physical model:
//   - Every line (Room 3 lanes, proposed lanes, and on quiet days the Room 1 lines) is a row of packed slots,
//     physical slot f = 0 at the FRONT (aisle) end, f = cap-1 at the BACK (back-passage) end.
//     A line can be loaded / unloaded from either end; only the pallet nearest an end is reachable from that
//     end, everything between the end and the wanted pallet is a blocker (dig: out + back = 2 moves each).
//   - Trucks (not the forklift) drop each banded single in Room 1 (front row, column = id % cols) and take
//     finished stacks away from Room 2. The forklift does Room 1 -> line, line -> Room 2, the 4-onto-3 lift
//     and all digging. Moves are counted exactly like engine.js: store = 1, stack = 2 (+2 per blocker).
//   - Room 2 stack spots: the front row (reached from the aisle) and the back row (reached from the back
//     passage) of each Room 2 line. Rows in between stay free for banding. A finished stack leaves at once.
//   - Distances: Manhattan routes in layout coordinates. Front aisle centre z = aisle/2, back passage centre
//     z = (-lineDepth - depth)/2, both two-way. Front <-> back crossings: the left corridor (between decant /
//     service and Room 1) and the outbound zone; optional (crossGaps) through the Room 1 / Room 2 machine
//     gaps. The forklift position carries over between pallets, so empty driving is counted too.
import { arrivals } from "./engine.js";
import { assignLines, BAND_ROOMS_DEST_MAX } from "../layout/compute.js";

export const MOVE_M = 25; // one pick-or-place handling ~ 25 m of driving (used only to rank options / cost)

export const POLICIES = {
  anywhere: { label: "Anywhere free (today)", mode: "engine", key: null, access: "front" },
  height: { label: "3-lines and 4-lines", mode: "engine", key: "h", access: "front" },
  dest: { label: "Destination lines + pair first", mode: "engine", key: "d", access: "front" },
  "dest-open": { label: "Destination lines, take from either end", mode: "engine", key: "d", access: "both" },
  "dest-fb": { label: "Fixed lines per destination, 3s front / 4s back", mode: "fb", access: "both" },
  ends: { label: "Destination ends (front first, back when short)", mode: "ends", place: "center", access: "both" },
  "ends-deep": { label: "Destination ends, fill lines deep", mode: "ends", place: "deep", access: "both" },
  "ends-r2": { label: "Destination ends + first 3 waits on its Room 2 spot", mode: "ends", place: "center", access: "both", hold: 1 },
  "ends-r2x": { label: "Destination ends + first pallet (3 or 4) waits in Room 2", mode: "ends", place: "center", access: "both", hold: 1, hold4: true },
  "ends-quiet": { label: "Destination ends + Room 1 lines on quiet days + Room 2 spot", mode: "ends", place: "center", access: "both", hold: 1, bandRooms: true },
};

export function resolvePolicy(policy) {
  const o = typeof policy === "string" ? { name: policy } : { ...policy };
  const base = POLICIES[o.name];
  if (!base) throw new Error(`unknown policy ${o.name}`);
  return { ...base, ...o };
}

// ---------- geometry ----------
export function buildGeo(layout, { crossGaps = false } = {}) {
  const { dims, fp, lineDepth, band, outbound, backPassage } = layout;
  const l = fp.l;
  const r1 = layout.rooms[0];
  const r3 = layout.rooms[2];
  const zF = dims.aisle / 2;
  const zB = (-lineDepth - dims.depth) / 2;
  const crossings = [(backPassage.x0 + r1.x) / 2, outbound.x + outbound.w / 2];
  const exp = layout.rooms.find((r) => r.proposed);
  if (exp) crossings.push(exp.x + exp.w + 1.5); // assumed: back passage continues behind the proposed lanes
  if (crossGaps) crossings.push(band.r1.gapX, band.r2.gapX);
  const g1 = band.r1, g2 = band.r2;
  const drops = g1.spots.filter((s) => s.row === 0).sort((a, b) => a.col - b.col).map((s) => ({ x: s.x, z: 0, side: "front" }));
  if (!drops.length) drops.push({ x: r1.x + r1.w / 2, z: 0, side: "front" });
  const r2spots = [];
  for (const s of g2.spots.filter((s) => s.row === 0)) r2spots.push({ x: s.x, z: 0, side: "front", col: s.col, row: 0 });
  if (g2.rows > 1) for (const s of g2.spots.filter((s) => s.row === g2.rows - 1)) r2spots.push({ x: s.x, z: -g2.rows * l, side: "back", col: s.col, row: s.row });
  const r1lanes = g1.rows > 1 ? Array.from({ length: g1.cols }, (_, c) => ({ x: g1.spots.find((s) => s.col === c).x, fMin: 1, fMax: g1.rows - 1 })) : [];
  return { l, zF, zB, crossings, drops, r2spots, r1lanes, over: { x: r3.x + r3.w - 0.5, z: zF, side: "front" } };
}

const zc = (G, side) => (side === "back" ? G.zB : G.zF);

export function route(G, a, b) {
  if (a.side === b.side && Math.abs(a.x - b.x) < 1e-6) {
    const m = Math.abs(a.z - b.z);
    return { m, pts: [[a.x, a.z], [b.x, b.z]] };
  }
  let pts;
  if (a.side === b.side) {
    const z = zc(G, a.side);
    pts = [[a.x, a.z], [a.x, z], [b.x, z], [b.x, b.z]];
  } else {
    const za = zc(G, a.side), zb = zc(G, b.side);
    let best = null;
    for (const X of G.crossings) {
      const m = Math.abs(a.x - X) + Math.abs(X - b.x);
      if (!best || m < best.m) best = { X, m };
    }
    pts = [[a.x, a.z], [a.x, za], [best.X, za], [best.X, zb], [b.x, zb], [b.x, b.z]];
  }
  const out = [pts[0]];
  let m = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = out[out.length - 1];
    const dm = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    if (dm < 1e-9) continue;
    m += dm;
    out.push(p);
  }
  return { m, pts: out };
}

// ---------- lanes ----------
function mkLane(kind, index, x, fMin, fMax, pinned) {
  return { kind, index, x, fMin, fMax, cap: fMax - fMin + 1, slots: Array(fMax + 1).fill(null), tag: pinned != null ? "pin" + pinned : null, pinned, own: { front: null, back: null } };
}
const occ = (ln) => { const o = []; for (let f = ln.fMin; f <= ln.fMax; f++) if (ln.slots[f]) o.push(f); return o; };
const count = (ln) => occ(ln).length;
const face = (G, ln, f, side) => ({ x: ln.x, z: side === "back" ? -(f + 1) * G.l : -f * G.l, side });
const temp = (G, ln, side) => ({ x: ln.x, z: zc(G, side), side });
function blockersOf(ln, f, side) {
  const r = [];
  if (side === "front") { for (let g = f - 1; g >= ln.fMin; g--) if (ln.slots[g]) r.unshift(g); }
  else for (let g = f + 1; g <= ln.fMax; g++) if (ln.slots[g]) r.unshift(g);
  return r; // ordered from the end inward
}
function placeSlot(ln, side, mode) {
  const o = occ(ln);
  if (!o.length) {
    if (mode === "deep") return side === "front" ? ln.fMax : ln.fMin;
    const half = ln.fMin + Math.ceil(ln.cap / 2);
    return side === "front" ? half - 1 : Math.min(ln.fMax, half);
  }
  if (side === "front") return o[0] - 1 >= ln.fMin ? o[0] - 1 : null;
  return o[o.length - 1] + 1 <= ln.fMax ? o[o.length - 1] + 1 : null;
}
const minBlock = (ln, f, access) => {
  const fr = blockersOf(ln, f, "front").length;
  return access === "front" ? fr : Math.min(fr, blockersOf(ln, f, "back").length);
};

function normReserved(layout, reserved) {
  // accepts { laneIndex: dest } or { laneId: dest }
  const out = {};
  for (const [k, d] of Object.entries(reserved || {})) {
    if (d == null) continue;
    const i = /^\d+$/.test(k) ? +k : layout.storage.findIndex((l) => l.id === k);
    if (i >= 0 && i < layout.storage.length) out[i] = d;
  }
  return out;
}

// ---------- main ----------
export function runPolicy(policy, opts) {
  const P = resolvePolicy(policy);
  const { list, layout, record = false, seed = 7 } = opts;
  const moveM = P.moveM ?? MOVE_M;
  const G = buildGeo(layout, { crossGaps: P.crossGaps ?? opts.crossGaps });
  const reserved = normReserved(layout, opts.reserved);
  const active = opts.activeDests ?? new Set(list.map((p) => p.d)).size;
  const access = P.access;
  const rnd = (() => { let a = (seed + 99) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

  const lanes = layout.storage.map((s, i) => mkLane(s.room === "R3" ? "R3" : "NEW", i, s.x, 0, s.cap - 1, reserved[i]));
  const useBand = !!P.bandRooms && active <= BAND_ROOMS_DEST_MAX;
  const r1lanes = useBand ? G.r1lanes.map((r, c) => mkLane("R1", c, r.x, r.fMin, r.fMax, null)) : [];
  const pool = [...lanes, ...r1lanes];
  const holdMax = Math.min(P.hold || 0, Math.max(0, G.r2spots.length - 1));
  const spots = G.r2spots.map((s) => ({ ...s, held: null }));
  const fbOwn = P.mode === "fb" ? assignLines(layout, active, Object.fromEntries(Object.entries(reserved).map(([i, d]) => [layout.storage[i].id, d]))).store : null;
  const overflow = [];
  let fk = { x: G.drops[0].x, z: G.zF, side: "front" };

  const res = { policy: P.name, label: P.label, pallets: 0, stacks: 0, moves: 0, digMoves: 0, fetches: 0, digFetches: 0, mixed: 0, jams: 0, maxUsed: 0, metres: 0, loadedMetres: 0, emptyMetres: 0, digMetres: 0, backOps: 0, frontOps: 0, holds: 0 };
  const events = record ? [] : null, snapshots = record ? [] : null;
  const allowed = (ln, d) => ln.pinned == null || ln.pinned === d;
  const dist = (a, b) => route(G, a, b).m;
  const r2ref = spots.find((s) => s.side === "front") || spots[0];

  for (const p of list) {
    res.pallets++;
    const drop = G.drops[p.id % G.drops.length];
    const legs = [];
    let moves = 0, dig = 0;
    const go = (to, kind, id) => {
      const r = route(G, fk, to);
      fk = to;
      if (r.m < 1e-9) return;
      legs.push({ kind, id, path: r.pts, m: r.m });
      res.metres += r.m;
      if (kind === "carry") res.loadedMetres += r.m; else if (kind === "dig") res.digMetres += r.m; else res.emptyMetres += r.m;
    };
    const noteSide = (s) => (s === "back" ? res.backOps++ : res.frontOps++);
    let ev = null;

    // ---- 1. partner? ----
    let best = null;
    if (P.mode === "engine" && access === "front") {
      lanes.forEach((ln) => {
        const o = occ(ln);
        for (let k = o.length - 1; k >= 0; k--) {
          const q = ln.slots[o[k]];
          if (q.d === p.d && q.h !== p.h) {
            const b = k; // pallets in front of it
            if (!best || b < best.blockers) best = { src: "lane", ln, f: o[k], side: "front", blockers: b };
          }
        }
      });
      const oi = overflow.findIndex((q) => q.d === p.d && q.h !== p.h);
      if (oi >= 0 && (!best || best.blockers > 0)) best = { src: "over", oi, blockers: 0 };
    } else {
      const cand = [];
      for (const ln of pool) for (const f of occ(ln)) {
        const q = ln.slots[f];
        if (q.d !== p.d || q.h === p.h) continue;
        for (const side of access === "front" ? ["front"] : ["front", "back"]) {
          const b = blockersOf(ln, f, side).length;
          const fc = face(G, ln, f, side);
          cand.push({ src: "lane", ln, f, side, blockers: b, cost: b * (P.digW ?? (P.mode === "engine" ? 2 * moveM : 1000)) + dist(fk, fc) + dist(fc, r2ref) });
        }
      }
      spots.forEach((s, si) => { if (s.held && s.held.d === p.d && s.held.h !== p.h) cand.push({ src: "hold", si, blockers: 0, cost: -1000 }); });
      overflow.forEach((q, oi) => { if (q.d === p.d && q.h !== p.h) cand.push({ src: "over", oi, blockers: 0, cost: dist(fk, G.over) + dist(G.over, r2ref) }); });
      for (const c of cand) if (!best || c.cost < best.cost) best = c;
    }

    if (best) {
      res.fetches++;
      res.stacks++;
      if (best.blockers) res.digFetches++;
      let partner, S, fromSpot = null;
      const freeSpot = (near, except) => {
        let bs = null;
        spots.forEach((s, si) => {
          if (s.held || si === except) return;
          const c = dist(near, s) + dist(drop, s);
          if (!bs || c < bs.c) bs = { s, si, c };
        });
        return bs ? bs.s : r2ref;
      };
      if (best.src === "hold") {
        const s = spots[best.si];
        partner = s.held;
        s.held = null;
        if (partner.h === 3) {
          // the 3 already waits on its Room 2 spot: put the 4 on top
          S = s;
          go(drop, "empty");
          go(S, "carry", p.id);
          moves = 1;
        } else {
          // a 4 waits in Room 2: bring the 3 to a free spot, lift the 4 onto it
          S = freeSpot(s, best.si);
          go(drop, "empty"); go(S, "carry", p.id);
          go(s, "empty"); go(S, "carry", partner.id);
          moves = 2;
        }
        fromSpot = best.si;
        if (record) ev = { type: "stack", p, partner, where: "R2", lane: null, slot: null, side: s.side, fromHold: true, blockers: [] };
      } else {
        // where does the partner come from, and how do we get it out?
        let pickPt, fetch, blkIds = [];
        if (best.src === "over") {
          partner = overflow.splice(best.oi, 1)[0];
          pickPt = G.over;
          fetch = (S) => { go(pickPt, "empty"); go(S, "carry", partner.id); };
        } else {
          const { ln, f, side } = best;
          partner = ln.slots[f];
          pickPt = face(G, ln, f, side);
          blkIds = blockersOf(ln, f, side).map((g) => ln.slots[g].id);
          noteSide(side);
          fetch = (S) => {
            const bl = blockersOf(ln, f, side);
            const T = temp(G, ln, side);
            const blk = bl.map((g) => ln.slots[g]);
            for (const g of bl) { go(face(G, ln, g, side), "dig"); go(T, "dig", ln.slots[g].id); }
            go(face(G, ln, f, side), bl.length ? "dig" : "empty");
            // remove target + blockers, then blockers go back one slot closer to where the target was
            const chain = [...bl, f];
            for (const g of chain) ln.slots[g] = null;
            go(S, "carry", partner.id);
            if (bl.length) {
              const newF = chain.slice(1); // blocker bl[i] moves into chain[i+1]
              for (let i = blk.length - 1; i >= 0; i--) { go(T, "dig"); go(face(G, ln, newF[i], side), "dig", blk[i].id); ln.slots[newF[i]] = blk[i]; }
            }
            if (!count(ln) && ln.pinned == null) ln.tag = null;
            for (const sd of ["front", "back"]) if (!ln.slots.some((q) => q && q.d === ln.own[sd])) ln.own[sd] = null;
          };
        }
        S = freeSpot(pickPt);
        if (partner.h === 3) { fetch(S); go(drop, "empty"); go(S, "carry", p.id); }
        else { go(drop, "empty"); go(S, "carry", p.id); fetch(S); }
        moves = 2 + 2 * best.blockers;
        dig = 2 * best.blockers;
        if (record) ev = { type: best.blockers ? "dig" : "stack", p, partner, where: best.src === "over" ? "overflow" : best.ln.kind, lane: best.src === "over" ? null : best.ln.index, slot: best.src === "over" ? null : best.f, side: best.side || "front", fromOverflow: best.src === "over", blockers: blkIds };
      }
      if (record) ev.stackAt = { x: S.x, z: S.z, side: S.side, spot: spots.indexOf(S) };
    } else {
      // ---- 2. no partner: store ----
      let choice = null; // { ln, side, f } | { hold: si } | null
      const mode = P.place || "deep";
      if (P.mode === "engine") {
        // a line has room if a pallet can be put in from the front (or, with both ends open, from the back)
        const sideOf = (ln) => (placeSlot(ln, "front", "deep") != null ? "front" : access === "both" && placeSlot(ln, "back", "deep") != null ? "back" : null);
        const free = (ln) => sideOf(ln) != null;
        const own = lanes.find((ln) => ln.pinned === p.d && free(ln));
        let li = null, mixed = false;
        const open = lanes.filter((ln) => ln.pinned == null);
        if (own) li = own;
        else if (P.key) {
          const key = P.key + p[P.key];
          li = open.find((ln) => ln.tag === key && free(ln)) || open.find((ln) => !count(ln)) || null;
          if (!li) { li = open.find(free) || null; if (li) mixed = true; }
        } else {
          const c = open.filter(free);
          if (c.length) li = c[Math.floor(rnd() * c.length)];
        }
        if (li) {
          if (!count(li) && li.pinned == null) li.tag = P.key ? P.key + p[P.key] : null;
          choice = { ln: li, side: sideOf(li), f: placeSlot(li, sideOf(li), "deep"), mixed };
        }
      } else if (P.mode === "fb") {
        const side = p.h === 3 ? "front" : "back";
        const ok = (ln) => allowed(ln, p.d) && placeSlot(ln, side, "deep") != null;
        const mine = lanes.filter((ln) => ok(ln) && (ln.pinned === p.d || (ln.pinned == null && fbOwn[ln.index] === p.d)));
        mine.sort((a, b) => (b.pinned === p.d) - (a.pinned === p.d) || b.slots.filter((q) => q && q.d === p.d).length - a.slots.filter((q) => q && q.d === p.d).length);
        let ln = mine[0] || lanes.find((x) => x.pinned == null && !count(x) && ok(x)), mixed = false;
        if (!ln) { ln = lanes.find((x) => x.pinned == null && ok(x)); mixed = !!ln; }
        if (ln) choice = { ln, side, f: placeSlot(ln, side, "deep"), mixed };
      } else {
        // ends: greedy over every (line, end) with room, priced in metres
        // a pallet may wait on a FRONT Room 2 spot only while another front spot stays free for building
        const spotFree = spots.map((s, si) => (s.held || s.side !== "front" ? -1 : si)).filter((si) => si >= 0);
        const held = spots.filter((s) => s.held).length;
        if (holdMax && held < holdMax && spotFree.length > 1 && (p.h === 3 || P.hold4)) {
          let bs = null;
          for (const si of spotFree) { const c = dist(drop, spots[si]); if (!bs || c < bs.c) bs = { si, c }; }
          choice = { hold: bs.si };
        } else {
          const exposed = (ln, q) => q.d !== p.d;
          let bc = null;
          for (const ln of pool) {
            if (!allowed(ln, p.d)) continue;
            for (const side of ["front", "back"]) {
              const f = placeSlot(ln, side, mode);
              if (f == null) continue;
              const before = occ(ln).filter((g) => exposed(ln, ln.slots[g]) && minBlock(ln, g, "both") === 0);
              ln.slots[f] = p;
              const risk = before.filter((g) => minBlock(ln, g, "both") > 0).length;
              const otherTop = occ(ln).some((g) => g !== f && ln.slots[g].d !== p.d);
              // each end of a shared line belongs to the destination that started loading from it
              const cover = ln.own[side] != null && ln.own[side] !== p.d ? 1 : 0;
              ln.slots[f] = null;
              const fc = face(G, ln, f, side);
              let cost = dist(drop, fc) + dist(fc, r2ref) + (P.riskW ?? 4 * moveM) * risk + (P.coverW ?? 3 * moveM) * cover;
              if (!count(ln)) cost += P.emptyPen ?? 6;
              if (ln.pinned === p.d) cost -= 1000;
              if (!bc || cost < bc.cost) bc = { ln, side, f, cost, mixed: otherTop && risk > 0 };
            }
          }
          if (bc) choice = bc;
        }
      }

      moves = 1;
      if (!choice) {
        res.jams++;
        go(drop, "empty"); go(G.over, "carry", p.id);
        overflow.push(p);
        if (record) ev = { type: "overflow", p, where: "overflow", side: "front" };
      } else if (choice.hold != null) {
        const s = spots[choice.hold];
        go(drop, "empty"); go(s, "carry", p.id);
        s.held = p;
        res.holds++;
        if (record) ev = { type: "hold", p, where: "R2", lane: null, spot: choice.hold, slot: null, side: s.side };
      } else {
        const { ln, side, f } = choice;
        if (f == null || ln.slots[f]) throw new Error("placement: no reachable slot");
        if (choice.mixed) res.mixed++;
        noteSide(side);
        go(drop, "empty"); go(face(G, ln, f, side), "carry", p.id);
        ln.slots[f] = p;
        if (ln.tag == null) ln.tag = "d" + p.d;
        if (ln.own[side] == null) ln.own[side] = p.d;
        if (record) ev = { type: "store", p, where: ln.kind, lane: ln.index, slot: f, side, mixed: !!choice.mixed };
      }
    }
    res.moves += moves;
    res.digMoves += dig;
    const used = pool.reduce((s, ln) => s + count(ln), 0) + spots.filter((s) => s.held).length + overflow.length;
    if (used > res.maxUsed) res.maxUsed = used;
    if (record) {
      const path = [];
      for (const g of legs) for (const pt of g.path) { const q = path[path.length - 1]; if (!q || q[0] !== pt[0] || q[1] !== pt[1]) path.push(pt); }
      ev.moves = moves; ev.digMoves = dig; ev.metres = legs.reduce((s, g) => s + g.m, 0); ev.legs = legs; ev.path = path;
      events.push(ev);
      const dump = (ln) => occ(ln).map((f) => { const q = ln.slots[f]; return { id: q.id, d: q.d, h: q.h, slot: f, x: ln.x, z: -(f * G.l + G.l / 2) }; });
      snapshots.push({
        lanes: lanes.map(dump),
        r1: r1lanes.map(dump),
        holds: spots.map((s, si) => (s.held ? { spot: si, id: s.held.id, d: s.held.d, h: s.held.h, x: s.x, side: s.side } : null)).filter(Boolean),
        overflow: overflow.map((q) => q.id),
        tags: lanes.map((ln) => ln.tag),
        used,
        forklift: [fk.x, fk.z],
      });
    }
  }
  const st = Math.max(res.stacks, 1);
  res.movesPerStack = res.moves / st;
  res.metresPerStack = res.metres / st;
  res.digPct = (100 * res.digFetches) / Math.max(res.fetches, 1);
  res.backPct = (100 * res.backOps) / Math.max(res.backOps + res.frontOps, 1);
  res.costPerStack = res.movesPerStack * moveM + res.metresPerStack;
  res.bandRoomsUsed = useBand;
  if (record) { res.events = events; res.snapshots = snapshots; }
  return res;
}

export function comparePolicies(o) {
  const list = o.list || arrivals(o.n || 2000, o.dests, o.maxRun, o.mix, o.seed || 1);
  const out = {};
  for (const k of o.policies || Object.keys(POLICIES)) out[k] = runPolicy(k, { list, layout: o.layout, reserved: o.reserved, seed: o.seed || 7, crossGaps: o.crossGaps });
  return out;
}

// ---------- the formula ----------
// Closed-form rule (derived from the sweep, see placement.test.js / report), checked by simulating the
// candidates on the given conditions and returning the cheapest (moves x MOVE_M + metres, overflow penalised).
export function linesPerDest({ activeDests, mix, lanes }) {
  const n = Math.max(1, activeDests | 0);
  // pair-first: a destination never has both heights waiting, and its waiting pile never exceeds `mix`
  // (bag of mix 3s + mix 4s). One end holds up to 2 (centre placement) or 4 (deep) pallets.
  const need = Math.max(1, Math.ceil(Math.min(mix, 4) / 2)); // ends per destination for its worst pile
  const ends = 2 * lanes;
  const endsPerDest = Math.max(1, Math.min(need, Math.floor(ends / n)));
  return { endsPerDest, linesPerDest: endsPerDest / 2, sharedLines: n > lanes, ends, fits: n <= ends };
}

export function recommend({ activeDests, maxRun = 7, mix = 3, layout, reserved, n = 1500, seeds = [1, 2, 3] }) {
  const quiet = activeDests <= BAND_ROOMS_DEST_MAX;
  const cands = quiet ? ["ends-quiet", "ends-r2", "ends", "dest"] : ["ends-r2", "ends-r2x", "ends", "ends-deep", "dest", "dest-fb"];
  const score = {};
  for (const c of cands) {
    let cost = 0, agg = { movesPerStack: 0, metresPerStack: 0, digPct: 0, jams: 0, backPct: 0 };
    for (const s of seeds) {
      const list = arrivals(n, activeDests, maxRun, mix, s);
      const r = runPolicy(c, { list, layout, reserved, seed: s });
      cost += r.costPerStack + (200 * r.jams) / Math.max(r.stacks, 1);
      for (const k of Object.keys(agg)) agg[k] += r[k] / seeds.length;
    }
    score[c] = { cost: cost / seeds.length, ...agg };
  }
  const policy = cands.reduce((a, b) => (score[b].cost < score[a].cost ? b : a));
  const f = linesPerDest({ activeDests, mix, lanes: layout.storage.length });
  return { policy, label: POLICIES[policy].label, params: { ...POLICIES[policy], ...f }, score, rule: ruleText(policy, f, quiet) };
}

function ruleText(policy, f, quiet) {
  const r = [
    "Pair first: if the other height of the same destination is anywhere, stack now; never store it.",
    "Take the partner from whichever end of its line has nothing in front of it (front if both are free).",
  ];
  if (policy.startsWith("ends")) {
    r.push(
      f.sharedLines
        ? "More destinations than lines: every line serves two destinations, one from the FRONT end, one from the BACK end. Neither ever blocks the other."
        : "Each destination owns one line. Load and unload it from the FRONT (aisle) end; put the first pallet in the 2nd slot so the back end stays usable."
    );
    r.push("Start a new destination at the front of the nearest empty line (Room 3 line 1 is nearest Room 1/2). When a destination's front end is full (2 pallets), use the front of the next empty line; use a back end only when no line front is free. Never put a pallet in front of another destination's only reachable pallet.");
  }
  if (policy === "ends-r2" || policy === "ends-quiet" || policy === "ends-r2x") r.push(`If a 3 has no partner and the Room 2 waiting spot (front of the Room 2 line nearest Room 1) is free, put the 3 straight there instead of storing it; its 4 goes on top when it comes.${policy === "ends-r2x" ? " A lonely 4 may wait there too (when the 3 comes, the 3 goes on the other spot and the 4 is lifted across)." : ""}`);
  if (quiet && policy === "ends-quiet") r.push("Quiet day (3 destinations or fewer): a destination's waiting pallet goes into its Room 1 line behind the drop spot (no trip to Room 3); Room 3 only when that line is full.");
  return r;
}
