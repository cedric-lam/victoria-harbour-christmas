import * as THREE from "three";
import { CENTER_NEON } from "./config";
import { FestiveMode, type FestiveBatch } from "./festive-lights";

/**
 * The Center's neon: lines of light round every few floors of the tower, whose colour changes slowly, a wave of
 * colour climbing from the base to the top. The lights are points in the festive layer (no draw call of their
 * own); each frame works out one colour per loop and writes it to that loop's points.
 */
export class CenterNeon {
  private readonly loops: { start: number; count: number }[] = [];
  private readonly first: number;
  private readonly count: number;
  private readonly palette: THREE.Color[];
  private colors: THREE.BufferAttribute | null = null;
  private lastTime = NaN;
  private readonly c = new THREE.Color();

  constructor(batch: FestiveBatch, loops: readonly (readonly THREE.Vector3[])[]) {
    const N = CENTER_NEON;
    this.palette = N.sequence.map((v) => new THREE.Color(v));
    this.first = batch.count;
    for (const loop of loops) {
      const start = batch.count;
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i]!;
        const b = loop[(i + 1) % loop.length]!;
        const steps = Math.max(1, Math.round(a.distanceTo(b) / N.spacing));
        for (let k = 0; k < steps; k++) {
          const p = a.clone().lerp(b, k / steps);
          batch.bulb(p.x, p.y, p.z, N.radius, 0x000000, 1, FestiveMode.neon, 0, 0);
        }
      }
      this.loops.push({ start, count: batch.count - start });
    }
    this.count = batch.count - this.first;
  }

  get lightCount(): number {
    return this.count;
  }

  /** How long the colours take to come round. */
  get loopSeconds(): number {
    return CENTER_NEON.sequence.length * CENTER_NEON.stepSeconds;
  }

  attach(colors: THREE.BufferAttribute): void {
    colors.setUsage(THREE.DynamicDrawUsage);
    this.colors = colors;
  }

  /** The colour of loop `index` (0 at the base) at `time`, eased from one colour of the sequence to the next. */
  colorAt(index: number, time: number, out = new THREE.Color()): THREE.Color {
    const N = CENTER_NEON;
    const n = this.palette.length;
    const s = time / N.stepSeconds - index * N.ringLag;
    const i0 = Math.floor(s);
    const f = s - i0;
    const a = this.palette[((i0 % n) + n) % n]!;
    const b = this.palette[(((i0 + 1) % n) + n) % n]!;
    // Hold most of each step, then blend over its last third.
    const t = Math.min(1, Math.max(0, (f - 0.66) / 0.34));
    return out.copy(a).lerp(b, t * t * (3 - 2 * t)).multiplyScalar(N.brightness);
  }

  update(time: number): void {
    const attr = this.colors;
    if (!attr || time === this.lastTime) return;
    this.lastTime = time;
    const out = attr.array as Float32Array;
    this.loops.forEach((loop, i) => {
      const c = this.colorAt(i, time, this.c);
      for (let k = 0; k < loop.count; k++) {
        const j = (loop.start + k) * 3;
        out[j] = c.r;
        out[j + 1] = c.g;
        out[j + 2] = c.b;
      }
    });
    attr.addUpdateRange(this.first * 3, this.count * 3);
    attr.needsUpdate = true;
  }
}
