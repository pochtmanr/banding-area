// One WebGL canvas for the Inventory dialog: shows the selected model on its own, framed to fit,
// slowly turning (not under reduced motion). Drag to turn it. Models are imported from the scene, never copied.
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { C } from "../theme.js";
import { PalletBatch, palletHeight } from "./Pallets.jsx";
import { Machine } from "./Machine.jsx";
import { Forklift } from "./Forklift.jsx";
import { FORK_Y, Truck } from "./Vehicles.jsx";
import { Conveyor } from "./Decant.jsx";
import { Closet } from "./Extras.jsx";
import { useReducedMotion } from "./util.js";

const FP = { w: 0.8, l: 1.2 };
const D = 1; // destination colour used for the sample pallets

const P3 = [{ x: 0, y: 0, z: 0, h: 3, d: D, flag: 0, s: 1 }];
const P4 = [{ x: 0, y: 0, z: 0, h: 4, d: D, flag: 0, s: 1 }];
const STACK = [
  { x: 0, y: 0, z: 0, h: 3, d: D, flag: 0, s: 1 },
  { x: 0, y: palletHeight(3), z: 0, h: 4, d: D, flag: 0, s: 1 },
];
const ON_YELLOW = [{ x: 0, y: FORK_Y, z: 0.6, h: 3, d: D, flag: 0, s: 1 }];
const ON_LONG = [
  { x: 0, y: FORK_Y, z: 0.62, h: 3, d: D, flag: 0, s: 1 },
  { x: 0, y: FORK_Y, z: 1.84, h: 3, d: D, flag: 0, s: 1 },
];
const CONVEYOR = { x: -0.3, w: 0.6, z: -1.5, d: 3 };

// Two straps round the banded stack (over the top and down both long sides).
function Straps() {
  const H = palletHeight(3) + palletHeight(4);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.6 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  return [-0.3, 0.3].map((z) => (
    <mesh key={z} material={mat} position={[0, H / 2 + 0.07, z]}>
      <boxGeometry args={[FP.w - 0.02, H - 0.14 + 0.012, 0.03]} />
    </mesh>
  ));
}

const MODELS = {
  p3: () => <PalletBatch fp={FP} max={2} items={P3} />,
  p4: () => <PalletBatch fp={FP} max={2} items={P4} />,
  stack: () => (
    <>
      <PalletBatch fp={FP} max={2} items={STACK} />
      <Straps />
    </>
  ),
  machine: () => <Machine x={0} z={0} />,
  forklift: () => <Forklift />,
  truck: () => (
    <>
      <Truck color={C.truck} forkLen={1.15} />
      <PalletBatch fp={FP} max={2} items={ON_YELLOW} />
    </>
  ),
  long: () => (
    <>
      <Truck color="#E07B24" forkLen={2.45} />
      <PalletBatch fp={FP} max={2} items={ON_LONG} />
    </>
  ),
  conveyor: () => <Conveyor cv={CONVEYOR} />,
  closet: () => <Closet />,
};

const VIEW_DIR = new THREE.Vector3(1, 0.62, 1.3).normalize();

// Centres the model on the origin (bottom on the floor), then frames the camera to fit it.
function Fit({ children }) {
  const inner = useRef();
  const { camera, size, controls, invalidate } = useThree();
  const [dims, setDims] = useState(null);

  useLayoutEffect(() => {
    const g = inner.current;
    if (!g) return;
    g.position.set(0, 0, 0);
    g.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(g);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    g.position.set(-c.x, -box.min.y, -c.z);
    setDims(box.getSize(new THREE.Vector3()));
  }, []);

  useLayoutEffect(() => {
    if (!dims || !size.width || !size.height) return;
    const r = Math.max(0.3, dims.length() / 2);
    const cy = dims.y / 2;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * (size.width / size.height));
    const dist = (r / Math.sin(Math.min(vf, hf))) * 0.98;
    camera.position.set(VIEW_DIR.x * dist, cy + VIEW_DIR.y * dist, VIEW_DIR.z * dist);
    camera.near = dist / 50;
    camera.far = dist * 20;
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(0, cy, 0);
      controls.minDistance = dist * 0.45;
      controls.maxDistance = dist * 2.2;
      controls.update();
    }
    invalidate();
  }, [dims, size.width, size.height, camera, controls, invalidate]);

  return <group ref={inner}>{children}</group>;
}

function Stage({ id, animate, onFail }) {
  const make = MODELS[id];
  return (
    <>
      <hemisphereLight args={["#ffffff", "#b8b3a8", 1.35]} />
      <directionalLight
        position={[3, 6, 4]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-camera-left={-3.5}
        shadow-camera-right={3.5}
        shadow-camera-top={3.5}
        shadow-camera-bottom={-3.5}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
        <circleGeometry args={[6, 48]} />
        <shadowMaterial transparent opacity={0.16} />
      </mesh>
      {make && (
        <ModelBoundary key={id} onFail={onFail}>
          <Fit>{make(animate)}</Fit>
        </ModelBoundary>
      )}
    </>
  );
}

// Inside the canvas, so one broken model never takes the canvas (and its WebGL context) down with it.
class ModelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.warn("Inventory preview failed:", err);
    this.props.onFail?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

export default function InventoryPreview({ id }) {
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const animate = !reduced;
  const [failed, setFailed] = useState(null);
  return (
    <>
      <Canvas
        className="inv-canvas"
        frameloop={!visible ? "never" : animate ? "always" : "demand"}
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        camera={{ fov: 32, position: [4, 3, 4], near: 0.05, far: 100 }}
      >
        <Stage id={id} animate={animate} onFail={() => setFailed(id)} />
        <OrbitControls
          makeDefault
          enablePan={false}
          enableDamping={animate}
          autoRotate={animate}
          autoRotateSpeed={1.4}
          minPolarAngle={0.15}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
      </Canvas>
      {failed === id && <div className="inv-preview-msg">This model can't be shown right now.</div>}
    </>
  );
}
