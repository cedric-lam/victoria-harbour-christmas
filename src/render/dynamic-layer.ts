import * as THREE from "three";

/**
 * Many small moving things drawn as one mesh: the boats, the turning parts of the Observation Wheel, Santa's
 * sleigh, the drones and the Peak Tram car. Each thing is one or more parts with its own matrix; every frame the
 * layer moves each part's vertices by its matrix into one shared buffer, so any number of moving things costs one
 * draw call per material instead of one per thing. The parts are small (a few thousand vertices in all), so this
 * costs a fraction of a millisecond.
 */
export class DynamicPart {
  /** Where the part is this frame. Set it, then call `DynamicLayer.update`. */
  readonly matrix = new THREE.Matrix4();
  /** A hidden part is folded to a single point, so it draws nothing. */
  visible = true;
  /** Set when the matrix or visibility changed, so the layer rewrites only what moved. */
  dirty = true;

  constructor(
    readonly positions: Float32Array,
    readonly normals: Float32Array | null,
    readonly colors: Float32Array,
    readonly offset: number,
  ) {}

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  set(matrix: THREE.Matrix4, visible = true): void {
    this.matrix.copy(matrix);
    this.visible = visible;
    this.dirty = true;
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.dirty = true;
  }
}

export class DynamicLayer {
  private readonly parts: DynamicPart[] = [];
  private vertexTotal = 0;
  private geometry: THREE.BufferGeometry | null = null;
  readonly mesh: THREE.Mesh;
  private readonly normalMatrix = new THREE.Matrix3();
  private readonly v = new THREE.Vector3();

  constructor(
    name: string,
    material: THREE.Material,
    private readonly lit: boolean,
  ) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.name = name;
    // The parts move anywhere over the harbour and up into the sky, so the mesh is never culled as a whole.
    this.mesh.frustumCulled = false;
  }

  /** Adds a part from a non-indexed geometry with positions and colours (and normals, for a lit layer). */
  add(geometry: THREE.BufferGeometry): DynamicPart {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const pos = (g.getAttribute("position").array as Float32Array).slice();
    const col = g.getAttribute("color") ? (g.getAttribute("color").array as Float32Array).slice() : new Float32Array(pos.length).fill(1);
    let nor: Float32Array | null = null;
    if (this.lit) {
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      nor = (g.getAttribute("normal").array as Float32Array).slice();
    }
    geometry.dispose();
    if (g !== geometry) g.dispose();
    const part = new DynamicPart(pos, nor, col, this.vertexTotal);
    this.vertexTotal += part.vertexCount;
    this.parts.push(part);
    return part;
  }

  /** Allocates the shared buffers. Call once, after every part has been added. */
  finish(): void {
    const g = new THREE.BufferGeometry();
    const positions = new Float32Array(this.vertexTotal * 3);
    const colors = new Float32Array(this.vertexTotal * 3);
    for (const p of this.parts) colors.set(p.colors, p.offset * 3);
    const position = new THREE.BufferAttribute(positions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", position);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (this.lit) {
      const normal = new THREE.BufferAttribute(new Float32Array(this.vertexTotal * 3), 3);
      normal.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("normal", normal);
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.geometry = g;
    this.update();
  }

  get vertexCount(): number {
    return this.vertexTotal;
  }

  /** Writes every part that moved into the shared buffer. */
  update(): void {
    const g = this.geometry;
    if (!g) return;
    const position = g.getAttribute("position") as THREE.BufferAttribute;
    const normal = this.lit ? (g.getAttribute("normal") as THREE.BufferAttribute) : null;
    const out = position.array as Float32Array;
    const outN = normal ? (normal.array as Float32Array) : null;
    let changed = false;
    for (const part of this.parts) {
      if (!part.dirty) continue;
      part.dirty = false;
      changed = true;
      const base = part.offset * 3;
      const n = part.vertexCount;
      if (!part.visible) {
        out.fill(0, base, base + n * 3);
        continue;
      }
      const e = part.matrix.elements;
      const src = part.positions;
      for (let i = 0; i < n; i++) {
        const x = src[i * 3]!;
        const y = src[i * 3 + 1]!;
        const z = src[i * 3 + 2]!;
        out[base + i * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        out[base + i * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        out[base + i * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      }
      if (outN && part.normals) {
        this.normalMatrix.getNormalMatrix(part.matrix);
        const m = this.normalMatrix.elements;
        const ns = part.normals;
        for (let i = 0; i < n; i++) {
          this.v.set(ns[i * 3]!, ns[i * 3 + 1]!, ns[i * 3 + 2]!);
          const x = m[0]! * this.v.x + m[3]! * this.v.y + m[6]! * this.v.z;
          const y = m[1]! * this.v.x + m[4]! * this.v.y + m[7]! * this.v.z;
          const z = m[2]! * this.v.x + m[5]! * this.v.y + m[8]! * this.v.z;
          const l = Math.hypot(x, y, z) || 1;
          outN[base + i * 3] = x / l;
          outN[base + i * 3 + 1] = y / l;
          outN[base + i * 3 + 2] = z / l;
        }
      }
    }
    if (changed) {
      position.needsUpdate = true;
      if (normal) normal.needsUpdate = true;
    }
  }
}

/** The three layers every moving thing draws into: lit bodies, self-lit glow, and additive light on the water. */
export interface DynamicLayers {
  readonly body: DynamicLayer;
  readonly glow: DynamicLayer;
  readonly water: DynamicLayer;
}
