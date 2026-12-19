import * as THREE from "three";
import { MARQUEE } from "./config";
import { FestiveMode, type FestiveBatch } from "./festive-lights";
import { blankRows, MARQUEE_COLUMNS, stackedRows, type MarqueeRow } from "./marquee-font";

/**
 * Light text down the harbour faces of Two IFC and ICC, as the real towers show it: large characters stacked one
 * above the next ("聖", "誕", "快", "樂"), drawn by the facade's own horizontal LED strips on the dark glass. A
 * page holds still for a few seconds, then the whole column glides up to the next page: 聖誕快樂, MERRY, XMAS,
 * I ♥ HK. While it moves, each LED row fades from one row of the text to the next, so it slides smoothly and
 * nothing flashes.
 *
 * The LEDs are points in the festive lights layer, drawn as short horizontal bars, so the text costs no draw call
 * of its own. Each frame works out every LED's colour on the CPU (about two thousand) and uploads only that part
 * of the layer's colour buffer.
 */

/** Where the text goes on one tower: its LEDs in world space, row by row from the top, left to right. */
export interface MarqueeBand {
  readonly name: string;
  readonly leds: readonly (readonly THREE.Vector3[])[];
  /** Centre-to-centre distances, in world units, across and down. */
  readonly columnPitch: number;
  readonly rowPitch: number;
  readonly color: number;
  /** Seconds into the loop at time 0, so the two towers show different pages. */
  readonly phase: number;
}

interface Segment {
  /** When this page's hold starts, in the loop, and where the column is while it holds. */
  readonly at: number;
  readonly stop: number;
  /** How far the column then moves to the next page, in rows, and how long that takes. */
  readonly distance: number;
  readonly move: number;
}

interface BandLeds {
  readonly start: number;
  readonly rows: number;
  readonly phase: number;
  readonly stack: readonly MarqueeRow[];
  readonly colors: readonly THREE.Color[];
  readonly unlit: THREE.Color;
}

/** The loop of pages for one colour: the rows of every page, where each page sits, and the timing. */
function layout(color: number): { stack: MarqueeRow[]; segments: Segment[]; loop: number } {
  const M = MARQUEE;
  const stack: MarqueeRow[] = [];
  const stops: number[] = [];
  for (const page of M.pages) {
    const rows = stackedRows(page.text, color, M.heartColor, M.glyphGap);
    // The column's top row when this page is centred in the window.
    stops.push(stack.length + Math.round((rows.length - M.windowRows) / 2));
    stack.push(...rows, ...blankRows(M.pageGap));
  }
  const L = stack.length;
  const segments: Segment[] = [];
  let at = 0;
  stops.forEach((stop, i) => {
    const next = stops[(i + 1) % stops.length]!;
    const distance = (((next - stop) % L) + L) % L || L;
    const move = distance / M.rowsPerSecond;
    segments.push({ at, stop, distance, move });
    at += M.holdSeconds + move;
  });
  return { stack, segments, loop: at };
}

export class Marquee {
  private readonly bands: BandLeds[] = [];
  private readonly segments: Segment[];
  private readonly loop: number;
  private readonly count: number;
  private readonly first: number;
  private colors: THREE.BufferAttribute | null = null;
  private lastTime = NaN;

  constructor(batch: FestiveBatch, specs: readonly MarqueeBand[]) {
    const M = MARQUEE;
    // Every page has the same layout whatever its colour, so the timing is shared.
    const shared = layout(0xffffff);
    this.segments = shared.segments;
    this.loop = shared.loop;
    this.first = batch.count;
    for (const spec of specs) {
      const { stack } = layout(spec.color);
      const start = batch.count;
      // Each LED is drawn one column pitch wide and `barShare` of a row tall: its neighbours along the row touch,
      // so a lit row is a continuous strip, with a dark gap to the row below.
      const bar = Math.min(1, (M.barShare * spec.rowPitch) / spec.columnPitch);
      for (const row of spec.leds) for (const p of row) batch.bulb(p.x, p.y, p.z, spec.columnPitch / 2, 0x000000, 1, FestiveMode.led, 0, bar);
      this.bands.push({
        start,
        rows: spec.leds.length,
        phase: spec.phase,
        stack,
        colors: stack.map((r) => new THREE.Color(r.color).multiplyScalar(M.brightness)),
        unlit: new THREE.Color(spec.color).multiplyScalar(M.unlit),
      });
    }
    this.count = batch.count - this.first;
  }

  /** How many LEDs, on both towers. */
  get ledCount(): number {
    return this.count;
  }

  /** How long one round of all the pages takes. */
  get loopSeconds(): number {
    return this.loop;
  }

  /** Call once the festive layer is built: the text writes into its colour buffer. */
  attach(colors: THREE.BufferAttribute): void {
    colors.setUsage(THREE.DynamicDrawUsage);
    this.colors = colors;
  }

  /** The column's top row at `time` (fractional while it scrolls), and the page it is on or leaving. */
  private position(time: number, phase: number): { row: number; page: number; moving: boolean } {
    const t = ((((time + phase) % this.loop) + this.loop) % this.loop);
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const s = this.segments[i]!;
      if (t < s.at) continue;
      const into = t - s.at - MARQUEE.holdSeconds;
      if (into <= 0) return { row: s.stop, page: i, moving: false };
      const f = Math.min(1, into / s.move);
      const eased = f * f * (3 - 2 * f);
      return { row: s.stop + eased * s.distance, page: eased < 0.5 ? i : (i + 1) % this.segments.length, moving: true };
    }
    return { row: this.segments[0]!.stop, page: 0, moving: false };
  }

  /** The message the tower shows at `time`, for the dev tools: the page nearest the middle of the column. */
  messageAt(band: number, time: number): string {
    const b = this.bands[band];
    if (!b) return "";
    return MARQUEE.pages[this.position(time, b.phase).page]!.message;
  }

  update(time: number): void {
    const attr = this.colors;
    if (!attr || time === this.lastTime) return;
    this.lastTime = time;
    const out = attr.array as Float32Array;
    const C = MARQUEE_COLUMNS;
    for (const b of this.bands) {
      const L = b.stack.length;
      const s = this.position(time, b.phase).row;
      const i0 = Math.floor(s);
      const f = s - i0;
      for (let j = 0; j < b.rows; j++) {
        const ia = (((i0 + j) % L) + L) % L;
        const ib = (ia + 1) % L;
        const ra = b.stack[ia]!;
        const rb = b.stack[ib]!;
        const ca = b.colors[ia]!;
        const cb = b.colors[ib]!;
        for (let c = 0; c < C; c++) {
          const wa = ra.on[c] ? 1 - f : 0;
          const wb = rb.on[c] ? f : 0;
          const k = (b.start + j * C + c) * 3;
          out[k] = b.unlit.r + ca.r * wa + cb.r * wb;
          out[k + 1] = b.unlit.g + ca.g * wa + cb.g * wb;
          out[k + 2] = b.unlit.b + ca.b * wa + cb.b * wb;
        }
      }
    }
    // The renderer uploads the ranges added since the last frame and then clears them, so other writers into
    // this buffer (The Center's neon) can add their own.
    attr.addUpdateRange(this.first * 3, this.count * 3);
    attr.needsUpdate = true;
  }
}
