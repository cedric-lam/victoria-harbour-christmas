import type { WindowLight } from "./facade";
import type { Shape, VertexBatch } from "./geometry";
import type { Rng } from "./rng";

/** "attraction" is something tall that is not a building, like the Observation Wheel. */
export type BuildingKind = "low" | "mid" | "high" | "tower" | "landmark" | "attraction";

/** What the proportion check needs to know about each building. Heights are measured from the geometry. */
export interface BuildingRecord {
  readonly kind: BuildingKind;
  /** Which shore it stands on. */
  readonly side?: "island" | "kowloon";
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  /** Height of the highest point, including roof structures, spires and masts. */
  readonly height: number;
}

/** What every building function draws into. */
export interface Builder {
  /** Lit by the scene lights: walls, roofs, masts. */
  readonly body: Shape;
  /** Glows: lit windows, light lines, aviation lights. */
  readonly glow: VertexBatch;
  readonly rng: Rng;
  readonly records: BuildingRecord[];
  /** Lit windows facing the harbour, which the water mirrors. These are in world coordinates. */
  readonly windowLights: WindowLight[];
  /** Adds a light to be mirrored in the water. Give it in the building's own coordinates: it is placed with the building. */
  mirror(light: WindowLight): void;
  /** Which shore the building being drawn is on. */
  side: "island" | "kowloon";
  /** Where the building being drawn stands in the world. Records use these, since the drawing itself is at the origin. */
  originX: number;
  originZ: number;
  /** Scales the spacing of windows. Rows further back use fewer, larger windows, which saves triangles where fog hides detail. */
  pitchScale: number;
}
