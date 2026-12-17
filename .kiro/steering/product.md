# Product: Victoria Harbour Christmas

A low-poly 3D night scene of Victoria Harbour at Christmas, in the browser. It is built in small sessions. Each session adds one slice and must leave the scene runnable.

## Core spec (applies to every session)

| Item | Value |
| --- | --- |
| Mood | Night. Deep blue-green palette on a dark background. |
| Subject | The harbour: wide water taking a large share of the frame, the two shores well apart. The skyline is the main visual mass. |
| Far shore | Low-poly Hong Kong skyline with lit windows and varied heights. Three recognisable shapes: a stepped tower, a tall tapered tower, a pyramid-roofed (triangular) tower. Hills behind with strings of small lights. |
| Near shore | Waterfront promenade with a clock-tower silhouette, lamp posts and exactly ONE Christmas tree. |
| Tree proportion | The tree is about a mid-rise or less, clearly smaller than the skyline towers. It must not dominate the frame. Checked by `harbour.proportions()`. |
| Ferry | Star Ferry, green and white, simple low-poly hull and two decks. |
| Water | Dark, with subtle light streaks under the skyline and spill from the tree and lamps. |
| Camera | Orthographic, isometric-leaning three-quarter view (like tower-defence). Orbit, limited pan, wheel zoom, never under the water. |
| UI | Dim and minimal. No bright or white interface elements. The user finds bright screens painful. |
| Assets | None. Everything is generated from primitives and code. |
| Performance | Runs on a Surface Laptop 4. Low draw calls (merge or instance). Report draw calls and triangles each session. |

## Session roadmap

| Session | Scope | Status |
| --- | --- | --- |
| 1 | Static scene: composition and proportions | In review |
| 2 | Falling snow (toggle), ferry crossing back and forth, click the tree for a light show, music (default off) | Not started |

## Out of scope until the user asks

Anything not in the roadmap. In Session 1 specifically: no snow, no ferry movement, no click handling, no audio. Do not add stubs for them.

## Working agreement

- Each session has a spec in `.kiro/specs/`. Build only what the active spec lists.
- Work on a feature branch and open a PR. Do not merge it. The user verifies in a real browser.
- There is no GPU in the sandbox. Say clearly that real smoothness is for the user to verify. Draw-call and triangle counts are exact, frame rate is not.
- End each session by telling the user how to run the scene and how to verify composition and proportions.
