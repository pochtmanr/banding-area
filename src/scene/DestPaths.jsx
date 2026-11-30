// Destination paths: thin dashed floor lines in the destination colour, from each active decant place to the room
// line(s) the destination owns. Picking a destination (click its decant place or line label) makes its path
// bold and fades the others. Rules that work both line ends also get the big-4 route behind the rooms.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { destPaths } from "../layout/compute.js";
import { DEST_COLORS } from "../state/store.js";
import { TAPE_Y, dashed, stripGeometry } from "./util.js";

const Y = TAPE_Y + 0.0015;

function segsOf(paths) {
  const segs = [];
  for (const pts of paths) for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  return segs;
}

export default function DestPaths({ layout, activeDests, owners, focus = null, visible = true }) {
  const list = useMemo(() => destPaths(layout, activeDests, owners, { back: true }), [layout, activeDests, owners]);
  const geos = useMemo(
    // dashed so they never read as the solid blue truck-lane tape; the followed destination is solid + bold
    () =>
      list.map(({ d, paths, ends }) => {
        const on = focus === d;
        // front routes: short dashes; big-4 back routes (behind the rooms): long dashes
        const fr = segsOf(paths.filter((_, i) => ends[i] !== "back"));
        const bk = segsOf(paths.filter((_, i) => ends[i] === "back"));
        const segs = on ? [...fr, ...bk] : [...dashed(fr, 0.2, 0.12), ...dashed(bk, 0.5, 0.15)];
        return { d, geo: stripGeometry(segs, on ? 0.09 : 0.045, on ? Y + 0.0005 : Y) };
      }),
    [list, focus]
  );
  useEffect(() => () => geos.forEach((g) => g.geo.dispose()), [geos]);

  const mats = useMemo(
    () =>
      DEST_COLORS.map(
        (c) =>
          new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      ),
    []
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useEffect(() => {
    mats.forEach((m, d) => {
      m.opacity = focus == null ? 0.9 : focus === d ? 1 : 0.18;
    });
  }, [mats, focus]);

  if (!visible) return null;
  return (
    <group>
      {geos.map(({ d, geo }) => (
        <mesh key={d} geometry={geo} material={mats[d % mats.length]} renderOrder={focus === d ? 4 : 2} />
      ))}
    </group>
  );
}
