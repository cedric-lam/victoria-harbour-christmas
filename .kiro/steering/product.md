# Product: Victoria Harbour Christmas

A low-poly 3D night scene of Victoria Harbour at Christmas, in the browser. It is built in small sessions. Each session adds one slice and must leave the scene runnable.

## Core spec (applies to every session)

| Item | Value |
| --- | --- |
| Mood | A natural night: deep blue sky and water, dark navy buildings, warm yellow-white windows, white and gold landmark lighting, a green and white Star Ferry, red, gold and green Christmas lights. A subtle blue-grey haze at most. No teal wash, no pink or magenta. A reference photo of the real harbour at night informed the density and the mood. |
| Subject | The harbour: wide water taking a large share of the frame, the two shores well apart. The skyline is the main visual mass. |
| View | A high oblique aerial view (orthographic, about 42 degrees up). BOTH shores are in the frame at once: the Tsim Sha Tsui promenade with the tree and clock tower in the lower foreground, the harbour in the middle, the Island skyline with the Peak behind. |
| Harbour | The real coastline, traced from a map into low-poly polygons: West Kowloon, the Tsim Sha Tsui peninsula, Hung Hom and the Kai Tak runway; the Island shore from Sheung Wan through Central, Wan Chai and Causeway Bay to North Point. The outline from above must match the map (`?map`). Do not invent shoreline curves. |
| Far shore | Hong Kong Island, dense (five rows that follow the shore), with Two IFC clearly the tallest (86, at least 1.5x the next tallest Island building), One IFC, Bank of China Tower (triangular columns, lit X-braces), Central Plaza (triangular tower, dark gold glass with pairs of bright gold strips up each face, glowing stepped pyramid roof, long spire lit blue-white) with the Convention and Exhibition Centre (low glass hall under two curved roof wings) on the Wan Chai waterfront in front of it, the Observation Wheel on the Central waterfront, Cheung Kong Center II (stepped, tapering top) and The Henderson (curved, no corners) east of Bank of China, and The Center (slim tower with a mast, slowly colour-changing neon round its floors) west of Two IFC, mostly lit in white and gold. Two IFC and ICC have dark glass shafts carrying stacked light text, and Two IFC's crown glows. Seen from Tsim Sha Tsui, Central Plaza is on the left and Two IFC on the right. Kowloon is equally dense, with ICC (93% of Two IFC) straight across from Two IFC, Harbour City, the Cultural Centre, K11 MUSEA, Rosewood (Victoria Dockside) and the Peninsula. Hills behind with the Peak and strings of small lights. |
| Near shore | The Tsim Sha Tsui peninsula: a promenade wrapped round its tip with the cream clock tower (clock face, pyramid top), lamp posts, red, gold and green railing lights and exactly ONE Christmas tree, facing the Island, in a big lit plaza. Dense Kowloon buildings behind and on both flanks. |
| Tree proportion | The tree is about a mid-rise or less, clearly smaller than the skyline towers. It must not dominate the frame. Checked by `harbour.proportions()` and `harbour.framing()`. |
| Ferry | Star Ferry, green and white, simple low-poly hull and two decks. It sails back and forth between the Tsim Sha Tsui and Central piers on a gentle arc, pausing at each, with a wake. It never touches land (`harbour.ferryCheck()`). |
| Live features | Gentle falling snow (on by default, off for reduced motion), the tree light show on click (with drones forming a tree), music-box music (off until the user turns it on). Review 2: more boats (cargo ship, North Point ferry, a junk with red sails, launches), the Symphony of Lights and fireworks (each off until clicked), the Peak Tower and Peak Tram, the Wheel turning, Christmas lights and outlines on both shores, twinkling windows, lamp glow, and Santa's sleigh now and then. Review 3: Christmas lights and pictures in lights on many waterfront buildings of both shores, a 256-drone show of five pictures, bigger fireworks with a finale, and a cruise liner. Review 4: building lights readable at the default zoom, and scrolling light text (聖誕快樂, MERRY XMAS, I ♥ HK) round Two IFC and ICC. Review 5: the text stacked vertically down both towers in LED strips on dark glass, Two IFC's glowing crown and its tree of fireworks, Wan Chai rooftop fans, the Convention Centre and The Center, Central Plaza restyled. Review 6: a near-full supermoon low in the eastern sky with a path of moonlight on the water, a brighter Convention Centre with sharper roof wings, and nine yachts at anchor watching the fireworks, with camera flashes during the show. Review 7: a moon button (on by default), a smaller, dimmer moon, and two airliners crossing the sky now and then. Defaults stay calm (snow and moon on, everything else off). |
| Water | Dark, with subtle light streaks under the skyline and spill from the tree and lamps. |
| Camera | Orthographic, isometric-leaning three-quarter view (like tower-defence). Left-drag orbits, right-drag or two-finger drag pans (clamped so the harbour stays on screen), wheel or pinch zooms, never under the water. |
| UI | Dark and minimal. No bright or white interface elements, no light panels: the user finds bright screens painful. The HUD buttons' labels are bold soft blue-grey on a near-opaque dark fill so they stay readable over the scene. |
| Assets | None. Everything is generated from primitives and code. |
| Performance | Runs on a Surface Laptop 4. Low draw calls (merge or instance). Report draw calls and triangles each session. |

## Session roadmap

| Session | Scope | Status |
| --- | --- | --- |
| 1 | Static scene: composition and proportions | Merged (PR #1) |
| 2 | Falling snow (toggle), ferry crossing back and forth, click the tree for a light show, music (default off); review 1 panning; review 2 a rich, live scene; review 3 building lights, drone show, bigger fireworks, cruise liner; review 4 readable building lights, scrolling text on Two IFC and ICC; review 5 vertical tower text, tower fireworks, Convention Centre, The Center; review 6 moon, spectator boats with camera flashes, brighter Convention Centre; review 7 moon button, quieter moon, airliners | In review (PR #2) |

## Out of scope until the user asks

Anything not in the roadmap. Session 2 is the four live features plus what reviews 1 and 2 asked for (see the spec): no other animation, sound or interaction. Do not add stubs for anything else.

## Working agreement

- Each session has a spec in `.kiro/specs/`. Build only what the active spec lists.
- Work on a feature branch and open a PR. Do not merge it. The user verifies in a real browser.
- There is no GPU in the sandbox. Say clearly that real smoothness is for the user to verify. Draw-call and triangle counts are exact, frame rate is not.
- End each session by telling the user how to run the scene and how to verify composition and proportions.
