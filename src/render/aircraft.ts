import * as THREE from "three";
import { AIRCRAFT } from "./config";
import type { DynamicLayers, DynamicPart } from "./dynamic-layer";
import { VertexBatch } from "./geometry";

/**
 * Airliners crossing the night sky (see `AIRCRAFT`): a small dark silhouette with a faint row of cabin windows,
 * red and green navigation lights on the wingtips, a white tail light, a red beacon that blinks once a second,
 * white wingtip strobes that double-flash, and the soft glow of the landing lights ahead of the nose. Each plane
 * crosses slowly, leaves the view and comes back after a while. They are parts of the shared moving layers, so
 * they cost no draw call of their own. Under reduced motion they stay away.
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The silhouette and steady lights, nose towards local +x, wings along z, about 6 units long. */
function airframe(): THREE.BufferGeometry {
  const g = new VertexBatch();
  const body = 0x1c2232;
  const shade = [0.9, 0.9, 0.9, 0.9] as [number, number, number, number];
  // The fuselage, seen from the side and from above: two crossed tapering strips.
  g.quad(v(-3, 0.12, 0), v(2.6, 0.12, 0), v(3.1, 0.45, 0), v(-2.8, 0.7, 0), body, shade);
  g.quad(v(-3, 0.12, 0), v(2.6, 0.12, 0), v(2.9, -0.1, 0), v(-2.6, -0.05, 0), body, shade);
  g.quad(v(-2.8, 0.32, -0.32), v(2.6, 0.32, -0.32), v(3.1, 0.32, 0), v(2.6, 0.32, 0.32), body, shade);
  g.quad(v(-2.8, 0.32, -0.32), v(2.6, 0.32, 0.32), v(-2.8, 0.32, 0.32), v(-3.2, 0.32, 0), body, shade);
  // Swept wings and tailplane, and the fin.
  g.quad(v(0.7, 0.2, 0.3), v(-0.4, 0.2, 3.4), v(-0.9, 0.2, 3.4), v(-0.6, 0.2, 0.3), body, shade);
  g.quad(v(0.7, 0.2, -0.3), v(-0.4, 0.2, -3.4), v(-0.9, 0.2, -3.4), v(-0.6, 0.2, -0.3), body, shade);
  g.tri(v(-2.2, 0.5, 0.2), v(-2.9, 0.5, 1.3), v(-3.0, 0.5, 0.2), body, [0.9, 0.9, 0.9]);
  g.tri(v(-2.2, 0.5, -0.2), v(-2.9, 0.5, -1.3), v(-3.0, 0.5, -0.2), body, [0.9, 0.9, 0.9]);
  g.quad(v(-2.1, 0.6, 0), v(-2.95, 0.65, 0), v(-3.35, 1.7, 0), v(-2.9, 1.7, 0), body, shade);
  // A faint row of cabin windows down each side.
  for (let i = 0; i < 9; i++) {
    const x = 2.0 - i * 0.48;
    for (const z of [0.33, -0.33]) g.quad(v(x - 0.12, 0.38, z), v(x + 0.12, 0.38, z), v(x + 0.12, 0.48, z), v(x - 0.12, 0.48, z), 0xffd9a0, [0.45, 0.45, 0.45, 0.45]);
  }
  // Navigation lights: red on the left (port) wingtip, green on the right, white on the tail. With the nose along
  // +x and up +y, the right wing is +z.
  g.gem(-0.65, 0.2, -3.45, 0.16, 0xff3a2a);
  g.gem(-0.65, 0.2, 3.45, 0.16, 0x3fd36a);
  g.gem(-3.25, 0.55, 0, 0.12, 0xf4f2ea);
  return g.build();
}

/** Two white wingtip strobes. */
function strobes(): THREE.BufferGeometry {
  const g = new VertexBatch();
  g.gem(-0.7, 0.2, 3.55, 0.26, 0xffffff);
  g.gem(-0.7, 0.2, -3.55, 0.26, 0xffffff);
  return g.build();
}

/** The red anti-collision beacon on top of the fuselage. */
function beacon(): THREE.BufferGeometry {
  return new VertexBatch().gem(0.2, 0.78, 0, 0.18, 0xff3a2a).build();
}

/** A soft round glow facing +z, brightest in its middle: the landing lights seen from the side. */
function glowDisc(brightness: number): THREE.BufferGeometry {
  const g = new VertexBatch();
  const SEG = 12;
  const rings: readonly (readonly [number, number])[] = [
    [0, 0.5 * brightness],
    [0.15, 0.28 * brightness],
    [0.4, 0.07 * brightness],
    [1, 0],
  ];
  const c = 0xfff2d8;
  for (let i = 0; i < rings.length - 1; i++) {
    const [r0, b0] = rings[i]!;
    const [r1, b1] = rings[i + 1]!;
    for (let k = 0; k < SEG; k++) {
      const a0 = (k / SEG) * Math.PI * 2;
      const a1 = ((k + 1) / SEG) * Math.PI * 2;
      const p = (r: number, a: number): THREE.Vector3 => v(Math.cos(a) * r, Math.sin(a) * r, 0);
      if (r0 === 0) g.tri(p(0, 0), p(r1, a0), p(r1, a1), c, [b0, b1, b1]);
      else g.quad(p(r0, a0), p(r0, a1), p(r1, a1), p(r1, a0), c, [b0, b0, b1, b1]);
    }
  }
  return g.build();
}

interface Plane {
  readonly spec: (typeof AIRCRAFT.planes)[number];
  readonly body: DynamicPart;
  readonly strobe: DynamicPart;
  readonly beacon: DynamicPart;
  readonly landing: DynamicPart;
}

export interface PlanePose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  /** Seconds since this crossing began, for the lights. */
  readonly t: number;
}

export class Aircraft {
  private readonly planes: Plane[] = [];
  private enabled = true;
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();

  constructor(layers: DynamicLayers) {
    for (const spec of AIRCRAFT.planes) {
      this.planes.push({
        spec,
        body: layers.glow.add(airframe()),
        strobe: layers.glow.add(strobes()),
        beacon: layers.glow.add(beacon()),
        landing: layers.water.add(glowDisc(spec.landingLight)),
      });
    }
  }

  get count(): number {
    return this.planes.length;
  }

  /** Off for reduced motion: the planes stay away. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /** Where plane `index` is at `time`, or null while it is out of the sky. */
  poseAt(index: number, time: number): PlanePose | null {
    const spec = this.planes[index]?.spec;
    if (!spec || !this.enabled) return null;
    const t = (((time - spec.start) % spec.period) + spec.period) % spec.period;
    if (t > spec.crossSeconds) return null;
    const f = t / spec.crossSeconds;
    const R = AIRCRAFT.reach;
    // World +x is west. An eastbound plane flies towards -x.
    const x = spec.eastbound ? R - 2 * R * f : -R + 2 * R * f;
    const y = spec.y[0] + (spec.y[1] - spec.y[0]) * f;
    return { x, y, z: spec.z, heading: spec.eastbound ? Math.PI : 0, t };
  }

  /** How many planes are in the sky at `time`, for the dev tools. */
  inSky(time: number): number {
    return this.planes.filter((_, i) => this.poseAt(i, time) !== null).length;
  }

  update(time: number, camera: THREE.Camera): void {
    const S = AIRCRAFT.strobe;
    const B = AIRCRAFT.beacon;
    this.planes.forEach((plane, i) => {
      const pose = this.poseAt(i, time);
      if (!pose) {
        plane.body.hide();
        plane.strobe.hide();
        plane.beacon.hide();
        plane.landing.hide();
        return;
      }
      const k = plane.spec.scale;
      // A climbing plane is nose up a little, a descending one nose down.
      const pitch = Math.atan2(plane.spec.y[1] - plane.spec.y[0], 2 * AIRCRAFT.reach) * 4;
      this.m.makeRotationY(pose.heading).multiply(this.s.makeRotationZ(pitch)).scale(this.p.set(k, k, k)).setPosition(pose.x, pose.y, pose.z);
      plane.body.set(this.m);
      // Strobes: two quick white flashes, then dark. Each plane on its own rhythm.
      const st = (pose.t + i * 0.37) % S.period;
      const flash = st < S.flash || (st > S.second && st < S.second + S.flash);
      if (flash) plane.strobe.set(this.m);
      else plane.strobe.hide();
      const bt = (pose.t + i * 0.61) % B.period;
      if (bt < B.flash) plane.beacon.set(this.m);
      else plane.beacon.hide();
      // The landing-light glow ahead of the nose, always facing the camera.
      this.p.set(3.4 * k, 0.12, 0).applyMatrix4(this.s.makeRotationY(pose.heading)).add(new THREE.Vector3(pose.x, pose.y, pose.z));
      camera.getWorldQuaternion(this.q);
      const r = 2.2 * k;
      plane.landing.set(this.s.compose(this.p, this.q, new THREE.Vector3(r, r, r)));
    });
  }
}
