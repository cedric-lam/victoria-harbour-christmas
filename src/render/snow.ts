import * as THREE from "three";
import { SNOW } from "./config";
import { Rng } from "./rng";

/**
 * Falling snow over the whole harbour: one `THREE.Points` mesh, one draw call. Every flake's motion is worked out
 * on the GPU from the time, its start height, its speed and a phase, so nothing is updated per flake on the CPU:
 * a frame only sets one uniform. Flakes are soft round dots, fading at the edge, a few pixels across.
 */
export interface Snow {
  readonly points: THREE.Points;
  /** Advance the snow to `time` seconds. */
  update(time: number, pixelRatio: number, zoom: number): void;
  readonly count: number;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uTop;
  uniform float uHeight;
  uniform float uSway;
  uniform float uScale;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  varying float vFade;
  void main() {
    vec3 p = position;
    // Fall from the start height, wrapping round to the top: an endless gentle fall.
    float y = uTop - mod(uTop - p.y + uTime * aSpeed, uHeight);
    p.y = y;
    // Drift side to side, each flake on its own slow phase.
    p.x += sin(uTime * 0.31 + aPhase) * uSway + sin(uTime * 0.83 + aPhase * 2.7) * uSway * 0.35;
    p.z += cos(uTime * 0.27 + aPhase * 1.3) * uSway * 0.6;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale;
    // Fade in at the top of the fall and out just above the water, so no flake pops.
    float fromTop = (uTop - y) / uHeight;
    vFade = smoothstep(0.0, 0.06, fromTop) * smoothstep(0.0, 0.03, 1.0 - fromTop);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vFade;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    // A soft dot: solid in the middle, feathered to nothing at the rim.
    float a = smoothstep(1.0, 0.25, d);
    if (a <= 0.01) discard;
    gl_FragColor = vec4(uColor, a * uOpacity * vFade);
  }
`;

export function buildSnow(): Snow {
  const rng = new Rng(1225);
  const n = SNOW.count;
  const positions = new Float32Array(n * 3);
  const speeds = new Float32Array(n);
  const phases = new Float32Array(n);
  const sizes = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    positions[i * 3] = SNOW.centre[0] + rng.range(-SNOW.halfX, SNOW.halfX);
    positions[i * 3 + 1] = rng.range(SNOW.bottom, SNOW.top);
    positions[i * 3 + 2] = SNOW.centre[1] + rng.range(-SNOW.halfZ, SNOW.halfZ);
    speeds[i] = rng.range(SNOW.fallSpeed[0], SNOW.fallSpeed[1]);
    phases[i] = rng.range(0, Math.PI * 2);
    // Most flakes small, a few a little larger.
    sizes[i] = SNOW.size[0] + (SNOW.size[1] - SNOW.size[0]) * Math.pow(rng.next(), 2.2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  // The flakes move in the shader, so the bounds must cover the whole fall, or the mesh would be culled.
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(SNOW.centre[0], (SNOW.top + SNOW.bottom) / 2, SNOW.centre[1]),
    Math.hypot(SNOW.halfX + SNOW.sway * 2, SNOW.halfZ + SNOW.sway, (SNOW.top - SNOW.bottom) / 2),
  );

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: SNOW.top },
      uHeight: { value: SNOW.top - SNOW.bottom },
      uSway: { value: SNOW.sway },
      uScale: { value: 1 },
      uColor: { value: new THREE.Color(SNOW.color) },
      uOpacity: { value: SNOW.opacity },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    // Buildings in front hide the flakes behind them.
    depthTest: true,
  });

  const points = new THREE.Points(geometry, material);
  points.name = "snow";
  points.renderOrder = 3;
  points.frustumCulled = true;

  return {
    points,
    count: n,
    update(time, pixelRatio, zoom) {
      material.uniforms.uTime!.value = time;
      // Flakes keep their apparent size in world terms when zooming, within limits.
      material.uniforms.uScale!.value = pixelRatio * Math.min(2.2, Math.max(0.8, Math.sqrt(zoom)));
    },
  };
}
