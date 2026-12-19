---
name: victoria-harbour-scene
description: Rules for Cedric's Victoria Harbour Christmas Three.js scene. Use when modifying the victoria-harbour-christmas repo: terrain, landmarks, boats, light show, fireworks, camera, or HUD.
---

# Victoria Harbour Scene Rules

- Geography first: keep the map-traced coastline, both shores dense (1,100+ buildings), landmarks at real positions (ICC facing Two IFC, Bank of China X-braces, Central Plaza pyramid, Observation Wheel, Clock Tower, Peak Tower/凌霄閣). Never revert to a straight river.
- Palette: keep the current approved colours. Deep night-blue base; green only where it already appears (Star Ferry, tree, Christmas lights); no teal wash; no pink or magenta neon. Dark UI only (bright white hurts Cedric's eyes). Roofs dark, reflections soft warm broken glints, not white streaks.
- Calm defaults: snow ON; music, Symphony of Lights, fireworks OFF until clicked. No strobing.
- Controls must keep working: left-drag orbit, wheel zoom, right-drag/two-finger pan with zoom-aware limits, click-tree light show without drag misfire, `?map` top-down comparison.
- Performance: keep draw calls low (report count), instancing/merging preferred. Headless checks are claims; Cedric verifies visually on his Surface before merge.
- Workflow: feature branch + PR, never merge yourself. Report what changed, draw calls, and what to verify.
