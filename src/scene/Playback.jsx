// Playback of the recorded placement run (src/sim/placement.js) in the 3D scene.
//   - Ticker: while `playing`, a fractional clock advances at `speed` pallets/sec; each whole pallet -> setStep(step+1).
//   - Static state = snapshot[step-1]: every stored pallet at its physical slot (front or back end of its line),
//     pallets waiting on a Room 2 spot, Room 1 lines on quiet days, and the overflow queue in the aisle.
//   - Current event (pallet `step`): the truck drops it in Room 1, then the forklift drives the event's real route
//     (ev.legs: empty drives, carries, dig moves) along the front aisle, the back passage and the crossings.
//     A carried pallet rides on the forks; where it is set down it stays until the event ends.
//   - Finished stacks wait briefly on their Room 2 spot, then a synced pallet truck drives each one to outbound.
//   - Decant pipeline (synced to the same clock): every active decant place builds its destination's NEXT pallet
//     layer by layer; when it is due, a pallet truck pulls it out and drives it to Room 1, arriving exactly when
//     that pallet's event starts, then backs out and returns to the corridor.
//   - Reduced motion: no tweening, state jumps per step.
import { createRef, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useStore } from "../state/store.js";
import { t, useLocale } from "../i18n/index.js";
import { PalletBatch, palletHeight } from "./Pallets.jsx";
import { Forklift, FORK_REACH } from "./Forklift.jsx";
import { Truck, FORK_Y } from "./Vehicles.jsx";
import { C } from "../theme.js";
import { SLAB_H, ease, useReducedMotion } from "./util.js";

const LIFT = 0.12;
const T0 = 0.12; // truck drop at the start of each step
const T1 = 0.96; // forklift done

// Decant pipeline, in playback steps (1 step = 1 pallet)
const SHIP = 3; // a built pallet leaves its decant place SHIP steps before it is dropped in Room 1
const BUILD_MAX = 6; // longest build time on a decant place
const GAP = 0.35; // after a pallet leaves, its place stays empty this long before the next one starts
const BACK = 1.5; // truck backs out of Room 1 and returns to the corridor
const RUNNERS = 6; // truck pool for the pipeline (SHIP + BACK + 1 in flight at most)
const STACK_WAIT = 0.5; // a finished stack waits this long on its Room 2 spot
const OUT_RUN = 2.5; // then a truck drives it to outbound
const OUT_RUNNERS = 4;

// Manhattan polyline helpers for the pipeline: [[x, z], ...] -> lengths, point + unit direction at distance.
function polyGeo(pts) {
  const lens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l);
    total += l;
  }
  return { pts, lens, total };
}
function polyPoint(G, u) {
  let d = Math.max(0, Math.min(1, u)) * G.total;
  let i = 0;
  while (i < G.lens.length - 1 && d > G.lens[i]) d -= G.lens[i++];
  const a = G.pts[i], b = G.pts[i + 1] || a;
  const L = G.lens[i] || 1e-9;
  const t = Math.min(1, d / L);
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L, i };
}

// Leg geometry: segment lengths + total, for position at distance.
function legGeo(path) {
  const lens = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const l = Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]);
    lens.push(l);
    total += l;
  }
  return { lens, total };
}

// Point + direction at fraction u of a leg, and the carried pallet's centre: half a pallet inside the line at
// both ends (it is pulled out of / pushed into a slot), on the path point in between.
function legAt(path, g, u, half) {
  const n = g.lens.length;
  if (!n) return { x: path[0][0], z: path[0][1], dx: 0, dz: -1, px: path[0][0], pz: path[0][1] };
  let d = Math.max(0, Math.min(1, u)) * g.total;
  let i = 0;
  while (i < n - 1 && d > g.lens[i]) d -= g.lens[i++];
  const a = path[i], b = path[i + 1];
  const L = g.lens[i] || 1e-9;
  const t = Math.min(1, d / L);
  const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
  let off = 0;
  if (i === 0) off -= half * (1 - t);
  if (i === n - 1) off += half * t;
  return { x, z, dx, dz, px: x + dx * off, pz: z + dz * off };
}

const startCentre = (path, half) => {
  const g = legGeo(path);
  const p = legAt(path, g, 0, half);
  return { x: p.px, z: p.pz };
};
const endCentre = (path, half) => {
  const g = legGeo(path);
  const p = legAt(path, g, 1, half);
  return { x: p.px, z: p.pz };
};

export default function Playback({ layout, playback }) {
  const locale = useLocale();
  const batch = useRef();
  const fork = useRef();
  const reduced = useReducedMotion();
  const clock = useRef({ step: -1, f: 0 });
  const fk = useRef(null);
  const items = useRef([]);

  const g = useMemo(() => {
    const { fp, dims, storage, band } = layout;
    const half = fp.l / 2;
    const zF = dims.aisle / 2;
    const r3 = layout.rooms[2];
    const overX = r3.x + r3.w - 0.5;
    const floorY = (z) => (z < 0 ? SLAB_H : 0);
    const r2rows = band.r2.rows;
    const spotCentre = (x, side) => ({ x, z: side === "back" ? -r2rows * fp.l + half : -half });
    const laneName = (ln) => {
      const s = storage[ln];
      if (!s) return "";
      const room = s.room === "R3" ? t("scene.lane.room3") : t("scene.lane.proposed");
      return `${room} ${t("player.lineId", { id: s.id })}`;
    };
    const slotInfo = (where, ln, slot, quiet = false) => {
      const cap = where === "R1" ? band.r1.rows : storage[ln]?.geomDepth ?? 4;
      const name = where === "R1" ? t("player.room1Line", { n: ln + 1 }) : laneName(ln);
      const fromFront = slot <= (cap - 1) / 2;
      const end = fromFront ? t("player.front") : t("player.back");
      const n = fromFront ? slot + 1 : cap - slot;
      const base = t("scene.info.slot", { name, n, end });
      return quiet ? `${base}${t("scene.info.quietDay")}` : base;
    };
    const overflowPos = (k) => ({ x: overX - k * (fp.w + 0.1), z: zF });
    return { fp, half, zF, floorY, spotCentre, slotInfo, overflowPos, park: { x: overX, z: zF, yaw: -Math.PI / 2 } };
  }, [layout, locale]);

  // Decant pipeline: per pallet j its decant place, build window, drop point in Room 1 and the truck routes.
  const pipe = useMemo(() => {
    const { list, events } = playback;
    const N = Math.min(list.length, events.length);
    const { decant, fp, service, tracks } = layout;
    const half = fp.l / 2;
    const loop = tracks.loop;
    const xu = loop[1].x; // loaded trucks go up the corridor here
    const zA = loop[2].z; // and along the front aisle here
    const svEnd = service.z + service.d;
    const wz = (svEnd + Math.min(decant.z, layout.table ? layout.table.z : decant.z)) / 2; // walkway between the service area and the table/decant
    const along = 0.1 + fp.l / 2; // pallet centre ahead of the truck centre
    const lastOf = new Map();
    const P = [];
    let maxD = 0;
    for (let j = 0; j < N; j++) {
      const p = list[j];
      maxD = Math.max(maxD, p.d);
      const place = decant.positions[p.d];
      const ev = events[j];
      // drop point = where Playback shows the new pallet at the start of its event
      const leg = (ev.legs || []).find((l) => l.id === p.id);
      let drop;
      if (leg) drop = startCentre(leg.path, half);
      else {
        const st0 = ev.legs?.[0]?.path?.[0];
        drop = { x: st0 ? st0[0] : 0, z: st0 ? st0[1] - half : -half };
      }
      const be = j - SHIP;
      const prev = lastOf.get(p.d);
      const gapEnd = prev != null ? prev - SHIP + GAP : -Infinity;
      const bs = Math.max(prev != null ? gapEnd : -Infinity, be - BUILD_MAX);
      lastOf.set(p.d, j);
      let ship = null, back = null;
      if (place) {
        // pallet-centre route: pulled out of the place, round to the corridor, along the aisle, into Room 1
        const pts = place.line === "B"
          ? [[place.x, place.z], [decant.outerX, place.z], [decant.outerX, wz], [xu, wz], [xu, zA], [drop.x, zA], [drop.x, drop.z]]
          : [[place.x, place.z], [xu, place.z], [xu, zA], [drop.x, zA], [drop.x, drop.z]];
        ship = polyGeo(pts);
        // truck-centre route back: reverse out of the room, then back along the aisle to the corridor
        const t0 = { x: drop.x, z: drop.z + along };
        back = polyGeo([[t0.x, t0.z], [t0.x, zA], [xu, zA]]);
      }
      P.push({ j, d: p.d, h: p.h, place, bs, be, gapEnd, ship, back });
    }
    const byDest = Array.from({ length: maxD + 1 }, () => []);
    for (const q of P) byDest[q.d].push(q);
    return { P, N, byDest, along, active: maxD + 1 };
  }, [layout, playback]);
  const runners = useMemo(() => Array.from({ length: RUNNERS }, () => createRef()), []);
  const outRunners = useMemo(() => Array.from({ length: OUT_RUNNERS }, () => createRef()), []);
  const outState = useRef(Array.from({ length: OUT_RUNNERS }, () => ({ j: -1, yaw: 0 })));
  // Stack-centre route from a Room 2 spot to outbound: front spots via the front aisle, back spots via the
  // back passage (the loop's outbound drop point and passage lanes).
  const outRoute = useMemo(() => {
    const loop = layout.tracks.loop;
    const zA = loop[2].z;
    const zB = loop[5].z; // eastbound lane in the back passage
    const outX = loop[9].x;
    const outZ = loop[10].z;
    const cache = new Map();
    return (sc, side) => {
      const key = `${sc.x.toFixed(2)}|${side}`;
      if (!cache.has(key)) {
        const pts = side === "back"
          ? [[sc.x, sc.z], [sc.x, zB], [outX, zB], [outX, zB + 1.6]]
          : [[sc.x, sc.z], [sc.x, zA], [outX, zA], [outX, outZ]];
        cache.set(key, polyGeo(pts));
      }
      return cache.get(key);
    };
  }, [layout]);
  const runnerState = useRef(Array.from({ length: RUNNERS }, () => ({ j: -1, yaw: 0 })));

  // Per-event leg geometry, cached.
  const evGeo = useMemo(() => {
    const cache = new Map();
    return (step, ev) => {
      if (cache.has(step)) return cache.get(step);
      const legs = (ev.legs || []).map((l) => ({ ...l, g: legGeo(l.path) }));
      // time windows: proportional to length, plus a fixed pick/place time per carry
      const PICK = 2.5;
      const w = legs.map((l) => l.g.total + (l.kind === "empty" ? 0 : PICK));
      const sum = w.reduce((a, b) => a + b, 0) || 1;
      let acc = T0 + 0.04;
      const span = T1 - acc;
      for (let i = 0; i < legs.length; i++) {
        legs[i].t0 = acc;
        acc += (w[i] / sum) * span;
        legs[i].t1 = acc;
      }
      const ids = new Set([ev.p.id]);
      for (const l of legs) if (l.id != null) ids.add(l.id);
      const r = { legs, ids };
      cache.set(step, r);
      return r;
    };
  }, [playback]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const st = useStore.getState();
    const { list, events, snapshots } = playback;
    const N = Math.min(list.length, events.length);
    const c = clock.current;
    if (c.step !== st.step) {
      c.step = st.step;
      c.f = 0;
    }
    if (st.playing) {
      if (c.step >= N) {
        c.step = 0;
        c.f = 0;
        st.setStep(0);
      } else {
        c.f += dt * Math.max(0.05, st.speed || 1);
        if (c.f >= 1) {
          const next = c.step + 1;
          c.f = next >= N ? 0 : Math.min(c.f - 1, 0.99);
          c.step = next;
          st.setStep(next);
          if (next >= N) st.setPlaying(false);
        }
      }
    }

    const step = Math.min(c.step, N);
    const animating = st.playing && !reduced && step < N;
    const f = animating ? c.f : 0;
    const snap = step > 0 ? snapshots[step - 1] : null;
    const ev = animating ? events[step] : null;
    const E = ev ? evGeo(step, ev) : null;

    const out = items.current;
    out.length = 0;
    const push = (id, x, y, z, flag = 0, s = 1, info = t("scene.info.forkliftMoving")) => {
      const p = list[id];
      if (!p) return;
      out.push({ x, y, z, h: p.h, d: p.d, flag, s, info });
    };
    const hidden = E ? E.ids : null;

    // --- static state
    if (snap) {
      snap.lanes.forEach((occ, L) =>
        occ.forEach((q) => {
          if (hidden?.has(q.id)) return;
          push(q.id, q.x, g.floorY(q.z), q.z, 0, 1, g.slotInfo("R3", L, q.slot));
        })
      );
      (snap.r1 || []).forEach((occ, c1) =>
        occ.forEach((q) => {
          if (hidden?.has(q.id)) return;
          push(q.id, q.x, g.floorY(q.z), q.z, 0, 1, g.slotInfo("R1", c1, q.slot, true));
        })
      );
      (snap.holds || []).forEach((hd) => {
        if (hidden?.has(hd.id) && !(ev && ev.fromHold && ev.partner?.id === hd.id)) return;
        const c2 = g.spotCentre(hd.x, hd.side);
        push(hd.id, c2.x, g.floorY(c2.z), c2.z, 0, 1, t("scene.info.room2Wait"));
      });
      snap.overflow.forEach((id, k) => {
        if (hidden?.has(id)) return;
        const p = g.overflowPos(k);
        push(id, p.x, 0, p.z, 1, 1, t("scene.info.overflow"));
      });
    }

    // --- finished stacks: wait on their Room 2 spot, then a truck takes each one to outbound (synced)
    {
      const tau = step + f;
      const used = new Set();
      const os = outState.current;
      const span = STACK_WAIT + OUT_RUN;
      for (let j = step - 1; j >= Math.max(0, step - 1 - Math.ceil(span)); j--) {
        const e = events[j];
        if (!e || (e.type !== "stack" && e.type !== "dig") || !e.stackAt) continue;
        if (!animating && j !== step - 1) continue;
        const a = animating ? tau - (j + 1) : 0; // time since the stack was finished
        if (a >= span) continue;
        const sc = g.spotCentre(e.stackAt.x, e.stackAt.side);
        const lower = e.p.h === 3 ? e.p : e.partner;
        const upper = lower === e.p ? e.partner : e.p;
        if (a < STACK_WAIT || reduced) {
          const y0 = g.floorY(sc.z);
          const waitStack = t("scene.info.stackWaitTruck");
          push(lower.id, sc.x, y0, sc.z, 0, 1, waitStack);
          push(upper.id, sc.x, y0 + palletHeight(lower.h), sc.z, 0, 1, waitStack);
          continue;
        }
        const route = outRoute(sc, e.stackAt.side);
        const u = (a - STACK_WAIT) / OUT_RUN;
        const pt = polyPoint(route, ease(u));
        const pull = pt.i === 0; // first leg: pulled out of the Room 2 spot
        const yaw = pull ? Math.atan2(-pt.dx, -pt.dz) : Math.atan2(pt.dx, pt.dz);
        const sgn = pull ? 1 : -1;
        const lift = FORK_Y * Math.min(1, u * 25, (1 - u) * 25);
        const y0 = g.floorY(pt.z) + lift;
        const info = t("scene.info.truckOutbound");
        push(lower.id, pt.x, y0, pt.z, 0, 1, info);
        push(upper.id, pt.x, y0 + palletHeight(lower.h), pt.z, 0, 1, info);
        out[out.length - 1].r = yaw;
        out[out.length - 2].r = yaw;
        const slot = j % OUT_RUNNERS;
        const R = outRunners[slot].current?.group;
        if (!R) continue;
        const S = os[slot];
        if (S.j !== j) {
          S.j = j;
          S.yaw = yaw;
        }
        let dy = yaw - S.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        S.yaw += dy * Math.min(1, dt * 12);
        const tx = pt.x + sgn * pt.dx * pipe.along, tz = pt.z + sgn * pt.dz * pipe.along;
        R.visible = true;
        R.position.set(tx, g.floorY(tz), tz);
        R.rotation.y = S.yaw;
        used.add(slot);
      }
      for (let k = 0; k < OUT_RUNNERS; k++) {
        const R = outRunners[k].current?.group;
        if (R && !used.has(k)) R.visible = false;
      }
    }

    // --- current event
    let tgt = null;
    if (ev && E) {
      const pos = new Map(); // id -> {x, z, y}
      const stackKey = ev.stackAt ? `${ev.stackAt.x.toFixed(2)}|${ev.stackAt.side}` : null;
      let onSpot = ev.fromHold && ev.partner ? [ev.partner.id] : [];
      // initial positions = start of each pallet's first carry
      for (const l of E.legs) if (l.id != null && !pos.has(l.id)) pos.set(l.id, { ...startCentre(l.path, g.half), y: 0 });
      if (!pos.has(ev.p.id)) {
        const st0 = ev.legs?.[0]?.path?.[0];
        pos.set(ev.p.id, { x: st0 ? st0[0] : 0, z: st0 ? st0[1] - g.half : -g.half, y: 0 });
      }
      let current = null;
      for (const l of E.legs) {
        if (f >= l.t1) {
          if (l.id != null) {
            const e2 = endCentre(l.path, g.half);
            const last = l.path[l.path.length - 1];
            const atSpot = stackKey && ev.stackAt && Math.abs(last[0] - ev.stackAt.x) < 1e-3 && Math.abs(last[1] - ev.stackAt.z) < 1e-3;
            let y = 0;
            if (atSpot) {
              const below = onSpot.filter((id) => id !== l.id);
              y = below.reduce((s, id) => s + palletHeight(list[id].h), 0);
              if (!onSpot.includes(l.id)) onSpot = [...onSpot, l.id];
            }
            pos.set(l.id, { ...e2, y });
          }
        } else if (f >= l.t0) {
          current = l;
          break;
        } else break;
      }
      // the new pallet was just set down by its pipeline truck (see the decant pipeline below)
      for (const [id, p] of pos) {
        if (current && current.id === id) continue;
        const blocker = ev.blockers?.includes(id);
        push(id, p.x, g.floorY(p.z) + p.y, p.z, blocker ? 1 : 0, 1, blocker ? t("scene.info.blocker") : undefined);
      }
      if (current) {
        const u = (f - current.t0) / Math.max(1e-6, current.t1 - current.t0);
        const pt = legAt(current.path, current.g, u, g.half);
        if (current.id != null) {
          const lift = LIFT * Math.min(1, u * 10, (1 - u) * 10);
          push(current.id, pt.px, g.floorY(pt.pz) + lift, pt.pz, current.kind === "dig" ? 1 : 0);
          // forks point at the pallet: into the line while pulling out / pushing in, along the route in between
          const ox = pt.px - pt.x, oz = pt.pz - pt.z;
          const L = Math.hypot(ox, oz);
          const fx = L > 1e-3 ? ox / L : pt.dx, fz = L > 1e-3 ? oz / L : pt.dz;
          tgt = { x: pt.px - fx * FORK_REACH, z: pt.pz - fz * FORK_REACH, fx, fz, fy: lift + 0.04 };
        } else {
          tgt = { x: pt.x - pt.dx * FORK_REACH, z: pt.z - pt.dz * FORK_REACH, fx: pt.dx, fz: pt.dz, fy: 0.08 };
        }
      }
    }

    // --- decant pipeline: pallets being built on their places, then trucked to Room 1
    {
      const tau = step + f;
      const used = new Set();
      for (let d = 0; d < pipe.byDest.length; d++) {
        const arr = pipe.byDest[d];
        if (!arr.length) continue;
        const place = arr[0].place;
        if (!place) continue;
        const q = arr.find((x) => x.be > tau); // next pallet not yet picked up
        const lineLabel = place.line === "A" ? t("scene.decant.lineA") : t("scene.decant.lineB");
        const where = `${lineLabel}${place.slot + 1}`;
        if (!q) {
          out.push({ x: place.x, y: SLAB_H, z: place.z, h: 3, d, flag: 0, s: 1, r: Math.PI / 2, fill: 0, info: t("scene.info.decantEmpty", { where }) });
          continue;
        }
        if (tau < q.gapEnd) continue;
        const fill = q.be - q.bs > 1e-6 ? Math.max(0, Math.min(1, (tau - q.bs) / (q.be - q.bs))) : 1;
        const nL = q.h === 4 ? 4 : 3;
        const info =
          fill >= 1
            ? t("scene.info.decantReady", { where, layers: nL })
            : t("scene.info.decantBuilding", { where, n: Math.floor(fill * nL), total: nL });
        out.push({ x: place.x, y: SLAB_H, z: place.z, h: q.h, d, flag: 0, s: 1, r: Math.PI / 2, fill: animating || step > 0 ? fill : Math.max(fill, 0.34), info });
      }
      // trucks: shipping (tau in [be, j)) and backing out (tau in [j, j + BACK))
      const j0 = Math.max(0, Math.floor(tau - BACK));
      const j1 = Math.min(pipe.N - 1, Math.ceil(tau + SHIP));
      const rs = runnerState.current;
      for (let j = j0; j <= j1; j++) {
        const q = pipe.P[j];
        if (!q?.ship) continue;
        const slot = j % RUNNERS;
        const R = runners[slot].current?.group;
        if (!R) continue;
        let tx, tz, yaw;
        if (tau >= q.be && tau < j) {
          const u = (tau - q.be) / SHIP;
          const pt = polyPoint(q.ship, ease(u));
          const pull = pt.i === 0; // first leg: the truck pulls the pallet out of its place
          const lift = FORK_Y * Math.min(1, u * 25, (1 - u) * 25);
          yaw = pull ? Math.atan2(-pt.dx, -pt.dz) : Math.atan2(pt.dx, pt.dz);
          const sgn = pull ? 1 : -1;
          tx = pt.x + sgn * pt.dx * pipe.along;
          tz = pt.z + sgn * pt.dz * pipe.along;
          out.push({ x: pt.x, y: g.floorY(pt.z) + lift, z: pt.z, h: q.h, d: q.d, flag: 0, s: 1, r: yaw, info: t("scene.info.truckDecant") });
        } else if (tau >= j && tau < j + BACK) {
          const u = (tau - j) / BACK;
          const pt = polyPoint(q.back, ease(u));
          yaw = Math.atan2(-pt.dx, -pt.dz); // reversing: forks face where it came from
          tx = pt.x;
          tz = pt.z;
        } else continue;
        const S = rs[slot];
        if (S.j !== j || reduced) {
          S.j = j;
          S.yaw = yaw;
        }
        let dy = yaw - S.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        S.yaw += dy * Math.min(1, dt * 12);
        R.visible = true;
        R.position.set(tx, g.floorY(tz), tz);
        R.rotation.y = S.yaw;
        used.add(slot);
      }
      for (let k = 0; k < RUNNERS; k++) {
        const R = runners[k].current?.group;
        if (R && !used.has(k)) R.visible = false;
      }
    }

    batch.current?.set(out);

    // --- forklift pose (damped chase)
    const F = fork.current;
    if (!F || !F.group) return;
    let s = fk.current;
    if (!s) s = fk.current = { x: g.park.x, z: g.park.z, yaw: g.park.yaw, fy: 0.08, tx: g.park.x, tz: g.park.z, tyaw: g.park.yaw, tfy: 0.08 };
    if (tgt) {
      s.tx = tgt.x;
      s.tz = tgt.z;
      s.tyaw = Math.atan2(tgt.fx, tgt.fz);
      s.tfy = tgt.fy;
    } else if (snap?.forklift && !animating) {
      s.tx = snap.forklift[0];
      s.tz = snap.forklift[1];
      s.tfy = 0.08;
    } else if (!st.playing && step === 0) {
      s.tx = g.park.x;
      s.tz = g.park.z;
      s.tyaw = g.park.yaw;
      s.tfy = 0.08;
    }
    if (reduced) {
      s.x = s.tx; s.z = s.tz; s.yaw = s.tyaw; s.fy = s.tfy;
    } else {
      const k = 1 - Math.exp(-dt * 10 * Math.max(1, st.speed || 1));
      s.x += (s.tx - s.x) * k;
      s.z += (s.tz - s.z) * k;
      let dy = s.tyaw - s.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      s.yaw += dy * Math.min(1, k * 1.2);
      s.fy += (s.tfy - s.fy) * Math.min(1, k * 1.5);
    }
    F.group.position.set(s.x, g.floorY(s.z), s.z);
    F.group.rotation.y = s.yaw;
    if (F.forks) F.forks.position.y = Math.max(0.06, s.fy);
  });

  return (
    <group>
      <PalletBatch ref={batch} fp={layout.fp} max={400} hoverable />
      <Forklift ref={fork} />
      {runners.map((r, i) => (
        <Truck key={i} ref={r} color={C.truck} forkLen={1.15} />
      ))}
      {outRunners.map((r, i) => (
        <Truck key={`o${i}`} ref={r} color={C.truck} forkLen={1.15} />
      ))}
    </group>
  );
}
