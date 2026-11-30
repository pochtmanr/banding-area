// Instanced EUR pallets, designed so size reads at a glance:
//   - wooden base + carton LAYERS you can count (3 = small, 4 = big), tinted by destination;
//   - top: BIG 4-layer = full destination-colour cap; SMALL 3-layer = white top with a small colour square;
//   - a destination-colour wrap band so the destination also reads from the side.
// Red flag = warning (blocker / overflow): red-tinted load + red floor ring.
// Hover: pass `hoverable` and the batch reports the item under the pointer to the store (tooltip in Scene).
import * as THREE from "three";
import { useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import { PALLET_H } from "../layout/compute.js";
import { DEST_COLORS, useStore } from "../state/store.js";
import { C } from "../theme.js";

const BASE_H = 0.14;
const CAP_H = 0.025;
const LAYER_GAP = 0.025;
const STRIDE = 4; // layer instances per pallet (a 3-layer pallet hides its 4th)

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

const COL = {
  dest: DEST_COLORS.map((c) => new THREE.Color(c)),
  load: DEST_COLORS.map((c) => new THREE.Color(C.stretch).lerp(new THREE.Color(c), 0.2)),
  loadBig: DEST_COLORS.map((c) => new THREE.Color(C.stretch).lerp(new THREE.Color(c), 0.32)),
  red: new THREE.Color(C.stretch).lerp(new THREE.Color(C.red), 0.6),
  redCap: new THREE.Color(C.red),
  white: new THREE.Color(C.paper),
};

export const palletHeight = (h) => PALLET_H[h] || PALLET_H[3];

const m4 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const vp = new THREE.Vector3();
const vs = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function put(mesh, i, x, y, z, sx, sy, sz, r = 0) {
  vp.set(x, y, z);
  vs.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4));
  if (r) q0.setFromAxisAngle(UP, r);
  else q0.identity();
  m4.compose(vp, q0, vs);
  mesh.setMatrixAt(i, m4);
}

// items: [{ x, y, z, h, d, flag, s, r, info, fill }]
//   y = bottom of the pallet, s = uniform scale 0..1, r = yaw, info = where it is (shown on hover)
export function PalletBatch({ ref, fp, max = 320, items, hoverable = false }) {
  const base = useRef();
  const layers = useRef();
  const top = useRef(); // [cap, colour square / band] per pallet: 3 instances
  const ring = useRef();
  const current = useRef([]);

  const mats = useMemo(
    () => ({
      base: new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.95 }),
      layer: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6, metalness: 0 }),
      top: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 }),
      ring: new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    }),
    []
  );

  const api = useMemo(
    () => ({
      set(list) {
        const b = base.current, ly = layers.current, t = top.current, rg = ring.current;
        if (!b || !ly || !t || !rg) return;
        const n = Math.min(list.length, max);
        current.current = list.slice(0, n);
        let ri = 0;
        for (let i = 0; i < n; i++) {
          const p = list[i];
          const s = p.s ?? 1;
          const r = p.r || 0;
          const H = palletHeight(p.h);
          const big = p.h === 4;
          const w = fp.w, ln = fp.l;
          const dc = p.flag ? COL.redCap : COL.dest[p.d % COL.dest.length];
          put(b, i, p.x, p.y, p.z, w * s, BASE_H * s, ln * s, r);
          // carton layers; `fill` (0..1, default 1) = how far the pallet is built: layers grow one by one,
          // the cap and the wrap band only go on when it is complete
          const nL = big ? 4 : 3;
          const fill = p.fill == null ? 1 : Math.max(0, Math.min(1, p.fill));
          const built = fill * nL;
          const lh = (H - BASE_H - CAP_H - LAYER_GAP * nL) / nL;
          const lc = p.flag ? COL.red : (big ? COL.loadBig : COL.load)[p.d % COL.load.length];
          for (let k = 0; k < STRIDE; k++) {
            const idx = i * STRIDE + k;
            const part = k < nL ? Math.max(0, Math.min(1, built - k)) : 0;
            if (part > 0) {
              const y0 = p.y + (BASE_H + LAYER_GAP + k * (lh + LAYER_GAP)) * s;
              put(ly, idx, p.x, y0, p.z, (w - 0.05) * s, lh * part * s, (ln - 0.05) * s, r);
            } else put(ly, idx, p.x, p.y, p.z, 0, 0, 0, r);
            ly.setColorAt(idx, lc);
          }
          const done = fill >= 1;
          // top: big = full colour cap; small = white cap + small colour square
          const yTop = p.y + (H - CAP_H) * s;
          if (done) put(t, 3 * i, p.x, yTop, p.z, (w - 0.05) * s, CAP_H * s, (ln - 0.05) * s, r);
          else put(t, 3 * i, p.x, p.y, p.z, 0, 0, 0, r);
          t.setColorAt(3 * i, big ? dc : COL.white);
          if (big || !done) put(t, 3 * i + 1, p.x, yTop, p.z, 0, 0, 0, r);
          else put(t, 3 * i + 1, p.x, yTop + 0.004 * s, p.z, w * 0.42 * s, CAP_H * s, w * 0.42 * s, r);
          t.setColorAt(3 * i + 1, dc);
          // wrap band (destination colour) round the middle layer
          if (done) put(t, 3 * i + 2, p.x, p.y + (BASE_H + (H - BASE_H) * 0.45) * s, p.z, (w - 0.035) * s, 0.12 * s, (ln - 0.035) * s, r);
          else put(t, 3 * i + 2, p.x, p.y, p.z, 0, 0, 0, r);
          t.setColorAt(3 * i + 2, COL.dest[p.d % COL.dest.length]);
          if (p.flag && p.y < 0.05 && s > 0.2) put(rg, ri++, p.x, 0.006, p.z, w + 0.3, 1, ln + 0.3, r);
        }
        b.count = n;
        ly.count = n * STRIDE;
        t.count = n * 3;
        rg.count = ri;
        for (const m of [b, ly, t, rg]) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        ly.boundingSphere = null; // recomputed on the next raycast (hover)
        ly.boundingBox = null;
      },
    }),
    [fp, max]
  );

  useImperativeHandle(ref, () => api, [api]);

  // Static usage: <PalletBatch items={[...]} />
  useLayoutEffect(() => {
    if (items) api.set(items);
  }, [items, api]);

  const colors = useMemo(() => ({ layer: new Float32Array(max * STRIDE * 3).fill(1), top: new Float32Array(max * 9).fill(1) }), [max]);

  const hover = hoverable
    ? {
        onPointerMove: (e) => {
          e.stopPropagation();
          const it = current.current[Math.floor(e.instanceId / STRIDE)];
          if (!it) return;
          const H = palletHeight(it.h);
          useStore.getState().setHover({ d: it.d, h: it.h, info: it.info, flag: it.flag, x: it.x, y: it.y + H + 0.2, z: it.z });
          document.body.style.cursor = "help";
        },
        onPointerOut: () => {
          useStore.getState().setHover(null);
          document.body.style.cursor = "";
        },
      }
    : {};

  return (
    <group>
      <instancedMesh ref={base} args={[unitBox, mats.base, max]} count={0} castShadow receiveShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={layers} args={[unitBox, mats.layer, max * STRIDE]} count={0} castShadow receiveShadow frustumCulled={false} {...(hoverable ? hover : { raycast: () => null })}>
        <instancedBufferAttribute attach="instanceColor" args={[colors.layer, 3]} />
      </instancedMesh>
      <instancedMesh ref={top} args={[unitBox, mats.top, max * 3]} count={0} frustumCulled={false} raycast={() => null}>
        <instancedBufferAttribute attach="instanceColor" args={[colors.top, 3]} />
      </instancedMesh>
      <instancedMesh ref={ring} args={[ringGeo, mats.ring, max]} count={0} frustumCulled={false} renderOrder={1} raycast={() => null} />
    </group>
  );
}
