# Session 1: Static scene - Requirements

Core rules (mood, subject, proportions, UI, performance) are in `.kiro/steering/product.md` and `.kiro/steering/structure.md`.

## Introduction

A runnable browser scene of Victoria Harbour at night. Nothing moves except the camera. The goal of this session is composition and proportions.

## Requirements

### R1. Composition

1. The water SHALL take a large share of the frame: at least 45% of the frame height between the far shoreline and the near quay, in the default view (`harbour.framing()`).
2. The harbour SHALL read as a wide harbour, not a river: the shores are 225 units apart, and the ferry is small in the middle distance. The two shores SHALL read as separate city waterfronts.
3. The skyline SHALL be the largest visual mass in the default view.
4. The palette SHALL be deep blue-green on a dark background. No pure white and no large bright areas.

### R2. Far shore

1. The skyline SHALL have varied building heights, lit windows (unlit windows are not drawn), and rooftop details.
2. The skyline SHALL be recognisably Hong Kong Island, left to right as seen from Tsim Sha Tsui, from simple geometry:
   - Two IFC: a tall tower that tapers into a sloped crown with stepped tiers and a spire, outlined in gold. It is the tallest building. One IFC stands next to it.
   - Bank of China Tower: four triangular columns of different heights, with X-braces drawn as lit lines on the walls.
   - Central Plaza: a triangular tower with a stepped pyramid roof and a spire, lit in three colours.
   - The Hong Kong Observation Wheel on the Central waterfront, with a lit rim, spokes and cabins.
3. Some ordinary buildings SHALL have coloured light outlines (green, pink, gold) along their edges.
4. Hills SHALL stand behind the skyline with a clear Victoria Peak summit and a cluster of lights on top. Strings of small lights SHALL lie on the hill surface, some in red, green and gold.

### R3. Near shore

1. The promenade SHALL have a quay edge, a railing and lamp posts with lit bulbs.
2. A cream clock tower with lit clock faces and a pyramid top SHALL stand on the promenade (the Tsim Sha Tsui Clock Tower).
3. The scene SHALL contain exactly one Christmas tree, on the promenade, with a star and coloured lights.

### R4. Proportions

1. The tree SHALL be no taller than the median mid-rise building.
2. The tree SHALL be at most 40% of the shortest skyline tower and at most 20% of the tallest building.
3. The tree SHALL be at least 1.8 times the height of a lamp post.
4. The clock tower SHALL be taller than the tree and shorter than half the tallest building.
5. The heights SHALL be measured from the built geometry and reported by `harbour.proportions()`. The on-screen size of the tree against the tallest tower SHALL be reported by `harbour.framing()`.

### R5. Ferry

1. A Star Ferry SHALL float between the shores: green and white, a double-ended low-poly hull, two decks with lit windows. It SHALL be static.

### R6. Water

1. The water SHALL be dark with faceted shading.
2. There SHALL be subtle light streaks under the skyline, and spill from the tree and the lamps. The streaks SHALL read as vertical in the default view.
3. There SHALL be no post-processing.

### R7. Camera

1. The camera SHALL be orthographic, at about 12 degrees azimuth and 24 degrees elevation, low enough that the harbour dominates the middle of the frame.
2. The user SHALL be able to orbit (left drag), pan (right drag, limited) and zoom (wheel).
3. Elevation SHALL stay between 12 and 62 degrees, azimuth within 62 degrees of straight on, zoom between 0.7 and 4, so the camera cannot go under or near the water.
4. The view SHALL stay fitted when the window is resized.

### R8. UI

1. The only text SHALL be one dim caption, plus a dim stats line when `?stats` is in the address.
2. No element SHALL be bright or white.

### R9. Performance

1. The scene SHALL use at most about 20 draw calls and 50,000 triangles.
2. The scene SHALL draw only when the camera moves or the window changes.
3. Repeated geometry SHALL be merged or instanced.

## Out of scope

Falling snow, the ferry crossing, clicking the tree, music, any animation. These are Session 2.

## Acceptance test

1. `npm run dev`, open http://localhost:5173/?stats. The scene appears with no console errors. The stats line shows 14 draw calls.
2. Water fills the middle of the frame, the Island skyline with the Peak behind it fills the top, the promenade runs along the bottom with one small tree and a cream clock tower. From left to right on the skyline: One and Two IFC, the Wheel in front, Bank of China, Central Plaza.
3. Console: `harbour.proportions()` prints PASS for every row. `harbour.framing()` shows `waterSharePct` of at least 45 in all three columns and `treeVsTallest` below 0.2.
4. Drag to orbit down as far as it goes. The camera stops above the water. Scroll to zoom in and out and it stops at both ends.
5. Resize the window. The harbour stays in frame.
