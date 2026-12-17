import type { RenderStats } from "../render/harbour-renderer";

/**
 * A single dim caption in the bottom corner, and an optional dim stats line (add `?stats` to the address).
 * Plain DOM, no framework. The colours are set in index.html and are deliberately dark.
 */
export class Hud {
  private readonly stats: HTMLElement | null;

  constructor(parent: HTMLElement, showStats: boolean, mapView = false) {
    const caption = document.createElement("div");
    caption.id = "caption";
    caption.textContent = mapView
      ? "Victoria Harbour \u00b7 straight down, north up, at the scale of the traced map \u00b7 remove ?map to return"
      : "Victoria Harbour \u00b7 drag to look around \u00b7 scroll to zoom";
    parent.appendChild(caption);

    if (showStats) {
      this.stats = document.createElement("div");
      this.stats.id = "stats";
      parent.appendChild(this.stats);
    } else {
      this.stats = null;
    }
  }

  update(stats: RenderStats): void {
    if (!this.stats) return;
    this.stats.textContent = `${stats.calls} draw calls \u00b7 ${stats.triangles.toLocaleString("en-US")} triangles`;
  }
}
