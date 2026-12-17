# Victoria Harbour Christmas

A low-poly 3D night scene of Victoria Harbour at Christmas, in the browser. It is made with TypeScript, Three.js and Vite, and uses no image, model or font files.

Session 1 is the static scene: the harbour, the Hong Kong skyline with lit windows and hills with strings of lights, a waterfront promenade with a clock tower, lamp posts and one Christmas tree, and a Star Ferry on the water. The palette is deep blue-green and the interface is dim on purpose.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5173. Add `?stats` to the address (http://localhost:5173/?stats) to show a dim draw-call and triangle count.

| Action | How |
| --- | --- |
| Look around | Left-drag |
| Pan (limited) | Right-drag |
| Zoom | Mouse wheel |

The camera cannot go under the water.

Other commands: `npm run build` (type-check and bundle), `npm run typecheck`, `npm run preview`.

## Check the proportions

With the dev server running, open the browser console and run:

```
harbour.proportions()   // tree vs buildings, with the measured heights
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
