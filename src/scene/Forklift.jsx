// Walk-behind double stacker (pedestrian pallet stacker): no cab, no seat, no overhead guard. The operator walks
// behind it and steers with the tiller. Local +z = forward (forks). The carried pallet centre sits at local z = FORK_REACH.
// Pose is driven imperatively by Playback through the ref: { group, forks }.
import { useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { C } from "../theme.js";

export const FORK_REACH = 0.7;

export function Forklift({ ref }) {
  const group = useRef();
  const forks = useRef();
  useImperativeHandle(ref, () => ({ get group() { return group.current; }, get forks() { return forks.current; } }), []);

  const m = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.5, metalness: 0.15 }),
      dark: new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.6, metalness: 0.3 }),
      tape: new THREE.MeshStandardMaterial({ color: C.tape, roughness: 0.5 }),
      tyre: new THREE.MeshStandardMaterial({ color: "#16191C", roughness: 0.9 }),
      vest: new THREE.MeshStandardMaterial({ color: "#F07A1A", roughness: 0.75 }), // orange hi-vis vest
      reflect: new THREE.MeshStandardMaterial({ color: "#E6E8EA", roughness: 0.25, metalness: 0.6 }),
      jacket: new THREE.MeshStandardMaterial({ color: "#2E3A48", roughness: 0.85 }),
      beanie: new THREE.MeshStandardMaterial({ color: "#2E3338", roughness: 0.95 }), // winter hat
      trousers: new THREE.MeshStandardMaterial({ color: "#2E3A48", roughness: 0.9 }),
      skin: new THREE.MeshStandardMaterial({ color: "#6B4A35", roughness: 0.8 }),
    }),
    []
  );
  const wheel = useMemo(() => new THREE.CylinderGeometry(0.13, 0.13, 0.1, 16).rotateZ(Math.PI / 2), []);
  const load = useMemo(() => new THREE.CylinderGeometry(0.045, 0.045, 0.07, 12).rotateZ(Math.PI / 2), []);

  return (
    <group ref={group}>
      {/* power unit (battery + drive), compact, behind the mast */}
      <mesh material={m.body} position={[0, 0.6, -0.42]} castShadow>
        <boxGeometry args={[0.8, 1.0, 0.6]} />
      </mesh>
      <mesh material={m.dark} position={[0, 1.12, -0.42]} castShadow>
        <boxGeometry args={[0.7, 0.05, 0.5]} />
      </mesh>
      <mesh material={m.tape} position={[0, 0.6, -0.725]}>
        <boxGeometry args={[0.6, 0.08, 0.01]} />
      </mesh>
      {/* mast: two uprights + cross beams, tall enough to double stack */}
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} material={m.dark} position={[x, 1.05, -0.06]} castShadow>
          <boxGeometry args={[0.08, 2.1, 0.1]} />
        </mesh>
      ))}
      {[0.12, 2.05].map((y) => (
        <mesh key={y} material={m.dark} position={[0, y, -0.06]}>
          <boxGeometry args={[0.68, 0.07, 0.1]} />
        </mesh>
      ))}
      {/* straddle support arms under the forks, with load rollers at the tips */}
      {[-0.27, 0.27].map((x) => (
        <group key={`a${x}`}>
          <mesh material={m.dark} position={[x, 0.05, 0.5]} castShadow>
            <boxGeometry args={[0.1, 0.08, 1.1]} />
          </mesh>
          <mesh geometry={load} material={m.tyre} position={[x, 0.045, 1.0]} />
        </group>
      ))}
      {/* fork carriage + forks (raised/lowered by Playback) */}
      <group ref={forks} position={[0, 0.08, 0]}>
        <mesh material={m.dark} position={[0, 0.3, 0.02]}>
          <boxGeometry args={[0.66, 0.6, 0.05]} />
        </mesh>
        {[-0.2, 0.2].map((x) => (
          <mesh key={x} material={m.tape} position={[x, 0, 0.1 + 0.55]} castShadow>
            <boxGeometry args={[0.1, 0.04, 1.1]} />
          </mesh>
        ))}
      </group>
      {/* drive wheel + castors under the power unit */}
      <mesh geometry={wheel} material={m.tyre} position={[0, 0.13, -0.42]} />
      {[-0.32, 0.32].map((x) => (
        <mesh key={`c${x}`} geometry={load} material={m.tyre} position={[x, 0.045, -0.62]} />
      ))}
      {/* tiller arm, leaning back to the operator */}
      <mesh material={m.dark} position={[0, 0.98, -0.92]} rotation={[-0.75, 0, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.75, 10]} />
      </mesh>
      <mesh material={m.dark} position={[0, 1.24, -1.18]}>
        <boxGeometry args={[0.42, 0.07, 0.1]} />
      </mesh>
      {/* operator, on foot behind the tiller: orange hi-vis vest, winter hat */}
      <group position={[0, 0, -1.55]}>
        {[-0.1, 0.1].map((x) => (
          <mesh key={`l${x}`} material={m.trousers} position={[x, 0.42, 0]} castShadow>
            <boxGeometry args={[0.13, 0.84, 0.16]} />
          </mesh>
        ))}
        <mesh material={m.vest} position={[0, 1.15, 0]} castShadow>
          <boxGeometry args={[0.44, 0.62, 0.26]} />
        </mesh>
        {[1.02, 1.22].map((y) => (
          <mesh key={`s${y}`} material={m.reflect} position={[0, y, 0]}>
            <boxGeometry args={[0.452, 0.038, 0.272]} />
          </mesh>
        ))}
        {[-0.27, 0.27].map((x) => (
          <mesh key={`r${x}`} material={m.jacket} position={[x, 1.2, 0.18]} rotation={[-1.0, 0, 0]} castShadow>
            <boxGeometry args={[0.1, 0.5, 0.11]} />
          </mesh>
        ))}
        <mesh material={m.skin} position={[0, 1.62, 0]} castShadow>
          <sphereGeometry args={[0.13, 16, 12]} />
        </mesh>
        {/* beanie: crown, folded cuff, orange pom-pom */}
        <mesh material={m.beanie} position={[0, 1.66, 0]} scale={[1, 1.25, 1]} castShadow>
          <sphereGeometry args={[0.138, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={m.beanie} position={[0, 1.665, 0]}>
          <cylinderGeometry args={[0.142, 0.142, 0.06, 18]} />
        </mesh>
        <mesh material={m.vest} position={[0, 1.86, 0]}>
          <sphereGeometry args={[0.04, 12, 10]} />
        </mesh>
      </group>
    </group>
  );
}
