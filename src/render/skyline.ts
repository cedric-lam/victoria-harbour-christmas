import * as THREE from "three";
import { COLORS, OUTLINE_COLORS, PLACEMENT, SIZES, WORLD } from "./config";
import {
  addFacadeWindows,
  boxFaces,
  randomStyle,
  type Face,
  type WindowLight,
  type WindowStyle,
} from "./facade";
import { gableGeometry, placementAt, prim, Shape, stripGeometry, type VertexBatch } from "./geometry";
import type { Builder, BuildingKind, BuildingRecord } from "./building-kit";
import { bankOfChina, centralPlaza, observationWheel, oneIfc, twoIfc } from "./landmarks";
import { lightOutline } from "./outline";
import type { Rng } from "./rng";
import { ISLAND_SHORE, KOWLOON_SHORE, PLACES, shoreSamples, type Shoreline } from "./shore";

export type { BuildingKind, BuildingRecord } from "./building-kit";

export interface Skyline {
  readonly body: Shape;
  readonly records: BuildingRecord[];
  /** Lit windows on the harbour side, for the reflections in the water. */
  readonly windowLights: WindowLight[];
}

interface Row {
  /** How far back from the water's edge the row stands, along the shore's normal. */
  readonly inland: number;
  readonly depth: readonly [number, number];
  readonly width: readonly [number, number];
  readonly gap: readonly [number, number];
  /** Weight of each height class in this row. */
  readonly mix: readonly { readonly value: BuildingKind; readonly weight: number }[];
  /** Half the length of the row along x. */
  readonly reach: number;
}

/**
 * Five rows of ordinary buildings, 9 units apart, each following the curve of the shore. They are packed close, the way Hong Kong is, and the
 * rows further back are taller, so the whole mass climbs towards the hills like it does in the photo.
 */
const ROWS: readonly Row[] = [
  {
    inland: 10,
    depth: [6, 8.5],
    width: [6, 10],
    gap: [0.3, 1.4],
    mix: [
      { value: "low", weight: 35 },
      { value: "mid", weight: 50 },
      { value: "high", weight: 15 },
    ],
    reach: 330,
  },
  {
    inland: 19,
    depth: [6, 8.5],
    width: [6, 10],
    gap: [0.3, 1.4],
    mix: [
      { value: "mid", weight: 35 },
      { value: "high", weight: 40 },
      { value: "tower", weight: 25 },
    ],
    reach: 300,
  },
  {
    inland: 28,
    depth: [6.5, 9],
    width: [6.5, 10.5],
    gap: [0.3, 1.6],
    mix: [
      { value: "mid", weight: 22 },
      { value: "high", weight: 33 },
      { value: "tower", weight: 45 },
    ],
    reach: 270,
  },
  {
    inland: 37,
    depth: [6.5, 9],
    width: [7, 11],
    gap: [0.3, 1.8],
    mix: [
      { value: "high", weight: 30 },
      { value: "tower", weight: 70 },
    ],
    reach: 240,
  },
  {
    inland: 46,
    depth: [7, 9.5],
    width: [7, 12],
    gap: [0.4, 2.2],
    mix: [
      { value: "high", weight: 18 },
      { value: "tower", weight: 82 },
    ],
    reach: 210,
  },
];

/** Rows from this index back use coarser windows. */
const COARSE_FROM_ROW = 3;

function heightFor(kind: BuildingKind, x: number, rng: Rng): number {
  // Buildings are taller towards the middle of the skyline and fall away towards both ends.
  const envelope = Math.exp(-Math.pow((x - 20) / 160, 2));
  const scale = 0.55 + 0.45 * envelope;
  switch (kind) {
    case "low":
      return rng.range(SIZES.lowRise.min, SIZES.lowRise.max);
    case "mid":
      return rng.range(SIZES.midRise.min, SIZES.midRise.max);
    case "high":
      return rng.range(SIZES.midRise.max + 0.5, SIZES.skylineTowerMin - 1) * Math.max(scale, 0.8);
    case "tower":
      return rng.range(SIZES.skylineTowerMin + 4, 46) * scale;
    default:
      return 0;
  }
}

/** Classifies a finished height, so a tower scaled down at the edges is not counted as a tower. */
export function classify(height: number): BuildingKind {
  if (height >= SIZES.skylineTowerMin) return "tower";
  if (height > SIZES.midRise.max) return "high";
  if (height >= SIZES.midRise.min) return "mid";
  return "low";
}

function tone(rng: Rng): number {
  return rng.pick(COLORS.buildings);
}

/** A random window style, spaced out on the rows further back. */
function styleFor(b: Builder, overrides = {}): WindowStyle {
  const style = randomStyle(b.rng, overrides);
  return { ...style, pitchX: style.pitchX * b.pitchScale, pitchY: style.pitchY * b.pitchScale };
}

function lightWindows(b: Builder, faces: Face[], overrides = {}): void {
  const style = styleFor(b, overrides);
  for (const face of faces) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
}

/** A plain block with a roof cap, sometimes a plant room and a mast. */
function slab(b: Builder, x: number, z: number, w: number, d: number, h: number, withMast: boolean): number {
  const color = tone(b.rng);
  b.body.add(prim.box(w, h, d), color, { x, y: h / 2, z });
  b.body.add(prim.box(w + 0.3, 0.4, d + 0.3), COLORS.buildingTop, { x, y: h + 0.2, z });
  let top = h + 0.4;
  if (b.rng.chance(0.55)) {
    const pw = w * b.rng.range(0.3, 0.55);
    const pd = d * b.rng.range(0.3, 0.55);
    const ph = b.rng.range(0.8, 1.8);
    b.body.add(prim.box(pw, ph, pd), COLORS.roofMetal, {
      x: x + b.rng.range(-w * 0.15, w * 0.15),
      y: top + ph / 2,
      z: z + b.rng.range(-d * 0.15, d * 0.15),
    });
    top += ph;
  }
  if (withMast) {
    const mh = b.rng.range(2.5, 5);
    b.body.add(prim.cyl(0.07, 0.14, mh, 4), COLORS.metal, { x, y: top + mh / 2, z });
    if (h > 26) b.glow.gem(x, top + mh, z, 0.3, 0xe0463c);
    top += mh;
  }
  lightWindows(b, boxFaces(x, z, 0.8, h - 0.4, w / 2, d / 2));
  return top;
}

/** Two or three tiers, each narrower than the one below. */
function setback(b: Builder, x: number, z: number, w: number, d: number, h: number): number {
  const color = tone(b.rng);
  const tiers = h > 28 ? 3 : 2;
  const style = styleFor(b);
  let y = 0;
  let tw = w;
  let td = d;
  for (let i = 0; i < tiers; i++) {
    const last = i === tiers - 1;
    const th = last ? h - y : h * (i === 0 ? 0.6 : 0.22);
    b.body.add(prim.box(tw, th, td), color, { x, y: y + th / 2, z });
    b.body.add(prim.box(tw + 0.25, 0.35, td + 0.25), COLORS.buildingTop, { x, y: y + th + 0.17, z });
    for (const face of boxFaces(x, z, y + (i === 0 ? 0.8 : 0.3), y + th - 0.3, tw / 2, td / 2)) {
      addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
    }
    y += th;
    tw *= 0.72;
    td *= 0.72;
  }
  const mh = b.rng.range(2, 4.5);
  b.body.add(prim.cyl(0.06, 0.12, mh, 4), COLORS.metal, { x, y: y + 0.35 + mh / 2, z });
  if (h > 26) b.glow.gem(x, y + 0.35 + mh, z, 0.3, 0xe0463c);
  return y + 0.35 + mh;
}

/** A wide low podium with a slimmer tower standing on it, common in Hong Kong. */
function podium(b: Builder, x: number, z: number, w: number, d: number, h: number): number {
  const ph = Math.min(b.rng.range(4, 6.5), h * 0.4);
  const podiumColor = tone(b.rng);
  b.body.add(prim.box(w * 1.25, ph, d * 1.1), podiumColor, { x, y: ph / 2, z });
  b.body.add(prim.box(w * 1.25 + 0.3, 0.3, d * 1.1 + 0.3), COLORS.buildingTop, { x, y: ph + 0.15, z });
  const style = styleFor(b);
  for (const face of boxFaces(x, z, 0.8, ph - 0.3, (w * 1.25) / 2, (d * 1.1) / 2)) {
    addFacadeWindows(b.glow, face, { ...style, bands: true }, b.rng, b.windowLights);
  }
  const th = h - ph;
  const tw = w * 0.7;
  const td = d * 0.7;
  const color = tone(b.rng);
  b.body.add(prim.box(tw, th, td), color, { x, y: ph + th / 2, z });
  b.body.add(prim.box(tw + 0.25, 0.35, td + 0.25), COLORS.buildingTop, { x, y: h + 0.17, z });
  for (const face of boxFaces(x, z, ph + 0.4, h - 0.3, tw / 2, td / 2)) {
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  let top = h + 0.35;
  if (b.rng.chance(0.6)) {
    const mh = b.rng.range(2, 4);
    b.body.add(prim.cyl(0.06, 0.12, mh, 4), COLORS.metal, { x, y: top + mh / 2, z });
    if (h > 26) b.glow.gem(x, top + mh, z, 0.3, 0xe0463c);
    top += mh;
  }
  return top;
}

/** A block with a triangular gable roof. */
function gabled(b: Builder, x: number, z: number, w: number, d: number, h: number): number {
  const color = tone(b.rng);
  const roofH = Math.min(w, d) * 0.45;
  const bodyH = h - roofH;
  b.body.add(prim.box(w, bodyH, d), color, { x, y: bodyH / 2, z });
  b.body.add(gableGeometry(w + 0.4, roofH, d + 0.4), COLORS.roofMetal, { x, y: bodyH, z });
  lightWindows(b, boxFaces(x, z, 0.8, bodyH - 0.3, w / 2, d / 2));
  return h;
}

function pickStyle(kind: BuildingKind, rng: Rng): "slab" | "setback" | "podium" | "gabled" {
  switch (kind) {
    case "low":
      return rng.chance(0.3) ? "gabled" : "slab";
    case "mid":
      return rng.weighted([
        { value: "slab" as const, weight: 50 },
        { value: "setback" as const, weight: 20 },
        { value: "podium" as const, weight: 18 },
        { value: "gabled" as const, weight: 12 },
      ]);
    case "high":
      return rng.weighted([
        { value: "slab" as const, weight: 38 },
        { value: "setback" as const, weight: 32 },
        { value: "podium" as const, weight: 30 },
      ]);
    default:
      return rng.weighted([
        { value: "setback" as const, weight: 45 },
        { value: "slab" as const, weight: 30 },
        { value: "podium" as const, weight: 25 },
      ]);
  }
}

function addGeneric(
  b: Builder,
  x: number,
  z: number,
  w: number,
  d: number,
  kind: BuildingKind,
  h: number,
): "slab" | "setback" | "podium" | "gabled" {
  const style = pickStyle(kind, b.rng);
  let top: number;
  switch (style) {
    case "gabled":
      top = gabled(b, x, z, w, d, h);
      break;
    case "setback":
      top = setback(b, x, z, w, d, h);
      break;
    case "podium":
      top = podium(b, x, z, w, d, h);
      break;
    default:
      top = slab(b, x, z, w, d, h, kind === "tower" || kind === "high");
  }
  b.records.push({ kind: classify(h), name: `${style} ${kind}`, x: b.originX, z: b.originZ, halfWidth: w / 2, height: top });
  return style;
}

// --- The Island skyline --------------------------------------------------------------------

/**
 * Where the landmarks stand along the Island shore, from Tsim Sha Tsui looking south: east (Wan Chai) is on
 * the left of the view and west (Central) on the right. So, left to right: Central Plaza, Bank of China,
 * the Observation Wheel on the Central waterfront, Two IFC and One IFC. `reserve` is half the width of ground
 * each one needs, so ordinary buildings keep clear.
 */
const LANDMARK_INLAND = 28;
const LANDMARK_ROW = 2;
const LANDMARKS: readonly {
  readonly x: number;
  readonly reserve: number;
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
}[] = [
  { x: -66, reserve: 10, build: centralPlaza },
  { x: -28, reserve: 10, build: bankOfChina },
  { x: 50, reserve: 13, build: twoIfc },
  { x: 80, reserve: 8, build: oneIfc },
];

/** Stands the building at the shore position `x`, `inland` back from the water, facing the harbour. */
function placeOnShore(b: Builder, x: number, inland: number, shore: Shoreline = ISLAND_SHORE): void {
  const p = shore.pointInland(x, inland);
  const m = placementAt(p.x, p.z, shore.headingAt(x));
  b.body.placement = m;
  b.glow.placement = m;
  b.originX = p.x;
  b.originZ = p.z;
}

/** Some tall plain blocks get a coloured outline, as at Christmas. It is mirrored in the water. */
function accents(b: Builder, w: number, d: number, h: number): void {
  if (h < 17 || !b.rng.chance(0.16)) return;
  const color = b.rng.weighted(OUTLINE_COLORS);
  lightOutline(b.glow, 0, 0, 0.8, h + 0.4, w / 2, d / 2, color, b.rng.chance(0.5) ? [0.5] : [], 0.3);
  b.mirror({ x: 0, y: h * 0.7, z: d / 2, width: 0.9, color, strength: 0.9, always: true });
}

export function buildSkyline(glow: VertexBatch, rng: Rng): Skyline {
  const body = new Shape();
  const windowLights: WindowLight[] = [];
  const b: Builder = {
    body,
    glow,
    rng,
    records: [],
    windowLights,
    originX: 0,
    originZ: 0,
    pitchScale: 1,
    mirror(light) {
      const p = new THREE.Vector3(light.x, light.y, light.z);
      if (glow.placement) p.applyMatrix4(glow.placement);
      windowLights.push({ ...light, x: p.x, y: p.y, z: p.z });
    },
  };

  for (const landmark of LANDMARKS) {
    placeOnShore(b, landmark.x, LANDMARK_INLAND);
    const record = landmark.build(b, 0, 0);
    b.records.push({ ...record, x: b.originX, z: b.originZ });
  }
  placeOnShore(b, PLACEMENT.wheel.x, PLACEMENT.wheel.inland);
  const wheel = observationWheel(b);
  b.records.push({ ...wheel, x: b.originX, z: b.originZ });

  ROWS.forEach((row, index) => {
    b.pitchScale = index >= COARSE_FROM_ROW ? 1.75 : 1;
    // Walk along the shore, not along x, so buildings are spaced evenly even where the shore is steep.
    let x = -row.reach;
    while (x < row.reach) {
      const w = rng.range(row.width[0], row.width[1]);
      const d = rng.range(row.depth[0], row.depth[1]);
      const cx = ISLAND_SHORE.advance(x, w / 2);
      x = ISLAND_SHORE.advance(x, w + rng.range(row.gap[0], row.gap[1]));

      // Landmarks stand in their own row, so that row must leave their footprint free.
      if (index === LANDMARK_ROW && LANDMARKS.some((l) => Math.abs(cx - l.x) < l.reserve + w / 2)) continue;
      // The Observation Wheel stands in front of the front row.
      if (index === 0 && Math.abs(cx - PLACEMENT.wheel.x) < 12 + w / 2) continue;

      let kind = rng.weighted(row.mix);
      // The rows in front of the landmarks stay low near them, so the landmarks stay visible.
      if (index < LANDMARK_ROW && LANDMARKS.some((l) => Math.abs(cx - l.x) < 15)) kind = "low";
      // Far from the middle there are fewer towers.
      if (Math.abs(cx - 20) > 210 && kind === "tower") kind = "high";
      if (Math.abs(cx - 20) > 280 && kind === "high") kind = "mid";
      const h = heightFor(kind, cx, rng);
      placeOnShore(b, cx, row.inland + rng.range(-0.8, 0.8));
      const style = addGeneric(b, 0, 0, w, d, kind, h);
      // Only plain blocks take outlines: the outline follows the whole footprint, which suits a box and nothing else.
      if (style === "slab") accents(b, w, d, h);
    }
  });

  buildKowloonFront(b);

  body.placement = null;
  glow.placement = null;
  return { body, records: b.records, windowLights };
}

/**
 * Low and mid-rise buildings along both flanks of the Kowloon peninsula, behind the promenade. The tip is left
 * open for the plaza, the clock tower and the tree. They are not mirrored in the water (the camera is on their
 * side, so their reflections fall on land) and they are not counted in the Island's proportions.
 */
function buildKowloonFront(b: Builder): void {
  const lights = b.windowLights.length;
  const records = b.records.length;
  b.pitchScale = 1.75;
  for (const inland of [38]) {
    let x = -300;
    while (x < 300) {
      const w = b.rng.range(6, 10);
      const d = b.rng.range(6, 8.5);
      const cx = KOWLOON_SHORE.advance(x, w / 2);
      x = KOWLOON_SHORE.advance(x, w + b.rng.range(0.4, 1.6));
      if (Math.abs(cx - PLACES.tree.x + 12) < 72) continue;
      const kind = b.rng.weighted([
        { value: "low" as const, weight: 40 },
        { value: "mid" as const, weight: 46 },
        { value: "high" as const, weight: 14 },
      ]);
      const h = kind === "high" ? b.rng.range(17, 24) : heightFor(kind, 0, b.rng);
      placeOnShore(b, cx, inland + b.rng.range(-0.8, 0.8), KOWLOON_SHORE);
      addGeneric(b, 0, 0, w, d, kind, h);
    }
  }
  b.windowLights.length = lights;
  b.records.length = records;
}

// --- The far shore itself ------------------------------------------------------------------

export interface FarShoreLight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
}

/**
 * Ground behind the skyline, the quay wall and kerb at the water's edge, and a string of waterfront lamps.
 * All of it follows the Island shore curve.
 */
export function buildFarShore(glow: VertexBatch, rng: Rng): { ground: Shape; lights: FarShoreLight[] } {
  const ground = new Shape();
  const up = new THREE.Vector3(0, 1, 0);
  const xs = shoreSamples();
  const edge = (inland: number, y: number): THREE.Vector3[] =>
    xs.map((x) => {
      const p = ISLAND_SHORE.pointInland(x, inland);
      return new THREE.Vector3(p.x, y, p.z);
    });

  // Land: from the water's edge back to well behind the hills.
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(100, WORLD.groundY), up), COLORS.land);
  // Quay wall facing the water, and a raised kerb along the top of it.
  const toWater = new THREE.Vector3(0, 0, 1);
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY - 2.4), toWater), COLORS.quay);
  ground.add(stripGeometry(edge(0, WORLD.groundY + 0.25), edge(1.1, WORLD.groundY + 0.25), up), COLORS.quay);
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY + 0.25), toWater), COLORS.quay);

  const lights: FarShoreLight[] = [];
  let x = -300;
  while (x <= 300) {
    const p = ISLAND_SHORE.pointInland(x, 2.6);
    const color = rng.weighted([
      { value: 0xffe6a8, weight: 80 },
      { value: 0xe0463c, weight: 10 },
      { value: 0x3fd36a, weight: 10 },
    ]);
    const y = WORLD.groundY + 1.4;
    glow.diamond(p.x, y, p.z, 0.28, color, 0.9);
    lights.push({ x: p.x, y, z: p.z, color });
    x = ISLAND_SHORE.advance(x, rng.range(4.5, 7));
  }
  return { ground, lights };
}
