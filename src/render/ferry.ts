import * as THREE from "three";
import { CAMERA, COLORS, SIZES, WORLD } from "./config";
import { PLACES } from "./shore";
import { prim, Shape, VertexBatch } from "./geometry";

/**
 * The Star Ferry: a double-ended hull (pointed at both ends), two cabin decks with a green
 * canopy over each, a funnel and a mast. It is static in Session 1.
 *
 * Structure, so a later session can move it without a rewrite:
 * - `root`  carries the position. Moving the ferry means moving this group.
 * - `hull`  is a child of `root` and carries the heading (rotation around y). Turning the ferry
 *           around for the return trip means rotating this group.
 * - `reflection` is also a child of `root` but is not turned with the hull, because the glints on
 *           the water always lie on the camera side of the boat.
 */
export interface Ferry {
  readonly root: THREE.Group;
  readonly hull: THREE.Group;
  readonly reflection: THREE.Mesh;
  readonly length: number;
  /** Highest point above the water, measured on the geometry. */
  readonly height: number;
}

type Point = readonly [number, number];

/** A pointed-at-both-ends outline. `length` is along x, `beam` across z. */
function outline(length: number, beam: number, scaleX = 1, scaleZ = 1): Point[] {
  const l = (length / 2) * scaleX;
  const b = (beam / 2) * scaleZ;
  const taper = beam * 0.45 * scaleX;
  return [
    [-l, 0],
    [-l + taper, -b],
    [l - taper, -b],
    [l, 0],
    [l - taper, b],
    [-l + taper, b],
  ];
}

/** Joins a lower and an upper outline into a closed slab with a flat top. Outlines must match in length. */
function loft(bottom: readonly Point[], top: readonly Point[], y0: number, y1: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const n = bottom.length;
  const v = (p: Point, y: number): number[] => [p[0], y, p[1]];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const bi = v(bottom[i]!, y0);
    const bj = v(bottom[j]!, y0);
    const ti = v(top[i]!, y1);
    const tj = v(top[j]!, y1);
    positions.push(...bj, ...bi, ...ti, ...bj, ...ti, ...tj);
  }
  // Flat top, as a fan around the first point of the upper outline's centre.
  const cx = top.reduce((s, p) => s + p[0], 0) / n;
  const cz = top.reduce((s, p) => s + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    positions.push(cx, y1, cz, ...v(top[j]!, y1), ...v(top[i]!, y1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function slab(shape: Shape, length: number, beam: number, y0: number, y1: number, color: number, flare = 1): void {
  shape.add(loft(outline(length, beam), outline(length, beam, flare, flare), y0, y1), color);
}

export function buildFerry(
  bodyMaterial: THREE.Material,
  glowMaterial: THREE.Material,
  additiveMaterial: THREE.Material,
): Ferry {
  const length = SIZES.ferryLength;
  const beam = 3.7;
  const shape = new Shape();
  const glow = new VertexBatch();

  // Hull: dark green, narrowing below the waterline, with a white band along the top edge.
  shape.add(
    loft(outline(length, beam, 0.93, 0.8), outline(length, beam), -0.7, 1.1),
    COLORS.ferryGreenDark,
  );
  slab(shape, length * 1.002, beam * 1.002, 0.55, 1.1, COLORS.ferryGreen);
  slab(shape, length * 1.01, beam * 1.01, 1.1, 1.32, COLORS.ferryWhite);

  // Lower deck.
  const lowerL = length * 0.76;
  const lowerB = beam * 0.8;
  slab(shape, lowerL, lowerB, 1.32, 2.62, COLORS.ferryWhite);
  slab(shape, lowerL + 0.9, lowerB + 0.7, 2.62, 2.84, COLORS.ferryGreen);

  // Upper deck.
  const upperL = length * 0.55;
  const upperB = beam * 0.66;
  slab(shape, upperL, upperB, 2.84, 3.9, COLORS.ferryWhite);
  slab(shape, upperL + 0.8, upperB + 0.6, 3.9, 4.1, COLORS.ferryGreen);

  // Funnel and mast.
  shape.add(prim.cyl(0.36, 0.46, 1.1, 8), COLORS.ferryFunnel, { x: 0.9, y: 4.1 + 0.55 });
  shape.add(prim.cyl(0.38, 0.38, 0.14, 8), COLORS.ferryGreenDark, { x: 0.9, y: 5.2 + 0.07 });
  shape.add(prim.cyl(0.05, 0.08, 2.1, 4), COLORS.metal, { x: -1.6, y: 4.1 + 1.05 });

  // Lit windows along both sides of both decks, and small navigation lights.
  const windowRows: { y: number; half: number; spacing: number; count: number }[] = [
    { y: 1.97, half: lowerB / 2, spacing: 1.05, count: Math.floor((lowerL - lowerB * 0.9 - 1.2) / 1.05) + 1 },
    { y: 3.37, half: upperB / 2, spacing: 1.0, count: Math.floor((upperL - upperB * 0.9 - 1.2) / 1.0) + 1 },
  ];
  const mirrored: { x: number; y: number; z: number; color: number }[] = [];
  for (const row of windowRows) {
    const width = (row.count - 1) * row.spacing;
    for (let i = 0; i < row.count; i++) {
      const x = -width / 2 + i * row.spacing;
      for (const side of [1, -1]) {
        const z = side * (row.half + 0.03);
        const color = (i + (side > 0 ? 0 : 1)) % 5 === 0 ? 0xfff2d0 : 0xffd27a;
        glow.quad(
          new THREE.Vector3(x - 0.36, row.y - 0.26, z),
          new THREE.Vector3(x + 0.36, row.y - 0.26, z),
          new THREE.Vector3(x + 0.36, row.y + 0.26, z),
          new THREE.Vector3(x - 0.36, row.y + 0.26, z),
          color,
          [0.95, 0.95, 0.95, 0.95],
        );
        if (side > 0) mirrored.push({ x, y: row.y, z: row.half, color });
      }
    }
  }
  glow.gem(-1.6, 6.3, 0, 0.17, 0xd9efe6);
  glow.gem(-upperL / 2 + 0.3, 4.25, 0.8, 0.14, 0xe2584a);
  glow.gem(-upperL / 2 + 0.3, 4.25, -0.8, 0.14, 0x5fd39a);

  const bounds = shape.bounds.clone();
  const body = new THREE.Mesh(shape.build(), bodyMaterial);
  body.name = "ferry-body";
  const windows = new THREE.Mesh(glow.build(), glowMaterial);
  windows.name = "ferry-windows";

  const hull = new THREE.Group();
  hull.name = "ferry-hull";
  hull.rotation.y = PLACES.ferry.heading;
  hull.add(body, windows);

  // Glints under the boat: each lit window on the camera side is mirrored a little way towards the viewer.
  const cot = 1 / Math.tan((CAMERA.elevationDeg * Math.PI) / 180);
  const az = (CAMERA.azimuthDeg * Math.PI) / 180;
  const ux = Math.sin(az);
  const uz = Math.cos(az);
  const glints = new VertexBatch();
  // Short broken glints under the lit windows, warm, fading away from the hull.
  const warm = new THREE.Color(0xffb060);
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const m of mirrored) {
    const color = new THREE.Color(m.color).lerp(warm, 0.35);
    for (let k = 0; k < 4; k++) {
      if (random() < 0.3) continue;
      const along = 0.9 + m.y * cot * 0.22 + k * 0.7;
      const cx = m.x + ux * along + uz * (random() - 0.5) * 0.4;
      const cz = m.z + uz * along - ux * (random() - 0.5) * 0.4;
      const half = 0.35 + random() * 0.25;
      const g = 0.45 * (1 - k / 4);
      glints.quad(
        new THREE.Vector3(cx - uz * half, 0.12, cz + ux * half),
        new THREE.Vector3(cx - ux * 0.14, 0.12, cz - uz * 0.14),
        new THREE.Vector3(cx + uz * half, 0.12, cz - ux * half),
        new THREE.Vector3(cx + ux * 0.14, 0.12, cz + uz * 0.14),
        color,
        [0, g, 0, g],
      );
    }
  }
  const reflection = new THREE.Mesh(glints.build(), additiveMaterial);
  reflection.name = "ferry-reflection";
  reflection.renderOrder = 2;

  const root = new THREE.Group();
  root.name = "star-ferry";
  root.position.set(PLACES.ferry.x, WORLD.waterY, PLACES.ferry.z);
  root.add(hull, reflection);

  return { root, hull, reflection, length, height: bounds.max.y };
}
