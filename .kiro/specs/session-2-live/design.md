# Session 2: Live scene - Design

## Frame loop

`main.ts` calls `HarbourRenderer.frame(now)` on every animation frame. The renderer works out `dt` (capped at 0.1 s, so a hidden tab never makes anything jump), updates the orbit controls, then calls `HarbourScene.update(dt, camera, pixelRatio, zoom)`, which moves the snow, the ferry and the tree show and says whether anything moved. It draws when the camera moved, the window changed, or something moved. With the snow off and the ferry paused (`renderer.animate = false`, dev tools only) it goes back to drawing on demand.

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

## HUD

The bottom-right corner has two dim buttons (`#toggle-snow`, `#toggle-music`) with `aria-pressed`. They are dark blue-grey text on a nearly transparent dark fill with a thin dark border, and nothing brightens on hover beyond a shade. The caption reads "drag to orbit · right-drag or two-finger drag to pan · scroll or pinch to zoom · click the tree".

## Draw calls

| State | Calls | Triangles |
| --- | --- | --- |
| Default view, ferry sailing | 16 | 106,290 |
| Ferry berthed (wake hidden) | 15 | 106,240 |
| Tree show on | 18 | 106,292 |
