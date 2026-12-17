import * as THREE from "three";
import { COLORS, SIZES, WORLD } from "./config";
import { addFacadeWindows, boxFaces, randomStyle, type Face, type WindowLight } from "./facade";
import { gableGeometry, prim, Shape, type VertexBatch } from "./geometry";
import type { Rng } from "./rng";

export type BuildingKind = "low" | "mid" | "high" | "tower" | "landmark";

/** What the proportion check needs to know about each building. Heights are measured from the geometry. */
export interface BuildingRecord {
  readonly kind: BuildingKind;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  /** Height of the highest point, including roof structures, spires and masts. */
  readonly height: number;
}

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
    z: -71,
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
    z: -85,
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
    z: -100,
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

/** Landmarks stand in the second row so the front row of lower buildings does not hide them. */
const LANDMARK_Z = -83;

const SQRT2 = Math.SQRT2;

function heightFor(kind: BuildingKind, x: number, rng: Rng): number {
  // Buildings are taller towards the middle of the skyline and fall away towards both ends.
  const envelope = Math.exp(-Math.pow(x / 170, 2));
  const scale = 0.55 + 0.45 * envelope;
  switch (kind) {
    case "low":
      return rng.range(SIZES.lowRise.min, SIZES.lowRise.max);
    case "mid":
      return rng.range(SIZES.midRise.min, SIZES.midRise.max);
    case "high":
      return rng.range(SIZES.midRise.max + 0.5, SIZES.skylineTowerMin - 1) * Math.max(scale, 0.8);
    case "tower":
      return rng.range(SIZES.skylineTowerMin, 40) * scale;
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

interface Builder {
  readonly body: Shape;
  readonly glow: VertexBatch;
  readonly rng: Rng;
  readonly records: BuildingRecord[];
  readonly windowLights: WindowLight[];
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

function addGeneric(b: Builder, x: number, z: number, w: number, d: number, kind: BuildingKind, h: number): void {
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
}

// --- Landmarks -----------------------------------------------------------------------------

/** A tall tower that narrows as it rises, topped by a short crown and a spire. */
function taperedTower(b: Builder, x: number, z: number): BuildingRecord {
  const baseHalf = 5.4;
  const topHalf = 2.5;
  const podiumH = 5;
  const shaftTop = 34;
  b.body.add(prim.box(baseHalf * 2 + 4, podiumH, baseHalf * 2 + 2), COLORS.landmark, { x, y: podiumH / 2, z });
  b.body.add(prim.box(baseHalf * 2 + 4.3, 0.35, baseHalf * 2 + 2.3), COLORS.buildingTop, { x, y: podiumH + 0.17, z });
  b.body.add(prim.cyl(topHalf * SQRT2, baseHalf * SQRT2, shaftTop - podiumH, 4), COLORS.landmark, {
    x,
    y: podiumH + (shaftTop - podiumH) / 2,
    z,
    ry: Math.PI / 4,
  });
  // Crown: a narrow block, then a tapering cap and a spire.
  b.body.add(prim.box(topHalf * 2.1, 3.2, topHalf * 2.1), COLORS.buildingTop, { x, y: shaftTop + 1.6, z });
  b.body.add(prim.cone(topHalf * 0.95, 4.5, 4), COLORS.landmark, { x, y: shaftTop + 3.2 + 2.25, z, ry: Math.PI / 4 });
  const spireBase = shaftTop + 3.2 + 4.5;
  b.body.add(prim.cone(0.4, 8, 4), COLORS.metal, { x, y: spireBase + 4, z, ry: Math.PI / 4 });
  b.glow.gem(x, spireBase + 8, z, 0.4, 0xe0463c);

  const style = randomStyle(b.rng, { lit: 0.72, floorOn: 0.9, bands: false, tint: 0xf2c46a });
  for (const face of boxFaces(x, z, podiumH + 0.5, shaftTop - 0.3, baseHalf - 0.05, baseHalf - 0.05, topHalf - 0.05, topHalf - 0.05)) {
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  for (const face of boxFaces(x, z, 0.8, podiumH - 0.3, baseHalf + 2, baseHalf + 1)) {
    addFacadeWindows(b.glow, face, { ...style, bands: true }, b.rng, b.windowLights);
  }
  // A lit line up each corner of the crown makes the top read as a lantern.
  return {
    kind: "landmark",
    name: "Tapered tower",
    x,
    z,
    halfWidth: baseHalf + 2,
    height: spireBase + 8,
  };
}

/** A square tower under a steep four-sided pyramid roof with a mast, so it reads as a triangle. */
function triangularRoofTower(b: Builder, x: number, z: number): BuildingRecord {
  const half = 4.7;
  const shaftTop = 26;
  b.body.add(prim.box(half * 2, shaftTop, half * 2), COLORS.landmark, { x, y: shaftTop / 2, z });
  b.body.add(prim.box(half * 2 + 0.7, 0.6, half * 2 + 0.7), COLORS.buildingTop, { x, y: shaftTop + 0.3, z });
  const roofH = 11;
  b.body.add(prim.cone(half * SQRT2 * 1.02, roofH, 4), COLORS.roofMetal, {
    x,
    y: shaftTop + 0.6 + roofH / 2,
    z,
    ry: Math.PI / 4,
  });
  const mastBase = shaftTop + 0.6 + roofH;
  b.body.add(prim.cyl(0.08, 0.2, 6, 4), COLORS.metal, { x, y: mastBase + 3, z });
  b.glow.gem(x, mastBase + 6, z, 0.4, 0xe0463c);

  const style = randomStyle(b.rng, { lit: 0.7, floorOn: 0.9, bands: false, tint: 0xa8e0d0 });
  for (const face of boxFaces(x, z, 0.8, shaftTop - 0.3, half - 0.05, half - 0.05)) {
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  // Lit edge along the foot of the roof.
  const y = shaftTop + 0.62;
  const edge = half + 0.34;
  const corners = [
    new THREE.Vector3(x - edge, y, z + edge),
    new THREE.Vector3(x + edge, y, z + edge),
    new THREE.Vector3(x + edge, y, z - edge),
    new THREE.Vector3(x - edge, y, z - edge),
  ];
  for (let i = 0; i < 4; i++) {
    const p = corners[i]!;
    const q = corners[(i + 1) % 4]!;
    const lift = new THREE.Vector3(0, 0.22, 0);
    b.glow.quad(p, q, q.clone().add(lift), p.clone().add(lift), 0xa8e0d0, [0.7, 0.7, 0.7, 0.7]);
  }
  return {
    kind: "landmark",
    name: "Triangular-roofed tower",
    x,
    z,
    halfWidth: half,
    height: mastBase + 6,
  };
}

/** A stepped tower: three tiers, a lit crown and a mast. */
function steppedTower(b: Builder, x: number, z: number): BuildingRecord {
  const tiers: readonly { half: number; top: number }[] = [
    { half: 5.4, top: 20 },
    { half: 4.1, top: 27 },
    { half: 2.9, top: 32 },
  ];
  const style = randomStyle(b.rng, { lit: 0.7, floorOn: 0.88, bands: false, tint: 0xf2c46a });
  let y = 0;
  for (const tier of tiers) {
    const h = tier.top - y;
    b.body.add(prim.box(tier.half * 2, h, tier.half * 2), COLORS.landmark, { x, y: y + h / 2, z });
    b.body.add(prim.box(tier.half * 2 + 0.4, 0.4, tier.half * 2 + 0.4), COLORS.buildingTop, {
      x,
      y: tier.top + 0.2,
      z,
    });
    for (const face of boxFaces(x, z, y + (y === 0 ? 0.8 : 0.4), tier.top - 0.3, tier.half - 0.05, tier.half - 0.05)) {
      addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
    }
    y = tier.top + 0.4;
  }
  b.body.add(prim.cyl(0.08, 0.2, 6, 4), COLORS.metal, { x, y: y + 3, z });
  b.glow.gem(x, y + 6, z, 0.4, 0xe0463c);
  return { kind: "landmark", name: "Stepped tower", x, z, halfWidth: 5.4, height: y + 6 };
}

/** Where the landmarks stand. The x range each one reserves keeps ordinary buildings out of its way. */
const LANDMARKS: readonly {
  readonly x: number;
  readonly reserve: number;
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
}[] = [
  { x: -44, reserve: 8.5, build: steppedTower },
  { x: -14, reserve: 11, build: taperedTower },
  { x: 18, reserve: 8, build: triangularRoofTower },
];

export function buildSkyline(glow: VertexBatch, rng: Rng): Skyline {
  const body = new Shape();
  const b: Builder = { body, glow, rng, records: [], windowLights: [] };

  for (const landmark of LANDMARKS) {
    b.records.push(landmark.build(b, landmark.x, LANDMARK_Z));
  }

  ROWS.forEach((row, index) => {
    let x = -row.reach;
    while (x < row.reach) {
      const w = rng.range(row.width[0], row.width[1]);
      const d = rng.range(row.depth[0], row.depth[1]);
      const cx = x + w / 2;
      x += w + rng.range(row.gap[0], row.gap[1]);

      // Landmarks stand in the middle row, so that row must leave their footprint free.
      // The rows in front and behind are clear of it in depth.
      if (index === 1 && LANDMARKS.some((l) => Math.abs(cx - l.x) < l.reserve + w / 2)) continue;

      let kind = rng.weighted(row.mix);
      // The front row stays low near the landmarks so they stay visible.
      if (index === 0 && LANDMARKS.some((l) => Math.abs(cx - l.x) < 14) && kind === "high") kind = "mid";
      // Far from the middle there are fewer towers.
      if (Math.abs(cx) > 190 && kind === "tower") kind = "high";
      if (Math.abs(cx) > 260 && kind === "high") kind = "mid";
      const h = heightFor(kind, cx, rng);
      const jitterZ = rng.range(-1.5, 1.5);
      addGeneric(b, cx, row.z + jitterZ, w, d, kind, h);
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
  const depth = 120;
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
  const z = WORLD.farShoreZ - 2.2;
  for (let x = -300; x <= 300; x += rng.range(4.5, 7)) {
    const color = rng.chance(0.82) ? 0xf2c46a : rng.chance(0.5) ? 0xe2584a : 0x5fd39a;
    const y = top + 1.4;
    glow.diamond(x, y, z, 0.28, color, 0.9);
    lights.push({ x, y, z, color });
  }
  return { ground, lights };
}
