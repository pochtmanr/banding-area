// Rooms: floor slabs, low walls (open front, drive-through passage behind the lines), columns between rooms,
// floor tape for the 4-deep packed lines (destination colour when the line belongs to one), blue vehicle lanes.
import { useEffect, useMemo } from "react";
import { Text } from "@react-three/drei";
import { COLUMN } from "../layout/compute.js";
import { DEST_COLORS, useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import { C } from "../theme.js";
import { FONT, SLAB_H, TAPE_Y, dashed, footRect, rectSegs, stripGeometry, tapeMaterial } from "./util.js";

const WALL_H = 0.25;
const WALL_T = 0.08;
const COL_H = 1.3;
const COLUMN_COLOR = "#4A5056";

// One line = `n` packed slots from the front (z = 0) at centre x: outer rectangle + slot dividers.
function lineSegs(x, w, l, n) {
  const segs = rectSegs(x - w / 2, -n * l, x + w / 2, 0);
  for (let k = 1; k < n; k++) segs.push([x - w / 2 + 0.03, -k * l, x + w / 2 - 0.03, -k * l]);
  return segs;
}

export default function Rooms({ layout, owners, destCodes = [], focus = null }) {
  const setFocusDest = useStore((s) => s.setFocusDest);
  const selectLane = useStore((s) => s.selectLane);
  const { rooms, dims, storage, band, fp, laneLines = [], lineDepth } = layout;
  const real = rooms.filter((r) => !r.proposed);
  const proposed = rooms.filter((r) => r.proposed);

  const mats = useMemo(
    () => ({ tape: tapeMaterial(C.tape), ghost: tapeMaterial(C.tape, 0.85), lane: tapeMaterial(C.lane) }),
    []
  );

  const geos = useMemo(() => {
    const endX = real[real.length - 1].x + real[real.length - 1].w;
    const solid = [];
    const ghost = [];
    const byDest = new Map(); // dest -> segs
    const fillByDest = new Map(); // dest -> one wide strip per owned line (the coloured floor)
    // yellow tape always; an owned line gets a second, inner stripe in the destination colour
    const add = (dest, x, n, isNew) => {
      const segs = lineSegs(x, fp.w, fp.l, n);
      (isNew ? ghost : solid).push(...(isNew ? dashed(segs, 0.25, 0.15) : segs));
      if (dest != null) {
        const inner = rectSegs(x - fp.w / 2, -n * fp.l, x + fp.w / 2, 0, 0.11);
        if (!byDest.has(dest)) byDest.set(dest, []);
        byDest.get(dest).push(...(isNew ? dashed(inner, 0.25, 0.15) : inner));
        if (!fillByDest.has(dest)) fillByDest.set(dest, []);
        // stripGeometry extends each end by half the width, so pull the ends in by that much to stay inside the tape
        const hw = (fp.w - 0.12) / 2;
        fillByDest.get(dest).push([x, -0.06 - hw, x, -n * fp.l + 0.06 + hw]);
      }
    };
    storage.forEach((lane, i) => {
      if (!lane.cap) return;
      const isNew = proposed.some((r) => r.id === lane.room);
      add(owners ? owners.store[i] : null, lane.x, lane.geomDepth, isNew);
    });
    for (const [room, grid] of [["R1", band.r1], ["R2", band.r2]]) {
      for (let c = 0; c < grid.cols; c++) {
        const col = grid.spots.filter((s) => s.col === c);
        if (!col.length) continue;
        add(owners ? owners.band[`${room}-${c}`] : null, col[0].x, grid.rows, false);
      }
    }
    for (const r of proposed) {
      ghost.push([r.x, 0.04, r.x + r.w, 0.04]);
      ghost.push(...dashed(rectSegs(r.x, -r.d, r.x + r.w, 0, 0.03), 0.4, 0.25));
    }
    // spare-machine bay outside Room 1's wall: yellow tape outline
    const bay = layout.bay;
    if (bay) solid.push(...rectSegs(bay.x, bay.z, bay.x + bay.w, bay.z + bay.d));
    const dest = [...byDest.entries()].map(([d, segs]) => ({ d, geo: stripGeometry(segs, 0.06) }));
    const fill = [...fillByDest.entries()].map(([d, segs]) => ({ d, geo: stripGeometry(segs, fp.w - 0.12, TAPE_Y - 0.001) }));
    return {
      solid: stripGeometry(solid),
      ghost: stripGeometry(ghost),
      lanes: stripGeometry(laneLines, 0.1, TAPE_Y + 0.001),
      dest,
      fill,
      endX,
    };
  }, [rooms, storage, band, fp, laneLines, owners, layout.bay]);

  useEffect(() => () => { [geos.solid, geos.ghost, geos.lanes].forEach((g) => g.dispose()); geos.dest.forEach((x) => x.geo.dispose()); geos.fill.forEach((x) => x.geo.dispose()); }, [geos]);

  const destMats = useMemo(() => DEST_COLORS.map((c) => tapeMaterial(c)), []);
  useEffect(() => () => destMats.forEach((m) => m.dispose()), [destMats]);
  // translucent floor fill per destination; the followed destination gets stronger, the others fade
  const fillMats = useMemo(() => DEST_COLORS.map((c) => tapeMaterial(c, 0.22)), []);
  useEffect(() => () => fillMats.forEach((m) => m.dispose()), [fillMats]);
  useEffect(() => {
    fillMats.forEach((m, d) => {
      m.opacity = focus == null ? 0.22 : focus === d ? 0.42 : 0.08;
      m.depthWrite = false;
    });
  }, [fillMats, focus]);

  // Destination code at the front of each owned line (only the first line of a block in Room 3).
  const lineLabels = useMemo(() => {
    if (!owners) return [];
    const out = [];
    storage.forEach((lane, i) => {
      const d = owners.store[i];
      if (d == null) return;
      const pinned = owners.pinned?.[i];
      if (!pinned && i > 0 && owners.store[i - 1] === d && !owners.pinned?.[i - 1] && storage[i - 1].room === lane.room) return;
      out.push({ key: lane.id, d, x: lane.x - fp.w / 2 + 0.05, z: 0.22, pinned });
    });
    for (const [room, grid] of [["R1", band.r1], ["R2", band.r2]])
      for (let c = 0; c < grid.cols; c++) {
        const d = owners.band[`${room}-${c}`];
        const s = grid.spots.find((sp) => sp.col === c);
        if (d != null && s) out.push({ key: `${room}${c}`, d, x: s.x - fp.w / 2 + 0.05, z: 0.22 });
      }
    return out;
  }, [owners, storage, band, fp]);

  return (
    <group>
      {real.map((r, i) => (
        <group key={r.id}>
          <mesh position={[r.x + r.w / 2, SLAB_H / 2, -r.d / 2]} receiveShadow>
            <boxGeometry args={[r.w, SLAB_H, r.d]} />
            <meshStandardMaterial color={C.slab} roughness={1} />
          </mesh>
          {/* building wall at the back of the passage */}
          <mesh position={[r.x + r.w / 2, WALL_H / 2, -r.d - WALL_T / 2]} castShadow receiveShadow>
            <boxGeometry args={[r.w + COLUMN, WALL_H, WALL_T]} />
            <meshStandardMaterial color={C.wall} roughness={1} />
          </mesh>
          {/* Room 1's left wall: a full wall like the dividers, along the lines only (the passage behind stays open) */}
          {i === 0 && <Divider x={r.x - COLUMN / 2} d={r.d} wallD={lineDepth} />}
          {i < real.length - 1 && <Divider x={r.x + r.w + COLUMN / 2} d={r.d} wallD={lineDepth} />}
          <RoomLabel room={r} aisle={dims.aisle} />
        </group>
      ))}
      {proposed.map((r) => (
        <group key={r.id}>
          <mesh position={[r.x + r.w / 2, SLAB_H / 4, -r.d / 2]} receiveShadow>
            <boxGeometry args={[r.w, SLAB_H / 2, r.d]} />
            <meshStandardMaterial color={C.tape} transparent opacity={0.12} roughness={1} depthWrite={false} />
          </mesh>
          <RoomLabel room={r} aisle={dims.aisle} proposed />
        </group>
      ))}
      <mesh geometry={geos.solid} material={mats.tape} renderOrder={2} />
      <mesh geometry={geos.ghost} material={mats.ghost} renderOrder={2} />
      {geos.fill.map(({ d, geo }) => (
        <mesh key={`f${d}`} geometry={geo} material={fillMats[d % fillMats.length]} renderOrder={1} />
      ))}
      {geos.dest.map(({ d, geo }) => (
        <mesh key={d} geometry={geo} material={destMats[d % destMats.length]} renderOrder={2} />
      ))}
      <mesh geometry={geos.lanes} material={mats.lane} renderOrder={2} />
      {/* click a storage line on the floor to reserve it */}
      {storage.map((lane) => (
        <mesh
          key={`hit${lane.id}`}
          position={[lane.x, TAPE_Y, -(lane.geomDepth * fp.l) / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            selectLane(lane.id);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <planeGeometry args={[fp.w, lane.geomDepth * fp.l]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
      {lineLabels.map((l) => (
        <Text
          key={l.key}
          font={FONT}
          position={[l.x, TAPE_Y + 0.002, l.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={focus === l.d ? 0.24 : 0.18}
          anchorX="left"
          anchorY="top"
          color={DEST_COLORS[l.d % DEST_COLORS.length]}
          fillOpacity={focus == null || focus === l.d ? 1 : 0.35}
          onClick={(e) => {
            e.stopPropagation();
            setFocusDest(l.d);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          {`${l.pinned ? "■ " : ""}${destCodes[l.d] ?? `D${l.d + 1}`}`}
        </Text>
      ))}
    </group>
  );
}

function Divider({ x, d, wallD = d }) {
  return (
    <group>
      <mesh position={[x, WALL_H / 2, -wallD / 2]} castShadow receiveShadow>
        <boxGeometry args={[COLUMN, WALL_H, wallD]} />
        <meshStandardMaterial color={C.wall} roughness={1} />
      </mesh>
      {[-COLUMN / 2, -d / 2, -d + COLUMN / 2].map((z) => (
        <mesh key={z} position={[x, COL_H / 2, z]} castShadow receiveShadow>
          <boxGeometry args={[COLUMN, COL_H, COLUMN]} />
          <meshStandardMaterial color={COLUMN_COLOR} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

// Floor label in front of the aisle: width (big, tabular) + room name/use.
function RoomLabel({ room, aisle, proposed }) {
  const t = useT();
  const cx = room.x + room.w / 2;
  const useText = t(`room.${room.useKey}`);
  const title = proposed ? t("room.labelProposed", { use: useText }) : t("room.label", { n: room.n, use: useText });
  return (
    <group position={[cx, TAPE_Y, aisle + 0.78]} rotation={[-Math.PI / 2, 0, 0]}>
      <Text
        font={FONT}
        fontSize={0.3}
        maxWidth={Math.max(1.2, room.w - 0.2)}
        textAlign="center"
        anchorX="center"
        anchorY="top"
        lineHeight={1.1}
        color={proposed ? "#8A6A00" : C.graphite}
      >
        {title}
      </Text>
    </group>
  );
}
