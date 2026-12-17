import * as THREE from "three";
import { COLORS, PLACEMENT, SIZES, WORLD } from "./config";
import { prim, Shape, type VertexBatch } from "./geometry";

export interface LampRecord {
  readonly x: number;
  readonly z: number;
  readonly height: number;
}

export interface Promenade {
  /** Ground, kerb, railing and lamp posts. Lit by the scene lights. */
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
    glow.tri(centre, p0, p1, COLORS.clockFace, [0.9, 0.7, 0.7]);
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
  // A box is enough at this size. Two short ticks stand in for the hands.
  place(radius * 0.8, -0.3);
  place(radius * 0.55, 1.05);
}

function buildClockTower(glow: VertexBatch): { shape: Shape; height: number } {
  const shape = new Shape();
  const hands = new Shape();
  const { x, z } = PLACEMENT.clockTower;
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
        0xe8964a,
        [0.55, 0.55, 0.55, 0.55],
      );
      const wx = x + (half + 0.04) * side;
      glow.quad(
        new THREE.Vector3(wx, y - 0.9, z - 0.3),
        new THREE.Vector3(wx, y - 0.9, z + 0.3),
        new THREE.Vector3(wx, y + 0.9, z + 0.3),
        new THREE.Vector3(wx, y + 0.9, z - 0.3),
        0xe8964a,
        [0.55, 0.55, 0.55, 0.55],
      );
    }
  }
  shape.absorb(hands);
  return { shape, height };
}

/** The waterfront: ground, quay wall, kerb, railing, lamp posts and the clock tower. */
export function buildPromenade(glow: VertexBatch): Promenade {
  const body = new Shape();
  const near = WORLD.nearShoreZ;
  const depth = 320;

  // Ground and the wall down to the water.
  body.add(prim.box(WORLD.halfWidth * 2, 4, depth), COLORS.land, {
    x: 0,
    y: -2 - 0.02,
    z: near + depth / 2,
  });
  body.add(prim.box(WORLD.halfWidth * 2, 2.4, 0.5), COLORS.quay, { x: 0, y: -1.2, z: near - 0.05 });

  // Paving in long stripes parallel to the water.
  const stripes = 11;
  const stripeWidth = 3.6;
  for (let i = 0; i < stripes; i++) {
    body.add(prim.box(WORLD.halfWidth * 2, 0.06, stripeWidth), COLORS.paving[i % 2]!, {
      x: 0,
      y: 0.03,
      z: near + 1.4 + stripeWidth / 2 + i * stripeWidth,
    });
  }
  // Kerb along the edge.
  body.add(prim.box(WORLD.halfWidth * 2, 0.24, 0.9), COLORS.kerb, { x: 0, y: 0.12, z: near + 0.5 });

  // Round paved places under the tree and in front of the clock tower.
  body.add(prim.cyl(7.2, 7.2, 0.12, 10), COLORS.plaza, {
    x: PLACEMENT.tree.x,
    y: 0.08,
    z: PLACEMENT.tree.z,
  });
  body.add(prim.cyl(6.2, 6.2, 0.12, 8), COLORS.plaza, {
    x: PLACEMENT.clockTower.x,
    y: 0.08,
    z: PLACEMENT.clockTower.z,
  });

  // Railing: posts every few units and one rail.
  const railZ = near + 0.35;
  for (let x = -180; x <= 180; x += 6) {
    body.add(prim.box(0.16, 1.1, 0.16), COLORS.metal, { x, y: 0.55, z: railZ });
  }
  body.add(prim.box(360, 0.1, 0.1), COLORS.metal, { x: 0, y: 1.05, z: railZ });

  // Lamp posts along the water's edge, leaving room around the tree and the clock tower.
  const lamps: LampRecord[] = [];
  const lampZ = near + 2.6;
  for (let x = -135; x <= 135; x += 15) {
    const tooCloseToTree = Math.abs(x - PLACEMENT.tree.x) < 10;
    const tooCloseToClock = Math.abs(x - PLACEMENT.clockTower.x) < 8;
    if (tooCloseToTree || tooCloseToClock) continue;
    const h = SIZES.lampHeight;
    body.add(prim.cyl(0.34, 0.46, 0.5, 6), COLORS.metal, { x, y: 0.25, z: lampZ });
    body.add(prim.cyl(0.09, 0.15, h - 0.4, 6), COLORS.metal, { x, y: (h - 0.4) / 2 + 0.2, z: lampZ });
    // The lamp head leans out over the water.
    body.add(prim.box(0.1, 0.1, 0.9), COLORS.metal, { x, y: h - 0.35, z: lampZ - 0.4 });
    body.add(prim.box(0.55, 0.12, 0.55), COLORS.metal, { x, y: h - 0.05, z: lampZ - 0.85 });
    glow.gem(x, h - 0.4, lampZ - 0.85, 0.3, 0xffd9a0);
    lamps.push({ x, z: lampZ, height: h });
  }

  const clock = buildClockTower(glow);
  return { body, clockTower: clock.shape, lamps, clockTowerHeight: clock.height };
}
