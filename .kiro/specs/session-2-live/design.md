# Session 2: Live scene - Design

## Frame loop

`main.ts` calls `HarbourRenderer.frame(now)` on every animation frame. The renderer works out `dt` (capped at 0.1 s, so a hidden tab never makes anything jump), updates the orbit controls, then calls `HarbourScene.update(dt, camera, pixelRatio, zoom)`, which moves the snow, the ferry and the tree show and says whether anything moved. Since review 2 something always moves (the Wheel turns, the tram runs, lights twinkle), so it draws every frame. `renderer.animate = false` (dev tools only) holds the boats still for checks and screenshots.

## Snow (`snow.ts`)

16,000 points in a box 800 by 760 wide and 161 tall, centred on the harbour. Big enough that the sky is full of flakes at elevation 24 and zoom 0.7. Each flake has a start height, a speed (2.2 to 3.6 units a second), a phase and a size. The vertex shader drops it from its start height and wraps it to the top (`mod`), sways it on two slow sines, fades it in at the top and out just above the water. The fragment shader draws a soft dot. Normal alpha blending, depth test on (buildings hide the flakes behind them), depth write off. The bounding sphere covers the whole fall, so the mesh is never culled wrongly. Flake size is 2 to 3.8 CSS px times the pixel ratio, growing a little with zoom.

## Ferry (`ferry-route.ts`, `ferry.ts`)

- Piers: `LANDMARK_PX.ferryPierTst` (432, 301) and `ferryPierCentral` (349, 384), on the traced shore. Central Pier 7 is west of the Wheel, which stands between Piers 9 and 10.
- Berth: out from the quay along the shore's water normal, so the near end of the hull stops `FERRY.berthGap` (1.2) short of the quay. The ferry berths end-on, like the real one.
- Route: a cubic curve from berth to berth. It leaves each pier square to the quay and bows about 6 units out of the 52-unit straight line. Positions are by arc length (a 240-step table).
- Timetable (`FERRY`): 6 s berthed, 32 s crossing, round trip 76 s. Speed rises along a half-cosine over the first 22% of each crossing and falls the same way at the end. The heading follows the curve's tangent, at most about 9 degrees a second.
- The hull never turns round. `setPose` sets position and heading, flips the wake (`scale.x` = ±) to trail behind the stern, scales it with the speed, hides it when berthed, and adds a slight roll and pitch.
- Glints beside the hull, under the lit windows on both sides, and the wake (a V of broken foam, churned water behind the stern, a bow wave) turn with the hull. One extra draw call for the wake, hidden when berthed.
- Check: `harbour.ferryCheck()`. Every 0.05 s of a round trip, every point round the waterline (about every unit) is tested against both traced shores (`waterClearance`). The outline grown by 0.6 is tested against every triangle above the water within 14 units of the route (land, quays, buildings, the Wheel's pavilion, podiums), in plan, through a grid. It also reports berth times, bow, the fastest turn and whether the trip ends where it started.

## Tree light show (`tree-show.ts`, `ui/tree-click.ts`)

- The tree's 110 instanced lights are recoloured and scaled each frame while the show runs. There are four patterns, each 7 s, cross-fading over the last second: chase (bands running up the spiral), twinkle (each light on its own rhythm), spin (a beam sweeping round), and wave (rings of red, gold, green and white rising). The show fades in and out over 0.6 s. When it has faded out, the colours and matrices are restored exactly.
- Glow: a 26-unit disc turned to the camera each frame, additive, pulsing between about 0.16 and 0.48. Sparkles: 44 points rising and fading, motion in the shader. One draw call each, visible only while the show is on or fading.
- Hit area (`HarbourRenderer.hitsTree`): anywhere within 9 world units of the tree's axis as drawn on screen, and never less than 26 px, at any zoom and camera angle, including `?map`.
- Click versus drag (`TreeClick`): a click is one pointer, primary button, released within 5 px (10 px for touch and pen) and 0.7 s. A second pointer, another button, a cancel, or moving past the slop spoils the gesture. Hovering with the mouse sets `cursor: pointer` on the canvas.
- `measureTreeHeight` measures only the body, star and lights, so the show's glow does not change the measured tree.

## Music (`audio/music-box.ts`)

- "Silent Night" (Gruber, 1818, public domain) in 6/8, about 0.34 s an eighth note, with a low note each bar (C, G7, F) and a fifth on the second beat. 24 bars, then a one-bar rest, looping.
- Each note is three sine partials (1x, 2x, 4.2x) with a 6 ms strike and an exponential ring. The chain is master gain, then a 3.6 kHz low-pass, then a gentle compressor. The master volume is 0.25, so a single note peaks at about 0.075 of full scale.
- A look-ahead scheduler runs every 100 ms and schedules notes 0.5 s ahead on the audio clock.
- The `AudioContext` is created in `start()`, from the button's click. `stop()` cancels scheduled gain, ramps to 0 in 10 ms, stops the scheduler and suspends the context 60 ms later.

## Camera panning (`camera-rig.ts`, `CAMERA.pan`)

- The controls were already there in OrbitControls: right button `PAN`, two fingers `DOLLY_PAN`, ground-plane panning (`screenSpacePanning = false`), so the orbit centre slides over y = 0. `panSpeed` is now 1, so the ground moves with the pointer across the screen.
- The old fixed box (±90 by ±60 round the start) is replaced by `panLimits()`, which is worked out from the frame at the current zoom and angle on every `change` event and on resize:
  - Along x: `reach = min(250, 370 - frameHalfWidth)`. Zoomed out the frame is wide, so the reach is shorter (200 at zoom 1, 125 at 0.7, 250 at 4).
  - Across: from the Island shore at that x minus `inland`, to the Kowloon shore plus `inland`. `inland = 0.45 × nearestHalf × sqrt(cos²az + sin²az·sin²el) / sin el`. A shore running along x shows on screen that far from the orbit centre. `nearestHalf` is the frame's lower half-height, which is shorter than the upper by `frameShift`. That shift does not scale with zoom, which matters at zoom 4. The result is capped at 150 units south and 200 north of the start.
  - y is pinned to the ground. The camera is kept at least 150 above the water, although the 24-degree floor already keeps it at 211 or more.
- Zooming in close to the edge of the limits pulls the orbit centre back towards the water, because the limits close in as the frame shrinks.
- `setView` (dev tools) drops any damping still easing out, so a scripted view lands exactly.
- Measured (`harbour.harbourInView()`, water share of a 24 by 16 grid of screen rays): at every pan limit tried, from zoom 0.7 to 4, azimuth -7 and 55, and elevation 24 and 46, at least 9.6% of the screen is still harbour.

## Review 2: a rich, live scene

### Moving things (`dynamic-layer.ts`, `movers.ts`)

Every small moving thing except the Star Ferry (which kept its own meshes) is drawn into three shared meshes: lit bodies, self-lit glow, and additive light on the water. Each thing is a part with a matrix. Each frame the layer moves the vertices of the parts that changed into the shared buffer (9,042 vertices in all). That is one draw call per material for every boat, the Wheel, the sleigh, the drones and the tram together.

- The Wheel's rims, spokes and 20 gondolas moved from the static landmark into `Wheel`. One turn takes 150 s. The gondolas hang level.
- The sleigh: every 95 s, from 20 s in, Santa's sleigh and reindeer cross from x -240 to 240 at height 96, behind the Island skyline (z -92), in 24 s.
- The drones: 32 lights fly up from the water over 7 s and form a Christmas tree 28 high, with a star, facing the default camera, over the open water east of the Tsim Sha Tsui tip (`DRONES.centre` -80, -12; base 10). Higher up they sat in front of the lit Island skyline and could not be seen. They fly while the tree light show is on.
- The Peak Tram: a lit car rides the track in 40 s and pauses 12 s at each end.

### Boats (`boat-routes.ts`, `boats.ts`, `boat-check.ts`)

Every route repeats within `BOATS.commonPeriod`, 228 s (three Star Ferry round trips), so the check covers every meeting.

| Boat | Route | Timing |
| --- | --- | --- |
| Star Ferry | Unchanged | 76 s round trip |
| Cargo ship (34 long) | Through the harbour from Lei Yue Mun westwards, in the fairway; hidden past x ±385 | 190 s across, offset 142 s |
| North Point ferry (18 long) | North Point to Hung Hom on the same eased timetable as the Star Ferry | 42 s crossing, 15 s at each pier |
| Junk with red sails | A slow loop off Wan Chai | 114 s a loop |
| Launch | A loop off Tsim Sha Tsui East | 76 s |
| Launch | A loop off ICC, the other way round | 57 s |

`harbour.boatCheck()` steps every boat through 228 s and tests its waterline against both shores, its outline against every built triangle above the water, and its distance to every other boat. The cargo offset was chosen with `harbour.boatOffsets()`. Each boat has lit windows or lamps, glints on the water and a wake that grows with speed.

### Symphony of Lights (`symphony.ts`)

One shader mesh, hidden when off. Three lasers from each of seven roofs (Two IFC, Bank of China, Central Plaza, ICC, the Harbour City gateway and octagon towers, Rosewood) sweep slowly in elevation and direction. Searchlights, warm white at 0.55, cross the harbour from Two IFC, Central Plaza, ICC and Rosewood. Every landmark outline and crown is redrawn as a ring whose colour moves through the palette in slow patterns. Palette: warm white, gold, green, red, cool white-blue, amber. The show fades in and out over 1.6 s.

### Fireworks (`fireworks.ts`)

One `Points` mesh, hidden when off, all motion in the shader. 35 shells in 27.7 s: a 20 s main show and an 8-shell finale. Shells rise for 2.0 to 2.6 s from barges in the middle of the harbour (x -60 to 40) and burst at 92 to 118 into 130 sparks with two short trailing tails, which fall and fade. The reflection on the water is each burst squashed to 0.2 of its height with a streak below. A true mirror image would land on the far shore in this view. With the music on, `MusicBox.firework()` plays a soft thump for each launch and a crackle for each burst, at 0.35 of the music's level. With the music off, nothing is created.

### The Peak Tower and the tram (`peak-tower.ts`)

- The Peak Tower (114.14996, 22.27133) keeps its real longitude. It stands 65 units inland on the slope behind Central, nearer the shore than it really is, because the scene's hills are compressed. `harbour.landmarks()` shows 75 px (about 700 m) offset with a note.
- Drawn at 1.4 times the other landmarks' scale so its shape reads: a podium, four piers, and the wok-shaped bowl with its rim rising at both ends, a warm floodlight and a gold rim line.
- The track runs from Garden Road up the slope, with small lights along it.

### Lights and decorations (`twinkle.ts`, `decorations.ts`)

- One shader mesh draws every light that changes on its own: steady, window (switches on and off now and then), twinkle and chase modes. 4.5% of windows twinkle, chosen by a hash of their position, so the seeded city layout is unchanged.
- About 35% of hill lights shimmer. 40% of street lamps have a soft glow pool.
- Strings of red, gold, green and white lights swag between the lamp heads along the Kowloon promenade and run along the Island waterfront.
- Christmas outlines on front-row buildings: 10% of the first two Island rows, 12% of Kowloon blocks within 28 units of the water.
- The Central waterfront display, 11.5 east of the Wheel: a cone of light strings with a gold star and gift boxes.
- Reduced motion: the twinkle clock stops and the sleigh is grounded.

## Review 3: richer still

### Christmas lights on the buildings (`festive-lights.ts`, `buildings.ts`)

- Each building type now records where lights can hang: its front face (half-widths at bottom and top, z at bottom and top for tapering towers, the heights it runs between) and the outline of its top roof. Setbacks use the bottom tier's face and the top tier's roof; podium towers the tower; chamfered slim towers the narrower face between the cut corners; stepped slabs their front section.
- Shares that wear lights: Island rows 0, 1 and 2 at 66%, 46% and 24%; Kowloon blocks within 36 of the water at 50%. Chosen with `hash3` of the position, so the seeded city is unchanged. A building already wearing an outline keeps it and gets no roofline.
- On each: a roofline string (spacing 0.8, one of five colour schemes, chase), corner strings on 40%, and a picture on 75% when one fits (cell 0.36 to 1.0 units, at most 70% of the face's height, near the top). Pictures are chosen by weight: tree 3, star 2, snowflake 2, wreath 1.5, XMAS 1.5, bell, gift and NOEL 1.
- 9,990 bulbs and 102 pictures. One `Points` mesh, additive, depth-tested, no fog. Point size is the bulb's world radius times the orthographic projection's pixels per unit (read from the drawing buffer in `onBeforeRender`), clamped to 2.2 to 18 px.

### Drone show (`drone-show.ts`)

- 256 drones over the water at (-92, 15), base 16 above the water, in a plane facing the default camera. Pictures are sampled evenly along polylines (`sampleCurves`) to exactly 256 points; the letters use a 5 by 7 grid (218 drones) and the rest draw a line under them.
- Timeline: lift off from a grid of pads on the water over 7 s (outside drones first), hold 6.5 s, morph 3.6 s with a staggered start and a 1.2-unit rise mid-flight, round the five pictures. Off: land over 5 s with the lights fading out.
- Matching: from one picture to the next is greedy nearest-free-place, farthest drones first, worked out once at load (5.6 ms in the headless browser). Only lift-off is matched at run time.
- Reflections: each drone has a second point on the water, `above × cot(elevation) × 0.42` towards the camera, at 0.34 brightness with a slight waver, dropped where `waterClearance` is under 1.
- CPU: about 0.5 ms a frame for the drones in the headless browser.

### Fireworks

`FIREWORKS`: barges from x -115 to 85, bursts at 86 to 124, spark speeds 80 (peony, ring), 66 (palm), 44 (willow), 190 sparks, flash 120. Main show to 17.5 s in volleys of 2 to 4 shells every 1.3 to 2 s, spread across the span; finale of three waves of 9 shells, 1.1 s apart, the last gold willows and white peonies from the middle out. 63 shells, 50,549 points, 27.9 s.

### Cruise ship (`boats.ts`)

46 long, 7.6 beam. Lane: west to east, from the western approach south of the cargo lane past Central, between the cargo lane and Tsim Sha Tsui, south of the Hung Hom launch's loop and out towards Lei Yue Mun. Travel 212 s, offset 27 s in the 228 s common period, chosen with `harbour.passTimetables()` and `harbour.passConflicts()`: closest approach 3.49 units (to the cargo ship). About 1,400 triangles in the moving layers, no new draw calls.

## Review 4: readable lights and scrolling text

### Building lights (`festive-lights.ts`, `FESTIVE`)

- Bulbs are larger: roofline 0.46 every 1.0, corner strings 0.38 every 1.2. Each is drawn as a soft glow 1.7 times its diameter (`halo`), at least 3 px and at most 32 px, so a bulb reads at the default zoom.
- Pictures are bigger: cell 0.75 to 1.5 units, up to 80% of the face's height, margin 0.5, bulbs half the cell, on 85% of decorated buildings when one fits. The tree (7 rows), star and wreath were slimmed so they fit more faces; "XMAS" and "NOEL" also come stacked one letter above the next (`stackedWord`) for narrow faces.
- Weights: tree 3, star 2.5, wreath 2, XMAS 2, stacked XMAS 2, NOEL 1.6, stacked NOEL 1.6, snowflake 1.5, bell and gift 0.3 (gifts were crowding the rest out).
- Bigger pictures need bigger faces, so there are fewer of them: 65 pictures (from 102) and 7,321 bulbs (from 9,990), each far easier to read. Colours unchanged.

### Marquee (`marquee.ts`, `marquee-font.ts`, `MARQUEE`)

- Text is a bitmap 14 rows tall: hand-drawn 13 by 14 characters for 聖誕快樂 (no font files are shipped and system fonts differ between machines), a 5 by 7 Latin font doubled, and a 12 by 14 heart. `messageColumns` turns the messages into one loop of columns with 16 blank columns between messages (68.8 s round).
- `building-kit.ts` has an optional `marquee(name, lo, hi, bottom, phase)` hook. `landmarks.ts` calls it for Two IFC (between its first two rings, bottom 38.5) and ICC (between its second and third rings, bottom 43, 24 s into the loop so the towers differ). `skyline.ts` places LEDs at 0.86-unit pitch round the facade's outline, 0.22 in front of it, with a dim gold frame row above and below, and adds a dark glass loft (`0x121826`, 0.1 proud) behind the band to the skyline body: 40 triangles, no draw call.
- The 1,472 LEDs are appended to the building lights' `Points` layer, drawn crisp (`led` mode, halo 1.2). Each frame `Marquee.update(ambientTime)` writes their colours only, through `addUpdateRange`. A light's brightness crossfades between the column it shows now and the next, so the text glides instead of stepping. Unlit LEDs glow at 6% so the band reads as a band. About 0.02 ms a frame on the CPU in the headless browser.
- The band wraps the whole tower; its seam is at the back, so the text reads left to right on the camera side. Under reduced motion `ambientTime` stands still, and so does the text.

## Review 5: vertical tower text, tower fireworks, more Island landmarks

### Vertical text (`marquee.ts`, `marquee-font.ts`, `MARQUEE`)

- The front face of each shaft (the plan edge furthest towards local +z) carries a grid of 13 LED columns (one per column of the 13-wide characters) by 82 rows (five 14-row characters with 3 rows between). Two IFC: heights 6.5 to 55.5, row pitch 0.6. ICC: 18 to 70.5 (above the Kowloon roofs in front of it), pitch 0.64. 2,132 LEDs on both.
- Each LED is a point in the festive layer drawn in `led` mode as a bar one column wide and 62% of a row tall, so lit LEDs in a row join into a strip with dark gaps between rows: the facade's own horizontal strips. Unlit LEDs glow at 3.5%. No backing panel; the shafts' glass is dark (`DARK_GLASS`, glow 0.07 to 0.16), and the vertical ribs are left off the front faces.
- Pages: 聖誕快樂, MERRY, XMAS, I♥HK, each stacked and centred in the window, 10 blank rows between pages. Each holds 7 s, then the column scrolls up to the next at 12 rows a second on average, eased in and out; while it moves each LED row crossfades between two rows of text. Loop 54.4 s; ICC starts 28 s in. About 0.03 ms a frame on the CPU.

### Tower fireworks (`fireworks.ts`, `TOWER_FIREWORKS`)

- A new kind, `fan`: streaks that leave a point on a building with no rising shell. Each streak is a head and 14 tail points 0.034 s apart, drag 1.5, gravity 4, so it arcs over and droops; the head is mirrored on the water.
- Two IFC salvos at 3, 9 and 15 s and with the finale's first and third waves: a crown fan of 15 red and gold streaks over ±65°, and fans from both sides at heights 70 to 16 (three streaks each at 52°, 28° and 6°, speed 12 at the top to 32 at the bottom), 0.05 s apart from the top down.
- Wan Chai: the tallest high-rise or tower within 30 of Central Plaza on each side fires a 9-streak gold fan, five times.
- 115 fans, 7,555 more points (58,104 in all), same draw call. Only crown and rooftop fans send sound events.

### Landmarks (`landmarks.ts`, `skyline.ts`, `center-neon.ts`)

- Central Plaza: shaft glow dimmed to dark gold, floor bands faint, two pairs of bright gold strips inside each corner (upper and lower runs), the pyramid glowing gold, the spire to 54 with a blue-white top.
- Two IFC: dark glass shaft, setbacks brightening upwards, crown fins in warm white and a lantern of glow inside them.
- Convention and Exhibition Centre: built along the traced shore of the Wan Chai reclamation from 3.6 to 15.5 back from the water, 25 wide: a glass hall 3.2 high lit from inside with mullions and floor lines, and two double-sided roof wings (rise 6.2 to the east, 3.8 to the west) whose front edges overhang and carry white light. Its wing edges join the Symphony's outlines.
- The Center at map (291, 404): chamferedSquare 4.4, shaft to 34, three steps to 41.6, mast to 50. 22 neon loops (every 1.6 units, then the steps), 2,360 points in the festive layer; `CenterNeon` writes one colour per loop each frame, a 44 s round of 11 colours, each loop 0.07 of a step behind the one below.
- Both are built after the city with their own random numbers (`buildLaterLandmarks`). Ordinary Island buildings on their plots are still worked out by `ghostBuilding` (same random numbers used, nothing drawn), so the other 1,109 buildings are exactly as before; 16 were left out. Festive pictures: 62 (3 were on the left-out buildings).

## Review 6: the moon, spectator boats, a brighter Convention Centre

### The moon (`moon.ts`, `MOON`)

- A first try painted the moon on a canvas behind the 3D canvas, like the stars. It did not show: the haze wall is additive, and additive blending also adds to the canvas's alpha, so the sky area of the 3D canvas is nearly opaque. The moon is instead in the scene, so the hills and buildings hide it by depth.
- The disc is a camera-facing fan (24 segments, four rings of shaded vertex colour: limb darkening, soft maria, a hair of shadow on the waning limb for 98.5% lit) and a glow of four rings out to 4.2 radii. It is a part of the moving water layer (additive, no fog) placed 40 units in front of the far plane at screen (15.5%, 11.5%), with a radius of 3.6% of the view's height whatever the zoom. It is placed again only when the camera moves.
- The path: 80 glints on the water along the screen column under the moon, from where the water starts below the far shore, up to 135 units towards the viewer, 0.8 to 5.5 half-width, brightness 0.36 far to 0.07 near. Glints that would touch land are left out. 77 lie on the water in the default view.
- The map view hides both. About 420 triangles in all.

### Spectator boats (`boats.ts`, `BOATS.spectators`)

- Nine boats, four sailing yachts and five motor yachts, 4.5 to 6 long, on `AnchoredRoute`: fixed position, bows east, swinging ±0.1 rad over 140 s. At anchor they also rise and fall (0.07) and pitch (0.03 rad) as well as roll, each on its own phase. No wake; fewer glints than the moving boats.
- Off the Avenue of Stars between the Kowloon shore and the fairway, and off Admiralty between the cruise lane and the Island shore, east of the Star Ferry. Checked with `harbour.boatCheck()`: closest approach 3.14 between two spectators, at least 3.96 from every moving boat.

### Camera flashes (`fireworks.ts`, `CAMERA_FLASHES`)

- A new kind `camera` in the fireworks' points: one point each, 13 px, white, gone in 0.11 s. Each boat gets its own timetable: first flash after 2.6 s, then gaps of 0.8 s plus an exponential spread (mean 3.4 s, 1.7 s once the finale starts), a random place on its deck. 85 flashes, at most three lit at once. No sound.

### Convention Centre

- Wings: rise 7.6 (east) and 4.8 (west), overhang 3.0 and 2.0, profile `sin^0.55` (steeper ends), back falling faster, so the two humps and the low middle read. Roof paler (`0x8a93a8`) with a glow brightest at the front; front edge 0.55 wide at 1.15, a second line along the crown, brighter end lines; a warm lit soffit under the overhang.
- Glass: warm white 0.78 to 0.6 up to 3.2, cool white under the roof, brighter mullions and floor lines, reflections every second bay.

## Review 7: moon button, a quieter moon, airliners

### Moon button (`hud.ts`, `moon.ts`)

`Hud.moon` is a toggle like the others, on at start. `Moon` keeps two flags, the button and the map view, and shows the disc and the path only when the button is on and the map view is off. Turning it off folds the disc's part and clears the path's glints; nothing else is touched.

### A quieter moon (`MOON`)

Radius 2.9% of the view's height, y 12%, face brightness 0.78, halo 0.13 at the limb falling to nothing at 3.4 radii over four rings; path brightness 0.27 far to 0.05 near.

### Airliners (`aircraft.ts`, `AIRCRAFT`)

- Each plane is four parts of the moving layers: the airframe with its steady lights (glow layer, about 75 triangles), the two wingtip strobes and the beacon (glow layer, shown only while they flash), and the landing-light glow (water layer, additive, a soft disc turned to face the camera, 2.2 units across times the plane's scale).
- Eastbound: z -120 over the Island hills, climbing from 80 to 88, 56 s to cross 680 units, every 150 s from 14 s. Westbound: z 60 over Kowloon, descending from 268 to 263, 72 s, every 196 s from 86 s, scale 1.15, brighter landing lights. Heights were chosen by projecting through the default camera: about 25 to 60 px from the top of a 1,002 px view. The highest fireworks are at about 96 px and the sleigh at about 94 px in the middle of the view; the drone show is at about 575 px.
- Strobes double-flash (0.06 s, again at 0.16 s) every 1.4 s; the beacon flashes 0.14 s every 1.05 s; each plane is out of step with the other. The planes run on the scene clock and are switched off with the sleigh under reduced motion. About 320 triangles for both.

## HUD

The bottom-right corner has four dim buttons (`#toggle-snow`, `#toggle-symphony`, `#toggle-fireworks`, `#toggle-music`) with `aria-pressed`. Since the Pages change they have bold 13 px soft blue-grey labels (`#a9b6d0` on, `#7d8aa6` off) on a near-opaque dark fill (`rgba(6, 9, 18, 0.9)`) with a thin dark border, so they read over the scene; nothing brightens on hover beyond a shade. Review 7 adds `#toggle-moon` (on at start) between Snow and Symphony. The caption reads "drag to orbit · right-drag or two-finger drag to pan · scroll or pinch to zoom · click the tree".

## Draw calls

| State | Calls | Triangles |
| --- | --- | --- |
| Default view (review 7) | 21 | 118,959 |
| Symphony on (review 7) | 22 | 120,227 |
| Fireworks running (review 7) | 22 | 118,959 |
| Tree show and drones (review 7) | 24 | 118,961 |
| Tree show, Symphony and fireworks together (review 7) | 26 | 120,229 |
| Default view (review 6) | 21 | 118,639 |
| Symphony on (review 6) | 22 | 119,907 |
| Fireworks running (review 6) | 22 | 118,639 |
| Tree show and drones (review 6) | 24 | 118,641 |
| Tree show, Symphony and fireworks together (review 6) | 26 | 119,909 |
| Default view (review 5) | 21 | 116,801 |
| Symphony on (review 5) | 22 | 118,061 |
| Fireworks running (review 5) | 22 | 116,801 |
| Tree show and drones (review 5) | 24 | 116,803 |
| Tree show, Symphony and fireworks together (review 5) | 26 | 118,063 |
| Default view (review 4) | 21 | 117,115 |
| Symphony on (review 4) | 22 | 118,331 |
| Fireworks running (review 4) | 22 | 117,115 |
| Tree show and drones (review 4) | 24 | 117,117 |
| Tree show, Symphony and fireworks together (review 4) | 26 | 118,333 |
| Default view (review 3) | 21 | 117,075 |
| Symphony on (review 3) | 22 | 118,291 |
| Fireworks running (review 3) | 22 | 117,075 |
| Tree show and drones (review 3) | 24 | 117,077 |
| Tree show, Symphony and fireworks together (review 3) | 26 | 118,293 |
| Default view (review 2) | 20 | 115,904 |
| Symphony on | 21 | 117,120 |
| Fireworks running | 21 | 115,904 |
| Tree show and drones | 22 | 115,906 |
| Before review 2: default, ferry sailing | 16 | 106,290 |

Fireworks are points, so they add no triangles. Moving things cost about 0.26 ms a frame on the CPU on average (0.7 ms at most) in the headless browser.
