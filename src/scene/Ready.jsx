// Mounted inside <Canvas>. R3F v9 rethrows inner suspense (drei Text fonts etc.) to the outer DOM
// <Suspense>, so this only mounts once the scene's assets are in; it then waits for real frames
// before telling the boot splash to go.
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { markBoot } from "../ui/boot.js";

const FRAMES = 2;
const FALLBACK_MS = 1500; // frameloop="demand" or a throttled background tab may not tick

export default function Ready() {
  const frames = useRef(0);
  useFrame(() => {
    if (frames.current >= FRAMES) return;
    frames.current += 1;
    if (frames.current === FRAMES) markBoot("frame");
  });
  useEffect(() => {
    const t = window.setTimeout(() => markBoot("frame"), FALLBACK_MS);
    return () => window.clearTimeout(t);
  }, []);
  return null;
}
