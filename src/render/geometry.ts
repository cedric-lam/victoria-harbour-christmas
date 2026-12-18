import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Where and how a primitive is placed inside a model. Angles are in radians. */
export interface Placement {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const tint = new THREE.Color();

/** Low-poly primitives. Segment counts are small on purpose: the faceted look is the style. */
export const prim = {
  box: (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d),
  /**
   * A box without its bottom face, for buildings and roof caps standing on the ground: the camera never looks up at
   * them, so the bottom is never seen. Ten triangles instead of twelve.
   */
  block: (w: number, h: number, d: number): THREE.BufferGeometry => {
    const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    // BoxGeometry's faces are +x, -x, +y, -y, +z, -z, six vertices each once non-indexed. Drop -y.
    const keep = (attr: THREE.BufferAttribute): THREE.BufferAttribute => {
      const n = attr.itemSize;
      const a = attr.array as Float32Array;
      const out = new Float32Array(30 * n);
      out.set(a.subarray(0, 18 * n), 0);
      out.set(a.subarray(24 * n, 36 * n), 18 * n);
      return new THREE.BufferAttribute(out, n);
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", keep(box.getAttribute("position") as THREE.BufferAttribute));
    g.setAttribute("normal", keep(box.getAttribute("normal") as THREE.BufferAttribute));
    box.dispose();
    return g;
  },
  cyl: (top: number, bottom: number, height: number, segments = 6): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(top, bottom, height, segments, 1),
  cone: (radius: number, height: number, segments = 5): THREE.BufferGeometry =>
    new THREE.ConeGeometry(radius, height, segments, 1),
  octa: (radius: number): THREE.BufferGeometry => new THREE.OctahedronGeometry(radius, 0),
  ico: (radius: number): THREE.BufferGeometry => new THREE.IcosahedronGeometry(radius, 0),
};

/**
 * Builds one model out of many primitives. Each primitive gets a flat colour baked into its
 * vertices, and `build()` merges them into one geometry, so a whole model costs one draw call.
 */
export class Shape {
  private readonly parts: THREE.BufferGeometry[] = [];
  /**
   * When set, every part added afterwards is moved and turned by this matrix. A building is drawn at the
   * origin facing +z, then placed on a curved shore by setting this to its position and heading.
   */
  placement: THREE.Matrix4 | null = null;
  /** The box around everything added so far, in the model's own coordinates. */
  readonly bounds = new THREE.Box3();

  add(geometry: THREE.BufferGeometry, color: number, at: Placement = {}): this {
    // Indexed and non-indexed geometries cannot be merged together, so everything is non-indexed.
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    euler.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0);
    quaternion.setFromEuler(euler);
    position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    scale.set(at.sx ?? 1, at.sy ?? 1, at.sz ?? 1);
    matrix.compose(position, quaternion, scale);
    part.applyMatrix4(matrix);
    if (this.placement) part.applyMatrix4(this.placement);

    tint.set(color);
    const count = part.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    part.deleteAttribute("uv");
    geometry.dispose();
    part.computeBoundingBox();
    this.bounds.union(part.boundingBox!);
    this.parts.push(part);
    return this;
  }

  /** Takes over every part of another shape, so many small models can be merged into one mesh. */
  absorb(other: Shape): this {
    this.parts.push(...other.parts);
    this.bounds.union(other.bounds);
    other.parts.length = 0;
    return this;
  }

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error("A model needs at least one part");
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    // Every triangle owns its vertices, so this gives each face its own flat normal.
    merged.computeVertexNormals();
    return merged;
  }
}

/**
 * A roof with a triangular cross-section: a gable. The ridge runs along x.
 * It sits on y = 0, is `width` wide along x and `depth` wide along z.
 */
export function gableGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const w = width / 2;
  const d = depth / 2;
  // prettier-ignore
  const positions = new Float32Array([
    // front slope (+z)
    -w, 0, d,   w, 0, d,   w, height, 0,
    -w, 0, d,   w, height, 0,   -w, height, 0,
    // back slope (-z)
    w, 0, -d,   -w, 0, -d,   -w, height, 0,
    w, 0, -d,   -w, height, 0,   w, height, 0,
    // right gable (+x)
    w, 0, d,   w, 0, -d,   w, height, 0,
    // left gable (-x)
    -w, 0, -d,   -w, 0, d,   -w, height, 0,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A column with a right-angled triangular cross-section: its wide side is a wall of the building
 * (`base` wide, facing +z) and its point is at the middle of the tower. Four of these, turned by 90
 * degrees and given different heights, make the stepped top of the Bank of China Tower.
 * It stands on y = 0 and its point is at x = 0, z = 0.
 */
export function triPrismGeometry(base: number, height: number): THREE.BufferGeometry {
  const w = base / 2;
  const h = height;
  // prettier-ignore
  const positions = new Float32Array([
    // wall (+z)
    -w, 0, w,   w, 0, w,   w, h, w,
    -w, 0, w,   w, h, w,   -w, h, w,
    // right slope
    w, 0, w,   0, 0, 0,   0, h, 0,
    w, 0, w,   0, h, 0,   w, h, w,
    // left slope
    0, 0, 0,   -w, 0, w,   -w, h, w,
    0, 0, 0,   -w, h, w,   0, h, 0,
    // top
    -w, h, w,   w, h, w,   0, h, 0,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Collects coloured triangles with per-vertex colours. It is used for everything that glows
 * (lit windows, lamp bulbs, clock faces) and for the additive light on the water and ground.
 * Each batch becomes one mesh, so any number of quads costs one draw call.
 */
export class VertexBatch {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly c = new THREE.Color();
  private readonly moved = new THREE.Vector3();
  /** When set, every vertex added afterwards is moved and turned by this matrix. See `Shape.placement`. */
  placement: THREE.Matrix4 | null = null;

  get triangleCount(): number {
    return this.positions.length / 9;
  }

  get isEmpty(): boolean {
    return this.positions.length === 0;
  }

  private push(p: THREE.Vector3, color: number | THREE.Color, brightness: number): void {
    if (this.placement) {
      this.moved.copy(p).applyMatrix4(this.placement);
      this.positions.push(this.moved.x, this.moved.y, this.moved.z);
    } else {
      this.positions.push(p.x, p.y, p.z);
    }
    if (typeof color === "number") this.c.set(color);
    else this.c.copy(color);
    this.colors.push(this.c.r * brightness, this.c.g * brightness, this.c.b * brightness);
  }

  tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: number | THREE.Color,
    brightness: [number, number, number] = [1, 1, 1],
  ): this {
    this.push(a, color, brightness[0]);
    this.push(b, color, brightness[1]);
    this.push(c, color, brightness[2]);
    return this;
  }

  /** A quad from four corners in order around its edge. `brightness` scales the colour per corner. */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: number | THREE.Color,
    brightness: [number, number, number, number] = [1, 1, 1, 1],
  ): this {
    this.tri(a, b, c, color, [brightness[0], brightness[1], brightness[2]]);
    this.tri(a, c, d, color, [brightness[0], brightness[2], brightness[3]]);
    return this;
  }

  /** A small diamond facing +z, used for far lights that only need to be a few pixels wide. */
  diamond(x: number, y: number, z: number, radius: number, color: number, brightness = 1): this {
    const top = new THREE.Vector3(x, y + radius, z);
    const right = new THREE.Vector3(x + radius, y, z);
    const bottom = new THREE.Vector3(x, y - radius, z);
    const left = new THREE.Vector3(x - radius, y, z);
    return this.quad(left, bottom, right, top, color, [brightness, brightness, brightness, brightness]);
  }

  /** A flat disc on the horizontal plane that fades from `brightness` in the middle to nothing at the rim. */
  pool(x: number, y: number, z: number, radius: number, color: number, brightness: number, segments = 10): this {
    const centre = new THREE.Vector3(x, y, z);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p0 = new THREE.Vector3(x + Math.cos(a0) * radius, y, z + Math.sin(a0) * radius);
      const p1 = new THREE.Vector3(x + Math.cos(a1) * radius, y, z + Math.sin(a1) * radius);
      this.tri(centre, p1, p0, color, [brightness, 0, 0]);
    }
    return this;
  }

  /**
   * A thin lit line from `a` to `b`. `side` is a unit vector across the line, in the plane of the
   * surface the line lies on. Used for X-braces, roof outlines and coloured building edges.
   */
  strip(
    a: THREE.Vector3,
    b: THREE.Vector3,
    width: number,
    side: THREE.Vector3,
    color: number | THREE.Color,
    brightness = 1,
  ): this {
    const h = side.clone().multiplyScalar(width / 2);
    return this.quad(
      a.clone().sub(h),
      a.clone().add(h),
      b.clone().add(h),
      b.clone().sub(h),
      color,
      [brightness, brightness, brightness, brightness],
    );
  }

  /** A small octahedron, used for the strings of lights on the hills. */
  gem(x: number, y: number, z: number, radius: number, color: number): this {
    const t = new THREE.Vector3(x, y + radius, z);
    const b = new THREE.Vector3(x, y - radius, z);
    const px = new THREE.Vector3(x + radius, y, z);
    const nx = new THREE.Vector3(x - radius, y, z);
    const pz = new THREE.Vector3(x, y, z + radius);
    const nz = new THREE.Vector3(x, y, z - radius);
    this.tri(t, pz, px, color).tri(t, px, nz, color).tri(t, nz, nx, color).tri(t, nx, pz, color);
    this.tri(b, px, pz, color).tri(b, nz, px, color).tri(b, nx, nz, color).tri(b, pz, nx, color);
    return this;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** A matrix that stands something at (x, y, z) turned by `heading` about the y axis. */
export function placementAt(x: number, z: number, heading: number, y = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(heading));
}

/** A closed ring of points at height y: a plan outline given as [x, z] pairs, scaled and moved. */
export function ring(outline: readonly (readonly [number, number])[], y: number, scale = 1, cx = 0, cz = 0): THREE.Vector3[] {
  return outline.map(([x, z]) => new THREE.Vector3(cx + x * scale, y, cz + z * scale));
}

/** A regular polygon outline with `sides` corners on a circle of `radius`, the first corner at `start` radians. */
export function polygonOutline(sides: number, radius: number, start = 0, stretchX = 1, stretchZ = 1): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const a = start + (i / sides) * Math.PI * 2;
    out.push([Math.cos(a) * radius * stretchX, Math.sin(a) * radius * stretchZ]);
  }
  return out;
}

/** A square of half-size `a` with its corners cut back by `c`: eight corners. Two IFC and One IFC use it. */
export function chamferedSquare(a: number, c: number): [number, number][] {
  return [
    [a - c, a],
    [a, a - c],
    [a, -(a - c)],
    [a - c, -a],
    [-(a - c), -a],
    [-a, -(a - c)],
    [-a, a - c],
    [-(a - c), a],
  ];
}

/**
 * A solid made by joining rings of points, bottom to top: tapered towers, triangular towers, curved roofs.
 * Every ring must have the same number of points. Each side face is wound to face away from the middle, so the
 * lit material shades the outside, and the top ring is closed with a fan. Rings may be tilted (points at
 * different heights) for sloped tops.
 */
export function loftGeometry(rings: readonly (readonly THREE.Vector3[])[], capTop = true): THREE.BufferGeometry {
  const positions: number[] = [];
  const push = (...ps: THREE.Vector3[]): void => {
    for (const p of ps) positions.push(p.x, p.y, p.z);
  };
  const n = rings[0]!.length;
  const centreOf = (r: readonly THREE.Vector3[]): THREE.Vector3 => {
    const c = new THREE.Vector3();
    for (const p of r) c.add(p);
    return c.multiplyScalar(1 / r.length);
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const lo = rings[k]!;
    const hi = rings[k + 1]!;
    const centre = centreOf(lo).add(centreOf(hi)).multiplyScalar(0.5);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = lo[i]!;
      const b = lo[j]!;
      const c = hi[j]!;
      const d = hi[i]!;
      const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a));
      if (normal.lengthSq() < 1e-10) normal.crossVectors(c.clone().sub(b), d.clone().sub(b));
      const out = a.clone().add(b).add(c).add(d).multiplyScalar(0.25).sub(centre);
      out.y = 0;
      if (normal.dot(out) >= 0) push(a, b, c, a, c, d);
      else push(a, c, b, a, d, c);
    }
  }
  if (capTop) {
    const top = rings[rings.length - 1]!;
    const c = centreOf(top);
    for (let i = 0; i < n; i++) {
      const p = top[i]!;
      const q = top[(i + 1) % n]!;
      const normal = new THREE.Vector3().crossVectors(p.clone().sub(c), q.clone().sub(c));
      if (normal.y >= 0) push(c, p, q);
      else push(c, q, p);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A strip of quads between two polylines of equal length, as one geometry. `up` is the direction the
 * strip should face; triangles are wound to match, so the lit material shades the right side.
 * Used for land, quay walls, paving and kerbs that follow a curved shore.
 */
export function stripGeometry(
  a: readonly THREE.Vector3[],
  b: readonly THREE.Vector3[],
  up: THREE.Vector3,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const push = (...ps: THREE.Vector3[]): void => {
    for (const p of ps) positions.push(p.x, p.y, p.z);
  };
  for (let i = 0; i < a.length - 1; i++) {
    const a0 = a[i]!;
    const a1 = a[i + 1]!;
    const b0 = b[i]!;
    const b1 = b[i + 1]!;
    const normal = new THREE.Vector3().crossVectors(b0.clone().sub(a0), a1.clone().sub(a0));
    if (normal.dot(up) >= 0) {
      push(a0, b0, a1, b0, b1, a1);
    } else {
      push(a0, a1, b0, b0, a1, b1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
