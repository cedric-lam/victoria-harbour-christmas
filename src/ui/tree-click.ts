/**
 * Turns clicks and taps on the Christmas tree into a toggle, without getting in the way of orbiting.
 *
 * A press counts as a click only if it is the only pointer down, it is the primary button, the pointer moved
 * less than a few pixels and it was released quickly. A drag to orbit, a two-finger pinch or a right-button pan
 * never counts. Hovering the tree shows a pointer cursor.
 */
export interface TreeClickOptions {
  /** True when this client point is on the tree's hit area. */
  readonly hits: (clientX: number, clientY: number) => boolean;
  readonly onClick: () => void;
}

/** Furthest a pointer may move between press and release and still count as a click: mouse, then touch and pen. */
const SLOP_MOUSE_PX = 5;
const SLOP_TOUCH_PX = 10;
const MAX_CLICK_MS = 700;

export class TreeClick {
  private press: { id: number; x: number; y: number; at: number; slop: number } | null = null;
  private readonly down = new Set<number>();
  private spoiled = false;
  /** Clicks counted so far. The dev tools read it. */
  clicks = 0;

  constructor(
    private readonly element: HTMLElement,
    private readonly options: TreeClickOptions,
  ) {
    element.addEventListener("pointerdown", this.onDown);
    element.addEventListener("pointermove", this.onMove);
    element.addEventListener("pointerup", this.onUp);
    element.addEventListener("pointercancel", this.onCancel);
    element.addEventListener("pointerleave", this.onLeave);
  }

  private readonly onDown = (e: PointerEvent): void => {
    this.down.add(e.pointerId);
    if (this.down.size > 1 || e.button !== 0) {
      // A second finger or another button: this gesture is a pinch or a pan, not a click.
      this.spoiled = true;
      this.press = null;
      return;
    }
    this.spoiled = false;
    this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), slop: e.pointerType === "mouse" ? SLOP_MOUSE_PX : SLOP_TOUCH_PX };
  };

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.press;
    if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > p.slop) {
      // Moved too far: it is a drag.
      this.press = null;
      this.spoiled = true;
    }
    if (this.down.size === 0 && e.pointerType === "mouse") {
      this.element.style.cursor = this.options.hits(e.clientX, e.clientY) ? "pointer" : "";
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.down.delete(e.pointerId);
    const p = this.press;
    this.press = null;
    if (!p || p.id !== e.pointerId || this.spoiled) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > p.slop) return;
    if (performance.now() - p.at > MAX_CLICK_MS) return;
    if (!this.options.hits(e.clientX, e.clientY)) return;
    this.clicks++;
    this.options.onClick();
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.down.delete(e.pointerId);
    this.press = null;
    this.spoiled = true;
  };

  private readonly onLeave = (e: PointerEvent): void => {
    if (e.pointerType === "mouse" && this.down.size === 0) this.element.style.cursor = "";
  };

  dispose(): void {
    this.element.removeEventListener("pointerdown", this.onDown);
    this.element.removeEventListener("pointermove", this.onMove);
    this.element.removeEventListener("pointerup", this.onUp);
    this.element.removeEventListener("pointercancel", this.onCancel);
    this.element.removeEventListener("pointerleave", this.onLeave);
  }
}
