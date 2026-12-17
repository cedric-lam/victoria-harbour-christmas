import { COLORS, PLACEMENT, SIZES, SYMPHONY_COLORS, WORLD } from "./config";
import { addFacadeWindows, boxFaces, randomStyle, type Face, type WindowLight } from "./facade";
import { gableGeometry, prim, Shape, type VertexBatch } from "./geometry";
import type { Builder, BuildingKind, BuildingRecord } from "./building-kit";
import { bankOfChina, centralPlaza, observationWheel, oneIfc, twoIfc } from "./landmarks";
import { lightOutline } from "./outline";
import type { Rng } from "./rng";

export type { BuildingKind, BuildingRecord } from "./building-kit";

export interface Skyline {
  readonly body: Shape;
  readonly records: BuildingRecord[];
  /** Lit windows on the harbour side, for the reflections in the water. */
  readonly windowLights: WindowLight[];
}

interface Row {
  readonly z: number;
  readonly depth: readonly [number, number];
  readonly width: readonly [number, number];
  readonly gap: readonly [number, number];
  /** Weight of each height class in this row. */
  readonly mix: readonly { readonly value: BuildingKind; readonly weight: number }[];
  /** Half the length of the row along x. */
  readonly reach: number;
}

const ROWS: readonly Row[] = [
  {
    z: -196,
    depth: [7, 10],
    width: [6, 11],
    gap: [0.4, 2],
    mix: [
      { value: "low", weight: 40 },
      { value: "mid", weight: 52 },
      { value: "high", weight: 8 },
    ],
    reach: 330,
  },
  {
    z: -211,
    depth: [8, 12],
    width: [7, 12],
    gap: [0.3, 3],
    mix: [
      { value: "mid", weight: 30 },
      { value: "high", weight: 32 },
      { value: "tower", weight: 38 },
    ],
    reach: 250,
  },
  {
    z: -228,
    depth: [9, 12],
    width: [7, 13],
    gap: [0.5, 4],
    mix: [
      { value: "mid", weight: 22 },
      { value: "high", weight: 38 },
      { value: "tower", weight: 40 },
    ],
    reach: 170,
  },
];

function heightFor(kind: BuildingKind, x: number, rng: Rng): number {
  // Buildings are taller towards the middle of the skyline and fall away towards both ends.
  const envelope = Math.exp(-Math.pow((x + 10) / 150, 2));
  const scale = 0.55 + 0.45 * envelope;
  switch (kind) {
    case "low":
      return rng.range(SIZES.lowRise.min, SIZES.lowRise.max);
    case "mid":
      return rng.range(SIZES.midRise.min, SIZES.midRise.max);
    case "high":
      return rng.range(SIZES.midRise.max + 0.5, SIZES.skylineTowerMin - 1) * Math.max(scale, 0.8);
    case "tower":
      return rng.range(SIZES.skylineTowerMin, 42) * scale;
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

function lightWindows(b: Builder, faces: Face[], overrides = {}): void {
  const style = randomStyle(b.rng, overrides);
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
  const style = randomStyle(b.rng);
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
  const style = randomStyle(b.rng);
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
  b.records.push({ kind: classify(h), name: `${style} ${kind}`, x, z, halfWidth: w / 2, height: top });
  return style;
}

// --- The Island skyline --------------------------------------------------------------------

/**
 * Where the landmarks stand, left to right as seen from Tsim Sha Tsui. `reserve` is half the width of
 * ground each one needs, so ordinary buildings keep clear. They stand in the middle row, which is why
 * the row in front of them stays low.
 */
const LANDMARK_Z = -213;
const LANDMARKS: readonly {
  readonly x: number;
  readonly reserve: number;
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
}[] = [
  { x: -78, reserve: 10, build: oneIfc },
  { x: -56, reserve: 12, build: twoIfc },
  { x: 8, reserve: 9, build: bankOfChina },
  { x: 40, reserve: 9, build: centralPlaza },
];

/** Ordinary buildings that get a coloured outline, as at Christmas. Picked by a chance per tall building. */
function maybeOutline(b: Builder, x: number, z: number, w: number, d: number, h: number): void {
  if (h < 17 || !b.rng.chance(0.2)) return;
  const color = b.rng.pick(SYMPHONY_COLORS);
  lightOutline(b.glow, x, z, 0.8, h + 0.4, w / 2, d / 2, color, b.rng.chance(0.5) ? [0.5] : [], 0.3);
}

export function buildSkyline(glow: VertexBatch, rng: Rng): Skyline {
  const body = new Shape();
  const b: Builder = { body, glow, rng, records: [], windowLights: [] };

  for (const landmark of LANDMARKS) b.records.push(landmark.build(b, landmark.x, LANDMARK_Z));
  b.records.push(observationWheel(b));

  ROWS.forEach((row, index) => {
    let x = -row.reach;
    while (x < row.reach) {
      const w = rng.range(row.width[0], row.width[1]);
      const d = rng.range(row.depth[0], row.depth[1]);
      const cx = x + w / 2;
      x += w + rng.range(row.gap[0], row.gap[1]);

      // Landmarks stand in the middle row, so that row must leave their footprint free.
      if (index === 1 && LANDMARKS.some((l) => Math.abs(cx - l.x) < l.reserve + w / 2)) continue;
      // The Observation Wheel stands in front of the front row.
      const wheel = PLACEMENT.wheel;
      if (index === 0 && Math.abs(cx - wheel.x) < 11 + w / 2) continue;

      let kind = rng.weighted(row.mix);
      // The front row stays low near the landmarks so they stay visible.
      if (index === 0 && LANDMARKS.some((l) => Math.abs(cx - l.x) < 16) && kind !== "low") kind = "mid";
      // Far from the middle there are fewer towers.
      if (Math.abs(cx) > 200 && kind === "tower") kind = "high";
      if (Math.abs(cx) > 270 && kind === "high") kind = "mid";
      const h = heightFor(kind, cx, rng);
      const jitterZ = rng.range(-1.5, 1.5);
      const style = addGeneric(b, cx, row.z + jitterZ, w, d, kind, h);
      // Only plain blocks are outlined: the outline follows the whole footprint, which suits a box and nothing else.
      if (style === "slab") maybeOutline(b, cx, row.z + jitterZ, w, d, h);
    }
  });

  return { body, records: b.records, windowLights: b.windowLights };
}

// --- The far shore itself ------------------------------------------------------------------

export interface FarShoreLight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
}

/** Ground behind the skyline, the quay wall at the water's edge, and a string of waterfront lamps. */
export function buildFarShore(glow: VertexBatch, rng: Rng): { ground: Shape; lights: FarShoreLight[] } {
  const ground = new Shape();
  const depth = 150;
  const top = WORLD.groundY;
  ground.add(prim.box(WORLD.halfWidth * 2, 4, depth), COLORS.land, {
    x: 0,
    y: top - 2 - 0.02,
    z: WORLD.farShoreZ - depth / 2,
  });
  // The quay edge: a thin lighter band that draws the shoreline.
  ground.add(prim.box(WORLD.halfWidth * 2, 0.2, 1.4), COLORS.quay, {
    x: 0,
    y: top + 0.01,
    z: WORLD.farShoreZ - 0.7,
  });
  ground.add(prim.box(WORLD.halfWidth * 2, 2.4, 0.3), COLORS.quay, {
    x: 0,
    y: top - 1.2,
    z: WORLD.farShoreZ + 0.05,
  });

  const lights: FarShoreLight[] = [];
  const z = WORLD.farShoreZ - 2.6;
  for (let x = -300; x <= 300; x += rng.range(4.5, 7)) {
    const color = rng.chance(0.82) ? 0xf2c46a : rng.chance(0.5) ? 0xe2584a : 0x5fd39a;
    const y = top + 1.4;
    glow.diamond(x, y, z, 0.28, color, 0.9);
    lights.push({ x, y, z, color });
  }
  return { ground, lights };
}
