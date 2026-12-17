# Session 1: Static scene - Requirements

Core rules (mood, subject, proportions, UI, performance) are in `.kiro/steering/product.md` and `.kiro/steering/structure.md`.

## Introduction

A runnable browser scene of Victoria Harbour at night. Nothing moves except the camera. The goal of this session is composition and proportions.

## Requirements

### R1. Composition

1. The water SHALL take a large share of the frame (at least a third of the height in the default view).
2. The far shore and the near shore SHALL be clearly separated by open water.
3. The skyline SHALL be the largest visual mass in the default view.
4. The palette SHALL be deep blue-green on a dark background. No pure white and no large bright areas.

### R2. Far shore

1. The skyline SHALL have varied building heights, lit windows (unlit windows are not drawn), and rooftop details.
2. The skyline SHALL include a stepped tower, a tall tapered tower and a tower under a four-sided pyramid roof, built from simple geometry.
3. Hills SHALL stand behind the skyline, with strings of small lights placed on the hill surface. Some strings use red, green and gold.

### R3. Near shore

1. The promenade SHALL have a quay edge, a railing and lamp posts with lit bulbs.
2. A clock-tower silhouette with lit clock faces SHALL stand on the promenade.
3. The scene SHALL contain exactly one Christmas tree, on the promenade, with a star and coloured lights.

### R4. Proportions

1. The tree SHALL be no taller than the median mid-rise building.
2. The tree SHALL be at most 40% of the shortest skyline tower and at most 20% of the tallest building.
3. The tree SHALL be at least 1.8 times the height of a lamp post.
4. The clock tower SHALL be taller than the tree and shorter than half the tallest building.
5. The heights SHALL be measured from the built geometry and reported by `harbour.proportions()`.

### R5. Ferry

1. A Star Ferry SHALL float between the shores: green and white, a double-ended low-poly hull, two decks with lit windows. It SHALL be static.

### R6. Water

1. The water SHALL be dark with faceted shading.
2. There SHALL be subtle light streaks under the skyline, and spill from the tree and the lamps. The streaks SHALL read as vertical in the default view.
3. There SHALL be no post-processing.

### R7. Camera

1. The camera SHALL be orthographic, at about 16 degrees azimuth and 35 degrees elevation.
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
2. Water fills the middle of the frame, the skyline fills the top, the promenade runs along the bottom with one small tree and a clock tower.
3. Console: `harbour.proportions()` prints PASS for every row.
4. Drag to orbit down as far as it goes. The camera stops above the water. Scroll to zoom in and out and it stops at both ends.
5. Resize the window. The harbour stays in frame.
