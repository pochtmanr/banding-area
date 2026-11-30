// Extras around the banding area:
//  - Closet: a 1.0 x 0.4 x 1.9 m grey locker in the spare-machine bay, against the outside of Room 1's wall.
//  - Table area: in front of the decant (top end, towards the rooms) (table + 2 stools, floor tape), shown only with DJ Moussa on; click the DJ to open his set on YouTube.
//  - DJ Moussa (easter egg, Settings > Extras): a DJ behind the table with decks, a mixer and 2 speakers.
// The models are also exported on their own, built around the local origin (floor level), for previews:
//   <Closet />    1.0 m wide (x) x 0.4 m deep (z), doors facing +z
//   <TableSet />  1.6 x 0.8 m table centred on the origin, stools on the +z side
//   <DjMoussa />   DJ on the -z side of the same table, decks on its top, speakers left and right
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { useStore } from "../state/store.js";
import { useT } from "../i18n/index.js";
import { C } from "../theme.js";
import { FONT, TAPE_Y, rectSegs, stripGeometry, tapeMaterial, useReducedMotion } from "./util.js";

const TABLE_H = 0.75;
const TABLE_W = 1.6;
const TABLE_L = 0.8;

// Standard materials shared by one model; disposed when it unmounts.
function useMaterials(spec) {
  const mats = useMemo(() => {
    const out = {};
    for (const [k, v] of Object.entries(spec)) out[k] = new THREE.MeshStandardMaterial(typeof v === "string" ? { color: v, roughness: 0.7 } : v);
    return out;
    // spec is a module constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

// ---------- closet ----------
const CLOSET_MATS = {
  body: { color: "#8E959B", roughness: 0.55, metalness: 0.35 },
  door: { color: "#9DA4AA", roughness: 0.5, metalness: 0.35 },
  dark: { color: "#3E444A", roughness: 0.6, metalness: 0.3 },
  handle: { color: "#D7DBDE", roughness: 0.3, metalness: 0.8 },
};

export function Closet({ w = 1.0, d = 0.4, h = 1.9 }) {
  const m = useMaterials(CLOSET_MATS);
  const doorW = w / 2 - 0.03;
  return (
    <group>
      <mesh material={m.body} position={[0, h / 2 + 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h - 0.08, d]} />
      </mesh>
      {/* plinth */}
      <mesh material={m.dark} position={[0, 0.02, 0]}>
        <boxGeometry args={[w - 0.04, 0.04, d - 0.04]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (w / 4), 0, d / 2 + 0.006]}>
          <mesh material={m.door} position={[0, h / 2 + 0.04, 0]}>
            <boxGeometry args={[doorW, h - 0.16, 0.012]} />
          </mesh>
          {/* vent slots near the top */}
          {[0, 1, 2].map((k) => (
            <mesh key={k} material={m.dark} position={[0, h - 0.22 - k * 0.05, 0.008]}>
              <boxGeometry args={[doorW * 0.55, 0.014, 0.004]} />
            </mesh>
          ))}
          {/* handle at the middle seam */}
          <mesh material={m.handle} position={[-s * (doorW / 2 - 0.06), h * 0.52, 0.02]}>
            <boxGeometry args={[0.025, 0.16, 0.025]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------- table + 2 stools ----------
const TABLE_MATS = {
  top: { color: "#C9A574", roughness: 0.8 },
  leg: { color: "#4A5056", roughness: 0.5, metalness: 0.5 },
  seat: { color: "#2F6A8F", roughness: 0.6 },
};

export function TableSet() {
  const m = useMaterials(TABLE_MATS);
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push([sx * (TABLE_W / 2 - 0.08), sz * (TABLE_L / 2 - 0.08)]);
  return (
    <group>
      <mesh material={m.top} position={[0, TABLE_H - 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[TABLE_W, 0.04, TABLE_L]} />
      </mesh>
      {legs.map(([x, z]) => (
        <mesh key={`${x}${z}`} material={m.leg} position={[x, (TABLE_H - 0.04) / 2, z]} castShadow>
          <boxGeometry args={[0.05, TABLE_H - 0.04, 0.05]} />
        </mesh>
      ))}
      {[-0.42, 0.42].map((x) => (
        <group key={x} position={[x, 0, TABLE_L / 2 + 0.3]}>
          <mesh material={m.seat} position={[0, 0.63, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 20]} />
          </mesh>
          <mesh material={m.leg} position={[0, 0.31, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.6, 8]} />
          </mesh>
          <mesh material={m.leg} position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.15, 0.15, 0.03, 16]} />
          </mesh>
          <mesh material={m.leg} position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.012, 6, 20]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------- DJ Moussa ----------
const DJ_MATS = {
  skin: { color: "#B07A55", roughness: 0.8 },
  hoodie: { color: "#6A3FA0", roughness: 0.85 },
  pants: { color: "#2A2E33", roughness: 0.9 },
  shoe: { color: "#F2F2F0", roughness: 0.7 },
  vest: { color: "#F07A1A", roughness: 0.75 }, // orange hi-vis vest
  reflect: { color: "#E6E8EA", roughness: 0.25, metalness: 0.6 }, // reflective strips
  beanie: { color: "#2E3338", roughness: 0.95 }, // winter hat
  pom: { color: "#F07A1A", roughness: 0.95 },
  phones: { color: "#1C1F22", roughness: 0.4, metalness: 0.4 },
  deck: { color: "#2B2F34", roughness: 0.5, metalness: 0.4 },
  platter: { color: "#111316", roughness: 0.35, metalness: 0.2 },
  label: { color: "#F2C230", roughness: 0.6 },
  steel: { color: "#C4C9CD", roughness: 0.3, metalness: 0.8 },
  cabinet: { color: "#23272B", roughness: 0.7 },
  cone: { color: "#4A5056", roughness: 0.5, metalness: 0.3 },
  led: { color: "#3A9D5D", emissive: "#3A9D5D", emissiveIntensity: 0.8, roughness: 0.4 },
};

const BPM = 118;

function Turntable({ m, x, platterRef }) {
  return (
    <group position={[x, TABLE_H, 0.02]}>
      <mesh material={m.deck} position={[0, 0.04, 0]} castShadow>
        <boxGeometry args={[0.44, 0.08, 0.36]} />
      </mesh>
      <group ref={platterRef} position={[-0.04, 0.09, 0]}>
        <mesh material={m.platter}>
          <cylinderGeometry args={[0.14, 0.14, 0.015, 28]} />
        </mesh>
        {/* off-centre label so the spin reads */}
        <mesh material={m.label} position={[0, 0.009, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.004, 16]} />
        </mesh>
        <mesh material={m.steel} position={[0.09, 0.009, 0]}>
          <boxGeometry args={[0.03, 0.004, 0.012]} />
        </mesh>
      </group>
      {/* tonearm */}
      <mesh material={m.steel} position={[0.17, 0.1, -0.1]}>
        <cylinderGeometry args={[0.018, 0.018, 0.03, 10]} />
      </mesh>
      <mesh material={m.steel} position={[0.13, 0.115, -0.02]} rotation={[0, 0.5, 0]}>
        <boxGeometry args={[0.012, 0.01, 0.2]} />
      </mesh>
    </group>
  );
}

function Speaker({ m, x, rotY, coneRef }) {
  return (
    <group position={[x, 0, -0.3]} rotation={[0, rotY, 0]}>
      <mesh material={m.cabinet} position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.9, 0.32]} />
      </mesh>
      <group ref={coneRef} position={[0, 0.34, 0.165]}>
        <mesh material={m.cone} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.02, 24]} />
        </mesh>
        <mesh material={m.steel} position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.012, 12]} />
        </mesh>
      </group>
      <mesh material={m.cone} position={[0, 0.68, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.02, 16]} />
      </mesh>
    </group>
  );
}

export function DjMoussa({ animate = true }) {
  const m = useMaterials(DJ_MATS);
  const reduced = useReducedMotion();
  const live = animate && !reduced;
  const head = useRef();
  const body = useRef();
  const armR = useRef();
  const armL = useRef();
  const platL = useRef();
  const platR = useRef();
  const coneL = useRef();
  const coneR = useRef();

  useFrame((state, dt) => {
    if (!live) return;
    const t = state.clock.elapsedTime;
    const beat = (t * BPM) / 60;
    const ph = beat * Math.PI * 2;
    const bob = Math.max(0, Math.sin(ph)); // nod on every beat
    if (head.current) {
      head.current.rotation.x = 0.12 + bob * 0.18;
      head.current.position.y = 1.5 + bob * 0.015;
    }
    if (body.current) body.current.position.y = Math.abs(Math.sin(ph / 2)) * 0.02;
    // right hand scratches the record back and forth, left hand rides the mixer
    if (armR.current) armR.current.rotation.y = 0.3 + Math.sin(ph * 2) * 0.2;
    if (armL.current) armL.current.rotation.y = 0.4 + Math.sin(ph / 2) * 0.06;
    const spin = dt * 3.5; // ~33 rpm
    if (platL.current) platL.current.rotation.y += spin;
    if (platR.current) platR.current.rotation.y += spin * (1 + Math.sin(ph * 2) * 1.6); // scratch wobble
    const pulse = 1 + bob * 0.1;
    if (coneL.current) coneL.current.scale.set(pulse, pulse, 1);
    if (coneR.current) coneR.current.scale.set(pulse, pulse, 1);
  });

  return (
    <group>
      {/* decks + mixer on the table top */}
      <Turntable m={m} x={-0.5} platterRef={platL} />
      <Turntable m={m} x={0.5} platterRef={platR} />
      <group position={[0, TABLE_H, 0.02]}>
        <mesh material={m.deck} position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[0.26, 0.08, 0.32]} />
        </mesh>
        {[-0.07, 0, 0.07].map((x) => (
          <mesh key={x} material={m.steel} position={[x, 0.085, 0.07]}>
            <boxGeometry args={[0.02, 0.012, 0.035]} />
          </mesh>
        ))}
        {[-0.06, 0.06].map((x) => (
          <mesh key={x} material={m.led} position={[x, 0.085, -0.08]}>
            <boxGeometry args={[0.015, 0.008, 0.08]} />
          </mesh>
        ))}
        <mesh material={m.steel} position={[0, 0.085, 0.125]}>
          <boxGeometry args={[0.12, 0.01, 0.015]} />
        </mesh>
      </group>

      <Speaker m={m} x={-1.05} rotY={0.25} coneRef={coneL} />
      <Speaker m={m} x={1.05} rotY={-0.25} coneRef={coneR} />

      {/* the DJ, behind the table, facing the front (+z) */}
      <group position={[0, 0, -0.6]}>
        {/* legs + shoes */}
        {[-0.1, 0.1].map((x) => (
          <group key={x}>
            <mesh material={m.pants} position={[x, 0.42, 0]} castShadow>
              <boxGeometry args={[0.13, 0.8, 0.15]} />
            </mesh>
            <mesh material={m.shoe} position={[x, 0.035, 0.04]} castShadow>
              <boxGeometry args={[0.14, 0.07, 0.25]} />
            </mesh>
          </group>
        ))}
        <group ref={body}>
          {/* orange hi-vis vest over the hoodie, two reflective strips */}
          <mesh material={m.vest} position={[0, 1.1, 0]} castShadow>
            <boxGeometry args={[0.44, 0.58, 0.24]} />
          </mesh>
          {[0.98, 1.16].map((y) => (
            <mesh key={y} material={m.reflect} position={[0, y, 0]}>
              <boxGeometry args={[0.452, 0.035, 0.252]} />
            </mesh>
          ))}
          <mesh material={m.hoodie} position={[0, 1.37, -0.06]} castShadow>
            <boxGeometry args={[0.3, 0.08, 0.16]} />
          </mesh>
          {/* arms: shoulder pivots, reaching forward to the decks */}
          <group ref={armR} position={[0.26, 1.3, 0]} rotation={[0, 0.3, 0]}>
            <mesh material={m.hoodie} position={[0, -0.19, 0.24]} rotation={[-0.9, 0, 0]} castShadow>
              <boxGeometry args={[0.1, 0.62, 0.1]} />
            </mesh>
            <mesh material={m.skin} position={[0, -0.4, 0.5]}>
              <sphereGeometry args={[0.05, 12, 10]} />
            </mesh>
          </group>
          <group ref={armL} position={[-0.26, 1.3, 0]} rotation={[0, 0.4, 0]}>
            <mesh material={m.hoodie} position={[0, -0.19, 0.24]} rotation={[-0.9, 0, 0]} castShadow>
              <boxGeometry args={[0.1, 0.62, 0.1]} />
            </mesh>
            <mesh material={m.skin} position={[0, -0.4, 0.5]}>
              <sphereGeometry args={[0.05, 12, 10]} />
            </mesh>
          </group>
          {/* head with winter hat and headphones */}
          <group ref={head} position={[0, 1.5, 0]} rotation={[0.12, 0, 0]}>
            <mesh material={m.skin} position={[0, 0.11, 0]} castShadow>
              <sphereGeometry args={[0.12, 18, 14]} />
            </mesh>
            {/* beanie: crown, folded cuff, pom-pom */}
            <mesh material={m.beanie} position={[0, 0.15, 0]} scale={[1, 1.25, 1]}>
              <sphereGeometry args={[0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
            <mesh material={m.beanie} position={[0, 0.155, 0]}>
              <cylinderGeometry args={[0.132, 0.132, 0.055, 20]} />
            </mesh>
            <mesh material={m.pom} position={[0, 0.33, 0]}>
              <sphereGeometry args={[0.038, 12, 10]} />
            </mesh>
            {/* headphone band over the hat + ear cups */}
            <mesh material={m.phones} position={[0, 0.13, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.135, 0.014, 8, 24, Math.PI]} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} material={m.phones} position={[s * 0.13, 0.11, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.05, 0.05, 0.04, 16]} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
}

// ---------- placed in the plan ----------
const DJ_URL = "https://youtu.be/fPO76Jlnz6c?si=4xqcKg8n_QXhX_rC&t=11";
const openDj = (e) => {
  e.stopPropagation();
  window.open(DJ_URL, "_blank", "noopener,noreferrer");
};
const pointer = {
  onPointerOver: (e) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
  },
  onPointerOut: () => (document.body.style.cursor = ""),
};

export default function Extras({ layout }) {
  const t = useT();
  const djMoussa = useStore((s) => s.djMoussa);
  const { bay, table } = layout;

  const mat = useMemo(() => tapeMaterial(C.tape), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const geo = useMemo(() => (table ? stripGeometry(rectSegs(table.x, table.z, table.x + table.w, table.z + table.d)) : null), [table]);
  useEffect(() => () => geo && geo.dispose(), [geo]);

  const cl = bay?.closet;
  return (
    <group>
      {cl && (
        <group>
          {/* against the outside of Room 1's wall, doors facing the corridor (-x) */}
          <group position={[cl.x, 0, cl.z]} rotation={[0, -Math.PI / 2, 0]}>
            <Closet w={cl.l} d={cl.w} h={cl.h} />
          </group>
          <Text
            font={FONT}
            position={[(bay.x + cl.x - cl.w / 2) / 2, TAPE_Y, cl.z]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
            fontSize={0.16}
            anchorX="center"
            anchorY="middle"
            color={C.muted}
          >
            {t("scene.closet")}
          </Text>
        </group>
      )}
      {/* the table area only shows with the DJ Moussa easter egg on */}
      {table && djMoussa && (
        <group>
          <mesh geometry={geo} material={mat} renderOrder={2} />
          {/* DJ Moussa + his table are one item: click anywhere on it to open his set on YouTube */}
          <group position={[table.cx, 0, table.cz]} onClick={openDj} {...pointer}>
            <TableSet />
            <DjMoussa />
          </group>
          <Text
            font={FONT}
            position={[table.x + table.w + 0.12, TAPE_Y, table.cz]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={0.24}
            anchorX="left"
            anchorY="middle"
            color="#6A3FA0"
            onClick={openDj}
            {...pointer}
          >
            {t("scene.djMoussa")}
          </Text>
        </group>
      )}
    </group>
  );
}
