import * as THREE from "three";
import { CAMERA, DRONES, SLEIGH, TRAM, WHEEL } from "./config";
import type { DynamicLayers, DynamicPart } from "./dynamic-layer";
import { placementAt, VertexBatch } from "./geometry";
import { PLACES } from "./shore";

/**
 * Small things that move by themselves, all drawn into the shared moving layers: the Observation Wheel turning
 * with its gondolas hanging level, Santa's sleigh crossing the sky now and then, the drones that form a Christmas
 * tree over the harbour during the tree's light show, and the Peak Tram climbing its track.
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const WARM_WHITE = 0xfff0d0;
const GOLD = 0xf2c46a;

// --- The Observation Wheel -------------------------------------------------------------------

/** The turning rims and spokes, and the gondolas, which hang level as the wheel turns. */
export class Wheel {
  private readonly rim: DynamicPart;
  private readonly gondolas: DynamicPart[] = [];
  private readonly base: THREE.Matrix4;
  private readonly m = new THREE.Matrix4();
  private readonly r = new THREE.Matrix4();

  constructor(layers: DynamicLayers) {
    const { radius, rimZ, gondolas } = WHEEL;
    this.base = placementAt(PLACES.wheel.x, PLACES.wheel.z, PLACES.wheel.heading).multiply(new THREE.Matrix4().makeTranslation(0, WHEEL.hubY, 0));
    // Rims and spokes in the wheel's own plane, centred on the hub, so turning them about z is exact.
    const g = new VertexBatch();
    const segments = 40;
    for (const z of [rimZ, -rimZ]) {
      const w = z > 0 ? 0.26 : 0.18;
      const b = z > 0 ? 1 : 0.7;
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const p = (a: number, r: number): THREE.Vector3 => v(Math.cos(a) * r, Math.sin(a) * r, z);
        g.quad(p(a0, radius - w), p(a1, radius - w), p(a1, radius + w), p(a0, radius + w), WARM_WHITE, [b, b, b, b]);
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const d = v(Math.cos(a), Math.sin(a), 0);
      const n = v(-d.y, d.x, 0).multiplyScalar(0.06);
      const p0 = v(0, 0, rimZ);
      const p1 = d.clone().multiplyScalar(radius * 0.97).setZ(rimZ);
      g.quad(p0.clone().sub(n), p1.clone().sub(n), p1.clone().add(n), p0.clone().add(n), WARM_WHITE, [0.5, 0.5, 0.5, 0.5]);
    }
    g.gem(0, radius + 0.9, 0, 0.3, 0xe0463c);
    this.rim = layers.glow.add(g.build());
    // One gondola: a lit cabin hanging under its pivot. Every fourth is gold.
    for (let i = 0; i < gondolas; i++) {
      const c = new VertexBatch();
      const color = i % 4 === 0 ? GOLD : 0xffe6b0;
      for (const z of [rimZ + 0.15, -rimZ - 0.15]) {
        c.quad(v(-0.5, -0.9, z), v(0.5, -0.9, z), v(0.5, -0.1, z), v(-0.5, -0.1, z), color, [0.95, 0.95, 0.95, 0.95]);
      }
      c.quad(v(-0.5, -0.9, rimZ + 0.15), v(-0.5, -0.9, -rimZ - 0.15), v(-0.5, -0.1, -rimZ - 0.15), v(-0.5, -0.1, rimZ + 0.15), color, [0.6, 0.6, 0.6, 0.6]);
      c.quad(v(0.5, -0.9, -rimZ - 0.15), v(0.5, -0.9, rimZ + 0.15), v(0.5, -0.1, rimZ + 0.15), v(0.5, -0.1, -rimZ - 0.15), color, [0.6, 0.6, 0.6, 0.6]);
      this.gondolas.push(layers.glow.add(c.build()));
    }
    this.update(0);
  }

  /** Where gondola `i` hangs from, in the world, this frame. */
  gondolaPosition(i: number): THREE.Vector3 {
    return new THREE.Vector3().setFromMatrixPosition(this.gondolas[i]!.matrix);
  }

  update(time: number): void {
    const angle = (time / WHEEL.turnSeconds) * Math.PI * 2;
    this.r.makeRotationZ(angle);
    this.m.copy(this.base).multiply(this.r);
    this.rim.set(this.m);
    const n = this.gondolas.length;
    for (let i = 0; i < n; i++) {
      const a = angle + (i / n) * Math.PI * 2;
      // The pivot turns with the rim; the cabin itself stays upright.
      this.m.copy(this.base).multiply(this.r.makeTranslation(Math.cos(a) * (WHEEL.radius + 0.1), Math.sin(a) * (WHEEL.radius + 0.1), 0));
      this.gondolas[i]!.set(this.m);
    }
  }
}

// --- Santa's sleigh ----------------------------------------------------------------------------

/** A small box as quads with a top lighter than its sides, so the sleigh reads with no scene light on it. */
function box(g: VertexBatch, cx: number, cy: number, cz: number, w: number, h: number, d: number, color: number, light = 1): void {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const top = 0.9 * light, side = 0.62 * light, end = 0.5 * light;
  g.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), color, [top, top, top, top]);
  g.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), color, [side, side, side, side]);
  g.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), color, [side, side, side, side]);
  g.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), color, [end, end, end, end]);
  g.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), color, [end, end, end, end]);
}

/**
 * Santa's sleigh with reindeer: small, high over the Island hills, crossing the sky now and then. Built facing +x
 * (the reindeer lead), about ten units long, softly self-lit, with gold trim, bells and Rudolph's red nose.
 */
export class Sleigh {
  private readonly body: DynamicPart;
  private readonly legs: DynamicPart[] = [];
  /** Where each reindeer's legs hang from, in the sleigh's own coordinates. */
  private readonly legsAt: THREE.Vector3[] = [];
  private readonly trail: DynamicPart;
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private enabled = true;

  constructor(layers: DynamicLayers) {
    const g = new VertexBatch();
    // The sleigh: a red body with a curled front, gold runners, Santa in red with a white trim, a sack of gifts.
    box(g, 0, 0.55, 0, 2.2, 0.8, 1.2, 0xc8382c, 0.9);
    box(g, 1.15, 0.9, 0, 0.4, 0.9, 1.2, 0xc8382c, 0.9);
    box(g, -0.2, 1.4, 0, 0.7, 0.9, 0.7, 0xd8402e, 1);
    box(g, -0.2, 1.95, 0, 0.45, 0.35, 0.45, 0xf0d8c0, 1);
    box(g, -0.2, 2.2, 0, 0.5, 0.18, 0.5, 0xd8402e, 1);
    box(g, -0.85, 1.25, 0, 0.7, 0.6, 0.8, 0x6a4a30, 0.9);
    for (const z of [0.55, -0.55]) {
      g.quad(v(-1.2, 0.05, z), v(1.4, 0.05, z), v(1.7, 0.35, z), v(-1.2, 0.17, z), GOLD, [0.95, 0.95, 0.95, 0.95]);
    }
    g.quad(v(-1.1, 0.96, 0.61), v(1.1, 0.96, 0.61), v(1.1, 1.04, 0.61), v(-1.1, 1.04, 0.61), GOLD, [0.9, 0.9, 0.9, 0.9]);
    // Reindeer in pairs, and Rudolph out in front.
    const deer: { x: number; z: number; nose?: boolean }[] = [
      { x: 3.2, z: 0.45 },
      { x: 3.2, z: -0.45 },
      { x: 5.0, z: 0.45 },
      { x: 5.0, z: -0.45 },
      { x: 6.8, z: 0, nose: true },
    ];
    for (const d of deer) {
      box(g, d.x, 0.95, d.z, 1.1, 0.45, 0.34, 0x8a5a36, 0.85);
      box(g, d.x + 0.65, 1.3, d.z, 0.34, 0.32, 0.26, 0x8a5a36, 0.9);
      // Antlers.
      for (const s of [1, -1]) {
        g.quad(v(d.x + 0.55, 1.45, d.z + s * 0.08), v(d.x + 0.62, 1.45, d.z + s * 0.08), v(d.x + 0.45, 1.85, d.z + s * 0.22), v(d.x + 0.38, 1.85, d.z + s * 0.22), 0xd8c098, [0.8, 0.8, 0.8, 0.8]);
      }
      if (d.nose) g.gem(d.x + 0.88, 1.28, d.z, 0.14, 0xff3a2a);
      else g.gem(d.x + 0.1, 0.72, d.z, 0.08, GOLD);
    }
    // Reins, gold, from the sleigh to each pair.
    for (const z of [0.4, -0.4]) {
      g.quad(v(1.3, 1.0, z), v(6.6, 1.0, z * 0.2), v(6.6, 1.05, z * 0.2), v(1.3, 1.05, z), GOLD, [0.7, 0.7, 0.7, 0.7]);
    }
    this.body = layers.glow.add(g.build());
    // Legs: one part per reindeer, swung back and forth as they gallop through the air.
    for (const d of deer) {
      const l = new VertexBatch();
      for (const [dx, dz] of [[0.4, 0.1], [0.4, -0.1], [-0.4, 0.1], [-0.4, -0.1]] as const) {
        l.quad(v(dx - 0.05, -0.45, dz), v(dx + 0.05, -0.45, dz), v(dx + 0.05, 0, dz), v(dx - 0.05, 0, dz), 0x6a4428, [0.8, 0.8, 0.8, 0.8]);
      }
      this.legs.push(layers.glow.add(l.build()));
      this.legsAt.push(v(d.x, 0.8, d.z));
    }
    // A faint trail of sparkle behind the sleigh, in the additive layer.
    const tr = new VertexBatch();
    for (let i = 0; i < 14; i++) {
      const x = -1.6 - i * 0.55;
      const y = 0.3 + Math.sin(i * 1.7) * 0.25;
      const s = 0.16 * (1 - i / 14) + 0.05;
      const b = 0.7 * (1 - i / 14);
      tr.quad(v(x - s, y, 0), v(x, y - s, 0), v(x + s, y, 0), v(x, y + s, 0), 0xffe6a8, [b, b, b, b]);
    }
    this.trail = layers.water.add(tr.build());
    this.update(0);
  }

  /** Turns the sleigh off altogether (for reduced motion), or back on. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /** Where the sleigh is at `time`, or null while it is off stage. */
  poseAt(time: number): { x: number; y: number; z: number; heading: number } | null {
    const S = SLEIGH;
    const t = ((time % S.periodSeconds) + S.periodSeconds) % S.periodSeconds - S.startSeconds;
    if (!this.enabled || t < 0 || t > S.crossSeconds) return null;
    const f = t / S.crossSeconds;
    // East to west across the sky, in a gentle rise and fall.
    const x = S.fromX + (S.toX - S.fromX) * f;
    const y = S.height + Math.sin(f * Math.PI) * S.rise + Math.sin(t * 1.3) * 0.4;
    const z = S.z + Math.sin(f * Math.PI * 2) * 6;
    // Heading along the path: d(x)/dt and d(z)/dt, with hull-style heading (local +x along the motion).
    const dx = (S.toX - S.fromX) / S.crossSeconds;
    const dz = (Math.cos(f * Math.PI * 2) * 6 * Math.PI * 2) / S.crossSeconds;
    return { x, y, z, heading: Math.atan2(-dz, dx) };
  }

  update(time: number): void {
    const p = this.poseAt(time);
    if (!p) {
      this.body.hide();
      this.trail.hide();
      for (const l of this.legs) l.hide();
      return;
    }
    const s = SLEIGH.scale;
    this.m.makeRotationY(p.heading).scale(new THREE.Vector3(s, s, s)).setPosition(p.x, p.y, p.z);
    this.body.set(this.m);
    this.trail.set(this.m);
    this.legs.forEach((leg, i) => {
      const at = this.legsAt[i]!;
      const swing = Math.sin(time * 6 + i * 1.3) * 0.5;
      this.t.makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationZ(swing));
      leg.set(this.m.clone().multiply(this.t));
    });
  }
}

// --- Drones --------------------------------------------------------------------------------------

/**
 * Drones that rise from the water off Tsim Sha Tsui and form a Christmas tree in the air over the harbour while
 * the tree's light show is on: a green outline and rows, red and gold baubles, a gold star. They fade back down
 * when the show stops.
 */
export class Drones {
  private readonly parts: DynamicPart[] = [];
  private readonly targets: THREE.Vector3[] = [];
  private readonly starts: THREE.Vector3[] = [];
  private level = 0;
  private on = false;
  private readonly m = new THREE.Matrix4();

  constructor(layers: DynamicLayers) {
    const D = DRONES;
    // The tree's outline in its own plane (x across, y up), then turned to face the default camera.
    const points: { p: THREE.Vector2; color: number }[] = [];
    const rows = 6;
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * D.height;
      const half = (D.width / 2) * (1 - r / rows);
      const n = Math.max(1, Math.round((half * 2) / D.spacing));
      for (let i = 0; i <= n; i++) {
        const x = n === 0 ? 0 : -half + (2 * half * i) / n;
        const edge = i === 0 || i === n;
        const color = edge ? 0x3fd36a : (r + i) % 3 === 0 ? 0xe83a3a : (r + i) % 3 === 1 ? 0xffc94a : 0x3fd36a;
        if (r > 0 && !edge && (r + i) % 2 === 1) continue;
        points.push({ p: new THREE.Vector2(x, y), color });
      }
    }
    points.push({ p: new THREE.Vector2(0, D.height + 2), color: 0xffd36e });
    points.push({ p: new THREE.Vector2(-0.8, -1.2), color: 0xb07a40 }, { p: new THREE.Vector2(0.8, -1.2), color: 0xb07a40 });
    // The tree faces the default camera, so it reads as a tree from the opening view.
    const az = (CAMERA.azimuthDeg * Math.PI) / 180;
    const across = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    points.forEach(({ p, color }, i) => {
      const g = new VertexBatch();
      const r = color === 0xffd36e ? D.starSize : D.size;
      g.gem(0, 0, 0, r, color);
      this.parts.push(layers.glow.add(g.build()));
      this.targets.push(new THREE.Vector3(D.centre[0], D.base + p.y, D.centre[1]).addScaledVector(across, p.x));
      // Each drone lifts off from a spot on the water near the Tsim Sha Tsui tip.
      const a = i * 2.399;
      this.starts.push(new THREE.Vector3(D.launch[0] + Math.cos(a) * 6, -0.5, D.launch[1] + Math.sin(a) * 4));
    });
    for (const p of this.parts) p.hide();
  }

  get count(): number {
    return this.parts.length;
  }

  set(on: boolean): void {
    this.on = on;
  }

  get isAnimating(): boolean {
    return this.on || this.level > 0;
  }

  update(dt: number, time: number): void {
    if (!this.isAnimating) return;
    this.level = this.on ? Math.min(1, this.level + dt / DRONES.flySeconds) : Math.max(0, this.level - dt / DRONES.flySeconds);
    if (this.level === 0) {
      for (const p of this.parts) p.hide();
      return;
    }
    this.parts.forEach((part, i) => {
      // Each drone leaves a little after the one before, so they stream up into place.
      const delay = (i / this.parts.length) * 0.35;
      const f = THREE.MathUtils.smoothstep(this.level, delay, delay + 0.65);
      const p = this.starts[i]!.clone().lerp(this.targets[i]!, f);
      p.y += Math.sin(time * 1.2 + i) * 0.15 * f;
      const s = Math.max(0.001, Math.min(1, this.level * 3));
      this.m.makeScale(s, s, s).setPosition(p);
      part.set(this.m);
    });
  }
}

// --- The Peak Tram -------------------------------------------------------------------------------

/** The Peak Tram car: a small lit car going up and down its track, pausing at each end. */
export class Tram {
  private readonly part: DynamicPart;
  private readonly m = new THREE.Matrix4();

  constructor(
    layers: DynamicLayers,
    private readonly track: readonly THREE.Vector3[],
  ) {
    const g = new VertexBatch();
    box(g, 0, 0.45, 0, 1.6, 0.7, 0.7, 0x2a5a3a, 1);
    g.quad(v(-0.7, 0.35, 0.36), v(0.7, 0.35, 0.36), v(0.7, 0.65, 0.36), v(-0.7, 0.65, 0.36), 0xffe0a0, [0.95, 0.95, 0.95, 0.95]);
    g.quad(v(0.7, 0.35, -0.36), v(-0.7, 0.35, -0.36), v(-0.7, 0.65, -0.36), v(0.7, 0.65, -0.36), 0xffe0a0, [0.95, 0.95, 0.95, 0.95]);
    this.part = layers.glow.add(g.build());
    this.update(0);
  }

  update(time: number): void {
    const T = TRAM;
    const P = 2 * (T.rideSeconds + T.pauseSeconds);
    const t = ((time % P) + P) % P;
    let f: number;
    if (t < T.pauseSeconds) f = 0;
    else if (t < T.pauseSeconds + T.rideSeconds) f = THREE.MathUtils.smootherstep(t - T.pauseSeconds, 0, T.rideSeconds);
    else if (t < 2 * T.pauseSeconds + T.rideSeconds) f = 1;
    else f = 1 - THREE.MathUtils.smootherstep(t - 2 * T.pauseSeconds - T.rideSeconds, 0, T.rideSeconds);
    const n = this.track.length - 1;
    const i = Math.min(n - 1, Math.floor(f * n));
    const u = f * n - i;
    const a = this.track[i]!;
    const b = this.track[i + 1]!;
    const p = a.clone().lerp(b, u);
    const d = b.clone().sub(a);
    const heading = Math.atan2(-d.z, d.x);
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    this.m.makeRotationY(heading).multiply(new THREE.Matrix4().makeRotationZ(pitch)).setPosition(p.x, p.y + 0.3, p.z);
    this.part.set(this.m);
  }
}
