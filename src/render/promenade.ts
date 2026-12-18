import * as THREE from "three";
import { CHRISTMAS_COLORS, COLORS, SIZES, WORLD } from "./config";
import { placementAt, prim, Shape, stripGeometry, type VertexBatch } from "./geometry";
import { KAI_TAK_RUNWAY, MAP_SCALE, toWorld } from "./map";
import { KOWLOON_SHORE, PLACES, shoreSamples } from "./shore";

export interface LampRecord {
  /** Where the lamp stands. */
  readonly x: number;
  readonly z: number;
  /** The x on the shoreline that the lamp stands behind, for finding the water's edge in front of it. */
  readonly shoreX: number;
  readonly height: number;
}

export interface Promenade {
  /** Ground, kerb, paving, railing and lamp posts. Lit by the scene lights. */
  readonly body: Shape;
  /** The clock tower. A separate shape so its measured height is its own. */
  readonly clockTower: Shape;
  readonly lamps: LampRecord[];
  /** Height of the clock tower from the ground to the tip of its finial. */
  readonly clockTowerHeight: number;
}

const SQRT2 = Math.SQRT2;
const CLOCK_FACE_OFFSET = 0.04;

/** A round clock face on one side of the tower, with two hands. `side` is the direction it faces. */
function clockFace(
  glow: VertexBatch,
  hands: Shape,
  cx: number,
  cy: number,
  cz: number,
  half: number,
  side: "+z" | "-z" | "+x" | "-x",
  radius: number,
): void {
  const segments = 12;
  const nx = side === "+x" ? 1 : side === "-x" ? -1 : 0;
  const nz = side === "+z" ? 1 : side === "-z" ? -1 : 0;
  // Along the face: x for the z faces, z for the x faces.
  const ax = nz !== 0 ? 1 : 0;
  const az = nx !== 0 ? 1 : 0;
  const px = cx + nx * (half + CLOCK_FACE_OFFSET);
  const pz = cz + nz * (half + CLOCK_FACE_OFFSET);
  const centre = new THREE.Vector3(px, cy, pz);
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const p0 = new THREE.Vector3(px + Math.cos(a0) * radius * ax, cy + Math.sin(a0) * radius, pz + Math.cos(a0) * radius * az);
    const p1 = new THREE.Vector3(px + Math.cos(a1) * radius * ax, cy + Math.sin(a1) * radius, pz + Math.cos(a1) * radius * az);
    glow.tri(centre, p0, p1, COLORS.clockFace, [0.95, 0.75, 0.75]);
  }
  // Hands: ten past ten, drawn as thin dark boxes standing a little off the face.
  const handOffset = half + CLOCK_FACE_OFFSET + 0.06;
  const hx = cx + nx * handOffset;
  const hz = cz + nz * handOffset;
  const thin = 0.09;
  const place = (len: number, angle: number): void => {
    const dx = Math.sin(angle) * len * 0.5;
    const dy = Math.cos(angle) * len * 0.5;
    hands.add(prim.box(nz !== 0 ? thin : 0.05, thin, nx !== 0 ? thin : 0.05), COLORS.metal, {
      x: hx + dx * ax,
      y: cy + dy,
      z: hz + dx * az,
    });
  };
  place(radius * 0.8, -0.3);
  place(radius * 0.55, 1.05);
}

/** The Tsim Sha Tsui clock tower: a cream shaft, a clock stage with four faces, and a pyramid top. */
function buildClockTower(glow: VertexBatch): { shape: Shape; height: number } {
  const shape = new Shape();
  const hands = new Shape();
  // Drawn at the origin, then stood on the tip of the peninsula facing the water.
  const m = placementAt(PLACES.clockTower.x, PLACES.clockTower.z, PLACES.clockTower.heading);
  shape.placement = m;
  hands.placement = m;
  glow.placement = m;
  const x = 0;
  const z = 0;
  const half = 1.5;
  const stageHalf = 1.8;

  shape.add(prim.box(4.8, 1.2, 4.8), COLORS.clockCreamShade, { x, y: 0.6, z });
  shape.add(prim.box(4.2, 0.5, 4.2), COLORS.clockCream, { x, y: 1.45, z });
  // Shaft with slight setbacks.
  shape.add(prim.box(half * 2, 7.6, half * 2), COLORS.clockCream, { x, y: 1.7 + 3.8, z });
  shape.add(prim.box(half * 2 + 0.5, 0.35, half * 2 + 0.5), COLORS.clockCreamShade, { x, y: 5.3, z });
  shape.add(prim.box(half * 2 + 0.5, 0.35, half * 2 + 0.5), COLORS.clockCreamShade, { x, y: 9.2, z });
  // Clock stage.
  const stageBottom = 9.3;
  shape.add(prim.box(stageHalf * 2, 3.4, stageHalf * 2), COLORS.clockCream, { x, y: stageBottom + 1.7, z });
  const cornice = stageBottom + 3.4;
  shape.add(prim.box(stageHalf * 2 + 0.7, 0.5, stageHalf * 2 + 0.7), COLORS.clockCreamShade, {
    x,
    y: cornice + 0.25,
    z,
  });
  // Pyramid top and finial.
  const roofBase = cornice + 0.5;
  const roofH = 2.6;
  shape.add(prim.cone(stageHalf * SQRT2 * 1.12, roofH, 4), COLORS.clockRoof, {
    x,
    y: roofBase + roofH / 2,
    z,
    ry: Math.PI / 4,
  });
  shape.add(prim.cyl(0.04, 0.09, 1.0, 4), COLORS.metal, { x, y: roofBase + roofH + 0.5, z });
  const height = roofBase + roofH + 1.0;

  // Faces on all four sides of the clock stage.
  const faceY = stageBottom + 1.7;
  for (const side of ["+z", "-z", "+x", "-x"] as const) {
    clockFace(glow, hands, x, faceY, z, stageHalf, side, 1.2);
  }

  // Tall narrow lit windows in the shaft.
  for (const y of [3.4, 7.2]) {
    for (const side of [1, -1]) {
      const wz = z + (half + 0.04) * side;
      glow.quad(
        new THREE.Vector3(x - 0.3, y - 0.9, wz),
        new THREE.Vector3(x + 0.3, y - 0.9, wz),
        new THREE.Vector3(x + 0.3, y + 0.9, wz),
        new THREE.Vector3(x - 0.3, y + 0.9, wz),
        0xffd27a,
        [0.6, 0.6, 0.6, 0.6],
      );
      const wx = x + (half + 0.04) * side;
      glow.quad(
        new THREE.Vector3(wx, y - 0.9, z - 0.3),
        new THREE.Vector3(wx, y - 0.9, z + 0.3),
        new THREE.Vector3(wx, y + 0.9, z + 0.3),
        new THREE.Vector3(wx, y + 0.9, z - 0.3),
        0xffd27a,
        [0.6, 0.6, 0.6, 0.6],
      );
    }
  }
  shape.absorb(hands);
  glow.placement = null;
  shape.placement = null;
  return { shape, height };
}

/**
 * The Kowloon waterfront: land, quay wall, kerb, paving, railing, lamp posts and the clock tower. All of it
 * follows the curve of the shore, so the promenade wraps round the tip of the peninsula.
 */
export function buildPromenade(glow: VertexBatch): Promenade {
  const body = new Shape();
  const up = new THREE.Vector3(0, 1, 0);
  const toWater = new THREE.Vector3(0, 0, -1);
  const xs = shoreSamples([KOWLOON_SHORE]);
  const edge = (inland: number, y: number): THREE.Vector3[] =>
    xs.map((x) => {
      const p = KOWLOON_SHORE.pointInland(x, inland);
      return new THREE.Vector3(p.x, y, p.z);
    });

  // The Kowloon ground: the whole polygon north of the traced shore, so the peninsula is joined to the land behind
  // it with no gap. Then the quay wall down to the water, and a kerb along the top.
  const far = xs.map((x) => new THREE.Vector3(x, WORLD.groundY, 420));
  body.add(stripGeometry(edge(0, WORLD.groundY), far, up), COLORS.land);
  body.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY - 2.4), toWater), COLORS.quay);
  body.add(stripGeometry(edge(0, WORLD.groundY + 0.25), edge(1.1, WORLD.groundY + 0.25), up), COLORS.kerb);
  body.add(stripGeometry(edge(0, WORLD.groundY), edge(0, WORLD.groundY + 0.25), toWater), COLORS.kerb);

  // Paving in long stripes that follow the shore.
  const stripes = 3;
  const stripeWidth = 3.6;
  for (let i = 0; i < stripes; i++) {
    const inner = 1.4 + i * stripeWidth;
    body.add(
      stripGeometry(edge(inner, WORLD.groundY + 0.04), edge(inner + stripeWidth, WORLD.groundY + 0.04), up),
      COLORS.paving[i % 2]!,
    );
  }

  // Round paved places under the tree and in front of the clock tower.
  // The tree's plaza is big, with a lit ring of gold at its edge, so the tree stands out as the focus of the foreground.
  body.add(prim.cyl(11.5, 11.5, 0.12, 14), COLORS.plaza, { x: PLACES.tree.x, y: 0.1, z: PLACES.tree.z });
  body.add(prim.cyl(8.2, 8.2, 0.16, 14), COLORS.paving[1]!, { x: PLACES.tree.x, y: 0.12, z: PLACES.tree.z });
  body.add(prim.cyl(8, 8, 0.12, 8), COLORS.plaza, { x: PLACES.clockTower.x, y: 0.1, z: PLACES.clockTower.z });
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    glow.gem(PLACES.tree.x + Math.cos(a) * 10.6, 0.35, PLACES.tree.z + Math.sin(a) * 10.6, 0.2, CHRISTMAS_COLORS[i % 4]!);
  }

  // Railing along the curve: posts, a rail between each pair, and Christmas lights strung along it.
  const railInland = 0.35;
  let x = -170;
  let previous: { x: number; z: number } | null = null;
  let lightIndex = 0;
  while (x <= 110) {
    const p = KOWLOON_SHORE.pointInland(x, railInland);
    body.add(prim.box(0.16, 1.1, 0.16), COLORS.metal, { x: p.x, y: 0.55, z: p.z });
    if (previous) {
      const dx = p.x - previous.x;
      const dz = p.z - previous.z;
      const length = Math.hypot(dx, dz);
      body.add(prim.box(length, 0.1, 0.1), COLORS.metal, {
        x: (p.x + previous.x) / 2,
        y: 1.05,
        z: (p.z + previous.z) / 2,
        ry: -Math.atan2(dz, dx),
      });
      // Two lights on every span, red, gold and green in turn, with a white one now and then.
      for (const f of [0.3, 0.7]) {
        const color = CHRISTMAS_COLORS[lightIndex % CHRISTMAS_COLORS.length]!;
        lightIndex++;
        glow.gem(previous.x + dx * f, 1.3, previous.z + dz * f, 0.2, color);
      }
    }
    previous = p;
    x = KOWLOON_SHORE.advance(x, 6);
  }

  // Lamp posts along the water's edge, leaving room around the tree and the clock tower.
  const lamps: LampRecord[] = [];
  x = -150;
  while (x <= 110) {
    const lampAt = KOWLOON_SHORE.pointInland(x, 2.6);
    const tooCloseToTree = Math.hypot(lampAt.x - PLACES.tree.x, lampAt.z - PLACES.tree.z) < 15;
    const tooCloseToClock = Math.hypot(lampAt.x - PLACES.clockTower.x, lampAt.z - PLACES.clockTower.z) < 11;
    if (!tooCloseToTree && !tooCloseToClock) {
      const p = lampAt;
      const h = SIZES.lampHeight;
      // The lamp is drawn at the origin with its head leaning towards +z, then turned to face the water.
      const lampBody = new Shape();
      lampBody.placement = placementAt(p.x, p.z, KOWLOON_SHORE.headingAt(x));
      lampBody.add(prim.cyl(0.34, 0.46, 0.5, 6), COLORS.metal, { y: 0.25 });
      lampBody.add(prim.cyl(0.09, 0.15, h - 0.4, 6), COLORS.metal, { y: (h - 0.4) / 2 + 0.2 });
      lampBody.add(prim.box(0.1, 0.1, 0.9), COLORS.metal, { y: h - 0.35, z: 0.4 });
      lampBody.add(prim.box(0.55, 0.12, 0.55), COLORS.metal, { y: h - 0.05, z: 0.85 });
      body.absorb(lampBody);
      const bulb = new THREE.Vector3(0, h - 0.4, 0.85).applyMatrix4(lampBody.placement);
      glow.gem(bulb.x, bulb.y, bulb.z, 0.3, 0xffe6a8);
      lamps.push({ x: p.x, z: p.z, shoreX: x, height: h });
    }
    x = KOWLOON_SHORE.advance(x, 15);
  }

  // The Kai Tak runway, a strip of land out into Kowloon Bay, with its quay walls.
  const root = toWorld(KAI_TAK_RUNWAY.root[0], KAI_TAK_RUNWAY.root[1]);
  const tip = toWorld(KAI_TAK_RUNWAY.tip[0], KAI_TAK_RUNWAY.tip[1]);
  const length = Math.hypot(tip.x - root.x, tip.z - root.z);
  const width = KAI_TAK_RUNWAY.halfWidth * 2 * MAP_SCALE;
  const angle = -Math.atan2(tip.z - root.z, tip.x - root.x);
  body.add(prim.box(length, 2.6, width), COLORS.land, {
    x: (root.x + tip.x) / 2,
    y: -1.3,
    z: (root.z + tip.z) / 2,
    ry: angle,
  });

  const clock = buildClockTower(glow);
  return { body, clockTower: clock.shape, lamps, clockTowerHeight: clock.height };
}
