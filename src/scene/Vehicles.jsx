// Transport trucks on the floor loop (layout.tracks.loop), count = ops.trucks:
//   - Pallet truck (yellow): carries ONE pallet or one finished stack. It cannot lift a pallet onto another.
//   - Long truck: long forks, carries TWO pallets or two stacks in a row.
// Built pallets from decant are carried by Playback's synced runner trucks; these loop trucks show the
// stack -> outbound part. Loop: decant -> Room 1 (through the machine gap) -> back passage -> Room 2 -> outbound -> back
// passage -> decant. They run half a loop apart, advance only while playback plays (scaled by its speed),
// and stand still under reduced motion.
import { useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useStore } from "../state/store.js";
import { t, useLocale } from "../i18n/index.js";
import { C } from "../theme.js";
import { PalletBatch, palletHeight } from "./Pallets.jsx";
import { SLAB_H, useReducedMotion } from "./util.js";

const V = 1.3; // m/s at speed 1
const DWELL = 1.4; // s at a pick or drop
export const FORK_Y = 0.1;

// Local +z = forward (forks first). Body sits behind the forks.
export function Truck({ ref, color, forkLen }) {
  const group = useRef();
  useImperativeHandle(ref, () => ({ get group() { return group.current; } }), []);
  const m = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 }),
      dark: new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.6, metalness: 0.3 }),
    }),
    [color]
  );
  return (
    <group ref={group}>
      <RoundedBox args={[0.78, 0.9, 0.6]} radius={0.08} smoothness={3} position={[0, 0.5, -0.32]} material={m.body} castShadow />
      <mesh material={m.dark} position={[0, 0.98, -0.32]} castShadow>
        <boxGeometry args={[0.6, 0.06, 0.4]} />
      </mesh>
      {/* tiller */}
      <mesh material={m.dark} position={[0, 1.0, -0.75]} rotation={[-0.5, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
      </mesh>
      <mesh material={m.dark} position={[0, 1.3, -0.92]}>
        <boxGeometry args={[0.36, 0.06, 0.08]} />
      </mesh>
      {/* forks */}
      {[-0.19, 0.19].map((x) => (
        <mesh key={x} material={m.dark} position={[x, FORK_Y - 0.04, forkLen / 2]} castShadow>
          <boxGeometry args={[0.16, 0.07, forkLen]} />
        </mesh>
      ))}
    </group>
  );
}

// Time schedule over the closed loop: drive legs (length / V) + dwell at picks and drops.
function buildSchedule(loop) {
  const pts = [...loop, loop[0]];
  const parts = [];
  let t = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a.at) {
      const before = i > 0 ? loop[i - 1].load : loop[loop.length - 1].load;
      parts.push({ kind: "dwell", t0: t, t1: t + DWELL, a, before, after: a.load });
      t += DWELL;
    }
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > 1e-6) {
      parts.push({ kind: "drive", t0: t, t1: t + len / V, a, b, load: a.load, ux: (b.x - a.x) / len, uz: (b.z - a.z) / len });
      t += len / V;
    }
  }
  return { parts, T: t };
}

function poseAt(sched, time) {
  const t = ((time % sched.T) + sched.T) % sched.T;
  let lastDir = null;
  for (const p of sched.parts) {
    if (p.kind === "drive") lastDir = p;
    if (t < p.t0 || t >= p.t1) continue;
    if (p.kind === "dwell") {
      // keep the heading of the leg that brought us here
      const prev = lastDir && lastDir.b === p.a ? lastDir : sched.parts.filter((q) => q.kind === "drive" && q.b === p.a)[0];
      const yaw = prev ? Math.atan2(prev.ux, prev.uz) : 0;
      const half = t < (p.t0 + p.t1) / 2;
      return { x: p.a.x, z: p.a.z, yaw, load: half ? p.before : p.after };
    }
    const u = (t - p.t0) / (p.t1 - p.t0);
    return { x: p.a.x + (p.b.x - p.a.x) * u, z: p.a.z + (p.b.z - p.a.z) * u, yaw: Math.atan2(p.ux, p.uz), load: p.load };
  }
  const p0 = sched.parts[0];
  return { x: p0.a.x, z: p0.a.z, yaw: 0, load: null };
}

// Usually 2 trucks (one of each type), more at peak hours. Extra trucks alternate the two types.
// All trucks drive at the same speed, spaced evenly round the loop.
const TYPES = [
  { kind: "yellow", color: C.truck, forkLen: 1.15, carry: 1 },
  { kind: "long", color: "#E07B24", forkLen: 2.45, carry: 2 },
];
const MAX_TRUCKS = 6;

export default function Vehicles({ layout, activeDests = 6, count = 2 }) {
  useLocale();
  const reduced = useReducedMotion();
  const n = Math.max(1, Math.min(MAX_TRUCKS, count | 0));
  const TRUCKS = useMemo(() => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, ...TYPES[i % 2], phase: i / n })), [n]);
  const refs = useRef(Array.from({ length: MAX_TRUCKS }, () => ({ current: null }))).current;
  const batch = useRef();
  const clock = useRef(0);
  const st = useRef(Array(MAX_TRUCKS).fill(null));
  const sched = useMemo(() => buildSchedule(layout.tracks.loop), [layout]);
  const fp = layout.fp;
  const items = useRef([]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const s = useStore.getState();
    if (s.playing && !reduced) clock.current += dt * Math.max(0.25, Math.min(4, s.speed || 1));
    const out = items.current;
    out.length = 0;
    TRUCKS.forEach((tk, i) => {
      const time = clock.current + tk.phase * sched.T;
      const p = poseAt(sched, time);
      const lap = Math.floor(time / sched.T);
      let cur = st.current[i];
      if (!cur || reduced) cur = st.current[i] = { yaw: p.yaw };
      let dy = p.yaw - cur.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cur.yaw += dy * Math.min(1, dt * 8);
      const g = refs[i].current?.group;
      const y = p.z < 0 ? SLAB_H : 0;
      if (g) {
        g.position.set(p.x, y, p.z);
        g.rotation.y = cur.yaw;
      }
      // decant -> Room 1 pallets are drawn by Playback (synced to the run); the loop trucks only carry stacks
      if (!p.load || p.load === "pallet") return;
      const fx = Math.sin(cur.yaw), fz = Math.cos(cur.yaw);
      for (let k = 0; k < tk.carry; k++) {
        const along = 0.1 + fp.l / 2 + k * (fp.l + 0.02);
        const px = p.x + fx * along, pz = p.z + fz * along;
        const d = (lap * 3 + i * 2 + k) % Math.max(1, activeDests);
        const base = y + FORK_Y;
        const kind = tk.kind === "long" ? t("scene.truck.long") : t("scene.truck.yellow");
        const info = t("scene.truck.outbound", { kind });
        {
          out.push({ x: px, y: base, z: pz, h: 3, d, flag: 0, s: 1, r: cur.yaw, info });
          out.push({ x: px, y: base + palletHeight(3), z: pz, h: 4, d, flag: 0, s: 1, r: cur.yaw, info });
        }
      }
    });
    batch.current?.set(out);
  });

  return (
    <group>
      {TRUCKS.map((tk, i) => (
        <Truck key={tk.id} ref={refs[i]} color={tk.color} forkLen={tk.forkLen} />
      ))}
      <PalletBatch ref={batch} fp={fp} max={MAX_TRUCKS * 4} hoverable />
    </group>
  );
}
