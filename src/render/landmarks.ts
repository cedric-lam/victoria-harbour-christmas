import * as THREE from "three";
import type { Builder, BuildingRecord } from "./building-kit";
import { COLORS, PLACEMENT, SIZES, SYMPHONY_COLORS } from "./config";
import { addFacadeWindows, boxFaces, randomStyle, type Face } from "./facade";
import { prim, triPrismGeometry } from "./geometry";
import { litEdge, litRing } from "./outline";

const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Pale blue-white for the Bank of China's braces and the wheel's spokes. */
const PALE = 0xcfeee6;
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
  for (const face of [...shaftFaces, ...slopeFaces]) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  for (const face of boxFaces(x, z, 0.8, podiumH - 0.3, 8, 7)) {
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
  b.windowLights.push({ x, y: 74, z: z + 3, width: 1.6, color: GOLD, strength: 1.2, always: true });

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
  const style = randomStyle(b.rng, { lit: 0.72, floorOn: 0.9, bands: false, tint: 0xa8e0d0 });
  for (const face of boxFaces(x, z, 0.8, height - 0.3, half, half)) {
    addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);
  }
  litRing(b.glow, x, z, height + 0.2, half + 0.2, SYMPHONY_COLORS[0], 0.3);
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
  const style = randomStyle(b.rng, { lit: 0.38, floorOn: 0.85, bands: false, tint: 0xa8e0d0 });
  const walls: [Face, number][] = [
    [boxFaces(x, z, 0.8, hFront - 0.3, w, w)[0]!, hFront],
    [boxFaces(x, z, 0.8, hRight - 0.3, w, w)[1]!, hRight],
    [boxFaces(x, z, 0.8, hLeft - 0.3, w, w)[2]!, hLeft],
  ];
  for (const [face] of walls) addFacadeWindows(b.glow, face, style, b.rng, b.windowLights);

  // X-braces: in every 10 units of height, a pair of lit diagonals across the wall.
  const off = 0.1;
  const brace = (a: THREE.Vector3, c: THREE.Vector3): void => litEdge(b.glow, a, c, 0.3, PALE, 0.8);
  const crossWall = (h: number, point: (t: number, y: number) => THREE.Vector3): void => {
    const sections = Math.max(2, Math.round(h / 10));
    const step = (h - 1) / sections;
    for (let i = 0; i < sections; i++) {
      const y0 = 1 + i * step;
      const y1 = y0 + step;
      brace(point(-1, y0), point(1, y1));
      brace(point(1, y0), point(-1, y1));
      litEdge(b.glow, point(-1, y1), point(1, y1), 0.26, PALE, 0.7);
    }
  };
  crossWall(hFront, (t, y) => v(x + t * w, y, z + w + off));
  crossWall(hRight, (t, y) => v(x + w + off, y, z - t * w));
  crossWall(hLeft, (t, y) => v(x - w - off, y, z + t * w));

  // Lit vertical edges at the corners of the square.
  litEdge(b.glow, v(x + w + off, 1, z + w + off), v(x + w + off, Math.min(hFront, hRight), z + w + off), 0.3, PALE, 0.85);
  litEdge(b.glow, v(x - w - off, 1, z + w + off), v(x - w - off, Math.min(hFront, hLeft), z + w + off), 0.3, PALE, 0.85);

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

  const style = randomStyle(b.rng, { lit: 0.68, floorOn: 0.9, bands: false, tint: 0xa8e0d0 });
  const walls: [readonly [number, number], readonly [number, number]][] = [
    [b0, b1],
    [b1, b2],
    [b2, b0],
  ];
  for (const [p, q] of walls) {
    addFacadeWindows(b.glow, triangleWall(p, q, 0.8, shaftTop - 0.3, centre), style, b.rng, b.windowLights);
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
  ring(1, shaftTop, SYMPHONY_COLORS[2]);
  ring(0.8, 40, SYMPHONY_COLORS[1]);
  ring(0.58, 43, SYMPHONY_COLORS[0]);
  // Corner lines of the roof pyramid.
  for (const p of [b0, b1, b2]) {
    const px = x + (p[0] - x) * 0.4;
    const pz = z + (p[1] - z) * 0.4;
    litEdge(b.glow, v(p[0], shaftTop, p[1]), v(px, 49, pz), 0.24, PALE, 0.8);
  }

  // The coloured crown is mirrored in the water: pink and green.
  b.windowLights.push({ x, y: 40, z: z + r / 2, width: 1.4, color: SYMPHONY_COLORS[1], strength: 1.2, always: true });
  b.windowLights.push({ x: x + 2, y: 43, z: z + r / 2, width: 1.0, color: SYMPHONY_COLORS[0], strength: 1.0, always: true });

  return { kind: "landmark", name: "Central Plaza", x, z, halfWidth: side / 2, height: total };
}

// --- Hong Kong Observation Wheel -------------------------------------------------------------

/**
 * The Observation Wheel: two support legs, a lit rim, spokes and lit cabins. It faces the harbour and
 * stands on the Central waterfront in front of the buildings.
 */
export function observationWheel(b: Builder): BuildingRecord {
  const { x, z } = PLACEMENT.wheel;
  const radius = 8;
  const hubY = radius + 2.2;
  const rimColor = 0x7fe6e0;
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
    b.glow.diamond(p.x, p.y, p.z + 0.2, 0.5, i % 3 === 0 ? GOLD : 0xcfeee6, 0.95);
    // The water mirrors the lowest cabins.
    if (p.y < hubY + 1) {
      b.windowLights.push({ x: p.x, y: p.y, z: p.z, width: 0.9, color: GOLD, strength: 0.8 });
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
