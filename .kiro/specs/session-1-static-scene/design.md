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

x along the harbour, z across (camera on +z), y up. Ground is y = 0, water is y = -1. Far shore waterline z = -90, near shore waterline z = 34, so the harbour is 124 units across. Everything is placed with constants in `src/render/config.ts`.

## Camera and frame

Orthographic, azimuth 10 degrees, elevation 42 degrees: a high oblique aerial view. On an orthographic camera the water's height on screen is its width times cos(azimuth) times sin(elevation), and the Island adds its own depth (five rows and the hills). Fitting both shores, the Island rows, the Peak and the promenade in one frame is what sets the harbour width, and the water ends up at about 42% of the frame height. The orbit centre is mid-harbour at (0, 0, -28). `CAMERA.frameShift` moves the frustum up so the skyline and hills fit while the orbit centre stays on the water. On a narrow window the view height grows so at least `minViewWidth` units stay visible.

With an orthographic camera there is no perspective, so a height in world units is a height on screen. The tree being 8 units next to a 50-unit tower looks like exactly that ratio from any distance.

Limits: elevation 12 to 62 degrees (the camera is 108 units above the water at the lowest), azimuth within 62 degrees, zoom 0.7 to 4, pan target clamped to a box around the start.

## Draw calls (14)

Materials: lit (Lambert, vertex colours), floodlit (Lambert with a warm emissive, for the clock tower), glow (Basic, vertex colours), additive (Basic, additive, single pass), water (Phong), tree lights, star.

| Mesh | Calls | Contents |
| --- | --- | --- |
| water | 1 | faceted sheet, per-triangle shade |
| water-light | 1 | streaks, spill and light pools (additive) |
| far-shore | 1 | ground, quay |
| skyline | 1 | all buildings merged |
| hills | 1 | both hill layers merged |
| promenade | 1 | ground, paving, kerb, railing, lamp posts |
| clock-tower | 1 | tower and hands |
| glow | 1 | every lit window, lamp bulb, clock face, hill light, far-shore lamp, aviation light |
| tree-body, tree-star, tree-lights | 3 | tree lights are one `InstancedMesh` with per-instance colour |
| ferry-body, ferry-windows, ferry-reflection | 3 | |

## Skyline

Five rows of ordinary buildings (z -100, -109, -118, -127, -136), packed close and taller towards the back. Rows 3 and 4 use coarser windows (fog hides the detail there), which keeps the scene near 38,000 triangles. The row in front of the landmarks stays low near them. Styles: slab, setback, podium with tower, gabled. About one in five tall slab buildings gets a coloured light outline (`outline.ts`).

Landmarks (`landmarks.ts`) stand in the middle row, which keeps ordinary buildings out of their footprint. Left to right: One IFC (x = -84), Two IFC (-54), the Observation Wheel (x = -40, in front of the front row), Bank of China (-2), Central Plaza (28). Two IFC is `SIZES.twoIfcHeight` = 86. Nothing else is taller than `SIZES.nextTallestMax` = 54 (Bank of China and Central Plaza are 52), so Two IFC stands 1.7 times above the next tallest. This is deliberately wider than the real ratio, as the reference photo shows it. Detail is carried by lit lines (`litEdge`, turned to face the camera): X-braces, gold crown outlines, the coloured Central Plaza roof, the Wheel's rim and spokes. Windows are built by `facade.ts` on each face from four corners, so tapered faces work. Only lit windows exist. Aviation lights are red diamonds on tall towers.

## Haze and glints

The haze is a wall of additive quads at z = -205, just behind the hills, teal with a faint warm glow low down. It is part of the water-light mesh, so it costs no draw call, and it is in the world, so it follows the hills when the camera orbits. Neon caps and outlined towers add glints that are always mirrored in the water, in the colour of the light (pink, green, gold, blue). The tree has a soft halo placed behind it along the line of sight.

## Water light

Under the skyline: each lit window facing the harbour has a chance of a streak. The reflection of a window at height h appears about h / tan(elevation) towards the camera, shifted sideways by the azimuth. Streaks run along the ground direction that points straight down the screen. They are baked for the default view and do not follow the camera.

Tree and lamps: a camera on the same shore cannot see their reflection (the mirror image falls on land), so they cast spill on the water beside the quay and a light pool on the paving.

## Seams for Session 2

Session 2 adds animation. It should not need to rebuild the scene.

- `HarbourScene.parts.ferry.root` carries the position. `hull` carries the heading, so the return trip rotates `hull`. The glints are a child of `root` and are not turned with the hull.
- `parts.tree.lights` is an `InstancedMesh` with `instanceColor`. A light show writes colours and `needsUpdate`. `lightPositions` gives each light's position in tree space. `parts.tree.group` is the click target.
- Snow is a new part added to `scene`. It needs the bounds in `WORLD` and `CAMERA`.
- `main.ts` has one `frame()`. Session 2 passes the elapsed time to the scene there and calls `renderer.invalidate()` (or draws every frame) while anything moves.
- `HarbourRenderer` draws on demand in Session 1. This is the one line to change when there is always something moving.

## Verification approach

- `npm run build` passes (type-check plus bundle).
- A headless Chromium with software WebGL renders the scene. Draw calls, triangles, the proportion report and `harbour.framing()` come from the running page, and screenshots are checked at the default view and at the camera limits.
- No GPU was available, so frame rate is not verified.
