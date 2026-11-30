// Shared helpers for the 3D scene: flat "tape" strip geometry, easing, framing maths, reduced motion.
import * as THREE from "three";
import { useEffect, useState } from "react";
import fontUrl from "@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff";
import { C } from "../theme.js";

// Locally bundled font for drei <Text> (troika). Never hits the network.
export const FONT = fontUrl;

export const SLAB_H = 0.03; // room floor slab thickness
export const TAPE_Y = SLAB_H + 0.004; // tape sits just above the slab
export const TAPE_W = 0.05; // 5 cm safety tape

// Segments are [x1, z1, x2, z2]. Each becomes a flat quad of `width`, extended by half the width at both
// ends so rectangle corners close cleanly. Returns one merged BufferGeometry (one draw call).
export function stripGeometry(segs, width = TAPE_W, y = TAPE_Y) {
  const hw = width / 2;
  const pos = [];
  for (const [x1, z1, x2, z2] of segs) {
    let dx = x2 - x1;
    let dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    dx /= len;
    dz /= len;
    const ax = x1 - dx * hw, az = z1 - dz * hw, bx = x2 + dx * hw, bz = z2 + dz * hw;
    const nx = -dz * hw, nz = dx * hw;
    pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz);
    pos.push(ax + nx, y, az + nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  g.computeBoundingSphere();
  return g;
}

// Rectangle outline (axis aligned), inset by `inset` so the tape sits inside the footprint.
export function rectSegs(x0, z0, x1, z1, inset = TAPE_W / 2) {
  const a = Math.min(x0, x1) + inset, b = Math.max(x0, x1) - inset;
  const c = Math.min(z0, z1) + inset, d = Math.max(z0, z1) - inset;
  return [
    [a, c, b, c],
    [b, c, b, d],
    [b, d, a, d],
    [a, d, a, c],
  ];
}

export function footRect(item, inset) {
  return rectSegs(item.x - item.w / 2, item.z - item.l / 2, item.x + item.w / 2, item.z + item.l / 2, inset);
}

export function dashed(segs, dash = 0.3, gap = 0.2) {
  const out = [];
  for (const [x1, z1, x2, z2] of segs) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    for (let s = 0; s < len; s += dash + gap) {
      const e = Math.min(len, s + dash);
      out.push([x1 + ux * s, z1 + uz * s, x1 + ux * e, z1 + uz * e]);
    }
  }
  return out;
}

export function tapeMaterial(color = C.tape, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: opacity < 1,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: opacity >= 1,
  });
}

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const ease = (t) => {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
};
export const seg = (f, a, b) => ease((f - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;

// Point at fraction t (0..1) along a polyline of {x, z} points.
export function polyAt(pts, t) {
  let total = 0;
  const lens = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    lens.push(l);
    total += l;
  }
  if (total < 1e-6) return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z };
  let d = t * total;
  for (let i = 1; i < pts.length; i++) {
    if (d <= lens[i - 1] || i === pts.length - 1) {
      const u = lens[i - 1] > 0 ? Math.min(1, d / lens[i - 1]) : 1;
      return { x: lerp(pts[i - 1].x, pts[i].x, u), z: lerp(pts[i - 1].z, pts[i].z, u) };
    }
    d -= lens[i - 1];
  }
  return pts[pts.length - 1];
}

export function useReducedMotion() {
  const q = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(q).matches);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

// Extent of everything we draw (layout bounds + dimension lines/labels in front + depth dims on the right).
export function sceneBox(layout, extraMachines = 0) {
  const b = layout.bounds;
  return {
    minX: b.minX - 0.4,
    maxX: b.maxX + 1.6,
    minZ: b.minZ - 0.4 - (extraMachines > 0 ? 3.0 : 0),
    maxZ: b.maxZ + 0.6,
  };
}

// Exact perspective fit: distance along the spherical direction (phi, theta) so the whole box
// (0..yMax high) is inside the frustum.
export function fitDistance(box, phi, theta, fovDeg, aspect, yMax = 2.2, fracW = 1, fracH = 1) {
  const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2;
  const dir = new THREE.Vector3(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta));
  const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  const tv0 = Math.tan(((fovDeg / 2) * Math.PI) / 180);
  const th = tv0 * aspect * fracW;
  const tv = tv0 * fracH;
  const p = new THREE.Vector3();
  let dist = 0;
  for (const x of [box.minX, box.maxX])
    for (const z of [box.minZ, box.maxZ])
      for (const y of [0, yMax]) {
        p.set(x - cx, y, z - cz);
        const px = p.dot(right), py = p.dot(up), pz = p.dot(dir);
        dist = Math.max(dist, pz + Math.abs(px) / th, pz + Math.abs(py) / tv);
      }
  return { dist: dist * 1.04, center: new THREE.Vector3(cx, 0, cz) };
}

// Things that must look different in the print capture (e.g. dimension lines at full opacity).
export const captureHooks = new Set();

// Screen area covered by the UI overlay, in CSS px. The integrator can set
// --scene-inset-top/right/bottom/left on .stage (or :root); otherwise a heuristic matching the shell layout.
export function readInsets(el, w, h) {
  const cs = el ? getComputedStyle(el) : null;
  const v = (n) => {
    const raw = cs ? cs.getPropertyValue(`--scene-inset-${n}`).trim() : "";
    if (!raw) return null;
    const num = parseFloat(raw);
    if (!Number.isFinite(num)) return null;
    return raw.endsWith("%") ? (num / 100) * (n === "left" || n === "right" ? w : h) : num;
  };
  const css = { top: v("top"), right: v("right"), bottom: v("bottom"), left: v("left") };
  let def;
  if (w >= 1024) def = { top: 80, right: 0, bottom: 90, left: Math.min(420, w * 0.3) };
  else if (w < 768) def = { top: 80, right: 0, bottom: h * 0.4, left: 0 };
  else def = { top: 80, right: 0, bottom: 110, left: 0 };
  const out = {};
  for (const k of Object.keys(def)) out[k] = css[k] ?? def[k];
  // never let the free area collapse
  if (w - out.left - out.right < w * 0.4) out.left = out.right = 0;
  if (h - out.top - out.bottom < h * 0.35) out.top = out.bottom = 0;
  return out;
}
