import * as THREE from "three";
import { COLORS, SIZES } from "./config";
import { addFaceGlow, addFacadeWindows, boxFaces, loftFaces, randomStyle, type Face, type WindowStyle } from "./facade";
import { chamferedSquare, gableGeometry, loftGeometry, prim, ring } from "./geometry";
import type { Builder, BuildingKind } from "./building-kit";
import { edgeCorners, litEdge } from "./outline";
import { hash3, TwinkleMode } from "./twinkle";
import { FestiveMode, MOTIFS, type MotifKind } from "./festive-lights";
import { FESTIVE } from "./config";
import type { Rng } from "./rng";

/**
 * The ordinary buildings of both shores. Each is drawn at the origin facing +z and placed by the skyline. No two
 * come out the same: width, depth and height are the caller's, and the plan, the setbacks, the crown, the tone of
 * the walls and the window pattern are all drawn at random here.
 */

export type GenericStyle = "slab" | "setback" | "podium" | "gabled" | "slim" | "stepped";

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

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
function styleFor(b: Builder, overrides: Partial<WindowStyle> = {}): WindowStyle {
  const style = randomStyle(b.rng, overrides);
  return { ...style, pitchX: style.pitchX * b.pitchScale, pitchY: style.pitchY * b.pitchScale };
}

function lightWindows(b: Builder, faces: Face[], style: WindowStyle = styleFor(b)): void {
  for (const face of faces) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
}

/** A lit curtain wall under the windows, warm or cool, as on an office tower. */
function curtain(b: Builder, faces: Face[], chance: number): void {
  if (!b.rng.chance(chance)) return;
  const color = b.rng.weighted([
    { value: 0xffe0a0, weight: 6 },
    { value: 0xfff2d0, weight: 3 },
    { value: 0xc8d8ff, weight: 1.5 },
  ]);
  const bottom = b.rng.range(0.14, 0.26);
  for (const face of faces) addFaceGlow(b.glow, face, color, bottom, bottom * 0.5);
}

// --- Crowns ----------------------------------------------------------------------------------

type CrownKind = "flat" | "plant" | "mast" | "pyramid" | "slant" | "stepped" | "band" | "spire";

function pickCrown(rng: Rng, h: number, slim: boolean): CrownKind {
  if (h < 12) return rng.chance(0.6) ? "flat" : "plant";
  if (slim) {
    return rng.weighted([
      { value: "slant" as const, weight: 20 },
      { value: "spire" as const, weight: 14 },
      { value: "stepped" as const, weight: 22 },
      { value: "band" as const, weight: 18 },
      { value: "pyramid" as const, weight: 10 },
      { value: "mast" as const, weight: 16 },
    ]);
  }
  return rng.weighted([
    { value: "plant" as const, weight: 32 },
    { value: "mast" as const, weight: 18 },
    { value: "flat" as const, weight: 14 },
    { value: "stepped" as const, weight: 14 },
    { value: "band" as const, weight: 10 },
    { value: "pyramid" as const, weight: 6 },
    { value: "slant" as const, weight: 6 },
  ]);
}

const CROWN_LIGHTS = [
  { value: 0xf2c46a, weight: 5 },
  { value: 0xfff0d0, weight: 4 },
  { value: 0xc8d8ff, weight: 2 },
] as const;

function cap(b: Builder, x: number, z: number, w: number, d: number, y: number): number {
  b.body.add(prim.block(w + 0.3, 0.4, d + 0.3), COLORS.buildingTop, { x, y: y + 0.2, z });
  return y + 0.4;
}

function mast(b: Builder, x: number, z: number, y: number, height: number): number {
  b.body.add(prim.cyl(0.06, 0.13, height, 4), COLORS.metal, { x, y: y + height / 2, z });
  if (y > 26) b.glow.gem(x, y + height, z, 0.3, 0xe0463c);
  return y + height;
}

/** A crown on a roof at height y, over a w by d footprint centred on (x, z). Returns the new top. */
function crown(b: Builder, x: number, z: number, w: number, d: number, y: number, kind: CrownKind): number {
  const rng = b.rng;
  switch (kind) {
    case "flat":
      return cap(b, x, z, w, d, y);
    case "plant": {
      const top = cap(b, x, z, w, d, y);
      const pw = w * rng.range(0.3, 0.55);
      const pd = d * rng.range(0.3, 0.55);
      const ph = rng.range(0.8, 1.8);
      b.body.add(prim.block(pw, ph, pd), COLORS.roofMetal, {
        x: x + rng.range(-w * 0.15, w * 0.15),
        y: top + ph / 2,
        z: z + rng.range(-d * 0.15, d * 0.15),
      });
      return rng.chance(0.3) ? mast(b, x, z, top + ph, rng.range(2, 4)) : top + ph;
    }
    case "mast":
      return mast(b, x, z, cap(b, x, z, w, d, y), rng.range(2.5, 5));
    case "pyramid": {
      const top = cap(b, x, z, w, d, y);
      const rise = Math.min(w, d) * rng.range(0.35, 0.6);
      const base = ring([[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]], top);
      b.body.add(loftGeometry([base, ring([[0.1, 0.1], [0.1, -0.1], [-0.1, -0.1], [-0.1, 0.1]], top + rise)]), COLORS.roofMetal, { x, z });
      if (rng.chance(0.5)) {
        const color = rng.weighted(CROWN_LIGHTS);
        litEdge(b.glow, v(x - w / 2, top + 0.05, z + d / 2), v(x, top + rise, z), 0.18, color, 0.8);
        litEdge(b.glow, v(x + w / 2, top + 0.05, z + d / 2), v(x, top + rise, z), 0.18, color, 0.8);
      }
      return top + rise;
    }
    case "slant": {
      // A sloping top, rising to the back or to one side.
      const rise = Math.min(w, d) * rng.range(0.4, 0.8);
      const toSide = rng.chance(0.4);
      const sign = rng.chance(0.5) ? 1 : -1;
      const plan: [number, number][] = [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]];
      const lo = ring(plan, y, 1, x, z);
      const hi = lo.map((p) => {
        const t = toSide ? (sign * (p.x - x)) / w + 0.5 : (z - p.z) / d + 0.5;
        return p.clone().setY(y + rise * t);
      });
      b.body.add(loftGeometry([lo, hi]), tone(rng));
      // The face under the slope keeps its windows' glow; the high edge is lit.
      const high = hi.filter((p) => p.y > y + rise * 0.99);
      if (high.length === 2 && rng.chance(0.7)) litEdge(b.glow, high[0]!, high[1]!, 0.22, rng.weighted(CROWN_LIGHTS), 0.9);
      return y + rise;
    }
    case "stepped": {
      let top = cap(b, x, z, w, d, y);
      let sw = w;
      let sd = d;
      const steps = rng.chance(0.5) ? 2 : 3;
      const color = rng.chance(0.4) ? rng.weighted(CROWN_LIGHTS) : 0;
      for (let i = 0; i < steps; i++) {
        sw *= rng.range(0.62, 0.78);
        sd *= rng.range(0.62, 0.78);
        const sh = rng.range(1, 1.8);
        b.body.add(prim.block(sw, sh, sd), COLORS.buildingTop, { x, y: top + sh / 2, z });
        if (color) for (const face of boxFaces(x, z, top + sh - 0.45, top + sh - 0.1, sw / 2, sd / 2)) addFaceGlow(b.glow, face, color, 0.8, 0.8);
        top += sh;
      }
      return rng.chance(0.5) ? mast(b, x, z, top, rng.range(1.5, 3.5)) : top;
    }
    case "band": {
      // A band of light round the top of the walls: a lit crown.
      const color = rng.weighted(CROWN_LIGHTS);
      const depth = rng.range(0.5, 1.4);
      for (const face of boxFaces(x, z, y - depth - 0.1, y - 0.1, w / 2, d / 2)) addFaceGlow(b.glow, face, color, 0.75, 0.75);
      const top = cap(b, x, z, w, d, y);
      return rng.chance(0.4) ? mast(b, x, z, top, rng.range(2, 4)) : top;
    }
    case "spire": {
      const top = cap(b, x, z, w, d, y);
      const sw = w * 0.55;
      const sd = d * 0.55;
      const sh = rng.range(1.2, 2);
      b.body.add(prim.block(sw, sh, sd), COLORS.buildingTop, { x, y: top + sh / 2, z });
      const rise = Math.min(sw, sd) * 0.9;
      const base = ring([[sw / 2, sd / 2], [sw / 2, -sd / 2], [-sw / 2, -sd / 2], [-sw / 2, sd / 2]], top + sh);
      b.body.add(loftGeometry([base, ring([[0.05, 0.05], [0.05, -0.05], [-0.05, -0.05], [-0.05, 0.05]], top + sh + rise)]), COLORS.roofMetal, { x, z });
      return mast(b, x, z, top + sh + rise, rng.range(2, 4));
    }
  }
}

// --- The building types ----------------------------------------------------------------------

/**
 * Where the building just drawn can carry Christmas lights, in its own coordinates: its front face (the one that
 * looks at the harbour on the Island and at the camera in Kowloon) and the outline of its top roof. Each building
 * type sets it as it draws, because only it knows its setbacks and tiers.
 */
interface LightSurfaces {
  /** Half-widths at the bottom and top of the front face, its z at the bottom and top (it leans back on a tapering tower), and the heights it runs between. */
  front: { hw: number; hwTop: number; z: number; zTop: number; y0: number; y1: number } | null;
  roof: { plan: [number, number][]; cz: number; y: number };
}

let surfaces: LightSurfaces | null = null;

const rect = (hw: number, hd: number): [number, number][] => [[hw, hd], [hw, -hd], [-hw, -hd], [-hw, hd]];

function flatFront(hw: number, z: number, y0: number, y1: number): LightSurfaces["front"] {
  return y1 - y0 > 2 ? { hw, hwTop: hw, z, zTop: z, y0, y1 } : null;
}

/** A plain block. */
function slab(b: Builder, w: number, d: number, h: number): number {
  b.body.add(prim.block(w, h, d), tone(b.rng), { y: h / 2 });
  const faces = boxFaces(0, 0, 0.8, h - 0.4, w / 2, d / 2);
  if (h >= 14) curtain(b, faces, 0.3);
  lightWindows(b, faces);
  surfaces = { front: flatFront(w / 2, d / 2, 0.8, h - 0.4), roof: { plan: rect(w / 2, d / 2), cz: 0, y: h } };
  return h;
}

/** Two or three tiers, each narrower than the one below, sometimes stepping back towards the rear only. */
function setback(b: Builder, w: number, d: number, h: number): number {
  const color = tone(b.rng);
  const tiers = h > 28 ? 3 : 2;
  const style = styleFor(b);
  const shrink = b.rng.range(0.66, 0.84);
  const backOnly = b.rng.chance(0.35);
  let y = 0;
  let tw = w;
  let td = d;
  let cz = 0;
  let front: LightSurfaces["front"] = null;
  let roof: LightSurfaces["roof"] = { plan: rect(w / 2, d / 2), cz: 0, y: h };
  for (let i = 0; i < tiers; i++) {
    const last = i === tiers - 1;
    const th = last ? h - y : h * (i === 0 ? b.rng.range(0.5, 0.68) : 0.22);
    if (i === 0) front = flatFront(tw / 2, td / 2, 0.8, th - 0.3);
    if (last) roof = { plan: rect(tw / 2, td / 2), cz, y: y + th };
    b.body.add(prim.block(tw, th, td), color, { y: y + th / 2, z: cz });
    if (!last) b.body.add(prim.block(tw + 0.25, 0.35, td + 0.25), COLORS.buildingTop, { y: y + th + 0.17, z: cz });
    lightWindows(b, boxFaces(0, cz, y + (i === 0 ? 0.8 : 0.3), y + th - 0.3, tw / 2, td / 2), style);
    y += th;
    const nd = td * shrink;
    // Stepping back at the front only keeps the rear wall straight, as on many Hong Kong towers.
    if (backOnly) cz -= (td - nd) / 2;
    tw *= backOnly ? 1 : shrink;
    td = nd;
  }
  surfaces = { front, roof };
  return y;
}

/** A wide low podium with a slimmer tower standing on it, common in Hong Kong. */
function podium(b: Builder, w: number, d: number, h: number): number {
  const ph = Math.min(b.rng.range(4, 6.5), h * 0.4);
  b.body.add(prim.block(w * 1.25, ph, d * 1.1), tone(b.rng), { y: ph / 2 });
  b.body.add(prim.block(w * 1.25 + 0.3, 0.3, d * 1.1 + 0.3), COLORS.buildingTop, { y: ph + 0.15 });
  const style = styleFor(b);
  lightWindows(b, boxFaces(0, 0, 0.8, ph - 0.3, (w * 1.25) / 2, (d * 1.1) / 2), { ...style, bands: true, columns: false });
  const th = h - ph;
  const tw = w * b.rng.range(0.6, 0.78);
  const td = d * b.rng.range(0.6, 0.78);
  const tz = b.rng.range(-0.15, 0.15) * d;
  b.body.add(prim.block(tw, th, td), tone(b.rng), { y: ph + th / 2, z: tz });
  const faces = boxFaces(0, tz, ph + 0.4, h - 0.3, tw / 2, td / 2);
  if (h >= 20) curtain(b, faces, 0.25);
  lightWindows(b, faces, style);
  surfaces = { front: flatFront(tw / 2, tz + td / 2, ph + 0.4, h - 0.3), roof: { plan: rect(tw / 2, td / 2), cz: tz, y: h } };
  return h;
}

/** A block with a triangular gable roof. */
function gabled(b: Builder, w: number, d: number, h: number): number {
  const roofH = Math.min(w, d) * 0.45;
  const bodyH = h - roofH;
  b.body.add(prim.block(w, bodyH, d), tone(b.rng), { y: bodyH / 2 });
  b.body.add(gableGeometry(w + 0.4, roofH, d + 0.4), COLORS.roofMetal, { y: bodyH });
  lightWindows(b, boxFaces(0, 0, 0.8, bodyH - 0.3, w / 2, d / 2));
  // The lights run along the eaves.
  surfaces = { front: flatFront(w / 2, d / 2, 0.8, bodyH - 0.3), roof: { plan: rect(w / 2 + 0.2, d / 2 + 0.2), cz: 0, y: bodyH } };
  return h;
}

/**
 * A slim office or hotel tower: a narrow plan, square or with cut corners, often tapering a little, lit as a
 * curtain wall, with a crown of its own. Wan Chai, Causeway Bay, Tsim Sha Tsui and West Kowloon are full of them.
 */
function slim(b: Builder, w: number, d: number, h: number): { roof: number; tw: number; td: number } {
  const rng = b.rng;
  const cut = rng.chance(0.45) ? rng.range(0.12, 0.28) : 0;
  const taper = rng.chance(0.4) ? rng.range(0.86, 0.96) : 1;
  const plan: [number, number][] = cut
    ? chamferedSquare(1, cut).map(([px, pz]) => [(px * w) / 2, (pz * d) / 2])
    : [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]];
  const lo = ring(plan, 0, 1);
  const hi = ring(plan, h, taper);
  b.body.add(loftGeometry([lo, hi], false), tone(rng));
  const faces = loftFaces(ring(plan, 0.8, 1 - (1 - taper) * (0.8 / h)), ring(plan, h - 0.3, 1 - (1 - taper) * ((h - 0.3) / h)), 1.2);
  curtain(b, faces, 0.4);
  lightWindows(b, faces, styleFor(b, rng.chance(0.35) ? { columns: true, bands: false } : {}));
  // A chamfered tower's front face is narrower than the plot by the cut corners.
  const fw = (w / 2) * (cut ? 1 - cut : 1);
  surfaces = {
    front: { hw: fw, hwTop: fw * taper, z: d / 2, zTop: (d / 2) * taper, y0: 0.8, y1: h - 0.3 },
    roof: { plan: plan.map(([px, pz]) => [px * taper, pz * taper] as [number, number]), cz: 0, y: h },
  };
  return { roof: h, tw: w * taper, td: d * taper };
}

/**
 * A residential slab stepping up a slope: two or three sections one behind the other, each taller than the one in
 * front, so the roofline climbs with the hill. The Mid-Levels are built of these.
 */
function stepped(b: Builder, w: number, d: number, h: number): number {
  const rng = b.rng;
  const sections = rng.chance(0.55) ? 3 : 2;
  const sd = d / sections;
  const color = tone(rng);
  const style = styleFor(b, { tint: rng.chance(0.7) ? 0xffd9a0 : 0xfff0d0 });
  let top = 0;
  let below = 0;
  let front: LightSurfaces["front"] = null;
  let roof: LightSurfaces["roof"] = { plan: rect(w / 2, d / 2), cz: 0, y: h };
  for (let i = 0; i < sections; i++) {
    // Section 0 is at the front (+z, downhill).
    const sh = h * (1 - 0.22 * (sections - 1 - i)) * rng.range(0.95, 1.05);
    const sw = w * rng.range(0.85, 1);
    const cz = d / 2 - sd * (i + 0.5);
    b.body.add(prim.block(sw, sh, sd), color, { y: sh / 2, z: cz });
    b.body.add(prim.block(sw + 0.2, 0.3, sd + 0.2), COLORS.buildingTop, { y: sh + 0.15, z: cz });
    lightWindows(b, boxFaces(0, cz, Math.max(0.8, below + 0.3), sh - 0.3, sw / 2, sd / 2), style);
    // The lights go on the front section, the one that looks down the hill at the harbour.
    if (i === 0) {
      front = flatFront(sw / 2, cz + sd / 2, 0.8, sh - 0.3);
      roof = { plan: rect(sw / 2, sd / 2), cz, y: sh };
    }
    below = sh;
    top = Math.max(top, sh + 0.3);
    if (i === sections - 1 && rng.chance(0.5)) {
      const ph = rng.range(0.8, 1.5);
      b.body.add(prim.block(sw * 0.4, ph, sd * 0.6), COLORS.roofMetal, { y: sh + 0.3 + ph / 2, z: cz });
      top = sh + 0.3 + ph;
    }
  }
  surfaces = { front, roof };
  return top;
}

function pickStyle(kind: BuildingKind, rng: Rng, slimShare: number): GenericStyle {
  if ((kind === "tower" || kind === "high") && rng.chance(slimShare)) return "slim";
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

/** What kind of buildings an area has. */
export interface District {
  /** Chance that a high-rise or tower here is a slim tower. */
  readonly slim: number;
  /** Chance that a building here is a stepped residential slab. */
  readonly stepped?: number;
}

/**
 * Draws one ordinary building, `w` wide, `d` deep and `h` tall to its roof, at the builder's current placement,
 * and records it. Returns the style it chose.
 */
export function addGeneric(b: Builder, w: number, d: number, kind: BuildingKind, h: number, district: District): GenericStyle {
  const rng = b.rng;
  surfaces = null;
  // A narrow plot is nearly always a slim tower; on a broad one a few are, as chamfered or tapering towers.
  const slimShare = w < 5.8 ? 0.85 : district.slim * 0.4;
  let style: GenericStyle = rng.chance(district.stepped ?? 0) ? "stepped" : pickStyle(kind, rng, slimShare);
  if (style === "slim" && h < 14) style = "slab";
  let top: number;
  switch (style) {
    case "gabled":
      top = gabled(b, w, d, h);
      break;
    case "stepped":
      top = stepped(b, w, d, h);
      break;
    case "slim": {
      const s = slim(b, w, d, h);
      top = crown(b, 0, 0, s.tw, s.td, s.roof, pickCrown(rng, h, true));
      break;
    }
    case "setback": {
      const roof = setback(b, w, d, h);
      top = crown(b, 0, 0, w * 0.5, d * 0.5, roof, rng.chance(0.6) ? "mast" : pickCrown(rng, h, false));
      break;
    }
    case "podium": {
      const roof = podium(b, w, d, h);
      top = crown(b, 0, 0, w * 0.68, d * 0.68, roof, pickCrown(rng, h, false));
      break;
    }
    default:
      top = crown(b, 0, 0, w, d, slab(b, w, d, h), pickCrown(rng, h, false));
  }
  b.records.push({ kind: classify(h), side: b.side, name: `${style} ${kind}`, x: b.originX, z: b.originZ, halfWidth: w / 2, height: top });
  const outlined = christmasOutline(b, w, d, h);
  if (surfaces) festiveLights(b, surfaces, h, outlined);
  return style;
}

const OUTLINE_COLORS = [0xe83a3a, 0xffc94a, 0x3fd36a, 0xfff0d0] as const;

/**
 * A Christmas outline on a few buildings by the water: the four upright edges and the roofline in one colour of
 * red, gold, green or white, with a slow wave of light running round it. Which buildings get one is decided from
 * where they stand, not from the scene's random numbers, so the city itself is unchanged.
 */
function christmasOutline(b: Builder, w: number, d: number, h: number): boolean {
  if (!b.twinkle || b.outlineChance <= 0 || h < 9) return false;
  const k = hash3(b.originX * 1.31, h, b.originZ * 0.77);
  if (k >= b.outlineChance) return false;
  const color = OUTLINE_COLORS[Math.floor((k / b.outlineChance) * 4) % 4]!;
  const t = b.twinkle;
  const hw = w / 2 + 0.08;
  const hd = d / 2 + 0.08;
  const corners = [v(-hw, 0, hd), v(hw, 0, hd), v(hw, 0, -hd), v(-hw, 0, -hd)];
  const top = h - 0.05;
  let n = 0;
  const strip = (a: THREE.Vector3, c: THREE.Vector3): void => {
    // Turn the ends into world space first, so the strip faces the camera wherever the building stands.
    const m = b.glow.placement;
    const wa = m ? a.clone().applyMatrix4(m) : a;
    const wc = m ? c.clone().applyMatrix4(m) : c;
    const [p0, p1, p2, p3] = edgeCorners(wa, wc, 0.26);
    t.placement = null;
    t.quad(p0, p1, p2, p3, color, [0.95, 0.95, 0.95, 0.95], TwinkleMode.chase, k * 30, 1.1, n++ * 3);
  };
  for (const c of corners.slice(0, 2)) strip(c.clone().setY(0.6), c.clone().setY(top));
  for (let i = 0; i < 4; i++) strip(corners[i]!.clone().setY(top), corners[(i + 1) % 4]!.clone().setY(top));
  t.placement = null;
  return true;
}

const ROOF_SCHEMES: readonly (readonly number[])[] = [
  [FESTIVE.colors.gold],
  [FESTIVE.colors.warm],
  [FESTIVE.colors.red, FESTIVE.colors.gold, FESTIVE.colors.green, FESTIVE.colors.white],
  [FESTIVE.colors.red, FESTIVE.colors.gold],
  [FESTIVE.colors.green, FESTIVE.colors.gold],
];

/** Which pictures fit a face: tall narrow faces take the tall ones, wide faces the words. */
function pickMotif(k: number, fw: number, fh: number): MotifKind | null {
  const fits = (Object.keys(MOTIFS) as MotifKind[]).filter((m) => {
    const motif = MOTIFS[m];
    const cell = Math.min(fw / motif.width, (fh * FESTIVE.motifShareOfFace) / motif.height, FESTIVE.motifCell[1]);
    return cell >= FESTIVE.motifCell[0];
  });
  if (fits.length === 0) return null;
  const weight = (m: MotifKind): number => FESTIVE.motifWeights[m] ?? 1;
  let pick = k * fits.reduce((a, m) => a + weight(m), 0);
  for (const m of fits) {
    pick -= weight(m);
    if (pick < 0) return m;
  }
  return fits[fits.length - 1]!;
}

/**
 * Christmas lights on a waterfront building: bulbs along its roofline, now and then strings down its front
 * corners, and on many a picture in lights on its front face. Which buildings get them, and what, is decided from
 * where they stand, as with the outlines, so the city is the same as before. All of it goes into the festive
 * points layer.
 */
function festiveLights(b: Builder, s: LightSurfaces, h: number, outlined: boolean): void {
  const f = b.festive;
  if (!f || b.festiveChance <= 0 || h < FESTIVE.minHeight) return;
  const k = hash3(b.originX * 0.913 + 3.7, h * 1.71, b.originZ * 1.137 - 2.1);
  if (k >= b.festiveChance) return;
  const pick = (salt: number): number => hash3(b.originX + salt, h * 0.37 + salt, b.originZ - salt * 1.7);
  const F = FESTIVE;
  f.placement = b.glow.placement;
  const scheme = ROOF_SCHEMES[Math.floor(pick(1) * ROOF_SCHEMES.length) % ROOF_SCHEMES.length]!;
  const phase = pick(2) * 30;

  // The roofline: a string of bulbs right round the top, unless an outline is already there.
  if (!outlined) {
    const { plan, cz, y } = s.roof;
    let n = 0;
    for (let i = 0; i < plan.length; i++) {
      const [ax, az] = plan[i]!;
      const [bx, bz] = plan[(i + 1) % plan.length]!;
      const steps = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / F.roofSpacing));
      for (let j = 0; j < steps; j++) {
        const t = j / steps;
        const color = scheme[n % scheme.length]!;
        f.bulb(ax + (bx - ax) * t, y + 0.12, cz + az + (bz - az) * t, F.roofBulb, color, 0.95, FestiveMode.chase, phase, F.chaseRate, n++);
      }
    }
  }

  const fr = s.front;
  if (!fr) {
    f.placement = null;
    return;
  }
  const zAt = (y: number): number => fr.z + ((fr.zTop - fr.z) * (y - fr.y0)) / Math.max(0.01, fr.y1 - fr.y0) + F.standOff;
  const hwAt = (y: number): number => fr.hw + ((fr.hwTop - fr.hw) * (y - fr.y0)) / Math.max(0.01, fr.y1 - fr.y0);

  // Strings down the two front corners.
  if (pick(3) < F.cornerShare) {
    const color = scheme[0]!;
    let n = 0;
    for (let y = fr.y1; y > fr.y0; y -= F.dropSpacing) {
      for (const side of [1, -1]) f.bulb(side * (hwAt(y) + 0.08), y, zAt(y), F.dropBulb, color, 0.85, FestiveMode.chase, phase, F.chaseRate, n);
      n++;
    }
  }

  // A picture in lights on the front face, near the top.
  if (pick(4) < F.motifShare) {
    const fw = 2 * Math.min(fr.hw, fr.hwTop) - F.motifMargin;
    const fh = fr.y1 - fr.y0;
    const kind = pickMotif(pick(5), fw, fh);
    if (kind) {
      const motif = MOTIFS[kind];
      const cell = Math.min(fw / motif.width, (fh * F.motifShareOfFace) / motif.height, F.motifCell[1]);
      const bottom = fr.y1 - Math.max(0.8, fh * 0.08) - motif.height * cell;
      const rate = F.motifRate * (0.8 + 0.4 * pick(6));
      for (const bulb of motif.bulbs) {
        const y = bottom + bulb.y * cell;
        f.bulb(bulb.x * cell, y, zAt(y) + 0.02, cell * (bulb.big ? F.motifBulb * 1.5 : F.motifBulb), bulb.color, bulb.big ? 1 : 0.9, FestiveMode.glow, phase, rate, bulb.y);
      }
      b.festiveMotifs?.push(kind);
    }
  }
  f.placement = null;
}
