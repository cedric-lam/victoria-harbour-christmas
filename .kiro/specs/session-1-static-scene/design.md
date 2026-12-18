# Session 1: Static scene - Design

## Layers

```
main.ts --frame()--> HarbourRenderer --render--> HarbourScene (named parts, metrics)
   |                      |-- CameraRig (orthographic camera + OrbitControls)
   |                      |-- Sky (2D canvas behind the WebGL canvas)
   +--> Hud (dim caption, optional stats)
dev-tools.ts (dev server only) --> proportions.ts, rig, stats
```

## World

x runs along the harbour and is flipped from the map: east is to the left of the default view, west to the right, as from Tsim Sha Tsui facing south. z runs across it with the camera on +z, so north is +z. Ground is y = 0 and water is y = -1. The world origin is the pier at the tip of Tsim Sha Tsui, and one map pixel is 0.55 world units (`MAP_SCALE`). The conversion is a rotation by 180 degrees, so the map is not mirrored.

### Tracing the coastline

There is no analytic coastline. `map.ts` holds two polylines in map pixels, traced by eye from the map of the harbour (the map was an image in the chat, not a file in the sandbox, so it could not be thresholded or contoured automatically): `KOWLOON_COAST` (the south edge of Kowloon, 27 corners, ending where the To Kwa Wan shore turns north along Kowloon Bay) and `ISLAND_COAST` (the north edge of Hong Kong Island, 34 corners). The Kai Tak runway (`KAI_TAK_RUNWAY`) is a separate strip of land, because the shore is a function z(x) and the bay on both sides of the runway is water.

The land is two solid polygons: everything north of the Kowloon shore (out to z = 420) and everything south of the Island shore (back to just behind the hills). There is no strip of land along the shore with a gap behind it. They are simplified to the corners that show at this scale, so the coast is a low-poly polygon.

The map was calibrated from labelled places: about 9.4 m per pixel, `x = 445 + (lon - 114.1688) * 10950` and `y = 300 - (lat - 22.2935) * 11806`, with the Star Ferry pier at (445, 300). Two checks: North Point computes to (786, 324) and is labelled at (770, 320); Kowloon Station computes to (362, 170) and the blue station square is at (375, 165). `LANDMARK_GEO` holds the real longitude and latitude of each landmark, and `harbour.landmarks()` reports how far each placed landmark is from its real position.

`shore.ts` turns a polyline into a `Shoreline`: z(x) by linear interpolation, the exact edge normals, and the heading that makes a building face the water. At a corner the normal is the average of the two edges and offsets are mitred, so paving and railings wrap the sharp corner at the tip without folding.

| Thing | How it follows the shore |
| --- | --- |
| Water | one mesh, a column at every corner of either shore, each column from the Island edge to the Kowloon edge |
| Land, quay wall, kerb, paving | strips (`stripGeometry`) between offset copies of the shore, with a sample at every corner |
| Railing, lamps | placed every few units of arc length, turned to face the water |
| Buildings | drawn at the origin, then placed with `placementAt` on a row `inland` units back from the shore, turned by a smoothed heading (`smoothHeadingAt`) so a row turns gently round a corner |
| Hills | each row of a hill layer is the shore plus a fixed distance, so the ridges follow the Island |
| Reflections | the mirror image must fall between the two shores at that x |
| Props | `PLACES` in `shore.ts`, from their map pixel |

### Top-down comparison

`?map` in the address (or `harbour.topDown()`) shows the harbour from straight above, north up, at the scale of the map, with fog off and orbit disabled. Place the map beside it: the outline of the water, the peninsula and the Island shore should match.

## Camera and frame

Orthographic, azimuth -7 degrees, elevation 46. The azimuth is chosen so ICC and Two IFC land on the same screen column: ICC is north of its pier, Two IFC south of its, and a -7 degree turn lines them up (`iccVsTwoIfcScreenOffsetPct` is 0). The orbit centre is mid-harbour at (0, 0, -34). `CAMERA.frameShift` moves the frustum so the Peak and the Kowloon rows both fit. Limits: elevation 24 to 62 degrees, azimuth within 62, zoom 0.7 to 4, pan target clamped to a box.

The elevation floor is 24 degrees because the Kowloon rows between the camera and the tip would otherwise hide the tree: the camera sees every row only when the rows step down as they come inland and the camera looks down on them from at least that angle.

### Why not a perspective camera

Measured with the same Peak-to-tree framing: at 300 units the tree is 38 px against 34 (at the earlier framing) and Two IFC grows from 36% to 45% of the frame; further away it converges on the orthographic numbers. It would also break the baked reflections, the camera-facing lit lines and the fog tuning, so the camera stays orthographic.

### Zoom and draw-on-demand

`OrbitControls` calls its own `update()` inside the wheel and pointer handlers, which uses up the "camera moved" result. A frame loop that asks `controls.update()` once per frame never sees a wheel zoom, so with draw-on-demand the zoom was applied to the camera but never drawn. `HarbourRenderer` marks the scene dirty from the controls' `change` event, which fires from inside `update()`. Zoom speed is 2.2, about 12% per notch. Anything that changes the view from inside an event handler needs the same treatment, or an always-on loop.

## Draw calls (14)

Materials: lit (Lambert, vertex colours), floodlit (Lambert with a warm emissive, for the clock tower), glow (Basic, vertex colours), additive (Basic, additive, single pass), water (Phong), tree lights, star.

| Mesh | Calls | Contents |
| --- | --- | --- |
| water | 1 | faceted sheet, per-triangle shade |
| water-light | 1 | streaks, spill and light pools (additive) |
| far-shore | 1 | Island land, quay, kerb |
| skyline | 1 | all buildings merged |
| hills | 1 | the Peak and its ridges, and the Kowloon hills, merged |
| promenade | 1 | Kowloon land, paving, kerb, railing, lamp posts |
| clock-tower | 1 | tower and hands |
| glow | 1 | every lit window, lamp bulb, railing light, clock face, hill light, far-shore lamp, aviation light |
| tree-body, tree-star, tree-lights | 3 | tree lights are one `InstancedMesh` with per-instance colour |
| ferry-body, ferry-windows, ferry-reflection | 3 | |

## Skyline

Island: six rows at 8.5, 16, 23.5, 31, 38.5 and 46 units back from the water's edge, following the traced shore, with gaps of 0.2 to 1.4. Then the Mid-Levels: four rows at 52.5, 57.5, 62.5 and 67.5 units back, standing on the hill surface (`Hills.islandGroundAt`, read from the hill mesh), sunk 1.5 into the slope so no corner floats, only where the ground is under 13 to 15.5 high, so the upper slopes and the Peak still show. Half the Mid-Levels buildings are stepped residential slabs. The rows in front of a landmark stay low near it.

Kowloon: a street grid, 9.6 units a block with 2.1-unit streets, aligned north-south like Nathan Road, over all the land from the promenade to z = 176. The Kowloon hills start 188 back from the shore, behind the grid, so they do not bury its northern blocks. One or two buildings to a block, facing the camera. Heights are drawn from a mix (6 to 42), then capped:
- near the water, at 22 plus 0.45 times the distance from the shore, so the harbour shows between the two skylines;
- in West Kowloon's cultural district, at 7;
- by `sightCap`: a building must stay under the line of sight from each target to the default camera, which leaves the target at height `from` and rises tan(46 degrees) per unit. Targets are the tree (whole), the clock tower (from 2 up) and every Kowloon landmark (from its `sightFrom` height up: 3 for the Cultural Centre, K11 MUSEA and the Peninsula, 7 for Harbour City, 12 for Rosewood, otherwise 40% of its height), less 3.5 for roof caps and crowns.

Ordinary buildings (`buildings.ts`): six types, slab, setback (sometimes stepping back at the front only), podium with an off-centre tower, gabled, slim tower (square or cut corners, sometimes tapering) and stepped slab (two or three sections, each taller than the one in front). Each gets a crown: flat, plant room, mast, pyramid, sloping top with a lit high edge, stepped, lit band, or spire. Window patterns (`randomStyle` in `facade.ts`) are a grid of varied window sizes, broken floor strips, column strips or sparse small windows. Districts set the share of slim towers: Wan Chai 0.7, Causeway Bay 0.65, Tsim Sha Tsui 0.7, West Kowloon 0.8, Central 0.4, elsewhere 0.3. Boxes have no bottom face (`prim.block`), which the camera never sees.

Streets: a faint warm line down the middle of each street and a lamp every 5.25 units, on Kowloon's grid, and along the Island roads between the rows and up the slopes.

Avenue of Stars (`promenade.ts`, `AVENUE_OF_STARS` in `map.ts`): from map x 500 to 560, lamps every 6 units instead of 15, a warm lit handrail and a line of light in the paving. The lamps feed the water reflections and paving pools like the others.

Kowloon buildings are not mirrored in the water (their reflections fall on land) and are not counted in the Island's proportions.

## Landmarks

`landmarks.ts`. Each is drawn at the origin with local +z towards the camera and placed by the skyline. Shapes are lofted from plan outlines (`loftGeometry`, `chamferedSquare`, `polygonOutline` in `geometry.ts`), so towers taper, notch, and end in sloped tops. Light carries the detail at night: `addFaceGlow` lights each face as a curtain wall, then lines drawn in the plane of the face (`faceStripes`, `faceBands`, `xBraces`) or towards the camera (`litEdge`) give the signature.

| Landmark | Shape | Light |
| --- | --- | --- |
| Two IFC | cut-corner square, tapering from 5.6 to 2.8 in six rings with four setbacks near the top, eight crown fins leaning in to 86 | white ribs on every face, white then gold setback rings, gold fins |
| One IFC | same family, three steps to 47 | white ribs, gold steps |
| Bank of China | four triangular shafts (24, 32, 39, 46) under sloping tops, two masts | silver-blue glass, white X-braces on outer and exposed inner faces, lit top edges |
| Central Plaza | cut-corner triangle, four-step pyramid roof, spire to 52 | gold glass with light bands, gold and white steps |
| Observation Wheel | two rims, spokes, 20 gondolas, four-leg A-frame, pavilion | warm white rims, gold and warm gondolas |
| ICC | notched square, flared base, taper, sail crown tilted 5 units | blue-white glass with fins, lit notches, glowing sail |
| Cheung Kong Center II | near-square glass tower to 26, four setbacks, tapering glass crown, mast to 39 | warm white glass, fins and floor lines, white and gold setback rings |
| The Henderson | 16-point rounded plan lofted through nine rings: pinched lobby, bulge at 12, drawn in to 36 | warm glass, bright lobby, curving mullions on every point, floor lines |
| Harbour City | 34-long mall; banded slab 24, hotel with stepped top 31, cut-corner Gateway towers 32 and 42 with stepped crowns, octagonal tower 37 with a sloping top | warm windows, gold and white crowns |
| Cultural Centre | two windowless wings; each roof is a 6 by 5 grid rising as t^2.4 towards the harbour and towards the wing's outer end | warm floodlight, lit sides and high edge, faint tile lines |
| K11 MUSEA | four rounded wavy tiers; each shrinks towards the street side, leaving terraces on the harbour side | warm, gold fins, green-lit terraces with small lit trees, green edges |
| Rosewood Hong Kong | slim slab 6.8 by 5 to 42 on a podium, set-back lantern between two sloping blades to 47.6 | cool office floors with two green sky gardens, warm hotel floors, fins, gold blade tops |
| The Peninsula | H plan (main block and two 15-long wings) with hipped roofs, tower 25 with set-back top floors, helipad deck at 27.9 | warm windows, gold rooflines and ridges, fountain ring, lit H in a ring on the deck |
| Clock tower | banded shaft, clock stage with corner pilasters, octagonal lantern of eight columns, dome, lightning rod to 18.8 | floodlit cream, lit clock faces, warm lantern |

## Palette

Natural night, in `COLORS` and `WINDOW_COLORS`. Sky, fog and water are deep blues. The land is a dark neutral grey so it reads apart from the water. Building bodies are dark grey-blue, with roofs within a shade of them, and the hills are dark navy. The hemisphere light is dim and grey, because it is what lights the roofs: a bright blue one made the city look like blue plastic. Building faces get their form from a side fill light instead. Windows are warm yellow and white, landmark lighting white and gold, Christmas lights red, gold, green and white (`CHRISTMAS_COLORS`), the ferry green and white, the clock tower cream. The haze (`HAZE`) is a faint blue-grey wall of additive quads behind the farthest hills, part of the water-light mesh, so it costs no draw call.

## The tree

`tree.ts`: three tiers of foliage on a planter and trunk, built for height 8 and scaled to `SIZES.treeHeight` (12.5), a little wider than tall so it reads from above, with 110 instanced lights (red, gold, green, white) and a star. It has its own material, a Lambert with a green emissive, so the green reads at night (the scene lights alone would leave it black), and this costs no extra draw call. Its plaza is 11.5 units in radius with a ring of 28 lights at its edge, a soft halo behind it, and warm pools and colour spill on the water.

## Water light

Every reflection is a broken column of short glints (`streak` in `water.ts`): flat diamonds wider across the screen than down it, bright in the middle and fading at their ends, drifting a little sideways, about one in four skipped, fading with distance from the light. The colour is the light's own, warmed towards orange. The Star Ferry's glints are drawn the same way.

Under the skyline: each lit window facing the harbour has a chance of a streak. The reflection of a window at height h appears about h / tan(elevation) towards the camera, shifted sideways by the azimuth. Streaks run along the ground direction that points straight down the screen. They are baked for the default view and do not follow the camera.

Tree and lamps: a camera on the same shore cannot see their reflection (the mirror image falls on land), so they cast spill on the water beside the quay and a light pool on the paving.

## Seams for Session 2

Session 2 adds animation. It should not need to rebuild the scene.

- `HarbourScene.parts.ferry.root` carries the position. `hull` carries the heading, so the return trip rotates `hull`. The glints are a child of `root` and are not turned with the hull.
- `parts.tree.lights` is an `InstancedMesh` with `instanceColor`. A light show writes colours and `needsUpdate`. `lightPositions` gives each light's position in tree space. `parts.tree.group` is the click target.
- Snow is a new part added to `scene`. It needs the bounds in `WORLD` and `CAMERA`.
- `main.ts` has one `frame()`. Session 2 passes the elapsed time to the scene there and calls `renderer.invalidate()` (or draws every frame) while anything moves.
- `HarbourRenderer` draws on demand in Session 1, and redraws when the controls fire `change`. This is the one place to change when there is always something moving.

## Verification approach

- `npm run build` passes (type-check plus bundle).
- A headless Chromium with software WebGL renders the scene. Draw calls, triangles, the proportion report and `harbour.framing()` come from the running page, and screenshots are checked at the default view and at the camera limits.
- No GPU was available, so frame rate is not verified.
