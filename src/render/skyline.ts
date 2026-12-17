import * as THREE from "three";
import { COLORS, SIZES, WORLD } from "./config";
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

export function buildSkyline(glow: VertexBatch, rng: Rng): Skyline {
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
  buildKowloonRows(b);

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

/** Tallest allowed height on each Kowloon row. The front row (nearest the water) is tallest, so the camera sees every row. */
const KOWLOON_ROWS: readonly { readonly inland: number; readonly maxHeight: number }[] = [
  { inland: 16, maxHeight: SIZES.kowloonTallestMax },
  { inland: 26, maxHeight: 36 },
  { inland: 36, maxHeight: 28 },
  { inland: 46, maxHeight: 22 },
  { inland: 56, maxHeight: 22 },
  { inland: 66, maxHeight: 20 },
];

/**
 * Four rows along the Kowloon shore behind the promenade, dense and lit like the Island. The camera sees them
 * from the land side, so they are turned to show their windows to it, and they step down as they come inland.
 */
function buildKowloonRows(b: Builder): void {
  b.side = "kowloon";
  b.pitchScale = 1.2;
  const tip = toWorld(LANDMARK_PX.tree[0], LANDMARK_PX.tree[1]);
  for (const row of KOWLOON_ROWS) {
    // From the far west reclamation to Hung Hom and the Kai Tak runway.
    let x = -190;
    while (x < 140) {
      const w = b.rng.range(6, 10.5);
      const d = b.rng.range(6, 9);
      const cx = KOWLOON_SHORE.advance(x, w / 2);
      x = KOWLOON_SHORE.advance(x, w + b.rng.range(0.3, 1.5));
      if (Math.abs(KOWLOON_SHORE.slopeAt(cx)) > 2.2) continue;

      const inland = row.inland + b.rng.range(-0.8, 0.8);
      const p = KOWLOON_SHORE.pointInland(cx, inland);
      if (insideLandmark(p.x, p.z, Math.max(w, d)) || insidePlaza(p.x, p.z, Math.max(w, d))) continue;

      // The peninsula tip is low-rise, so the clock tower and the tree stay in view. West Kowloon (the open
      // cultural district) is low as well. Tower blocks stand on Hung Hom and along the west coast.
      const nearTip = Math.hypot(p.x - tip.x, p.z - tip.z) < 38;
      const westKowloon = p.x > 62;
      let cap = row.maxHeight;
      if (nearTip) cap = Math.min(cap, 17);
      if (westKowloon) cap = Math.min(cap, 12);
      // Buildings in front of a Kowloon landmark (nearer the camera) stay low, so the landmark shows.
      const hide = LANDMARK_WORLD.some(
        (l) => l.side === "kowloon" && Math.hypot(p.x - l.x, p.z - l.z) < 26 && p.z > l.z,
      );
      if (hide) cap = Math.min(cap, 9);

      const kind: BuildingKind = cap >= 30 ? b.rng.weighted([{ value: "high", weight: 2 }, { value: "tower", weight: 3 }, { value: "mid", weight: 2 }]) : cap >= 16 ? b.rng.weighted([{ value: "mid", weight: 4 }, { value: "high", weight: 3 }]) : "low";
      const h = Math.min(cap, heightForKowloon(kind, b.rng));
      placeOnShore(b, KOWLOON_SHORE, cx, inland);
      addGeneric(b, 0, 0, w, d, kind, h);
    }
  }
}

function heightForKowloon(kind: BuildingKind, rng: Rng): number {
  switch (kind) {
    case "low":
      return rng.range(SIZES.lowRise.min, SIZES.lowRise.max + 2);
    case "mid":
      return rng.range(SIZES.midRise.min, SIZES.midRise.max + 2);
    case "high":
      return rng.range(SIZES.midRise.max + 1, SIZES.skylineTowerMin + 6);
    default:
      return rng.range(SIZES.skylineTowerMin + 4, SIZES.kowloonTallestMax);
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
 * Ground behind the skyline, the quay wall and kerb at the water's edge, and a string of waterfront lamps.
 * All of it follows the traced Island shore, corner by corner.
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
