# Project structure and architecture rules

```
index.html
src/
  main.ts            Wiring only: renderer, HUD, snow, Symphony, fireworks and music buttons, firework sounds, tree click, dev tools, the frame loop
  dev-tools.ts       Dev server only: harbour.proportions(), framing(), shores(), stats(), view(), limits(), ferry(), ferryCheck(), boatList(), boatCheck(), boatOffsets(), richness(), wheelGondola(), treePoint(), live(). Not in the production build.
  audio/
    music-box.ts     WebAudio music-box Silent Night, created on first click, instant mute; firework sounds only while playing
  render/
    config.ts        Every tunable: world layout, sizes, proportion rules, placement, camera, colours, lights, counts
    rng.ts           Seeded random numbers
    geometry.ts      Shape (merges primitives into one vertex-coloured geometry), VertexBatch (coloured quads and tris for glow and additive light), gable roof
    facade.ts        Lit windows on building faces, including tapered faces; records windows the water can mirror
    building-kit.ts  Shared types for building code: Builder, BuildingRecord, BuildingKind
    outline.ts       Lit lines and rings that face the camera (X-braces, crowns, coloured outlines)
    landmarks.ts     Two IFC, One IFC, Bank of China, Central Plaza, the Convention and Exhibition Centre, The Center, Cheung Kong Center II, The Henderson, the Wheel, ICC, Harbour City, the Cultural Centre, K11 MUSEA, Rosewood, the Peninsula: lofted silhouettes, lit faces and signature lines
    buildings.ts     ordinary buildings: six types, eight crowns, district mix of slim towers
    map.ts           The traced coastline in map pixels, the map calibration (pixels to longitude and latitude), landmark pixels and real coordinates
    shore.ts         A Shoreline from a traced polyline (z(x), mitred offsets, headings), the two shores, where the props stand (PLACES)
    skyline.ts       Island rows and Mid-Levels on the slopes, the Kowloon street grid with sight-line caps, streets and lamps, landmark placement, the Island ground
    hills.ts         Two faceted hill layers with exact height lookup, strings of lights placed on the surface
    promenade.ts     Near shore: ground, quay wall, kerb, railing, lamp posts, clock tower
    tree.ts          The Christmas tree: body, star, instanced lights
    ferry.ts         The Star Ferry: root group, hull group, glints and wake that turn with the hull, setPose
    ferry-route.ts   Berths, the curved route, the eased timetable, hull footprint and water clearance
    snow.ts          Falling snow: one Points draw call, motion in the shader
    dynamic-layer.ts Many small moving things drawn as three shared meshes (lit bodies, glow, light on the water)
    boat-routes.ts   Loop, pass-through and shifted routes on smooth curves, sharing one common period
    boats.ts         The fleet: cargo ship, cruise liner, North Point ferry, junk with red sails, launches, with lights, glints and wakes
    boat-check.ts    Dev tools only: every boat against the shores, built triangles and each other
    movers.ts        The turning Wheel, Santa's sleigh, the Peak Tram car
    peak-tower.ts    The Peak Tower and the Peak Tram track
    twinkle.ts       One shader mesh for every light that changes on its own: twinkling windows, hill lights, strings, outlines, lamp pools
    decorations.ts   Promenade light strings, the Central waterfront light display
    festive-lights.ts Christmas bulbs on waterfront buildings: rooflines, corner strings, pictures in lights; one Points mesh
    marquee.ts       The light text stacked down Two IFC and ICC: LED strips in the festive layer, pages that hold then scroll up, colours written each frame
    marquee-font.ts  The text's bitmap font: hand-drawn 聖誕快樂, a 5 by 7 Latin font doubled, the heart shape, stacked one character above the next
    moon.ts          The moon (a camera-facing disc and glow at the back of the view) and its path of glints on the water, both in the moving water layer
    aircraft.ts      Two airliners crossing the sky now and then: silhouette, navigation lights, strobes, beacon, landing-light glow; in the moving layers
    center-neon.ts   The Center's neon loops in the festive layer, a slow wave of colour climbing the tower
    drone-show.ts    The drone show: 256 drones flying five pictures, with reflections; one Points mesh
    symphony.ts      Symphony of Lights: lasers, searchlights and colour-changing outlines, off until asked
    fireworks.ts     Fireworks over the harbour: shells, bursts, sparks, reflections, off until asked
    tree-show.ts     The tree light show: patterns on the instanced lights, glow, sparkles
    water.ts         Water surface, and the additive light layer (streaks and pools)
    proportions.ts   Checks the tree against the buildings, using heights measured from the built scene
    harbour-scene.ts Builds everything, owns the materials and lights, exposes named `parts` and `metrics`
    camera-rig.ts    Orthographic camera, orbit limits, zoom- and angle-aware pan limits that keep the harbour on screen, fit on resize
    sky.ts           Gradient and stars on a 2D canvas behind the WebGL canvas
    harbour-renderer.ts WebGL renderer, the frame loop step (dt, update, draw while moving), tree hit test, render stats
  ui/
    hud.ts           One dim caption, snow, moon, Symphony, fireworks and music buttons, optional dim stats line
    tree-click.ts    Click-without-drag on the tree, pointer cursor on hover
.kiro/
  steering/          Always-on project rules (this folder)
  skills/            victoria-harbour-scene/SKILL.md: the scene rules as a Kiro skill
  specs/             One folder per session
```

## Hard rules

1. **Heights are measured, not assumed.** `proportions.ts` reads heights from geometry that was actually built (`Shape.bounds`, `Box3`). When a size changes, run `harbour.proportions()` and fix any failure before reporting.
2. **The coast is traced, not invented, and both shores stay in the frame.** Change the coast only by editing the traced corners in `map.ts`. Never place anything with a hard-coded shore z: ask `ISLAND_SHORE` / `KOWLOON_SHORE`. After any change run `harbour.framing()` (`bothShoresInFrame` true), `harbour.landmarks()` (offsets of 20 pixels or less) and compare `?map` with the map. Landmarks keep their footprints clear of each other and of the tree's plaza. Kowloon buildings must pass `sightCap`, so nothing hides the tree, the clock tower or the Kowloon landmarks from the default camera.
3. **The tree stays small.** At most the median mid-rise, 40% of the shortest skyline tower, 20% of the tallest building, and at least 1.8x a lamp post. The numbers are in `PROPORTION_RULES`. The tree height is `SIZES.treeHeight`.
4. **World layout.** x runs along the harbour, z across it with the camera on +z, y is up, the ground is y = 0 and the water is `WORLD.waterY`. Place things with the constants in `config.ts`.
5. **Named parts.** `HarbourScene.parts` exposes the ferry (`root` carries position, `hull` carries heading), the tree (`group`, `lights`, `star`) and every other mesh. Later sessions change the scene through these, they do not rebuild it.
6. **Reflections are baked for the default view.** Streaks under the skyline use `CAMERA.azimuthDeg` and `CAMERA.elevationDeg`. If the default view changes, the streaks follow automatically, but they stay fixed when the user orbits.
7. **No bright UI.** The caption and stats are dim blue-grey. The buttons have bold, soft blue-grey labels (about 9.8:1 on, 5.7:1 off) on a near-opaque dark fill, so they read over the scene. Nothing white, no light panels, nothing that glows or brightens beyond a shade on hover.
9. **Nothing makes sound until the user asks.** Create the `AudioContext` only from a user click. Mute must be instant.
10. **Moving things never cross land or each other.** Boat routes come from the traced shores. Run `harbour.ferryCheck()` and `harbour.boatCheck()` after any change to the coast, the piers, a route or a timetable.
11. **Calm by default.** On load only the snow is on. The Symphony, fireworks, music and tree show start only from a click.
8. **Camera limits come from `CAMERA` in config.** The camera must never go near or under the water (minimum elevation 12 degrees).
