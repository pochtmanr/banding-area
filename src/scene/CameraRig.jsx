// Camera framing for the two views. "orbit": 3/4 perspective, damped OrbitControls, never under the floor.
// "top": straight-down plan, rotation locked (pan + zoom only). Re-frames (animated along a spherical path,
// or snapped under reduced motion) when the view, the layout bounds or the screen orientation change.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { fitDistance, readInsets, useReducedMotion } from "./util.js";
import { useStore } from "../state/store.js";

const TOP_PHI = 1e-4;

function goalFor(box, view, aspect, fov, frac) {
  const portrait = aspect * frac.w / frac.h < 0.9;
  const phi = view === "top" ? TOP_PHI : portrait ? 0.78 : 0.82;
  const theta = view === "top" ? 0 : portrait ? 0.62 : 0.32;
  const { dist, center } = fitDistance(box, phi, theta, fov, aspect, view === "top" ? 0.5 : 2.2, frac.w, frac.h);
  return { target: center, sph: new THREE.Spherical(dist, phi, theta) };
}

export default function CameraRig({ box, view }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const controls = useRef();
  const reduced = useReducedMotion();
  const anim = useRef(null);
  const first = useRef(true);
  const aspect = size.width / Math.max(1, size.height);
  // Minimising the side panel / compacting the KPIs changes the free screen area (CSS insets on .stage).
  const panelCollapsed = useStore((s) => s.panelCollapsed);
  const kpiCompact = useStore((s) => s.kpiCompact);

  // Keep the model centred in the part of the screen not covered by the UI overlay.
  // Read one frame later: the DOM root (which sets the data attributes the CSS insets key on) may commit after this one.
  const readNow = () => readInsets(gl.domElement.closest(".stage") || gl.domElement.parentElement, Math.max(1, size.width), Math.max(1, size.height));
  const [ins, setIns] = useState(readNow);
  useLayoutEffect(() => {
    setIns(readNow());
    const id = requestAnimationFrame(() => setIns(readNow()));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, size.width, size.height, panelCollapsed, kpiCompact]);
  const frac = useMemo(() => {
    const w = Math.max(1, size.width), h = Math.max(1, size.height);
    return { w: (w - ins.left - ins.right) / w, h: (h - ins.top - ins.bottom) / h };
  }, [ins, size.width, size.height]);
  useLayoutEffect(() => {
    const w = Math.max(1, size.width), h = Math.max(1, size.height);
    camera.setViewOffset(w, h, -(ins.left - ins.right) / 2, -(ins.top - ins.bottom) / 2, w, h);
    camera.updateProjectionMatrix();
    return () => {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
  }, [camera, ins, size.width, size.height]);

  const portrait = (aspect * frac.w) / frac.h < 0.9;
  const key = `${view}|${box.minX.toFixed(2)}|${box.maxX.toFixed(2)}|${box.minZ.toFixed(2)}|${box.maxZ.toFixed(2)}|${portrait}|${frac.w.toFixed(2)}|${frac.h.toFixed(2)}`;

  const latest = useRef({});
  latest.current = { box, view, aspect, frac };

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const { box: b, view: v, aspect: a, frac: fr } = latest.current;
    const goal = goalFor(b, v, a, camera.fov, fr);
    c.maxDistance = goal.sph.radius * 2.5;
    if (reduced || first.current) {
      first.current = false;
      c.target.copy(goal.target);
      camera.position.copy(goal.target).add(new THREE.Vector3().setFromSpherical(goal.sph));
      camera.lookAt(goal.target);
      c.update();
      anim.current = null;
    } else {
      const off = camera.position.clone().sub(c.target);
      anim.current = {
        t: 0,
        fromT: c.target.clone(),
        fromS: new THREE.Spherical().setFromVector3(off),
        goal,
      };
    }
  }, [key, camera, reduced]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => {
      anim.current = null;
    };
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, []);

  const tmp = useMemo(() => ({ s: new THREE.Spherical(), v: new THREE.Vector3() }), []);
  useFrame((_, dt) => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    a.t = Math.min(1, a.t + dt / 1.1);
    const e = a.t < 0.5 ? 4 * a.t * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 3) / 2;
    let dTheta = a.goal.sph.theta - a.fromS.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    tmp.s.set(
      a.fromS.radius + (a.goal.sph.radius - a.fromS.radius) * e,
      a.fromS.phi + (a.goal.sph.phi - a.fromS.phi) * e,
      a.fromS.theta + dTheta * e
    );
    c.target.lerpVectors(a.fromT, a.goal.target, e);
    camera.position.copy(c.target).add(tmp.v.setFromSpherical(tmp.s));
    camera.lookAt(c.target);
    if (a.t >= 1) anim.current = null;
  });

  const top = view === "top";
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enableRotate={!top}
      screenSpacePanning={false}
      minDistance={2}
      maxPolarAngle={Math.PI / 2 - 0.12}
      mouseButtons={top ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      touches={top ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
    />
  );
}
