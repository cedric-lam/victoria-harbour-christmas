import * as THREE from "three";
import { COLORS, FESTIVE_LIGHT_COLORS, WORLD } from "./config";
import type { VertexBatch } from "./geometry";
import { Rng } from "./rng";
import { hash3, TwinkleMode, type TwinkleBatch } from "./twinkle";
import { ISLAND_SHORE, KOWLOON_SHORE, PEAK_X, type Shoreline } from "./shore";

interface Peak {
  readonly x: number;
  readonly height: number;
  readonly width: number;
}

interface LayerSpec {
  readonly name: string;
  /** The shore the hills stand behind. The rows of the mesh follow its curve. */
  readonly shore: Shoreline;
  /** +1 when the hills lie at larger z than the shore (behind Kowloon), -1 when they lie at smaller z (behind the Island). */
  readonly side: 1 | -1;
  /** How far behind the shore the slope starts (at ground level), where the ridge is, and where it falls back to the ground. */
  readonly frontOffset: number;
  readonly ridgeOffset: number;
  readonly backOffset: number;
  readonly baseHeight: number;
  readonly peaks: readonly Peak[];
  readonly color: number;
  readonly colorTop: number;
  readonly seed: number;
  /** How many strings of lights to hang on this layer. */
  readonly contourStrings: number;
  readonly roadStrings: number;
}

/** The hills behind the Island (with the Peak), and lower hills behind Kowloon. */
const LAYERS: readonly LayerSpec[] = [
  {
    name: "far hills",
    shore: ISLAND_SHORE,
    side: -1,
    frontOffset: 54,
    ridgeOffset: 67,
    backOffset: 94,
    baseHeight: 8,
    peaks: [
      // Victoria Peak: one clear summit behind Central, with a shoulder either side.
      { x: PEAK_X, height: 40, width: 26 },
      { x: 60, height: 20, width: 40 },
      { x: -20, height: 15, width: 44 },
      { x: -110, height: 22, width: 36 },
      { x: -250, height: 24, width: 60 },
      { x: 230, height: 14, width: 60 },
    ],
    color: COLORS.hillFar,
    colorTop: 0x2c3a5c,
    seed: 11,
    contourStrings: 7,
    roadStrings: 3,
  },
  {
    name: "near hills",
    shore: ISLAND_SHORE,
    side: -1,
    frontOffset: 47,
    ridgeOffset: 57,
    backOffset: 80,
    baseHeight: 6,
    peaks: [
      { x: -30, height: 14, width: 44 },
      { x: 60, height: 8, width: 40 },
      { x: 150, height: 12, width: 56 },
      { x: -200, height: 10, width: 60 },
      { x: 270, height: 11, width: 66 },
    ],
    color: COLORS.hillNear,
    colorTop: 0x243050,
    seed: 23,
    contourStrings: 6,
    roadStrings: 2,
  },
  {
    name: "Kowloon hills",
    shore: KOWLOON_SHORE,
    side: 1,
    // Low and far back, behind the whole street grid: from the lowest camera angle these must still clear the
    // tree and the clock tower, and they must not bury the northern blocks of the city.
    frontOffset: 188,
    ridgeOffset: 212,
    backOffset: 250,
    baseHeight: 3,
    peaks: [
      { x: -120, height: 6, width: 70 },
      { x: 60, height: 7, width: 80 },
      { x: 220, height: 5, width: 70 },
    ],
    color: COLORS.hillNear,
    colorTop: 0x14203a,
    seed: 37,
    contourStrings: 3,
    roadStrings: 0,
  },
];

const SPACING_X = 11;
const ROWS = 5;
const SPAN = WORLD.halfWidth;

/** One faceted ridge. It can say where a point on its surface is, so lights sit on it exactly. */
class HillLayer {
  private readonly cols: number;
  private readonly xs: number[] = [];
  /** [row][column]. Row 0 is the front of the slope, the last rows are behind the ridge. */
  private readonly zs: number[][] = [];
  private readonly heights: number[][] = [];
  private readonly rowCount: number;

  constructor(readonly spec: LayerSpec) {
    this.cols = Math.ceil((SPAN * 2) / SPACING_X);
    for (let i = 0; i <= this.cols; i++) this.xs.push(-SPAN + i * SPACING_X);

    // Row offsets behind the shore: ROWS steps up the slope to the ridge, then two rows falling back.
    const offsets: number[] = [];
    for (let j = 0; j <= ROWS; j++) {
      offsets.push(spec.frontOffset + ((spec.ridgeOffset - spec.frontOffset) * j) / ROWS);
    }
    offsets.push(spec.ridgeOffset + (spec.backOffset - spec.ridgeOffset) * 0.5);
    offsets.push(spec.backOffset);
    this.rowCount = offsets.length;

    const rng = new Rng(spec.seed);
    for (let j = 0; j < this.rowCount; j++) {
      const zRow: number[] = [];
      const hRow: number[] = [];
      for (let i = 0; i <= this.cols; i++) {
        const x = this.xs[i]!;
        // The row follows the shore, so the hills curve with it.
        zRow.push(spec.shore.zAt(x) + spec.side * offsets[j]!);
        const ridge = this.ridge(x);
        let y: number;
        if (j <= ROWS) {
          const t = j / ROWS;
          y = ridge * Math.pow(t, 1.25) + rng.range(-1, 1) * (0.5 + 3.2 * t) * (ridge / 20);
        } else if (j === ROWS + 1) {
          y = ridge * 0.72 + rng.range(-1.5, 1.5);
        } else {
          y = 0;
        }
        hRow.push(Math.max(0, y) + WORLD.groundY);
      }
      this.zs.push(zRow);
      this.heights.push(hRow);
    }
  }

  private ridge(x: number): number {
    let h = this.spec.baseHeight;
    for (const p of this.spec.peaks) h += p.height * Math.exp(-(((x - p.x) / p.width) ** 2));
    return h;
  }

  private vertex(i: number, j: number): THREE.Vector3 {
    return new THREE.Vector3(this.xs[i]!, this.heights[j]![i]!, this.zs[j]![i]!);
  }

  /**
   * A point on the surface, found on the same triangles the mesh is drawn with. `x` is along the shore and
   * `t` is how far up the slope: 0 at the front, 1 at the ridge.
   */
  pointAt(x: number, t: number): THREE.Vector3 {
    const fx = (x + SPAN) / SPACING_X;
    const i = Math.min(this.cols - 1, Math.max(0, Math.floor(fx)));
    const u = Math.min(1, Math.max(0, fx - i));
    const fj = Math.min(ROWS, Math.max(0, t * ROWS));
    const j = Math.min(ROWS - 1, Math.floor(fj));
    const v = fj - j;
    const a = this.vertex(i, j);
    const b = this.vertex(i + 1, j);
    const c = this.vertex(i + 1, j + 1);
    const d = this.vertex(i, j + 1);
    // Same split as `build`: triangles (a, b, d) and (b, c, d).
    return u + v <= 1
      ? a.clone().add(b.clone().sub(a).multiplyScalar(u)).add(d.clone().sub(a).multiplyScalar(v))
      : c.clone().add(d.clone().sub(c).multiplyScalar(1 - u)).add(b.clone().sub(c).multiplyScalar(1 - v));
  }

  /** Height of the surface at shore position x, `inland` units behind the shore. 0 in front of the slope. */
  heightInland(x: number, inland: number): number {
    const s = this.spec;
    if (inland <= s.frontOffset) return WORLD.groundY;
    const t = Math.min(1, (inland - s.frontOffset) / (s.ridgeOffset - s.frontOffset));
    return this.pointAt(x, t).y;
  }

  /** The highest vertex of the layer, in world coordinates. */
  summit(): THREE.Vector3 {
    let best = new THREE.Vector3(0, -Infinity, 0);
    for (let j = 0; j < this.rowCount; j++) {
      for (let i = 0; i <= this.cols; i++) {
        if (this.heights[j]![i]! > best.y) best = this.vertex(i, j);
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

    for (let j = 0; j < this.rowCount - 1; j++) {
      for (let i = 0; i < this.cols; i++) {
        const a = this.vertex(i, j);
        const b = this.vertex(i + 1, j);
        const c = this.vertex(i + 1, j + 1);
        const d = this.vertex(i, j + 1);
        // Wound so the surface faces up, whichever way the rows run.
        if (this.spec.side < 0) {
          push(a, b, d);
          push(b, c, d);
        } else {
          push(a, d, b);
          push(b, d, c);
        }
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
  /** z of the farthest hill behind the Island, so the haze can stand just behind it. */
  readonly farthestZ: number;
  /** Height of the highest hill above the water. */
  readonly peakHeight: number;
  /** Height of the Island ground at shore position x, `inland` units behind the Island shore: 0 on the flat, rising up the hills. */
  readonly islandGroundAt: (x: number, inland: number) => number;
  readonly lightCount: number;
}

/**
 * The hills: the Peak and its ridges behind the Island, and lower hills behind Kowloon. They are one mesh.
 * Strings of small lights are added to `glow`. Some strings repeat red, gold and green, the rest are warm white.
 */
export function buildHills(glow: VertexBatch, twinkle?: TwinkleBatch): Hills {
  const layers = LAYERS.map((spec) => new HillLayer(spec));
  const geometries = layers.map((layer) => layer.build());
  let lightCount = 0;

  layers.forEach((layer, layerIndex) => {
    const rng = new Rng(layer.spec.seed * 31 + 5);
    const festive = [0xe83a3a, 0xffc94a, 0x3fd36a, 0xffc94a];
    const place = (x: number, t: number, color: number): void => {
      const p = layer.pointAt(x, t);
      // About a third of the hill lights shimmer slowly; the choice comes from the position, not the random numbers.
      const h = hash3(p.x, p.y, p.z);
      if (twinkle && h < 0.35) twinkle.bulb(new THREE.Vector3(p.x, p.y + 0.55, p.z), 0.75, color, 0.95, TwinkleMode.twinkle, h * 60, 0.6 + h * 2.4);
      else glow.gem(p.x, p.y + 0.55, p.z, 0.42, color);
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
        place(x, t, isFestive ? festive[n % festive.length]! : rng.weighted(FESTIVE_LIGHT_COLORS));
        n++;
      }
    }

    // Road strings climb the slope in a zigzag.
    for (let s = 0; s < layer.spec.roadStrings; s++) {
      const x0 = rng.range(-SPAN * 0.5, SPAN * 0.5);
      const dir = rng.chance(0.5) ? 1 : -1;
      let n = 0;
      for (let t = 0.12; t < 0.82; t += 0.045) {
        place(x0 + dir * (t - 0.12) * 60 + Math.sin(t * 14) * 7, t, n % 3 === 0 ? 0xffe6a8 : 0xfff2d0);
        n++;
      }
    }
  });

  // The Peak Tower: a small cluster of lights on the summit of Victoria Peak.
  const peakLayer = layers[0]!;
  const peakColors = [0xfff2d0, 0xffd27a, 0xfff2d0, 0xe83a3a, 0x3fd36a];
  for (let i = 0; i < 7; i++) {
    const p = peakLayer.pointAt(PEAK_X - 3 + i * 1.0, 1);
    glow.gem(p.x, p.y + 0.9 + (i % 2) * 0.5, p.z, 0.5, peakColors[i % peakColors.length]!);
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

  // The farthest hill behind the Island: the haze stands just behind it.
  const farthest = Math.min(...layers.filter((l) => l.spec.side < 0).map((l) => l.spec.shore.zAt(0) - l.spec.backOffset));

  return {
    geometry: merged,
    summit: peakLayer.summit(),
    farthestZ: farthest,
    peakHeight: Math.max(...layers.map((l) => l.maxHeight)) - WORLD.groundY,
    islandGroundAt: (x, inland) =>
      Math.max(...layers.filter((l) => l.spec.side < 0).map((l) => l.heightInland(x, inland))),
    lightCount,
  };
}
