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

There is no analytic coastline. `map.ts` holds two polylines in map pixels, traced by eye from the map of the harbour (the map was an image in the chat, not a file in the sandbox, so it could not be thresholded or contoured automatically): `KOWLOON_COAST` (the south edge of Kowloon, 31 corners) and `ISLAND_COAST` (the north edge of Hong Kong Island, 34 corners). They are simplified to the corners that show at this scale, so the coast is a low-poly polygon.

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

Island: five rows at 10, 19, 28, 37 and 46 units back from the water's edge, following the traced shore and packed close. The rows in front of a landmark stay low near it. Rows 3 and 4 use coarser windows (fog hides the detail there).

Kowloon: six rows behind the promenade on both flanks of the peninsula, 16 to 66 units back. Heights step down as the rows come inland, so the camera, which is on the Kowloon side, sees every row, and buildings near the tip are capped low so the tree and the clock tower stay in view. These buildings are turned to show their windows to the camera, are not mirrored in the water (their reflections fall on land) and are not counted in the Island's proportions.

Landmarks (`landmarks.ts`) are placed from their map pixel with their footprint kept clear of ordinary buildings and of the tree's plaza. All are drawn at the origin and placed with `placementAt`. Each is solid lit: `addFaceGlow` lights the whole facade as a curtain wall (warm white for the offices, blue-white for ICC, silver-blue for Bank of China, warm for the Cultural Centre and the Peninsula), with the window grid on top. Lit lines (`litEdge`, turned to face the camera) are used only where they are the shape: Bank of China's X-braces and the Wheel's rim.

## Palette

Natural night, in `COLORS` and `WINDOW_COLORS`: sky, fog and water in deep blues, buildings dark navy but light enough to read, windows warm yellow and white, landmark lighting white and gold, Christmas lights red, gold, green and white (`CHRISTMAS_COLORS`), ferry green and white, clock tower cream. The haze (`HAZE`) is a faint blue-grey wall of additive quads behind the farthest hills, part of the water-light mesh, so it costs no draw call.

## The tree

`tree.ts`: three tiers of foliage on a planter and trunk, built for height 8 and scaled to `SIZES.treeHeight` (12.5), a little wider than tall so it reads from above, with 110 instanced lights (red, gold, green, white) and a star. It has its own material, a Lambert with a green emissive, so the green reads at night (the scene lights alone would leave it black), and this costs no extra draw call. Its plaza is 11.5 units in radius with a ring of 28 lights at its edge, a soft halo behind it, and warm pools and colour spill on the water.

## Water light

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
