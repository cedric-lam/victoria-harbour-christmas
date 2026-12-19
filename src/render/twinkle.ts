import * as THREE from "three";

/**
 * Lights that change by themselves: a few windows that go dark and come back, Christmas strings that chase and
 * twinkle, hill lights that shimmer and soft glows round street lamps. All of them are one additive mesh,
 * one draw call, and every change is worked out in the vertex shader from the time, so a frame only sets one
 * uniform. Everything here is slow and gentle: nothing blinks faster than about once a second.
 */
export const TwinkleMode = {
  /** Always on: soft glows round street lamps. */
  steady: 0,
  /** A window: on most of the time, now and then fading out for a while, or warming in colour. */
  window: 1,
  /** A bulb or hill light: a soft, slow shimmer. */
  twinkle: 2,
  /** A bulb on a string: a gentle wave running along it. `extra` is its place along the string. */
  chase: 3,
} as const;
export type TwinkleMode = (typeof TwinkleMode)[keyof typeof TwinkleMode];

const vertexShader = /* glsl */ `
  uniform float uTime;
  attribute vec3 color;
  attribute vec4 aParams; // phase, rate, mode, extra
  attribute vec2 aCorner; // billboard offset in world units, 0 for quads drawn in place
  varying vec3 vColor;
  void main() {
    float phase = aParams.x;
    float rate = aParams.y;
    float mode = aParams.z;
    float extra = aParams.w;
    float b = 1.0;
    vec3 p = position;
    vec3 tint = vec3(1.0);
    if (mode < 0.5) {
      b = 1.0;
    } else if (mode < 1.5) {
      // Window: off for a stretch now and then, and now and then a little warmer.
      float s = sin(uTime * rate + phase);
      b = 1.0 - smoothstep(0.82, 0.97, s) * 0.92;
      float w = smoothstep(0.86, 0.98, sin(uTime * rate * 0.61 + phase * 2.3));
      tint = mix(vec3(1.0), vec3(1.08, 0.86, 0.6), w);
    } else if (mode < 2.5) {
      b = 0.55 + 0.45 * (0.5 + 0.5 * sin(uTime * rate + phase));
    } else {
      float wave = 0.5 + 0.5 * sin(extra * 0.55 - uTime * rate + phase);
      b = 0.35 + 0.65 * wave * wave;
    }
    vColor = color * tint * b;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    mv.xy += aCorner;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, 1.0); }
`;

/** Collects twinkling lights. Like `VertexBatch`, an optional placement moves every point added afterwards. */
export class TwinkleBatch {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly params: number[] = [];
  private readonly corners: number[] = [];
  private readonly c = new THREE.Color();
  private readonly moved = new THREE.Vector3();
  placement: THREE.Matrix4 | null = null;

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  private push(p: THREE.Vector3, color: number | THREE.Color, brightness: number, params: readonly number[], corner: readonly [number, number]): void {
    if (this.placement) this.moved.copy(p).applyMatrix4(this.placement);
    else this.moved.copy(p);
    this.positions.push(this.moved.x, this.moved.y, this.moved.z);
    if (typeof color === "number") this.c.set(color);
    else this.c.copy(color);
    this.colors.push(this.c.r * brightness, this.c.g * brightness, this.c.b * brightness);
    this.params.push(params[0]!, params[1]!, params[2]!, params[3]!);
    this.corners.push(corner[0], corner[1]);
  }

  /** A quad drawn where it is, such as a window on a wall. Corners go round its edge. */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: number | THREE.Color,
    brightness: readonly [number, number, number, number],
    mode: TwinkleMode,
    phase: number,
    rate: number,
    extra = 0,
  ): this {
    const params = [phase, rate, mode, extra];
    const none: [number, number] = [0, 0];
    this.push(a, color, brightness[0], params, none);
    this.push(b, color, brightness[1], params, none);
    this.push(c, color, brightness[2], params, none);
    this.push(a, color, brightness[0], params, none);
    this.push(c, color, brightness[2], params, none);
    this.push(d, color, brightness[3], params, none);
    return this;
  }

  /** A bulb that always faces the camera: a small diamond with a bright middle, `radius` world units across. */
  bulb(p: THREE.Vector3, radius: number, color: number | THREE.Color, brightness: number, mode: TwinkleMode, phase: number, rate: number, extra = 0): this {
    const params = [phase, rate, mode, extra];
    const r = radius;
    const ring: [number, number][] = [
      [r, 0],
      [0, r],
      [-r, 0],
      [0, -r],
    ];
    // Four triangles: a bright middle fading to a dim rim, so it reads as a point of light with a soft edge.
    const rim = brightness * 0.22;
    for (let i = 0; i < 4; i++) {
      this.push(p, color, brightness, params, [0, 0]);
      this.push(p, color, rim, params, ring[i]!);
      this.push(p, color, rim, params, ring[(i + 1) % 4]!);
    }
    return this;
  }

  /** A soft flat glow on the ground, bright in the middle and fading to nothing at its rim. */
  pool(x: number, y: number, z: number, radius: number, color: number, brightness: number, segments = 6): this {
    const params = [0, 0, TwinkleMode.steady, 0];
    const c = new THREE.Vector3(x, y, z);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      this.push(c, color, brightness, params, [0, 0]);
      this.push(new THREE.Vector3(x + Math.cos(a1) * radius, y, z + Math.sin(a1) * radius), color, 0, params, [0, 0]);
      this.push(new THREE.Vector3(x + Math.cos(a0) * radius, y, z + Math.sin(a0) * radius), color, 0, params, [0, 0]);
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("aParams", new THREE.Float32BufferAttribute(this.params, 4));
    g.setAttribute("aCorner", new THREE.Float32BufferAttribute(this.corners, 2));
    g.computeBoundingSphere();
    return g;
  }
}

export interface Twinkle {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  update(time: number): void;
}

export function buildTwinkle(batch: TwinkleBatch): Twinkle {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(batch.build(), material);
  mesh.name = "twinkle";
  mesh.renderOrder = 2;
  return {
    mesh,
    material,
    update(time) {
      material.uniforms.uTime!.value = time;
    },
  };
}

/** A repeatable number from 0 to 1 for a position, so choices about lights do not use up the scene's random numbers. */
export function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
