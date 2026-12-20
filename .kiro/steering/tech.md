# Tech stack

- Language: TypeScript (strict mode).
- Rendering: Three.js (`three`), `OrthographicCamera` with `OrbitControls`. No shadow maps, no post-processing, no tone mapping.
- Build and dev server: Vite.
- Package manager: npm.
- UI: plain DOM elements over the canvas. No UI framework.
- Assets: none. All visuals are built from Three.js primitives and generated vertex data. The sky is painted on a 2D canvas. No model, texture, font or image files.
- Tests: none yet. Add Vitest when a session asks for it (same setup as tower-defence).

## Commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server at http://localhost:5173 |
| `npm run build` | Type-check with `tsc` and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Type-check only |

Do not run `npm run dev` in a blocking foreground shell in the sandbox.

Add `?stats` to the address to show a dim draw-call and triangle readout.

Published to GitHub Pages at https://cedric-lam.github.io/victoria-harbour-christmas/ by `.github/workflows/deploy.yml` on every push to `main`. `vite.config.ts` sets `base: "./"`, so built asset paths are relative and work under the subpath and at the root.

## Conventions

- ES modules, 2-space indent, double quotes, semicolons.
- One concern per file. Lower-case kebab names.
- Tunable numbers (sizes, colours, camera, light, counts, placement) live in `src/render/config.ts`, not inline.
- The scene is built the same way on every load: use the seeded `Rng` in `src/render/rng.ts`, never `Math.random`.

## Performance rules (target: Surface Laptop 4, integrated GPU)

- Merge or instance anything repeated. Windows, lamp bulbs, clock faces, hill lights and far-shore lamps are merged into one `glow` mesh. Tree lights are one `InstancedMesh`.
- Keep the draw-call count at or below about 20 and the triangle count at or below about 120,000 (review 3 budget about 24: 21 and 118,959 in the default view after review 7, 120,227 with the Symphony on (the user allowed the 120,000 to flex a little in review 7); 22 with the Symphony on or fireworks running, 24 with the tree show and drones, 26 only with all three shows on at once). Report both after any change to the scene (`harbour.stats()` in the console, or `?stats`).
- Cap the pixel ratio (`MAX_PIXEL_RATIO` in config). Draw only when something changed (Session 1) or when something is moving (Session 2; since review 2 the Wheel always turns, so every frame). `OrbitControls` calls its own `update()` inside input handlers, so redraw from its `change` event, not only from the frame loop.
- Test input with real events (the wheel, the mouse), not by setting camera values: a zoom that changes the camera but is not drawn passes a value check and fails a pixel check.
- Additive materials use `forceSinglePass`, otherwise each one is drawn twice.
- Animate on the GPU where possible: the snow, the sparkles, the twinkling lights, the Symphony and the fireworks move in their shaders, and a frame only sets a time uniform. Small moving things (boats, the Wheel, the sleigh, drones, the tram) share the three `DynamicLayer` meshes instead of adding a mesh each. Measure the per-frame update cost (`harbour.live().updateMs`).
- Audio is WebAudio synthesis only, no files. No audio context before a user click.
