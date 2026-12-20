import * as THREE from "three";
import type { Builder, BuildingRecord } from "./building-kit";
import { COLORS, MARQUEE, SIZES, WHEEL } from "./config";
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
/** Dark glass with a little of the night sky in it: the faces of the towers that carry light text. */
const DARK_GLASS = 0x7f93c4;

/** True for a face that looks at the camera (local +z), where the light text runs. */
const facesFront = (face: Face): boolean => face.normal.z > 0.9;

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
  // Every lit outline of a landmark also changes colour during the Symphony of Lights.
  b.show?.ring(points, width);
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
/** Two IFC's plan: a square of half-width `a` at each height, between which it tapers. */
const TWO_IFC_LEVELS: readonly (readonly [number, number])[] = [
  [5, 5.6],
  [56, 5.0],
  [62, 4.5],
  [67, 3.9],
  [72, 3.3],
  [76, 2.8],
];

/** Two IFC's half-width at height y, for the fireworks that leave its sides. */
export function twoIfcHalfWidthAt(y: number): number {
  const L = TWO_IFC_LEVELS;
  if (y <= L[0]![0]) return L[0]![1];
  for (let i = 0; i < L.length - 1; i++) {
    const [y0, a0] = L[i]!;
    const [y1, a1] = L[i + 1]!;
    if (y <= y1) return a0 + ((a1 - a0) * (y - y0)) / (y1 - y0);
  }
  return L[L.length - 1]![1];
}

export function twoIfc(b: Builder, x: number, z: number): BuildingRecord {
  const top = SIZES.twoIfcHeight;
  podium(b, x, z - 1.5, 17, 5, 13, COLORS.ifc);

  const plan = (a: number): [number, number][] => chamferedSquare(a, a * 0.3);
  const levels = TWO_IFC_LEVELS;
  const rings = levels.map(([y, a]) => ring(plan(a), y, 1, x, z));
  b.body.add(loftGeometry(rings), COLORS.ifc);

  // Dark glass up the shaft, where the light text runs down the front; the setbacks brighten towards the crown.
  const glass: readonly (readonly [number, number, number])[] = [
    [DARK_GLASS, 0.07, 0.06],
    [DARK_GLASS, 0.16, 0.18],
    [WHITE, 0.26, 0.32],
    [WHITE, 0.42, 0.55],
    [WHITE, 0.6, 0.8],
  ];
  for (let k = 0; k < rings.length - 1; k++) {
    const [color, lo, hi] = glass[k]!;
    litFaces(b, rings[k]!, rings[k + 1]!, color, lo, hi, (face) => {
      if (k === 0 && facesFront(face)) return;
      const wide = face.bl.distanceTo(face.br) > 3;
      faceStripes(b, face, wide ? 4 : 1, 0.17, WHITE, k === 0 ? 0.5 : 0.8);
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
    litEdge(b.glow, v(x + base.x, 72, z + base.y), v(x + tip.x, tipY, z + tip.y), 0.42, WARM_WHITE, 1);
  });
  // The crown glows: a bright lantern of light inside the fins, from the top setback to near the tips.
  const lantern = ring(plan(2.9), 76, 1, x, z);
  const apex = v(x, top - 2, z);
  for (let i = 0; i < lantern.length; i++) {
    b.glow.tri(lantern[i]!, lantern[(i + 1) % lantern.length]!, apex, WARM_WHITE, [0.95, 0.95, 0.7]);
  }
  mirrorColumn(b, x, z + 5.6, [20, 34, 48], 0x9fb8ff);
  mirrorColumn(b, x, z + 3.2, [80], WARM_WHITE, 1.8);
  // The light text, stacked down the front of the long tapering shaft below the setbacks.
  const T = MARQUEE.twoIfc;
  b.marquee?.("Two IFC", [rings[0]!, rings[1]!], T.bottom, T.top, T.color, T.phase);
  b.show?.beam(v(x, top - 4, z));
  b.show?.beam(v(x, 74, z), true);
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
  b.show?.beam(v(x, 44, z - 1.8));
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
 * Central Plaza (中環廣場): a triangular tower with cut corners, dark gold glass with faint floor bands, pairs of
 * bright gold light strips running up each face, a roof of three steps under a glowing pyramid, and a long spire
 * lit blue-white at its tip.
 */
export function centralPlaza(b: Builder, x: number, z: number): BuildingRecord {
  const total = 54;
  const plan = cutTriangle(7.4, 0.14);
  const at = (y: number, s: number): THREE.Vector3[] => ring(plan, y, s, x, z);
  podium(b, x, z, 15, 3, 13, COLORS.stone);
  const shaft = [at(3, 1), at(36, 0.96)];
  const roof = [at(36, 0.96), at(36.3, 0.84), at(38.2, 0.84), at(38.5, 0.71), at(40.4, 0.71), at(40.7, 0.58), at(42.6, 0.58), at(47, 0.08)];
  b.body.add(loftGeometry(shaft, false), COLORS.landmark);
  b.body.add(loftGeometry(roof), COLORS.roofMetal);

  litFaces(b, shaft[0]!, shaft[1]!, 0xd8b880, 0.2, 0.16, (face) => {
    faceBands(b, face, 2.4, 0.2, GOLD, 0.3);
    if (face.bl.distanceTo(face.br) < 5) return;
    // The gold strips: a pair inside each corner, in a tall upper run and a shorter one lower down.
    for (const [from, to] of [[0.55, 0.97], [0.17, 0.45]] as const) {
      const part = subFace(face, 3 + 33 * from, 3 + 33 * from, 3 + 33 * to);
      if (part) for (const u of [0.13, 0.19, 0.81, 0.87]) {
        faceLine(b, part, part.bl.clone().lerp(part.br, u), part.tl.clone().lerp(part.tr, u), 0.34, 0xffc94a, 1);
      }
    }
  }, 1);
  // The steps of the roof, lit gold, white, gold, and the corners of the pyramid up to the spire.
  loop(b, roof[0]!, 0.3, GOLD);
  loop(b, roof[2]!, 0.3, WARM_WHITE);
  loop(b, roof[4]!, 0.3, GOLD);
  loop(b, roof[6]!, 0.3, WARM_WHITE);
  for (const p of roof[6]!) litEdge(b.glow, p, v(x, 47, z), 0.2, GOLD, 0.8);
  // The pyramid glows gold.
  const pyramid = roof[6]!;
  for (let i = 0; i < pyramid.length; i++) {
    b.glow.tri(pyramid[i]!, pyramid[(i + 1) % pyramid.length]!, v(x, 47, z), GOLD, [0.5, 0.5, 0.7]);
  }
  // The long spire: warm white low down, blue-white towards the tip.
  b.body.add(prim.cyl(0.06, 0.2, total - 47, 4), COLORS.metal, { x, y: 47 + (total - 47) / 2, z });
  litEdge(b.glow, v(x, 47, z), v(x, 50.5, z), 0.18, WARM_WHITE, 0.9);
  litEdge(b.glow, v(x, 50.5, z), v(x, total, z), 0.16, COOL, 1);
  b.glow.gem(x, total, z, 0.35, COOL);
  mirrorColumn(b, x, z + 3.7, [10, 22, 34], GOLD);
  b.show?.beam(v(x, 46, z));
  b.show?.beam(v(x, 42, z), true);
  return { kind: "landmark", name: "Central Plaza", x, z, halfWidth: 7, height: total };
}

// --- Hong Kong Observation Wheel -------------------------------------------------------------

/**
 * The Observation Wheel: two lit rims tied by spokes, gondolas hung between them, an A-frame of four legs and a
 * low pavilion at its foot. It stands on the Central waterfront facing the harbour.
 */
export function observationWheel(b: Builder): BuildingRecord {
  const { radius, hubY, rimZ } = WHEEL;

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

  // The rims, spokes and gondolas turn, so they are built by `wheel.ts` in the moving layer. The water still
  // mirrors the lower gondolas, where they always are.
  const segments2 = 20;
  for (let i = 0; i < segments2; i++) {
    const a = (i / segments2) * Math.PI * 2;
    const p = v(Math.cos(a) * (radius + 0.1), hubY + Math.sin(a) * (radius + 0.1), 0);
    if (p.y < hubY) b.mirror({ x: p.x, y: p.y, z: rimZ, width: 0.9, color: GOLD, strength: 0.8, always: true });
  }
  b.glow.gem(0, hubY + 0.2, rimZ + 1.0, 0.25, 0xffe6a8);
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
    // Dark glass on the shaft, where the light text runs down the front; the flared base and the crown stay lit.
    const shaft = k === 1 || k === 2;
    litFaces(b, rings[k]!, rings[k + 1]!, shaft ? DARK_GLASS : COOL, shaft ? 0.16 : k === 0 ? 0.42 : 0.38, shaft ? 0.12 : 0.28, (face) => {
      if (shaft && facesFront(face)) return;
      if (face.bl.distanceTo(face.br) > 3) faceStripes(b, face, k < 2 ? 4 : 3, 0.15, 0xe8f0ff, shaft ? 0.5 : 0.85);
    });
  }
  // The light text, stacked down the front of the shaft below the crown.
  const T = MARQUEE.icc;
  b.marquee?.("ICC", [rings[1]!, rings[2]!, rings[3]!], T.bottom, T.top, T.color, T.phase);
  // Light up the four notches, and round the sail.
  const notches = [2, 5, 8, 11].map((i) => i);
  for (const i of notches) litEdge(b.glow, rings[1]![i]!, rings[3]![i]!, 0.22, 0xe8f0ff, 0.7);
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
  b.show?.beam(v(x, top - 1, z));
  b.show?.beam(v(x, top - 3, z), true);
  return { kind: "landmark", name: "ICC", x, z, halfWidth: 10, height: top };
}

// --- Shared plans ------------------------------------------------------------------------------

/** A rectangle, `hw` by `hd` half-sizes, with its corners cut back by `c`. */
function rectPlan(hw: number, hd: number, c = 0): [number, number][] {
  if (c <= 0) {
    return [
      [hw, hd],
      [hw, -hd],
      [-hw, -hd],
      [-hw, hd],
    ];
  }
  return chamferedSquare(1, c).map(([px, pz]) => [px * hw, pz * hd]);
}

/**
 * A rounded rectangle with no corners: a superellipse through `n` points. `roundness` 1 is an ellipse; lower
 * values are squarer. The Henderson's plan.
 */
function roundedPlan(hw: number, hd: number, n: number, roundness: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push([hw * Math.sign(c) * Math.abs(c) ** roundness, hd * Math.sign(s) * Math.abs(s) ** roundness]);
  }
  return out;
}

/** The ring between two rings at height y, for lines and bands part-way up a tapered or curved tower. */
function ringAt(lo: readonly THREE.Vector3[], hi: readonly THREE.Vector3[], y: number): THREE.Vector3[] {
  return lo.map((p, i) => {
    const q = hi[i]!;
    const t = (y - p.y) / Math.max(1e-6, q.y - p.y);
    return p.clone().lerp(q, Math.min(1, Math.max(0, t)));
  });
}

/** A ring pushed out from its centre by `by`, so lines drawn on it stand just off the wall. */
function pushOut(r: readonly THREE.Vector3[], by: number): THREE.Vector3[] {
  const c = r.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / r.length);
  return r.map((p) => {
    const out = new THREE.Vector3(p.x - c.x, 0, p.z - c.z).normalize().multiplyScalar(by);
    return p.clone().add(out);
  });
}

// --- Cheung Kong Center II and The Henderson ------------------------------------------------

/**
 * Cheung Kong Center II, 10 Harcourt Road: a glass tower of 41 storeys, nearly square, with fins of light up
 * every face, and a top that steps in four times and tapers to a glass crown. Lit warm white.
 */
export function cheungKongCenterII(b: Builder, x: number, z: number): BuildingRecord {
  const plan = rectPlan(3.2, 2.9, 0.12);
  podium(b, x, z - 0.5, 9, 3, 8, COLORS.landmark, WARM_WHITE);
  const levels: readonly (readonly [number, number])[] = [
    [3, 1],
    [26, 0.96],
    [26.3, 0.85],
    [29.4, 0.83],
    [29.7, 0.71],
    [32.4, 0.69],
    [32.7, 0.56],
    [35, 0.54],
    [37, 0.26],
  ];
  const rings = levels.map(([y, s]) => ring(plan, y, s, x, z));
  b.body.add(loftGeometry(rings), 0x323a4c);
  for (let k = 0; k < rings.length - 1; k++) {
    const lo = rings[k]!;
    const hi = rings[k + 1]!;
    if (hi[0]!.y - lo[0]!.y < 0.5) {
      // A setback: a warm white line round its edge.
      loop(b, hi, 0.24, k >= 5 ? GOLD : WARM_WHITE, 0.95);
      continue;
    }
    const shaft = k === 0;
    litFaces(b, lo, hi, WARM_WHITE, shaft ? 0.36 : 0.4, shaft ? 0.27 : 0.34, (face) => {
      const wide = face.bl.distanceTo(face.br) > 3;
      if (wide) faceStripes(b, face, shaft ? 6 : 4, 0.13, WHITE, 0.75);
      if (shaft) faceBands(b, face, 3.2, 0.1, WARM_WHITE, 0.4);
    }, 0.6);
  }
  // The glass crown: lit edges up to its tip, and a short mast.
  const crown = rings[rings.length - 1]!;
  const tip = v(x, 37, z);
  for (const p of rings[rings.length - 2]!) litEdge(b.glow, p, crown[rings[rings.length - 2]!.indexOf(p)]!, 0.16, WARM_WHITE, 0.8);
  loop(b, crown, 0.2, GOLD, 0.95);
  b.body.add(prim.cyl(0.05, 0.12, 2, 4), COLORS.metal, { x, y: 38, z });
  b.glow.gem(tip.x, 39, tip.z, 0.28, 0xe0463c);
  mirrorColumn(b, x, z + 3, [10, 20, 30], WARM_WHITE, 1.1);
  return { kind: "landmark", name: "Cheung Kong Center II", x, z, halfWidth: 4.5, height: 39 };
}

/**
 * The Henderson, 2 Murray Road (Zaha Hadid Architects): a curved glass tower with no corners. Its plan is a
 * rounded square, its walls bulge out above the lobby and draw in again towards the top, and the mullions curve
 * with them like the petals of a bud. Lit warm all over, brightest in the tall glass lobby at its foot.
 */
export function henderson(b: Builder, x: number, z: number): BuildingRecord {
  const plan = roundedPlan(3.1, 2.9, 16, 0.6);
  const profile: readonly (readonly [number, number])[] = [
    [0, 0.88],
    [3.5, 0.93],
    [6.5, 1.03],
    [12, 1.1],
    [19, 1.08],
    [26, 1.02],
    [31, 0.94],
    [34, 0.84],
    [36, 0.7],
  ];
  const rings = profile.map(([y, s]) => ring(plan, y, s, x, z));
  b.body.add(loftGeometry(rings), 0x383632);
  for (let k = 0; k < rings.length - 1; k++) {
    const lobby = k === 0;
    litFaces(b, rings[k]!, rings[k + 1]!, WARM, lobby ? 0.62 : 0.4, lobby ? 0.55 : 0.32, undefined, 0.3);
  }
  // Mullions: every point of the plan, from the ground to the roof, following the bulge.
  const lifted = rings.map((r) => pushOut(r, 0.06));
  for (let i = 0; i < plan.length; i++) {
    for (let k = 0; k < lifted.length - 1; k++) {
      litEdge(b.glow, lifted[k]![i]!, lifted[k + 1]![i]!, 0.11, WARM_WHITE, i % 2 === 0 ? 0.8 : 0.55);
    }
  }
  // Floor lines, curving round the tower every few floors.
  for (let y = 5; y < 34; y += 3) {
    const k = profile.findIndex(([py]) => py > y) - 1;
    loop(b, pushOut(ringAt(rings[k]!, rings[k + 1]!, y), 0.05), 0.08, WARM, 0.5);
  }
  loop(b, pushOut(rings[1]!, 0.06), 0.18, WARM_WHITE, 0.95);
  loop(b, pushOut(rings[rings.length - 1]!, 0.04), 0.22, GOLD, 0.95);
  mirrorColumn(b, x, z + 3, [8, 18, 28], WARM, 1.2);
  return { kind: "landmark", name: "The Henderson", x, z, halfWidth: 3.4, height: 36 };
}

// --- Tsim Sha Tsui ------------------------------------------------------------------------------

/**
 * Harbour City: a long mall along Canton Road with towers of different shapes standing on it, south to north:
 * Ocean Centre (a broad banded slab), the Marco Polo hotel, and the Gateway towers with cut corners, stepped
 * crowns and one with an octagonal plan and a sloping top. The Ocean Terminal pier is built by the skyline.
 */
export function harbourCity(b: Builder, x: number, z: number): BuildingRecord {
  const length = 34;
  const ph = 6;
  podium(b, x, z, length, ph, 10, COLORS.stone);
  type Form = "slab" | "hotel" | "gateway" | "octagon";
  const towers: readonly { dx: number; w: number; d: number; h: number; form: Form; crown: number }[] = [
    { dx: 13.5, w: 7.2, d: 5, h: 24, form: "slab", crown: WARM_WHITE },
    { dx: 6.5, w: 5.6, d: 4.6, h: 31, form: "hotel", crown: GOLD },
    { dx: -0.5, w: 6.2, d: 6.2, h: 42, form: "gateway", crown: GOLD },
    { dx: -7.5, w: 5.6, d: 5.6, h: 37, form: "octagon", crown: WARM_WHITE },
    { dx: -14, w: 5.2, d: 5.2, h: 32, form: "gateway", crown: GOLD },
  ];
  let tallest = ph;
  for (const t of towers) {
    const cx = x + t.dx;
    const style = randomStyle(b.rng, { lit: 0.88, floorOn: 0.96, bands: t.form === "slab", tint: 0xffe6a8 });
    let rings: THREE.Vector3[][];
    if (t.form === "octagon") {
      const plan = polygonOutline(8, t.w / 2, Math.PI / 8);
      // The top slopes up towards the harbour.
      const top = ring(plan, t.h, 1, cx, z).map((p) => p.setY(t.h - 1.6 + 1.6 * ((z - p.z) / (t.w / 2) + 1) / 2));
      rings = [ring(plan, ph, 1, cx, z), top];
    } else if (t.form === "gateway") {
      const plan = rectPlan(t.w / 2, t.d / 2, 0.22);
      rings = [ring(plan, ph, 1, cx, z), ring(plan, t.h - 4, 1, cx, z), ring(plan, t.h - 3.7, 0.82, cx, z), ring(plan, t.h - 1.6, 0.8, cx, z), ring(plan, t.h - 1.3, 0.6, cx, z), ring(plan, t.h, 0.58, cx, z)];
    } else if (t.form === "hotel") {
      const plan = rectPlan(t.w / 2, t.d / 2);
      rings = [ring(plan, ph, 1, cx, z), ring(plan, t.h - 2.5, 1, cx, z), ring(plan, t.h - 2.2, 0.8, cx, z), ring(plan, t.h, 0.8, cx, z)];
    } else {
      const plan = rectPlan(t.w / 2, t.d / 2);
      rings = [ring(plan, ph, 1, cx, z), ring(plan, t.h, 1, cx, z)];
    }
    b.body.add(loftGeometry(rings), COLORS.landmark);
    for (let k = 0; k < rings.length - 1; k++) {
      const lo = rings[k]!;
      const hi = rings[k + 1]!;
      if (hi[0]!.y - lo[0]!.y < 0.5) continue;
      litFaces(b, lo, hi, WARM, 0.3, 0.22, (face) => {
        if (k === 0) addFacadeWindows(b.glow, face, style, b.rng);
        if (t.form === "slab") faceBands(b, face, 2.6, 0.16, WARM_WHITE, 0.45);
        if (t.form === "gateway" && k === 0 && face.bl.distanceTo(face.br) > 3) faceStripes(b, face, 2, 0.14, WARM_WHITE, 0.6);
      }, 1);
    }
    for (let k = 1; k < rings.length; k++) {
      if (k === rings.length - 1 || rings[k + 1]![0]!.y - rings[k]![0]!.y < 0.5) loop(b, rings[k]!, 0.26, t.crown, 0.95);
    }
    const topY = Math.max(...rings[rings.length - 1]!.map((p) => p.y));
    b.glow.gem(cx, topY + 1, z, 0.3, 0xe0463c);
    if (t.form === "gateway" || t.form === "octagon") b.show?.beam(v(cx, topY, z));
    tallest = Math.max(tallest, topY + 1);
  }
  return { kind: "landmark", name: "Harbour City", x, z, halfWidth: length / 2, height: tallest };
}

/**
 * The Hong Kong Cultural Centre: two windowless wings in cream tile, the concert hall and the grand theatre,
 * under curved roofs. Each roof sweeps up in a concave curve from Salisbury Road to a high edge over the harbour,
 * like a ski jump, and also climbs towards the outer end of its wing, so the two high edges curve up and away
 * from each other. The curves are traced with light, and the wings are floodlit warm.
 */
export function culturalCentre(b: Builder, x: number, z: number): BuildingRecord {
  const up = new THREE.Vector3(0, 1, 0);
  /** `outer` is the side (-1 or +1 along local x) of the wing's outer end, away from the other wing. */
  const wing = (cx: number, halfW: number, halfD: number, low: number, high: number, outer: -1 | 1): number => {
    const steps = 6;
    const cols = 5;
    // t runs from the front (towards the camera, inland) to the back (the harbour side); u from the inner end to the outer end.
    const roofY = (t: number, u: number): number => low + (high - low) * t ** 2.4 * (0.5 + 0.5 * u ** 1.6);
    const grid: THREE.Vector3[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const row: THREE.Vector3[] = [];
      for (let j = 0; j <= cols; j++) {
        const sx = -1 + (2 * j) / cols;
        const u = (sx * outer + 1) / 2;
        row.push(v(x + cx + sx * halfW, roofY(t, u), z + halfD - t * halfD * 2));
      }
      grid.push(row);
    }
    const left = grid.map((r) => r[0]!);
    const right = grid.map((r) => r[cols]!);
    const perimeter = [...left, ...grid[steps]!.slice(1, cols), ...[...right].reverse(), ...grid[0]!.slice(1, cols).reverse()];
    const bottom = perimeter.map((p) => p.clone().setY(0));
    b.body.add(loftGeometry([bottom, perimeter], false), COLORS.cream);
    for (let i = 0; i < steps; i++) b.body.add(stripGeometry(grid[i]!, grid[i + 1]!, up), COLORS.cream);
    for (const face of loftFaces(bottom, perimeter, 0.8)) addFaceGlow(b.glow, face, WARM, 0.5, 0.36);
    // Floodlight on the roof, warm cream, growing stronger up the curve towards the high back edge.
    const lit = (p: THREE.Vector3): THREE.Vector3 => p.clone().add(new THREE.Vector3(0, 0.03, 0));
    for (let i = 0; i < steps; i++) {
      const s0 = 0.36 + 0.26 * (i / steps) ** 1.5;
      const s1 = 0.36 + 0.26 * ((i + 1) / steps) ** 1.5;
      for (let j = 0; j < cols; j++) {
        // Lifted off the roof along its normal: on the steep back rows a lift straight up would sink into it.
        const p = grid[i]![j]!;
        const n = new THREE.Vector3().crossVectors(grid[i + 1]![j]!.clone().sub(p), grid[i]![j + 1]!.clone().sub(p)).normalize();
        if (n.y < 0) n.negate();
        n.multiplyScalar(0.1);
        const at = (q: THREE.Vector3): THREE.Vector3 => q.clone().add(n);
        b.glow.quad(at(p), at(grid[i]![j + 1]!), at(grid[i + 1]![j + 1]!), at(grid[i + 1]![j]!), 0xead9b0, [s0, s0, s1, s1]);
      }
    }
    // The sweep of the roof down both sides, lines of tiles across it, and the high curved edge over the harbour.
    const out = (p: THREE.Vector3, s: number): THREE.Vector3 => p.clone().add(new THREE.Vector3(s * 0.06, 0.05, 0));
    for (let i = 0; i < steps; i++) {
      litEdge(b.glow, out(left[i]!, -1), out(left[i + 1]!, -1), 0.22, WARM, 0.9);
      litEdge(b.glow, out(right[i]!, 1), out(right[i + 1]!, 1), 0.22, WARM, 0.9);
    }
    for (let i = 2; i < steps; i += 1) {
      for (let j = 0; j < cols; j++) litEdge(b.glow, lit(grid[i]![j]!).setY(grid[i]![j]!.y + 0.2), lit(grid[i]![j + 1]!).setY(grid[i]![j + 1]!.y + 0.2), 0.07, 0x9a8a64, 0.5);
    }
    for (let j = 0; j < cols; j++) litEdge(b.glow, lit(grid[steps]![j]!), lit(grid[steps]![j + 1]!), 0.32, WARM_WHITE, 0.95);
    return high;
  };
  // Local +x is west. The concert hall is the bigger, higher wing to the east, the grand theatre to the west.
  const a = wing(-5.2, 5.6, 4.8, 2.6, 12.5, -1);
  const c = wing(5.3, 3.3, 4.2, 2.4, 10, 1);
  b.body.add(prim.box(1.8, 3, 6), COLORS.stone, { x: x + 1, y: 1.5, z });
  return { kind: "landmark", name: "Cultural Centre", x, z, halfWidth: 10.8, height: Math.max(a, c) };
}

/**
 * K11 MUSEA, the podium of Victoria Dockside: a long, rounded building whose harbour side steps back in planted
 * terraces as it rises, while its street side stays upright. The terraces are lit green, with a green line along
 * every edge and small lit trees; the walls are warm, with gold fins.
 */
export function k11Musea(b: Builder, x: number, z: number): BuildingRecord {
  const sides = 16;
  const outline = (k: number): [number, number][] => {
    const rx = 5.8 * (1 - 0.05 * k);
    const rz = 3.6 * (1 - 0.2 * k);
    // The centre moves inland (+z) as the tiers shrink, so the street side stays put and the harbour side steps back.
    const cz = 3.6 * 0.2 * k;
    return polygonOutline(sides, 1, Math.PI / sides, rx, rz).map(([px, pz], i) => {
      const wave = 1 + 0.05 * Math.sin(i * 2.3 + k);
      return [px * wave, pz * wave + cz];
    });
  };
  const tiers = [
    { y0: 0, y1: 6 },
    { y0: 6.3, y1: 10.4 },
    { y0: 10.7, y1: 14.4 },
    { y0: 14.7, y1: 18 },
  ];
  const lift = new THREE.Vector3(0, 0.06, 0);
  let prevTop: THREE.Vector3[] | null = null;
  tiers.forEach((t, k) => {
    const lo = ring(outline(k), t.y0, 1, x, z);
    const hi = ring(outline(k), t.y1, 1, x, z);
    if (prevTop) {
      b.body.add(loftGeometry([prevTop, lo], false), COLORS.landmark);
      // The terrace between the tier below and this one: planted, lit green, brightest at its outer edge.
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (prevTop[i]!.z > z + 1 && prevTop[j]!.z > z + 1) continue;
        b.glow.quad(prevTop[i]!.clone().add(lift), prevTop[j]!.clone().add(lift), lo[j]!.clone().add(lift), lo[i]!.clone().add(lift), 0x2f9a52, [0.5, 0.5, 0.25, 0.25]);
        if (i % 3 === 0) {
          const m = prevTop[i]!.clone().lerp(lo[i]!, 0.5);
          b.glow.gem(m.x, m.y + 0.45, m.z, 0.32, 0x3fd36a);
        }
      }
    }
    b.body.add(loftGeometry([lo, hi]), COLORS.landmark);
    const style = randomStyle(b.rng, { lit: 0.9, floorOn: 1, bands: true, tint: 0xfff0c8 });
    litFaces(b, lo, hi, WARM, 0.42, 0.32, (face) => {
      if (k < 2) addFacadeWindows(b.glow, face, style, b.rng);
      faceStripes(b, face, 1, 0.14, GOLD, 0.8);
    }, 1.2);
    loop(b, pushOut(hi, 0.05), 0.3, 0x58e08a, 0.9);
    prevTop = hi;
  });
  // The roof garden on top.
  const top = prevTop!;
  const c = top.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / top.length).add(lift);
  for (let i = 0; i < sides; i++) b.glow.tri(c, top[(i + 1) % sides]!.clone().add(lift), top[i]!.clone().add(lift), 0x2f9a52, [0.2, 0.4, 0.4]);
  b.mirror({ x, y: 4, z: z - 3.6, width: 1.4, color: 0x3fd36a, strength: 0.7, always: true });
  return { kind: "landmark", name: "K11 MUSEA", x, z, halfWidth: 6, height: 18 };
}

/**
 * Rosewood Hong Kong, in the Victoria Dockside tower: a tall slim slab with a vertical rhythm of fins. Its office
 * floors (K11 ATELIER) are lit cool white with two green sky gardens; the hotel floors above are warm. The top
 * is its own: the two end walls rise past the roof as blades, framing a set-back glass lantern.
 */
export function rosewood(b: Builder, x: number, z: number): BuildingRecord {
  const hw = 3.4;
  const hd = 2.5;
  const plan = rectPlan(hw, hd, 0.08);
  // The podium joins the tower to K11 MUSEA, to the west (local +x).
  podium(b, x + 2.5, z + 0.5, 10, 5, 6.5, COLORS.landmark);
  const sections: readonly { y0: number; y1: number; glow: number; tint: number; lit: number }[] = [
    { y0: 5, y1: 13, glow: COOL, tint: 0xeef2ff, lit: 0.85 },
    { y0: 13, y1: 21, glow: COOL, tint: 0xeef2ff, lit: 0.8 },
    { y0: 21, y1: 35, glow: WARM, tint: 0xffe0a8, lit: 0.85 },
    { y0: 35, y1: 42, glow: WARM_WHITE, tint: 0xfff0d0, lit: 0.55 },
  ];
  const taper = (y: number): number => 1 - 0.03 * ((y - 5) / 37);
  const rings = [ring(plan, 5, taper(5), x, z), ...sections.map((s) => ring(plan, s.y1, taper(s.y1), x, z))];
  b.body.add(loftGeometry(rings), 0x2c3242);
  sections.forEach((s, k) => {
    const style = randomStyle(b.rng, { lit: s.lit, floorOn: 0.95, bands: false, tint: s.tint, pitchX: 1.3, pitchY: 1.6, winW: 0.7 });
    litFaces(b, rings[k]!, rings[k + 1]!, s.glow, 0.32, 0.26, (face) => {
      addFacadeWindows(b.glow, face, style, b.rng);
      if (face.bl.distanceTo(face.br) > 4) faceStripes(b, face, 5, 0.1, WHITE, 0.5);
    }, 1);
  });
  // Sky gardens at the top of each office section: a green lit band round the tower.
  for (const k of [1, 2]) {
    loop(b, pushOut(rings[k]!, 0.06), 0.5, 0x3fae64, 0.85);
  }
  // The crown: a set-back glass lantern between two blades that carry on up from the end walls.
  const top = 42;
  const lantern = rectPlan(hw * 0.78, hd * 0.78, 0.08);
  const lanternRings = [ring(lantern, top, 1, x, z), ring(lantern, top + 3, 1, x, z)];
  b.body.add(loftGeometry(lanternRings), 0x2c3242);
  litFaces(b, lanternRings[0]!, lanternRings[1]!, WARM_WHITE, 0.55, 0.45, undefined, 1);
  const s = taper(top);
  for (const side of [-1, 1]) {
    const bx = x + side * (hw * s - 0.3);
    const blade = [
      v(bx - 0.3, top, z + hd * s),
      v(bx + 0.3, top, z + hd * s),
      v(bx + 0.3, top, z - hd * s),
      v(bx - 0.3, top, z - hd * s),
    ];
    const bladeTop = blade.map((p) => p.clone().setY(top + 5 - (p.z < z ? 0 : 1.2)));
    b.body.add(loftGeometry([blade, bladeTop]), 0x2c3242);
    const outer = bx + side * 0.32;
    litEdge(b.glow, v(outer, top - 6, z + hd * s), v(outer, top + 3.8, z + hd * s), 0.2, WARM_WHITE, 0.9);
    litEdge(b.glow, v(outer, top + 3.8, z + hd * s), v(outer, top + 5, z - hd * s), 0.22, GOLD, 0.95);
  }
  loop(b, rings[rings.length - 1]!, 0.26, WARM_WHITE, 0.9);
  b.glow.gem(x, top + 5.6, z, 0.3, 0xe0463c);
  b.show?.beam(v(x, top + 3, z));
  b.show?.beam(v(x, top + 1, z), true);
  mirrorColumn(b, x, z - hd, [12, 24, 36], WARM, 1.1);
  return { kind: "landmark", name: "Rosewood Hong Kong", x, z, halfWidth: hw, height: top + 5.6 };
}

/**
 * The Peninsula Hong Kong: the cream 1928 hotel, an H in plan (a main block between two long wings) under hipped
 * roofs, with a lit fountain in the forecourt on Salisbury Road. Behind it stands the 1994 tower, its top floors
 * set back, under the helipad: a deck wider than the roof, lit round its edge, with a lit H in a ring.
 */
export function peninsulaHotel(b: Builder, x: number, z: number): BuildingRecord {
  const wallH = 7.2;
  const blocks = [
    { cx: 0, cz: 0, w: 10, d: 4.6 },
    { cx: -7.1, cz: 0, w: 4.2, d: 15 },
    { cx: 7.1, cz: 0, w: 4.2, d: 15 },
  ];
  for (const blk of blocks) {
    const plan = rectPlan(blk.w / 2, blk.d / 2);
    const lo = ring(plan, 0, 1, x + blk.cx, z + blk.cz);
    const hi = ring(plan, wallH, 1, x + blk.cx, z + blk.cz);
    b.body.add(loftGeometry([lo, hi]), COLORS.cream);
    // A hipped roof: the footprint rising to a short ridge along the long side.
    const m = Math.min(blk.w, blk.d) / 2;
    const ridge = rectPlan(Math.max(0.2, blk.w / 2 - m), Math.max(0.2, blk.d / 2 - m));
    const ridgeRing = ring(ridge, wallH + 1.6, 1, x + blk.cx, z + blk.cz);
    b.body.add(loftGeometry([ring(plan, wallH, 1.04, x + blk.cx, z + blk.cz), ridgeRing]), 0x9a8e70);
    // The ridge is lit gold, so the H shows from above.
    const alongX = blk.w > blk.d;
    const [r0, r1, r2, r3] = ridgeRing as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const ends = alongX ? [r0.clone().lerp(r1, 0.5), r2.clone().lerp(r3, 0.5)] : [r0.clone().lerp(r3, 0.5), r1.clone().lerp(r2, 0.5)];
    litEdge(b.glow, ends[0]!.setY(wallH + 1.65), ends[1]!.setY(wallH + 1.65), 0.2, GOLD, 0.8);
    const style = randomStyle(b.rng, { lit: 0.95, floorOn: 1, bands: false, tint: 0xffe2a0, pitchX: 1.35, pitchY: 1.6, winW: 0.6, winH: 0.9 });
    litFaces(b, lo, hi, WARM, 0.55, 0.42, (face) => addFacadeWindows(b.glow, face, style, b.rng), 1);
    loop(b, pushOut(hi, 0.05), 0.28, GOLD, 0.95);
  }
  // The fountain in the forecourt, between the wings on the harbour side.
  loop(b, ring(polygonOutline(10, 1.6), 0.4, 1, x, z - 5.3), 0.24, GOLD, 0.95);
  b.glow.gem(x, 0.9, z - 5.3, 0.4, WARM_WHITE);

  // The tower behind, its top floors set back under the helipad.
  const tz = z + 10.6;
  const plan = rectPlan(3.8, 2.6, 0.12);
  const rings = [ring(plan, 0, 1, x, tz), ring(plan, 25.4, 1, x, tz), ring(plan, 25.7, 0.9, x, tz), ring(plan, 27.6, 0.9, x, tz)];
  b.body.add(loftGeometry(rings), COLORS.cream);
  const style = randomStyle(b.rng, { lit: 0.92, floorOn: 1, bands: false, tint: 0xffe6a8, pitchX: 1.4, pitchY: 1.7, winW: 0.7 });
  litFaces(b, rings[0]!, rings[1]!, WARM, 0.46, 0.34, (face) => addFacadeWindows(b.glow, face, style, b.rng), 1);
  litFaces(b, rings[2]!, rings[3]!, WARM_WHITE, 0.6, 0.5, undefined, 1);
  loop(b, pushOut(rings[1]!, 0.05), 0.26, GOLD, 0.95);
  // The helipad deck.
  const deckY = 27.9;
  b.body.add(prim.box(7.8, 0.3, 6.4), COLORS.stone, { x, y: deckY - 0.15, z: tz });
  loop(b, ring(rectPlan(3.95, 3.25), deckY + 0.02, 1, x, tz), 0.2, WARM_WHITE, 0.9);
  loop(b, ring(polygonOutline(14, 2.5), deckY + 0.04, 1, x, tz), 0.2, GOLD, 0.95);
  const pad = (x0: number, z0: number, x1: number, z1: number): void => {
    b.glow.quad(v(x0, deckY + 0.05, z1), v(x1, deckY + 0.05, z1), v(x1, deckY + 0.05, z0), v(x0, deckY + 0.05, z0), WARM_WHITE, [0.95, 0.95, 0.95, 0.95]);
  };
  pad(x - 1.1, tz - 1.3, x - 0.7, tz + 1.3);
  pad(x + 0.7, tz - 1.3, x + 1.1, tz + 1.3);
  pad(x - 0.7, tz - 0.2, x + 0.7, tz + 0.2);
  for (const sx of [-1, 1]) b.glow.gem(x + sx * 3.9, deckY + 0.3, tz + 3.2, 0.25, sx < 0 ? 0xe0463c : 0x3fd36a);
  return { kind: "landmark", name: "The Peninsula", x, z, halfWidth: 9.3, height: deckY };
}

// --- The Center (中環中心), Sheung Wan ---------------------------------------------------------

/**
 * The Center: a slim square tower with cut corners, a stepped top under a short pyramid, and a tall mast. At
 * night it is known for the neon lines round every few floors, which slowly change colour (`CENTER_NEON`); the
 * glass between them is dark.
 */
export function theCenter(b: Builder, x: number, z: number): BuildingRecord {
  const plan = chamferedSquare(4.4, 0.8);
  const at = (y: number, s: number): THREE.Vector3[] => ring(plan, y, s, x, z);
  podium(b, x, z, 11, 3, 11, COLORS.stone);
  const shaft = [at(3, 1), at(34, 1)];
  const crown = [at(34, 1), at(34.3, 0.86), at(36.5, 0.86), at(36.8, 0.7), at(38.6, 0.7), at(38.9, 0.5), at(40.2, 0.5), at(41.6, 0.12)];
  b.body.add(loftGeometry(shaft, false), COLORS.landmark);
  b.body.add(loftGeometry(crown), COLORS.roofMetal);
  litFaces(b, shaft[0]!, shaft[1]!, DARK_GLASS, 0.13, 0.1, undefined, 1);
  // Neon round every 1.6 units of the shaft, then round each step of the top.
  for (let y = 4.4; y < 34; y += 1.6) b.neon?.(pushOut(at(y, 1), 0.1));
  for (const r of [crown[2]!, crown[4]!, crown[6]!]) b.neon?.(pushOut(r, 0.08));
  b.body.add(prim.cyl(0.05, 0.16, 8.4, 4), COLORS.metal, { x, y: 41.6 + 4.2, z });
  litEdge(b.glow, v(x, 41.6, z), v(x, 50, z), 0.14, WARM_WHITE, 0.7);
  b.glow.gem(x, 50, z, 0.32, 0xe0463c);
  mirrorColumn(b, x, z + 4.4, [12, 24], GOLD, 1.1);
  return { kind: "landmark", name: "The Center", x, z, halfWidth: 5.5, height: 50 };
}

// --- Hong Kong Convention and Exhibition Centre (會展), Wan Chai --------------------------------

/**
 * The Convention and Exhibition Centre on the Wan Chai waterfront: a low, wide glass hall on the reclamation that
 * juts into the harbour, under a curved roof of two great wings that sweep up from its ends, the larger to the
 * east. The glass is lit from inside and the roof's edges are lines of white light.
 *
 * Built in world coordinates: `front` and `back` are matching points along its front (by the water) and back
 * edges, west to east is not assumed, only that they run the same way.
 */
export function conventionCentre(b: Builder, front: readonly THREE.Vector3[], back: readonly THREE.Vector3[]): BuildingRecord {
  const n = front.length;
  const wall = 3.2;
  // The hall: one prism from the front and back outlines.
  const outline = [...front, ...[...back].reverse()];
  // The plans of every other building wind clockwise seen from above (negative area in x, z); match them.
  const area = outline.reduce((sum, p, i) => sum + p.x * outline[(i + 1) % outline.length]!.z - outline[(i + 1) % outline.length]!.x * p.z, 0);
  if (area > 0) outline.reverse();
  b.body.add(loftGeometry([outline.map((p) => p.clone().setY(0)), outline.map((p) => p.clone().setY(wall))]), 0x3a4256);

  // Points across the building (u from 0 to 1, from the first to the last point) and back from the front edge.
  const across = (line: readonly THREE.Vector3[], u: number): THREE.Vector3 => {
    const f = u * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    return line[i]!.clone().lerp(line[i + 1]!, f - i);
  };
  const out = front.map((p, i) => p.clone().sub(back[i]!).setY(0).normalize());
  const outAt = (u: number): THREE.Vector3 => across(out, u).normalize();
  // Which end is east (smaller x): the big wing goes there.
  const eastFirst = front[0]!.x < front[n - 1]!.x;
  // Two wings, the larger to the east, meeting low in the middle so the two humps read apart. Each rises steeply
  // from its ends to a full crown (`lift` below), its front edge sweeping out over the glass.
  const wings = [
    { from: 0, to: 0.6, rise: 7.6, over: 3.0 },
    { from: 0.54, to: 1, rise: 4.8, over: 2.0 },
  ].map((w) => (eastFirst ? w : { ...w, from: 1 - w.to, to: 1 - w.from }));
  const lift = (t: number): number => Math.pow(Math.sin(Math.PI * t), 0.55);

  const SEG = 12;
  const DEPTH = 3;
  const roofColor = 0x8a93a8;
  for (const w of wings) {
    const grid: THREE.Vector3[][] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const u = w.from + (w.to - w.from) * t;
      const l = lift(t);
      const col: THREE.Vector3[] = [];
      for (let j = 0; j <= DEPTH; j++) {
        const s = j / DEPTH;
        // The front edge overhangs the glass and is the highest; the roof falls away towards the back.
        const p = across(front, u).lerp(across(back, u), s * 0.92);
        if (s === 0) p.addScaledVector(outAt(u), w.over * l);
        p.y = wall + 0.3 + w.rise * l * (1 - 0.7 * s * s);
        col.push(p);
      }
      grid.push(col);
    }
    const g = new THREE.BufferGeometry();
    const pos: number[] = [];
    const tri = (a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void => {
      // Both sides: the camera sees the top from above and the underside from the water's edge.
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z, a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    };
    for (let i = 0; i < SEG; i++) {
      for (let j = 0; j < DEPTH; j++) {
        tri(grid[i]![j]!, grid[i + 1]![j]!, grid[i + 1]![j + 1]!);
        tri(grid[i]![j]!, grid[i + 1]![j + 1]!, grid[i]![j + 1]!);
      }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.body.add(g, roofColor);
    // A glow over the roof, brightest along its front, so its curve reads at night; a bright line of white light
    // along its front edge, a fainter one along the crown behind it, and lines down its ends.
    for (let i = 0; i < SEG; i++) {
      const up = (q: THREE.Vector3): THREE.Vector3 => q.clone().setY(q.y + 0.05);
      for (let j = 0; j < DEPTH; j++) {
        const f = 1 - j / DEPTH;
        b.glow.quad(up(grid[i]![j]!), up(grid[i + 1]![j]!), up(grid[i + 1]![j + 1]!), up(grid[i]![j + 1]!), COOL, [0.3 * f, 0.3 * f, 0.3 * (f - 1 / DEPTH), 0.3 * (f - 1 / DEPTH)]);
      }
      litEdge(b.glow, grid[i]![0]!, grid[i + 1]![0]!, 0.55, WHITE, 1.15);
      litEdge(b.glow, grid[i]![1]!, grid[i + 1]![1]!, 0.22, WHITE, 0.55);
    }
    for (const end of [0, SEG]) for (let j = 0; j < DEPTH; j++) litEdge(b.glow, grid[end]![j]!, grid[end]![j + 1]!, 0.3, WHITE, 0.9);
    b.show?.ring(grid.map((col) => col[0]!), 0.26);
    // The underside of the overhang, lit by the hall below it: a warm band between the glass and the roof's edge.
    for (let i = 0; i < SEG; i++) {
      const u0 = w.from + ((w.to - w.from) * i) / SEG;
      const u1 = w.from + ((w.to - w.from) * (i + 1)) / SEG;
      const e0 = grid[i]![0]!;
      const e1 = grid[i + 1]![0]!;
      const g0 = across(front, u0).setY(Math.max(wall, e0.y - 0.9));
      const g1 = across(front, u1).setY(Math.max(wall, e1.y - 0.9));
      b.glow.quad(g0, g1, e1.clone().setY(e1.y - 0.08), e0.clone().setY(e0.y - 0.08), 0xffe8c8, [0.5, 0.5, 0.22, 0.22]);
    }
  }

  // The glass front, lit from inside, from the ground up to the underside of the roof, with two floor lines.
  const roofAt = (u: number): number => {
    let y = wall;
    for (const w of wings) {
      if (u < w.from || u > w.to) continue;
      const t = (u - w.from) / (w.to - w.from);
      y = Math.max(y, wall + 0.3 + w.rise * lift(t) - 0.25);
    }
    return y;
  };
  const GL = 16;
  for (let i = 0; i < GL; i++) {
    const u0 = i / GL;
    const u1 = (i + 1) / GL;
    const a = across(front, u0).addScaledVector(outAt(u0), 0.05);
    const c = across(front, u1).addScaledVector(outAt(u1), 0.05);
    const h0 = roofAt(u0);
    const h1 = roofAt(u1);
    // The hall is brightly lit inside: warm white low down, cooler up under the roof.
    b.glow.quad(a.clone().setY(0.2), c.clone().setY(0.2), c.clone().setY(3.2), a.clone().setY(3.2), 0xfff0d8, [0.78, 0.78, 0.6, 0.6]);
    if (h0 > 3.3 || h1 > 3.3) b.glow.quad(a.clone().setY(3.2), c.clone().setY(3.2), c.clone().setY(h1), a.clone().setY(h0), 0xdce6ff, [0.6, 0.6, 0.32, 0.32]);
    // Mullions: thin lines up the glass, so it reads as a glass wall and not a solid one.
    litEdge(b.glow, a.clone().setY(0.3), a.clone().setY(h0 - 0.15), 0.08, WARM_WHITE, 0.6);
    for (const fy of [1.4, 2.8]) litEdge(b.glow, a.clone().setY(fy), c.clone().setY(fy), 0.12, WARM, 0.8);
    if (i % 2 === 1) b.mirror({ x: a.x, y: 1.5, z: a.z, width: 1.6, color: 0xfff0d8, strength: 0.9, always: true });
  }
  const centre = outline.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / outline.length);
  const width = front[0]!.distanceTo(front[n - 1]!);
  return { kind: "landmark", name: "Convention and Exhibition Centre", x: centre.x, z: centre.z, halfWidth: width / 2, height: wall + 0.3 + 7.6 };
}
