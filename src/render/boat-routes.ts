import * as THREE from "three";
import type { BoatPose, BoatRoute } from "./ferry-route";
import { toWorld, type MapPoint } from "./map";

/** A smooth curve through waypoints given in map pixels, with an arc-length table so speed can be even. */
class PathCurve {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  private readonly table: number[] = [];

  constructor(px: readonly MapPoint[], closed: boolean) {
    const points = px.map(([mx, my]) => {
      const w = toWorld(mx, my);
      return new THREE.Vector3(w.x, 0, w.z);
    });
    this.curve = new THREE.CatmullRomCurve3(points, closed, "centripetal");
    const samples = 600;
    let total = 0;
    let prev = this.curve.getPoint(0);
    this.table.push(0);
    for (let i = 1; i <= samples; i++) {
      const p = this.curve.getPoint(i / samples);
      total += p.distanceTo(prev);
      this.table.push(total);
      prev = p;
    }
    this.length = total;
  }

  /** Point and heading at a share (0 to 1) of the length. */
  at(share: number): { x: number; z: number; heading: number } {
    const target = Math.min(1, Math.max(0, share)) * this.length;
    const t = this.table;
    let lo = 0;
    let hi = t.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid]! <= target) lo = mid;
      else hi = mid;
    }
    const u = (lo + (target - t[lo]!) / Math.max(1e-9, t[hi]! - t[lo]!)) / (t.length - 1);
    const p = this.curve.getPoint(Math.min(1, u));
    const d = this.curve.getTangent(Math.min(1, u));
    return { x: p.x, z: p.z, heading: Math.atan2(-d.z, d.x) };
  }
}

/**
 * A boat cruising round a closed loop at an even, slow speed: the junk, the launches. It always sails forwards,
 * so it turns gently round each end of the loop.
 */
export class LoopRoute implements BoatRoute {
  private readonly path: PathCurve;
  constructor(
    waypoints: readonly MapPoint[],
    readonly period: number,
    /** Seconds into the loop at time 0. */
    private readonly offset = 0,
    /** +1 round the waypoints in order, -1 the other way. */
    private readonly sense: 1 | -1 = 1,
  ) {
    this.path = new PathCurve(waypoints, true);
  }

  get length(): number {
    return this.path.length;
  }

  poseAt(time: number): BoatPose {
    const P = this.period;
    let share = ((((time + this.offset) % P) + P) % P) / P;
    if (this.sense < 0) share = 1 - share;
    const p = this.path.at(share);
    return { x: p.x, z: p.z, heading: this.sense < 0 ? p.heading + Math.PI : p.heading, speed: 1, direction: 1, visible: true };
  }
}

/**
 * A ship passing through the harbour: in at one end, along the fairway and out at the other, then out of the
 * scene for the rest of the period. It starts and ends past the end of the scenery, so it never pops in or out
 * where it can be seen.
 */
export class PassRoute implements BoatRoute {
  private readonly path: PathCurve;
  constructor(
    waypoints: readonly MapPoint[],
    readonly period: number,
    /** Seconds it takes to sail the whole path. */
    readonly travelSeconds: number,
    private readonly offset = 0,
    /** It is shown only while this far or less from the middle of the scene along x. */
    private readonly visibleX = 385,
  ) {
    this.path = new PathCurve(waypoints, false);
  }

  get length(): number {
    return this.path.length;
  }

  get speedUnitsPerSecond(): number {
    return this.path.length / this.travelSeconds;
  }

  poseAt(time: number): BoatPose {
    const P = this.period;
    const t = (((time + this.offset) % P) + P) % P;
    const share = Math.min(1, t / this.travelSeconds);
    const p = this.path.at(share);
    const sailing = t < this.travelSeconds;
    return {
      x: p.x,
      z: p.z,
      heading: p.heading,
      speed: sailing ? 1 : 0,
      direction: sailing ? 1 : 0,
      visible: sailing && Math.abs(p.x) < this.visibleX,
    };
  }
}

/** A route that starts `offset` seconds into another one's timetable. */
export class ShiftedRoute implements BoatRoute {
  constructor(
    private readonly route: BoatRoute,
    private readonly offset: number,
  ) {}
  get period(): number {
    return this.route.period;
  }
  poseAt(time: number): BoatPose {
    return this.route.poseAt(time + this.offset);
  }
}
