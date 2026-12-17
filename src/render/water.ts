import * as THREE from "three";
import { CAMERA, COLORS, WORLD } from "./config";
import type { FarShoreLight } from "./skyline";
import type { WindowLight } from "./facade";
import type { LampRecord } from "./promenade";
import { VertexBatch } from "./geometry";
import { Rng } from "./rng";

const CELL_X = 10;
const CELL_Z = 12;

/**
 * The water surface: one large faceted sheet. Each triangle has its own shade, darker near the viewer
 * and a little greener towards the far shore, where it reflects the glow of the sky and the hills.
 * It reaches under both quays so no gap shows at the edges.
 */
export function buildWaterGeometry(): THREE.BufferGeometry {
  const rng = new Rng(77);
  const z0 = WORLD.farShoreZ - 1;
  const z1 = WORLD.nearShoreZ + 1;
  const cols = Math.ceil((WORLD.halfWidth * 2) / CELL_X);
  const rows = Math.ceil((z1 - z0) / CELL_Z);
  const dz = (z1 - z0) / rows;

  const heights: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const row: number[] = [];
    for (let i = 0; i <= cols; i++) row.push(WORLD.waterY + rng.range(-0.09, 0.09));
    heights.push(row);
  }

  const far = new THREE.Color(COLORS.waterFar);
  const near = new THREE.Color(COLORS.waterNear);
  const tint = new THREE.Color();
  const positions: number[] = [];
  const colors: number[] = [];
  const vertex = (i: number, j: number): THREE.Vector3 =>
    new THREE.Vector3(-WORLD.halfWidth + i * CELL_X, heights[j]![i]!, z0 + j * dz);
  const push = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3): void => {
    const t = ((p.z + q.z + r.z) / 3 - z0) / (z1 - z0);
    // Brighter towards the far side, with a gentle curve so the middle of the harbour stays dark.
    tint.copy(far).lerp(near, Math.min(1, Math.pow(t, 0.7)));
    tint.multiplyScalar(rng.range(0.8, 1.2));
    for (const v of [p, q, r]) {
      positions.push(v.x, v.y, v.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = vertex(i, j);
      const b = vertex(i + 1, j);
      const c = vertex(i + 1, j + 1);
      const d = vertex(i, j + 1);
      // Counter-clockwise seen from above.
      push(a, d, b);
      push(b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export interface WaterLightSources {
  readonly windows: readonly WindowLight[];
  readonly farShoreLights: readonly FarShoreLight[];
  readonly lamps: readonly LampRecord[];
  readonly treeX: number;
  readonly treeZ: number;
  readonly treeColors: readonly number[];
  readonly clockX: number;
  readonly clockZ: number;
}

/**
 * Light streaks on the water and soft light pools on the ground, as one additive mesh.
 *
 * The streaks under the skyline are baked for the default camera angle: a window at height h shows
 * its reflection about h / tan(elevation) in front of the building, pushed sideways by the azimuth.
 * They stay put when the user orbits, which is fine for a soft, subtle effect. The tree and the lamps
 * stand on the near shore, which the camera cannot see mirrored, so they cast spill on the water beside
 * the quay instead.
 */
export function buildWaterLight(sources: WaterLightSources): VertexBatch {
  const rng = new Rng(404);
  const batch = new VertexBatch();
  const elevation = (CAMERA.elevationDeg * Math.PI) / 180;
  const azimuth = (CAMERA.azimuthDeg * Math.PI) / 180;
  const cot = 1 / Math.tan(elevation);
  const towardCameraX = Math.sin(azimuth);
  const towardCameraZ = Math.cos(azimuth);
  const waterSpan = WORLD.nearShoreZ - WORLD.farShoreZ;
  const y = WORLD.waterY + 0.14;

  /**
   * A shimmering strip. It starts bright at (x, z0) and fades to nothing `length` further on.
   * It runs along the ground direction that points straight down the screen, so it reads as vertical.
   * `dir` is 1 towards the camera and -1 away from it.
   */
  const streak = (x: number, z0: number, length: number, width: number, color: number, brightness: number, dir = 1): void => {
    const segments = 3;
    const c = new THREE.Color(color);
    const ux = towardCameraX * dir;
    const uz = towardCameraZ * dir;
    // Sideways across the strip, on the ground.
    const sx = towardCameraZ;
    const sz = -towardCameraX;
    let px = x;
    let pz = z0;
    let prevB = brightness;
    for (let s = 1; s <= segments; s++) {
      const f = s / segments;
      const jitter = rng.range(-0.28, 0.28) * width;
      const nx = x + ux * length * f + sx * jitter;
      const nz = z0 + uz * length * f + sz * jitter;
      const nb = brightness * (1 - f) * (s % 2 === 0 ? 0.75 : 1);
      const w0 = (width * (1 - (s - 1) * 0.12)) / 2;
      const w1 = (width * (1 - s * 0.12)) / 2;
      batch.quad(
        new THREE.Vector3(px - sx * w0, y, pz - sz * w0),
        new THREE.Vector3(px + sx * w0, y, pz + sz * w0),
        new THREE.Vector3(nx + sx * w1, y, nz + sz * w1),
        new THREE.Vector3(nx - sx * w1, y, nz - sz * w1),
        c,
        [prevB, prevB, nb, nb],
      );
      px = nx;
      pz = nz;
      prevB = nb;
    }
  };

  // Mirrored windows of the skyline.
  for (const w of sources.windows) {
    if (!rng.chance(0.1)) continue;
    const h = w.y - WORLD.waterY;
    const mx = w.x + h * cot * towardCameraX;
    const mz = w.z + h * cot * towardCameraZ;
    const into = mz - WORLD.farShoreZ;
    if (into < 0.6 || into > waterSpan - 24) continue;
    // Fade with distance from the far shore, so the middle of the harbour stays dark.
    const fade = 1 - 0.85 * (into / waterSpan);
    streak(mx, mz, rng.range(3.5, 8), Math.max(0.7, w.width * 0.9), w.color, 0.5 * w.strength * fade);
  }

  // Waterfront lamps of the far shore.
  for (const l of sources.farShoreLights) {
    const h = l.y - WORLD.waterY;
    const mx = l.x + h * cot * towardCameraX;
    const mz = l.z + h * cot * towardCameraZ;
    if (mz < WORLD.farShoreZ + 0.4 || !rng.chance(0.4)) continue;
    streak(mx, mz, rng.range(3, 9), rng.range(0.5, 1.0), l.color, 0.36);
  }

  // Lamps on the near promenade throw light onto the water beside the quay, and a pool on the paving.
  for (const lamp of sources.lamps) {
    const edge = WORLD.nearShoreZ - 0.3;
    streak(lamp.x - 0.6, edge, rng.range(5, 8), 0.9, 0xffd9a0, 0.34, -1);
    streak(lamp.x + 0.7, edge, rng.range(3, 6), 0.7, 0xffd9a0, 0.26, -1);
    batch.pool(lamp.x, 0.2, lamp.z - 0.6, 3.6, 0xffd9a0, 0.22, 10);
  }

  // The clock tower is floodlit from below, so its cream walls show at night.
  batch.pool(sources.clockX, 0.2, sources.clockZ, 7, 0xf2d9a0, 0.3, 12);

  // The tree: a broad warm and coloured spill on the water, and a glow on the plaza around its foot.
  const treeEdge = WORLD.nearShoreZ - 0.3;
  for (let i = 0; i < 9; i++) {
    const offset = (i - 4) * 0.95 + rng.range(-0.3, 0.3);
    const color = sources.treeColors[i % sources.treeColors.length]!;
    streak(sources.treeX + offset, treeEdge, rng.range(5, 10.5), rng.range(0.7, 1.2), color, 0.42 - Math.abs(i - 4) * 0.04, -1);
  }
  batch.pool(sources.treeX, 0.2, sources.treeZ, 8.5, 0xffb04a, 0.2, 14);
  batch.pool(sources.treeX, 0.21, sources.treeZ, 5, 0xe2584a, 0.07, 12);

  return batch;
}
