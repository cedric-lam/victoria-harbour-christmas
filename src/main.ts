import { MusicBox } from "./audio/music-box";
import { createDevTools } from "./dev-tools";
import { HarbourRenderer } from "./render/harbour-renderer";
import { Hud } from "./ui/hud";
import { TreeClick } from "./ui/tree-click";

const container = document.getElementById("app");
const skyCanvas = document.getElementById("sky");
if (!container || !(skyCanvas instanceof HTMLCanvasElement)) throw new Error("Missing #app or #sky element");

const renderer = new HarbourRenderer(container, skyCanvas);
const parts = renderer.harbour.parts;
const params = new URLSearchParams(location.search);

// Snow is on by default, except for people who ask their system for reduced motion.
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const setSnow = (on: boolean): void => {
  parts.snow.points.visible = on;
  renderer.invalidate();
};

// The music box is created on first use, from the click on the music button.
const music = new MusicBox();

const hud = new Hud(document.body, {
  showStats: params.has("stats"),
  mapView: params.has("map"),
  snowOn: !reducedMotion?.matches,
  onSnow: setSnow,
  onMoon: (on) => {
    renderer.harbour.setMoonOn(on);
    renderer.invalidate();
  },
  // The Symphony of Lights and the fireworks are off until clicked.
  onSymphony: (on) => {
    parts.symphony.set(on);
    renderer.invalidate();
  },
  onFireworks: (on) => {
    if (on) parts.fireworks.start();
    else parts.fireworks.stop();
    renderer.invalidate();
  },
  onMusic: (on) => {
    if (on) void music.start();
    else music.stop();
  },
});
setSnow(!reducedMotion?.matches);
renderer.harbour.setAmbientMotion(!reducedMotion?.matches);
reducedMotion?.addEventListener?.("change", (e) => {
  renderer.harbour.setAmbientMotion(!e.matches);
  if (e.matches) {
    setSnow(false);
    hud.snow.set(false);
  }
});

// Click or tap the tree for the light show; click again for the calm lights.
const treeClick = new TreeClick(renderer.canvas, {
  hits: (x, y) => renderer.hitsTree(x, y),
  onClick: () => {
    parts.treeShow.toggle();
    renderer.invalidate();
  },
});

// ?map shows the harbour from straight above, north up, at the scale of the map the coastline was traced from.
if (params.has("map")) renderer.setTopDown(true);

if (import.meta.env.DEV) {
  (window as unknown as { harbour: unknown }).harbour = createDevTools(renderer, { music, treeClick, hud });
}

/** The frame loop: moves everything that moves, draws, and keeps the HUD and the sound in step. */
function frame(now: number): void {
  if (renderer.frame(now)) hud.update(renderer.stats);
  // A soft thump and crackle for each firework, only while the music is on.
  for (const e of renderer.harbour.takeFireworkEvents()) music.firework(e.kind);
  // The fireworks button goes back to off when the show ends by itself.
  if (hud.fireworks.isOn && !parts.fireworks.isRunning) hud.fireworks.set(false);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
