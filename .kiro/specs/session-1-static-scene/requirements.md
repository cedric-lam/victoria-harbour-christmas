# Session 1: Static scene - Requirements

Core rules (mood, subject, proportions, UI, performance) are in `.kiro/steering/product.md` and `.kiro/steering/structure.md`.

## Introduction

A runnable browser scene of Victoria Harbour at night. Nothing moves except the camera. The goal of this session is the real geography, composition and proportions.

## Requirements

### R1. Real geography

1. The coastline SHALL be traced from a map of Victoria Harbour, not invented: `src/render/map.ts` holds the traced corners of the Kowloon shore and the Island shore in map pixels, simplified into low-poly polygons.
2. The Kowloon shore SHALL show West Kowloon jutting out, the Tsim Sha Tsui peninsula with its tip pointing at the Island, Hung Hom to the east, the To Kwa Wan shore running north along Kowloon Bay, and the Kai Tak runway as a strip of land out into the bay.
3. The Island shore SHALL run Sheung Wan, Central (the reclamation jutting out at Two IFC), Admiralty, Wan Chai, Causeway Bay, then turn north-east to North Point.
4. Both landmasses SHALL be solid polygons: Kowloon is all the land north of its shore and the Island all the land south of its shore, so the peninsula is joined to the land behind it and the Island city stands on ground that runs into the hills. The water SHALL be the polygon between the two shores. Seen from straight above (`?map` or `harbour.topDown()`), north up, its outline SHALL match the map.
5. The harbour SHALL be narrowest between the Tsim Sha Tsui tip and Wan Chai (64 units) and wider to the east and west (`harbour.shores()`).

### R2. Landmarks at their real positions

1. Landmark positions SHALL come from their real longitude and latitude through the map calibration (`LANDMARK_GEO`, `geoToMap`). `harbour.landmarks()` lists the offset of each from its true position. Offsets SHALL be 20 pixels (about 190 m) or less. Where no published coordinate exists (Cheung Kong Center II), the real position is an estimate read off the map, and `harbour.landmarks()` flags it (`realIsEstimate`). Landmarks are moved off their real spot only so that they do not stand in front of one another from the default view.
2. Each landmark SHALL have its own silhouette, solid and lit in white and gold:
   - Two IFC: the tallest (86, at least 1.5 times the next tallest Island building). A slender square tower with cut corners that tapers, steps in four times near the top, and ends in a crown of eight fins leaning in. White ribs up every face, gold setbacks and crown.
   - One IFC: the same family, shorter, with a stepped gold crown.
   - Bank of China Tower: four triangular shafts of different heights, each under a sloping top, two masts, white X-braces on every face the camera sees, including the inner faces.
   - Central Plaza: a triangular tower with cut corners, gold glass banded with light, a stepped pyramid roof and a spire.
   - Observation Wheel: two lit rims, spokes, gondolas, an A-frame of four legs, a pavilion at its foot.
   - ICC: a square tower with notched corners, a flared base, a gentle taper and a sloping, sail-like crown that catches the light. Blue-white, 93% of Two IFC, straight across the harbour from it on the screen.
   - Cheung Kong Center II (Central, Harcourt Road): a glass tower with fins of light up every face and a top that steps in four times and tapers to a glass crown. Warm white. East of Bank of China, not in front of it.
   - The Henderson (Central, Murray Road): a curved glass tower with no corners, a rounded plan, walls that bulge above the lobby and draw in towards the top, curving mullions. Warmly lit.
   - Harbour City: a long mall with towers of different shapes on it: a banded slab, a hotel with a stepped top, cut-corner towers with stepped crowns, an octagonal tower with a sloping top.
   - Cultural Centre: two windowless cream wings under curved roofs that sweep up towards the harbour and towards the outer end of each wing, the curves traced with light.
   - K11 MUSEA: a long rounded building whose harbour side steps back in planted, green-lit terraces.
   - Rosewood Hong Kong (the Victoria Dockside tower, east Tsim Sha Tsui waterfront): a tall slim tower, its K11 ATELIER office floors lit cool white with green sky gardens, warm hotel floors above, and a top of two blades framing a glass lantern. The tallest building in Tsim Sha Tsui.
   - The Peninsula: the H-shaped hotel with hipped roofs, lit ridges and a fountain in the forecourt, and the tower behind it, its top floors set back under a helipad deck with a lit H in a ring. Warmly lit.
   - Clock tower: cream, clock faces with corner pilasters, an octagonal lit lantern, a small dome and a lightning rod.
3. Victoria Peak SHALL stand behind Sheung Wan and Central with a cluster of lights on the summit.
4. From Tsim Sha Tsui facing south, west is on the right. Left to right: Central Plaza, Bank of China, the Wheel, Two IFC and One IFC.

### R3. Both shores are dense and lit

1. The Island side SHALL have six rows of buildings following the shore, packed close, and four rows of Mid-Levels buildings standing on the hill slopes behind them, about halfway up, many of them stepped residential slabs whose roofs climb with the hill. Kowloon SHALL be a street grid of blocks, one or two buildings to a block, filling the land behind the promenade inland to the edge of the frame, with no empty ground round the peninsula.
2. No Kowloon building SHALL hide the tree, the clock tower or a Kowloon landmark from the default camera: landmarks stay visible from a set height up (3 for the Cultural Centre, K11 MUSEA and the Peninsula, 7 for Harbour City, 12 for Rosewood, 40% of the height for ICC) (`sightCap` in `skyline.ts`).
3. The streets SHALL show: faint warm lines between the blocks and street lamps along them, on Kowloon and up the Island slopes.
4. Windows SHALL be mostly lit, warm yellow-white. Roofs SHALL be within a shade of the building bodies, so the lit windows and landmark lighting carry the night look and the city does not read as a toy model.
5. The palette SHALL be a natural night: deep blue sky and water, dark navy buildings, warm yellow-white windows, white and gold landmark lighting, a green and white Star Ferry, red, gold and green Christmas lights. No teal wash. No pink or magenta. Any haze is a subtle blue-grey.
6. No two ordinary buildings SHALL be the same: width, depth, height, plan (square or cut corners, tapering or not), setbacks, crown (flat, plant room, mast, pyramid, sloping, stepped, lit band, spire) and window pattern (grid, broken floor strips, column strips, sparse flats) vary. Wan Chai, Causeway Bay, Tsim Sha Tsui and West Kowloon have many slim office towers.

### R4. The tree and the foreground

1. The scene SHALL contain exactly one Christmas tree, on the Tsim Sha Tsui tip, facing the Island, with a large lit plaza, a star, and many bright red, gold, green and white lights. The tree is self-lit green so its shape reads, and it is about 12.5 tall.
2. A cream clock tower with lit clock faces and a lit lantern under a small dome SHALL stand beside it, with the Cultural Centre and K11 MUSEA on the tip.
3. The promenade SHALL wrap round the tip, with railing lights in red, gold and green and lamp posts. Along the Avenue of Stars, east of the Cultural Centre, the lamps SHALL stand close together, with a lit handrail and a line of light in the paving.
4. The tree SHALL be no taller than the median mid-rise, at most 60% of the shortest skyline tower, at most 20% of the tallest building, and at least 1.8 times a lamp post. Heights are measured from the built geometry (`harbour.proportions()`).

### R5. Ferry and water

1. A Star Ferry SHALL float mid-harbour on the route between the Tsim Sha Tsui pier and Central: green and white, a double-ended low-poly hull, two decks. It SHALL be static and not hidden by buildings.
2. The water SHALL be dark with faceted shading. Reflections SHALL be soft, warm, broken shimmer: columns of short glints in the colour of the light above, warmed, fading with distance, under the Island skyline, the landmarks, the tree and the lamps. There SHALL be no solid white streaks and no post-processing.

### R6. Camera

1. The camera SHALL be orthographic, a high oblique aerial view about 46 degrees up and 7 degrees round to the east, so ICC and Two IFC stand one above the other.
2. In the default view BOTH shores SHALL be inside the frame, neither shore a thin strip: the Kowloon peninsula and its buildings fill the lower third, the Island skyline and the Peak the top half, the harbour sits between (`harbour.framing()` reports `bothShoresInFrame: true`).
3. The user SHALL be able to orbit (left drag), pan (right drag, limited) and zoom (wheel). One wheel notch SHALL change the view by about 12% and the scene SHALL be redrawn at once.
4. Elevation SHALL stay between 24 and 62 degrees, azimuth within 62 degrees, zoom between 0.7 and 4. The 24 degree floor keeps the Kowloon rows from hiding the tree. A perspective camera was measured and not adopted.

### R7. UI and performance

1. The only text SHALL be one dim caption, plus a dim stats line when `?stats` is in the address. Nothing bright.
2. At most about 20 draw calls (14 now) and 120,000 triangles (about 106,000 now; the limit was 100,000 until round 6 made both shores denser). Repeated geometry SHALL be merged or instanced. The scene SHALL draw only when the camera moves or the window changes.

## Out of scope

Falling snow, the ferry crossing, clicking the tree, music, any animation. These are Session 2.

## Acceptance test

1. `npm run dev`, open http://localhost:5173/?stats. The stats line shows 14 draw calls.
2. Open http://localhost:5173/?map. The harbour from straight above, north up, at the scale of the map. Compare it with the map: the Tsim Sha Tsui peninsula points south from the top, West Kowloon is the shelf on its left, Hung Hom curves up to the right, and the Island shore runs west to east and rises towards North Point.
3. In the default view: the Kowloon peninsula joined to a dense lit city that fills the bottom of the frame, with the tree, the clock tower, the Cultural Centre, K11 MUSEA, Rosewood, the Peninsula and Harbour City on the tip; the harbour; the Island city climbing the hills, with Central Plaza, The Henderson, Cheung Kong Center II, Bank of China, the Wheel, One IFC and Two IFC (the tallest); ICC straight below Two IFC; the Peak behind.
4. Console: `harbour.framing()` shows `bothShoresInFrame` true. `harbour.landmarks()` shows every offset within 20 pixels. `harbour.proportions()` prints PASS for every row.
5. Scroll over the scene. It zooms at once and stops at both ends. Orbit down as far as it goes: the camera stops above the water.
