import type { WindowLight } from "./facade";
import type { Shape, VertexBatch } from "./geometry";
import type { Rng } from "./rng";
import type { TwinkleBatch } from "./twinkle";
import type { FestiveBatch, MotifKind } from "./festive-lights";
import type * as THREE from "three";

/** Where the Symphony of Lights hangs its effects: every lit outline of a landmark, and its rooftop beams. */
export interface ShowAnchors {
  /** A closed loop of points on a landmark (its own coordinates; placed with it), drawn as a lit outline. */
  ring(points: readonly THREE.Vector3[], width: number): void;
  /** A rooftop from which beams sweep. `searchlight` beams are wide and white and sweep low across the harbour. */
  beam(point: THREE.Vector3, searchlight?: boolean): void;
}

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
  /** Lights that change by themselves. Christmas outlines on waterfront buildings go here. */
  readonly twinkle?: TwinkleBatch;
  /** The Symphony of Lights collects its outlines and beam origins here while the landmarks are built. */
  readonly show?: ShowAnchors;
  /** Share of the buildings being drawn now that get a Christmas outline (front rows by the water only). */
  outlineChance: number;
  /** Christmas bulbs on rooflines, corners and pictures in lights on the waterfront buildings. */
  readonly festive?: FestiveBatch;
  /**
   * A scrolling light-text band round a tower, between two rings of its outline (in the tower's own coordinates,
   * the same number of points each), from height `bottom` up. Two IFC and ICC have one.
   */
  marquee?(name: string, lo: readonly THREE.Vector3[], hi: readonly THREE.Vector3[], bottom: number, phase: number): void;
  /** Share of the buildings being drawn now that wear Christmas bulbs. */
  festiveChance: number;
  /** The pictures in lights put up so far, for the dev tools. */
  readonly festiveMotifs?: MotifKind[];
  /** Scales the spacing of windows. Rows further back use fewer, larger windows, which saves triangles where fog hides detail. */
  pitchScale: number;
}
