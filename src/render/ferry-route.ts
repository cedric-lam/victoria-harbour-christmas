import * as THREE from "three";
import { FERRY, SIZES } from "./config";
import { LANDMARK_PX, toWorld } from "./map";
import { ISLAND_SHORE, KOWLOON_SHORE, type Shoreline } from "./shore";

/** Where a boat is at one moment of its timetable. */
export interface BoatPose {
  readonly x: number;
  readonly z: number;
  /** Turn of the hull about y: hull local +x points along this heading. */
  readonly heading: number;
  /** 0 when stopped, 1 at full speed. */
  readonly speed: number;
  /** +1 sailing towards local +x, -1 sailing backwards (double-ended ferries), 0 stopped. */
  readonly direction: 1 | -1 | 0;
  /** False while the boat is out of the scene (a ship that has sailed off the end of the harbour). */
  readonly visible: boolean;
}

/** A timetable: where the boat is at any time. Every route repeats after `period` seconds. */
export interface BoatRoute {
  readonly period: number;
  poseAt(time: number): BoatPose;
}

/** Where the ferry is at one moment of its timetable. */
export interface FerryPose {
  readonly x: number;
  readonly z: number;
  /** Turn of the hull about y. The hull never turns round: the same end always faces Kowloon. */
  readonly heading: number;
  /** 0 when berthed, 1 at full cruising speed. */
  readonly speed: number;
  /** +1 sailing from Tsim Sha Tsui to Central, -1 sailing back, 0 berthed. */
  readonly direction: 1 | -1 | 0;
  readonly phase: "berthed at Tsim Sha Tsui" | "to Central" | "berthed at Central" | "to Tsim Sha Tsui";
}

/**
 * The berth beside a pier: out from the quay along the shore's water normal, far enough that the near end of the
 * hull stops `FERRY.berthGap` short of the quay wall. The ferry berths end-on, like the real Star Ferry.
 */
function berth(shore: Shoreline, px: readonly [number, number], length: number, gap: number): { p: THREE.Vector2; n: THREE.Vector2 } {
  const w = toWorld(px[0], px[1]);
  const edge = new THREE.Vector2(w.x, shore.zAt(w.x));
  const n = shore.waterNormal(w.x);
  const normal = new THREE.Vector2(n.x, n.z).normalize();
  return { p: edge.addScaledVector(normal, length / 2 + gap), n: normal };
}

/** A double-ended ferry's timetable: which piers, how long it crosses and waits, and how much the route bows. */
export interface ShuttleOptions {
  readonly from: { readonly shore: Shoreline; readonly px: readonly [number, number] };
  readonly to: { readonly shore: Shoreline; readonly px: readonly [number, number] };
  readonly length: number;
  readonly berthGap: number;
  readonly crossingSeconds: number;
  readonly pauseSeconds: number;
  readonly rampShare: number;
  readonly arc: number;
  /** Which side of the straight line the route bows to: +1 or -1. */
  readonly bowSide?: 1 | -1;
}

/** The Star Ferry: Tsim Sha Tsui to Central, the timetable in `FERRY`. */
const STAR_FERRY: ShuttleOptions = {
  from: { shore: KOWLOON_SHORE, px: LANDMARK_PX.ferryPierTst },
  to: { shore: ISLAND_SHORE, px: LANDMARK_PX.ferryPierCentral },
  length: SIZES.ferryLength,
  berthGap: FERRY.berthGap,
  crossingSeconds: FERRY.crossingSeconds,
  pauseSeconds: FERRY.pauseSeconds,
  rampShare: FERRY.rampShare,
  arc: FERRY.arc,
};

/**
 * The Star Ferry's route: a cubic curve from the Tsim Sha Tsui berth to the Central berth. It leaves each pier
 * square to the quay and bows gently out of the straight line in the middle, so it reads as a crossing, not a
 * ruler line. Positions along it are by distance, so the speed is even where the timetable says it is.
 */
export class FerryRoute implements BoatRoute {
  readonly curve: THREE.CubicBezierCurve;
  readonly length: number;
  /** Seconds for a full round trip: two crossings and two stops. */
  readonly period: number;
  private readonly table: number[] = [];

  constructor(private readonly options: ShuttleOptions = STAR_FERRY) {
    const o = options;
    const tst = berth(o.from.shore, o.from.px, o.length, o.berthGap);
    const central = berth(o.to.shore, o.to.px, o.length, o.berthGap);
    const chord = central.p.clone().sub(tst.p);
    const span = chord.length();
    // The bow of the arc: for the Star Ferry, to the east of the straight line (left of the view), so it swings out past the tip.
    const side = new THREE.Vector2(chord.y, -chord.x).normalize().multiplyScalar(o.arc * span * 1.6 * (o.bowSide ?? 1));
    const reach = span * 0.3;
    this.curve = new THREE.CubicBezierCurve(
      tst.p,
      tst.p.clone().addScaledVector(tst.n, reach).add(side),
      central.p.clone().addScaledVector(central.n, reach).add(side),
      central.p,
    );
    // Arc length table, so a share of the distance can be turned into a curve parameter.
    const samples = 240;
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
    this.period = 2 * (o.crossingSeconds + o.pauseSeconds);
  }

  /** The curve parameter at a share of the route's length. */
  private paramAt(share: number): number {
    const target = Math.min(1, Math.max(0, share)) * this.length;
    const t = this.table;
    let lo = 0;
    let hi = t.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid]! <= target) lo = mid;
      else hi = mid;
    }
    const f = (target - t[lo]!) / Math.max(1e-9, t[hi]! - t[lo]!);
    return (lo + f) / (t.length - 1);
  }

  /** The heading that lines the hull up with the route at curve parameter u. Hull local +x points along the route. */
  headingAt(u: number): number {
    const tangent = this.curve.getTangent(Math.min(1, Math.max(0, u)));
    return Math.atan2(-tangent.y, tangent.x);
  }

  /** The ferry at `time` seconds into the timetable. */
  poseAt(time: number): FerryPose & BoatPose {
    const T = this.options.crossingSeconds;
    const P = this.options.pauseSeconds;
    const ramp = this.options.rampShare;
    const t = ((time % this.period) + this.period) % this.period;
    let share: number;
    let speed = 0;
    let direction: FerryPose["direction"] = 0;
    let phase: FerryPose["phase"];
    if (t < P) {
      share = 0;
      phase = "berthed at Tsim Sha Tsui";
    } else if (t < P + T) {
      const e = ease((t - P) / T, ramp);
      share = e.progress;
      speed = e.speed;
      direction = 1;
      phase = "to Central";
    } else if (t < 2 * P + T) {
      share = 1;
      phase = "berthed at Central";
    } else {
      const e = ease((t - 2 * P - T) / T, ramp);
      share = 1 - e.progress;
      speed = e.speed;
      direction = -1;
      phase = "to Tsim Sha Tsui";
    }
    const u = this.paramAt(share);
    const p = this.curve.getPoint(u);
    return { x: p.x, z: p.y, heading: this.headingAt(u), speed, direction, phase, visible: true };
  }
}

/**
 * Calm motion along one crossing: the speed rises in a smooth half-cosine over the first `ramp` of the time,
 * holds, and falls the same way at the end. Returns the share of the distance covered and the speed (0 to 1).
 */
export function ease(p: number, ramp: number): { progress: number; speed: number } {
  const r = Math.min(0.5, Math.max(1e-3, ramp));
  const x = Math.min(1, Math.max(0, p));
  const total = 1 - r;
  const up = (q: number): number => q / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * q) / r);
  let covered: number;
  let speed: number;
  if (x < r) {
    covered = up(x);
    speed = (1 - Math.cos((Math.PI * x) / r)) / 2;
  } else if (x <= 1 - r) {
    covered = r / 2 + (x - r);
    speed = 1;
  } else {
    covered = total - up(1 - x);
    speed = (1 - Math.cos((Math.PI * (1 - x)) / r)) / 2;
  }
  return { progress: covered / total, speed };
}

/** The outline of the hull at a pose, in world x, z: points round the waterline every unit or so. */
export function hullFootprint(pose: Pick<FerryPose, "x" | "z" | "heading">, length: number, beam: number): THREE.Vector2[] {
  const l = length / 2;
  const b = beam / 2;
  const taper = beam * 0.45;
  const corners: [number, number][] = [
    [-l, 0],
    [-l + taper, -b],
    [l - taper, -b],
    [l, 0],
    [l - taper, b],
    [-l + taper, b],
  ];
  const out: THREE.Vector2[] = [];
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const q = corners[(i + 1) % corners.length]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1])));
    for (let k = 0; k < steps; k++) {
      const lx = a[0] + ((q[0] - a[0]) * k) / steps;
      const lz = a[1] + ((q[1] - a[1]) * k) / steps;
      // rotation.y = heading turns local (x, z) to (x cos + z sin, -x sin + z cos).
      out.push(new THREE.Vector2(pose.x + lx * c + lz * s, pose.z - lx * s + lz * c));
    }
  }
  return out;
}

/** How far a world point is out in the harbour: the smaller of its distances past each shore. Negative is on land. */
export function waterClearance(x: number, z: number): number {
  const fromIsland = z - ISLAND_SHORE.zAt(x);
  const fromKowloon = KOWLOON_SHORE.zAt(x) - z;
  if (fromIsland <= 0 || fromKowloon <= 0) return Math.min(fromIsland, fromKowloon);
  return Math.min(ISLAND_SHORE.distanceTo(x, z), KOWLOON_SHORE.distanceTo(x, z));
}
