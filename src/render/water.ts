import * as THREE from "three";
import { CAMERA, COLORS, HAZE, WORLD } from "./config";
import { ISLAND_SHORE, KOWLOON_SHORE, shoreSamples } from "./shore";
import type { FarShoreLight } from "./skyline";
import type { WindowLight } from "./facade";
import type { LampRecord } from "./promenade";
import { VertexBatch } from "./geometry";
import { Rng } from "./rng";

const CELL_X = 10;
const ROWS_ACROSS = 14;

/**
 * The water surface: one faceted sheet whose outline is the harbour. Each column of it runs from the Island
 * shoreline to the Kowloon shoreline, so it is narrow in the middle and wide at both ends. It reaches a
 * little under both quays so no gap shows at the edges. Each triangle has its own shade, darker near the
 * viewer and a little bluer towards the far shore.
 */
export function buildWaterGeometry(): THREE.BufferGeometry {
  const rng = new Rng(77);
  // One column every few units, plus one at every corner of either shore, so the water meets the traced polygons exactly.
  const columns = shoreSamples([ISLAND_SHORE, KOWLOON_SHORE], CELL_X);
  const cols = columns.length - 1;
  const x = (i: number): number => columns[i]!;

  const grid: THREE.Vector3[][] = [];
  const along: number[][] = [];
  for (let j = 0; j <= ROWS_ACROSS; j++) {
    const row: THREE.Vector3[] = [];
    const t: number[] = [];
    for (let i = 0; i <= cols; i++) {
      const far = ISLAND_SHORE.zAt(x(i)) - 1;
      const near = KOWLOON_SHORE.zAt(x(i)) + 1;
      const f = j / ROWS_ACROSS;
      row.push(new THREE.Vector3(x(i), WORLD.waterY + rng.range(-0.09, 0.09), far + (near - far) * f));
      t.push(f);
    }
    grid.push(row);
    along.push(t);
  }

  const far = new THREE.Color(COLORS.waterFar);
  const near = new THREE.Color(COLORS.waterNear);
  const tint = new THREE.Color();
  const positions: number[] = [];
  const colors: number[] = [];
  const push = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, f: number): void => {
    // Brighter towards the far side, with a gentle curve so the middle of the harbour stays dark.
    tint.copy(far).lerp(near, Math.min(1, Math.pow(f, 0.7)));
    tint.multiplyScalar(rng.range(0.8, 1.2));
    for (const v of [p, q, r]) {
      positions.push(v.x, v.y, v.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  for (let j = 0; j < ROWS_ACROSS; j++) {
    for (let i = 0; i < cols; i++) {
      const a = grid[j]![i]!;
      const b = grid[j]![i + 1]!;
      const c = grid[j + 1]![i + 1]!;
      const d = grid[j + 1]![i]!;
      const f = (along[j]![i]! + along[j + 1]![i]!) / 2;
      // Counter-clockwise seen from above.
      push(a, d, b, f);
      push(b, d, c, f);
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
  /** z of the haze wall. */
  readonly hazeZ: number;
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
  const y = WORLD.waterY + 0.14;

  const warm = new THREE.Color(0xff9238);
  const dashColor = new THREE.Color();

  /**
   * The reflection of one light: a broken column of short, soft glints in the colour of the light, a little warmer,
   * as on a rippled surface. It starts at (x, z0) and runs `length` along the ground direction that points down the
   * screen (`dir` 1 towards the camera, -1 away). Each glint is a flat diamond, bright in the middle and fading to
   * nothing at its ends, wider across the screen than down it. Some are skipped, so the column breaks up.
   */
  const streak = (x: number, z0: number, length: number, width: number, color: number, brightness: number, dir = 1): void => {
    const ux = towardCameraX * dir;
    const uz = towardCameraZ * dir;
    const sx = towardCameraZ;
    const sz = -towardCameraX;
    dashColor.set(color).lerp(warm, 0.62);
    const spacing = 0.85;
    const count = Math.max(2, Math.round(length / spacing));
    for (let i = 0; i < count; i++) {
      if (rng.chance(0.28)) continue;
      const f = (i + rng.range(-0.3, 0.3)) / count;
      const along = f * length;
      const drift = rng.range(-0.45, 0.45) * width;
      const cx = x + ux * along + sx * drift;
      const cz = z0 + uz * along + sz * drift;
      const half = width * rng.range(0.45, 0.95) * (1 - 0.3 * f);
      const thick = 0.22;
      const glow = 1.35 * brightness * Math.pow(1 - f, 1.1) * rng.range(0.6, 1);
      batch.quad(
        new THREE.Vector3(cx - sx * half, y, cz - sz * half),
        new THREE.Vector3(cx - ux * thick, y, cz - uz * thick),
        new THREE.Vector3(cx + sx * half, y, cz + sz * half),
        new THREE.Vector3(cx + ux * thick, y, cz + uz * thick),
        dashColor,
        [0, glow, 0, glow],
      );
    }
  };

  // Mirrored windows of the skyline.
  for (const w of sources.windows) {
    if (!w.always && !rng.chance(0.3)) continue;
    const h = w.y - WORLD.waterY;
    const mx = w.x + h * cot * towardCameraX;
    const mz = w.z + h * cot * towardCameraZ;
    // Where the Island shore and the Kowloon shore are at this x. The mirror image must fall on the water between them.
    const farZ = ISLAND_SHORE.zAt(mx);
    const waterSpan = KOWLOON_SHORE.zAt(mx) - farZ;
    const into = mz - farZ;
    if (into < 0.6 || into > waterSpan - 24) continue;
    // Fade with distance from the far shore, so the middle of the harbour stays dark.
    const fade = 1 - 0.85 * (into / waterSpan);
    if (w.always) {
      // Neon and outlined towers: a longer, brighter glint in the colour of the light.
      streak(mx, mz, rng.range(9, 16), Math.max(1.4, w.width * 0.9), w.color, 1.1 * w.strength * Math.max(fade, 0.5));
      continue;
    }
    streak(mx, mz, rng.range(5, 11), Math.max(1.1, w.width * 1.1), w.color, 0.95 * w.strength * Math.max(fade, 0.35));
  }

  // Waterfront lamps of the far shore.
  for (const l of sources.farShoreLights) {
    const h = l.y - WORLD.waterY;
    const mx = l.x + h * cot * towardCameraX;
    const mz = l.z + h * cot * towardCameraZ;
    if (mz < ISLAND_SHORE.zAt(mx) + 0.4 || !rng.chance(0.4)) continue;
    streak(mx, mz, rng.range(3, 8), rng.range(0.9, 1.4), l.color, 0.7);
  }

  // Lamps on the near promenade throw light onto the water beside the quay, and a pool on the paving.
  for (const lamp of sources.lamps) {
    // The curve of the shore decides where the water starts in front of the lamp.
    const edge = KOWLOON_SHORE.zAt(lamp.x) - 0.3;
    streak(lamp.x - 0.4, edge, rng.range(2.5, 4.5), 1.1, 0xffe6a8, 0.24, -1);
    batch.pool(lamp.x, 0.2, lamp.z, 3.6, 0xffe6a8, 0.22, 10);
  }

  // The clock tower is floodlit from below, so its cream walls show at night.
  batch.pool(sources.clockX, 0.2, sources.clockZ, 8, 0xffe6a8, 0.3, 12);

  // The tree: a broad warm and coloured spill on the water, and a glow on the plaza around its foot.
  for (let i = 0; i < 9; i++) {
    const offset = (i - 4) * 0.95 + rng.range(-0.3, 0.3);
    const color = sources.treeColors[i % sources.treeColors.length]!;
    const sx = sources.treeX + offset;
    streak(sx, KOWLOON_SHORE.zAt(sx) - 0.3, rng.range(5, 9), rng.range(1.1, 1.6), color, 0.4 - Math.abs(i - 4) * 0.035, -1);
  }
  // A soft glow around the tree, turned to face the default camera. It makes the small tree stand out
  // without making the tree any bigger. The tree's own body hides the half of it that is behind.
  const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = new THREE.Vector3(
    -Math.sin(azimuth) * Math.sin(elevation),
    Math.cos(elevation),
    -Math.cos(azimuth) * Math.sin(elevation),
  );
  // Behind the tree, along the line of sight, so the tree's own body hides the middle of the glow.
  const away = new THREE.Vector3(
    -Math.sin(azimuth) * Math.cos(elevation),
    -Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  );
  const haloCentre = new THREE.Vector3(sources.treeX, 4.2, sources.treeZ).addScaledVector(away, 5);
  const haloRadius = 8;
  const haloSegments = 16;
  for (let i = 0; i < haloSegments; i++) {
    const a0 = (i / haloSegments) * Math.PI * 2;
    const a1 = ((i + 1) / haloSegments) * Math.PI * 2;
    const rim = (a: number): THREE.Vector3 =>
      haloCentre.clone().addScaledVector(right, Math.cos(a) * haloRadius).addScaledVector(up, Math.sin(a) * haloRadius);
    batch.tri(haloCentre, rim(a0), rim(a1), 0xffd890, [0.2, 0, 0]);
  }
  batch.pool(sources.treeX, 0.2, sources.treeZ, 12, 0xffc060, 0.28, 16);
  batch.pool(sources.treeX, 0.21, sources.treeZ, 6.5, 0xffe6a8, 0.2, 14);
  batch.pool(sources.treeX, 0.22, sources.treeZ, 5, 0xe83a3a, 0.07, 12);

  // The haze wall stands just behind the farthest hills, wherever the curve of the shore puts them.
  addHaze(batch, sources.hazeZ);
  return batch;
}

/**
 * The haze above the city: a tall wall of additive light just behind the hills. It is teal, with a low
 * warm glow from the city. The hills and towers in front of it hide its lower part, so only the glow
 * above the skyline shows. Like everything else in this layer it costs no extra draw call.
 */
function addHaze(batch: VertexBatch, z: number): void {
  const columnWidth = 60;
  const bands = [-16, 2, 20, 40, 62, 90];
  const levels = [0.11, 0.08, 0.045, 0.02, 0.006, 0];
  // Stronger over the middle of the city, fading towards both ends. Evaluated at each vertex, so it is smooth.
  const across = (x: number): number => Math.max(0, 1 - Math.pow(Math.abs(x) / HAZE.halfWidth, 2)) * (0.5 + 0.5 * Math.exp(-Math.pow(x / 240, 2)));
  for (let x = -HAZE.halfWidth; x < HAZE.halfWidth; x += columnWidth) {
    const fl = across(x);
    const fr = across(x + columnWidth);
    for (let i = 0; i < bands.length - 1; i++) {
      const y0 = bands[i]!;
      const y1 = bands[i + 1]!;
      const lo = levels[i]!;
      const hi = levels[i + 1]!;
      if (lo <= 0 && hi <= 0) continue;
      batch.quad(
        new THREE.Vector3(x, y0, z),
        new THREE.Vector3(x + columnWidth, y0, z),
        new THREE.Vector3(x + columnWidth, y1, z),
        new THREE.Vector3(x, y1, z),
        HAZE.color,
        [lo * fl, lo * fr, hi * fr, hi * fl],
      );
    }
  }
}
