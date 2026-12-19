import * as THREE from "three";
import { COLORS, SIZES, WORLD } from "./config";
import { PLACES } from "./shore";
import { prim, Shape, VertexBatch } from "./geometry";

/**
 * The Star Ferry: a double-ended hull (pointed at both ends), two cabin decks with a green
 * canopy over each, a funnel and a mast.
 *
 * - `root`  carries the position.
 * - `hull`  is a child of `root` and carries the heading (rotation around y). The ferry is double-ended, so it
 *           never turns round: sailing back, the same hull simply goes the other way.
 * - `reflection` (glints beside the hull) and `wake` (foam behind it) turn with the hull. `setPose` flips the
 *           wake to trail behind whichever end is the stern, and scales it with the speed.
 */
export interface Ferry {
  readonly root: THREE.Group;
  readonly hull: THREE.Group;
  readonly reflection: THREE.Mesh;
  readonly wake: THREE.Mesh;
  readonly length: number;
  readonly beam: number;
  /** Places the ferry: position, heading, speed (0 to 1), direction (+1, -1 or 0 when berthed) and time in seconds. */
  setPose(x: number, z: number, heading: number, speed: number, direction: number, time: number): void;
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

  // Broken glints on the water beside the hull, under the lit windows on both sides. They turn with the hull, so
  // they lie beside it whichever way it heads and whichever side the camera looks from.
  const glints = new VertexBatch();
  const warm = new THREE.Color(0xffb060);
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const m of mirrored) {
    for (const side of [1, -1]) {
      const color = new THREE.Color(m.color).lerp(warm, 0.35);
      for (let k = 0; k < 4; k++) {
        if (random() < 0.3) continue;
        // Out from the hull side, further for the upper deck, broken into short diamonds that fade away.
        const out = beam / 2 + 0.5 + m.y * 0.18 + k * 0.75;
        const cx = m.x + (random() - 0.5) * 0.45;
        const cz = side * out;
        const half = 0.3 + random() * 0.22;
        const g = 0.42 * (1 - k / 4);
        glints.quad(
          new THREE.Vector3(cx - half, 0.12, cz),
          new THREE.Vector3(cx, 0.12, cz - 0.15),
          new THREE.Vector3(cx + half, 0.12, cz),
          new THREE.Vector3(cx, 0.12, cz + 0.15),
          color,
          [0, g, 0, g],
        );
      }
    }
  }
  const reflection = new THREE.Mesh(glints.build(), additiveMaterial);
  reflection.name = "ferry-reflection";
  reflection.renderOrder = 2;
  hull.add(reflection);

  // The wake: a V of broken foam spreading back from the stern, and churned water right behind it. It is drawn
  // towards local -x; the ferry flips it when it sails the other way, and scales it with its speed.
  const foam = new VertexBatch();
  const stern = -length / 2;
  const v = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0.1, z);
  for (const side of [1, -1]) {
    for (let k = 0; k < 11; k++) {
      const back = 0.6 + k * 1.55;
      const spread = beam * 0.32 + back * 0.36;
      const g = 0.38 * Math.pow(1 - k / 11, 1.3);
      if (k > 2 && random() < 0.25) continue;
      const cx = stern - back;
      const cz = side * spread;
      const half = 0.55 + random() * 0.35;
      foam.quad(v(cx - half, cz - side * 0.12), v(cx, cz - side * 0.3), v(cx + half, cz + side * 0.12), v(cx, cz + side * 0.3), 0xcfdcf0, [0, g, 0, g]);
    }
  }
  for (let k = 0; k < 7; k++) {
    const cx = stern - 0.5 - k * 1.4;
    const w = beam * 0.32 + k * 0.12;
    const g = 0.3 * (1 - k / 7);
    foam.quad(v(cx + 0.7, -w), v(cx + 0.7, w), v(cx - 0.7, w * 0.8), v(cx - 0.7, -w * 0.8), 0xa8bcd8, [g, g, g * 0.6, g * 0.6]);
  }
  // Bow wave: a short curl either side of the leading end.
  for (const side of [1, -1]) {
    foam.quad(v(length / 2 + 0.2, 0), v(length / 2 - 1.5, side * (beam / 2 + 0.6)), v(length / 2 - 3, side * (beam / 2 + 0.3)), v(length / 2 - 1.2, side * (beam / 2 - 0.1)), 0xcfdcf0, [0.3, 0.2, 0, 0.1]);
  }
  const wake = new THREE.Mesh(foam.build(), additiveMaterial);
  wake.name = "ferry-wake";
  wake.renderOrder = 2;
  wake.visible = false;
  hull.add(wake);

  const root = new THREE.Group();
  root.name = "star-ferry";
  root.position.set(PLACES.ferry.x, WORLD.waterY, PLACES.ferry.z);
  root.add(hull);

  /** Puts the ferry at a pose: position, heading, and a wake that follows its speed and direction. */
  const setPose = (x: number, z: number, heading: number, speed: number, direction: number, time: number): void => {
    root.position.set(x, WORLD.waterY, z);
    hull.rotation.y = heading;
    wake.visible = speed > 0.03 && direction !== 0;
    if (wake.visible) {
      // Sailing towards local -x, the stern is at +x: flip the wake to trail behind.
      const s = 0.35 + 0.65 * speed;
      wake.scale.set(direction > 0 ? s : -s, 1, 0.8 + 0.2 * speed + 0.04 * Math.sin(time * 2.1));
    }
    // A gentle roll and pitch on the swell, a little more while under way.
    hull.rotation.x = 0.012 * Math.sin(time * 0.9);
    hull.rotation.z = (0.006 + 0.006 * speed) * Math.sin(time * 0.7 + 1);
    reflection.scale.z = 1 + 0.06 * Math.sin(time * 1.7);
  };

  return { root, hull, reflection, wake, length, beam, height: bounds.max.y, setPose };
}
