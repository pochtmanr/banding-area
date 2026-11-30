// Who owns each room line right now, for floor colours, destination paths and the "follow" panel.
//   - Pinned (reserved) lines always belong to their destination.
//   - Before playback starts (step 0): the planned split (assignLines) for the destination rules.
//   - During playback: the live state of the recorded run (lane tag, else the destination of its front pallet),
//     so colours always match the pallets you see.
import { useMemo } from "react";
import { assignLines } from "../layout/compute.js";
import { useStore } from "./store.js";

const RULES = new Set(["dest", "dest-fb", "best"]);

export function ownersAt(layout, activeDests, reserved, strategy, snap) {
  const plan = assignLines(layout, activeDests, reserved);
  if (!snap) {
    if (RULES.has(strategy)) return plan;
    return { store: plan.store.map((d, i) => (plan.pinned[i] ? d : null)), band: {}, pinned: plan.pinned };
  }
  const store = layout.storage.map((_, i) => {
    if (plan.pinned[i]) return plan.store[i];
    const tag = snap.tags?.[i];
    const m = tag && /^(?:d|pin)(\d+)$/.exec(tag);
    if (m) return +m[1];
    const occ = snap.lanes?.[i] || [];
    if (!occ.length) return null;
    return occ.reduce((a, b) => (b.slot < a.slot ? b : a)).d;
  });
  const band = {};
  (snap.r1 || []).forEach((occ, c) => {
    if (occ.length) band[`R1-${c}`] = occ[0].d;
  });
  return { store, band, pinned: plan.pinned };
}

export function useOwners(layout, activeDests, playback) {
  const reserved = useStore((s) => s.reserved);
  const strategy = useStore((s) => s.strategy);
  const step = useStore((s) => s.step);
  const snap = step > 0 ? playback?.snapshots?.[Math.min(step, playback.snapshots.length) - 1] : null;
  return useMemo(() => ownersAt(layout, activeDests, reserved, strategy, snap), [layout, activeDests, reserved, strategy, snap]);
}
