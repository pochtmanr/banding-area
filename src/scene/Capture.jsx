// Registers store.capture(): a top-down orthographic image of the plan for the print report.
//
//   capture({ width, height, background, sync })
//     -> Promise<{ url, mPerPx, box, width, height }>   (default: PNG via toBlob, url is an object URL)
//     -> { url, mPerPx, box, width, height }            (sync: true, url is a data URL; for the browser-menu print path)
//     -> null / Promise<null>                           when nothing could be rendered
//
// `mPerPx` = metres per image pixel (same in x and z), `box` = world extent shown {minX, maxX, minZ, maxZ}.
// The caller owns the object URL and must revoke it (URL.revokeObjectURL) when done.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStore } from "../state/store.js";
import { captureHooks } from "./util.js";

const PAD = 1.03; // 3% breathing room around the drawn extent

// Largest size the GPU can render to, keeping the aspect ratio.
function clampSize(gl, W, H) {
  const ctx = gl.getContext();
  let max = gl.capabilities?.maxTextureSize || 4096;
  try {
    const rb = ctx.getParameter(ctx.MAX_RENDERBUFFER_SIZE);
    const vp = ctx.getParameter(ctx.MAX_VIEWPORT_DIMS);
    if (rb) max = Math.min(max, rb);
    if (vp) max = Math.min(max, vp[0], vp[1]);
  } catch {
    /* keep the texture limit */
  }
  max = Math.min(max, 8192);
  const s = Math.min(1, max / W, max / H);
  return [Math.max(1, Math.floor(W * s)), Math.max(1, Math.floor(H * s))];
}

function frame(b, W, H) {
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const aspect = W / H;
  let hw = ((b.maxX - b.minX) / 2) * PAD;
  let hh = ((b.maxZ - b.minZ) / 2) * PAD;
  if (hw / hh > aspect) hh = hw / aspect;
  else hw = hh * aspect;
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 200);
  cam.position.set(cx, 80, cz);
  cam.up.set(0, 0, -1);
  cam.lookAt(cx, 0, cz);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return { cam, box: { minX: cx - hw, maxX: cx + hw, minZ: cz - hh, maxZ: cz + hh }, mPerPx: (2 * hw) / W };
}

export default function Capture({ box }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const boxRef = useRef(box);
  boxRef.current = box;

  useEffect(() => {
    // Renders once at W x H and copies the pixels into a 2D canvas we own (so restoring the renderer
    // afterwards cannot clear them). Returns null when the GPU refuses the size.
    const renderAt = (W, H, background) => {
      const { cam, box: shown, mPerPx } = frame(boxRef.current, W, H);
      const prevSize = gl.getSize(new THREE.Vector2());
      const prevDpr = gl.getPixelRatio();
      const prevBg = scene.background;
      captureHooks.forEach((h) => h.before?.());
      try {
        if (background) scene.background = new THREE.Color(background);
        gl.setPixelRatio(1);
        gl.setSize(W, H, false);
        gl.render(scene, cam);
        const src = gl.domElement;
        if (src.width !== W || src.height !== H) return null;
        const out = document.createElement("canvas");
        out.width = W;
        out.height = H;
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(src, 0, 0, W, H, 0, 0, W, H);
        return { canvas: out, mPerPx, box: shown, width: W, height: H };
      } catch {
        return null;
      } finally {
        scene.background = prevBg;
        gl.setPixelRatio(prevDpr);
        gl.setSize(prevSize.x, prevSize.y, false);
        captureHooks.forEach((h) => h.after?.());
        try {
          gl.render(scene, camera);
        } catch {
          /* the next frame repaints anyway */
        }
      }
    };

    const capture = (opts = {}) => {
      const { width = 2400, height = 1600, background = "#ffffff", sync = false } = opts;
      let [W, H] = clampSize(gl, width, height);
      let shot = null;
      // Fall back to smaller sizes if the GPU / memory refuses the big one.
      for (let i = 0; i < 3 && !shot; i++) {
        shot = renderAt(W, H, background);
        if (!shot) [W, H] = [Math.max(1, Math.floor(W / 2)), Math.max(1, Math.floor(H / 2))];
      }
      if (!shot) return sync ? null : Promise.resolve(null);
      const { canvas, ...meta } = shot;
      const dataUrl = () => {
        try {
          const url = canvas.toDataURL("image/png");
          return url && url !== "data:," ? { url, ...meta } : null;
        } catch {
          return null;
        }
      };
      if (sync || typeof canvas.toBlob !== "function") return sync ? dataUrl() : Promise.resolve(dataUrl());
      return new Promise((resolve) => {
        try {
          canvas.toBlob((blob) => resolve(blob ? { url: URL.createObjectURL(blob), ...meta } : dataUrl()), "image/png");
        } catch {
          resolve(dataUrl());
        }
      });
    };

    useStore.getState().setCapture(capture);
    return () => {
      if (useStore.getState().capture === capture) useStore.getState().setCapture(null);
    };
  }, [gl, scene, camera]);
  return null;
}
