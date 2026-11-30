// Context zones around the banding area:
//  - Outbound (right of Room 3): where finished 2-level units wait for the truck.
//  - Pick area (behind the decant): someone else's operation, drawn greyed + hatched, "not part of banding".
import { useEffect, useMemo } from "react";
import { Text } from "@react-three/drei";
import { C } from "../theme.js";
import { useT } from "../i18n/index.js";
import { FONT, SLAB_H, TAPE_Y, dashed, rectSegs, stripGeometry, tapeMaterial } from "./util.js";

function layoutLabel(key, t) {
  return t(`layout.${key}`);
}

function walkwayLabel(w, t) {
  if (w.labelKey === "walkwayM") return t("layout.walkwayM", { m: w.m });
  if (w.labelKey === "walkwayBack") return t("layout.walkwayBack");
  return "";
}

function hatch(x0, z0, x1, z1, step = 1.2) {
  // 45° hatch lines clipped to the rectangle
  const segs = [];
  const w = x1 - x0, d = z1 - z0;
  for (let t = step; t < w + d; t += step) {
    const ax = x0 + Math.max(0, t - d), az = z0 + Math.min(t, d);
    const bx = x0 + Math.min(t, w), bz = z0 + Math.max(0, t - w);
    segs.push([ax, az, bx, bz]);
  }
  return segs;
}

export default function Zones({ layout }) {
  const t = useT();
  const { outbound: o, picks, walkways = [], service: sv } = layout;

  const mats = useMemo(() => ({ out: tapeMaterial(C.steel), pick: tapeMaterial(C.wall, 0.9), pickEdge: tapeMaterial(C.muted, 0.8) }), []);
  const geos = useMemo(
    () => ({
      out: stripGeometry(dashed(rectSegs(o.x, o.z, o.x + o.w, o.z + o.d), 0.5, 0.3), 0.06),
      service: sv ? stripGeometry(dashed(rectSegs(sv.x, sv.z, sv.x + sv.w, sv.z + sv.d), 0.5, 0.3), 0.06) : null,
      pick: stripGeometry(picks.flatMap((p) => hatch(p.x, p.z, p.x + p.w, p.z + p.d)), 0.04),
      pickEdge: stripGeometry(picks.flatMap((p) => rectSegs(p.x, p.z, p.x + p.w, p.z + p.d)), 0.05),
    }),
    [o, picks, sv]
  );
  useEffect(() => () => Object.values(geos).forEach((g) => g && g.dispose()), [geos]);

  return (
    <group>
      {/* Outbound */}
      <mesh position={[o.x + o.w / 2, SLAB_H / 2, o.z + o.d / 2]} receiveShadow>
        <boxGeometry args={[o.w, SLAB_H, o.d]} />
        <meshStandardMaterial color="#D3DBE1" roughness={1} />
      </mesh>
      <mesh geometry={geos.out} material={mats.out} renderOrder={2} />
      <Text
        font={FONT}
        position={[o.x + o.w / 2, TAPE_Y, o.z + o.d * 0.45]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.6}
        anchorX="center"
        anchorY="middle"
        color={C.steel}
      >
        {t("scene.zone.outbound")}
      </Text>
      <Text
        font={FONT}
        position={[o.x + o.w / 2, TAPE_Y, o.z + o.d * 0.45 + 0.65]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.26}
        maxWidth={o.w - 0.4}
        textAlign="center"
        anchorX="center"
        anchorY="top"
        color={C.steel}
      >
        {t("scene.zone.outboundSub")}
      </Text>

      {sv && <ServiceZone sv={sv} geo={geos.service} mat={mats.pickEdge} t={t} />}

      {/* Pick area — not ours */}
      {picks.map((p) => (
        <group key={p.id}>
          <mesh position={[p.x + p.w / 2, SLAB_H / 4, p.z + p.d / 2]} receiveShadow>
            <boxGeometry args={[p.w, SLAB_H / 2, p.d]} />
            <meshStandardMaterial color="#CDD0CC" roughness={1} />
          </mesh>
          <group position={[p.x + p.w / 2, TAPE_Y + 0.002, p.z + p.d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh position={[0, 0, -0.001]}>
              <planeGeometry args={[Math.min(9.5, p.w - 0.4), Math.min(2.1, p.d - 0.4)]} />
              <meshBasicMaterial color="#CDD0CC" />
            </mesh>
            <Text font={FONT} position={[0, 0.3, 0]} fontSize={0.8} anchorX="center" anchorY="middle" color={C.muted}>
              {t("scene.zone.pick")}
            </Text>
            <Text font={FONT} position={[0, -0.55, 0]} fontSize={0.34} anchorX="center" anchorY="middle" color={C.muted}>
              {t("scene.zone.pickSub")}
            </Text>
          </group>
        </group>
      ))}
      {walkways.map((w) => (
        <Text
          key={w.id}
          font={FONT}
          position={[w.x, TAPE_Y, w.z]}
          rotation={[-Math.PI / 2, 0, w.rot ?? 0]}
          fontSize={0.42}
          anchorX="center"
          anchorY="middle"
          color={C.muted}
        >
          {walkwayLabel(w, t)}
        </Text>
      ))}
      <mesh geometry={geos.pick} material={mats.pick} renderOrder={2} />
      <mesh geometry={geos.pickEdge} material={mats.pickEdge} renderOrder={2} />
    </group>
  );
}

// Empty-pallet stacks (bare wooden pallets) and wheelie trash bins as simple props.
function ServiceZone({ sv, geo, mat, t }) {
  const cx = sv.x + sv.w / 2;
  const cz = sv.z + sv.d / 2;
  // fit the props inside the zone: pallet stacks in a row near the top, bins in a row below
  const cols = Math.max(1, Math.min(5, Math.floor((sv.w - 0.6) / 1.2)));
  const x0 = sv.x + (sv.w - (cols - 1) * 1.2) / 2;
  const stacks = Array.from({ length: cols }, (_, i) => ({ x: x0 + i * 1.2, z: sv.z + 1.2, n: 6 + ((i * 3) % 5) }));
  const bins = Array.from({ length: Math.min(4, cols) }, (_, i) => ({ x: x0 + i * 1.2, z: sv.z + sv.d - 1.2 }));
  return (
    <group>
      <mesh position={[cx, SLAB_H / 4, cz]} receiveShadow>
        <boxGeometry args={[sv.w, SLAB_H / 2, sv.d]} />
        <meshStandardMaterial color="#DAD7CF" roughness={1} />
      </mesh>
      <mesh geometry={geo} material={mat} renderOrder={2} />
      {stacks.map((st, i) => (
        <group key={i} position={[st.x, 0, st.z]}>
          {Array.from({ length: st.n }, (_, k) => (
            <mesh key={k} position={[0, 0.075 + k * 0.15, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.8, 0.13, 1.2]} />
              <meshStandardMaterial color={C.wood} roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      {bins.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[0.7, 1.1, 0.8]} />
            <meshStandardMaterial color={i % 2 ? "#4C6B4F" : "#5A6168"} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.13, -0.02]} castShadow>
            <boxGeometry args={[0.74, 0.06, 0.86]} />
            <meshStandardMaterial color="#3E444A" roughness={0.6} />
          </mesh>
        </group>
      ))}
      <Text
        font={FONT}
        position={[cx, TAPE_Y, cz]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.45}
        maxWidth={sv.w - 0.4}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        color={C.muted}
      >
        {sv.labelKey ? layoutLabel(sv.labelKey, t) : ""}
      </Text>
    </group>
  );
}
