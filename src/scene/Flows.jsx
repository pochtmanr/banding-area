// Pallet movement directions: forklift routes drawn on the floor as steel-blue ribbons with chevrons
// along the way and an arrowhead at the end, each with a numbered label at its start.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Text } from "@react-three/drei";
import { C } from "../theme.js";
import { FONT, TAPE_Y, stripGeometry, tapeMaterial } from "./util.js";

const Y = TAPE_Y + 0.003; // just above the tape so crossings stay readable
const RIBBON = 0.09;
const CHEVRON_EVERY = 1.4;

// Flat triangles (x/z), merged into one geometry.
function triGeometry(tris) {
  const pos = [];
  for (const t of tris) for (const [x, z] of t) pos.push(x, Y + 0.001, z);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function arrowHead(x, z, ux, uz, len = 0.55, half = 0.32) {
  const nx = -uz, nz = ux;
  return [
    [x + ux * len * 0.35, z + uz * len * 0.35],
    [x - ux * len * 0.65 + nx * half, z - uz * len * 0.65 + nz * half],
    [x - ux * len * 0.65 - nx * half, z - uz * len * 0.65 - nz * half],
  ];
}

function chevron(x, z, ux, uz, s = 0.17) {
  const nx = -uz, nz = ux;
  // a thin open "V" made of two triangles
  const tip = [x + ux * s, z + uz * s];
  const l = [x - ux * s + nx * s * 1.4, z - uz * s + nz * s * 1.4];
  const r = [x - ux * s - nx * s * 1.4, z - uz * s - nz * s * 1.4];
  const back = [x - ux * s * 0.2, z - uz * s * 0.2];
  return [
    [tip, l, back],
    [tip, back, r],
  ];
}

export default function Flows({ layout }) {
  const { flows } = layout;
  const mat = useMemo(() => tapeMaterial(C.steel, 0.9), []);
  const triMat = useMemo(() => {
    const m = tapeMaterial(C.steel);
    m.side = THREE.DoubleSide;
    return m;
  }, []);

  const geos = useMemo(() => {
    const segs = [];
    const tris = [];
    for (const f of flows) {
      const pts = f.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const last = i === pts.length - 2;
        // stop the ribbon short of the arrowhead on the final segment
        const end = last ? len - 0.4 : len;
        if (f.dashed) for (let s = 0; s < end; s += 0.55) segs.push([x1 + ux * s, z1 + uz * s, x1 + ux * Math.min(end, s + 0.3), z1 + uz * Math.min(end, s + 0.3)]);
        else segs.push([x1, z1, x1 + ux * end, z1 + uz * end]);
        for (let s = CHEVRON_EVERY * 0.6; s < end - 0.5; s += CHEVRON_EVERY) tris.push(...chevron(x1 + ux * s, z1 + uz * s, ux, uz));
        if (last) tris.push(arrowHead(x2, z2, ux, uz));
      }
    }
    return { ribbon: stripGeometry(segs, RIBBON, Y), tris: triGeometry(tris) };
  }, [flows]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);

  // One label per numbered step, at the start of the first route with that number.
  const labels = useMemo(() => {
    const seen = new Map();
    for (const f of flows) {
      if (!seen.has(f.n)) seen.set(f.n, f);
    }
    return [...seen.values()];
  }, [flows]);

  return (
    <group>
      <mesh geometry={geos.ribbon} material={mat} renderOrder={3} />
      <mesh geometry={geos.tris} material={triMat} renderOrder={3} />
      {labels.map((f) => {
        const [x1, z1] = f.pts[0];
        const [x2, z2] = f.pts[1];
        // put the label beside the first leg's midpoint
        const mx = (x1 + x2) / 2 + (x1 === x2 ? 0.25 : 0);
        const mz = (z1 + z2) / 2 + (z1 === z2 ? -0.25 : 0);
        return (
          <group key={f.n} position={[mx, Y + 0.002, mz]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh position={[0.22, 0, -0.001]}>
              <circleGeometry args={[0.2, 24]} />
              <meshBasicMaterial color={C.steel} />
            </mesh>
            <Text font={FONT} position={[0.22, 0.01, 0]} fontSize={0.26} anchorX="center" anchorY="middle" color="#ffffff">
              {String(f.n)}
            </Text>
          </group>
        );
      })}
    </group>
  );
}
