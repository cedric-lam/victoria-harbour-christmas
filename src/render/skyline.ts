import * as THREE from "three";
import { CAMERA, COLORS, FESTIVE, MARQUEE, SIZES, WORLD } from "./config";
import type { WindowLight } from "./facade";
import { placementAt, Shape, stripGeometry, VertexBatch } from "./geometry";
import type { Builder, BuildingKind, BuildingRecord } from "./building-kit";
import { addGeneric, classify, type District } from "./buildings";
import { hash3, type TwinkleBatch } from "./twinkle";
import type { FestiveBatch, MotifKind } from "./festive-lights";
import type { MarqueeBand } from "./marquee";
import { MARQUEE_COLUMNS } from "./marquee-font";
import {
  bankOfChina,
  centralPlaza,
  cheungKongCenterII,
  conventionCentre,
  theCenter,
  culturalCentre,
  harbourCity,
  henderson,
  icc,
  k11Musea,
  observationWheel,
  oneIfc,
  peninsulaHotel,
  rosewood,
  twoIfc,
} from "./landmarks";
import { LANDMARK_PX, toWorld } from "./map";
import { buildPeakTower } from "./peak-tower";
import { Rng } from "./rng";
import { routeTwinklingWindows } from "./facade";
import { ISLAND_SHORE, KOWLOON_SHORE, PLACES, shoreSamples, type Shoreline } from "./shore";

export type { BuildingKind, BuildingRecord } from "./building-kit";

export interface ShowRing {
  readonly points: THREE.Vector3[];
  readonly width: number;
  /** Which landmark it belongs to, and how far up it is among that landmark's outlines (0 is the first drawn). */
  readonly group: number;
  readonly level: number;
}
export interface ShowBeam {
  readonly origin: THREE.Vector3;
  readonly searchlight: boolean;
  readonly group: number;
  readonly side: "island" | "kowloon";
}
export interface ShowData {
  readonly rings: ShowRing[];
  readonly beams: ShowBeam[];
}

export interface Skyline {
  readonly body: Shape;
  /** What the Symphony of Lights uses: every lit outline of a landmark and every rooftop beam, in world space. */
  readonly show: ShowData;
  /** The Peak Tram's track, from Garden Road up to the Peak Tower. */
  readonly tramTrack: THREE.Vector3[];
  readonly records: BuildingRecord[];
  /** Lit windows on the harbour side, for the reflections in the water. */
  readonly windowLights: WindowLight[];
  /** The pictures in lights on the waterfront buildings, one entry each. */
  readonly festiveMotifs: MotifKind[];
  /** The scrolling light-text bands on Two IFC and ICC. */
  readonly marquees: MarqueeBand[];
  /** The Center's neon loops, in world space. */
  readonly neons: THREE.Vector3[][];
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
 * Six rows of ordinary buildings, 7.5 units apart, each following the curve of the shore. They are packed close,
 * the way Hong Kong is, with narrow gaps, and the rows further back are taller, so the whole mass climbs towards
 * the hills.
 */
const ROWS: readonly Row[] = [
  { inland: 8.5, depth: [5.2, 6.8], width: [4.5, 9.5], gap: [0.2, 0.9], reach: 330, mix: [
    { value: "low", weight: 30 }, { value: "mid", weight: 50 }, { value: "high", weight: 20 },
  ] },
  { inland: 16, depth: [5.2, 6.8], width: [4.5, 9.5], gap: [0.2, 0.9], reach: 310, mix: [
    { value: "mid", weight: 30 }, { value: "high", weight: 40 }, { value: "tower", weight: 30 },
  ] },
  { inland: 23.5, depth: [5.4, 6.8], width: [4.5, 10], gap: [0.2, 1], reach: 285, mix: [
    { value: "mid", weight: 18 }, { value: "high", weight: 32 }, { value: "tower", weight: 50 },
  ] },
  { inland: 31, depth: [5.6, 6.8], width: [5, 10], gap: [0.2, 1.1], reach: 260, mix: [
    { value: "mid", weight: 10 }, { value: "high", weight: 30 }, { value: "tower", weight: 60 },
  ] },
  { inland: 38.5, depth: [5.6, 6.8], width: [5, 10.5], gap: [0.2, 1.2], reach: 235, mix: [
    { value: "high", weight: 28 }, { value: "tower", weight: 72 },
  ] },
  { inland: 46, depth: [5.6, 7], width: [5, 11], gap: [0.3, 1.4], reach: 210, mix: [
    { value: "high", weight: 20 }, { value: "tower", weight: 80 },
  ] },
];

/**
 * The Island districts, west to east along the shore (world x falls to the east). Wan Chai and Causeway Bay are
 * full of slim office towers; Central mixes them with broad blocks; the west and North Point are older and squarer.
 */
function islandDistrict(x: number): District {
  if (x > 95) return { slim: 0.3 }; // Sheung Wan, Sai Ying Pun, Kennedy Town
  if (x > 8) return { slim: 0.4 }; // Central and Admiralty
  if (x > -48) return { slim: 0.7 }; // Wan Chai
  if (x > -110) return { slim: 0.65 }; // Causeway Bay
  return { slim: 0.3 }; // North Point and Quarry Bay
}

/** Plot width: narrow, for a slim tower, as often as the district has slim towers. */
function plotWidth(rng: Rng, district: District, range: readonly [number, number]): number {
  return rng.chance(district.slim * 0.6) ? rng.range(3.6, 5.6) : rng.range(range[0], range[1]);
}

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

export { classify };

// --- Landmarks and the two skylines ----------------------------------------------------------

interface LandmarkSpec {
  readonly px: readonly [number, number];
  /** Half the size of the plot it needs, so ordinary buildings keep clear. */
  readonly radius: number;
  readonly side: "island" | "kowloon";
  readonly build: (b: Builder, x: number, z: number) => BuildingRecord;
  /**
   * Kowloon only: buildings between it and the default camera stay low enough that it shows from this height up.
   * Defaults to 40% of its height. Low landmarks whose shape is in their lower floors use less.
   */
  readonly sightFrom?: number;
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
  { px: LANDMARK_PX.henderson, radius: 5.5, side: "island", build: henderson },
  { px: LANDMARK_PX.cheungKongCenterII, radius: 6, side: "island", build: cheungKongCenterII },
  { px: LANDMARK_PX.twoIfc, radius: 10, side: "island", build: twoIfc },
  { px: LANDMARK_PX.oneIfc, radius: 7, side: "island", build: oneIfc },
  { px: LANDMARK_PX.icc, radius: 10, side: "kowloon", build: icc },
  { px: LANDMARK_PX.harbourCity, radius: 16, side: "kowloon", build: harbourCity, sightFrom: 7 },
  { px: LANDMARK_PX.culturalCentre, radius: 11, side: "kowloon", build: culturalCentre, sightFrom: 3 },
  { px: LANDMARK_PX.k11Musea, radius: 7, side: "kowloon", build: k11Musea, sightFrom: 3 },
  { px: LANDMARK_PX.rosewood, radius: 7, side: "kowloon", build: rosewood, sightFrom: 12 },
  { px: LANDMARK_PX.peninsulaHotel, radius: 14, side: "kowloon", build: peninsulaHotel, sightFrom: 3 },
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
/**
 * Landmarks added after the city was laid out (review 5): the Convention Centre on the Wan Chai waterfront and
 * The Center behind the Sheung Wan front row. Ordinary buildings on their plots are still worked out, so the
 * random sequence of the rest of the city is exactly as before, but drawn nowhere (`ghostBuilding`).
 */
const CONVENTION = { x: toWorld(LANDMARK_PX.conventionCentre[0], LANDMARK_PX.conventionCentre[1]).x, halfWidth: 12.5, inland: [3.6, 15.5] as const };
const THE_CENTER = { ...toWorld(LANDMARK_PX.theCenter[0], LANDMARK_PX.theCenter[1]), radius: 6 };
function onLaterPlot(cx: number, inland: number, w: number, d: number, p: { x: number; z: number }): boolean {
  if (Math.abs(cx - CONVENTION.x) < CONVENTION.halfWidth + w / 2 && inland - d / 2 < CONVENTION.inland[1] + 0.6) return true;
  return Math.hypot(p.x - THE_CENTER.x, p.z - THE_CENTER.z) < THE_CENTER.radius + Math.max(w, d) * 0.55;
}

/** Works a building out exactly as `addGeneric` would, using up the same random numbers, and throws it away. */
function ghostBuilding(b: Builder, w: number, d: number, kind: BuildingKind, h: number, district: District): void {
  const ghost: Builder = {
    ...b,
    body: new Shape(),
    glow: new VertexBatch(),
    records: [],
    windowLights: [],
    festive: undefined,
    twinkle: undefined,
    show: undefined,
    festiveMotifs: [],
    mirror() {},
  };
  routeTwinklingWindows(null);
  addGeneric(ghost, w, d, kind, h, district);
  routeTwinklingWindows(b.twinkle ?? null);
}

/** Builds the later landmarks, each with its own random numbers. */
function buildLaterLandmarks(b: Builder, nextGroup: () => void): void {
  const own = b.rng;
  b.side = "island";
  // The Convention Centre follows the shore of the reclamation: its front 3.6 back from the water, 12 deep.
  b.rng = new Rng(2215);
  nextGroup();
  placeAt(b, 0, 0, 0);
  const xs = Array.from({ length: 9 }, (_, i) => CONVENTION.x - CONVENTION.halfWidth + (i / 8) * CONVENTION.halfWidth * 2);
  const at = (x: number, inland: number): THREE.Vector3 => {
    const p = ISLAND_SHORE.pointInland(x, inland);
    return new THREE.Vector3(p.x, 0, p.z);
  };
  const hall = conventionCentre(b, xs.map((x) => at(x, CONVENTION.inland[0])), xs.map((x) => at(x, CONVENTION.inland[1])));
  b.records.push({ ...hall, side: "island" });
  // The Center stands square to the shore in front of it, like its neighbours.
  b.rng = new Rng(2216);
  nextGroup();
  placeAt(b, THE_CENTER.x, THE_CENTER.z, ISLAND_SHORE.smoothHeadingAt(THE_CENTER.x));
  const center = theCenter(b, 0, 0);
  b.records.push({ ...center, x: b.originX, z: b.originZ, side: "island" });
  b.rng = own;
}

function insidePlaza(x: number, z: number, size: number): boolean {
  return PLAZA_CLEAR.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + size * 0.5);
}

export function buildSkyline(
  glow: VertexBatch,
  rng: Rng,
  islandGroundAt: (x: number, inland: number) => number,
  twinkle?: TwinkleBatch,
  festive?: FestiveBatch,
): Skyline {
  const festiveMotifs: MotifKind[] = [];
  const marquees: MarqueeBand[] = [];
  const neons: THREE.Vector3[][] = [];
  const body = new Shape();
  const windowLights: WindowLight[] = [];
  const show: ShowData = { rings: [], beams: [] };
  let group = -1;
  let level = 0;
  const b: Builder = {
    show: {
      ring(points, width) {
        const m = glow.placement;
        show.rings.push({ points: points.map((p) => (m ? p.clone().applyMatrix4(m) : p.clone())), width, group, level: level++ });
      },
      beam(point, searchlight = false) {
        const m = glow.placement;
        show.beams.push({ origin: m ? point.clone().applyMatrix4(m) : point.clone(), searchlight, group, side: b.side });
      },
    },
    body,
    glow,
    rng,
    records: [],
    windowLights,
    side: "island",
    originX: 0,
    originZ: 0,
    pitchScale: 1,
    twinkle,
    outlineChance: 0,
    festive,
    festiveChance: 0,
    festiveMotifs,
    marquee(name, rings, bottom, top, color, phase) {
      // The face that looks most towards local +z: the edge of the plan whose middle is furthest forward.
      const plan = rings[0]!;
      let edge = 0;
      for (let i = 1; i < plan.length; i++) {
        const mid = (k: number): number => plan[k]!.z + plan[(k + 1) % plan.length]!.z;
        if (mid(i) > mid(edge)) edge = i;
      }
      // Its two ends at height y, between whichever rings y falls in, left (smaller x) first.
      const ends = (y: number): [THREE.Vector3, THREE.Vector3] => {
        let k = 0;
        while (k < rings.length - 2 && rings[k + 1]![0]!.y < y) k++;
        const lo = rings[k]!;
        const hi = rings[k + 1]!;
        const t = Math.min(1, Math.max(0, (y - lo[0]!.y) / Math.max(1e-6, hi[0]!.y - lo[0]!.y)));
        const p = lo[edge]!.clone().lerp(hi[edge]!, t);
        const q = lo[(edge + 1) % lo.length]!.clone().lerp(hi[(edge + 1) % hi.length]!, t);
        return p.x < q.x ? [p, q] : [q, p];
      };
      const m = glow.placement;
      const W = MARQUEE.windowRows;
      const C = MARQUEE_COLUMNS;
      const rowPitch = (top - bottom) / W;
      const [ml, mr] = ends((top + bottom) / 2);
      const leds = Array.from({ length: W }, (_, j) => {
        const y = top - (j + 0.5) * rowPitch;
        const [l, r] = ends(y);
        const normal = new THREE.Vector3(-(r.z - l.z), 0, r.x - l.x).normalize();
        return Array.from({ length: C }, (_, c) => {
          const p = l.clone().lerp(r, (c + 0.5) / C).setY(y).addScaledVector(normal, MARQUEE.standOff);
          return m ? p.applyMatrix4(m) : p;
        });
      });
      marquees.push({ name, leds, columnPitch: ml.distanceTo(mr) / C, rowPitch, color, phase });
    },
    neon(points) {
      const m = glow.placement;
      neons.push(points.map((p) => (m ? p.clone().applyMatrix4(m) : p.clone())));
    },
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
    group++;
    level = 0;
    const record = spec.build(b, 0, 0);
    b.records.push({ ...record, x: b.originX, z: b.originZ, side: spec.side });
  }
  // The Observation Wheel stands on the Central waterfront, facing the harbour.
  b.side = "island";
  placeAt(b, PLACES.wheel.x, PLACES.wheel.z, PLACES.wheel.heading);
  const wheel = observationWheel(b);
  b.records.push({ ...wheel, x: b.originX, z: b.originZ, side: "island" });

  buildIslandRows(b);
  b.outlineChance = 0;
  b.festiveChance = 0;
  buildMidLevels(b, islandGroundAt);
  b.side = "island";
  const peak = buildPeakTower(b, islandGroundAt);
  b.records.push(peak.record);
  // Kowloon landmarks stay visible from this fraction of their height up.
  const sight: SightTarget[] = LANDMARKS.filter((l) => l.side === "kowloon").map((l) => {
    const r = b.records.find((rec) => Math.hypot(rec.x - toWorld(l.px[0], l.px[1]).x, rec.z - toWorld(l.px[0], l.px[1]).z) < 0.01)!;
    const w = toWorld(l.px[0], l.px[1]);
    return { x: w.x, z: w.z, radius: Math.min(l.radius, 12), from: l.sightFrom ?? r.height * 0.4 };
  });
  buildKowloonGrid(b, sight);
  b.outlineChance = 0;
  b.festiveChance = 0;
  buildLaterLandmarks(b, () => {
    group++;
    level = 0;
  });
  body.placement = null;
  glow.placement = null;
  b.outlineChance = 0;
  b.festiveChance = 0;
  buildStreets(glow, islandGroundAt, twinkle);

  body.placement = null;
  glow.placement = null;
  return { body, records: b.records, windowLights, tramTrack: peak.track, show, festiveMotifs, marquees, neons };
}

/** Rows from this index back use coarser windows. */
const ISLAND_COARSE_FROM = 3;

/** Six rows along the Island shore, packed close, taller towards the back so the mass climbs towards the hills. */
function buildIslandRows(b: Builder): void {
  b.side = "island";
  ROWS.forEach((row, index) => {
    b.pitchScale = index >= ISLAND_COARSE_FROM ? 1.55 : 1.1;
    // A few buildings on the two rows by the water wear Christmas outlines.
    b.outlineChance = index <= 1 ? 0.1 : 0;
    b.festiveChance = FESTIVE.islandRowShare[index] ?? 0;
    // Walk along the shore, not along x, so buildings are spaced evenly even where the shore is steep.
    let x = -row.reach;
    while (x < row.reach) {
      const district = islandDistrict(x);
      const w = plotWidth(b.rng, district, row.width);
      const d = b.rng.range(row.depth[0], row.depth[1]);
      const cx = ISLAND_SHORE.advance(x, w / 2);
      x = ISLAND_SHORE.advance(x, w + b.rng.range(row.gap[0], row.gap[1]));
      if (Math.abs(ISLAND_SHORE.slopeAt(cx)) > 2.2) continue;

      const inland = row.inland + b.rng.range(-0.4, 0.4);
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
      if (onLaterPlot(cx, inland, w, d, p)) ghostBuilding(b, w, d, kind, h, district);
      else addGeneric(b, w, d, kind, h, district);
    }
  });
}

/**
 * The Mid-Levels: residential slabs and slim towers standing on the slopes behind the city, each on the hill
 * surface, climbing about halfway up before the steep upper slopes and the Peak. Many are stepped slabs whose
 * roofs climb with the hill. This is what makes the Island read as a city on solid land rising to the hills.
 */
const MID_LEVELS: readonly { readonly inland: number; readonly maxGround: number; readonly height: readonly [number, number] }[] = [
  { inland: 52.5, maxGround: 13, height: [9, 18] },
  { inland: 57.5, maxGround: 14, height: [9, 18] },
  { inland: 62.5, maxGround: 15, height: [8, 16] },
  { inland: 67.5, maxGround: 15.5, height: [7, 14] },
];

function buildMidLevels(b: Builder, groundAt: (x: number, inland: number) => number): void {
  b.side = "island";
  b.pitchScale = 1.6;
  const district: District = { slim: 0.35, stepped: 0.5 };
  for (const row of MID_LEVELS) {
    let x = -260;
    while (x < 260) {
      const slimPlot = b.rng.chance(0.3);
      const w = slimPlot ? b.rng.range(3.8, 5.2) : b.rng.range(5.5, 10);
      const d = slimPlot ? b.rng.range(3.8, 5) : b.rng.range(4.5, 6.5);
      const cx = ISLAND_SHORE.advance(x, w / 2);
      x = ISLAND_SHORE.advance(x, w + b.rng.range(0.4, 2.2));
      if (Math.abs(ISLAND_SHORE.slopeAt(cx)) > 2.2) continue;
      const inland = row.inland + b.rng.range(-1, 1);
      // Stand on the lowest point under the footprint, sunk a little, so no corner floats over the slope.
      const ground = Math.min(groundAt(cx - w / 2, inland), groundAt(cx + w / 2, inland), groundAt(cx, inland - d / 2));
      if (ground > row.maxGround) continue;
      const p = ISLAND_SHORE.pointInland(cx, inland);
      // Kept low enough that the upper slopes and the Peak still show above them.
      const h = b.rng.range(row.height[0], row.height[1]) * (slimPlot ? 1.15 : 1);
      const kind: BuildingKind = classify(h);
      const m = placementAt(p.x, p.z, ISLAND_SHORE.smoothHeadingAt(cx), ground - 1.5);
      b.body.placement = m;
      b.glow.placement = m;
      b.originX = p.x;
      b.originZ = p.z;
      addGeneric(b, w, d, kind, h + 1.5, slimPlot ? { slim: 1 } : district);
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

const GRID = { pitchX: 9.6, pitchZ: 9.6, street: 2.1, minX: -178, maxX: 168, maxZ: 176 } as const;

/**
 * The Kowloon districts. West Kowloon round ICC and Tsim Sha Tsui are slim towers; the rest of Kowloon is a mix,
 * mostly older and squarer.
 */
function kowloonDistrict(x: number, z: number): District {
  if (x > 32 && x < 118 && z > 40) return { slim: 0.8 }; // West Kowloon: the Union Square towers round ICC
  if (x > -72 && x <= 32 && z < 82) return { slim: 0.7 }; // Tsim Sha Tsui
  return { slim: 0.3 };
}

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
      const district = kowloonDistrict(gx, gz);
      // One or two buildings to a block, side by side; more often two, and narrower, where towers are slim.
      const parts = b.rng.chance(0.4 + district.slim * 0.25) ? 2 : 1;
      const blockW = GRID.pitchX - GRID.street;
      const partGap = 0.45;
      const partW = (blockW - partGap * (parts - 1)) / parts;
      for (let k = 0; k < parts; k++) {
        const w = parts === 1 ? blockW - b.rng.range(0, 1.2) : partW - b.rng.range(0, 0.3);
        // Some buildings stand back from the street, so the blocks are not all one depth.
        const d = GRID.pitchZ - GRID.street - b.rng.range(0, 2.4);
        const cx = gx - blockW / 2 + partW / 2 + k * (partW + partGap) + b.rng.range(-0.15, 0.15);
        const cz = gz + b.rng.range(-0.4, 0.4);
        const size = Math.max(w, d);
        // On land, behind the promenade: the whole footprint clear of the water and the paving.
        if (!onKowloon(cx - w / 2, cz - d / 2, 2) || !onKowloon(cx + w / 2, cz - d / 2, 2)) continue;
        if (KOWLOON_SHORE.distanceTo(cx, cz) < 12 + size / 2) continue;
        if (insideLandmark(cx, cz, size) || insidePlaza(cx, cz, size)) continue;

        let h = b.rng.weighted([
          { value: b.rng.range(6, 12), weight: 26 },
          { value: b.rng.range(12, 22), weight: 42 },
          { value: b.rng.range(22, 32), weight: 24 },
          { value: b.rng.range(32, 42), weight: 6 + district.slim * 4 },
        ]);
        // West Kowloon's south shore is the cultural district park: low pavilions.
        if (cx > 62 && cz < 52) h = Math.min(h, 7);
        // Near the water the city stays under the Island skyline, so the harbour shows between them.
        const fromWater = KOWLOON_SHORE.distanceTo(cx, cz);
        h = Math.min(h, 22 + fromWater * 0.45);
        // The cap is for the body. Roof caps, crowns and masts add up to about 3 more, so leave room.
        h = Math.min(h, sightCap(targets, cx, cz, size) - 3.5);
        if (h < 4) continue;
        b.pitchScale = cz > 110 ? 1.8 : cz > 80 ? 1.5 : 1.2;
        b.outlineChance = fromWater < 28 ? 0.12 : 0;
        b.festiveChance = fromWater < FESTIVE.kowloonFromWater ? FESTIVE.kowloonShare : 0;
        const kind: BuildingKind = classify(h);
        placeAt(b, cx, cz, b.rng.range(-0.04, 0.04));
        addGeneric(b, w, d, kind, h, district);
      }
    }
  }
}

/**
 * The streets between the blocks: a faint warm line down every street and a street lamp every few units, on land
 * only. Kowloon's grid, and on the Island the roads that run along the shore and up the hills.
 */
function buildStreets(glow: VertexBatch, groundAt: (x: number, inland: number) => number, twinkle?: TwinkleBatch): void {
  const lamp = (x: number, y: number, z: number): void => {
    // Two lamps in five (chosen by place) throw a soft warm glow on the street round them.
    if (twinkle && hash3(x, y, z) < 0.4) twinkle.pool(x, y + 0.04, z, 1.9, 0xffc27a, 0.22, 4);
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
