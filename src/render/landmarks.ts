import * as THREE from "three";
import type { Builder, BuildingRecord } from "./building-kit";
import { COLORS, SIZES } from "./config";
import { addFaceGlow, addFacadeWindows, loftFaces, randomStyle, type Face } from "./facade";
import { chamferedSquare, loftGeometry, polygonOutline, prim, ring, stripGeometry } from "./geometry";
import { litEdge } from "./outline";

/**
 * The landmarks, each built from its real silhouette in a few dozen triangles. Every one is drawn at the origin,
 * with local +z towards the camera, and placed by the skyline. Detail at night comes from light, so each has:
 * a lit curtain wall (`addFaceGlow`) over its faces, then the lines that make it recognisable, drawn in the
 * plane of the face (`faceStripes`, `faceBands`, `xBraces`) or towards the camera (`litEdge`).
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const WHITE = 0xf4f6ff;
const WARM_WHITE = 0xfff0d0;
const GOLD = 0xf2c46a;
const WARM = 0xffd9a0;
const COOL = 0xc8d6ff;

// --- Lines on faces --------------------------------------------------------------------------

/** The part of a face between two heights, measured separately on its left and right edges. */
function subFace(face: Face, bottomLeft: number, bottomRight: number, top = Infinity): Face | null {
  const at = (lo: THREE.Vector3, hi: THREE.Vector3, y: number): THREE.Vector3 => {
    const t = Math.min(1, Math.max(0, (y - lo.y) / Math.max(1e-6, hi.y - lo.y)));
    return lo.clone().lerp(hi, t);
  };
  const bl = at(face.bl, face.tl, bottomLeft);
  const br = at(face.br, face.tr, bottomRight);
  const tl = at(face.bl, face.tl, Math.min(top, face.tl.y));
  const tr = at(face.br, face.tr, Math.min(top, face.tr.y));
  if (tl.y - bl.y < 0.5 && tr.y - br.y < 0.5) return null;
  return { ...face, bl, br, tl, tr };
}

/** A lit line in the plane of a face, standing just off it. */
function faceLine(b: Builder, face: Face, p: THREE.Vector3, q: THREE.Vector3, width: number, color: number, brightness: number): void {
  const lift = face.normal.clone().multiplyScalar(0.07);
  const along = q.clone().sub(p);
  const side = new THREE.Vector3().crossVectors(along, face.normal).normalize();
  b.glow.strip(p.clone().add(lift), q.clone().add(lift), width, side, color, brightness);
}

/** `count` vertical lit lines across a face, following its taper. Two IFC's ribs, ICC's fins. */
function faceStripes(b: Builder, face: Face, count: number, width: number, color: number, brightness: number): void {
  for (let k = 1; k <= count; k++) {
    const u = k / (count + 1);
    faceLine(b, face, face.bl.clone().lerp(face.br, u), face.tl.clone().lerp(face.tr, u), width, color, brightness);
  }
}

/** Horizontal lit bands across a face every `spacing` units of height. Central Plaza's light bands. */
function faceBands(b: Builder, face: Face, spacing: number, width: number, color: number, brightness: number): void {
  const h = face.tl.y - face.bl.y;
  for (let y = spacing; y < h - 0.3; y += spacing) {
    const t = y / h;
    faceLine(b, face, face.bl.clone().lerp(face.tl, t), face.br.clone().lerp(face.tr, t), width, color, brightness);
  }
}

/** A frame round a face and an X in every section of it, about `sectionHeight` tall. Bank of China's braces. */
function xBraces(b: Builder, face: Face, sectionHeight: number, width: number, color: number, brightness: number): void {
  const h = Math.max(face.tl.y - face.bl.y, face.tr.y - face.br.y);
  const sections = Math.max(1, Math.round(h / sectionHeight));
  const left = (t: number): THREE.Vector3 => face.bl.clone().lerp(face.tl, t);
  const right = (t: number): THREE.Vector3 => face.br.clone().lerp(face.tr, t);
  faceLine(b, face, face.bl, face.tl, width, color, brightness);
  faceLine(b, face, face.br, face.tr, width, color, brightness);
  for (let i = 0; i < sections; i++) {
    const t0 = i / sections;
    const t1 = (i + 1) / sections;
    faceLine(b, face, left(t0), right(t1), width, color, brightness);
    faceLine(b, face, right(t0), left(t1), width, color, brightness);
    faceLine(b, face, left(t1), right(t1), width * 0.9, color, brightness);
  }
}

/** A closed loop of lit lines through a ring of points, turned towards the camera. */
function loop(b: Builder, points: readonly THREE.Vector3[], width: number, color: number, brightness = 1): void {
  for (let i = 0; i < points.length; i++) litEdge(b.glow, points[i]!, points[(i + 1) % points.length]!, width, color, brightness);
}

/** Lit curtain wall and window grid over every face between two rings. */
function litFaces(
  b: Builder,
  lo: readonly THREE.Vector3[],
  hi: readonly THREE.Vector3[],
  glow: number,
  bottom: number,
  top: number,
  each?: (face: Face) => void,
  minWidth = 1.6,
): Face[] {
  const faces = loftFaces(lo, hi, minWidth);
  for (const face of faces) {
    addFaceGlow(b.glow, face, glow, bottom, top);
    each?.(face);
  }
  return faces;
}

/** A podium: a lit box with bands of shop windows. */
function podium(b: Builder, x: number, z: number, w: number, h: number, d: number, color: number, glow = WARM): void {
  b.body.add(prim.box(w, h, d), color, { x, y: h / 2, z });
  const r = ring(
    [
      [w / 2, d / 2],
      [w / 2, -d / 2],
      [-w / 2, -d / 2],
      [-w / 2, d / 2],
    ],
    0,
    1,
    x,
    z,
  );
  const top = r.map((p) => p.clone().setY(h));
  litFaces(b, r, top, glow, 0.42, 0.34, (face) =>
    addFacadeWindows(b.glow, face, randomStyle(b.rng, { bands: true, lit: 0.95, floorOn: 1, tint: 0xfff2d0 }), b.rng),
  );
}

/** Points reflected in the water down the front of a tower, so it casts a shimmer. */
function mirrorColumn(b: Builder, x: number, z: number, heights: readonly number[], color: number, width = 1.4): void {
  for (const y of heights) b.mirror({ x, y, z, width, color, strength: 0.9, always: true });
}

// --- Two IFC ---------------------------------------------------------------------------------

/**
 * Two IFC: a slender square tower with cut corners that tapers gently, steps in four times near the top, and ends
 * in a crown of eight fins leaning inwards. White ribs run up every face; the setbacks and the crown are gold.
 * It is the tallest building in the scene.
 */
export function twoIfc(b: Builder, x: number, z: number): BuildingRecord {
  const top = SIZES.twoIfcHeight;
  podium(b, x, z - 1.5, 17, 5, 13, COLORS.ifc);

  const plan = (a: number): [number, number][] => chamferedSquare(a, a * 0.3);
  const levels: readonly (readonly [number, number])[] = [
    [5, 5.6],
    [56, 5.0],
    [62, 4.5],
    [67, 3.9],
    [72, 3.3],
    [76, 2.8],
  ];
  const rings = levels.map(([y, a]) => ring(plan(a), y, 1, x, z));
  b.body.add(loftGeometry(rings), COLORS.ifc);

  for (let k = 0; k < rings.length - 1; k++) {
    const upper = k >= 1;
    litFaces(b, rings[k]!, rings[k + 1]!, WHITE, upper ? 0.36 : 0.4, upper ? 0.32 : 0.28, (face) => {
      const wide = face.bl.distanceTo(face.br) > 3;
      faceStripes(b, face, wide ? 4 : 1, 0.17, WHITE, 0.9);
    }, 1);
    // Each setback is a lit line: white low down, gold in the crown.
    loop(b, rings[k + 1]!, 0.26, k + 1 >= 3 ? GOLD : WHITE, 0.95);
  }

  // The crown: eight fins standing round the roof and leaning in. The fins in the middle of each face are tallest.
  const fins = plan(3.2);
  fins.forEach(([px, pz], i) => {
    const out = new THREE.Vector2(px, pz).normalize();
    const tangent = new THREE.Vector2(-out.y, out.x);
    const tipY = i % 2 === 0 ? top : top - 3;
    const base = new THREE.Vector2(px, pz);
    const tip = base.clone().multiplyScalar(0.55);
    const rect = (c: THREE.Vector2, w: number, d: number, y: number): THREE.Vector3[] => [
      v(x + c.x + tangent.x * w + out.x * d, y, z + c.y + tangent.y * w + out.y * d),
      v(x + c.x - tangent.x * w + out.x * d, y, z + c.y - tangent.y * w + out.y * d),
      v(x + c.x - tangent.x * w - out.x * d, y, z + c.y - tangent.y * w - out.y * d),
      v(x + c.x + tangent.x * w - out.x * d, y, z + c.y + tangent.y * w - out.y * d),
    ];
    b.body.add(loftGeometry([rect(base, 0.28, 0.7, 72), rect(tip, 0.1, 0.18, tipY)]), COLORS.ifc);
    litEdge(b.glow, v(x + base.x, 72, z + base.y), v(x + tip.x, tipY, z + tip.y), 0.3, GOLD, 1);
  });
  mirrorColumn(b, x, z + 5.6, [20, 34, 48, 62], WHITE);
  b.mirror({ x, y: 74, z: z + 3.5, width: 1.6, color: GOLD, strength: 1.1, always: true });

  return { kind: "landmark", name: "Two IFC", x, z, halfWidth: 8.5, height: top };
}

/** One IFC: the shorter neighbour of Two IFC, the same family: cut corners, white ribs, a stepped gold crown. */
export function oneIfc(b: Builder, x: number, z: number): BuildingRecord {
  const plan = (a: number): [number, number][] => chamferedSquare(a, a * 0.28);
  const levels: readonly (readonly [number, number])[] = [
    [0, 4.3],
    [39, 4.0],
    [39.3, 3.4],
    [42.5, 3.3],
    [42.8, 2.6],
    [45.5, 2.5],
  ];
  const rings = levels.map(([y, a]) => ring(plan(a), y, 1, x, z));
  b.body.add(loftGeometry(rings), COLORS.ifc);
  for (const k of [0, 2, 4]) {
    litFaces(b, rings[k]!, rings[k + 1]!, WHITE, 0.36, 0.26, (face) => {
      if (face.bl.distanceTo(face.br) > 3) faceStripes(b, face, k === 0 ? 3 : 2, 0.16, WHITE, 0.85);
    }, 1);
  }
  loop(b, rings[1]!, 0.26, GOLD);
  loop(b, rings[3]!, 0.26, GOLD);
  loop(b, rings[5]!, 0.26, GOLD);
  b.body.add(prim.cyl(0.05, 0.1, 1.6, 4), COLORS.metal, { x, y: 46.3, z });
  b.glow.gem(x, 47.2, z, 0.3, 0xe0463c);
  mirrorColumn(b, x, z + 4.3, [16, 30], WHITE, 1.1);
  return { kind: "landmark", name: "One IFC", x, z, halfWidth: 4.3, height: 47.2 };
}

// --- Bank of China Tower ---------------------------------------------------------------------

/**
 * Bank of China Tower: a square plan cut along its diagonals into four triangular shafts. Each shaft stops at a
 * different height under a sloping glass top, and the tallest carries two masts. The X-braces of the frame are
 * white lines on every face the camera sees, including the inner faces the lower shafts expose.
 */
export function bankOfChina(b: Builder, x: number, z: number): BuildingRecord {
  const w = 5.2;
  const slope = 4.5;
  const base = 3;
  b.body.add(prim.box(w * 2 + 3, base, w * 2 + 3), COLORS.stone, { x, y: base / 2, z });

  type P = readonly [number, number];
  const C: P = [0, 0];
  const shafts: { readonly name: string; readonly pts: readonly [P, P, P]; readonly h: number }[] = [
    { name: "front", pts: [[-w, w], [w, w], C], h: 24 },
    { name: "right", pts: [[w, w], [w, -w], C], h: 32 },
    { name: "left", pts: [[-w, -w], [-w, w], C], h: 39 },
    { name: "back", pts: [[w, -w], [-w, -w], C], h: 46 },
  ];
  const isCentre = (p: P): boolean => p[0] === 0 && p[1] === 0;
  const topY = (p: P, h: number): number => (isCentre(p) ? h : h - slope);
  const key = (p: P, q: P): string => [p, q].map((r) => r.join(",")).sort().join("|");
  const owner = new Map<string, number>();
  shafts.forEach((s, i) => {
    for (let k = 0; k < 3; k++) {
      const e = key(s.pts[k]!, s.pts[(k + 1) % 3]!);
      if (owner.has(e)) owner.set(e + "#2", i);
      else owner.set(e, i);
    }
  });
  const neighbour = (i: number, p: P, q: P): number | null => {
    const e = key(p, q);
    const a = owner.get(e);
    const c = owner.get(e + "#2");
    if (a === undefined || c === undefined) return null;
    return a === i ? c : a;
  };

  shafts.forEach((s, i) => {
    const lo = s.pts.map((p) => v(x + p[0], base, z + p[1]));
    const hi = s.pts.map((p) => v(x + p[0], topY(p, s.h), z + p[1]));
    b.body.add(loftGeometry([lo, hi]), COLORS.bankOfChina);

    for (const face of loftFaces(lo, hi, 1)) {
      // Which corners of the shaft this face runs between, and the shaft on its other side, if any.
      const pts = s.pts;
      const match = (q: THREE.Vector3): P => pts.find((p) => Math.abs(x + p[0] - q.x) < 1e-3 && Math.abs(z + p[1] - q.z) < 1e-3)!;
      const pl = match(face.bl);
      const pr = match(face.br);
      const other = neighbour(i, pl, pr);
      let shown: Face | null = face;
      if (other !== null) {
        const o = shafts[other]!;
        // An inner face shows only above the top of the shaft that shares it.
        if (o.h >= s.h) continue;
        shown = subFace(face, topY(pl, o.h), topY(pr, o.h));
      }
      if (!shown) continue;
      addFaceGlow(b.glow, shown, 0x7f96cc, 0.22, 0.14);
      xBraces(b, shown, 8.5, 0.34, WHITE, 0.95);
    }
    // The sloping top is outlined.
    loop(b, hi, 0.3, WHITE, 0.95);
  });

  // Two masts on the highest shaft.
  const mastBase = 46 - slope * 0.4;
  for (const sx of [-1.3, 1.3]) {
    b.body.add(prim.cyl(0.07, 0.18, 7, 4), COLORS.metal, { x: x + sx, y: mastBase + 3.5, z: z - 1.8 });
    b.glow.gem(x + sx, mastBase + 7, z - 1.8, 0.3, 0xe0463c);
  }
  mirrorColumn(b, x, z + w, [8, 16], WHITE, 1.2);
  return { kind: "landmark", name: "Bank of China Tower", x, z, halfWidth: w + 1.5, height: mastBase + 7 };
}

// --- Central Plaza ---------------------------------------------------------------------------

/** A triangle with its corners cut off: six corners, the long walls facing front, right-back and left-back. */
function cutTriangle(radius: number, cut: number): [number, number][] {
  const corners = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map((a) => [Math.cos(a) * radius, Math.sin(a) * radius] as const);
  const out: [number, number][] = [];
  for (let i = 0; i < 3; i++) {
    const p = corners[i]!;
    const prev = corners[(i + 2) % 3]!;
    const next = corners[(i + 1) % 3]!;
    out.push([p[0] + (prev[0] - p[0]) * cut, p[1] + (prev[1] - p[1]) * cut]);
    out.push([p[0] + (next[0] - p[0]) * cut, p[1] + (next[1] - p[1]) * cut]);
  }
  return out;
}

/**
 * Central Plaza: a triangular tower with cut corners, gold glass banded with light, a roof of three steps under a
 * pyramid, and a tall spire.
 */
export function centralPlaza(b: Builder, x: number, z: number): BuildingRecord {
  const total = 52;
  const plan = cutTriangle(7.4, 0.14);
  const at = (y: number, s: number): THREE.Vector3[] => ring(plan, y, s, x, z);
  podium(b, x, z, 15, 3, 13, COLORS.stone);
  const shaft = [at(3, 1), at(36, 0.96)];
  const roof = [at(36, 0.96), at(36.3, 0.84), at(38.2, 0.84), at(38.5, 0.71), at(40.4, 0.71), at(40.7, 0.58), at(42.6, 0.58), at(47, 0.08)];
  b.body.add(loftGeometry(shaft, false), COLORS.landmark);
  b.body.add(loftGeometry(roof), COLORS.roofMetal);

  litFaces(b, shaft[0]!, shaft[1]!, 0xffe4b0, 0.4, 0.3, (face) => faceBands(b, face, 2.4, 0.22, GOLD, 0.6), 1);
  // The steps of the roof, lit gold, white, gold, and the corners of the pyramid up to the spire.
  loop(b, roof[0]!, 0.3, GOLD);
  loop(b, roof[2]!, 0.3, WARM_WHITE);
  loop(b, roof[4]!, 0.3, GOLD);
  loop(b, roof[6]!, 0.3, WARM_WHITE);
  for (const p of roof[6]!) litEdge(b.glow, p, v(x, 47, z), 0.2, GOLD, 0.8);
  b.body.add(prim.cyl(0.06, 0.18, total - 47, 4), COLORS.metal, { x, y: 47 + (total - 47) / 2, z });
  litEdge(b.glow, v(x, 47, z), v(x, total, z), 0.16, WARM_WHITE, 0.9);
  b.glow.gem(x, total, z, 0.35, 0xe0463c);
  mirrorColumn(b, x, z + 3.7, [10, 22, 34], GOLD);
  return { kind: "landmark", name: "Central Plaza", x, z, halfWidth: 7, height: total };
}

// --- Hong Kong Observation Wheel -------------------------------------------------------------

/**
 * The Observation Wheel: two lit rims tied by spokes, gondolas hung between them, an A-frame of four legs and a
 * low pavilion at its foot. It stands on the Central waterfront facing the harbour.
 */
export function observationWheel(b: Builder): BuildingRecord {
  const radius = 8;
  const hubY = radius + 2.4;
  const segments = 32;
  const rimZ = 0.7;

  b.body.add(prim.box(16, 2.2, 6), COLORS.stone, { y: 1.1, z: -1 });
  for (const face of loftFaces(
    ring([[8, 2], [8, -4], [-8, -4], [-8, 2]], 0),
    ring([[8, 2], [8, -4], [-8, -4], [-8, 2]], 2.2),
  )) {
    addFaceGlow(b.glow, face, WARM, 0.45, 0.35);
  }
  // A-frame: two legs in front of the wheel and two behind, meeting at the hub.
  for (const lz of [rimZ + 0.9, -rimZ - 0.9]) {
    for (const side of [-1, 1]) {
      const foot = v(side * 5, 2.2, lz * 1.6);
      const hub = v(0, hubY, lz);
      const mid = foot.clone().add(hub).multiplyScalar(0.5);
      const len = foot.distanceTo(hub);
      b.body.add(prim.box(0.5, len, 0.5), 0x3a4256, {
        x: mid.x,
        y: mid.y,
        z: mid.z,
        rz: Math.atan2(hub.x - foot.x, hub.y - foot.y) * -1,
        rx: Math.atan2(hub.z - foot.z, hub.y - foot.y),
      });
    }
  }
  b.body.add(prim.cyl(0.9, 0.9, rimZ * 2 + 1.6, 10), 0x4a5266, { y: hubY, rx: Math.PI / 2 });

  const point = (i: number, r: number, zz: number): THREE.Vector3 => {
    const a = (i / segments) * Math.PI * 2;
    return v(Math.cos(a) * r, hubY + Math.sin(a) * r, zz);
  };
  for (const zz of [rimZ, -rimZ]) {
    for (let i = 0; i < segments; i++) litEdge(b.glow, point(i, radius, zz), point(i + 1, radius, zz), zz > 0 ? 0.5 : 0.36, WARM_WHITE, zz > 0 ? 1 : 0.7);
  }
  for (let i = 0; i < segments; i += 2) litEdge(b.glow, point(i, radius * 0.9, rimZ), v(0, hubY, rimZ), 0.12, WARM_WHITE, 0.5);
  // Gondolas: lit cabins hanging between the rims.
  const cabins = 20;
  for (let i = 0; i < cabins; i++) {
    const p = point((i / cabins) * segments, radius + 0.1, 0);
    b.glow.quad(v(p.x - 0.5, p.y - 0.85, rimZ + 0.15), v(p.x + 0.5, p.y - 0.85, rimZ + 0.15), v(p.x + 0.5, p.y - 0.05, rimZ + 0.15), v(p.x - 0.5, p.y - 0.05, rimZ + 0.15), i % 4 === 0 ? GOLD : 0xffe6b0, [0.95, 0.95, 0.95, 0.95]);
    if (p.y < hubY) b.mirror({ x: p.x, y: p.y, z: rimZ, width: 0.9, color: GOLD, strength: 0.8, always: true });
  }
  b.glow.gem(0, hubY + radius + 0.9, 0, 0.3, 0xe0463c);
  return { kind: "attraction", name: "Observation Wheel", x: 0, z: 0, halfWidth: radius, height: hubY + radius + 0.6 };
}

// --- Kowloon landmarks -----------------------------------------------------------------------

/** A square with its corners notched in: twelve corners. ICC's plan. */
function notchedSquare(a: number, n: number): [number, number][] {
  const m = a - n;
  return [
    [a, -m],
    [a, m],
    [m, m],
    [m, a],
    [-m, a],
    [-m, m],
    [-a, m],
    [-a, -m],
    [-m, -m],
    [-m, -a],
    [m, -a],
    [m, -m],
  ];
}

/**
 * ICC, the International Commerce Centre: a square tower with notched corners, a base that flares out, a gentle
 * taper, and a crown that curves up into a sloping, sail-like top, higher on the side that faces Two IFC.
 * Lit blue-white, with fins of light up every face and up the four notches.
 */
export function icc(b: Builder, x: number, z: number): BuildingRecord {
  const top = SIZES.iccHeight;
  podium(b, x, z + 2, 20, 5, 15, COLORS.icc, 0xffe6b8);
  // `tilt` lifts the back of a ring (local -z, towards the harbour) and drops its front.
  const at = (a: number, n: number, y: number, tilt = 0): THREE.Vector3[] =>
    notchedSquare(a, n).map(([px, pz]) => v(x + px, y + tilt * (-pz / a), z + pz));
  const rings = [at(6.8, 1.7, 5), at(5.6, 1.4, 10), at(5.0, 1.25, 64), at(4.7, 1.15, 71), at(4.2, 1.05, 74.5, 1.2), at(3.4, 0.85, top - 2.5, 2.5)];
  b.body.add(loftGeometry(rings), COLORS.icc);
  for (let k = 0; k < rings.length - 1; k++) {
    litFaces(b, rings[k]!, rings[k + 1]!, COOL, k === 0 ? 0.42 : 0.38, 0.28, (face) => {
      if (face.bl.distanceTo(face.br) > 3) faceStripes(b, face, k < 2 ? 4 : 3, 0.15, 0xe8f0ff, 0.85);
    });
  }
  // Light up the four notches, and round the sail.
  const notches = [2, 5, 8, 11].map((i) => i);
  for (const i of notches) litEdge(b.glow, rings[1]![i]!, rings[3]![i]!, 0.22, 0xe8f0ff, 0.9);
  // The sloping sail of the crown catches the light: a glow over its top, brightest at its high back edge.
  const sail = rings[5]!;
  const sc = sail.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / sail.length);
  const lift = new THREE.Vector3(0, 0.06, 0);
  for (let i = 0; i < sail.length; i++) {
    const p = sail[i]!;
    const q = sail[(i + 1) % sail.length]!;
    const glowAt = (r: THREE.Vector3): number => 0.25 + 0.3 * ((r.y - (top - 5)) / 5);
    b.glow.tri(sc.clone().add(lift), q.clone().add(lift), p.clone().add(lift), COOL, [glowAt(sc), glowAt(q), glowAt(p)]);
  }
  loop(b, rings[5]!, 0.3, 0xe8f0ff, 1);
  loop(b, rings[3]!, 0.22, 0xe8f0ff, 0.8);
  return { kind: "landmark", name: "ICC", x, z, halfWidth: 10, height: top };
}

/**
 * Harbour City: a long mall along Canton Road with five towers of different heights standing on it. The Ocean
 * Terminal pier that runs out into the harbour is built by the skyline, in world coordinates.
 */
export function harbourCity(b: Builder, x: number, z: number): BuildingRecord {
  const length = 34;
  const ph = 7;
  podium(b, x, z, length, ph, 10, COLORS.stone);
  const towers = [
    { dx: -13.5, h: 30, w: 5.5, crown: GOLD },
    { dx: -6.5, h: 38, w: 6, crown: WARM_WHITE },
    { dx: 0.5, h: 42, w: 6.2, crown: GOLD },
    { dx: 7.5, h: 34, w: 5.6, crown: WARM_WHITE },
    { dx: 14, h: 26, w: 5.2, crown: GOLD },
  ];
  let tallest = ph;
  for (const t of towers) {
    const plan = chamferedSquare(t.w / 2, 0.6);
    const lo = ring(plan, ph, 1, x + t.dx, z);
    const hi = ring(plan, t.h, 1, x + t.dx, z);
    b.body.add(loftGeometry([lo, hi]), COLORS.landmark);
    const style = randomStyle(b.rng, { lit: 0.9, floorOn: 0.97, bands: false, tint: 0xffe6a8 });
    litFaces(b, lo, hi, WARM, 0.3, 0.22, (face) => addFacadeWindows(b.glow, face, style, b.rng), 1);
    loop(b, hi, 0.28, t.crown, 0.95);
    b.glow.gem(x + t.dx, t.h + 1, z, 0.3, 0xe0463c);
    tallest = Math.max(tallest, t.h + 1);
  }
  return { kind: "landmark", name: "Harbour City", x, z, halfWidth: length / 2, height: tallest };
}

/**
 * The Hong Kong Cultural Centre: two windowless wings in cream tile under roofs that sweep up in a curve, the
 * concert hall and the grand theatre, joined by a low block. Floodlit warm.
 */
export function culturalCentre(b: Builder, x: number, z: number): BuildingRecord {
  const wing = (cx: number, halfW: number, halfD: number, low: number, high: number): number => {
    const steps = 5;
    const left: THREE.Vector3[] = [];
    const right: THREE.Vector3[] = [];
    // The roof rises from the front (towards the camera) to the back, steeper at the back: a ski-slope curve.
    const roofY = (t: number): number => low + (high - low) * t * t;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const zz = z + halfD - t * halfD * 2;
      left.push(v(x + cx - halfW, roofY(t), zz));
      right.push(v(x + cx + halfW, roofY(t), zz));
    }
    const outline = [...left, ...[...right].reverse()];
    const bottom = outline.map((p) => p.clone().setY(0));
    b.body.add(loftGeometry([bottom, outline], false), COLORS.cream);
    b.body.add(stripGeometry(left, right, new THREE.Vector3(0, 1, 0)), COLORS.cream);
    for (const face of loftFaces(bottom, outline, 1)) addFaceGlow(b.glow, face, WARM, 0.5, 0.38);
    // Floodlight on the curved roof, brighter towards its high back edge, and a lit ridge.
    const lift = new THREE.Vector3(0, 0.06, 0);
    for (let i = 0; i < steps; i++) {
      const s0 = 0.2 + 0.25 * (i / steps);
      const s1 = 0.2 + 0.25 * ((i + 1) / steps);
      b.glow.quad(left[i]!.clone().add(lift), right[i]!.clone().add(lift), right[i + 1]!.clone().add(lift), left[i + 1]!.clone().add(lift), 0xe8d8b0, [s0, s0, s1, s1]);
    }
    litEdge(b.glow, left[steps]!, right[steps]!, 0.3, WARM, 0.95);
    return high;
  };
  const a = wing(-6, 6, 4.8, 4, 11.5);
  const c = wing(8, 4.5, 4, 3.5, 9);
  b.body.add(prim.box(5, 3.5, 6), COLORS.stone, { x: x + 1, y: 1.75, z });
  return { kind: "landmark", name: "Cultural Centre", x, z, halfWidth: 13, height: Math.max(a, c) };
}

/**
 * K11 MUSEA: a rounded, wavy building that steps back in planted terraces, lit warm inside, with gold fins on its
 * face and a green lit edge to every terrace.
 */
export function k11Musea(b: Builder, x: number, z: number): BuildingRecord {
  const outline = (r: number): [number, number][] =>
    polygonOutline(14, r, 0, 1.3, 1).map(([px, pz], i) => {
      const wave = 1 + 0.06 * Math.sin(i * 1.9);
      return [px * wave, pz * wave];
    });
  const tiers = [
    { y0: 0, y1: 7, r: 6.2 },
    { y0: 7.25, y1: 12.5, r: 5.3 },
    { y0: 12.75, y1: 17, r: 4.4 },
    { y0: 17.25, y1: 20.5, r: 3.4 },
  ];
  let prevTop: THREE.Vector3[] | null = null;
  for (const t of tiers) {
    const lo = ring(outline(t.r), t.y0, 1, x, z);
    const hi = ring(outline(t.r * 0.97), t.y1, 1, x, z);
    if (prevTop) b.body.add(loftGeometry([prevTop, lo], false), COLORS.landmark);
    b.body.add(loftGeometry([lo, hi]), COLORS.landmark);
    const style = randomStyle(b.rng, { lit: 0.9, floorOn: 1, bands: true, tint: 0xfff0c8 });
    litFaces(b, lo, hi, WARM, 0.42, 0.32, (face) => {
      addFacadeWindows(b.glow, face, style, b.rng);
      faceStripes(b, face, 1, 0.16, GOLD, 0.85);
    }, 1.2);
    loop(b, hi, 0.34, 0x58e08a, 0.9);
    prevTop = hi;
  }
  return { kind: "landmark", name: "K11 MUSEA", x, z, halfWidth: 8, height: 20.5 };
}

/**
 * The Peninsula Hong Kong: the cream, H-shaped 1928 hotel with two wings reaching towards the harbour under
 * hipped roofs, and the slim tower behind it with the round helipad on top, all floodlit warm with gold at the
 * rooflines.
 */
export function peninsulaHotel(b: Builder, x: number, z: number): BuildingRecord {
  const blocks = [
    { cx: 0, cz: 0, w: 12, d: 6, h: 9 },
    { cx: -7.5, cz: -4.5, w: 4.5, d: 13, h: 9 },
    { cx: 7.5, cz: -4.5, w: 4.5, d: 13, h: 9 },
  ];
  for (const blk of blocks) {
    const plan: [number, number][] = [
      [blk.w / 2, blk.d / 2],
      [blk.w / 2, -blk.d / 2],
      [-blk.w / 2, -blk.d / 2],
      [-blk.w / 2, blk.d / 2],
    ];
    const lo = ring(plan, 0, 1, x + blk.cx, z + blk.cz);
    const hi = ring(plan, blk.h, 1, x + blk.cx, z + blk.cz);
    b.body.add(loftGeometry([lo, hi]), COLORS.cream);
    // A hipped roof: the footprint rising to a short ridge along the long side.
    const ridgeW = Math.max(0.2, blk.w / 2 - Math.min(blk.w, blk.d) / 2);
    const ridgeD = Math.max(0.2, blk.d / 2 - Math.min(blk.w, blk.d) / 2);
    const ridge: [number, number][] = [
      [ridgeW, ridgeD],
      [ridgeW, -ridgeD],
      [-ridgeW, -ridgeD],
      [-ridgeW, ridgeD],
    ];
    b.body.add(loftGeometry([ring(plan, blk.h, 1.04, x + blk.cx, z + blk.cz), ring(ridge, blk.h + 2.4, 1, x + blk.cx, z + blk.cz)]), COLORS.stone);
    const style = randomStyle(b.rng, { lit: 0.95, floorOn: 1, bands: false, tint: 0xffe6a8, pitchX: 1.6, pitchY: 1.9 });
    litFaces(b, lo, hi, WARM, 0.5, 0.4, (face) => addFacadeWindows(b.glow, face, style, b.rng), 1);
    loop(b, hi, 0.3, GOLD, 0.95);
  }
  // The tower behind, with its helipad.
  const plan = chamferedSquare(4.2, 0.8);
  const lo = ring(plan, 0, 1, x, z + 7);
  const hi = ring(plan, 28, 1, x, z + 7);
  b.body.add(loftGeometry([lo, hi]), COLORS.cream);
  const style = randomStyle(b.rng, { lit: 0.92, floorOn: 1, bands: false, tint: 0xffe6a8 });
  litFaces(b, lo, hi, WARM, 0.44, 0.34, (face) => addFacadeWindows(b.glow, face, style, b.rng), 1);
  loop(b, hi, 0.3, GOLD);
  loop(b, ring(polygonOutline(12, 2.6), 28.15, 1, x, z + 7), 0.26, WARM_WHITE, 0.95);
  return { kind: "landmark", name: "The Peninsula", x, z, halfWidth: 10, height: 28.2 };
}
