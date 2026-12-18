# Session 2: Live scene - Requirements

Session 1 (the static scene, PR #1) is merged into `main`. This session makes the scene live with four features, and only these four. Everything from Session 1 stays as it is: the traced terrain, both dense shores, every landmark at its position, the natural night palette, the tree's size and sight lines, orbit and zoom, `?map`, and the `harbour.proportions()`, `landmarks()` and `framing()` checks.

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

### R5. Performance

1. At most about 20 draw calls. Snow and the ferry's wake add one each (16 in the default view); the tree show's glow and sparkles add two more only while the show is on (18).
2. Triangles stay under 120,000 (about 106,300).
3. The CPU cost of moving things each frame SHALL be measured and reported. Smoothness on the Surface Laptop 4 is for the user to verify: there is no GPU in the sandbox.

### Acceptance test

1. `npm run build` and `npm run typecheck` pass. The dev tools are not in the production bundle.
2. Snow falls; the button turns it off and on; reduced motion starts with it off.
3. `harbour.ferryCheck()` returns `ok: true` for a whole round trip.
4. A real click on the tree starts the show and a second click stops it; a drag that starts on the tree does not.
5. No audio context exists until the music button is clicked; it plays after, and stops at once.
6. `harbour.proportions()` all PASS, `harbour.landmarks()` offsets 20 px or less, `harbour.framing()` both shores in frame.
