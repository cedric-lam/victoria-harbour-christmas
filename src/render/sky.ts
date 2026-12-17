import { COLORS } from "./config";
import { Rng } from "./rng";

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

/**
 * Paints the night sky on a plain 2D canvas that sits behind the 3D canvas: a deep blue-green gradient
 * and a scatter of dim stars. It costs the 3D renderer nothing and it never moves when the user orbits.
 * No image files are used.
 */
export class Sky {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    // The sky is soft, so half resolution is plenty and saves memory on big screens.
    const w = Math.max(1, Math.round(width / 2));
    const h = Math.max(1, Math.round(height / 2));
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.paint(w, h);
  }

  private paint(w: number, h: number): void {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, hex(COLORS.skyTop));
    gradient.addColorStop(0.5, hex(COLORS.skyMid));
    gradient.addColorStop(1, hex(COLORS.skyHorizon));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    // Stars sit in the upper part of the sky. They are small and dim.
    const rng = new Rng(1225);
    const count = Math.round((w * h) / 2600);
    for (let i = 0; i < count; i++) {
      const x = rng.next() * w;
      const y = rng.next() * h * 0.75;
      const fadeTowardsHorizon = 1 - y / (h * 0.75);
      const alpha = rng.range(0.15, 0.55) * (0.35 + 0.65 * fadeTowardsHorizon);
      const size = rng.chance(0.12) ? 1.6 : 1;
      ctx.fillStyle = `rgba(150, 205, 215, ${alpha.toFixed(3)})`;
      ctx.fillRect(x, y, size, size);
    }
  }
}
