# Session 2: Live scene - Requirements

Session 1 (the static scene, PR #1) is merged into `main`. This session makes the scene live with four features. Review 1 added panning (R6), review 2 made the whole scene richer (R7 to R12), review 3 enriched it further (R13 to R16), review 4 made the building lights readable and added scrolling text on two towers (R17, R18), review 5 turned that text vertical and added tower fireworks and three Island landmarks (R19 to R22), review 6 added the moon, spectator boats and a brighter Convention Centre (R23 to R25), and review 7 a moon button, a quieter moon and airliners (R26 to R28). Everything from Session 1 stays as it is: the traced terrain, both dense shores, every landmark at its position, the natural night palette, the tree's size and sight lines, orbit and zoom, `?map`, and the `harbour.proportions()`, `landmarks()` and `framing()` checks.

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

### R13. Christmas lights on the waterfront buildings (review 3)

1. Many more front-row buildings on BOTH shores SHALL wear Christmas lights: bulbs along the roofline, strings down the front corners on some, and on many a picture in lights on the face that looks at the harbour (Island) or the camera (Kowloon): a tree, a star, a snowflake, a bell, a wreath, a gift, "XMAS" or "NOEL".
2. Warm gold, red, green and warm white, with cool white only for snowflakes. No pink or teal. Changes are slow (a chase wave or a soft glow of several seconds); nothing blinks.
3. The bulbs SHALL be points sized in world units, in one draw call, so they add no triangles and scale with the zoom. Which buildings get lights is decided from where they stand, so the city layout is unchanged.

### R14. A bigger drone show (review 3)

1. While the tree light show is on, 256 drones SHALL fly over the open water east of the Tsim Sha Tsui tip: a Christmas tree, a star, a snowflake, a heart and "MERRY CHRISTMAS", in turn and round again, each picture held for about 6.5 s.
2. Between pictures each drone SHALL fly smoothly to a nearby place in the next picture, so the pictures melt into each other.
3. The drones SHALL be mirrored on the water (squashed so the reflection stays on the water), and left out over land.
4. Stopping the tree show SHALL fly the drones back down to the water and put their lights out. The drones are one draw call, shown only while they fly.

### R15. Bigger fireworks (review 3)

1. The show SHALL be larger: volleys of two to four shells spread across the harbour from Wan Chai to West Kowloon, bursts about 1.4 times wider, 190 sparks a shell, and a three-wave finale right across the harbour ending in a curtain of gold willows.
2. It stays about 28 seconds, off by default, silent unless the music is on, and turns itself off at the end. With the music on, at most three sounds of a kind play in any 0.4 s, each quieter than the one before, so a volley is not loud.

### R16. Cruise ship (review 3)

1. A large lit cruise liner SHALL sail slowly through the harbour from west to east: a white hull with a dark boot topping, five decks of lit cabin windows, a lit bridge, a dark funnel with a gold band, and dressing lights from bow to mast to funnel to stern, with a wake and glints.
2. It SHALL never touch land or anything built, and keep at least 3 units from every other boat (`harbour.boatCheck()`). Every existing boat and the Star Ferry are unchanged.

### R17. Building lights readable at the default zoom (review 4)

1. The bulbs and the pictures in lights on front-row buildings of both shores SHALL read clearly at the default zoom, not only zoomed in: larger bulbs with a soft glow, and bigger pictures (tree, star, wreath, snowflake, "XMAS", "NOEL"). On narrow faces "XMAS" and "NOEL" may stand one letter above the next.
2. The colours are unchanged (approved). Nothing strobes; the slow chase and glow stay as they were.
3. No new draw calls. Triangles stay within the R5 budget.

### R18. Scrolling light text on Two IFC and ICC (review 4)

1. Each of Two IFC and ICC SHALL wear a band of light text wrapping its facade, like the harbour light shows, scrolling smoothly sideways and reading left to right on the side facing the harbour and the default camera.
2. The messages cycle: "聖誕快樂", "MERRY XMAS", "I ♥ HK", with the heart drawn as a red shape, not an emoji. The two towers show different messages at a time.
3. Warm gold and warm white lights on a dark glass panel, readable at the default zoom, gentle speed (a character takes about 6 s to cross the front), no strobing: each light fades from one column to the next. Both towers stay recognisable.
4. The text freezes under reduced motion. No new draw calls: the lights join the building lights' layer.

### R19. Vertical light text on ICC and Two IFC (review 5, replaces R18's horizontal band)

1. Each of ICC and Two IFC SHALL carry large characters stacked top to bottom down the front of its shaft, covering most of its height: 聖誕快樂, then MERRY, then XMAS, then I ♥ HK (the heart a red shape). A page holds, then the column glides up to the next; the towers show different pages.
2. The letters are bright pale LED strips (white on ICC, blue-white on Two IFC) made of the facade's own horizontal strips, directly on dark glass. There is no backing panel. Unlit strips glow faintly.
3. Readable at the default zoom; no strobing; frozen under reduced motion; no new draw call. ICC's text starts above the Kowloon roofs in front of it.

### R20. Two IFC's crown and tower fireworks (review 5)

1. Two IFC's crown SHALL glow brightly.
2. While the fireworks run, Two IFC SHALL fire fans of streaks from its crown (red and gold) and from both sides at ten heights (warm white and gold), longer lower down, so together they draw a Christmas tree round the tower: three times in the main show and with two of the finale's waves. The harbour fireworks are unchanged.
3. Two Wan Chai towers near Central Plaza SHALL fire small gold fans from their roofs. All of it is in the fireworks' one draw call; only the crown and rooftop fans make a sound (with the music on).

### R21. Wan Chai landmarks (review 5)

1. Central Plaza (already in the scene since Session 1) SHALL read as in the reference: dark gold glass, pairs of bright gold vertical strips up each face, a glowing pyramid top and a long spire lit blue-white. It stays under 1/1.5 of Two IFC (54).
2. The Hong Kong Convention and Exhibition Centre SHALL stand on the Wan Chai reclamation in front of Central Plaza: a low, wide glass hall following the shore, lit from inside, under two curved roof wings (the larger to the east) outlined in white light.

### R22. The Center (review 5)

1. The Center SHALL stand at its real position west of Two IFC: a slim square tower with cut corners, a stepped top and a mast.
2. Neon round every few floors SHALL change colour slowly, a wave of colour climbing the tower, using only the approved palette (red, amber, gold, warm white, blue-white, blue, green), in an order that never passes through teal or magenta.
3. The rest of the city is unchanged: ordinary buildings on the new landmarks' plots are left out without changing any other building.

### R23. Convention Centre brighter and more recognisable (review 6)

1. The hall's interior glow and the roof wings' outlines SHALL be noticeably brighter, and the two curved wings sharper (higher, meeting low in the middle, their front edges sweeping out), so the silhouette reads at the default zoom. It stays low and wide on the Wan Chai waterfront in front of Central Plaza.

### R24. The moon (review 6)

1. A large, near-full moon (a supermoon, about 98.5% lit, as on Christmas night 2026) SHALL hang low in the eastern sky, warm white with a soft glow, behind the hills and the skyline: nothing in the scene is ever hidden by it, and it never covers the towers' text.
2. The real moon rises in the east-north-east, which from Tsim Sha Tsui is behind the viewer, so it is drawn in the eastern sky at the left of the view. It is fixed on the screen, like the stars; it does not move or change, so reduced motion needs nothing.
3. A subtle path of moonlight SHALL lie on the water under it, from the far shore towards the viewer, laid again when the camera moves and never on land. The map view shows neither. No new draw call.

### R25. Spectator boats and camera flashes (review 6)

1. Nine small yachts and pleasure boats SHALL be at anchor in two clusters (off the Avenue of Stars, and off Admiralty east of the Star Ferry), clear of every route: warm cabin lights, anchor lights, Christmas lights on two of the sailing yachts, gentle bobbing and a slow swing on the anchor. `harbour.boatCheck()` stays `ok` with them, at least 3 units from every other boat.
2. While the fireworks run, tiny white camera flashes SHALL pop from the boats: each about a tenth of a second, each boat on its own random timetable (a few seconds apart on average, more often in the finale), never in step, never strobing. No flashes when the fireworks are off. No new draw call.

### R26. Moon button (review 7)

1. A dim HUD button, between Snow and Symphony, SHALL turn the moon and its light on the water off and on. It is on by default. It changes nothing else. In the map view the moon stays hidden whatever the button says.

### R27. A quieter moon (review 7)

1. The moon SHALL be a little smaller (2.9% of the view's height, from 3.6%) and dimmer (face 0.78, from 0.93), with a softer, shorter halo (3.4 radii, from 4.2), and its path on the water fainter, so the shores' lights and the tower text stay the focus. It still reads as a near-full supermoon.

### R28. Airliners (review 7)

1. Two airliners SHALL cross the sky above the harbour now and then: an eastbound departure over the Island, climbing, and a westbound arrival high over Kowloon, descending, at different heights and speeds (56 s and 72 s to cross, every 150 s and 196 s). Each crosses level along the view, leaves it, and comes back after a gap: over ten minutes no plane is up for about 40% of the time, and never more than two at once.
2. Each is a small dark silhouette with faint cabin windows, red (left) and green (right) wingtip lights, a white tail light, a red beacon blinking once a second, white wingtip strobes that double-flash every 1.4 s, and a soft landing-light glow ahead of the nose.
3. In the default view they fly in the strip of sky above the highest fireworks and the sleigh, far above the drone show. Under reduced motion they stay away. No new draw call.

### R5. Performance

1. At most about 24 draw calls (review 3 budget). Reviews 4 to 7 add none. After review 7: default 21 calls and 118,959 triangles, Symphony 22 and 120,227, fireworks 22, tree show 24, all three shows 26 and 120,229. The user allowed the 120,000 to flex a little in review 7. After review 3: default 21, Symphony on 22, fireworks 22, tree show with drones 24; all three shows at once 26. After review 2 it was 20: the twinkling lights add one, and the moving things (all the boats except the Star Ferry, the Wheel, the sleigh, the drones and the tram) add three shared meshes. The Symphony adds one only while it is on (21), the fireworks one only while they run (21), and the tree show two (22, with the drones).
2. Triangles stay under 120,000 (117,075 in the default view after review 3, 118,291 with the Symphony on).
3. The CPU cost of moving things each frame SHALL be measured and reported. Smoothness on the Surface Laptop 4 is for the user to verify: there is no GPU in the sandbox.

### Acceptance test

1. `npm run build` and `npm run typecheck` pass. The dev tools are not in the production bundle.
2. Snow falls; the button turns it off and on; reduced motion starts with it off.
3. `harbour.ferryCheck()` returns `ok: true` for a whole round trip.
4. A real click on the tree starts the show and a second click stops it; a drag that starts on the tree does not.
5. No audio context exists until the music button is clicked; it plays after, and stops at once.
12. Review 7: the Moon button, clicked with the mouse, hides the moon and its path and back again, and nothing else changes; the planes cross and leave; none fly under reduced motion.
11. Review 6: the moon is drawn and its path has glints on the water in the default view, and neither shows in the map view; `harbour.boatCheck()` is `ok` with the nine spectator boats; the fireworks programme has camera flashes from them, none from the same boat within 0.8 s.
10. Review 5: both towers show all three messages vertically; Two IFC's fans and the rooftop fans fire during the show; `harbour.landmarks()` places the Convention Centre and The Center within 20 px of their real positions; every other building is where it was.
9. Review 4: the building pictures read at the default zoom; both towers scroll all three messages (`harbour.richness()` and `harbour.live()` report them); draw calls are unchanged.
8. Review 3: the building lights show on both shores, the drone show flies all five pictures and lands when the tree show stops, the fireworks run about 28 s and end by themselves, and the cruise ship passes with `harbour.boatCheck()` still `ok: true`.
7. Review 2: `harbour.boatCheck()` returns `ok: true`. The Symphony and Fireworks buttons start and stop their shows; the fireworks end by themselves and make no sound with the music off. The Wheel turns, the sleigh crosses, the tree click flies the drones. The defaults are calm (R12).
6. `harbour.proportions()` all PASS, `harbour.landmarks()` offsets 20 px or less, `harbour.framing()` both shores in frame.
