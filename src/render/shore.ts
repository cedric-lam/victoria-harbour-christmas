import { PLACEMENT, WORLD } from "./config";
import {
  ISLAND_COAST,
  KOWLOON_COAST,
  LANDMARK_PX,
  toWorld,
  type MapPoint,
} from "./map";

export interface Point2 {
  readonly x: number;
  readonly z: number;
}

/**
 * One shoreline: a polyline of traced corners, z as a function of x, with the water on one side. Everything
 * that stands on or follows a shore (land, quay, paving, railing, lamps, buildings, hills) asks the shoreline
 * where it is and which way it faces, so nothing is placed with a hard-coded line.
 */
export class Shoreline {
  /** The traced corners in world coordinates, in order of ascending x. */
  readonly corners: readonly Point2[];

  /**
   * @param map     the traced coastline, in map pixels
   * @param waterAt +1 when the water lies on the +z side of the shore (the Island, seen from the camera),
   *                -1 when it lies on the -z side (Kowloon)
   */
  constructor(
    map: readonly MapPoint[],
    private readonly waterAt: 1 | -1,
  ) {
    // The map's x runs east; the world's x runs west. Reverse the list so x ascends.
    this.corners = map
      .map(([mx, my]) => toWorld(mx, my))
      .sort((a, b) => a.x - b.x)
      .map((p) => ({ x: p.x, z: p.z }));
  }

  /** Index of the corner at or just left of x. */
  private segment(x: number): number {
    const c = this.corners;
    if (x <= c[0]!.x) return 0;
    if (x >= c[c.length - 1]!.x) return c.length - 2;
    let lo = 0;
    let hi = c.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (c[mid]!.x <= x) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** z of the water's edge at x. Beyond the ends of the trace it carries on level. */
  zAt(x: number): number {
    const c = this.corners;
    if (x <= c[0]!.x) return c[0]!.z;
    if (x >= c[c.length - 1]!.x) return c[c.length - 1]!.z;
    const i = this.segment(x);
    const a = c[i]!;
    const b = c[i + 1]!;
    return a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x);
  }

  /** dz/dx of the edge at x. At a corner this is the slope of the edge to its right. */
  slopeAt(x: number): number {
    const c = this.corners;
    if (x < c[0]!.x || x > c[c.length - 1]!.x) return 0;
    const i = this.segment(x);
    const a = c[i]!;
    const b = c[i + 1]!;
    return (b.z - a.z) / (b.x - a.x);
  }

  /** Unit normal of one edge, pointing from the land into the water. */
  private edgeNormal(i: number): Point2 {
    const a = this.corners[i]!;
    const b = this.corners[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    // The edge points along (dx, dz). Its normals are (-dz, dx) and (dz, -dx). Take the one on the water side.
    const n = { x: -dz / length, z: dx / length };
    return n.z * this.waterAt >= 0 ? n : { x: -n.x, z: -n.z };
  }

  /** Unit vector at x that points from the land into the water. At a corner it is the average of the two edges. */
  waterNormal(x: number): Point2 {
    const c = this.corners;
    const i = this.segment(x);
    const atCorner = (j: number): boolean => Math.abs(x - c[j]!.x) < 1e-6;
    if (i + 1 < c.length - 1 && atCorner(i + 1)) return this.cornerNormal(i + 1);
    if (atCorner(i) && i > 0) return this.cornerNormal(i);
    return this.edgeNormal(i);
  }

  private cornerNormal(j: number): Point2 {
    const before = this.edgeNormal(j - 1);
    const after = this.edgeNormal(j);
    const sx = before.x + after.x;
    const sz = before.z + after.z;
    const length = Math.hypot(sx, sz) || 1;
    return { x: sx / length, z: sz / length };
  }

  /**
   * The point `inland` units back from the water's edge, measured along the normal. At a corner the offset is
   * mitred (lengthened so the offset line stays parallel to both edges), so paving and railing wrap a sharp
   * corner without a gap or a fold. A negative value is out over the water.
   */
  pointInland(x: number, inland: number): Point2 {
    const n = this.waterNormal(x);
    const i = this.segment(x);
    const edge = this.edgeNormal(i);
    // Mitre: divide by the cosine of the half angle between the averaged normal and the edge's own normal.
    const cos = Math.max(0.45, n.x * edge.x + n.z * edge.z);
    const d = inland / cos;
    return { x: x - n.x * d, z: this.zAt(x) - n.z * d };
  }

  /** The turn about the y axis that makes local +z point at the water. Use it to face a building to the harbour. */
  headingAt(x: number): number {
    // Heading follows the edge, not the corner, so a building stands square to the edge it is on.
    const n = this.edgeNormal(this.segment(x));
    return Math.atan2(n.x, n.z);
  }

  /**
   * The heading averaged over the shore within `radius` units of x. Buildings use it, so a row turns gently round
   * a corner of the trace instead of every building flipping to the angle of its own edge.
   */
  smoothHeadingAt(x: number, radius = 11): number {
    let sx = 0;
    let sz = 0;
    for (let i = -3; i <= 3; i++) {
      const n = this.edgeNormal(this.segment(x + (i / 3) * radius));
      sx += n.x;
      sz += n.z;
    }
    return Math.atan2(sx, sz);
  }

  /** The x reached after walking `distance` along the shoreline from x. Spaces buildings evenly along a slope. */
  advance(x: number, distance: number): number {
    return x + distance / Math.hypot(1, this.slopeAt(x));
  }

  /** Shortest distance from (x, z) to the traced shoreline. */
  distanceTo(x: number, z: number): number {
    let best = Infinity;
    const c = this.corners;
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i]!;
      const b = c[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
    }
    return best;
  }

  /** The x of every corner. */
  get breaks(): number[] {
    return this.corners.map((c) => c.x);
  }
}

/** The Hong Kong Island shore: Kennedy Town, Sheung Wan, Central, Wan Chai, Causeway Bay, North Point. */
export const ISLAND_SHORE = new Shoreline(ISLAND_COAST, 1);
/** The Kowloon shore: West Kowloon, the Tsim Sha Tsui peninsula, Hung Hom, the Kai Tak runway. */
export const KOWLOON_SHORE = new Shoreline(KOWLOON_COAST, -1);

/** z halfway between the two shores at x. */
export function harbourMidZ(x: number): number {
  return (ISLAND_SHORE.zAt(x) + KOWLOON_SHORE.zAt(x)) / 2;
}

/** How far apart the shores are at x, measured along z. */
export function harbourWidth(x: number): number {
  return KOWLOON_SHORE.zAt(x) - ISLAND_SHORE.zAt(x);
}

export interface Place extends Point2 {
  /** Turn about the y axis. For buildings and props on a shore it faces the water. */
  readonly heading: number;
}

function placeFromMap(point: MapPoint, shore: Shoreline): Place {
  const p = toWorld(point[0], point[1]);
  return { x: p.x, z: p.z, heading: shore.headingAt(p.x) };
}

/** Where the main props stand, worked out from their positions on the map. */
export const PLACES = {
  tree: placeFromMap(LANDMARK_PX.tree, KOWLOON_SHORE),
  clockTower: placeFromMap(LANDMARK_PX.clockTower, KOWLOON_SHORE),
  wheel: placeFromMap(LANDMARK_PX.observationWheel, ISLAND_SHORE),
  /** In the middle of the harbour on the route between Tsim Sha Tsui and Central. */
  ferry: {
    ...toWorld(LANDMARK_PX.ferryMid[0], LANDMARK_PX.ferryMid[1]),
    // Along the route, which runs from the Kowloon pier to Central: south-west on the map.
    heading: PLACEMENT.ferry.heading,
  },
} as const;

/** x of Victoria Peak in the world. The hills are built so their highest point is here. */
export const PEAK_X = toWorld(LANDMARK_PX.victoriaPeak[0], LANDMARK_PX.victoriaPeak[1]).x;

/** x values along the whole scene, for building strips that follow a shore. Includes every corner, so the polygon is exact. */
export function shoreSamples(shores: readonly Shoreline[], step = 8): number[] {
  const corners: number[] = [];
  for (const shore of shores) {
    for (const x of shore.breaks) {
      if (x > -WORLD.halfWidth && x < WORLD.halfWidth) corners.push(Math.round(x * 1000) / 1000);
    }
  }
  const set = new Set<number>(corners);
  // Regular samples that fall right beside a corner would make slivers, so leave them out.
  for (let x = -WORLD.halfWidth; x <= WORLD.halfWidth + 0.001; x += step) {
    if (corners.every((c) => Math.abs(c - x) > step * 0.38)) set.add(Math.round(x * 1000) / 1000);
  }
  return [...set].sort((a, b) => a - b);
}

