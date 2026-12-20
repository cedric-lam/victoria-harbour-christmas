# Victoria Harbour Christmas

A low-poly 3D night scene of Victoria Harbour at Christmas, in the browser. It is made with TypeScript, Three.js and Vite, and uses no image, model or font files.

**Live:** https://cedric-lam.github.io/victoria-harbour-christmas/

The scene: Victoria Harbour seen from a high oblique aerial view, with both shores in the frame. The coastline is traced from a map of the real harbour: the Tsim Sha Tsui peninsula, West Kowloon and Hung Hom on one side, and the Island shore from Sheung Wan to North Point on the other. The landmarks stand at their real positions: ICC faces Two IFC across the narrowest part, with Bank of China, Cheung Kong Center II, The Henderson, Central Plaza, the Observation Wheel, Harbour City, the Cultural Centre, K11 MUSEA, Rosewood (Victoria Dockside) and the Peninsula, and a Christmas tree and the clock tower on the Tsim Sha Tsui tip. Across the water is the dense Hong Kong Island skyline, with Two IFC far taller than the rest, Bank of China Tower, Central Plaza and the Observation Wheel, some buildings outlined in Christmas colours, and the Peak behind with strings of lights. Both shores are packed with varied buildings: slim office towers in Wan Chai, Causeway Bay, Tsim Sha Tsui and West Kowloon, stepped residential slabs climbing the Mid-Levels. On the near shore are the cream clock tower, the lit Avenue of Stars, lamp posts and one Christmas tree, with a Star Ferry on the water. The palette is a natural night, deep blue with warm windows, and the interface is dim on purpose.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?stats` to the address (http://localhost:5173/?stats) to show a dim draw-call and triangle count. Add `?map` (http://localhost:5173/?map) to see the harbour from straight above, north up, at the scale of the map the coast was traced from.

| Action | How |
| --- | --- |
| Orbit | Left-drag (one-finger drag on touch) |
| Pan | Right-drag (two-finger drag on touch). It stops before the harbour can leave the screen. |
| Zoom | Mouse wheel (about 12% a notch), or pinch |
| Light show | Click or tap the Christmas tree: the tree lights up and a drone show flies over the water; click again to stop |
| Snow | The "Snow" button, bottom right (on by default, off if your system asks for reduced motion) |
| Moon | The "Moon" button (on by default): hides the moon and its light on the water |
| Symphony of Lights | The "Symphony" button (off until you click it) |
| Fireworks | The "Fireworks" button launches a 28-second show with a finale; click again to stop early. Silent unless the music is on |
| Music | The "Music" button, bottom right (off until you click it) |

The camera cannot go under the water.

Other commands: `npm run build` (type-check and bundle), `npm run typecheck`, `npm run preview`.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`; it can also be run by hand from the Actions tab). The Vite base is relative (`vite.config.ts`), so the same build works at the root for `npm run preview` and under `/victoria-harbour-christmas/` on Pages. The dev tools (`window.harbour`) are left out of the published build. The repository's Settings → Pages → Source must be set to "GitHub Actions" once.

## Check the proportions

With the dev server running, open the browser console and run:

```
harbour.proportions()   // tree vs buildings, with the measured heights
harbour.framing()      // both shores in frame? water share, tree and Two IFC on screen
harbour.shores()       // width of the harbour along its length, from the traced shores
harbour.landmarks()    // each landmark: placed map pixel, real map pixel, offset, height
harbour.view(-7, 46, 2) // the default angle, zoomed 2x, for a close look at the landmarks
harbour.stats()         // draw calls and triangles
harbour.ferry()         // where the ferry is and what it is doing
harbour.ferryCheck()    // sails a whole round trip and checks the hull never touches land
harbour.boatCheck()     // every boat over 228 s: never on land, over anything built, or near another boat
harbour.boatList()      // each boat and where it is now
harbour.richness()      // counts: boats, beams, outlines, firework shells, drones, bulbs and pictures in lights
harbour.live()          // snow, tree show, music and click state
harbour.harbourInView() // how much of the screen is water, and the camera height
harbour.limits()        // drives the camera and the pan past every limit and reports where they stopped
```

## Session 2: live

- Gentle falling snow over the whole harbour, one draw call, with a toggle.
- The Star Ferry crossing between the Tsim Sha Tsui and Central piers on a gentle arc. It pauses at each pier and leaves a wake.
- A light show on the tree: click it to start, click again to stop.
- A soft music-box "Silent Night", synthesised in the browser, off until you turn it on.
- Panning (review 1).
- Review 2: a cargo ship, a North Point ferry, a junk with red sails and two launches; the Symphony of Lights; fireworks; the Peak Tower and the Peak Tram; the Observation Wheel turning; Christmas lights along both promenades, outlines and a light display by the Wheel; twinkling windows and glowing lamps; Santa's sleigh now and then; drones forming a tree during the tree's light show. On load only the snow is on.
- Review 3: Christmas lights and pictures in lights (trees, stars, snowflakes, bells, wreaths, gifts, XMAS, NOEL) on many waterfront buildings of both shores; a 256-drone show of a tree, a star, a snowflake, a heart and MERRY CHRISTMAS; bigger fireworks with a three-wave finale; a cruise liner sailing through.
- Review 4: the building lights and pictures are larger and glow, so they read at the default zoom; Two IFC and ICC wear scrolling light text, cycling 聖誕快樂, MERRY XMAS and I ♥ HK.
- Review 5: the text now runs down Two IFC and ICC, large characters stacked one above the next in LED strips on dark glass; Two IFC's crown glows and, during the fireworks, it fires fans from its crown and sides that draw a Christmas tree, with small gold fans from two Wan Chai rooftops; the Convention and Exhibition Centre and The Center (with slowly colour-changing neon) are added, and Central Plaza has gold light strips and a long spire.
- Review 6: a near-full supermoon low in the eastern sky, as on Christmas night 2026, with a faint path of moonlight on the water; the Convention Centre brighter, with sharper, higher roof wings; nine yachts and pleasure boats at anchor in two clusters, bobbing gently, with tiny camera flashes popping from them at random while the fireworks run.
- Review 7: a Moon button (on by default) hides the moon and its light on the water; the moon is a little smaller and dimmer with a softer halo; two airliners cross the sky now and then, an eastbound departure over the Island and a westbound arrival over Kowloon, with navigation lights, strobes, a red beacon and a landing-light glow.

See `.kiro/specs/session-2-live/`.

## Project notes

Steering and specs for Kiro are in `.kiro/`, in the same layout as tower-defence. The scene rules every session follows are also a Kiro skill, `.kiro/skills/victoria-harbour-scene/SKILL.md`.
