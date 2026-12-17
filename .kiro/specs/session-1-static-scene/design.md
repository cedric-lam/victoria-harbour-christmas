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

x along the harbour (east is to the left of the default view, as from Tsim Sha Tsui facing south), z across it with the camera on +z, y up. Ground is y = 0 and water is y = -1.

### Curved shores

There is no straight shoreline anywhere. `shore.ts` holds two curves, `ISLAND_SHORE` and `KOWLOON_SHORE`, each a function z(x) with its tangent, its water-facing normal, and a heading for facing the water. The shape comes from `SHORE` in `config.ts`:

- Island: a parabola that bows away at both ends (`bow`), tilted (`skew`, so the east side is nearer), plus two bulges for Wan Chai and Central.
- Kowloon: a Gaussian peninsula whose tip juts out to z = 2 at x = 14 and falls back by `reachEast` / `reachWest` on each side (east further), then flares out.

Everything that follows a shore asks the curve:

| Thing | How it follows the curve |
| --- | --- |
| Water | one mesh, each column from the Island curve to the Kowloon curve, so its outline is the harbour |
| Land, quay wall, kerb, paving | strips (`stripGeometry`) between offset copies of the curve, offset along the normal |
| Railing, lamps | placed every few units of arc length (`advance`), turned by `headingAt` |
| Buildings | drawn at the origin, then placed with `placementAt(x, z, heading)` at `pointInland(x, inland)` on their row, so they face the water and are spaced evenly along a slope |
| Hills | each row of a hill layer is the shore z plus a fixed distance, so the ridges bend with the shore |
| Reflections | the mirror image must fall between the two curves at that x |
| Props (tree, clock tower, wheel, ferry) | `PLACES` in `shore.ts`, from the curve |

Placement works through `Shape.placement` and `VertexBatch.placement`: a matrix applied to everything added while it is set. Lights to be mirrored in the water go through `Builder.mirror`, which applies the same matrix.

`harbour.shores()` measures the result: narrowest 83 units at x = 36, 275 and 217 units at the two ends (2.6 times wider), the Island shore turning through 76 degrees and the Kowloon shore through 28.

## Camera and frame

Orthographic, azimuth 8 degrees, elevation 42 degrees: a high oblique aerial view. The orbit centre is mid-harbour at (0, 0, -36). Because the shores curve, the water share varies across the frame: 32% of the frame height at the narrowest point and 40 to 49% at the sides. `CAMERA.frameShift` moves the frustum up so the skyline and hills fit while the orbit centre stays on the water. On a narrow window the view height grows so at least `minViewWidth` units stay visible.

With an orthographic camera there is no perspective, so a height in world units is a height on screen. The tree being 8 units next to a 50-unit tower looks like exactly that ratio from any distance.

Limits: elevation 12 to 62 degrees (the camera is 108 units above the water at the lowest), azimuth within 62 degrees, zoom 0.7 to 4, pan target clamped to a box around the start.

### Why not a perspective camera

Measured with the same Peak-to-tree framing (see the report in the PR): at 300 units the tree is 38 px (34 now) and Two IFC grows from 36% to 45% of the frame; further away it converges on the orthographic numbers. The gain is 4 px. It would also break the baked reflections, the camera-facing lit lines and the fog tuning, so the camera stays orthographic.

### Zoom and draw-on-demand

`OrbitControls` calls its own `update()` inside the wheel and pointer handlers, which uses up the "camera moved" result. A frame loop that asks `controls.update()` once per frame therefore never sees a wheel zoom, and with draw-on-demand the zoom was applied to the camera but never drawn. `HarbourRenderer` now marks the scene dirty from the controls' `change` event, which fires from inside `update()`. Session 2: anything that changes the view from inside an event handler needs the same treatment, or an always-on loop. Zoom speed is 2.2, about 12% per wheel notch.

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

Five rows of ordinary buildings, at 10, 19, 28, 37 and 46 units back from the Island water's edge, following the curve and packed close. Rows 3 and 4 use coarser windows (fog hides the detail there). The rows in front of the landmarks stay low near them. Styles: slab, setback, podium with tower, gabled. About one in six tall slab buildings gets a light outline (`outline.ts`, gold and white with a few red and green).

Landmarks (`landmarks.ts`) stand in the middle row, which keeps ordinary buildings out of their footprint. As seen from Tsim Sha Tsui facing south, west is on the right: Central Plaza (x = -66), Bank of China (-28), the Observation Wheel (x = 14, in front of the front row), Two IFC (50) and One IFC (80). Two IFC is `SIZES.twoIfcHeight` = 86. Nothing else is taller than `SIZES.nextTallestMax` = 54 (Bank of China and Central Plaza are 52), so Two IFC stands 1.7 times above the next tallest. This is deliberately wider than the real ratio, as the reference photo shows it. Detail is carried by lit lines (`litEdge`, turned to face the camera): X-braces, gold crown outlines, the Central Plaza crown, the Wheel's rim and spokes. Windows are built by `facade.ts` on each face from four corners, so tapered faces work. Only lit windows exist.

Kowloon-side low-rise stands behind the promenade on both flanks (not mirrored, not counted in the proportions). The Kowloon hills are low and far back so the lowest camera angle still sees the tree and the clock tower over them.

## Palette

Natural night: sky, fog and water in deep blues (`COLORS` in `config.ts`), buildings and hills dark navy, windows warm yellow and white (`WINDOW_COLORS`), landmark lighting white and gold, Christmas lights red, gold, green and white (`CHRISTMAS_COLORS`), ferry green and white, clock tower cream. The haze (`HAZE`) is a blue-grey wall of additive quads just behind the farthest hills, part of the water-light mesh, so it costs no draw call.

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
