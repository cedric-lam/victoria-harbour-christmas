import * as THREE from "three";
import { COLORS, FESTIVE_LIGHT_COLORS, PLACEMENT, WORLD } from "./config";
import type { VertexBatch } from "./geometry";
import { Rng } from "./rng";

interface Peak {
  readonly x: number;
  readonly height: number;
  readonly width: number;
}

interface LayerSpec {
  readonly name: string;
  /** Where the slope starts (at ground level) and where the ridge is, as z values. */
  readonly zFront: number;
  readonly zRidge: number;
  /** The ridge falls away again behind it so the back is never seen as a wall. */
  readonly zBack: number;
  readonly baseHeight: number;
  readonly peaks: readonly Peak[];
  readonly color: number;
  readonly colorTop: number;
  readonly seed: number;
  /** How many strings of lights to hang on this layer. */
  readonly contourStrings: number;
  readonly roadStrings: number;
}

/** The ridge nearer the city, and the taller one behind it. */
const LAYERS: readonly LayerSpec[] = [
  {
    name: "far hills",
    zFront: -148,
    zRidge: -160,
    zBack: -192,
    baseHeight: 8,
    peaks: [
      // Victoria Peak: one clear summit behind Central, with a shoulder either side.
      { x: PLACEMENT.peakX, height: 42, width: 24 },
      { x: -75, height: 16, width: 40 },
      { x: 45, height: 15, width: 44 },
      { x: 150, height: 17, width: 62 },
      { x: -205, height: 15, width: 60 },
      { x: 285, height: 11, width: 60 },
    ],
    color: COLORS.hillFar,
    colorTop: 0x1a5860,
    seed: 11,
    contourStrings: 7,
    roadStrings: 3,
  },
  {
    name: "near hills",
    zFront: -142,
    zRidge: -152,
    zBack: -176,
    baseHeight: 6,
    peaks: [
      { x: -60, height: 14, width: 44 },
      { x: 30, height: 8, width: 40 },
      { x: 130, height: 12, width: 56 },
      { x: -220, height: 10, width: 60 },
      { x: 250, height: 11, width: 66 },
    ],
    color: COLORS.hillNear,
    colorTop: 0x124149,
    seed: 23,
    contourStrings: 6,
    roadStrings: 2,
  },
];

const SPACING_X = 11;
const ROWS = 5;
const SPAN = WORLD.halfWidth;

/** One faceted ridge. It can answer "how high is the ground here", so lights sit on the surface. */
class HillLayer {
  private readonly cols: number;
  private readonly xs: number[] = [];
  private readonly zs: number[] = [];
  /** heights[j][i], row 0 at the front, the last rows behind the ridge. */
  private readonly heights: number[][] = [];

  constructor(readonly spec: LayerSpec) {
    this.cols = Math.ceil((SPAN * 2) / SPACING_X);
    for (let i = 0; i <= this.cols; i++) this.xs.push(-SPAN + i * SPACING_X);

    for (let j = 0; j <= ROWS; j++) {
      this.zs.push(spec.zFront + ((spec.zRidge - spec.zFront) * j) / ROWS);
    }
    // Two rows behind the ridge that drop to the ground.
    this.zs.push(spec.zRidge + (spec.zBack - spec.zRidge) * 0.5);
    this.zs.push(spec.zBack);

    const rng = new Rng(spec.seed);
    const last = this.zs.length - 1;
    for (let j = 0; j <= last; j++) {
      const row: number[] = [];
      for (let i = 0; i <= this.cols; i++) {
        const ridge = this.ridge(this.xs[i]!);
        let y: number;
        if (j <= ROWS) {
          const t = j / ROWS;
          y = ridge * Math.pow(t, 1.25) + rng.range(-1, 1) * (0.5 + 3.2 * t) * (ridge / 20);
        } else if (j === ROWS + 1) {
          y = ridge * 0.72 + rng.range(-1.5, 1.5);
        } else {
          y = 0;
        }
        row.push(Math.max(0, y) + WORLD.groundY);
      }
      this.heights.push(row);
    }
  }

  private ridge(x: number): number {
    let h = this.spec.baseHeight;
    for (const p of this.spec.peaks) h += p.height * Math.exp(-(((x - p.x) / p.width) ** 2));
    return h;
  }

  /** Ground height at (x, z) on the same triangles the mesh is drawn with. */
  heightAt(x: number, z: number): number {
    const fx = (x + SPAN) / SPACING_X;
    const i = Math.min(this.cols - 1, Math.max(0, Math.floor(fx)));
    const u = Math.min(1, Math.max(0, fx - i));
    let j = 0;
    while (j < this.zs.length - 2 && z < this.zs[j + 1]!) j++;
    const z0 = this.zs[j]!;
    const z1 = this.zs[j + 1]!;
    const v = Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
    const a = this.heights[j]![i]!;
    const b = this.heights[j]![i + 1]!;
    const c = this.heights[j + 1]![i + 1]!;
    const d = this.heights[j + 1]![i]!;
    return u + v <= 1 ? a + u * (b - a) + v * (d - a) : c + (1 - u) * (d - c) + (1 - v) * (b - c);
  }

  /** z of the row at fraction `t` of the way from the front to the ridge. */
  zAt(t: number): number {
    return this.spec.zFront + (this.spec.zRidge - this.spec.zFront) * t;
  }

  /** The highest vertex of the layer, with its world position. */
  summit(): { x: number; y: number; z: number } {
    let best = { x: 0, y: -Infinity, z: 0 };
    for (let j = 0; j < this.heights.length; j++) {
      for (let i = 0; i <= this.cols; i++) {
        const y = this.heights[j]![i]!;
        if (y > best.y) best = { x: this.xs[i]!, y, z: this.zs[j]! };
      }
    }
    return best;
  }

  /** Highest point of the ridge, measured on the mesh. */
  get maxHeight(): number {
    let max = 0;
    for (const row of this.heights) for (const y of row) max = Math.max(max, y);
    return max;
  }

  build(): THREE.BufferGeometry {
    const rng = new Rng(this.spec.seed * 7 + 1);
    const low = new THREE.Color(this.spec.color);
    const high = new THREE.Color(this.spec.colorTop);
    const positions: number[] = [];
    const colors: number[] = [];
    const tint = new THREE.Color();
    const peak = this.maxHeight;

    const vertex = (i: number, j: number): THREE.Vector3 =>
      new THREE.Vector3(this.xs[i]!, this.heights[j]![i]!, this.zs[j]!);
    const push = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3): void => {
      const centre = (p.y + q.y + r.y) / 3;
      const f = Math.min(1, Math.max(0, (centre - WORLD.groundY) / peak));
      tint.copy(low).lerp(high, f * 0.9);
      // Each facet gets its own shade, which is what makes the ridge read as low-poly.
      tint.multiplyScalar(rng.range(0.82, 1.15));
      for (const v of [p, q, r]) {
        positions.push(v.x, v.y, v.z);
        colors.push(tint.r, tint.g, tint.b);
      }
    };

    for (let j = 0; j < this.zs.length - 1; j++) {
      for (let i = 0; i < this.cols; i++) {
        const a = vertex(i, j);
        const b = vertex(i + 1, j);
        const c = vertex(i + 1, j + 1);
        const d = vertex(i, j + 1);
        push(a, b, d);
        push(b, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

export interface Hills {
  readonly geometry: THREE.BufferGeometry;
  /** The top of Victoria Peak, in world coordinates. */
  readonly summit: { readonly x: number; readonly y: number; readonly z: number };
  /** Height of the highest hill above the water. */
  readonly peakHeight: number;
  readonly lightCount: number;
}

/**
 * The hills behind the skyline, as one mesh, with strings of small lights added to `glow`.
 * Some strings use a repeating red, green and gold pattern, the rest are warm.
 */
export function buildHills(glow: VertexBatch): Hills {
  const layers = LAYERS.map((spec) => new HillLayer(spec));
  const geometries = layers.map((layer) => layer.build());
  let lightCount = 0;

  layers.forEach((layer, layerIndex) => {
    const rng = new Rng(layer.spec.seed * 31 + 5);
    const festive = [0xe2584a, 0xf2c46a, 0x5fd39a, 0xf2c46a];
    const place = (x: number, z: number, color: number): void => {
      const y = layer.heightAt(x, z) + 0.55;
      glow.gem(x, y, z, 0.42, color);
      lightCount++;
    };

    // Contour strings run along the slope at a constant height, like a road or a row of homes.
    for (let s = 0; s < layer.spec.contourStrings; s++) {
      const t = 0.22 + (0.62 * (s + rng.next() * 0.6)) / layer.spec.contourStrings;
      const length = rng.range(60, 130);
      const x0 = rng.range(-SPAN * 0.7, SPAN * 0.7 - length);
      const isFestive = (s + layerIndex) % 2 === 0;
      const step = rng.range(2.3, 3.0);
      let n = 0;
      for (let x = x0; x < x0 + length; x += step) {
        const z = layer.zAt(t) + Math.sin(x * 0.07 + s) * 1.4;
        place(x, z, isFestive ? festive[n % festive.length]! : rng.weighted(FESTIVE_LIGHT_COLORS));
        n++;
      }
    }

    // Road strings climb the slope in a zigzag.
    for (let s = 0; s < layer.spec.roadStrings; s++) {
      const x0 = rng.range(-SPAN * 0.5, SPAN * 0.5);
      const dir = rng.chance(0.5) ? 1 : -1;
      const step = 0.045;
      let n = 0;
      for (let t = 0.12; t < 0.82; t += step) {
        const x = x0 + dir * (t - 0.12) * 60 + Math.sin(t * 14) * 7;
        place(x, layer.zAt(t), n % 3 === 0 ? 0xf2c46a : 0xffd9a0);
        n++;
      }
    }
  });

  // The Peak Tower: a small cluster of lights on the summit of Victoria Peak.
  const peakLayer = layers[0]!;
  const peakZ = peakLayer.zAt(1);
  const peakColors = [0xffd9a0, 0xf2c46a, 0xffd9a0, 0xe2584a, 0x5fd39a];
  for (let i = 0; i < 7; i++) {
    const px = PLACEMENT.peakX - 3 + i * 1.0;
    const py = peakLayer.heightAt(px, peakZ) + 0.9 + (i % 2) * 0.5;
    glow.gem(px, py, peakZ, 0.5, peakColors[i % peakColors.length]!);
    lightCount++;
  }

  // Merge the layers into one geometry.
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  for (const g of geometries) {
    positions.push(...(g.getAttribute("position").array as Float32Array));
    colors.push(...(g.getAttribute("color").array as Float32Array));
    normals.push(...(g.getAttribute("normal").array as Float32Array));
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.computeBoundingSphere();

  return {
    geometry: merged,
    summit: layers[0]!.summit(),
    peakHeight: Math.max(...layers.map((l) => l.maxHeight)) - WORLD.groundY,
    lightCount,
  };
}
