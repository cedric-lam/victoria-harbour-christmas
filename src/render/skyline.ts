import { COLORS, NEON_COLORS, PLACEMENT, SIZES, SYMPHONY_COLORS, WORLD } from "./config";
import {
  addFacadeWindows,
  boxFaces,
  randomStyle,
  type Face,
  type WindowLight,
  type WindowStyle,
} from "./facade";
import { gableGeometry, prim, Shape, type VertexBatch } from "./geometry";
import type { Builder, BuildingKind, BuildingRecord } from "./building-kit";
import { bankOfChina, centralPlaza, observationWheel, oneIfc, twoIfc } from "./landmarks";
import { lightOutline, litRect } from "./outline";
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

/**
 * Five rows of ordinary buildings, 9 units apart. They are packed close, the way Hong Kong is, and the
 * rows further back are taller, so the whole mass climbs towards the hills like it does in the photo.
 */
const ROWS: readonly Row[] = [
  {
    z: -100,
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
    z: -109,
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
    z: -118,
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
    z: -127,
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
    z: -136,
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
  b.records.push({ kind: classify(h), name: `${style} ${kind}`, x, z, halfWidth: w / 2, height: top });
  return style;
}

// --- The Island skyline --------------------------------------------------------------------

/**
 * Where the landmarks stand, left to right as seen from Tsim Sha Tsui. `reserve` is half the width of
 * ground each one needs, so ordinary buildings keep clear. They stand in the middle row, which is why
 * the row in front of them stays low.
 */
const LANDMARK_Z = -118;
const LANDMARK_ROW = 2;
const LANDMARKS: readonly {
  readonly x: number;
  readonly reserve: number;
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
}[] = [
  { x: -84, reserve: 8, build: oneIfc },
  { x: -54, reserve: 13, build: twoIfc },
  { x: -2, reserve: 10, build: bankOfChina },
  { x: 28, reserve: 10, build: centralPlaza },
];

/**
 * Ordinary buildings that get a coloured outline, as at Christmas, and a few that get a neon cap.
 * Both are mirrored in the water, so pink and gold glints lie under them.
 */
function accents(b: Builder, x: number, z: number, w: number, d: number, h: number): void {
  if (h >= 17 && b.rng.chance(0.2)) {
    const color = b.rng.pick(SYMPHONY_COLORS);
    lightOutline(b.glow, x, z, 0.8, h + 0.4, w / 2, d / 2, color, b.rng.chance(0.5) ? [0.5] : [], 0.3);
    b.windowLights.push({ x, y: h * 0.7, z: z + d / 2, width: 0.9, color, strength: 0.9, always: true });
    return;
  }
  if (h >= 24 && b.rng.chance(0.14)) {
    // A neon cap: a lit rim round the roof and a glowing roof panel. Pink, magenta or blue.
    const color = b.rng.pick(NEON_COLORS);
    const y = h + 0.5;
    litRect(b.glow, x, z, y, w / 2 + 0.15, d / 2 + 0.15, color, 0.5, 1);
    litRect(b.glow, x, z, y - 1.6, w / 2 + 0.05, d / 2 + 0.05, color, 0.4, 0.8);
    b.windowLights.push({ x, y: h, z: z + d / 2, width: w * 0.7, color, strength: 1.3, always: true });
  }
}

export function buildSkyline(glow: VertexBatch, rng: Rng): Skyline {
  const body = new Shape();
  const b: Builder = { body, glow, rng, records: [], windowLights: [], pitchScale: 1 };

  for (const landmark of LANDMARKS) b.records.push(landmark.build(b, landmark.x, LANDMARK_Z));
  b.records.push(observationWheel(b));

  ROWS.forEach((row, index) => {
    b.pitchScale = index >= COARSE_FROM_ROW ? 1.45 : 1;
    let x = -row.reach;
    while (x < row.reach) {
      const w = rng.range(row.width[0], row.width[1]);
      const d = rng.range(row.depth[0], row.depth[1]);
      const cx = x + w / 2;
      x += w + rng.range(row.gap[0], row.gap[1]);

      // Landmarks stand in their own row, so that row must leave their footprint free.
      if (index === LANDMARK_ROW && LANDMARKS.some((l) => Math.abs(cx - l.x) < l.reserve + w / 2)) continue;
      // The Observation Wheel stands in front of the front row.
      const wheel = PLACEMENT.wheel;
      if (index === 0 && Math.abs(cx - wheel.x) < 11 + w / 2) continue;

      let kind = rng.weighted(row.mix);
      // The rows in front of the landmarks stay lower near them, so the landmarks stay visible.
      if (index < LANDMARK_ROW && LANDMARKS.some((l) => Math.abs(cx - l.x) < 15)) kind = "low";
      // Far from the middle there are fewer towers.
      if (Math.abs(cx) > 200 && kind === "tower") kind = "high";
      if (Math.abs(cx) > 270 && kind === "high") kind = "mid";
      const h = heightFor(kind, cx, rng);
      const z = row.z + rng.range(-0.8, 0.8);
      const style = addGeneric(b, cx, z, w, d, kind, h);
      // Only plain blocks take accents: the outline follows the whole footprint, which suits a box and nothing else.
      if (style === "slab") accents(b, cx, z, w, d, h);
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
  // The ground ends under the hills. From a high camera a longer slab would show its far edge above the Peak.
  const depth = 108;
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
