# Session 1: Static scene - Requirements

Core rules (mood, subject, proportions, UI, performance) are in `.kiro/steering/product.md` and `.kiro/steering/structure.md`.

## Introduction

A runnable browser scene of Victoria Harbour at night. Nothing moves except the camera. The goal of this session is the real geography, composition and proportions.

## Requirements

### R1. Real geography

1. The coastline SHALL be traced from a map of Victoria Harbour, not invented: `src/render/map.ts` holds the traced corners of the Kowloon shore and the Island shore in map pixels, simplified into low-poly polygons.
2. The Kowloon shore SHALL show West Kowloon jutting out, the Tsim Sha Tsui peninsula with its tip pointing at the Island, Hung Hom bay to the east, and the Kai Tak runway.
3. The Island shore SHALL run Sheung Wan, Central (the reclamation jutting out at Two IFC), Admiralty, Wan Chai, Causeway Bay, then turn north-east to North Point.
4. The water SHALL be the polygon between the two shores. Seen from straight above (`?map` or `harbour.topDown()`), north up, its outline SHALL match the map.
5. The harbour SHALL be narrowest between the Tsim Sha Tsui tip and Wan Chai (64 units) and wider to the east and west (`harbour.shores()`).

### R2. Landmarks at their real positions

1. Landmark positions SHALL come from their real longitude and latitude through the map calibration (`LANDMARK_GEO`, `geoToMap`). `harbour.landmarks()` lists the offset of each from its true position. Offsets SHALL be 20 pixels (about 190 m) or less.
2. Island: Two IFC (the tallest, 86, at least 1.5 times the next tallest Island building), One IFC, Bank of China Tower (triangular columns, lit X-braces), Central Plaza (triangular tower, stepped pyramid roof, spire), the Observation Wheel on the Central waterfront, Victoria Peak behind Sheung Wan and Central with a cluster of lights on the summit.
3. Kowloon: ICC in West Kowloon, 93% of the height of Two IFC and straight across the harbour from it on the screen (`iccVsTwoIfcScreenOffsetPct` is 0 in the default view); Harbour City on the west coast of the peninsula; the Cultural Centre, the clock tower, K11 MUSEA and the Peninsula on the tip and its east side.
4. From Tsim Sha Tsui facing south, west is on the right. Left to right: Central Plaza, Bank of China, the Wheel, Two IFC and One IFC.

### R3. Both shores are dense and lit

1. The Island side SHALL have five rows of buildings following the shore, and the Kowloon side four to six rows behind the promenade on both flanks of the peninsula, stepping down as they come inland so the camera sees every row.
2. The city SHALL be bright: most windows lit, warm yellow-white, with a lit curtain wall under the windows of the tall buildings. Landmarks SHALL be solid lit masses (white and gold), not dark boxes with wireframe outlines.
3. The palette SHALL be a natural night: deep blue sky and water, dark navy buildings, warm yellow-white windows, white and gold landmark lighting, a green and white Star Ferry, red, gold and green Christmas lights. No teal wash. No pink or magenta. Any haze is a subtle blue-grey.

### R4. The tree and the foreground

1. The scene SHALL contain exactly one Christmas tree, on the Tsim Sha Tsui tip, facing the Island, with a large lit plaza, a star, and many bright red, gold, green and white lights. The tree is self-lit green so its shape reads, and it is about 12.5 tall.
2. A cream clock tower with a lit clock face and a pyramid top SHALL stand beside it, with the Cultural Centre and K11 MUSEA on the tip.
3. The promenade SHALL wrap round the tip, with railing lights in red, gold and green and lamp posts.
4. The tree SHALL be no taller than the median mid-rise, at most 60% of the shortest skyline tower, at most 20% of the tallest building, and at least 1.8 times a lamp post. Heights are measured from the built geometry (`harbour.proportions()`).

### R5. Ferry and water

1. A Star Ferry SHALL float mid-harbour on the route between the Tsim Sha Tsui pier and Central: green and white, a double-ended low-poly hull, two decks. It SHALL be static and not hidden by buildings.
2. The water SHALL be dark with faceted shading, with light streaks under the Island skyline and spill from the tree and lamps. There SHALL be no post-processing.

### R6. Camera

1. The camera SHALL be orthographic, a high oblique aerial view about 46 degrees up and 7 degrees round to the east, so ICC and Two IFC stand one above the other.
2. In the default view BOTH shores SHALL be inside the frame, neither shore a thin strip: the Kowloon peninsula and its buildings fill the lower third, the Island skyline and the Peak the top half, the harbour sits between (`harbour.framing()` reports `bothShoresInFrame: true`).
3. The user SHALL be able to orbit (left drag), pan (right drag, limited) and zoom (wheel). One wheel notch SHALL change the view by about 12% and the scene SHALL be redrawn at once.
4. Elevation SHALL stay between 24 and 62 degrees, azimuth within 62 degrees, zoom between 0.7 and 4. The 24 degree floor keeps the Kowloon rows from hiding the tree. A perspective camera was measured and not adopted.

### R7. UI and performance

1. The only text SHALL be one dim caption, plus a dim stats line when `?stats` is in the address. Nothing bright.
2. At most about 20 draw calls (14 now) and 100,000 triangles (about 66,000 now). Repeated geometry SHALL be merged or instanced. The scene SHALL draw only when the camera moves or the window changes.

## Out of scope

Falling snow, the ferry crossing, clicking the tree, music, any animation. These are Session 2.

## Acceptance test

1. `npm run dev`, open http://localhost:5173/?stats. The stats line shows 14 draw calls.
2. Open http://localhost:5173/?map. The harbour from straight above, north up, at the scale of the map. Compare it with the map: the Tsim Sha Tsui peninsula points south from the top, West Kowloon is the shelf on its left, Hung Hom curves up to the right, and the Island shore runs west to east and rises towards North Point.
3. In the default view: the dense Kowloon peninsula with the tree, the clock tower, the Cultural Centre and K11 in the lower third; the harbour; the Island skyline with Central Plaza, Bank of China, the Wheel and Two IFC (the tallest); ICC straight below Two IFC; the Peak behind.
4. Console: `harbour.framing()` shows `bothShoresInFrame` true. `harbour.landmarks()` shows every offset within 20 pixels. `harbour.proportions()` prints PASS for every row.
5. Scroll over the scene. It zooms at once and stops at both ends. Orbit down as far as it goes: the camera stops above the water.
