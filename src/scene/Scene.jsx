// 3D model of the banding area. No props: reads the zustand store + derived model itself.
import { useMemo } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { useModel, useStore } from "../state/store.js";
import { C } from "../theme.js";
import Rooms from "./Rooms.jsx";
import Decant from "./Decant.jsx";
import Zones from "./Zones.jsx";
import Flows from "./Flows.jsx";
import Machines from "./Machine.jsx";
import Dimensions from "./Dimensions.jsx";
import Playback from "./Playback.jsx";
import Extras from "./Extras.jsx";
import Ready from "./Ready.jsx";
import DestPaths from "./DestPaths.jsx";
import HoverTip from "./HoverTip.jsx";
import { useOwners } from "../state/owners.js";
import CameraRig from "./CameraRig.jsx";
import { sceneBox } from "./util.js";
import Capture from "./Capture.jsx";

function Lights({ box }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const R = Math.max(box.maxX - box.minX, box.maxZ - box.minZ) / 2 + 3;
  return (
    <>
      <hemisphereLight args={["#ffffff", "#b8b3a8", 1.35]} />
      <directionalLight
        position={[cx + R * 0.35, 30, cz + R * 0.55]}
        intensity={1.7}
        target={target}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      >
        <orthographicCamera key={R} attach="shadow-camera" args={[-R, R, R, -R, 1, 90]} />
      </directionalLight>
      <primitive object={target} position={[cx, 0, cz]} />
    </>
  );
}

// Transparent ground that only shows shadows (the scene background is the concrete page colour).
function Ground({ box }) {
  const w = box.maxX - box.minX + 40;
  const d = box.maxZ - box.minZ + 40;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <shadowMaterial transparent opacity={0.14} />
    </mesh>
  );
}

export default function Scene() {
  const model = useModel();
  const { layout, playback, ops } = model;
  const view = useStore((s) => s.view);
  const destCodes = useStore((s) => s.destCodes);
  const focus = useStore((s) => s.focusDest);
  const owners = useOwners(layout, ops.activeDests, playback);
  const showDestPaths = useStore((s) => s.showDestPaths);
  const setFocusDest = useStore((s) => s.setFocusDest);
  const extraMachines = Math.max(0, (ops.machines || 1) - layout.machines.length);
  const box = useMemo(() => sceneBox(layout, extraMachines), [layout, extraMachines]);

  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      camera={{ fov: 35, near: 0.1, far: 800, position: [8, 30, 40] }}
      style={{ position: "absolute", inset: 0, touchAction: "none" }}
      onPointerMissed={() => focus != null && setFocusDest(focus)}
    >
      <color attach="background" args={[C.concrete]} />
      <Lights box={box} />
      <Ground box={box} />
      <Zones layout={layout} />
      <Rooms layout={layout} owners={owners} destCodes={destCodes} focus={focus} />
      <DestPaths layout={layout} activeDests={ops.activeDests} owners={owners} focus={focus} visible={showDestPaths} />
      <Flows layout={layout} />
      <Decant layout={layout} activeDests={ops.activeDests} destCodes={destCodes} focus={focus} />
      <Machines layout={layout} machines={ops.machines} />
      <Dimensions layout={layout} view={view} />
      <Playback layout={layout} playback={playback} />
      <Extras layout={layout} />
      <HoverTip />
      <CameraRig box={box} view={view} />
      <Capture box={box} />
      <Ready />
    </Canvas>
  );
}
