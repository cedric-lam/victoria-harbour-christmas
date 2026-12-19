import * as THREE from "three";
import { SYMPHONY } from "./config";
import { edgeCorners } from "./outline";
import { harbourMidZ } from "./shore";
import type { ShowData } from "./skyline";

/**
 * The Symphony of Lights, on both shores. Coloured laser beams sweep from the landmark rooftops (Two IFC, ICC,
 * Bank of China, Central Plaza, Rosewood, Harbour City), wide white searchlights sweep low across the harbour from
 * a few of them, and every lit outline and crown on the landmarks changes colour in slow waves that climb each
 * tower. It is one additive mesh and one draw call. All the motion is in the vertex shader; a frame sets two
 * uniforms. Sweeps take tens of seconds, colours cross-fade over seconds, and nothing flashes.
 */

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uPalette[6];
  attribute float aKind;     // 0 beam, 1 outline
  attribute vec3 aOrigin;    // beam: where it starts
  attribute vec4 aBeamA;     // beam: base azimuth, sweep, speed, phase
  attribute vec4 aBeamB;     // beam: elevation, elevation sweep, length, width
  attribute vec3 aLocal;     // beam: along (0..1), across (-1..1), which plane (0 or 1)
  attribute vec4 aShow;      // seed (palette offset; < 0 is white), group, level, place round the outline
  varying float vAlong;
  varying float vAcross;
  varying vec3 vColor;
  varying float vKind;

  vec3 palette(float k) {
    float i = mod(floor(k), 6.0);
    float f = fract(k);
    vec3 a = uPalette[int(i)];
    vec3 b = uPalette[int(mod(i + 1.0, 6.0))];
    // Hold each colour, then cross-fade to the next over the last third.
    return mix(a, b, smoothstep(0.66, 1.0, f));
  }

  void main() {
    vKind = aKind;
    vec3 p = position;
    float seed = aShow.x;
    if (aKind < 0.5) {
      float az = aBeamA.x + aBeamA.y * sin(uTime * aBeamA.z + aBeamA.w);
      float el = aBeamB.x + aBeamB.y * sin(uTime * aBeamA.z * 0.7 + aBeamA.w * 1.3);
      vec3 dir = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
      vec3 side1 = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
      vec3 side2 = normalize(cross(side1, dir));
      vec3 side = aLocal.z < 0.5 ? side1 : side2;
      float along = aLocal.x;
      float w = aBeamB.w * (0.12 + along);
      p = aOrigin + dir * aBeamB.z * along + side * aLocal.y * w;
      vAlong = along;
      vAcross = aLocal.y;
      // Searchlights are warm white and softer; lasers take the palette.
      vColor = seed < 0.0 ? vec3(1.0, 0.96, 0.88) * 0.55 : palette(uTime * 0.07 + seed) * 1.2;
    } else {
      float group = aShow.y;
      float level = aShow.z;
      float round = aShow.w;
      // A wave of light climbing each tower, and a slow chase round each outline.
      float climb = 0.5 + 0.5 * sin(level * 0.9 - uTime * 0.7 + group * 1.7);
      float chase = 0.75 + 0.25 * sin(round * 12.566 - uTime * 1.1);
      vColor = palette(uTime * 0.06 + group * 0.5 + level * 0.12) * (0.3 + 0.7 * climb) * chase;
      vAlong = 0.0;
      vAcross = 0.0;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uLevel;
  uniform float uBeam;
  uniform float uOutline;
  varying float vAlong;
  varying float vAcross;
  varying vec3 vColor;
  varying float vKind;
  void main() {
    float a;
    if (vKind < 0.5) {
      // Bright at the rooftop, fading along the beam; soft across it.
      float edge = 1.0 - abs(vAcross);
      a = pow(1.0 - vAlong, 1.6) * edge * edge * uBeam;
    } else {
      a = uOutline;
    }
    gl_FragColor = vec4(vColor * a * uLevel, 1.0);
  }
`;

export class Symphony {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private on = false;
  private level = 0;
  private time = 0;
  readonly beamCount: number;
  readonly outlineCount: number;

  constructor(show: ShowData) {
    const pos: number[] = [];
    const kind: number[] = [];
    const origin: number[] = [];
    const beamA: number[] = [];
    const beamB: number[] = [];
    const local: number[] = [];
    const showAttr: number[] = [];
    const push = (p: THREE.Vector3, k: number, o: THREE.Vector3, a: readonly number[], b: readonly number[], l: readonly number[], s: readonly number[]): void => {
      pos.push(p.x, p.y, p.z);
      kind.push(k);
      origin.push(o.x, o.y, o.z);
      beamA.push(a[0]!, a[1]!, a[2]!, a[3]!);
      beamB.push(b[0]!, b[1]!, b[2]!, b[3]!);
      local.push(l[0]!, l[1]!, l[2]!);
      showAttr.push(s[0]!, s[1]!, s[2]!, s[3]!);
    };

    // Beams: two crossed quads each, so they read from every side.
    const S = SYMPHONY;
    let beams = 0;
    show.beams.forEach((beam, i) => {
      // Island rooftops shine towards Kowloon (+z), Kowloon rooftops towards the Island (-z).
      const towards = beam.origin.z < harbourMidZ(beam.origin.x) ? 0 : Math.PI;
      const list: { a: number[]; b: number[]; seed: number }[] = [];
      if (beam.searchlight) {
        list.push({ a: [towards, S.searchSweep, S.searchSpeed, i * 1.7], b: [S.searchElevation, 0.05, S.searchLength, S.searchWidth], seed: -1 });
      } else {
        // A fan of lasers from the rooftop, swinging together, each a little out of step with the next.
        for (let k = 0; k < S.lasersPerRoof; k++) {
          const spread = (k - (S.lasersPerRoof - 1) / 2) * 0.45;
          list.push({ a: [towards + spread, S.laserSweep, S.laserSpeed, beam.group * 0.9 + k * 0.6], b: [S.laserElevation, 0.22, S.laserLength, S.laserWidth], seed: beam.group * 1.3 + k * 0.4 });
        }
      }
      for (const L of list) {
        for (const plane of [0, 1]) {
          const corners = [
            [0, -1],
            [1, -1],
            [1, 1],
            [0, -1],
            [1, 1],
            [0, 1],
          ];
          for (const [along, across] of corners) push(beam.origin, 0, beam.origin, L.a, L.b, [along!, across!, plane], [L.seed, beam.group, 0, 0]);
        }
        beams++;
      }
    });

    // Outlines: every lit outline of every landmark, drawn again just in front of itself, turned to the camera.
    let outlines = 0;
    for (const ring of show.rings) {
      const n = ring.points.length;
      for (let i = 0; i < n; i++) {
        const a = ring.points[i]!;
        const b = ring.points[(i + 1) % n]!;
        const [p0, p1, p2, p3] = edgeCorners(a, b, ring.width * 1.5);
        const s = [0, ring.group, ring.level, i / n];
        const none = [0, 0, 0, 0];
        for (const p of [p0, p1, p2, p0, p2, p3]) push(p, 1, p, none, none, [0, 0, 0], s);
      }
      outlines++;
    }
    this.beamCount = beams;
    this.outlineCount = outlines;

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
    g.setAttribute("aOrigin", new THREE.Float32BufferAttribute(origin, 3));
    g.setAttribute("aBeamA", new THREE.Float32BufferAttribute(beamA, 4));
    g.setAttribute("aBeamB", new THREE.Float32BufferAttribute(beamB, 4));
    g.setAttribute("aLocal", new THREE.Float32BufferAttribute(local, 3));
    g.setAttribute("aShow", new THREE.Float32BufferAttribute(showAttr, 4));
    // The beams are placed in the shader, so the bounds must cover their whole reach.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 60, -30), 600);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uBeam: { value: S.beamStrength },
        uOutline: { value: S.outlineStrength },
        uPalette: { value: S.palette.map((c) => new THREE.Color(c)) },
      },
      vertexShader,
      fragmentShader,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = "symphony";
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  get isOn(): boolean {
    return this.on;
  }

  get isAnimating(): boolean {
    return this.on || this.level > 0;
  }

  set(on: boolean): void {
    if (on && !this.on && this.level === 0) this.time = 0;
    this.on = on;
  }

  update(dt: number): void {
    if (!this.isAnimating) return;
    this.level = this.on ? Math.min(1, this.level + dt / SYMPHONY.fadeSeconds) : Math.max(0, this.level - dt / SYMPHONY.fadeSeconds);
    this.time += dt;
    this.mesh.visible = this.level > 0;
    this.material.uniforms.uTime!.value = this.time;
    this.material.uniforms.uLevel!.value = this.level * this.level * (3 - 2 * this.level);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
