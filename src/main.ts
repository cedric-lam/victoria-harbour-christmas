import { createDevTools } from "./dev-tools";
import { HarbourRenderer } from "./render/harbour-renderer";
import { Hud } from "./ui/hud";

const container = document.getElementById("app");
const skyCanvas = document.getElementById("sky");
if (!container || !(skyCanvas instanceof HTMLCanvasElement)) throw new Error("Missing #app or #sky element");

const renderer = new HarbourRenderer(container, skyCanvas);
const params = new URLSearchParams(location.search);
const hud = new Hud(document.body, params.has("stats"), params.has("map"));
// ?map shows the harbour from straight above, north up, at the scale of the map the coastline was traced from.
if (params.has("map")) renderer.setTopDown(true);

if (import.meta.env.DEV) {
  (window as unknown as { harbour: unknown }).harbour = createDevTools(renderer);
}

/**
 * The frame loop. In Session 1 the scene is still, so `frame()` draws only when the camera moves or
 * the window changes. Session 2 adds animation here: it will pass the elapsed time to the scene and
 * draw every frame while anything is moving.
 */
function frame(): void {
  if (renderer.frame()) hud.update(renderer.stats);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
