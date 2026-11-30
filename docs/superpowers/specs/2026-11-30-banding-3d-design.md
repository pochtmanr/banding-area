# Banding Area: interactive 3D proposal app (Vite + React + R3F, static site on a VM)

## Context
`/Volumes/RomanSSD/banding-area` has 3 files: `facts.md` (source of truth), `plan.html` (static draft proposal with an SVG layout and a simulator table) and `sim.js` (a pure, seeded storage simulator with 3 strategies: anywhere, height lines, destination lines + pair first). The user wants a polished app to show their **bosses**, with the goal of **getting approval for more resources** (space / machine / people). It needs: a to-scale Three.js model of the rooms, animated scenarios, print, desktop + mobile, and one strict design system (pill buttons, rounded corners that share the same centre point).

## Decisions (from the user)
- Stack: **Vite + React + @react-three/fiber + drei**, built to `dist/` and served as a static site by nginx on the VM at https://banding.physics.it.com/. No backend, no Vercel.
- Pallet: **EUR 1.2 × 0.8 m**. Which face meets the aisle is unknown → **toggle** (short / long), default short.
- Rooms (widths): **R1 4.5 m, R2 3.7 m, R3 9.35 m**, left to right, divided by columns. All storage faces the same way (forklift aisle at the front).
- Depth: all rooms share one depth, value **not given** → default **8.0 m, editable, marked "to confirm"**.
- Banding geometry: **1.1 m** between pallets for the machine; machine tongue **0.45 m** = minimum gap from wall to the first bandable pallet. Storage-only lines can be packed tight.
- Decant area: grid (-1,-1) relative to R1 (1,1) = **behind and to the left of R1**, diagonal to its corner. It is **two facing lines with an aisle between, 13 destination positions per line** (a pallet on each side per destination, 26 positions in total). This is where pallets are built (station 1).
- **Active-destinations toggle (5–13, default 6):** per-destination chips light up the active decant positions and dim the inactive ones. The same number drives the sim (`dests`), the arrival rate (active × 12 pallets/hr) and the storage-lines need, so the whole layout, logic and KPIs adapt live. Destination codes are editable labels (default D01…D13).
- App leads with **capacity / bottleneck** (72 pallets/hr against machine time and spots), with the zero-digging rules as supporting evidence.

## Approach
Keep `sim.js` as the engine and port it to an ES module (`src/sim/engine.js`) with **no logic changes**. Add an event log (`store`, `fetch`, `dig`, `stack`, `overflow`) so the 3D view can replay each move. A pure **layout engine** (`src/layout/compute.js`) turns the dimensions and rules into pallet slots. Every count (lanes, depth, capacity) comes from the geometry, never from hard-coded numbers, so editing a dimension updates the model, the sim and the KPIs together.

Layout math (example, short face, both walls 0.45 m):
- R1 bandable: 0.45+0.8+1.1+0.8+0.45 = 3.6 m → 2 banding lines (3 would need 5.05 m). Long face: 0.45+1.2+1.1+1.2+0.45 = 4.4 m → 2.
- R2 3.7 m: 3.6 m → 2 banding lines (stack + band).
- R3 9.35 m storage packed: ⌊9.35/0.85⌋ ≈ 11 lines (short face) / 7 (long face). Depth per line = ⌊(depth − aisle clearance)/pallet length⌋.
- Shown on screen as dimensioned overlays, so bosses can see why capacity is capped.

## App structure
```
banding-area/
  index.html, vite.config.js, package.json
  facts.md (update: tongue 0.45 m, gap 1.1 m, room widths, decant)
  legacy/plan.html, legacy/sim.js (kept for reference)
  docs/superpowers/specs/2026-11-30-banding-3d-design.md
  src/
    main.jsx, App.jsx
    styles/tokens.css    – design tokens: colours, spacing, --py/--px/--pill, radii
    styles/app.css, styles/print.css
    sim/engine.js        – ported sim.js + event log (unit tested against legacy output)
    layout/compute.js    – dimensions → slots/lanes/capacity (unit tested)
    state/store.js       – zustand: dims, orientation, scenario, playback, sim params
    scene/Scene.jsx      – Canvas, ortho/persp camera toggle, soft shadows, OrbitControls
    scene/Rooms.jsx, Pallet.jsx (instanced), Forklift.jsx, Machine.jsx, Labels.jsx, Dimensions.jsx
    scene/Playback.jsx   – turns sim events into tweened forklift/pallet moves
    ui/Shell.jsx         – top bar, side panel (desktop) / bottom sheet (mobile)
    ui/KpiStrip.jsx      – pallets/hr, machine load %, peak waiting vs spots, dig moves saved
    ui/ScenarioPicker.jsx, ui/Settings.jsx (dimensions, orientation), ui/SimControls.jsx
    ui/PrintView.jsx     – A4 landscape report: static plan render + KPIs + rules + to-confirm list
```

## Scenarios (preset sim + layout configs)
1. **Today**: anywhere free, current room use → digging animation, blocked drop row.
2. **Rules only**: destination lines + pair first, same space → 0 digging, but shows peak/overflow at 72/hr.
3. **Peak hour**: 7 destinations, runs of 7 → overflow / machine-load warning (the resource ask).
4. **With resources**: +1 machine or + storage lines (editable) → bottleneck cleared.
Each one has play/pause/step/speed controls and a scrubber, and the camera moves between preset views.

## Design system
- Tokens in `tokens.css`. Pill (typos in the paste fixed):
  `--py:.5em; --px:1em; --pill:calc(var(--py) + .5lh); --r:var(--pill); padding:var(--py) var(--px); gap:max(var(--py), var(--px) - (1lh - 1cap)/2); border-radius:var(--r);`
- **Shared-centre rule**: nested surfaces use `--r-inner: max(0px, calc(var(--r-outer) - var(--pad)))`, applied to card → panel → control → pill.
- Look: calm industrial/professional, warm neutral base + one amber accent (carried over from the draft), red/green only for status. System font stack plus tabular numerals for KPIs.
- Responsive: ≥1024 px = full-bleed canvas + floating side panel; <768 px = canvas on top + draggable bottom sheet, 44 px touch targets. Fullscreen button (Fullscreen API). `prefers-reduced-motion` → step mode with no tweening.
- Load the `frontend-design` skill (and check the impeccable skill page the user linked) before building the UI.

## Print
The "Print / PDF" button switches to `PrintView`. It renders the canvas to a PNG with `preserveDrawingBuffer` and `gl.domElement.toDataURL()`, with a top-down ortho view, and lays out an A4 landscape page with `@media print` and `@page { size: A4 landscape }`, then calls `window.print()`.

## Execution
1. Write the design spec to `docs/superpowers/specs/…`, then use superpowers:writing-plans → task plan.
2. Scaffold (`pnpm create vite`, add three, @react-three/fiber, @react-three/drei, zustand, vitest), move the legacy files.
3. In parallel with subagents (independent, separate folders): **A** sim port + layout engine + tests; **B** design tokens + Shell/UI components; **C** 3D scene (rooms, pallets, forklift, machines, dimensions).
4. I integrate: Playback, scenarios, KPIs, print, mobile. Then update `facts.md`.
5. Run on localhost (`pnpm dev`). Deploy to the VM (nginx, https://banding.physics.it.com/) only after the user says so.

## Verification
- `vitest`: the engine port matches legacy `sim.js` output for fixed seeds. Layout math is checked against the hand calculations above (2/2/11 lines).
- `pnpm build` passes. `pnpm dev` serves on localhost.
- Browser check (claude-in-chrome): desktop 1440, tablet 820 and mobile 390 widths. Each scenario plays. Editing dimensions re-flows the model. Fullscreen works. Print preview fits one A4 landscape page. No console errors.
- Report in the terminal with localhost URL + screenshots saved locally (no published artifact).

## Open (marked "to confirm" in the UI, editable)
Room depth (default 8 m) · pallet orientation · aisle width in front of rooms (default 3.5 m) · exact decant area size (default 4 × 3 m).
