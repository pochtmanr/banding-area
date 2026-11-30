// Pure layout engine: dimensions + rules -> rooms, banding spots, storage lanes, decant positions.
// Coordinates in metres. x = left -> right along the building. z: 0 = front wall line of the rooms,
// negative z = deeper into a room, positive z = forklift aisle in front of the rooms.

export const PALLET = { a: 0.8, b: 1.2 }; // EUR pallet footprint
export const PALLET_H = { 3: 1.0, 4: 1.45 }; // visual heights (m) for 3-layer / 4-layer pallets
export const COLUMN = 0.4; // structural column between rooms
export const LANE_GAP = 0; // storage lines are packed, no gap between them
export const LINE_SLOTS = 4; // every line in every room holds 4 pallets, packed front to back
export const DECANT_POSITIONS = 13;
export const CONVEYOR_W = 0.6; // tote conveyor running along the decant line
export const DECANT_WORK = 0.9; // where the decanter stands, between the conveyor and the pallets
export const DECANT_OUTER = 2.5; // truck lane on the outer (left) side of the decant, for line B
export const BAND_ROOMS_DEST_MAX = 3; // at this many active destinations or fewer, Room 1/2 lines get a destination too
export const MACHINE_MAX = 3; // the area takes at most 3 banding machines (A in Room 1, B in Room 2, C spare in the bay)
export const BAY_W = 0.8; // spare-machine bay outside Room 1's left wall (keeps clear of the corridor trucks)

// Machine rule: 1-4 active destinations -> 1 machine, 5-10 -> 2, 11+ -> 3 (never more than MACHINE_MAX).
export function machinesFor(dests) {
  const d = dests | 0;
  return Math.min(MACHINE_MAX, d <= 4 ? 1 : d <= 10 ? 2 : 3);
}

export const DEFAULT_DIMS = {
  roomWidths: [4.5, 3.7, 9.35],
  depth: 8.0, // TO CONFIRM — same for all rooms
  aisle: 3.5, // TO CONFIRM — forklift aisle in front of rooms
  machineGap: 1.1, // gap between pallets so the banding machine passes
  tongue: 0.45, // min gap wall -> first bandable pallet (machine tongue)
  orientation: "short", // which pallet face meets the aisle: "short" (0.8) | "long" (1.2)
  laneDepthMax: 4, // rule: how deep a storage lane may be used (digging risk grows with depth)
  extraLanes: 0, // proposed new storage lanes (resource ask), drawn right of Room 3
  decantGapPallets: 2, // gap between decant positions, in pallet widths (user: keep 2 pallets between)
  outboundW: 5.0, // TO CONFIRM — outbound zone width, right of Room 3
  pickDepth: 5.0, // pick area shown behind the decant (not part of the banding area)
  walkway: 5.0, // open floor between areas (pick / decant / rooms / outbound) where everybody moves
};

export function footprint(orientation) {
  return orientation === "long" ? { w: PALLET.b, l: PALLET.a } : { w: PALLET.a, l: PALLET.b };
}

// How many pallets fit across a span when each needs `gap` between and `margin` at each wall.
export function bandCount(span, w, gap, marginA, marginB) {
  const free = span - marginA - marginB;
  if (free < w) return 0;
  return Math.floor((free + gap) / (w + gap));
}

function bandGrid(room, dims, fp, role) {
  const cols = bandCount(room.w, fp.w, dims.machineGap, dims.tongue, dims.tongue);
  // lines of 4 packed pallets from the front; the back of the room is a drive-through passage
  const rows = Math.min(LINE_SLOTS, Math.floor(room.d / fp.l));
  const usedW = cols * fp.w + Math.max(0, cols - 1) * dims.machineGap;
  const x0 = room.x + (room.w - usedW) / 2;
  const spots = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      spots.push({
        id: `${room.id}-b${r}${c}`,
        room: room.id,
        role,
        row: r, // 0 = front (aisle side)
        col: c,
        x: x0 + c * (fp.w + dims.machineGap) + fp.w / 2,
        z: -(r * fp.l + fp.l / 2),
        w: fp.w,
        l: fp.l,
      });
  // where a machine / truck drives between the lines: the 1.1 m gap, or beside a single line
  const gapX = cols >= 2 ? x0 + fp.w + dims.machineGap / 2 : cols === 1 ? x0 + fp.w + Math.min(0.6, (room.x + room.w - x0 - fp.w) / 2) : room.x + room.w / 2;
  return { cols, rows, usedW, spots, gapX };
}

function storageLanes(area, dims, fp, idPrefix) {
  const count = Math.floor((area.w + LANE_GAP) / (fp.w + LANE_GAP));
  const geomDepth = Math.min(LINE_SLOTS, Math.floor(area.d / fp.l));
  const cap = Math.max(0, Math.min(geomDepth, dims.laneDepthMax));
  const usedW = count * fp.w + Math.max(0, count - 1) * LANE_GAP;
  const x0 = area.x + (area.w - usedW) / 2;
  const lanes = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + i * (fp.w + LANE_GAP) + fp.w / 2;
    // physical slot f counted from the front; sim slot s (0 = first stored) sits deepest
    const slots = Array.from({ length: cap }, (_, s) => {
      const f = cap - 1 - s;
      return { x, z: -(f * fp.l + fp.l / 2), w: fp.w, l: fp.l };
    });
    lanes.push({ id: `${idPrefix}${i + 1}`, room: area.id, x, cap, geomDepth, slots });
  }
  return { count, cap, geomDepth, lanes };
}

export function computeLayout(input = {}) {
  const dims = { ...DEFAULT_DIMS, ...input };
  const fp = footprint(dims.orientation);
  const d = dims.depth;

  let x = 0;
  const rooms = dims.roomWidths.map((w, i) => {
    const room = { id: `R${i + 1}`, n: i + 1, x, w, d, z: -d };
    x += w + COLUMN;
    return room;
  });
  const [r1, r2, r3] = rooms;
  r1.useKey = "r1";
  r2.useKey = "r2";
  r3.useKey = "r3";

  const band1 = bandGrid(r1, dims, fp, "band");
  const band2 = bandGrid(r2, dims, fp, "stack");
  const store3 = storageLanes(r3, dims, fp, "L");

  // Lines are 4 pallets deep from the front. Behind them a drive-through passage runs across all rooms
  // and into outbound, so every line can be reached from the front aisle and from the back.
  const lineDepth = Math.min(d, LINE_SLOTS * fp.l);

  // Outbound: starts straight after Room 3, no walkway in between.
  const W = dims.walkway;
  const outbound = { id: "OUT", x: r3.x + r3.w, w: dims.outboundW, d, z: -d };

  let expansion = null;
  let extra = { count: 0, lanes: [] };
  if (dims.extraLanes > 0) {
    const w = dims.extraLanes * (fp.w + LANE_GAP) - LANE_GAP;
    expansion = { id: "NEW", n: 4, x: outbound.x + outbound.w + W, w, d, z: -d, useKey: "proposed", proposed: true };
    extra = storageLanes(expansion, dims, fp, "N");
  }

  const backPassage = { x0: r1.x - W, x1: outbound.x + outbound.w, z0: -d, z1: -lineDepth };

  // Spare-machine bay: outside Room 1's left wall (the wall is a full COLUMN thick), along the 4-deep lines.
  // A narrow strip against the wall so the corridor trucks (x = dx1 + 3.4) keep their lane.
  const bayX1 = r1.x - COLUMN;
  const bay = {
    id: "bay",
    x: bayX1 - BAY_W,
    w: BAY_W,
    z: -lineDepth,
    d: lineDepth,
    labelKey: "bay",
    // 1.0 m long x 0.4 m deep locker against the wall, at the front end of the bay (x, z = centre)
    closet: { x: bayX1 - 0.2, z: -0.15 - 0.5, w: 0.4, l: 1.0, h: 1.9 },
    // where machine C parks when it is not in use: the back end of the bay
    spareSpot: { x: bayX1 - BAY_W / 2, z: -lineDepth + 1.0 },
  };

  // Banding machines: small mobile units, parked just in front of the first line (they work in the 1.1 m gap,
  // which the trucks also drive through). C is the peak machine: in use it works Room 1's second line next to A,
  // otherwise it waits in the bay (park).
  const parkX = (g, room) => (g.spots.length ? g.spots[0].x : room.x + room.w / 2);
  const c1 = band1.spots.find((s) => s.col === 1);
  const machines = [
    { id: "A", room: "R1", x: parkX(band1, r1), z: 0.5 },
    { id: "B", room: "R2", x: parkX(band2, r2), z: 0.5 },
    { id: "C", room: "R1", x: c1 ? c1.x : r1.x + r1.w - 0.6, z: 0.5, park: { ...bay.spareSpot } },
  ];

  // Layout (user-confirmed, plan view, x = right, +z = down the screen):
  //   [service]  | ROOM 1 | ROOM 2 | ROOM 3 | OUTBOUND     <- back passage behind the 4-deep lines
  //   ===== front aisle =====
  //   DECANT (one line, conveyor beside it)   W   PICK AREA (below the rooms)
  const frontZ = Math.max(dims.aisle + 1.8, W); // where decant + pick start (room labels/dims sit in between)

  // Decant: 13 places, ONE per destination (built 3, then 4, then 3 again), split over two facing lines:
  // destinations alternate sides (A, B, A, ...) so the active ones use both. Pallets are turned 90° (long side
  // along x). From the left: line B, decanter, tote conveyor in the middle, decanter, line A. Trucks pick up
  // line A from the walkway on the right and line B from the outer truck lane on the left.
  const gap = dims.decantGapPallets * fp.w;
  const pitch = fp.w + gap;
  const perLine = Math.ceil(DECANT_POSITIONS / 2);
  const lineLen = perLine * pitch - gap;
  const decantW = 0.2 + fp.l + DECANT_WORK + CONVEYOR_W + DECANT_WORK + fp.l + 0.2;
  const dx1 = r1.x - W; // right edge of decant (a walkway left of the pick area)
  const dz0 = frontZ; // top edge of decant
  const decantD = lineLen + 0.4;
  const dx0 = dx1 - decantW;
  const decant = {
    x: dx0,
    w: decantW,
    z: dz0,
    d: decantD,
    positions: [],
    conveyor: { x: dx0 + 0.2 + fp.l + DECANT_WORK, w: CONVEYOR_W, z: dz0 + 0.2, d: lineLen },
    pickX: dx1 + 1.1, // line A pickup (walkway side)
    outerX: dx0 - DECANT_OUTER / 2, // line B pickup (outer truck lane)
  };
  for (let i = 0; i < DECANT_POSITIONS; i++) {
    const line = i % 2 ? "B" : "A";
    const k = Math.floor(i / 2);
    const pz = dz0 + 0.2 + k * pitch + fp.w / 2;
    const px = line === "A" ? dx1 - 0.2 - fp.l / 2 : dx0 + 0.2 + fp.l / 2;
    // h: what is on the place right now; the cycle is 3 -> 4 -> 3 ...
    decant.positions.push({ dest: i, line, slot: k, h: k % 2 ? 4 : 3, x: px, z: pz, w: fp.l, l: fp.w });
  }

  // Empty pallets + trash cans: in front of (above) the decant, left of Room 1, a walkway away from both.
  // Aligned with the rooms: z = -d ... 0, so its top and bottom edges line up with the room back wall and fronts.
  const service = { id: "service", x: decant.x, w: decant.w, z: -d, d, labelKey: "service" };

  // Table area: in front of the decant (its top end, towards the rooms), a small zone (table + 2 stools; DJ Moussa
  // when the easter egg is on). The walkway's blue tape runs on the far side of it.
  const TABLE_ZW = 2.6, TABLE_ZD = 1.8;
  const tz = dz0 - 0.2 - TABLE_ZD;
  const tcx = decant.x + decant.w / 2;
  const table = {
    id: "table",
    x: tcx - TABLE_ZW / 2,
    w: TABLE_ZW,
    z: tz,
    d: TABLE_ZD,
    cx: tcx,
    cz: tz + TABLE_ZD / 2,
    desk: { w: 1.6, l: 0.8 }, // the table itself, centred in the zone
    labelKey: "table",
  };

  const storage = [...store3.lanes, ...extra.lanes];
  const totalW = expansion ? expansion.x + expansion.w : outbound.x + outbound.w;

  // Pick area: in front of the rooms, across the aisle. Not part of the banding operation.
  const picks = [{ id: "front", x: r1.x, w: totalW - r1.x, z: frontZ, d: Math.max(dims.pickDepth, decant.d) }];
  const pick = picks[0];
  const bottomZ = frontZ + Math.max(dims.pickDepth, decant.d);

  // Vehicle lanes: blue floor tape on the borders of every path the trucks may use.
  const a = dims.aisle;
  const svEnd = service.z + service.d;
  const laneLines = [
    // front aisle (room fronts and pick side)
    [bay.x - 0.06, 0.06, totalW, 0.06], // starts at the bay: the corridor stays open into the aisle
    [r1.x, a, totalW, a],
    // back passage behind the lines (through the rooms into outbound)
    [bay.x - 0.06, -lineDepth - 0.06, outbound.x + outbound.w, -lineDepth - 0.06], // corridor stays open into the passage
    [r1.x - W, -d + 0.06, outbound.x + outbound.w, -d + 0.06],
    // left corridor between service/decant and Room 1 / pick area
    [dx1, -d + 0.06, dx1, svEnd],
    // corridor's right border along the spare-machine bay + closet (closes it off from the corridor)
    [bay.x - 0.06, -lineDepth - 0.06, bay.x - 0.06, 0.06],
    [dx1, table.z - 0.15, dx1, bottomZ],
    [r1.x, a, r1.x, bottomZ],
    // walkway between service and decant
    [dx0 - DECANT_OUTER, svEnd, dx1, svEnd],
    [dx0, table.z - 0.15, dx1, table.z - 0.15], // beyond the table area in front of the decant
    [dx0, table.z - 0.15, dx0, dz0],
    // outer truck lane left of the decant (line B pickup)
    [dx0 - DECANT_OUTER, svEnd, dx0 - DECANT_OUTER, dz0 + decantD],
    [dx0, dz0, dx0, dz0 + decantD],
  ];

  // Truck loop (yellow pallet truck + long double truck share it): decant -> Room 1 (through the machine
  // gap) -> back passage -> Room 2 (in from the back) -> front aisle -> outbound -> back passage -> decant.
  const zA = a * 0.5;
  const zB1 = -lineDepth - (d - lineDepth) * 0.3; // eastbound in the back passage
  const zB2 = -d + (d - lineDepth) * 0.3; // westbound
  const xu = dx1 + 3.4; // up the corridor (loaded)
  const xd = decant.pickX; // down the corridor, beside the decant places
  const zPick = dz0 + 0.2 + 2 * pitch + fp.w / 2;
  const outC = outbound.x + outbound.w / 2;
  const g1 = band1.gapX, g2 = band2.gapX;
  // each stop: [x, z, load on the leg that starts here: null | "pallet" | "stack", event at this point]
  const loop = [
    [xd, zPick, "pallet", "pick"],
    [xu, zPick, "pallet"],
    [xu, zA, "pallet"],
    [g1, zA, "pallet"],
    [g1, -1.4, null, "drop"],
    [g1, zB1, null],
    [g2, zB1, null],
    [g2, -1.4, "stack", "pick"],
    [g2, zA, "stack"],
    [outC, zA, "stack"],
    [outC, -1.6, null, "drop"],
    [outC, zB2, null],
    [xd, zB2, null],
  ];
  const tracks = {
    loop: loop.map(([x, z, load, at]) => ({ x, z, load, at })),
  };

  // Pallet flows (forklift + truck routes) as floor polylines [[x, z], ...]. Aisle lanes at three depths.
  const zFa = a * 0.3, zFb = a * 0.68, zFc = a * 0.88;
  const inR = -0.6; // where a route enters a room
  const r1R = r1.x + r1.w - 0.45, r1RR = r1.x + r1.w - 0.25;
  const r2L = r2.x + 0.3, r2LL = r2.x + 0.55, r2R = r2.x + r2.w - 0.3;
  const r3In = r3.x + r3.w * 0.45, r3Out = r3.x + r3.w * 0.25;
  const flows = [
    { id: "decant", n: 1, labelKey: "decant", pts: [[xd, zPick + 1.2], [xd, zFa], [g1 - 0.2, zFa], [g1 - 0.2, inR]] },
    { id: "store", n: 2, labelKey: "store", pts: [[r1R, inR], [r1R, zFa + 0.35], [r3In, zFa + 0.35], [r3In, inR]] },
    { id: "pair", n: 3, labelKey: "pair", pts: [[r3Out, inR], [r3Out, zFb], [r2LL, zFb], [r2LL, inR]] },
    { id: "direct", n: 3, labelKey: "direct", pts: [[r1RR, inR], [r1RR, zFb - 0.3], [r2L, zFb - 0.3], [r2L, inR]] },
    { id: "out", n: 4, labelKey: "out", pts: [[r2R, inR], [r2R, zFc], [outC + 0.4, zFc], [outC + 0.4, inR - 1.5]] },
    { id: "out-back", n: 4, dashed: true, labelKey: "outBack", pts: [[g2 + 0.25, -lineDepth + 0.3], [g2 + 0.25, zB1 - 0.5], [outC - 0.6, zB1 - 0.5], [outC - 0.6, -lineDepth + 0.6]] },
  ];
  return {
    dims,
    fp,
    rooms: expansion ? [...rooms, expansion] : rooms,
    band: { r1: band1, r2: band2 },
    storage, // sim lanes, in order — sim lane index i maps to storage[i]
    caps: storage.map((l) => l.cap),
    capacity: storage.reduce((s, l) => s + l.cap, 0),
    geomCapacity: storage.reduce((s, l) => s + l.geomDepth, 0),
    lineDepth,
    backPassage,
    laneLines,
    tracks,
    machines,
    decant,
    outbound,
    pick,
    picks,
    service,
    walkways: [
      { id: "decant-pick", x: dx1 + W * 0.62, z: frontZ + decant.d / 2, rot: Math.PI / 2, labelKey: "walkwayM", m: +W.toFixed(1) },
      { id: "service-decant", x: decant.x + decant.w / 2, z: (svEnd + table.z - 0.15) / 2, rot: 0, labelKey: "walkwayM", m: +(table.z - 0.15 - svEnd).toFixed(1) },
      { id: "back", x: (r1.x + r2.x + r2.w) / 2, z: -d + 0.45, rot: 0, labelKey: "walkwayBack" },
    ],
    flows,
    bay,
    table,
    bounds: { minX: decant.x - DECANT_OUTER, maxX: totalW, minZ: -d, maxZ: bottomZ },
  };
}

// Destination lines: which destination owns each room line, for the floor colours.
// Room 3 (and proposed) lanes are split into contiguous blocks over the active destinations.
// On quiet days (<= BAND_ROOMS_DEST_MAX active) the Room 1 and Room 2 lines get a destination as well.
// `reserved` ({ laneId: dest }) pins lines to a destination; the free lines are split over the active
// destinations that have no pinned line (or over all of them when every destination has one).
// Returns { store: [dest per storage lane], band: { [spotLineKey "R1-0"]: dest }, pinned: [bool per lane] }.
export function assignLines(layout, activeDests, reserved = {}) {
  const n = Math.max(1, activeDests | 0);
  const pin = layout.storage.map((l) => (reserved[l.id] != null && reserved[l.id] < n ? reserved[l.id] : null));
  const pinnedDests = new Set(pin.filter((d) => d != null));
  let pool = Array.from({ length: n }, (_, d) => d).filter((d) => !pinnedDests.has(d));
  if (!pool.length) pool = Array.from({ length: n }, (_, d) => d);
  const freeIdx = pin.map((d, i) => (d == null ? i : -1)).filter((i) => i >= 0);
  const store = pin.slice();
  freeIdx.forEach((li, j) => {
    store[li] = pool[Math.min(pool.length - 1, Math.floor((j * pool.length) / Math.max(1, freeIdx.length)))];
  });
  const band = {};
  if (n <= BAND_ROOMS_DEST_MAX) {
    let k = 0;
    for (const [room, grid] of [["R1", layout.band.r1], ["R2", layout.band.r2]])
      for (let c = 0; c < grid.cols; c++) band[`${room}-${c}`] = k++ % n;
  }
  return { store, band, pinned: pin.map((d) => d != null) };
}

// Destination paths: thin floor lines in the destination colour from its decant place to the room line(s) it
// owns (see assignLines). Each destination gets its own offset so the lines run side by side.
// Line A places leave on the walkway side; line B places go round the outer truck lane first.
// Returns [{ d, paths: [[[x, z], ...], ...] }] for the active destinations.
// With `back: true` every owned storage block also gets the big-4 route: down the walkway between the
// trash cans and Room 1, along the back passage behind the rooms, to the back end of the line.
// `ends[i]` says whether paths[i] is the "front" or the "back" route.
export function destPaths(layout, activeDests, owners = null, { back = false } = {}) {
  const { decant, service, storage, band, lineDepth } = layout;
  const own = owners || assignLines(layout, activeDests);
  const dx1 = decant.x + decant.w;
  const svEnd = service.z + service.d;
  const step = 0.08;
  const out = [];
  for (const p of decant.positions) {
    if (p.dest >= activeDests) continue;
    const k = p.dest;
    const cx = dx1 + 0.3 + k * step;
    const fz = 0.3 + k * step;
    let trunk;
    if (p.line === "B") {
      const ox = decant.x - 0.3 - k * step;
      const wz = svEnd + 0.4 + k * step;
      trunk = [[p.x - p.w / 2, p.z], [ox, p.z], [ox, wz], [cx, wz], [cx, fz]];
    } else {
      trunk = [[p.x + p.w / 2, p.z], [cx, p.z], [cx, fz]];
    }
    const front = [];
    const backs = [];
    // first line of each block of lines this destination owns
    own.store.forEach((d, i) => {
      if (d === k && own.store[i - 1] !== k) {
        const tx = storage[i].x - 0.25 + (k % 3) * 0.12;
        front.push(tx);
        if (back) backs.push(tx);
      }
    });
    for (const [room, grid] of [["R1", band.r1], ["R2", band.r2]])
      for (let c = 0; c < grid.cols; c++)
        if (own.band[`${room}-${c}`] === k) {
          const s = grid.spots.find((sp) => sp.col === c);
          if (s) front.push(s.x);
        }
    const zb = -lineDepth - 0.45 - k * step; // own lane in the back passage
    const paths = [
      ...front.map((tx) => [...trunk, [tx, fz], [tx, -0.15]]),
      ...backs.map((tx) => [...trunk, [cx, zb], [tx, zb], [tx, -lineDepth - 0.15]]),
    ];
    out.push({ d: k, paths, ends: [...front.map(() => "front"), ...backs.map(() => "back")] });
  }
  return out;
}
