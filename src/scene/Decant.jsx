// Decant area (station 1): 13 places, ONE per destination, split over two facing lines (destinations alternate
// sides). Each place builds a 3-layer pallet, then a 4-layer, then a 3 again. The tote conveyor runs down the
// middle between the lines; decanters stand either side of it. Active places show a pallet in the destination
// colour; inactive ones are dimmed outlines. Each active place has a floor fill in its colour, matching its lines; click a place to pick that destination
// (its fill, lines and floor path go strong, the others fade).
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Text } from "@react-three/drei";
import { DEST_COLORS, useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import { C } from "../theme.js";
import { FONT, SLAB_H, TAPE_Y, footRect, rectSegs, stripGeometry, tapeMaterial } from "./util.js";

const CONV_H = 0.75; // roller bed height
const ROLLER_PITCH = 0.14;

export function Conveyor({ cv }) {
  const n = Math.max(1, Math.floor(cv.d / ROLLER_PITCH));
  const mats = useMemo(
    () => ({
      frame: new THREE.MeshStandardMaterial({ color: "#5A6168", roughness: 0.6, metalness: 0.3 }),
      roller: new THREE.MeshStandardMaterial({ color: "#B8BEC4", roughness: 0.35, metalness: 0.6 }),
      leg: new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.7 }),
    }),
    []
  );
  const rollerGeo = useMemo(() => new THREE.CylinderGeometry(0.03, 0.03, cv.w - 0.08, 10).rotateZ(Math.PI / 2), [cv.w]);
  useEffect(() => () => rollerGeo.dispose(), [rollerGeo]);
  const rollers = useMemo(() => {
    const m = new THREE.InstancedMesh(rollerGeo, mats.roller, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      o.position.set(cv.x + cv.w / 2, CONV_H, cv.z + (i + 0.5) * (cv.d / n));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.castShadow = true;
    return m;
  }, [cv, n, rollerGeo, mats.roller]);
  const legs = [];
  for (let z = cv.z + 0.3; z < cv.z + cv.d; z += 2.4) legs.push(z);
  const cx = cv.x + cv.w / 2;
  return (
    <group>
      {[cv.x + 0.03, cv.x + cv.w - 0.03].map((x) => (
        <mesh key={x} material={mats.frame} position={[x, CONV_H, cv.z + cv.d / 2]} castShadow>
          <boxGeometry args={[0.05, 0.12, cv.d]} />
        </mesh>
      ))}
      <primitive object={rollers} />
      {legs.map((z) => (
        <mesh key={z} material={mats.leg} position={[cx, CONV_H / 2, z]} castShadow>
          <boxGeometry args={[cv.w - 0.1, CONV_H - 0.06, 0.05]} />
        </mesh>
      ))}
      {/* a few totes on the belt */}
      {legs.slice(0, -1).map((z, i) => (
        <mesh key={`t${z}`} position={[cx, CONV_H + 0.15, z + 1.1]} castShadow>
          <boxGeometry args={[0.4, 0.26, 0.6]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#3F6E9E" : i % 3 === 1 ? "#4C6B4F" : "#5A6168"} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

export default function Decant({ layout, activeDests, destCodes, focus = null }) {
  const t = useT();
  const { decant } = layout;
  const setFocusDest = useStore((s) => s.setFocusDest);
  const active = (i) => i < activeDests;

  const mats = useMemo(() => ({ on: tapeMaterial(C.tape), off: tapeMaterial(C.wall) }), []);

  const geos = useMemo(() => {
    const on = [...rectSegs(decant.x, decant.z, decant.x + decant.w, decant.z + decant.d)];
    const off = [];
    for (const p of decant.positions) (p.dest < activeDests ? on : off).push(...footRect(p));
    return { on: stripGeometry(on), off: stripGeometry(off, 0.04) };
  }, [decant, activeDests]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);


  return (
    <group>
      <mesh position={[decant.x + decant.w / 2, SLAB_H / 2, decant.z + decant.d / 2]} receiveShadow>
        <boxGeometry args={[decant.w, SLAB_H, decant.d]} />
        <meshStandardMaterial color={C.slab} roughness={1} />
      </mesh>
      <mesh geometry={geos.on} material={mats.on} renderOrder={2} />
      <mesh geometry={geos.off} material={mats.off} renderOrder={2} />
      <Conveyor cv={decant.conveyor} />
      {/* the pallets being built on the places are drawn by Playback, synced to the run */}
      <Text font={FONT} position={[decant.positions[1].x, TAPE_Y, decant.z - 0.1]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.24} anchorX="center" anchorY="bottom" color={C.graphite}>{t("scene.decant.lineB")}</Text>
      <Text font={FONT} position={[decant.positions[0].x, TAPE_Y, decant.z - 0.1]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.24} anchorX="center" anchorY="bottom" color={C.graphite}>{t("scene.decant.lineA")}</Text>
      {decant.positions.map((p) => {
        const on = active(p.dest);
        const picked = focus === p.dest;
        return (
          <group key={p.dest}>
            {on && (
              <mesh
                position={[p.x, TAPE_Y + 0.001, p.z]}
                rotation={[-Math.PI / 2, 0, 0]}
                onClick={(e) => {
                  e.stopPropagation();
                  setFocusDest(p.dest);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => (document.body.style.cursor = "")}
              >
                <planeGeometry args={[p.w + 0.3, p.l + 0.3]} />
                <meshBasicMaterial color={DEST_COLORS[p.dest]} transparent opacity={picked ? 0.55 : focus == null ? 0.25 : 0.08} depthWrite={false} />
              </mesh>
            )}
            <Text
              font={FONT}
              position={[p.x, TAPE_Y, p.z + p.l / 2 + 0.1]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={picked ? 0.26 : 0.19}
              anchorX="center"
              anchorY="top"
              color={on ? DEST_COLORS[p.dest] : C.muted}
              fillOpacity={on ? 1 : 0.55}
            >
              {t("scene.decant.place", {
                code: destCodes[p.dest] ?? `D${String(p.dest + 1).padStart(2, "0")}`,
                line: p.line,
                slot: p.slot + 1,
              })}
            </Text>
          </group>
        );
      })}
      <Text
        font={FONT}
        position={[decant.x - 0.3, TAPE_Y, decant.z + 0.3]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        fontSize={0.34}
        anchorX="right"
        anchorY="bottom"
        color={C.graphite}
      >
        {t("scene.decant.banner", { active: activeDests })}
      </Text>
    </group>
  );
}
