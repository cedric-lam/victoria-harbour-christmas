import * as THREE from "three";
import { FESTIVE } from "./config";

/** The glow round each bulb, and the smallest a bulb is drawn, from the config, for the shader. */
const HALO = FESTIVE.halo.toFixed(2);
const MIN_PX = FESTIVE.minPixels.toFixed(2);

/**
 * Christmas lights on the waterfront buildings of both shores: bulbs along rooflines and down corners, and
 * pictures in lights on the faces that look at the harbour (a tree, a star, a snowflake, a bell, a wreath, a
 * gift, "XMAS" and "NOEL"), as Hong Kong's harbour-front towers wear them in December. There are thousands of
 * bulbs, so they are points, not quads: one `THREE.Points` mesh, one draw call, no triangles. Each bulb is sized
 * in world units, so it grows and shrinks with the zoom like the buildings it hangs on. Every change of
 * brightness is worked out in the vertex shader from the time, and every one of them is slow: a shimmer of a few
 * seconds, a wave running along a string, nothing that blinks.
 */

/** How a bulb changes. The same meanings as the twinkle layer's modes, so the two read as one set of lights. */
export const FestiveMode = {
  steady: 0,
  /** A slow shimmer, each bulb on its own phase. */
  shimmer: 2,
  /** A gentle wave running along a string. `extra` is the bulb's place along it. */
  chase: 3,
  /** A picture: steady, with a slow glow passing over it from bottom to top. `extra` is the bulb's height in the picture. */
  glow: 4,
  /**
   * An LED of the light text on Two IFC and ICC: its colour set from the CPU, drawn as a short horizontal bar
   * (`rate` is its height as a share of its width), so a lit row of them is a strip of light.
   */
  led: 5,
  /** A neon light on The Center: round, crisp, little glow, its colour set from the CPU. */
  neon: 6,
} as const;
export type FestiveMode = (typeof FestiveMode)[keyof typeof FestiveMode];

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uViewportHeight;
  attribute vec3 color;
  attribute vec4 aParams; // phase, rate, mode, extra
  attribute float aSize;  // radius in world units
  varying vec3 vColor;
  varying float vHalo;
  varying float vBar;
  void main() {
    float phase = aParams.x;
    float rate = aParams.y;
    float mode = aParams.z;
    float extra = aParams.w;
    float b = 1.0;
    if (mode > 1.5 && mode < 2.5) {
      b = 0.6 + 0.4 * (0.5 + 0.5 * sin(uTime * rate + phase));
    } else if (mode > 2.5 && mode < 3.5) {
      float wave = 0.5 + 0.5 * sin(extra * 0.55 - uTime * rate + phase);
      b = 0.4 + 0.6 * wave * wave;
    } else if (mode > 3.5 && mode < 4.5) {
      float wave = 0.5 + 0.5 * sin(extra * 0.9 - uTime * rate + phase);
      b = 0.72 + 0.28 * wave;
    }
    vColor = color * b;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // Pixels per world unit, for the orthographic camera: the projection's y scale times half the viewport.
    float pxPerUnit = projectionMatrix[1][1] * 0.5 * uViewportHeight;
    bool led = mode > 4.5 && mode < 5.5;
    vHalo = led ? 1.0 : mode > 5.5 ? 1.2 : ${HALO};
    vBar = led ? rate : 0.0;
    gl_PointSize = clamp(aSize * 2.0 * vHalo * pxPerUnit, ${MIN_PX}, 32.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vHalo;
  varying float vBar;
  void main() {
    if (vBar > 0.0) {
      // An LED of a strip: a bar the full width of the point and vBar of its height, softened at the edges.
      vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
      float bar = (1.0 - smoothstep(vBar * 0.7, vBar, q.y)) * (1.0 - smoothstep(0.9, 1.0, q.x));
      if (bar <= 0.01) discard;
      gl_FragColor = vec4(vColor * bar, 1.0);
      return;
    }
    float d = length(gl_PointCoord - 0.5) * 2.0;
    // A bright core the size of the bulb, inside a soft glow, so a bulb reads as a point of light, not a disc.
    float core = 1.0 / vHalo;
    float a = smoothstep(core, core * 0.45, d) * 1.05 + pow(max(0.0, 1.0 - d), 2.2) * 0.42;
    if (a <= 0.01) discard;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

/** Collects bulbs. An optional placement moves every bulb added afterwards, as on the other batches. */
export class FestiveBatch {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly params: number[] = [];
  private readonly sizes: number[] = [];
  private readonly c = new THREE.Color();
  private readonly p = new THREE.Vector3();
  placement: THREE.Matrix4 | null = null;

  get count(): number {
    return this.sizes.length;
  }

  bulb(x: number, y: number, z: number, radius: number, color: number, brightness: number, mode: FestiveMode, phase: number, rate: number, extra = 0): this {
    this.p.set(x, y, z);
    if (this.placement) this.p.applyMatrix4(this.placement);
    this.positions.push(this.p.x, this.p.y, this.p.z);
    this.c.set(color);
    this.colors.push(this.c.r * brightness, this.c.g * brightness, this.c.b * brightness);
    this.params.push(phase, rate, mode, extra);
    this.sizes.push(radius);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("aParams", new THREE.Float32BufferAttribute(this.params, 4));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(this.sizes, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export interface FestiveLights {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  readonly count: number;
  update(time: number): void;
}

export function buildFestiveLights(batch: FestiveBatch): FestiveLights {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uViewportHeight: { value: 800 } },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(batch.build(), material);
  points.name = "festive-lights";
  points.renderOrder = 2;
  const size = new THREE.Vector2();
  // The bulbs are sized in world units, so the shader needs the height of what is being drawn into.
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size);
    material.uniforms.uViewportHeight!.value = size.y;
  };
  return {
    points,
    material,
    count: batch.count,
    update(time) {
      material.uniforms.uTime!.value = time;
    },
  };
}

// --- Pictures in lights ------------------------------------------------------------------------

export type MotifKind = "tree" | "star" | "snowflake" | "bell" | "wreath" | "gift" | "xmas" | "noel" | "xmasTall" | "noelTall";

/** A picture as bulbs on a grid: x across from the middle, y up from the bottom, in grid cells. */
export interface Motif {
  readonly width: number;
  readonly height: number;
  readonly bulbs: readonly { x: number; y: number; color: number; big?: boolean }[];
}

const C = FESTIVE.colors;

/** 3 by 5 letters, top row first. */
const FONT: Record<string, readonly string[]> = {
  X: ["X.X", "X.X", ".X.", "X.X", "X.X"],
  M: ["X.X", "XXX", "XXX", "X.X", "X.X"],
  A: [".X.", "X.X", "XXX", "X.X", "X.X"],
  S: [".XX", "X..", ".X.", "..X", "XX."],
  N: ["X.X", "XXX", "XXX", "XXX", "X.X"],
  O: [".X.", "X.X", "X.X", "X.X", ".X."],
  E: ["XXX", "X..", "XX.", "X..", "XXX"],
  L: ["X..", "X..", "X..", "X..", "XXX"],
};

function word(text: string, colors: readonly number[]): Motif {
  const bulbs: { x: number; y: number; color: number }[] = [];
  const width = text.length * 4 - 1;
  [...text].forEach((ch, i) => {
    const rows = FONT[ch]!;
    rows.forEach((row, r) => {
      for (let c = 0; c < 3; c++) if (row[c] === "X") bulbs.push({ x: i * 4 + c - (width - 1) / 2, y: 4 - r, color: colors[i % colors.length]! });
    });
  });
  return { width, height: 5, bulbs };
}

/** A word with its letters stacked one above another, as on Hong Kong's upright shop signs: for tall, narrow faces. */
function stackedWord(text: string, colors: readonly number[]): Motif {
  const bulbs: { x: number; y: number; color: number }[] = [];
  const n = text.length;
  [...text].forEach((ch, i) => {
    FONT[ch]!.forEach((row, r) => {
      for (let c = 0; c < 3; c++) if (row[c] === "X") bulbs.push({ x: c - 1, y: (n - 1 - i) * 6 + 4 - r, color: colors[i % colors.length]! });
    });
  });
  return { width: 3, height: n * 6 - 1, bulbs };
}

function ringOf(n: number, r: number, cy: number, color: (i: number) => number, cx = 0): { x: number; y: number; color: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, color: color(i) };
  });
}

/** The pictures, built once. */
export const MOTIFS: Record<MotifKind, Motif> = {
  tree: (() => {
    const bulbs: { x: number; y: number; color: number; big?: boolean }[] = [];
    const rows = 7;
    for (let r = 0; r < rows; r++) {
      const y = 1.5 + (rows - 1 - r);
      const half = (r + 1) * 0.5;
      const n = Math.max(1, Math.round(half * 2));
      for (let i = 0; i <= n; i++) {
        const x = -half + (2 * half * i) / n;
        const edge = i === 0 || i === n || r === rows - 1;
        if (!edge && (r + i) % 2 === 1) continue;
        bulbs.push({ x, y, color: edge ? C.green : (r + i) % 4 === 0 ? C.red : C.gold });
      }
    }
    bulbs.push({ x: 0, y: rows + 1.6, color: C.gold, big: true });
    bulbs.push({ x: 0, y: 0.5, color: C.amber }, { x: 0, y: -0.4, color: C.amber });
    return { width: 7.4, height: rows + 3, bulbs };
  })(),
  star: (() => {
    const pts: [number, number][] = [];
    for (let k = 0; k < 10; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 === 0 ? 3.8 : 1.6;
      pts.push([Math.cos(a) * r, Math.sin(a) * r + 3.8]);
    }
    const bulbs: { x: number; y: number; color: number; big?: boolean }[] = [];
    for (let k = 0; k < 10; k++) {
      const [ax, ay] = pts[k]!;
      const [bx, by] = pts[(k + 1) % 10]!;
      const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.95));
      for (let s = 0; s < steps; s++) bulbs.push({ x: ax + ((bx - ax) * s) / steps, y: ay + ((by - ay) * s) / steps, color: C.gold });
    }
    bulbs.push({ x: 0, y: 3.8, color: C.white, big: true });
    return { width: 7.6, height: 7.6, bulbs };
  })(),
  snowflake: (() => {
    const bulbs: { x: number; y: number; color: number; big?: boolean }[] = [{ x: 0, y: 4.5, color: C.white, big: true }];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 2;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      for (let s = 1; s <= 4; s++) bulbs.push({ x: dx * s, y: 4.5 + dy * s, color: s === 4 ? C.white : C.ice });
      // A V of two short branches two-thirds of the way out.
      for (const side of [1, -1]) {
        const b = a + side * 0.75;
        bulbs.push({ x: dx * 2.6 + Math.cos(b) * 1.1, y: 4.5 + dy * 2.6 + Math.sin(b) * 1.1, color: C.ice });
      }
    }
    return { width: 9, height: 9, bulbs };
  })(),
  bell: (() => {
    const bulbs: { x: number; y: number; color: number; big?: boolean }[] = [];
    // The outline of a bell: a domed top, flaring sides and a wide lip, with a clapper and a red bow.
    const profile: [number, number][] = [[0.8, 7.2], [1.7, 6.6], [2.1, 5.6], [2.3, 4.4], [2.6, 3.2], [3.1, 2.1], [3.7, 1.2]];
    for (const [x, y] of profile) for (const s of [1, -1]) bulbs.push({ x: s * x, y, color: C.gold });
    bulbs.push({ x: 0, y: 7.5, color: C.gold });
    for (let x = -3; x <= 3; x += 1) bulbs.push({ x, y: 1.0, color: C.gold });
    bulbs.push({ x: 0, y: 0.1, color: C.white, big: true });
    for (const s of [1, -1]) bulbs.push({ x: s * 0.9, y: 8.4, color: C.red }, { x: s * 1.8, y: 8.8, color: C.red });
    return { width: 8, height: 9.4, bulbs };
  })(),
  wreath: (() => {
    const bulbs = [
      ...ringOf(14, 3.0, 3.9, (i) => (i % 4 === 0 ? C.red : C.green)),
      ...ringOf(8, 1.9, 3.9, (i) => (i % 3 === 0 ? C.gold : C.green)),
    ];
    // A red bow at the bottom.
    bulbs.push({ x: -0.8, y: 0.4, color: C.red }, { x: 0.8, y: 0.4, color: C.red }, { x: 0, y: 0.8, color: C.red });
    return { width: 7, height: 7.6, bulbs };
  })(),
  gift: (() => {
    const bulbs: { x: number; y: number; color: number; big?: boolean }[] = [];
    for (let x = -3; x <= 3; x++) bulbs.push({ x, y: 0, color: C.red }, { x, y: 5, color: C.red });
    for (let y = 1; y <= 4; y++) bulbs.push({ x: -3, y, color: C.red }, { x: 3, y, color: C.red });
    // The ribbon crossing it, and the bow on top.
    for (let y = 0; y <= 5; y++) bulbs.push({ x: 0, y: y + 0.01, color: C.gold });
    for (let x = -2; x <= 2; x++) if (x !== 0) bulbs.push({ x, y: 2.5, color: C.gold });
    bulbs.push({ x: -1, y: 6, color: C.gold }, { x: 1, y: 6, color: C.gold }, { x: -1.8, y: 6.6, color: C.gold }, { x: 1.8, y: 6.6, color: C.gold });
    return { width: 7, height: 7, bulbs };
  })(),
  xmas: word("XMAS", [C.red, C.gold, C.green, C.gold]),
  noel: word("NOEL", [C.gold, C.red, C.gold, C.green]),
  xmasTall: stackedWord("XMAS", [C.red, C.gold, C.green, C.gold]),
  noelTall: stackedWord("NOEL", [C.gold, C.red, C.gold, C.green]),
};
