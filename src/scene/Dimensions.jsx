// Dimension overlay: room widths along the front, depth + aisle on the right, and the Room 1 spacing rule
// (0.45 m machine tongue margin, 1.1 m machine gap). Full strength in "top" view, softened in orbit.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { C } from "../theme.js";
import { useLocale, useT } from "../i18n/index.js";
import { FONT, TAPE_Y, captureHooks, stripGeometry } from "./util.js";

const TICK = 0.16;
const LINE_W = 0.025;
const fmt = (m) => `${m.toFixed(2)} m`;

// Horizontal (along x) dimension at depth z, or vertical (along z) at x.
function dimX(x1, x2, z, out) {
  out.push([x1, z, x2, z], [x1, z - TICK, x1, z + TICK], [x2, z - TICK, x2, z + TICK]);
}
function dimZ(z1, z2, x, out) {
  out.push([x, z1, x, z2], [x - TICK, z1, x + TICK, z1], [x - TICK, z2, x + TICK, z2]);
}

export default function Dimensions({ layout, view }) {
  const t = useT();
  const locale = useLocale();
  const { rooms, dims, band, fp } = layout;

  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: C.graphite, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    []
  );

  const { geo, labels } = useMemo(() => {
    const segs = [];
    const labels = [];
    const zW = dims.aisle + 0.45;
    for (const r of rooms) {
      dimX(r.x, r.x + r.w, zW, segs);
      labels.push({ key: `w${r.id}`, text: t("scene.dim.metres", { m: fmt(r.w) }), pos: [r.x + r.w / 2, zW - 0.08], size: 0.26, ax: "center", ay: "bottom", strong: true });
    }
    // depth + aisle on the right of the last room
    const last = rooms[rooms.length - 1];
    const xD = Math.max(last.x + last.w, layout.outbound.x + layout.outbound.w) + 0.55;
    dimZ(-dims.depth, 0, xD, segs);
    dimZ(0, dims.aisle, xD, segs);
    labels.push({ key: "depth", text: t("scene.dim.depth", { m: fmt(dims.depth) }), pos: [xD + 0.12, -dims.depth / 2], size: 0.22, ax: "center", ay: "top", rot: Math.PI / 2 });
    if (layout.lineDepth < dims.depth) {
      const xL = xD - 0.3;
      dimZ(-layout.lineDepth, 0, xL, segs);
      labels.push({ key: "lines", text: t("scene.dim.pallets", { m: fmt(layout.lineDepth) }), pos: [xL - 0.12, -layout.lineDepth / 2], size: 0.18, ax: "center", ay: "bottom", rot: Math.PI / 2 });
    }
    labels.push({ key: "aisle", text: t("scene.dim.aisle", { m: fmt(dims.aisle) }), pos: [xD + 0.12, dims.aisle / 2], size: 0.2, ax: "center", ay: "top", rot: Math.PI / 2 });

    // Room 1 spacing rule, drawn in the machine gap behind the front row of banding spots.
    const r1 = rooms[0];
    const front = band.r1.spots.filter((s) => s.row === 0).sort((a, b) => a.col - b.col);
    if (front.length) {
      // just behind the 4-deep lines, in the back passage
      const zR = -band.r1.rows * fp.l - 0.35;
      dimX(r1.x, r1.x + dims.tongue, zR, segs);
      labels.push({ key: "tongue", text: t("scene.dim.tongue", { m: fmt(dims.tongue) }), pos: [r1.x + 0.06, zR - 0.1], size: 0.15, ax: "left", ay: "bottom" });
      if (front.length > 1) {
        const a = front[0].x + fp.w / 2, b = front[1].x - fp.w / 2;
        dimX(a, b, zR, segs);
        labels.push({ key: "gap", text: t("scene.dim.machineGap", { m: fmt(dims.machineGap) }), pos: [(a + b) / 2, zR - 0.1], size: 0.15, ax: "center", ay: "bottom" });
      }
    }
    return { geo: stripGeometry(segs, LINE_W, TAPE_Y + 0.002), labels };
  }, [rooms, dims, band, fp, layout.lineDepth, layout.outbound, locale, t]);

  useEffect(() => () => geo.dispose(), [geo]);

  // Print capture renders dimensions at full strength.
  useEffect(() => {
    const hook = {
      before() {
        hook.prev = material.opacity;
        material.opacity = 1;
      },
      after() {
        material.opacity = hook.prev;
      },
    };
    captureHooks.add(hook);
    return () => captureHooks.delete(hook);
  }, [material]);

  const target = view === "top" ? 1 : 0.6;
  useFrame((_, dt) => {
    material.opacity += (target - material.opacity) * Math.min(1, dt * 6);
  });

  return (
    <group>
      <mesh geometry={geo} material={material} renderOrder={3} />
      {labels.map((l) => (
        <Text
          key={l.key}
          font={FONT}
          position={[l.pos[0], TAPE_Y + 0.003, l.pos[1]]}
          rotation={[-Math.PI / 2, 0, l.rot || 0]}
          fontSize={l.size}
          anchorX={l.ax}
          anchorY={l.ay}
          color={l.strong ? C.graphite : C.muted}
          fillOpacity={view === "top" || l.strong ? 1 : 0.8}
        >
          {l.text}
        </Text>
      ))}
    </group>
  );
}
