import * as THREE from "three";
import { CAMERA, MARQUEE } from "./config";
import { FestiveMode, type FestiveBatch } from "./festive-lights";
import { MARQUEE_ROWS, marqueeStrip, type MarqueeColumn } from "./marquee-font";

/**
 * Scrolling light text round Two IFC and ICC, as on the harbour's towers at Christmas: a band of LEDs wrapped
 * round each tower, with "聖誕快樂", "MERRY XMAS" and "I ♥ HK" running sideways round it, one after another. The
 * text moves smoothly (each LED fades from one column's letter to the next), slowly, and nothing flashes.
 *
 * The LEDs are bulbs in the festive points layer, so the bands cost no draw call of their own. Each frame the
 * band works out every LED's colour on the CPU (about two thousand of them) and uploads just that part of the
 * layer's colour buffer.
 */

/** Where a band goes: the tower's outline at each LED row, in world space, top row first. */
export interface MarqueeBand {
  readonly name: string;
  readonly rows: readonly (readonly THREE.Vector3[])[];
  /** Seconds into the loop of messages at time 0, so the two towers show different messages. */
  readonly phase: number;
}

interface BandLeds {
  readonly start: number;
  readonly columns: number;
  readonly phase: number;
}

/** A point `share` of the way round a closed outline, by length, and the outline's direction there. */
function around(ring: readonly THREE.Vector3[], share: number): { p: THREE.Vector3; t: THREE.Vector3 } {
  const n = ring.length;
  const lengths = ring.map((p, i) => p.distanceTo(ring[(i + 1) % n]!));
  const total = lengths.reduce((a, b) => a + b, 0);
  let target = (((share % 1) + 1) % 1) * total;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    if (target <= lengths[i]! || i === n - 1) {
      const f = lengths[i]! > 0 ? Math.min(1, target / lengths[i]!) : 0;
      return { p: a.clone().lerp(b, f), t: b.clone().sub(a).normalize() };
    }
    target -= lengths[i]!;
  }
  return { p: ring[0]!.clone(), t: new THREE.Vector3(1, 0, 0) };
}

function perimeter(ring: readonly THREE.Vector3[]): number {
  return ring.reduce((sum, p, i) => sum + p.distanceTo(ring[(i + 1) % ring.length]!), 0);
}

export class Marquee {
  readonly strip: MarqueeColumn[];
  private readonly bands: BandLeds[] = [];
  private readonly count: number;
  private readonly first: number;
  private colors: THREE.BufferAttribute | null = null;
  private lastOffset = NaN;
  private readonly base = new THREE.Color();
  private readonly frame = new THREE.Color();
  private readonly colorCache: THREE.Color[];

  constructor(batch: FestiveBatch, specs: readonly MarqueeBand[]) {
    const M = MARQUEE;
    this.strip = marqueeStrip(M.messages, M.heartColor, M.gapColumns);
    this.colorCache = this.strip.map((c) => new THREE.Color(c.color));
    this.base.set(M.unlitColor).multiplyScalar(M.unlit);
    this.frame.set(M.frameColor).multiplyScalar(M.frame);
    const az = (CAMERA.azimuthDeg * Math.PI) / 180;
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    const toCamera = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
    this.first = batch.count;
    for (const spec of specs) {
      const mid = spec.rows[Math.floor(spec.rows.length / 2)]!;
      const columns = Math.round(perimeter(mid) / M.cell);
      const centre = mid.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / mid.length);
      // Start (and so join the loop of text) at the back, away from the camera, and run round the way that reads
      // left to right on the side facing it.
      let back = 0;
      let front = 0;
      let backDot = Infinity;
      let frontDot = -Infinity;
      for (let k = 0; k < 64; k++) {
        const d = around(mid, k / 64).p.sub(centre).dot(toCamera);
        if (d < backDot) [backDot, back] = [d, k / 64];
        if (d > frontDot) [frontDot, front] = [d, k / 64];
      }
      const sense = around(mid, front).t.dot(right) > 0 ? 1 : -1;
      const start = batch.count;
      for (let k = 0; k < columns; k++) {
        const share = back + (sense * (k + 0.5)) / columns;
        spec.rows.forEach((ring, r) => {
          const { p } = around(ring, share);
          const c = ring.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / ring.length);
          const out = p.clone().sub(c).setY(0).normalize();
          p.addScaledVector(out, M.standOff);
          batch.bulb(p.x, p.y, p.z, M.cell * M.ledSize, 0x000000, 1, FestiveMode.led, 0, 0, r);
        });
      }
      this.bands.push({ start, columns, phase: spec.phase });
    }
    this.count = batch.count - this.first;
  }

  /** How many LEDs, in all bands. */
  get ledCount(): number {
    return this.count;
  }

  /** The strip's length in columns, and how long one loop of all the messages takes. */
  get loopSeconds(): number {
    return this.strip.length / MARQUEE.speed;
  }

  /** Call once the festive layer is built: the bands write into its colour buffer. */
  attach(colors: THREE.BufferAttribute): void {
    colors.setUsage(THREE.DynamicDrawUsage);
    this.colors = colors;
  }

  /**
   * Which message a band is showing on the side facing the camera, at `time`: for the dev tools. "" in the gap
   * between messages.
   */
  messageAt(band: number, time: number): string {
    const b = this.bands[band]!;
    const S = this.strip.length;
    const centre = Math.floor(time * MARQUEE.speed + b.phase * MARQUEE.speed + b.columns / 2);
    let k = ((centre % S) + S) % S;
    for (const m of MARQUEE.messages) {
      const len = this.messageLength(m.text);
      if (k < len) return m.text;
      k -= len + MARQUEE.gapColumns;
      if (k < 0) return "";
    }
    return "";
  }

  private messageLength(text: string): number {
    return marqueeStrip([{ text, color: 0 }], 0, 0).length;
  }

  update(time: number): void {
    const attr = this.colors;
    if (!attr) return;
    const offset = time * MARQUEE.speed;
    if (offset === this.lastOffset) return;
    this.lastOffset = offset;
    const out = attr.array as Float32Array;
    const S = this.strip.length;
    const R = MARQUEE_ROWS + 2;
    const M = MARQUEE;
    for (const b of this.bands) {
      const shift = offset + b.phase * M.speed;
      for (let k = 0; k < b.columns; k++) {
        const s = k + shift;
        const i0 = Math.floor(s);
        const f = s - i0;
        const a = ((i0 % S) + S) % S;
        const c = (a + 1) % S;
        const colA = this.strip[a]!;
        const colB = this.strip[c]!;
        const ca = this.colorCache[a]!;
        const cb = this.colorCache[c]!;
        for (let r = 0; r < R; r++) {
          const j = (b.start + k * R + r) * 3;
          if (r === 0 || r === R - 1) {
            out[j] = this.frame.r;
            out[j + 1] = this.frame.g;
            out[j + 2] = this.frame.b;
            continue;
          }
          const wa = colA.on[r - 1] ? 1 - f : 0;
          const wb = colB.on[r - 1] ? f : 0;
          out[j] = this.base.r + (ca.r * wa + cb.r * wb) * M.brightness;
          out[j + 1] = this.base.g + (ca.g * wa + cb.g * wb) * M.brightness;
          out[j + 2] = this.base.b + (ca.b * wa + cb.b * wb) * M.brightness;
        }
      }
    }
    attr.clearUpdateRanges();
    attr.addUpdateRange(this.first * 3, this.count * 3);
    attr.needsUpdate = true;
  }
}
