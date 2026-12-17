# Session 1: Static scene - Requirements

Core rules (mood, subject, proportions, UI, performance) are in `.kiro/steering/product.md` and `.kiro/steering/structure.md`.

## Introduction

A runnable browser scene of Victoria Harbour at night. Nothing moves except the camera. The goal of this session is composition and proportions.

## Requirements

### R1. Composition

1. The default view SHALL be a high oblique aerial view (about 42 degrees up) in which BOTH shores are inside the frame at once: the Tsim Sha Tsui promenade with the tree and the clock tower in the lower foreground, the harbour in the middle, the Hong Kong Island skyline with Victoria Peak behind it across the water. `harbour.framing()` reports `bothShoresInFrame: true`.
2. The shorelines SHALL be curves, not straight lines, and SHALL NOT be parallel. The Kowloon shore is a peninsula whose tip juts towards the Island at Tsim Sha Tsui and falls back on both sides. The Island shore is a long arc at an angle to it, bowing away at both ends, with small bulges for Wan Chai and Central. The harbour SHALL be narrowest in the middle (near Central and the tip) and at least twice as wide at both ends. `harbour.shores()` reports the width along the harbour and how much each shore bends.
3. The water SHALL be the shape between the two curves. Its share of the frame height is 30% or more at the narrowest point and more at the sides (`harbour.framing()`).
4. The skyline SHALL be the largest visual mass in the default view.
5. The palette SHALL be a natural night palette: deep blue sky and water, dark navy buildings, warm yellow-white windows, white and gold on the landmarks, green on the Star Ferry, red, gold and green on the Christmas decorations. There SHALL be no teal wash over the scene and no pink or magenta. Any haze is a subtle blue-grey.

### R2. Far shore

1. The skyline SHALL be dense: five rows of buildings about 9 units apart, each row following the curve of the Island shore with every building turned to face the water, taller towards the back so the mass climbs towards the hills, with lit windows (unlit windows are not drawn, mostly warm yellow and white) and rooftop details.
2. The skyline SHALL be recognisably Hong Kong Island, in the order seen from Tsim Sha Tsui facing south (Wan Chai on the left, Central on the right), from simple geometry:
   - Two IFC: a tall tower that tapers into a sloped crown with stepped tiers and a spire, outlined in gold. It is clearly the tallest building: at least 1.5 times the next tallest (86 against 52). One IFC stands next to it.
   - Bank of China Tower: four triangular columns of different heights, with X-braces drawn as lit lines on the walls.
   - Central Plaza: a triangular tower with a stepped pyramid roof and a spire, lit in gold and white.
   - The Hong Kong Observation Wheel on the Central waterfront, with a lit rim, spokes and cabins.
3. Some ordinary buildings SHALL have light outlines along their edges, mostly gold and white with a few red and green.
4. Hills SHALL stand behind the Island curve, with a clear Victoria Peak summit and a cluster of lights on top, and lower hills SHALL stand behind Kowloon. Strings of small lights SHALL lie on the hill surface, some in red, gold and green.

### R3. Near shore

1. The promenade SHALL wrap round the tip of the peninsula, with a quay edge, a railing strung with red, gold and green lights, and lamp posts with lit bulbs, all following the curve.
2. A cream clock tower with lit clock faces and a pyramid top SHALL stand on the tip (the Tsim Sha Tsui Clock Tower), facing the Island.
3. The scene SHALL contain exactly one Christmas tree, on the tip, with a star and red, gold, green and white lights.
4. Low and mid-rise Kowloon buildings SHALL stand behind the promenade on both flanks of the peninsula, leaving the tip open.

### R4. Proportions

1. The tree SHALL be no taller than the median mid-rise building.
2. The tree SHALL be at most 40% of the shortest skyline tower and at most 20% of the tallest building.
3. The tree SHALL be at least 1.8 times the height of a lamp post, and SHALL stay clearly visible in the lower foreground: a lit silhouette with a warm halo. Its size is not increased to do this.
4. The clock tower SHALL be taller than the tree and shorter than half the tallest building.
5. The heights SHALL be measured from the built geometry and reported by `harbour.proportions()`. The on-screen size of the tree against the tallest tower SHALL be reported by `harbour.framing()`.

### R5. Ferry

1. A Star Ferry SHALL float between the shores: green and white, a double-ended low-poly hull, two decks with lit windows. It SHALL be static.

### R6. Water

1. The water SHALL be dark with faceted shading.
2. There SHALL be light streaks under the skyline, mostly warm yellow with gold and white glints under the landmarks and outlined towers, and spill from the tree and the lamps. The streaks SHALL read as vertical in the default view.
3. A subtle blue-grey haze SHALL glow above the skyline and the hills.
4. There SHALL be no post-processing.

### R7. Camera

1. The camera SHALL be orthographic, at about 10 degrees azimuth and 42 degrees elevation.
2. The user SHALL be able to orbit (left drag), pan (right drag, limited) and zoom (wheel). A wheel notch SHALL change the view by about 12% and the scene SHALL be redrawn at once. A perspective camera was measured and not adopted: at the same framing it makes the tree 4 pixels taller (38 against 34) and inflates the skyline.
3. Elevation SHALL stay between 12 and 62 degrees, azimuth within 62 degrees of straight on, zoom between 0.7 and 4, so the camera cannot go under or near the water.
4. The view SHALL stay fitted when the window is resized.

### R8. UI

1. The only text SHALL be one dim caption, plus a dim stats line when `?stats` is in the address.
2. No element SHALL be bright or white.

### R9. Performance

1. The scene SHALL use at most about 20 draw calls and 50,000 triangles (14 and 47,716 now).
2. The scene SHALL draw only when the camera moves or the window changes.
3. Repeated geometry SHALL be merged or instanced.

## Out of scope

Falling snow, the ferry crossing, clicking the tree, music, any animation. These are Session 2.

## Acceptance test

1. `npm run dev`, open http://localhost:5173/?stats. The scene appears with no console errors. The stats line shows 14 draw calls.
2. The Island shore is a visible curve that runs at an angle across the frame, the Kowloon tip bulges into the water at the bottom with the promenade wrapped round it, and the water between them is narrowest in the middle and opens up to both sides. The dense skyline with the Peak behind it fills the top. From left to right on the skyline: Central Plaza, Bank of China, the Wheel in front, Two IFC (far taller than anything else) and One IFC.
3. Console: `harbour.proportions()` prints PASS for every row. `harbour.framing()` shows `bothShoresInFrame` true. `harbour.shores()` shows the narrowest width in the middle and `endsOverNarrowest` of at least 2.
4. Drag to orbit down as far as it goes. The camera stops above the water. Scroll the wheel over the scene: it zooms at once, and stops at both ends.
5. Resize the window. The harbour stays in frame.
