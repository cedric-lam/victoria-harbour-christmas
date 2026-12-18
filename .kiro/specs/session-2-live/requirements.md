# Session 2: Live scene - Requirements

Session 1 (the static scene, PR #1) is merged into `main`. This session makes the scene live with four features. Review 1 added panning (R6), and review 2 made the whole scene richer (R7 to R12). Everything from Session 1 stays as it is: the traced terrain, both dense shores, every landmark at its position, the natural night palette, the tree's size and sight lines, orbit and zoom, `?map`, and the `harbour.proportions()`, `landmarks()` and `framing()` checks.

### R1. Snow toggle

1. Snow SHALL fall gently and slowly over the whole harbour, as small soft flakes, filling the sky at every camera angle the orbit allows.
2. It SHALL be one draw call (`THREE.Points`), with all motion computed in the vertex shader, so a frame costs one uniform update on the CPU.
3. A dim "Snow on / Snow off" button in the HUD SHALL turn it on and off. Snow is ON by default.
4. When the system asks for reduced motion (`prefers-reduced-motion: reduce`), snow SHALL start off, and SHALL turn off if the setting changes while the page is open.

### R2. Star Ferry crossing

1. The ferry SHALL sail back and forth between the Tsim Sha Tsui pier (beside the clock tower) and the Central pier (beside the Observation Wheel), on a gentle arc.
2. It SHALL sail slowly, pause at each pier, and ease in and out of each stop. It is double-ended, so it never turns round.
3. A wake and broken light glints SHALL follow the ferry. The wake trails behind whichever end is the stern and grows with the speed.
4. The hull SHALL never touch land or anything built: `harbour.ferryCheck()` sails a whole round trip and checks every point round the waterline against both traced shores, and the hull grown by a margin against every triangle built above the water near the route.

### R3. Click the tree for a light show

1. Clicking or tapping the tree SHALL start a light show: the lights chase, twinkle, spin and wave in patterns, a soft glow pulses, and a few sparkles rise. Clicking again SHALL stop it and return the tree to its calm steady lights.
2. The tree SHALL be easy to click at the default view: a generous hit area round it, and a pointer cursor on hover.
3. Only a click without a drag SHALL count: a press and release within a few pixels and under 0.7 seconds, with one pointer, primary button. Orbit drags, pinches and pans never trigger it.

### R4. Music, default off

1. A dim "Music on / Music off" button in the HUD. Music is OFF by default. No audio context is created and no sound is made until the user clicks it.
2. The music SHALL be synthesised with WebAudio, with no audio files: a soft music-box tune, looping, at a modest volume.
3. Turning it off SHALL be instant (a 10 ms fade to avoid a click), after which the audio context is suspended.

### R6. Camera panning (added after the first review)

1. Right-drag, and a two-finger drag on touch, SHALL pan the view up, down, left and right over the ground. Left-drag still orbits, and the wheel and pinch still zoom.
2. A pan or orbit drag SHALL never start or stop the tree light show. A click or tap on the tree still does, wherever the view has been panned.
3. The pan SHALL be clamped so the harbour cannot be lost off-screen. The orbit centre stays within 250 units of the harbour's middle along it, and stops before the side of the frame passes the end of the scenery. Across the harbour, it stays close enough to the water that the nearest shore sits no more than 45% of the way from the frame's middle to its edge, at the current zoom and angle. It never goes further than 150 units south or 200 north of the start.
4. The orbit centre SHALL stay on the ground (y = 0), and the camera SHALL stay above the water (the elevation floor keeps it at least 211 units up, and a guard keeps it at least 150 up).
5. The on-screen hint SHALL mention panning.

### R7. More boats (review 2)

1. Besides the unchanged Star Ferry, the harbour SHALL carry a cargo ship passing through from Lei Yue Mun to the west, a larger ferry crossing between North Point and Hung Hom, a traditional junk with red sails, and two small launches. Each is lit, with glints and a wake, on a slow route.
2. No boat SHALL touch land or anything built, and no two boats SHALL come within 2 units of each other. `harbour.boatCheck()` checks every boat over the whole common period (228 s, three Star Ferry round trips).

### R8. Symphony of Lights (review 2)

1. A dim "Symphony" HUD button, OFF by default, SHALL start a light show on both shores: coloured lasers sweeping from the roofs of Two IFC, Bank of China, Central Plaza, ICC, Harbour City and Rosewood; searchlights crossing the harbour from four of them; and the landmark outlines and crowns changing colour in patterns.
2. Sweeps and colour changes SHALL be slow, and the show SHALL fade in and out over 1.6 s. No strobing. Colours stay in the night palette: no pink, magenta or teal.

### R9. Fireworks (review 2)

1. A dim "Fireworks" HUD button, OFF by default, SHALL launch a show of 20 to 30 seconds over the middle of the harbour: rising shells, coloured bursts, falling sparks and a finale, with reflections on the water. It turns itself off when the show ends; a second click stops it early.
2. Fireworks SHALL be silent unless the music is on. With music on, each launch and burst makes a soft sound through the same audio context.

### R10. The Peak Tower and the Peak Tram (review 2)

1. The Peak Tower SHALL stand on the slope behind Central, at its real longitude, with its wok-shaped top, lit warmly and visible in the default view. The scene's hills are compressed, so it stands nearer the shore than it really is; `harbour.landmarks()` reports the offset with a note.
2. The Peak Tram track SHALL run up the slope from Garden Road, lit, with a car moving up and down it.

### R11. A richer scene (review 2)

1. The Observation Wheel SHALL turn slowly (150 s a turn) with lit gondolas that hang level.
2. Christmas decorations: strings of coloured lights along both promenades, lit Christmas outlines on some front-row waterfront buildings, and a light display (a cone of light strings with a gold star, and gift boxes) on the Central waterfront beside the Wheel.
3. Santa's sleigh with reindeer SHALL cross the sky high above the harbour now and then (once every 95 s, 24 s across), small.
4. A small share of windows SHALL twinkle or change, some lamps SHALL have a soft glow pool, and some hill lights SHALL shimmer, all slowly.
5. While the tree light show is on, 32 drones SHALL fly up and form a Christmas tree of lights over the open water east of the Tsim Sha Tsui tip.
6. When the system asks for reduced motion, the twinkling stops and the sleigh does not fly. The boats and the Wheel keep their slow movement.

### R12. Calm defaults (review 2)

1. On load, snow is on and everything else is off: Symphony off, fireworks off, music off, tree show off, no drones, no audio context.
2. No orbit drag, pan drag or wheel zoom SHALL toggle any button or show.

### R5. Performance

1. At most about 20 draw calls in the default view. After review 2 it is 20: the twinkling lights add one, and the moving things (all the boats except the Star Ferry, the Wheel, the sleigh, the drones and the tram) add three shared meshes. The Symphony adds one only while it is on (21), the fireworks one only while they run (21), and the tree show two (22, with the drones).
2. Triangles stay under 120,000 (115,904 in the default view, 117,120 with the Symphony on).
3. The CPU cost of moving things each frame SHALL be measured and reported. Smoothness on the Surface Laptop 4 is for the user to verify: there is no GPU in the sandbox.

### Acceptance test

1. `npm run build` and `npm run typecheck` pass. The dev tools are not in the production bundle.
2. Snow falls; the button turns it off and on; reduced motion starts with it off.
3. `harbour.ferryCheck()` returns `ok: true` for a whole round trip.
4. A real click on the tree starts the show and a second click stops it; a drag that starts on the tree does not.
5. No audio context exists until the music button is clicked; it plays after, and stops at once.
7. Review 2: `harbour.boatCheck()` returns `ok: true`. The Symphony and Fireworks buttons start and stop their shows; the fireworks end by themselves and make no sound with the music off. The Wheel turns, the sleigh crosses, the tree click flies the drones. The defaults are calm (R12).
6. `harbour.proportions()` all PASS, `harbour.landmarks()` offsets 20 px or less, `harbour.framing()` both shores in frame.
