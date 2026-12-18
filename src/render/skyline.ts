import * as THREE from "three";
import { CAMERA, COLORS, SIZES, WORLD } from "./config";
import {
  addFaceGlow,
  addFacadeWindows,
  boxFaces,
  randomStyle,
  type Face,
  type WindowLight,
  type WindowStyle,
} from "./facade";
import { gableGeometry, placementAt, prim, Shape, stripGeometry, type VertexBatch } from "./geometry";
import type { Builder, BuildingKind, BuildingRecord } from "./building-kit";
import {
  bankOfChina,
  centralPlaza,
  culturalCentre,
  harbourCity,
  icc,
  k11Musea,
  observationWheel,
  oneIfc,
  peninsulaHotel,
  twoIfc,
} from "./landmarks";
import { LANDMARK_PX, toWorld } from "./map";
import { litRect } from "./outline";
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

function heightFor(kind: BuildingKind, x: number, rng: Rng): number {
  // Buildings are taller towards the middle of the skyline and fall away towards both ends.
  const envelope = Math.exp(-Math.pow((x - 30) / 170, 2));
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
      accents(b, w, d, h);
  }
  b.records.push({ kind: classify(h), side: b.side, name: `${style} ${kind}`, x: b.originX, z: b.originZ, halfWidth: w / 2, height: top });
  return style;
}

// --- Landmarks and the two skylines ----------------------------------------------------------

interface LandmarkSpec {
  readonly px: readonly [number, number];
  /** Half the size of the plot it needs, so ordinary buildings keep clear. */
  readonly radius: number;
  readonly side: "island" | "kowloon";
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
}

/**
 * Where the landmarks stand, from their positions on the map. From Tsim Sha Tsui looking south, west is on the
 * right of the view: Central Plaza (Wan Chai) on the left, then Bank of China, the Observation Wheel and
 * Two IFC (Central) on the right, with ICC in West Kowloon straight across the water from Two IFC. The Kowloon
 * landmarks stand on the peninsula.
 */
const LANDMARKS: readonly LandmarkSpec[] = [
  { px: LANDMARK_PX.centralPlaza, radius: 9, side: "island", build: centralPlaza },
  { px: LANDMARK_PX.bankOfChina, radius: 9, side: "island", build: bankOfChina },
  { px: LANDMARK_PX.twoIfc, radius: 10, side: "island", build: twoIfc },
  { px: LANDMARK_PX.oneIfc, radius: 7, side: "island", build: oneIfc },
  { px: LANDMARK_PX.icc, radius: 10, side: "kowloon", build: icc },
  { px: LANDMARK_PX.harbourCity, radius: 16, side: "kowloon", build: harbourCity },
  { px: LANDMARK_PX.culturalCentre, radius: 9, side: "kowloon", build: culturalCentre },
  { px: LANDMARK_PX.k11Musea, radius: 8, side: "kowloon", build: k11Musea },
  { px: LANDMARK_PX.peninsulaHotel, radius: 14, side: "kowloon", build: peninsulaHotel },
];

/** Stands the next building at (x, z), turned by `heading`, and records where it is. */
function placeAt(b: Builder, x: number, z: number, heading: number): void {
  const m = placementAt(x, z, heading);
  b.body.placement = m;
  b.glow.placement = m;
  b.originX = x;
  b.originZ = z;
}

/** Stands a building on a shore, `inland` back from the water. Island buildings face the water, Kowloon buildings face the camera. */
function placeOnShore(b: Builder, shore: Shoreline, x: number, inland: number): void {
  const p = shore.pointInland(x, inland);
  const heading = shore.smoothHeadingAt(x) + (b.side === "kowloon" ? Math.PI : 0);
  placeAt(b, p.x, p.z, heading);
}

/** True when the plan position is inside the plot of any landmark (plus half the size of the building). */
function insideLandmark(x: number, z: number, size: number): boolean {
  return LANDMARK_WORLD.some((l) => Math.hypot(x - l.x, z - l.z) < l.radius + size * 0.55);
}
const LANDMARK_WORLD = LANDMARKS.map((l) => ({ ...toWorld(l.px[0], l.px[1]), radius: l.radius, side: l.side }));
/** Open ground round the clock tower and the tree: no buildings, so the foreground reads. */
const PLAZA_CLEAR = [
  { x: PLACES.tree.x, z: PLACES.tree.z, radius: 15 },
  { x: PLACES.clockTower.x, z: PLACES.clockTower.z, radius: 12 },
];
function insidePlaza(x: number, z: number, size: number): boolean {
  return PLAZA_CLEAR.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + size * 0.5);
}

/**
 * Ordinary tall slabs are lit like office towers: a warm or cool curtain wall under the window grid. Now and
 * then one gets a lit roof edge in gold or white, as at Christmas.
 */
function accents(b: Builder, w: number, d: number, h: number): void {
  if (h < 14) return;
  if (b.rng.chance(0.4)) {
    const color = b.rng.weighted([
      { value: 0xffe0a0, weight: 6 },
      { value: 0xfff2d0, weight: 3 },
      { value: 0xc8d8ff, weight: 3 },
    ]);
    const bottom = b.rng.range(0.2, 0.3);
    for (const face of boxFaces(0, 0, 0.8, h - 0.3, w / 2, d / 2)) addFaceGlow(b.glow, face, color, bottom, bottom * 0.5);
  }
  if (h >= 20 && b.rng.chance(0.1)) {
    litRect(b.glow, 0, 0, h + 0.5, w / 2 + 0.1, d / 2 + 0.1, b.rng.chance(0.6) ? 0xf2c46a : 0xfff0d0, 0.4, 0.95);
  }
}

export function buildSkyline(glow: VertexBatch, rng: Rng, islandGroundAt: (x: number, inland: number) => number): Skyline {
  const body = new Shape();
  const windowLights: WindowLight[] = [];
  const b: Builder = {
    body,
    glow,
    rng,
    records: [],
    windowLights,
    side: "island",
    originX: 0,
    originZ: 0,
    pitchScale: 1,
    mirror(light) {
      const p = new THREE.Vector3(light.x, light.y, light.z);
      if (glow.placement) p.applyMatrix4(glow.placement);
      windowLights.push({ ...light, x: p.x, y: p.y, z: p.z });
    },
  };

  // The landmarks, each at its place on the map.
  for (const spec of LANDMARKS) {
    const w = toWorld(spec.px[0], spec.px[1]);
    b.side = spec.side;
    const shore = spec.side === "island" ? ISLAND_SHORE : KOWLOON_SHORE;
    placeAt(b, w.x, w.z, shore.headingAt(w.x) + (spec.side === "kowloon" ? Math.PI : 0));
    const record = spec.build(b, 0, 0);
    b.records.push({ ...record, x: b.originX, z: b.originZ, side: spec.side });
  }
  // The Observation Wheel stands on the Central waterfront, facing the harbour.
  b.side = "island";
  placeAt(b, PLACES.wheel.x, PLACES.wheel.z, PLACES.wheel.heading);
  const wheel = observationWheel(b);
  b.records.push({ ...wheel, x: b.originX, z: b.originZ, side: "island" });

  buildIslandRows(b);
  buildMidLevels(b, islandGroundAt);
  // Kowloon landmarks stay visible from this fraction of their height up.
  const sight: SightTarget[] = LANDMARKS.filter((l) => l.side === "kowloon").map((l) => {
    const r = b.records.find((rec) => Math.hypot(rec.x - toWorld(l.px[0], l.px[1]).x, rec.z - toWorld(l.px[0], l.px[1]).z) < 0.01)!;
    const w = toWorld(l.px[0], l.px[1]);
    return { x: w.x, z: w.z, radius: Math.min(l.radius, 12), from: r.height * 0.4 };
  });
  buildKowloonGrid(b, sight);
  body.placement = null;
  glow.placement = null;
  buildStreets(glow, islandGroundAt);

  body.placement = null;
  glow.placement = null;
  return { body, records: b.records, windowLights };
}

/** Rows from this index back use coarser windows. */
const ISLAND_COARSE_FROM = 3;

/** Five rows along the Island shore, packed close, taller towards the back so the mass climbs towards the hills. */
function buildIslandRows(b: Builder): void {
  b.side = "island";
  ROWS.forEach((row, index) => {
    b.pitchScale = index >= ISLAND_COARSE_FROM ? 1.5 : 1;
    // Walk along the shore, not along x, so buildings are spaced evenly even where the shore is steep.
    let x = -row.reach;
    while (x < row.reach) {
      const w = b.rng.range(row.width[0], row.width[1]);
      const d = b.rng.range(row.depth[0], row.depth[1]);
      const cx = ISLAND_SHORE.advance(x, w / 2);
      x = ISLAND_SHORE.advance(x, w + b.rng.range(row.gap[0], row.gap[1]));
      if (Math.abs(ISLAND_SHORE.slopeAt(cx)) > 2.2) continue;

      const inland = row.inland + b.rng.range(-0.8, 0.8);
      const p = ISLAND_SHORE.pointInland(cx, inland);
      if (insideLandmark(p.x, p.z, Math.max(w, d))) continue;
      // The Observation Wheel stands in front of the front row.
      if (index === 0 && Math.hypot(p.x - PLACES.wheel.x, p.z - PLACES.wheel.z) < 14 + w / 2) continue;

      let kind = b.rng.weighted(row.mix);
      // In front of a landmark, buildings stay low so the landmark is seen.
      const front = LANDMARK_WORLD.some(
        (l) => l.side === "island" && Math.hypot(p.x - l.x, p.z - l.z) < 24 && p.z > l.z,
      );
      if (front) kind = "low";
      // Far from the middle there are fewer towers.
      if (Math.abs(cx - 10) > 210 && kind === "tower") kind = "high";
      if (Math.abs(cx - 10) > 280 && kind === "high") kind = "mid";
      const h = heightFor(kind, cx, b.rng);
      placeOnShore(b, ISLAND_SHORE, cx, inland);
      addGeneric(b, 0, 0, w, d, kind, h);
    }
  });
}

/**
 * The Mid-Levels: slim residential towers standing on the slopes behind the city, each on the hill surface,
 * climbing about halfway up before the steep upper slopes and the Peak. This is what makes the Island read as a
 * city on solid land rising to the hills, not a strip along the water.
 */
const MID_LEVELS: readonly { readonly inland: number; readonly maxGround: number }[] = [
  { inland: 53, maxGround: 13 },
  { inland: 59, maxGround: 14 },
  { inland: 65, maxGround: 14 },
];

function buildMidLevels(b: Builder, groundAt: (x: number, inland: number) => number): void {
  b.side = "island";
  b.pitchScale = 1.6;
  for (const row of MID_LEVELS) {
    let x = -260;
    while (x < 260) {
      const w = b.rng.range(5, 8);
      const d = b.rng.range(5, 7.5);
      const cx = ISLAND_SHORE.advance(x, w / 2);
      x = ISLAND_SHORE.advance(x, w + b.rng.range(0.8, 3.5));
      if (Math.abs(ISLAND_SHORE.slopeAt(cx)) > 2.2) continue;
      const inland = row.inland + b.rng.range(-1.5, 1.5);
      // Stand on the lowest point under the footprint, sunk a little, so no corner floats over the slope.
      const ground = Math.min(groundAt(cx - w / 2, inland), groundAt(cx + w / 2, inland), groundAt(cx, inland - d / 2));
      if (ground > row.maxGround) continue;
      const p = ISLAND_SHORE.pointInland(cx, inland);
      const kind: BuildingKind = b.rng.chance(0.55) ? "high" : "mid";
      // Kept low enough that the upper slopes and the Peak still show above them.
      const h = kind === "high" ? b.rng.range(13, 19) : b.rng.range(8, 13);
      const m = placementAt(p.x, p.z, ISLAND_SHORE.smoothHeadingAt(cx), ground - 1.5);
      b.body.placement = m;
      b.glow.placement = m;
      b.originX = p.x;
      b.originZ = p.z;
      addGeneric(b, 0, 0, w, d, kind, h + 1.5);
    }
  }
}

// --- Kowloon: a street grid filling the land --------------------------------------------------

const DEG = Math.PI / 180;
/** Horizontal direction towards the default camera, and how fast a line of sight rises over the ground. */
const TO_CAMERA = { x: Math.sin(CAMERA.azimuthDeg * DEG), z: Math.cos(CAMERA.azimuthDeg * DEG) };
const SIGHT_RISE = Math.tan(CAMERA.elevationDeg * DEG);

/** Something on Kowloon that buildings between it and the default camera must not hide. */
interface SightTarget {
  readonly x: number;
  readonly z: number;
  /** Half its width across the line of sight. */
  readonly radius: number;
  /** It must stay visible from this height up. */
  readonly from: number;
}

/**
 * The tallest a building at (x, z), `size` across, may be without hiding any target from the default camera. A
 * line of sight leaves the target at height `from` and rises `SIGHT_RISE` per unit towards the camera, so a
 * building that stands on that line must stay under it.
 */
function sightCap(targets: readonly SightTarget[], x: number, z: number, size: number): number {
  let cap = Infinity;
  for (const t of targets) {
    const dx = x - t.x;
    const dz = z - t.z;
    const along = dx * TO_CAMERA.x + dz * TO_CAMERA.z;
    if (along <= 0) continue;
    const across = Math.abs(dx * TO_CAMERA.z - dz * TO_CAMERA.x);
    if (across > t.radius + size / 2) continue;
    cap = Math.min(cap, t.from + Math.max(0, along - size / 2) * SIGHT_RISE);
  }
  return cap;
}

const GRID = { pitchX: 10.5, pitchZ: 10.5, street: 2.4, minX: -178, maxX: 168, maxZ: 150 } as const;

/** True when (x, z) is on Kowloon land, at least `margin` back from the water's edge. */
function onKowloon(x: number, z: number, margin: number): boolean {
  return z > KOWLOON_SHORE.zAt(x) + margin && KOWLOON_SHORE.distanceTo(x, z) > margin;
}

/**
 * Kowloon as a city: a street grid (Nathan Road runs north-south, so does the grid) over the whole of the land
 * behind the promenade, one or two buildings to a block. Every block faces the camera. Heights are capped so no
 * building hides the tree, the clock tower or a Kowloon landmark from the default camera, and so the rows nearest
 * the water do not cover the harbour.
 */
function buildKowloonGrid(b: Builder, landmarks: readonly SightTarget[]): void {
  b.side = "kowloon";
  const tree = { x: PLACES.tree.x, z: PLACES.tree.z };
  const targets: SightTarget[] = [
    { ...tree, radius: 10, from: 0 },
    { x: PLACES.clockTower.x, z: PLACES.clockTower.z, radius: 3.5, from: 2 },
    ...landmarks,
  ];
  for (let gx = GRID.minX; gx <= GRID.maxX; gx += GRID.pitchX) {
    for (let gz = -40; gz <= GRID.maxZ; gz += GRID.pitchZ) {
      const split = b.rng.chance(0.4);
      const parts = split ? 2 : 1;
      for (let k = 0; k < parts; k++) {
        const blockW = GRID.pitchX - GRID.street;
        const w = split ? blockW / 2 - 0.4 : blockW - b.rng.range(0, 1.4);
        const d = GRID.pitchZ - GRID.street - b.rng.range(0, 2.2);
        const cx = gx + (split ? (k - 0.5) * (blockW / 2 + 0.4) : 0) + b.rng.range(-0.3, 0.3);
        const cz = gz + b.rng.range(-0.4, 0.4);
        const size = Math.max(w, d);
        // On land, behind the promenade: the whole footprint clear of the water and the paving.
        if (!onKowloon(cx - w / 2, cz - d / 2, 2) || !onKowloon(cx + w / 2, cz - d / 2, 2)) continue;
        if (KOWLOON_SHORE.distanceTo(cx, cz) < 12 + size / 2) continue;
        if (insideLandmark(cx, cz, size) || insidePlaza(cx, cz, size)) continue;

        let h = b.rng.weighted([
          { value: b.rng.range(6, 12), weight: 28 },
          { value: b.rng.range(12, 22), weight: 44 },
          { value: b.rng.range(22, 32), weight: 22 },
          { value: b.rng.range(32, 42), weight: 6 },
        ]);
        // West Kowloon's south shore is the cultural district park: low pavilions.
        if (cx > 62 && cz < 52) h = Math.min(h, 7);
        // Near the water the city stays under the Island skyline, so the harbour shows between them.
        const fromWater = KOWLOON_SHORE.distanceTo(cx, cz);
        h = Math.min(h, 22 + fromWater * 0.45);
        // The cap is for the body. Roof caps, plant rooms and lit roof edges add up to about 2.5 more, so leave room.
        h = Math.min(h, sightCap(targets, cx, cz, size) - 3);
        if (h < 4) continue;
        b.pitchScale = cz > 90 ? 1.6 : 1.25;
        const kind: BuildingKind = h >= SIZES.skylineTowerMin ? "tower" : h > SIZES.midRise.max ? "high" : h >= SIZES.midRise.min ? "mid" : "low";
        placeAt(b, cx, cz, b.rng.range(-0.04, 0.04));
        addGeneric(b, 0, 0, w, d, kind, h);
      }
    }
  }
}

/**
 * The streets between the blocks: a faint warm line down every street and a street lamp every few units, on land
 * only. Kowloon's grid, and on the Island the roads that run along the shore and up the hills.
 */
function buildStreets(glow: VertexBatch, groundAt: (x: number, inland: number) => number): void {
  const lamp = (x: number, y: number, z: number): void => {
    glow.quad(
      new THREE.Vector3(x - 0.3, y, z + 0.3),
      new THREE.Vector3(x + 0.3, y, z + 0.3),
      new THREE.Vector3(x + 0.3, y, z - 0.3),
      new THREE.Vector3(x - 0.3, y, z - 0.3),
      0xffc27a,
      [0.95, 0.95, 0.95, 0.95],
    );
  };
  const road = (ax: number, az: number, bx: number, bz: number, y: number): void => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const sx = (-dz / len) * 0.75;
    const sz = (dx / len) * 0.75;
    glow.quad(
      new THREE.Vector3(ax - sx, y, az - sz),
      new THREE.Vector3(ax + sx, y, az + sz),
      new THREE.Vector3(bx + sx, y, bz + sz),
      new THREE.Vector3(bx - sx, y, bz - sz),
      0x4a3a26,
      [0.42, 0.42, 0.42, 0.42],
    );
  };
  const clear = (x: number, z: number): boolean => !insideLandmark(x, z, 1) && !insidePlaza(x, z, 1);

  // Kowloon: the lines halfway between the blocks.
  const step = 5.25;
  for (let gx = GRID.minX - GRID.pitchX / 2; gx <= GRID.maxX + GRID.pitchX; gx += GRID.pitchX) {
    for (let z = -40; z < GRID.maxZ; z += step) {
      if (!onKowloon(gx, z, 8) || !onKowloon(gx, z + step, 8) || !clear(gx, z)) continue;
      road(gx, z, gx, z + step, 0.06);
      lamp(gx + 0.9, 0.1, z);
    }
  }
  for (let gz = -40 - GRID.pitchZ / 2; gz <= GRID.maxZ; gz += GRID.pitchZ) {
    for (let x = GRID.minX; x < GRID.maxX; x += step) {
      if (!onKowloon(x, gz, 8) || !onKowloon(x + step, gz, 8) || !clear(x, gz)) continue;
      road(x, gz, x + step, gz, 0.06);
      lamp(x, 0.1, gz + 0.9);
    }
  }

  // The Island: roads along the shore between the rows, and on up the slopes.
  for (const inland of [5, 14.5, 23.5, 32.5, 41.5, 50, 56, 62]) {
    let x = -280;
    while (x < 280) {
      const next = ISLAND_SHORE.advance(x, step);
      const p = ISLAND_SHORE.pointInland(x, inland);
      const q = ISLAND_SHORE.pointInland(next, inland);
      const y = groundAt(x, inland);
      if (y < 15 && Math.abs(ISLAND_SHORE.slopeAt(x)) < 2.2 && clear(p.x, p.z)) {
        if (y < 0.5) road(p.x, p.z, q.x, q.z, 0.06);
        lamp(p.x, y + 0.25, p.z);
      }
      x = next;
    }
  }
}

// --- The far shore itself ------------------------------------------------------------------

export interface FarShoreLight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
}

/**
 * The Island ground: the whole polygon south of the traced shore, so the city and the hills stand on solid land
 * with no gap. Then the quay wall and kerb at the water's edge, and a string of waterfront lamps.
 */
export function buildFarShore(glow: VertexBatch, rng: Rng): { ground: Shape; lights: FarShoreLight[] } {
  const ground = new Shape();
  const up = new THREE.Vector3(0, 1, 0);
  const xs = shoreSamples([ISLAND_SHORE]);
  const edge = (inland: number, y: number): THREE.Vector3[] =>
    xs.map((x) => {
      const p = ISLAND_SHORE.pointInland(x, inland);
      return new THREE.Vector3(p.x, y, p.z);
    });
  // It runs back to just behind the hills: further, and its far edge would show above them as a straight line.
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(98, WORLD.groundY), up), COLORS.land);
  // Quay wall facing the water, and a raised kerb along the top of it.
  const toWater = new THREE.Vector3(0, 0, 1);
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY - 2.4), toWater), COLORS.quay);
  ground.add(stripGeometry(edge(0, WORLD.groundY + 0.25), edge(1.1, WORLD.groundY + 0.25), up), COLORS.kerb);
  ground.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY + 0.25), toWater), COLORS.kerb);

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
