import type { RenderStats } from "../render/harbour-renderer";

/** A dim on/off button in the HUD. */
export interface Toggle {
  readonly element: HTMLButtonElement;
  readonly isOn: boolean;
  set(on: boolean): void;
}

export interface HudOptions {
  readonly showStats: boolean;
  readonly mapView: boolean;
  readonly snowOn: boolean;
  readonly onSnow: (on: boolean) => void;
  readonly onMoon: (on: boolean) => void;
  readonly onSymphony: (on: boolean) => void;
  readonly onFireworks: (on: boolean) => void;
  readonly onMusic: (on: boolean) => void;
}

/**
 * A dim caption in the bottom-left corner, dim on/off buttons (snow, the moon, the Symphony of Lights, fireworks and
 * music)
 * in the bottom-right, and an
 * optional dim stats line (add `?stats` to the address). Plain DOM, no framework. The colours are set in
 * index.html and are deliberately dark.
 */
export class Hud {
  private readonly stats: HTMLElement | null;
  readonly snow: Toggle;
  readonly moon: Toggle;
  readonly symphony: Toggle;
  readonly fireworks: Toggle;
  readonly music: Toggle;

  constructor(parent: HTMLElement, options: HudOptions) {
    const caption = document.createElement("div");
    caption.id = "caption";
    caption.textContent = options.mapView
      ? "Victoria Harbour \u00b7 straight down, north up, at the scale of the traced map \u00b7 remove ?map to return"
      : "Victoria Harbour \u00b7 drag to orbit \u00b7 right-drag or two-finger drag to pan \u00b7 scroll or pinch to zoom \u00b7 click the tree";
    parent.appendChild(caption);

    const controls = document.createElement("div");
    controls.id = "controls";
    parent.appendChild(controls);
    this.snow = toggle(controls, "snow", "Snow", options.snowOn, options.onSnow);
    // The moon is on by default; the button hides it and its light on the water, and nothing else.
    this.moon = toggle(controls, "moon", "Moon", true, options.onMoon);
    this.symphony = toggle(controls, "symphony", "Symphony", false, options.onSymphony);
    this.fireworks = toggle(controls, "fireworks", "Fireworks", false, options.onFireworks);
    this.music = toggle(controls, "music", "Music", false, options.onMusic);

    if (options.showStats) {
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

function toggle(parent: HTMLElement, id: string, label: string, initial: boolean, onChange: (on: boolean) => void): Toggle {
  const button = document.createElement("button");
  button.type = "button";
  button.id = `toggle-${id}`;
  button.className = "toggle";
  let on = initial;
  const render = (): void => {
    button.textContent = `${label} ${on ? "on" : "off"}`;
    button.setAttribute("aria-pressed", String(on));
  };
  render();
  button.addEventListener("click", () => {
    on = !on;
    render();
    onChange(on);
  });
  parent.appendChild(button);
  return {
    element: button,
    get isOn() {
      return on;
    },
    set(value) {
      on = value;
      render();
    },
  };
}
