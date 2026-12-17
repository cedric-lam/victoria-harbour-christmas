import { PLACEMENT, SHORE, WORLD } from "./config";

export interface Point2 {
  readonly x: number;
  readonly z: number;
}

/**
 * One shoreline: z as a function of x, with the water on one side. Everything that stands on or follows
 * a shore (land, quay, paving, railing, lamps, buildings, hills) asks the shoreline where it is and which
 * way it faces, so nothing is placed with a hard-coded straight line.
 */
export class Shoreline {
  /**
   * @param zOf     z of the water's edge at x
   * @param waterAt +1 when the water lies on the +z side of the curve (the far shore, seen from the camera),
   *                -1 when it lies on the -z side (the near shore)
   */
  constructor(
    private readonly zOf: (x: number) => number,
    private readonly waterAt: 1 | -1,
  ) {}

  zAt(x: number): number {
    return this.zOf(x);
  }

  /** dz/dx, by central difference. */
  slopeAt(x: number): number {
    const h = 0.5;
    return (this.zOf(x + h) - this.zOf(x - h)) / (2 * h);
  }

  /** Unit vector at x that points from the land into the water. */
  waterNormal(x: number): Point2 {
    const s = this.slopeAt(x);
    const length = Math.hypot(s, 1);
    // The normal of the curve z = f(x) is (-f', 1) / length, pointing to +z. Flip it for the near shore.
    return { x: (-s * this.waterAt) / length, z: this.waterAt / length };
  }

  /** The point `inland` units back from the water's edge, measured along the normal. A negative value is out over the water. */
  pointInland(x: number, inland: number): Point2 {
    const n = this.waterNormal(x);
    return { x: x - n.x * inland, z: this.zAt(x) - n.z * inland };
  }

  /** The turn about the y axis that makes local +z point at the water. Use it to face a building to the harbour. */
  headingAt(x: number): number {
    const n = this.waterNormal(x);
    return Math.atan2(n.x, n.z);
  }

  /** The x reached after walking `distance` along the shoreline from x. Spaces buildings evenly along a slope. */
  advance(x: number, distance: number): number {
    return x + distance / Math.hypot(1, this.slopeAt(x));
  }
}

const gaussian = (x: number, centre: number, width: number): number => Math.exp(-Math.pow((x - centre) / width, 2));

const island = SHORE.island;
/** The Hong Kong Island shore: a long arc at an angle, bowing away at both ends, with two bulges of reclaimed land. */
export const ISLAND_SHORE = new Shoreline((x) => {
  const dx = x - island.centreX;
  let z = island.z - island.bow * dx * dx + island.skew * dx;
  for (const b of island.bulges) z += b.height * gaussian(x, b.x, b.width);
  return z;
}, 1);

const kowloon = SHORE.kowloon;
/** The Kowloon shore: a peninsula whose tip juts towards the Island, falling back on both sides. */
export const KOWLOON_SHORE = new Shoreline((x) => {
  const dx = x - kowloon.tipX;
  // East of the tip (smaller x, left of the default view) the shore falls back further than on the west side.
  const east = dx < 0;
  const reach = east ? kowloon.reachEast : kowloon.reachWest;
  const flare = east ? kowloon.flareEast : kowloon.flareWest;
  const beyond = Math.max(0, Math.abs(dx) - kowloon.flareFrom);
  return kowloon.tipZ + reach * (1 - gaussian(x, kowloon.tipX, kowloon.width)) + flare * beyond * beyond;
}, -1);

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

/** Where the main props stand, worked out from the shore curves. */
export const PLACES = {
  tree: placeOn(KOWLOON_SHORE, PLACEMENT.tree.x, PLACEMENT.tree.inland),
  clockTower: placeOn(KOWLOON_SHORE, PLACEMENT.clockTower.x, PLACEMENT.clockTower.inland),
  wheel: placeOn(ISLAND_SHORE, PLACEMENT.wheel.x, PLACEMENT.wheel.inland),
  /** In the middle of the harbour, pointing along it (along the average direction of the two shores). */
  ferry: {
    x: PLACEMENT.ferry.x,
    z: harbourMidZ(PLACEMENT.ferry.x),
    heading: -Math.atan((ISLAND_SHORE.slopeAt(PLACEMENT.ferry.x) + KOWLOON_SHORE.slopeAt(PLACEMENT.ferry.x)) / 2) + PLACEMENT.ferry.heading,
  },
} as const;

function placeOn(shore: Shoreline, x: number, inland: number): Place {
  const p = shore.pointInland(x, inland);
  return { x: p.x, z: p.z, heading: shore.headingAt(x) };
}

/** x values along the whole scene, for building strips that follow a shore. */
export function shoreSamples(step = 8): number[] {
  const xs: number[] = [];
  for (let x = -WORLD.halfWidth; x <= WORLD.halfWidth + 0.001; x += step) xs.push(x);
  return xs;
}
