# Banding Area: Facts

Single source of truth for the proposal. Update this file as facts are confirmed.
Items marked **TBD** still need a real number from the floor.

## Flow
1. **Station 1 (build):** totes come in and products are put on pallets. Each destination gets a 3-layer pallet ("3") and a 4-layer pallet ("4"). The pallet is closed in the system.
2. **Double stacker:** takes the closed pallet to the banding area.
3. **Banding area:** the bottleneck. 2 banding machines, 3 people.
4. **Outbound:** finished 2-level (phase 2) units are shipped.

## Destinations and arrivals
- 13 destinations exist in the system; 5–7 are active in practice.
- Each active destination gets one pallet about every 5 min, normally a 3 then a 4.
- At 6 active destinations that is about **72 pallets/hr**, which makes about **36 finished stacks/hr**.
- Sometimes the same type arrives twice in a row for one destination (3, 3 or 4, 4). The extra pallet waits for its partner and takes up a spot.
  - How often: **TBD**
  - How long it waits: **TBD**

## Work per destination pair
1. Band the 3 on its own.
2. Band the 4 on its own.
3. Double stacker lifts the 4 onto the 3 and lines them up.
4. Band the stack together into one unit, which goes to outbound.

| Step | Time |
|---|---|
| Band (single or stack) | 2–3 min |
| Double stacker organise / move | 1–2 min, longer when the pallet is far away or blocked |

## The real pain: digging
- Pallets of different destinations and heights end up stored in front of each other.
- Example: a DUS4 pallet stands between FRA7 4-layer pallets and SCN2 3-layer pallets. To get the DUS4 out:
  1. Move the SCN2 away.
  2. Come back and take the DUS4.
  3. Place it.
  4. Put the SCN2 back (safety rules).

  That is 4 moves instead of 1.
- Drivers from station 1 can bring several destinations in one drop.

## People
- **Bander A:** bands single pallets.
- **Bander B:** bands 2-level stacks.
- **Double stacker (me, walk-behind, no roof; I walk with it):** moves pallets, stacks the 4 onto the 3, lines them up, keeps the area organised.

## Transport (confirmed)
- **Pallet truck (yellow):** carries one pallet or one finished stack. Cannot put one pallet on another.
- **Long truck:** long forks, carries two pallets or two stacks in a row.
- Both bring pallets from decant and take finished stacks to outbound. 1 long truck covers decant to banding for 4–5 destinations, so usually 2; all drive at the same speed.
- Vehicle lanes are marked with blue floor tape on the borders of every path.

## Banding machines
- Small, rounded, red mobile units. They work in the 1.1 m gap between lines.
- **Floor rule (confirmed):** 1 banding machine covers **3** active destinations; never more than **3** machines (the most the area takes), so 3 machines cover up to 9 destinations.
  - A works Room 1, B works Room 2, C (the peak machine) works Room 1's second line next to A.
  - Not in use: B stays at its spot on standby; C waits in the **spare-machine bay**.
- The planner's capacity comes from these floor rules: a machine at its full share (3 destinations) runs at 85% load. Past 9 destinations the area is over capacity even with all 3. (The 2–3 min banding time is kept for reference only.)

## Machine floor rules (confirmed, drive "Needed" and "Auto" in Settings → Machines)
- Banding machine: 1 per 3 active destinations, at most 3.
- Double stacker: 1 is enough up to 8 active destinations.
- Long truck: 1 is enough from decant to banding for 4–5 active destinations (planner uses 5).

## Spare-machine bay and closet
- Room 1's left wall is a full wall like the Room 1/2 divider (columns full depth, wall along the 4-deep lines; the back passage stays open).
- Outside it, in the left corridor, a 0.8 m wide taped bay runs along the lines (clear of the trucks driving up the corridor). It holds machine C and a **1.0 × 0.4 m closet** (about 1.9 m tall) against the wall.

## Empty pallets + trash cans
- The zone left of Room 1 lines up with the rooms: from the back wall to the room fronts (z = −depth … 0). The walkway to the decant starts at the room front line.

## Table area
- A small table area (table + 2 stools) in front of the decant (its top end, towards the rooms), inside the walkway tape. Shown only with the DJ Moussa easter egg on; clicking the DJ opens his YouTube set.

## Rooms
| Room | Width | Use today | Spots | Notes |
|---|---|---|---|---|
| 1: main banding | **4.50 m** | banding + storage | 2 rows × 4 workable; up to 16 if doubled | Doubled spots are storage only. |
| 2: small | **3.70 m** | building 2-level stacks | 2 lines × 4 stacks = 8 | |
| 3: big | **9.35 m** | storage | ~10, packed with no gaps | Storage only, no banding. |

- Rooms sit side by side (1, 2, 3, left to right), separated by columns. All storage faces the same way: the double stacker aisle is in front.
- **Every line holds 4 pallets, packed with no gaps** (confirmed). Rooms 1 and 2 keep the 1.1 m machine gap between lines only.
- Rooms are open front **and back**: a passage behind the lines runs through all rooms into outbound. Trucks can drive between lines (the machine gap in Rooms 1/2, or any empty line in Room 3).
- Outbound starts straight after Room 3 (no walkway between).
- Lines can be coloured by destination; on days with only 2–3 destinations, Room 1 and 2 lines get a destination too.
- Room depth: all rooms have the same depth. Value: **TBD** (the app uses 8 m until confirmed).
- Pallets: **EUR 1.2 × 0.8 m**. Which side faces the aisle: **TBD** (the app has a toggle).

## Banding spacing (confirmed)
- **1.1 m** between pallets so the banding machine can pass.
- **0.45 m** machine tongue: the minimum gap from a wall to the first bandable pallet. Closer to the wall and the machine can't work.
- Result: Room 1 fits **2** bandable columns (0.45 + 0.8 + 1.1 + 0.8 + 0.45 = 3.6 m; a third would need 5.05 m). Room 2 fits 2 (short face) or 1 (long face).

## Decant area
- Placed diagonally behind and to the left of Room 1 (grid −1,−1 if Room 1 is 1,1).
- **13 places, one place per destination, split over two facing lines** (confirmed; the app alternates A, B, A...). Each place builds a 3, then a 4, then a 3 again.
- A tote conveyor runs down the middle between the two lines; decanters stand either side of it.
- Only the active destinations (5–7 in practice) are in use. The app has a toggle for 5–13.
- Fixed constraints (machine positions, fire lanes, walkways, rules): **TBD**

## The actual pain (TBD: confirm)
- Not enough space. Duplicates and waiting pallets block working spots.
- Possibly: queueing back to station 1, blocked aisles, extra double stacker moves, missed trucks, safety.

## Placement study (src/sim/placement.js, 5 seeds × 2000 pallets, real routes on the default layout)
| Rule | Moves / stack | Metres / stack | Digging |
|---|---|---|---|
| Anywhere (today) | 3.14 | 73 | 5.8% |
| One line per destination, front only | 3.00 | 62 | 0% |
| Fixed line, small 3s front / big 4s back | 3.00 | 98 | 0% |
| **Recommended: destination ends + first 3 waits in Room 2** | **2.81** | **52** | **0%** |
- 3 front / 4 back never saves a move: with pair first a destination never has both heights waiting at once.
- The open back end matters when lines run short: two destinations share a line, one per end.
- Quiet days (≤ 3 destinations): use the Room 1 lines too (42 m per stack).
- Storage never filled (peak 13–20 of 44 spots), so extra storage lines don't help the double stacker.
- Lines per destination: ends = min(ceil(min(mix, 4) / 2), floor(2 × lines / destinations)). Run length doesn't matter.
- **TBD:** can a double stacker pass through the 1.1 m machine gap? (The study assumes no: it crosses front to back only at the left corridor or through outbound.)
