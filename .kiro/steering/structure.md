# Project structure and architecture rules

```
index.html
src/
  main.ts            Wiring only: renderer, HUD, dev tools, the frame loop
  dev-tools.ts       Dev server only: harbour.proportions(), framing(), shores(), stats(), view(), limits(). Not in the production build.
  render/
    config.ts        Every tunable: world layout, sizes, proportion rules, placement, camera, colours, lights, counts
    rng.ts           Seeded random numbers
    geometry.ts      Shape (merges primitives into one vertex-coloured geometry), VertexBatch (coloured quads and tris for glow and additive light), gable roof
    facade.ts        Lit windows on building faces, including tapered faces; records windows the water can mirror
    building-kit.ts  Shared types for building code: Builder, BuildingRecord, BuildingKind
    outline.ts       Lit lines and rings that face the camera (X-braces, crowns, coloured outlines)
    landmarks.ts     Two IFC, One IFC, Bank of China, Central Plaza, Cheung Kong Center II, The Henderson, the Wheel, ICC, Harbour City, the Cultural Centre, K11 MUSEA, Rosewood, the Peninsula: lofted silhouettes, lit faces and signature lines
    buildings.ts     ordinary buildings: six types, eight crowns, district mix of slim towers
    map.ts           The traced coastline in map pixels, the map calibration (pixels to longitude and latitude), landmark pixels and real coordinates
    shore.ts         A Shoreline from a traced polyline (z(x), mitred offsets, headings), the two shores, where the props stand (PLACES)
    skyline.ts       Island rows and Mid-Levels on the slopes, the Kowloon street grid with sight-line caps, streets and lamps, landmark placement, the Island ground
    hills.ts         Two faceted hill layers with exact height lookup, strings of lights placed on the surface
    promenade.ts     Near shore: ground, quay wall, kerb, railing, lamp posts, clock tower
    tree.ts          The Christmas tree: body, star, instanced lights
    ferry.ts         The Star Ferry: root group, hull group, glints
    water.ts         Water surface, and the additive light layer (streaks and pools)
    proportions.ts   Checks the tree against the buildings, using heights measured from the built scene
    harbour-scene.ts Builds everything, owns the materials and lights, exposes named `parts` and `metrics`
    camera-rig.ts    Orthographic camera, orbit limits, pan clamp, fit on resize
    sky.ts           Gradient and stars on a 2D canvas behind the WebGL canvas
    harbour-renderer.ts WebGL renderer, draw-on-demand, render stats
  ui/
    hud.ts           One dim caption, optional dim stats line
.kiro/
  steering/          Always-on project rules (this folder)
  specs/             One folder per session
```

## Hard rules

1. **Heights are measured, not assumed.** `proportions.ts` reads heights from geometry that was actually built (`Shape.bounds`, `Box3`). When a size changes, run `harbour.proportions()` and fix any failure before reporting.
2. **The coast is traced, not invented, and both shores stay in the frame.** Change the coast only by editing the traced corners in `map.ts`. Never place anything with a hard-coded shore z: ask `ISLAND_SHORE` / `KOWLOON_SHORE`. After any change run `harbour.framing()` (`bothShoresInFrame` true), `harbour.landmarks()` (offsets of 20 pixels or less) and compare `?map` with the map. Landmarks keep their footprints clear of each other and of the tree's plaza. Kowloon buildings must pass `sightCap`, so nothing hides the tree, the clock tower or the Kowloon landmarks from the default camera.
3. **The tree stays small.** At most the median mid-rise, 40% of the shortest skyline tower, 20% of the tallest building, and at least 1.8x a lamp post. The numbers are in `PROPORTION_RULES`. The tree height is `SIZES.treeHeight`.
4. **World layout.** x runs along the harbour, z across it with the camera on +z, y is up, the ground is y = 0 and the water is `WORLD.waterY`. Place things with the constants in `config.ts`.
5. **Named parts.** `HarbourScene.parts` exposes the ferry (`root` carries position, `hull` carries heading), the tree (`group`, `lights`, `star`) and every other mesh. Later sessions change the scene through these, they do not rebuild it.
6. **Reflections are baked for the default view.** Streaks under the skyline use `CAMERA.azimuthDeg` and `CAMERA.elevationDeg`. If the default view changes, the streaks follow automatically, but they stay fixed when the user orbits.
7. **No bright UI.** HUD text is dim blue-grey on the dark sky. Nothing white, no panels, no buttons that glow.
8. **Camera limits come from `CAMERA` in config.** The camera must never go near or under the water (minimum elevation 12 degrees).
