import * as THREE from "three";
import type { Builder, BuildingRecord } from "./building-kit";
import { COLORS, SIZES } from "./config";
import { addFaceGlow, addFacadeWindows, boxFaces, randomStyle, type Face } from "./facade";
import { gableGeometry, prim, triPrismGeometry } from "./geometry";
import { litEdge, litRect, litRing } from "./outline";

const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** White for the Bank of China's braces and the wheel's spokes, gold for crowns. */
const WHITE = 0xfff0d0;
const GOLD = 0xf2c46a;

// --- Two IFC ---------------------------------------------------------------------------------

/**
 * Two IFC: a tall slim tower that tapers a little, then narrows faster into a sloped crown with
 * stepped tiers and a spire. It is the tallest building in the scene.
 */
export function twoIfc(b: Builder, x: number, z: number): BuildingRecord {
  const podiumH = 5.5;
  const baseHalf = 5.6;
  const shaftTop = 62;
  const shaftTopHalf = 4.5;
  const slopeTop = 70;
  const slopeTopHalf = 3.2;
  const top = SIZES.twoIfcHeight;

  // Podium, shaft and sloped upper part. The body is lit by the scene lights.
  b.body.add(prim.box(16, podiumH, 14), COLORS.ifc, { x, y: podiumH / 2, z });
  b.body.add(prim.box(16.3, 0.35, 14.3), COLORS.buildingTop, { x, y: podiumH + 0.17, z });
  b.body.add(prim.cyl(shaftTopHalf * SQRT2, baseHalf * SQRT2, shaftTop - podiumH, 4), COLORS.ifc, {
    x,
    y: podiumH + (shaftTop - podiumH) / 2,
    z,
    ry: Math.PI / 4,
  });
  b.body.add(prim.cyl(slopeTopHalf * SQRT2, shaftTopHalf * SQRT2, slopeTop - shaftTop, 4), COLORS.ifc, {
    x,
    y: shaftTop + (slopeTop - shaftTop) / 2,
    z,
    ry: Math.PI / 4,
  });

  // The crown: three narrowing tiers, a cone and a mast.
  const tiers = [
    { y0: 70, y1: 74, half: 2.7 },
    { y0: 74, y1: 77.4, half: 1.95 },
    { y0: 77.4, y1: 80, half: 1.25 },
  ];
  for (const t of tiers) {
    b.body.add(prim.box(t.half * 2, t.y1 - t.y0, t.half * 2), COLORS.buildingTop, {
      x,
      y: (t.y0 + t.y1) / 2,
      z,
    });
  }
  b.body.add(prim.cone(1.0, 2.8, 4), COLORS.metal, { x, y: 80 + 1.4, z, ry: Math.PI / 4 });
  b.body.add(prim.cyl(0.05, 0.12, top - 82.8, 4), COLORS.metal, {
    x,
    y: 82.8 + (top - 82.8) / 2,
    z,
  });
  b.glow.gem(x, top, z, 0.4, 0xe0463c);

  // Lit windows, brighter than the rest of the skyline so the tower stands out.
  const style = randomStyle(b.rng, { lit: 0.82, floorOn: 0.94, bands: false, tint: 0xf2d48a });
  const shaftFaces = boxFaces(x, z, podiumH + 0.6, shaftTop - 0.3, baseHalf, baseHalf, shaftTopHalf, shaftTopHalf);
  const slopeFaces = boxFaces(x, z, shaftTop + 0.2, slopeTop - 0.2, shaftTopHalf, shaftTopHalf, slopeTopHalf, slopeTopHalf);
  // The tower is lit from inside like a lantern: a warm white curtain wall under the window grid.
  for (const face of [...shaftFaces, ...slopeFaces]) addFaceGlow(b.glow, face, 0xffeec0, 0.42, 0.26);
  for (const face of [...shaftFaces, ...slopeFaces]) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  for (const face of boxFaces(x, z, 0.8, podiumH - 0.3, 8, 7)) {
    addFaceGlow(b.glow, face, 0xffe0a0, 0.4, 0.34);
    addFacadeWindows(b.glow, face, { ...style, bands: true, lit: 0.7 }, b.rng, b.windowLights);
  }

  // Lit crown: a gold line up each corner, and a ring on every tier. This is what makes the top read as IFC.
  const corners: [number, number][] = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (const [sx, sz] of corners) {
    litEdge(b.glow, v(x + sx * 2.7, 70, z + sz * 2.7), v(x + sx * 1.25, 80, z + sz * 1.25), 0.32, GOLD, 0.95);
  }
  for (const t of tiers) litRing(b.glow, x, z, t.y1, t.half, GOLD, 0.3);
  litRing(b.glow, x, z, slopeTop, slopeTopHalf, GOLD, 0.3);
  // A thin lit line up the corner of the shaft, so the tall tower reads from far away.
  litEdge(b.glow, v(x + baseHalf + 0.1, podiumH, z + baseHalf + 0.1), v(x + shaftTopHalf + 0.1, shaftTop, z + shaftTopHalf + 0.1), 0.24, 0xf2d48a, 0.7);

  // The gold crown is mirrored in the water.
  b.mirror({ x, y: 74, z: z + 3, width: 1.6, color: GOLD, strength: 1.2, always: true });

  return { kind: "landmark", name: "Two IFC", x, z, halfWidth: 8, height: top };
}

/** One IFC: the shorter neighbour of Two IFC. A flat-topped tower with a stepped roof. */
export function oneIfc(b: Builder, x: number, z: number): BuildingRecord {
  const height = 44;
  const half = 4.2;
  b.body.add(prim.box(half * 2, height, half * 2), COLORS.ifc, { x, y: height / 2, z });
  b.body.add(prim.box(half * 2 + 0.4, 0.4, half * 2 + 0.4), COLORS.buildingTop, { x, y: height + 0.2, z });
  b.body.add(prim.box(half * 1.2, 2.2, half * 1.2), COLORS.buildingTop, { x, y: height + 0.4 + 1.1, z });
  const top = height + 2.6;
  const style = randomStyle(b.rng, { lit: 0.72, floorOn: 0.9, bands: false, tint: 0xfff2d0 });
  for (const face of boxFaces(x, z, 0.8, height - 0.3, half, half)) {
    addFaceGlow(b.glow, face, 0xffeec0, 0.38, 0.24);
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  litRing(b.glow, x, z, height + 0.2, half + 0.2, GOLD, 0.3);
  b.glow.gem(x, top + 0.3, z, 0.3, 0xe0463c);
  return { kind: "landmark", name: "One IFC", x, z, halfWidth: half, height: top + 0.3 };
}

// --- Bank of China Tower ---------------------------------------------------------------------

/**
 * Bank of China Tower: four triangular columns rising from a square base, each to a different
 * height, with two masts on the tallest. Its X-braces are suggested with lit lines on every wall.
 */
export function bankOfChina(b: Builder, x: number, z: number): BuildingRecord {
  const w = 4.9;
  const tallest = 46;
  // Heights of the front (+z), right (+x), left (-x) and back (-z) columns.
  const hFront = tallest * 0.5;
  const hRight = tallest * 0.68;
  const hLeft = tallest * 0.84;
  const hBack = tallest;

  const podiumH = 3;
  b.body.add(prim.box(w * 2 + 3, podiumH, w * 2 + 3), COLORS.bankOfChina, { x, y: podiumH / 2, z });
  const column = (height: number, ry: number): void => {
    b.body.add(triPrismGeometry(w * 2, height), COLORS.bankOfChina, { x, y: 0, z, ry });
  };
  column(hFront, 0);
  column(hRight, Math.PI / 2);
  column(hLeft, -Math.PI / 2);
  column(hBack, Math.PI);

  // Two masts on the highest column, with red lights.
  for (const sx of [-1.1, 1.1]) {
    b.body.add(prim.cyl(0.07, 0.16, 6, 4), COLORS.metal, { x: x + sx, y: hBack + 3, z: z - 1.2 });
    b.glow.gem(x + sx, hBack + 6, z - 1.2, 0.3, 0xe0463c);
  }

  // A few windows, fewer than elsewhere so the braces can be seen.
  const style = randomStyle(b.rng, { lit: 0.38, floorOn: 0.85, bands: false, tint: 0xfff2d0 });
  const walls: [Face, number][] = [
    [boxFaces(x, z, 0.8, hFront - 0.3, w, w)[0]!, hFront],
    [boxFaces(x, z, 0.8, hRight - 0.3, w, w)[1]!, hRight],
    [boxFaces(x, z, 0.8, hLeft - 0.3, w, w)[2]!, hLeft],
  ];
  // Silver-blue glass, lit from inside.
  for (const [face] of walls) addFaceGlow(b.glow, face, 0xb8ccf0, 0.34, 0.2);
  for (const [face] of walls) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);

  // X-braces: in every 10 units of height, a pair of lit diagonals across the wall.
  const off = 0.1;
  const brace = (a: THREE.Vector3, c: THREE.Vector3): void => litEdge(b.glow, a, c, 0.3, WHITE, 0.8);
  const crossWall = (h: number, point: (t: number, y: number) => THREE.Vector3): void => {
    const sections = Math.max(2, Math.round(h / 10));
    const step = (h - 1) / sections;
    for (let i = 0; i < sections; i++) {
      const y0 = 1 + i * step;
      const y1 = y0 + step;
      brace(point(-1, y0), point(1, y1));
      brace(point(1, y0), point(-1, y1));
      litEdge(b.glow, point(-1, y1), point(1, y1), 0.26, WHITE, 0.7);
    }
  };
  crossWall(hFront, (t, y) => v(x + t * w, y, z + w + off));
  crossWall(hRight, (t, y) => v(x + w + off, y, z - t * w));
  crossWall(hLeft, (t, y) => v(x - w - off, y, z + t * w));

  // Lit vertical edges at the corners of the square.
  litEdge(b.glow, v(x + w + off, 1, z + w + off), v(x + w + off, Math.min(hFront, hRight), z + w + off), 0.3, WHITE, 0.85);
  litEdge(b.glow, v(x - w - off, 1, z + w + off), v(x - w - off, Math.min(hFront, hLeft), z + w + off), 0.3, WHITE, 0.85);

  return { kind: "landmark", name: "Bank of China Tower", x, z, halfWidth: w + 1.5, height: hBack + 6 };
}

// --- Central Plaza ---------------------------------------------------------------------------

/** A wall of a triangular tower as a window face. The corners are in the plan, y is added here. */
function triangleWall(
  a: readonly [number, number],
  c: readonly [number, number],
  y0: number,
  y1: number,
  centre: readonly [number, number],
): Face {
  const mid: [number, number] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const out = new THREE.Vector3(mid[0] - centre[0], 0, mid[1] - centre[1]).normalize();
  // Put the right-hand corner on the right as seen from outside (looking against the normal).
  const right = new THREE.Vector3().crossVectors(v(0, 1, 0), out);
  const toC = v(c[0] - a[0], 0, c[1] - a[1]);
  const [left, rightPt] = toC.dot(right) > 0 ? [a, c] : [c, a];
  const bl = v(left[0], y0, left[1]);
  const br = v(rightPt[0], y0, rightPt[1]);
  const facesHarbour = out.z > 0.8;
  return { bl, br, tl: v(left[0], y1, left[1]), tr: v(rightPt[0], y1, rightPt[1]), normal: out, facesHarbour };
}

/**
 * Central Plaza: a tower with a triangular plan, a stepped pyramid roof and a tall spire.
 * Its crown is lit in changing colours, like the real one.
 */
export function centralPlaza(b: Builder, x: number, z: number): BuildingRecord {
  const total = 52;
  const side = 11.4;
  const r = side / SQRT3; // distance from the middle to each corner
  const shaftTop = 37;

  // Flat wall faces +z, the point faces away from the viewer.
  const b0: [number, number] = [x - side / 2, z + r / 2];
  const b1: [number, number] = [x + side / 2, z + r / 2];
  const b2: [number, number] = [x, z - r];
  const centre: [number, number] = [x, z];

  b.body.add(prim.cyl(r, r, shaftTop, 3), COLORS.landmark, { x, y: shaftTop / 2, z, ry: Math.PI });

  // The roof: three narrowing steps and a pointed top, then the spire.
  const steps = [
    { y0: 37, y1: 40, scale: 0.8 },
    { y0: 40, y1: 43, scale: 0.58 },
  ];
  for (const s of steps) {
    b.body.add(prim.cyl(r * s.scale, r * s.scale, s.y1 - s.y0, 3), COLORS.roofMetal, {
      x,
      y: (s.y0 + s.y1) / 2,
      z,
      ry: Math.PI,
    });
  }
  b.body.add(prim.cone(r * 0.4, 6, 3), COLORS.roofMetal, { x, y: 43 + 3, z, ry: Math.PI });
  b.body.add(prim.cyl(0.06, 0.16, total - 49, 4), COLORS.metal, { x, y: 49 + (total - 49) / 2, z });
  b.glow.gem(x, total, z, 0.35, 0xe0463c);

  const style = randomStyle(b.rng, { lit: 0.68, floorOn: 0.9, bands: false, tint: 0xfff2d0 });
  const walls: [readonly [number, number], readonly [number, number]][] = [
    [b0, b1],
    [b1, b2],
    [b2, b0],
  ];
  for (const [p, q] of walls) {
    const wall = triangleWall(p, q, 0.8, shaftTop - 0.3, centre);
    addFaceGlow(b.glow, wall, 0xffeec0, 0.38, 0.24);
    addFacadeWindows(b.glow, wall, style, b.rng, b.windowLights);
  }

  // Lit crown in three colours, one for each step, plus a lit line up the spire.
  const ring = (scale: number, y: number, color: number): void => {
    const s = scale * 1.02;
    const pts: [number, number][] = [
      [x - (side / 2) * s, z + (r / 2) * s],
      [x + (side / 2) * s, z + (r / 2) * s],
      [x, z - r * s],
    ];
    for (let i = 0; i < 3; i++) {
      const p = pts[i]!;
      const q = pts[(i + 1) % 3]!;
      litEdge(b.glow, v(p[0], y, p[1]), v(q[0], y, q[1]), 0.34, color, 1);
    }
  };
  ring(1, shaftTop, GOLD);
  ring(0.8, 40, WHITE);
  ring(0.58, 43, GOLD);
  // Corner lines of the roof pyramid.
  for (const p of [b0, b1, b2]) {
    const px = x + (p[0] - x) * 0.4;
    const pz = z + (p[1] - z) * 0.4;
    litEdge(b.glow, v(p[0], shaftTop, p[1]), v(px, 49, pz), 0.24, WHITE, 0.8);
  }

  // The lit crown is mirrored in the water.
  b.mirror({ x, y: 40, z: z + r / 2, width: 1.4, color: WHITE, strength: 1.1, always: true });
  b.mirror({ x: x + 2, y: 43, z: z + r / 2, width: 1.0, color: GOLD, strength: 1.0, always: true });

  return { kind: "landmark", name: "Central Plaza", x, z, halfWidth: side / 2, height: total };
}

// --- Hong Kong Observation Wheel -------------------------------------------------------------

/**
 * The Observation Wheel: two support legs, a lit rim, spokes and lit cabins. It faces the harbour and
 * stands on the Central waterfront in front of the buildings.
 */
export function observationWheel(b: Builder): BuildingRecord {
  const x = 0;
  const z = 0;
  const radius = 8;
  const hubY = radius + 2.2;
  const rimColor = WHITE;
  const segments = 28;

  // A low pier and two legs that meet at the hub.
  b.body.add(prim.box(17, 0.8, 5.5), COLORS.metal, { x, y: 0.4, z });
  const legLen = Math.hypot(5.2, hubY);
  const lean = Math.atan2(5.2, hubY);
  for (const side of [-1, 1]) {
    b.body.add(prim.box(0.55, legLen, 0.55), COLORS.roofMetal, {
      x: x + side * 2.6,
      y: hubY / 2,
      z,
      rz: side * lean,
    });
  }
  b.body.add(prim.cyl(0.7, 0.7, 1.0, 8), COLORS.roofMetal, { x, y: hubY, z, rx: Math.PI / 2 });

  // Lit rim, alternating gold and cyan.
  const point = (i: number, rad = radius): THREE.Vector3 => {
    const a = (i / segments) * Math.PI * 2;
    return v(x + Math.cos(a) * rad, hubY + Math.sin(a) * rad, z + 0.4);
  };
  for (let i = 0; i < segments; i++) {
    litEdge(b.glow, point(i), point(i + 1), 0.34, i % 7 === 0 ? GOLD : rimColor, 0.9);
  }
  // Inner ring and spokes, dimmer.
  const inner = radius * 0.72;
  for (let i = 0; i < segments; i++) {
    litEdge(b.glow, point(i, inner), point(i + 1, inner), 0.14, rimColor, 0.5);
  }
  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const p = point((i / spokes) * segments, radius);
    litEdge(b.glow, v(x, hubY, z + 0.4), p, 0.12, rimColor, 0.45);
  }
  // Cabins: small lit diamonds on the rim.
  const cabins = 14;
  for (let i = 0; i < cabins; i++) {
    const p = point((i / cabins) * segments + 0.5, radius + 0.55);
    b.glow.diamond(p.x, p.y, p.z + 0.2, 0.5, i % 3 === 0 ? GOLD : WHITE, 0.95);
    // The water mirrors the lowest cabins.
    if (p.y < hubY + 1) {
      b.mirror({ x: p.x, y: p.y, z: p.z, width: 0.9, color: GOLD, strength: 0.8 });
    }
  }
  b.glow.gem(x, hubY + radius + 1.2, z, 0.3, 0xe0463c);

  return {
    kind: "attraction",
    name: "Observation Wheel",
    x,
    z,
    halfWidth: radius,
    height: hubY + radius + 0.55 + 0.5,
  };
}

// --- Kowloon landmarks -----------------------------------------------------------------------
//
// These stand on the Kowloon shore, and the camera sees them from the land side. They are drawn with their
// +z side towards the camera (the placement turns them), so +z is the face with the windows.

const COOL_WHITE = 0xe8f0ff;
const WARM = 0xffe0a8;

/**
 * ICC, the International Commerce Centre in West Kowloon: a slender glass tower with a stepped crown, lit
 * blue-white. It faces Two IFC across the narrowest part of the harbour.
 */
export function icc(b: Builder, x: number, z: number): BuildingRecord {
  const podiumH = 5;
  const baseHalf = 4.4;
  const topHalf = 3.6;
  const shaftTop = 68;
  const top = SIZES.iccHeight;

  b.body.add(prim.box(17, podiumH, 13), COLORS.icc, { x, y: podiumH / 2, z });
  b.body.add(prim.cyl(topHalf * SQRT2, baseHalf * SQRT2, shaftTop - podiumH, 4), COLORS.icc, {
    x,
    y: podiumH + (shaftTop - podiumH) / 2,
    z,
    ry: Math.PI / 4,
  });
  const tiers = [
    { y0: 68, y1: 73, half: 3.0 },
    { y0: 73, y1: 77, half: 2.3 },
    { y0: 77, y1: 79.4, half: 1.5 },
  ];
  for (const t of tiers) {
    b.body.add(prim.box(t.half * 2, t.y1 - t.y0, t.half * 2), COLORS.buildingTop, { x, y: (t.y0 + t.y1) / 2, z });
  }
  b.body.add(prim.cyl(0.05, 0.12, top - 79.4, 4), COLORS.metal, { x, y: 79.4 + (top - 79.4) / 2, z });
  b.glow.gem(x, top, z, 0.4, 0xe0463c);

  const style = randomStyle(b.rng, { lit: 0.86, floorOn: 0.97, bands: false, tint: COOL_WHITE });
  const shaft = boxFaces(x, z, podiumH + 0.5, shaftTop - 0.3, baseHalf, baseHalf, topHalf, topHalf);
  for (const face of shaft) {
    addFaceGlow(b.glow, face, 0xb0c8ff, 0.4, 0.26);
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  for (const face of boxFaces(x, z, 0.8, podiumH - 0.3, 8.5, 6.5)) {
    addFaceGlow(b.glow, face, 0xffe0a0, 0.36, 0.3);
    addFacadeWindows(b.glow, face, { ...style, bands: true }, b.rng, b.windowLights);
  }
  // The crown is lit in white, and a faint line runs up each corner.
  for (const t of tiers) litRing(b.glow, x, z, t.y1, t.half, COOL_WHITE, 0.3);
  return { kind: "landmark", name: "ICC", x, z, halfWidth: 8.5, height: top };
}

/**
 * Harbour City: a long warm-lit podium along the west coast of Tsim Sha Tsui with three towers standing on it.
 * It is drawn along x, 56 units long.
 */
export function harbourCity(b: Builder, x: number, z: number): BuildingRecord {
  const podiumH = 6;
  const length = 27;
  b.body.add(prim.box(length, podiumH, 9), COLORS.stone, { x, y: podiumH / 2, z });
  b.body.add(prim.box(length + 0.4, 0.4, 9.4), COLORS.buildingTop, { x, y: podiumH + 0.2, z });
  const towers = [
    { dx: -9, h: 34, w: 6 },
    { dx: 0, h: 40, w: 6 },
    { dx: 9, h: 29, w: 6.4 },
  ];
  let tallest = podiumH;
  for (const t of towers) {
    b.body.add(prim.box(t.w, t.h - podiumH, t.w), COLORS.landmark, { x: x + t.dx, y: podiumH + (t.h - podiumH) / 2, z });
    b.body.add(prim.box(t.w + 0.3, 0.4, t.w + 0.3), COLORS.buildingTop, { x: x + t.dx, y: t.h + 0.2, z });
    b.glow.gem(x + t.dx, t.h + 1.2, z, 0.3, 0xe0463c);
    tallest = Math.max(tallest, t.h + 0.4);
    const style = randomStyle(b.rng, { lit: 0.9, floorOn: 0.97, bands: false, tint: 0xffe6a8 });
    for (const face of boxFaces(x + t.dx, z, podiumH + 0.4, t.h - 0.3, t.w / 2, t.w / 2)) {
      addFaceGlow(b.glow, face, 0xffe0a0, 0.3, 0.2);
      addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
    }
  }
  // The podium is a shopping mall: bands of bright windows.
  for (const face of boxFaces(x, z, 0.8, podiumH - 0.3, length / 2, 4.5)) {
    addFaceGlow(b.glow, face, WARM, 0.42, 0.34);
    addFacadeWindows(b.glow, face, randomStyle(b.rng, { bands: true, lit: 0.95, floorOn: 1, tint: 0xfff2d0 }), b.rng, b.windowLights);
  }
  return { kind: "landmark", name: "Harbour City", x, z, halfWidth: length / 2, height: tallest };
}

/**
 * The Hong Kong Cultural Centre: a wide, low, windowless building in warm stone under two long sloping roofs,
 * on the southern tip of Tsim Sha Tsui next to the clock tower.
 */
export function culturalCentre(b: Builder, x: number, z: number): BuildingRecord {
  const w = 13;
  const d = 8;
  const h = 5;
  b.body.add(prim.box(w, h, d), COLORS.stone, { x, y: h / 2, z });
  // Two long roofs, each a slope, side by side.
  b.body.add(gableGeometry(w, 4, d * 0.55), COLORS.cream, { x, y: h, z: z - d * 0.22 });
  b.body.add(gableGeometry(w, 3, d * 0.45), COLORS.cream, { x, y: h, z: z + d * 0.26 });
  // Floodlit stone: the faces are washed with warm light.
  for (const face of boxFaces(x, z, 0.3, h, w / 2, d / 2)) addFaceGlow(b.glow, face, WARM, 0.46, 0.34);
  litRect(b.glow, x, z, h + 0.25, w / 2, d / 2, WARM, 0.4, 0.9);
  return { kind: "landmark", name: "Cultural Centre", x, z, halfWidth: w / 2, height: h + 4 };
}

/**
 * K11 MUSEA: a stepped museum-mall with planted terraces, lit warm inside and green on its terraces.
 */
export function k11Musea(b: Builder, x: number, z: number): BuildingRecord {
  const tiers = [
    { half: 6, h: 8 },
    { half: 4.8, h: 7 },
    { half: 3.4, h: 6 },
  ];
  let y = 0;
  const style = randomStyle(b.rng, { lit: 0.92, floorOn: 1, bands: false, tint: 0xfff0c8 });
  for (const t of tiers) {
    b.body.add(prim.box(t.half * 2, t.h, t.half * 2), COLORS.landmark, { x, y: y + t.h / 2, z });
    for (const face of boxFaces(x, z, y + 0.4, y + t.h - 0.3, t.half, t.half)) {
      addFaceGlow(b.glow, face, WARM, 0.4, 0.3);
      addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
    }
    y += t.h;
    // The terrace on top of each tier is planted, and lit green.
    litRect(b.glow, x, z, y + 0.15, t.half, t.half, 0x58e08a, 0.5, 0.85);
  }
  return { kind: "landmark", name: "K11 MUSEA", x, z, halfWidth: 6, height: y };
}

/**
 * The Peninsula Hong Kong: a cream hotel, a tall central block with two lower wings and hipped roofs,
 * lit warm and floodlit gold at the roofline.
 */
export function peninsulaHotel(b: Builder, x: number, z: number): BuildingRecord {
  const blocks = [
    { dx: 0, w: 12, d: 7, h: 15 },
    { dx: -9.5, w: 6, d: 6, h: 11 },
    { dx: 9.5, w: 6, d: 6, h: 11 },
  ];
  let top = 0;
  for (const blk of blocks) {
    b.body.add(prim.box(blk.w, blk.h, blk.d), COLORS.cream, { x: x + blk.dx, y: blk.h / 2, z });
    // A hipped roof: a low four-sided pyramid.
    const roofH = 2.6;
    b.body.add(prim.cone(Math.max(blk.w, blk.d) * 0.62, roofH, 4), COLORS.stone, {
      x: x + blk.dx,
      y: blk.h + roofH / 2,
      z,
      ry: Math.PI / 4,
    });
    top = Math.max(top, blk.h + roofH);
    const style = randomStyle(b.rng, { lit: 0.92, floorOn: 1, bands: false, tint: 0xffe6a8, pitchX: 1.7, pitchY: 1.9 });
    for (const face of boxFaces(x + blk.dx, z, 0.5, blk.h - 0.3, blk.w / 2, blk.d / 2)) {
      addFaceGlow(b.glow, face, WARM, 0.46, 0.36);
      addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
    }
    litRect(b.glow, x + blk.dx, z, blk.h + 0.2, blk.w / 2, blk.d / 2, GOLD, 0.34, 0.95);
  }
  return { kind: "landmark", name: "The Peninsula", x, z, halfWidth: 15, height: top };
}
