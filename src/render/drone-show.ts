import * as THREE from "three";
import { CAMERA, DRONES, WORLD } from "./config";
import { waterClearance } from "./ferry-route";

/**
 * The drone show over the open water east of the Tsim Sha Tsui tip, flown while the tree's light show is on.
 * `DRONES.count` drones lift off the water and fly a sequence of pictures: a Christmas tree, a star, a snowflake,
 * a heart, and "MERRY CHRISTMAS", then round again. Between pictures each drone flies to the nearest free place
 * in the next one, so the pictures melt into each other instead of crossing in a tangle. Every drone is mirrored
 * on the water below it.
 *
 * The drones and their reflections are one `THREE.Points` mesh, one draw call, shown only while the show flies.
 * Positions are worked out on the CPU each frame (a few hundred points, a small fraction of a millisecond) and
 * the lights are sized in world units, so they grow with the zoom like everything else.
 */

interface ShapePoint {
  x: number;
  y: number;
  color: number;
}

interface Curve {
  readonly points: readonly [number, number][];
  readonly color: number | ((i: number) => number);
  readonly closed?: boolean;
  /** More drones per unit of length on this curve than on the others. */
  readonly weight?: number;
}

export interface DroneShape {
  readonly name: string;
  readonly points: readonly ShapePoint[];
}

const RED = 0xe83a3a;
const GOLD = 0xffc94a;
const GREEN = 0x3fd36a;
const WHITE = 0xfff0d0;
const ICE = 0xdce6ff;
const AMBER = 0xffa040;

function polylineLength(c: Curve): number {
  const p = c.points;
  let l = 0;
  const n = c.closed ? p.length : p.length - 1;
  for (let i = 0; i < n; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
}

/** Evenly along a polyline: `count` points, ends included on an open line. */
function samplePolyline(c: Curve, count: number): ShapePoint[] {
  const p = c.points;
  const total = polylineLength(c);
  const out: ShapePoint[] = [];
  const segs = c.closed ? p.length : p.length - 1;
  for (let i = 0; i < count; i++) {
    let target = c.closed ? (i / count) * total : count === 1 ? total / 2 : (i / (count - 1)) * total;
    for (let s = 0; s < segs; s++) {
      const a = p[s]!;
      const b = p[(s + 1) % p.length]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (target <= l + 1e-6 || s === segs - 1) {
        const t = l > 0 ? Math.min(1, target / l) : 0;
        const color = typeof c.color === "number" ? c.color : c.color(i);
        out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, color });
        break;
      }
      target -= l;
    }
  }
  return out;
}

/** Shares `n` drones out over the curves by length (times weight), so the spacing is even, and places them. */
function sampleCurves(curves: readonly Curve[], n: number): ShapePoint[] {
  const lengths = curves.map((c) => polylineLength(c) * (c.weight ?? 1));
  const total = lengths.reduce((a, b) => a + b, 0);
  const exact = lengths.map((l) => (l / total) * n);
  const counts = exact.map((e) => Math.max(1, Math.floor(e)));
  let left = n - counts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) counts[order[k]!.i]!++;
  return curves.flatMap((c, i) => samplePolyline(c, counts[i]!));
}

function starPolygon(cx: number, cy: number, outer: number, inner: number): [number, number][] {
  return Array.from({ length: 10 }, (_, k) => {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 === 0 ? outer : inner;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number];
  });
}

function circle(cx: number, cy: number, r: number, n: number): [number, number][] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number];
  });
}

const alternate =
  (...colors: number[]) =>
  (i: number): number =>
    colors[i % colors.length]!;

function treeShape(n: number): DroneShape {
  const curves: Curve[] = [
    {
      points: [[0, 30], [-6, 23.5], [-3.6, 23.5], [-10, 15], [-6.6, 15], [-13, 4], [13, 4], [6.6, 15], [10, 15], [3.6, 23.5], [6, 23.5]],
      color: GREEN,
      closed: true,
    },
    // Garlands across each tier, and the trunk.
    { points: [[-4.4, 24.6], [4.2, 27]], color: alternate(GOLD, WHITE) },
    { points: [[-8.2, 16.6], [8.2, 20.6]], color: alternate(RED, GOLD) },
    { points: [[-11.2, 6], [11.2, 11.6]], color: alternate(GOLD, RED, WHITE) },
    { points: [[-1.8, 3.6], [-1.8, 0], [1.8, 0], [1.8, 3.6]], color: AMBER, weight: 0.8 },
    { points: starPolygon(0, 33, 2.8, 1.15), color: GOLD, closed: true, weight: 1.8 },
  ];
  return { name: "tree", points: sampleCurves(curves, n) };
}

function starShape(n: number): DroneShape {
  const curves: Curve[] = [
    { points: starPolygon(0, 16, 16, 6.4), color: GOLD, closed: true },
    { points: starPolygon(0, 16, 8.5, 3.4), color: alternate(WHITE, GOLD), closed: true, weight: 0.9 },
    { points: circle(0, 16, 1.2, 6), color: WHITE, closed: true, weight: 1.5 },
  ];
  return { name: "star", points: sampleCurves(curves, n) };
}

function snowflakeShape(n: number): DroneShape {
  const R = 15;
  const cy = 16;
  const curves: Curve[] = [{ points: circle(0, cy, 2.6, 6), color: WHITE, closed: true }];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 3;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    curves.push({ points: [[dx * 2.6, cy + dy * 2.6], [dx * R, cy + dy * R]], color: ICE });
    for (const [at, len] of [[0.48, 0.3], [0.74, 0.22]] as const) {
      for (const side of [1, -1]) {
        const b = a + side * 0.8;
        const x0 = dx * R * at;
        const y0 = cy + dy * R * at;
        curves.push({ points: [[x0, y0], [x0 + Math.cos(b) * R * len, y0 + Math.sin(b) * R * len]], color: alternate(ICE, WHITE) });
      }
    }
  }
  return { name: "snowflake", points: sampleCurves(curves, n) };
}

function heartShape(n: number): DroneShape {
  const heart = (s: number, cy: number): [number, number][] =>
    Array.from({ length: 64 }, (_, k) => {
      const t = (k / 64) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return [x * s, cy + y * s] as [number, number];
    });
  const curves: Curve[] = [
    { points: heart(0.95, 17), color: RED, closed: true },
    { points: heart(0.55, 17.6), color: alternate(GOLD, RED), closed: true, weight: 0.9 },
  ];
  return { name: "heart", points: sampleCurves(curves, n) };
}

/** 5 by 7 letters, top row first. */
const FONT: Record<string, readonly string[]> = {
  M: ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
  E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
  R: ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  C: [".XXX.", "X...X", "X....", "X....", "X....", "X...X", ".XXX."],
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  I: [".XXX.", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  S: [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
  T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
};

function textLine(text: string, bottom: number, cell: number, color: number): ShapePoint[] {
  const width = text.length * 6 - 1;
  const out: ShapePoint[] = [];
  [...text].forEach((ch, i) => {
    FONT[ch]!.forEach((row, r) => {
      for (let c = 0; c < 5; c++) {
        if (row[c] === "X") out.push({ x: (i * 6 + c - (width - 1) / 2) * cell, y: bottom + (6 - r) * cell, color });
      }
    });
  });
  return out;
}

function textShape(n: number): DroneShape {
  const cell = DRONES.textCell;
  const points = [...textLine("MERRY", 9.6 * cell, cell, RED), ...textLine("CHRISTMAS", 1.6 * cell, cell, GOLD)];
  if (points.length > n) throw new Error(`MERRY CHRISTMAS needs ${points.length} drones`);
  // The drones the letters do not need draw a line under them.
  const half = (53 / 2) * cell;
  points.push(...samplePolyline({ points: [[-half, 0], [half, 0]], color: alternate(GREEN, GOLD) }, n - points.length));
  return { name: "merry christmas", points };
}

const vertexShader = /* glsl */ `
  uniform float uViewportHeight;
  attribute vec3 color;
  attribute float aSize;
  varying vec3 vColor;
  void main() {
    vColor = color;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    float pxPerUnit = projectionMatrix[1][1] * 0.5 * uViewportHeight;
    gl_PointSize = dot(color, vec3(1.0)) > 0.004 ? clamp(aSize * 2.0 * pxPerUnit, 1.8, 20.0) : 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.2, d) * 0.7 + smoothstep(0.4, 0.0, d) * 0.5;
    if (a <= 0.01) discard;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

type Phase = "idle" | "lift" | "hold" | "morph" | "land";

/**
 * Matches drones at `from` (x, y, z triples) to the places in `to`: each drone takes the nearest free place, the
 * drones furthest from `centre` choosing first, so nobody has to cross the whole picture. Returns each drone's
 * place, and the order they chose in.
 */
function match(from: Float32Array, to: Float32Array, centre: THREE.Vector3): { slot: Int32Array; rank: Float32Array } {
  const n = from.length / 3;
  const far = new Float32Array(n);
  for (let i = 0; i < n; i++) far[i] = Math.hypot(from[i * 3]! - centre.x, from[i * 3 + 1]! - centre.y, from[i * 3 + 2]! - centre.z);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => far[b]! - far[a]!);
  const rank = new Float32Array(n);
  order.forEach((i, k) => (rank[i] = k));
  const taken = new Uint8Array(n);
  const slot = new Int32Array(n);
  for (const i of order) {
    let best = -1;
    let bestD = Infinity;
    for (let j = 0; j < n; j++) {
      if (taken[j]) continue;
      const dx = to[j * 3]! - from[i * 3]!;
      const dy = to[j * 3 + 1]! - from[i * 3 + 1]!;
      const dz = to[j * 3 + 2]! - from[i * 3 + 2]!;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    taken[best] = 1;
    slot[i] = best;
  }
  return { slot, rank };
}

export class DroneShow {
  readonly points: THREE.Points;
  readonly shapes: DroneShape[];
  readonly count = DRONES.count;
  private readonly material: THREE.ShaderMaterial;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  /** Each drone's place and colour now, where it is flying from, and where to. */
  private readonly cur: Float32Array;
  private readonly from: Float32Array;
  private readonly to: Float32Array;
  private readonly curColor: Float32Array;
  private readonly fromColor: Float32Array;
  private readonly toColor: Float32Array;
  private readonly delay: Float32Array;
  private readonly pads: Float32Array;
  private phase: Phase = "idle";
  private phaseTime = 0;
  private shapeIndex = 0;
  private on = false;
  private readonly across: THREE.Vector3;
  private readonly toCamera = new THREE.Vector2();
  private cot = 1;
  private readonly c = new THREE.Color();
  /** Every picture's places in the world, and where each place in one picture goes in the next. */
  private readonly targets: Float32Array[];
  private readonly transitions: Int32Array[];
  private readonly middle: THREE.Vector3;
  /** Which place in the current picture each drone has, once it has one. */
  private slot: Int32Array | null = null;

  constructor() {
    const D = DRONES;
    const n = this.count;
    this.shapes = [treeShape(n), starShape(n), snowflakeShape(n), heartShape(n), textShape(n)];
    for (const s of this.shapes) if (s.points.length !== n) throw new Error(`${s.name}: ${s.points.length} drones, not ${n}`);
    // The pictures face the default camera, so they read from the opening view.
    const az = (CAMERA.azimuthDeg * Math.PI) / 180;
    this.across = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    this.positions = new Float32Array(n * 2 * 3);
    this.colors = new Float32Array(n * 2 * 3);
    this.cur = new Float32Array(n * 3);
    this.from = new Float32Array(n * 3);
    this.to = new Float32Array(n * 3);
    this.curColor = new Float32Array(n * 3);
    this.fromColor = new Float32Array(n * 3);
    this.toColor = new Float32Array(n * 3);
    this.delay = new Float32Array(n);
    // The launch pads: a grid on the water under the show.
    this.pads = new Float32Array(n * 3);
    const cols = 32;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      this.pads[i * 3] = D.launch[0] + (c - (cols - 1) / 2) * 1.6 * this.across.x;
      this.pads[i * 3 + 1] = WORLD.waterY + 0.4;
      this.pads[i * 3 + 2] = D.launch[1] + (c - (cols - 1) / 2) * 1.6 * this.across.z + (r - 4) * 1.6;
    }
    this.cur.set(this.pads);
    this.middle = new THREE.Vector3(D.centre[0], D.base + 16, D.centre[1]);
    this.targets = this.shapes.map((shape) => {
      const t = new Float32Array(n * 3);
      shape.points.forEach((p, i) => this.world(p, t, i));
      return t;
    });
    // Worked out once here, so moving from one picture to the next costs nothing while the show runs.
    this.transitions = this.targets.map((t, k) => match(t, this.targets[(k + 1) % this.targets.length]!, this.middle).slot);
    const sizes = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      sizes[i] = D.size;
      sizes[n + i] = D.size * 1.25;
    }
    const g = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    const color = new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", position);
    g.setAttribute("color", color);
    g.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(D.centre[0], 20, D.centre[1]), 120);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uViewportHeight: { value: 800 } },
      vertexShader,
      fragmentShader,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.name = "drone-show";
    this.points.renderOrder = 3;
    this.points.frustumCulled = false;
    this.points.visible = false;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      this.material.uniforms.uViewportHeight!.value = size.y;
    };
  }

  /** Turns the show on or off. Off, the drones fly back down to the water and their lights go out. */
  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on) {
      this.shapeIndex = 0;
      this.begin("lift", 0, DRONES.liftStagger);
    } else if (this.phase !== "idle") {
      this.beginLanding();
    }
  }

  get isOn(): boolean {
    return this.on;
  }

  get isAnimating(): boolean {
    return this.phase !== "idle";
  }

  /** The picture the drones are in or flying to, or "" when they are down. */
  get shapeName(): string {
    if (this.phase === "idle" || this.phase === "land") return "";
    return this.shapes[this.shapeIndex]!.name;
  }

  /** Whether the drones are holding a finished picture. */
  get holding(): boolean {
    return this.phase === "hold";
  }

  private world(p: ShapePoint, out: Float32Array, i: number): void {
    const D = DRONES;
    out[i * 3] = D.centre[0] + this.across.x * p.x;
    out[i * 3 + 1] = D.base + p.y;
    out[i * 3 + 2] = D.centre[1] + this.across.z * p.x;
  }

  /**
   * Starts a flight from where the drones are now to picture `index`. From one picture to the next the matching
   * was worked out when the show was built; from anywhere else (the launch pads, or part-way down) it is worked
   * out now.
   */
  private begin(phase: Phase, index: number, stagger: number): void {
    const n = this.count;
    const shape = this.shapes[index]!;
    this.from.set(this.cur);
    this.fromColor.set(this.curColor);
    let rank: Float32Array | null = null;
    if (phase === "morph" && this.slot) {
      const next = this.transitions[(index + this.shapes.length - 1) % this.shapes.length]!;
      for (let i = 0; i < n; i++) this.slot[i] = next[this.slot[i]!]!;
    } else {
      const m = match(this.cur, this.targets[index]!, this.middle);
      this.slot = m.slot;
      rank = m.rank;
    }
    const targets = this.targets[index]!;
    for (let i = 0; i < n; i++) {
      const j = this.slot[i]!;
      this.to[i * 3] = targets[j * 3]!;
      this.to[i * 3 + 1] = targets[j * 3 + 1]!;
      this.to[i * 3 + 2] = targets[j * 3 + 2]!;
      this.c.set(shape.points[j]!.color);
      this.toColor[i * 3] = this.c.r * DRONES.brightness;
      this.toColor[i * 3 + 1] = this.c.g * DRONES.brightness;
      this.toColor[i * 3 + 2] = this.c.b * DRONES.brightness;
    }
    // The order they leave in: on lift-off from the outside in, on a morph a little at random.
    for (let i = 0; i < n; i++) this.delay[i] = stagger * (rank ? rank[i]! / n : (i * 0.618034) % 1);
    this.phase = phase;
    this.phaseTime = 0;
    this.points.visible = true;
  }

  private beginLanding(): void {
    this.slot = null;
    this.from.set(this.cur);
    this.fromColor.set(this.curColor);
    this.to.set(this.pads);
    this.toColor.fill(0);
    for (let i = 0; i < this.count; i++) this.delay[i] = DRONES.liftStagger * ((i * 0.618034) % 1);
    this.phase = "land";
    this.phaseTime = 0;
  }

  private duration(): number {
    const D = DRONES;
    switch (this.phase) {
      case "lift":
        return D.liftSeconds;
      case "hold":
        return D.holdSeconds;
      case "morph":
        return D.morphSeconds;
      case "land":
        return D.landSeconds;
      default:
        return 0;
    }
  }

  update(dt: number, time: number, camera: THREE.Camera): void {
    if (this.phase === "idle") return;
    this.phaseTime += dt;
    const n = this.count;
    const dur = this.duration();
    if (this.phaseTime >= dur) {
      // The flight is over: everyone is where they were going.
      this.cur.set(this.to);
      this.curColor.set(this.toColor);
      if (this.phase === "land") {
        this.phase = "idle";
        this.points.visible = false;
        return;
      }
      if (this.phase === "hold") {
        this.shapeIndex = (this.shapeIndex + 1) % this.shapes.length;
        this.begin("morph", this.shapeIndex, DRONES.morphStagger);
      } else {
        this.phase = "hold";
        this.phaseTime = 0;
      }
    } else if (this.phase !== "hold") {
      const u = this.phaseTime / dur;
      for (let i = 0; i < n; i++) {
        const d = this.delay[i]!;
        const span = Math.max(0.05, 1 - (this.phase === "morph" ? DRONES.morphStagger : DRONES.liftStagger));
        const f = THREE.MathUtils.smoothstep((u - d) / span, 0, 1);
        // A gentle rise in the middle of a morph, so the drones pass over each other rather than through.
        const lift = this.phase === "morph" ? Math.sin(Math.PI * f) * 1.2 : 0;
        for (let k = 0; k < 3; k++) {
          this.cur[i * 3 + k] = this.from[i * 3 + k]! + (this.to[i * 3 + k]! - this.from[i * 3 + k]!) * f;
          this.curColor[i * 3 + k] = this.fromColor[i * 3 + k]! + (this.toColor[i * 3 + k]! - this.fromColor[i * 3 + k]!) * f;
        }
        this.cur[i * 3 + 1] = this.cur[i * 3 + 1]! + lift;
      }
    }
    this.write(time, camera);
  }

  /** Writes the drones, hovering a little, and their reflections into the buffers. */
  private write(time: number, camera: THREE.Camera): void {
    const n = this.count;
    const d = new THREE.Vector3();
    camera.getWorldDirection(d);
    const h = Math.hypot(d.x, d.z) || 1;
    this.toCamera.set(-d.x / h, -d.z / h);
    this.cot = h / Math.max(0.2, -d.y);
    const W = WORLD.waterY;
    const pos = this.positions;
    const col = this.colors;
    const cc = this.curColor;
    for (let i = 0; i < n; i++) {
      const bob = Math.sin(time * 1.1 + i * 1.7) * 0.12;
      const x = this.cur[i * 3]!;
      const y = this.cur[i * 3 + 1]! + bob;
      const z = this.cur[i * 3 + 2]!;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      col[i * 3] = cc[i * 3]!;
      col[i * 3 + 1] = cc[i * 3 + 1]!;
      col[i * 3 + 2] = cc[i * 3 + 2]!;
      // The reflection: for an orthographic camera, a point mirrored in the water shows where the water's surface
      // is that far towards the camera. It is squashed so it stays on the water, dimmer, wavers a little, and is
      // left out over land.
      const above = Math.max(0, y - W) * DRONES.reflectionSquash;
      const rx = x + this.toCamera.x * above * this.cot + Math.sin(time * 1.3 + i) * 0.25;
      const rz = z + this.toCamera.y * above * this.cot;
      const j = (n + i) * 3;
      pos[j] = rx;
      pos[j + 1] = W + 0.06;
      pos[j + 2] = rz;
      // An unlit drone has no reflection to place, so skip the shore test for it.
      const lit = cc[i * 3]! + cc[i * 3 + 1]! + cc[i * 3 + 2]! > 0.004;
      const s = lit && waterClearance(rx, rz) > 1 ? DRONES.reflection * (0.8 + 0.2 * Math.sin(time * 2.1 + i * 0.7)) : 0;
      col[j] = cc[i * 3]! * s;
      col[j + 1] = cc[i * 3 + 1]! * s;
      col[j + 2] = cc[i * 3 + 2]! * s;
    }
    const g = this.points.geometry;
    g.getAttribute("position").needsUpdate = true;
    g.getAttribute("color").needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
