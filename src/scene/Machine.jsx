// Banding (strapping) machines: small, rounded, red mobile units on castors that drive into the 1.1 m gap
// between the lines. The area takes at most 3 (MACHINE_MAX): A in Room 1, B in Room 2, C the peak machine.
// In use = the first `machines` of [A, B, C]. Not in use: B stays at its spot, dimmed ("standby");
// C waits in the bay outside Room 1's wall.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBox, Text } from "@react-three/drei";
import { MACHINE_MAX } from "../layout/compute.js";
import { useT } from "../i18n/index.js";
import { C } from "../theme.js";
import { FONT, TAPE_Y } from "./util.js";

function useMats(dim) {
  const mats = useMemo(() => {
    const o = dim ? { transparent: true, opacity: 0.45, depthWrite: false } : {};
    return {
      body: new THREE.MeshStandardMaterial({ color: C.machine, roughness: 0.45, metalness: 0.1, ...o }),
      dark: new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.6, metalness: 0.2, ...o }),
      panel: new THREE.MeshStandardMaterial({ color: C.paper, roughness: 0.8, ...o }),
    };
  }, [dim]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

const castor = new THREE.SphereGeometry(0.05, 12, 8);

// `ghost` (older name) and `dim` both draw the translucent, not-in-use look.
export function Machine({ x = 0, z = 0, label, ghost = false, dim = ghost, labelSize = 0.16 }) {
  const m = useMats(dim);
  const shadow = !dim;
  return (
    <group position={[x, 0, z]}>
      <RoundedBox args={[0.5, 0.7, 0.62]} radius={0.12} smoothness={4} position={[0, 0.45, 0]} material={m.body} castShadow={shadow} receiveShadow />
      {/* strap head on top */}
      <RoundedBox args={[0.34, 0.12, 0.4]} radius={0.05} smoothness={3} position={[0, 0.86, 0]} material={m.dark} castShadow={shadow} />
      <mesh material={m.panel} position={[0, 0.6, 0.315]}>
        <boxGeometry args={[0.22, 0.14, 0.01]} />
      </mesh>
      {/* handle */}
      <mesh material={m.dark} position={[0, 0.95, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.018, 8, 16, Math.PI]} />
      </mesh>
      {[[-0.18, -0.22], [0.18, -0.22], [-0.18, 0.22], [0.18, 0.22]].map(([cx, cz]) => (
        <mesh key={`${cx}${cz}`} geometry={castor} material={m.dark} position={[cx, 0.05, cz]} />
      ))}
      {label && (
        <Text
          font={FONT}
          position={[0, TAPE_Y, 0.48]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={labelSize}
          anchorX="center"
          anchorY="top"
          color={dim ? C.muted : C.machine}
        >
          {label}
        </Text>
      )}
    </group>
  );
}

// A, B, C from the layout; `machines` (ops.machines) says how many are in use. Above the 3 that fit today, the
// extra machines are drawn see-through behind the back wall as "proposed".
export default function Machines({ layout, machines = 2 }) {
  const t = useT();
  const total = Math.max(1, Math.round(machines) || 1);
  const n = Math.min(MACHINE_MAX, total);
  const extra = total - n;
  const { bay } = layout;
  const startX = layout.rooms[0].x + 0.5;
  const zExtra = -layout.dims.depth - 1.0;
  return (
    <group>
      {layout.machines.map((mc, i) => {
        const inUse = i < n;
        if (inUse) return <Machine key={mc.id} x={mc.x} z={mc.z} label={t("scene.machine.bander", { id: mc.id })} />;
        if (mc.park) return <Machine key={mc.id} x={mc.park.x} z={mc.park.z} label={t("scene.machine.spare", { id: mc.id })} labelSize={0.14} />;
        return <Machine key={mc.id} x={mc.x} z={mc.z} label={t("scene.machine.standby", { id: mc.id })} dim />;
      })}
      {Array.from({ length: extra }, (_, i) => (
        <Machine key={`x${i}`} x={startX + i * 0.9} z={zExtra} ghost />
      ))}
      {extra > 0 && (
        <Text font={FONT} position={[startX - 0.3, TAPE_Y, zExtra - 0.5]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.3} anchorX="left" anchorY="bottom" color="#8A6A00">
          {t("scene.machine.proposedExtra", { n: extra, max: MACHINE_MAX })}
        </Text>
      )}
      {bay && <BayLabel bay={bay} t={t} />}
    </group>
  );
}

// Floor label in the bay, between the closet and the parked machine, reading along the wall.
function BayLabel({ bay, t }) {
  // free stretch between the two, whichever is in front
  const cl = [bay.closet.z - bay.closet.l / 2, bay.closet.z + bay.closet.l / 2];
  const mc = [bay.spareSpot.z - 0.31, bay.spareSpot.z + 0.31];
  const [z0, z1] = cl[0] > mc[1] ? [mc[1], cl[0]] : [cl[1], mc[0]];
  return (
    <Text
      font={FONT}
      position={[bay.x + bay.w / 2, TAPE_Y, (z0 + z1) / 2]}
      rotation={[-Math.PI / 2, 0, Math.PI / 2]}
      fontSize={0.15}
      maxWidth={Math.max(0.8, z1 - z0 - 0.2)}
      textAlign="center"
      anchorX="center"
      anchorY="middle"
      lineHeight={1.1}
      color={C.muted}
    >
      {bay.labelKey ? t(`layout.${bay.labelKey}`) : ""}
    </Text>
  );
}
