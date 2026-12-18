# Victoria Harbour Christmas

A low-poly 3D night scene of Victoria Harbour at Christmas, in the browser. It is made with TypeScript, Three.js and Vite, and uses no image, model or font files.

Session 1 is the static scene: Victoria Harbour seen from a high oblique aerial view, with both shores in the frame. The coastline is traced from a map of the real harbour: the Tsim Sha Tsui peninsula, West Kowloon and Hung Hom on one side, and the Island shore from Sheung Wan to North Point on the other. The landmarks stand at their real positions: ICC faces Two IFC across the narrowest part, with Bank of China, Cheung Kong Center II, The Henderson, Central Plaza, the Observation Wheel, Harbour City, the Cultural Centre, K11 MUSEA, Rosewood (Victoria Dockside) and the Peninsula, and a Christmas tree and the clock tower on the Tsim Sha Tsui tip. Across the water is the dense Hong Kong Island skyline, with Two IFC far taller than the rest, Bank of China Tower, Central Plaza and the Observation Wheel, some buildings outlined in Christmas colours, and the Peak behind with strings of lights. Both shores are packed with varied buildings: slim office towers in Wan Chai, Causeway Bay, Tsim Sha Tsui and West Kowloon, stepped residential slabs climbing the Mid-Levels. On the near shore are the cream clock tower, the lit Avenue of Stars, lamp posts and one Christmas tree, with a Star Ferry on the water. The palette is a natural night, deep blue with warm windows, and the interface is dim on purpose.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?stats` to the address (http://localhost:5173/?stats) to show a dim draw-call and triangle count. Add `?map` (http://localhost:5173/?map) to see the harbour from straight above, north up, at the scale of the map the coast was traced from.

| Action | How |
| --- | --- |
| Look around | Left-drag |
| Pan (limited) | Right-drag |
| Zoom | Mouse wheel (about 12% a notch) |

The camera cannot go under the water.

Other commands: `npm run build` (type-check and bundle), `npm run typecheck`, `npm run preview`.

## Check the proportions

With the dev server running, open the browser console and run:

```
harbour.proportions()   // tree vs buildings, with the measured heights
harbour.framing()      // both shores in frame? water share, tree and Two IFC on screen
harbour.shores()       // width of the harbour along its length, from the traced shores
harbour.landmarks()    // each landmark: placed map pixel, real map pixel, offset, height
harbour.view(-7, 46, 2) // the default angle, zoomed 2x, for a close look at the landmarks
harbour.stats()         // draw calls and triangles
```

## What Session 2 will add

- Falling snow, with a toggle.
- The ferry crossing back and forth.
- Click the tree for a light show.
- Music, off by default.

The scene is already split into named parts (the ferry, the tree and its lights) so these can be added without rebuilding it. See `.kiro/specs/session-1-static-scene/design.md`.

## Project notes

Steering and specs for Kiro are in `.kiro/`, in the same layout as tower-defence.
