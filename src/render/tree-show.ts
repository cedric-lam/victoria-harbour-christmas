import * as THREE from "three";
import { CHRISTMAS_COLORS, SIZES, TREE_SHOW } from "./config";
import type { ChristmasTree } from "./tree";
import { Rng } from "./rng";

/**
 * The light show on the Christmas tree. Off, the tree has its calm steady lights. On, the lights chase, twinkle,
 * spin and wave in patterns that follow one another, a soft glow round the tree pulses, and a few sparkles rise
 * from it. It fades in when it starts and fades back to the calm lights when it stops.
 *
 * Draw calls: the lights are the tree's own instanced mesh (recoloured, no extra call). The glow and the sparkles
 * are one call each, and only while the show is on or fading out.
 */
export class TreeShow {
  readonly glow: THREE.Mesh;
  readonly sparkles: THREE.Points;
  private active = false;
  /** 0 is the calm tree, 1 the full show. Eases towards `active`. */
  private level = 0;
  private showTime = 0;
  private readonly base: THREE.Color[];
  private readonly phase: number[];
  private readonly rate: number[];
  private readonly angle: number[];
  private readonly height: number[];
  private readonly color = new THREE.Color();
  private readonly mix = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly glowMaterial: THREE.ShaderMaterial;
  private readonly sparkleMaterial: THREE.ShaderMaterial;

  constructor(private readonly tree: ChristmasTree) {
    const rng = new Rng(1226);
    const lights = tree.lights;
    this.base = tree.lightPositions.map((_, i) => {
      const c = new THREE.Color();
      lights.getColorAt(i, c);
      return c;
    });
    this.phase = tree.lightPositions.map(() => rng.range(0, Math.PI * 2));
    this.rate = tree.lightPositions.map(() => rng.range(2.2, 5.5));
    this.angle = tree.lightPositions.map((p) => Math.atan2(p.z, p.x));
    const top = SIZES.treeHeight;
    this.height = tree.lightPositions.map((p) => p.y / top);

    // The glow: a disc turned to face the camera each frame, brightest at the middle, pulsing softly.
    this.glowMaterial = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(TREE_SHOW.glowColor) }, uStrength: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.2) * uStrength;
          gl_FragColor = vec4(uColor * a, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), this.glowMaterial);
    this.glow.name = "tree-show-glow";
    this.glow.position.set(0, top * 0.46, 0);
    this.glow.renderOrder = 2;
    this.glow.visible = false;

    // Sparkles: small points rising from the foliage and fading, each on its own loop. All motion is in the shader.
    const n = TREE_SHOW.sparkles;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const y = rng.range(2.5, top * 0.8);
      const r = Math.max(0.6, (1 - y / top) * 4.6);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;
      seed[i] = rng.next();
      const c = new THREE.Color(rng.chance(0.65) ? 0xffe6a8 : CHRISTMAS_COLORS[Math.floor(rng.next() * 4)]!);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, top, 0), top * 1.6);
    this.sparkleMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScale;
        attribute float aSeed;
        attribute vec3 color;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          float life = fract(uTime * (0.16 + aSeed * 0.12) + aSeed * 7.0);
          vec3 p = position;
          // Rise gently, drifting out a little, and twinkle as they go.
          p.y += life * 7.5;
          p.xz *= 1.0 + life * 0.5;
          p.x += sin(uTime * 1.3 + aSeed * 20.0) * 0.35;
          vAlpha = sin(life * 3.14159) * (0.6 + 0.4 * sin(uTime * 9.0 + aSeed * 40.0));
          vColor = color;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (2.0 + aSeed * 2.0) * uScale;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLevel;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d) * vAlpha * uLevel;
          if (a <= 0.01) discard;
          gl_FragColor = vec4(vColor * a, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.sparkles = new THREE.Points(g, this.sparkleMaterial);
    this.sparkles.name = "tree-show-sparkles";
    this.sparkles.renderOrder = 3;
    this.sparkles.visible = false;

    tree.group.add(this.glow, this.sparkles);
  }

  get isOn(): boolean {
    return this.active;
  }

  /** True while anything is still changing: the show is on, or fading out. */
  get isAnimating(): boolean {
    return this.active || this.level > 0;
  }

  toggle(): boolean {
    this.set(!this.active);
    return this.active;
  }

  set(on: boolean): void {
    if (on && !this.active && this.level === 0) this.showTime = 0;
    this.active = on;
  }

  /** Advance by `dt` seconds. `camera` turns the glow towards the viewer. */
  update(dt: number, camera: THREE.Camera, pixelRatio: number, zoom: number): void {
    if (!this.isAnimating) return;
    const step = dt / TREE_SHOW.fadeSeconds;
    this.level = this.active ? Math.min(1, this.level + step) : Math.max(0, this.level - step);
    this.showTime += dt;
    const L = this.level * this.level * (3 - 2 * this.level);
    const t = this.showTime;

    const lights = this.tree.lights;
    if (this.level === 0) {
      // Back to the calm tree exactly as it was built.
      this.restore();
      this.glow.visible = false;
      this.sparkles.visible = false;
      return;
    }

    // Patterns follow one another, cross-fading over the last second of each.
    const P = TREE_SHOW.patternSeconds;
    const k = Math.floor(t / P);
    const within = t - k * P;
    const blend = THREE.MathUtils.smoothstep(within, P - 1, P);
    const palette = CHRISTMAS_COLORS;
    for (let i = 0; i < this.base.length; i++) {
      const a = this.pattern(k % 4, i, t, palette);
      const bright = a.bright * (1 - blend) + this.pattern((k + 1) % 4, i, t, palette).bright * blend;
      this.color.copy(this.base[i]!);
      if (a.color !== null) this.color.lerp(this.mix.set(a.color), 0.8 * (1 - blend));
      // From the calm colour at full brightness to the show colour at the pattern's brightness.
      this.color.multiplyScalar(1 - L + L * bright);
      lights.setColorAt(i, this.color);
      const p = this.tree.lightPositions[i]!;
      const s = 1 + L * 0.45 * Math.max(0, bright - 0.6) / 0.4;
      this.matrix.makeScale(s, s, s).setPosition(p);
      lights.setMatrixAt(i, this.matrix);
    }
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;

    this.glow.visible = true;
    this.glow.quaternion.copy(camera.quaternion);
    this.glowMaterial.uniforms.uStrength!.value = L * (0.32 + 0.16 * Math.sin(t * 2.0));
    this.sparkles.visible = true;
    this.sparkleMaterial.uniforms.uTime!.value = t;
    this.sparkleMaterial.uniforms.uLevel!.value = L;
    this.sparkleMaterial.uniforms.uScale!.value = pixelRatio * Math.min(2, Math.max(0.8, Math.sqrt(zoom)));
  }

  /** Brightness (0.1 to 1) of light i in pattern `which`, and a colour to shift it towards, or null to keep its own. */
  private pattern(which: number, i: number, t: number, palette: readonly number[]): { bright: number; color: number | null } {
    switch (which) {
      case 0: {
        // Chase: bands of light running up the spiral of lights.
        const w = 0.5 + 0.5 * Math.sin(i * 0.42 - t * 5.2);
        return { bright: 0.12 + 0.88 * Math.pow(w, 3), color: null };
      }
      case 1: {
        // Twinkle: each light on its own rhythm.
        const w = 0.5 + 0.5 * Math.sin(t * this.rate[i]! + this.phase[i]!);
        return { bright: 0.18 + 0.82 * Math.pow(w, 4), color: null };
      }
      case 2: {
        // Spin: a beam of light sweeping round the tree.
        const d = Math.cos(this.angle[i]! - t * 2.4);
        return { bright: 0.15 + 0.85 * Math.pow(Math.max(0, d), 2.5), color: null };
      }
      default: {
        // Wave: rings of red, gold, green and white rising up the tree.
        const band = this.height[i]! * 5 - t * 1.2;
        const c = palette[((Math.floor(band) % palette.length) + palette.length) % palette.length]!;
        const w = 0.5 + 0.5 * Math.cos((band - Math.floor(band) - 0.5) * Math.PI * 2);
        return { bright: 0.35 + 0.65 * w, color: c };
      }
    }
  }

  private restore(): void {
    const lights = this.tree.lights;
    for (let i = 0; i < this.base.length; i++) {
      lights.setColorAt(i, this.base[i]!);
      this.matrix.makeTranslation(this.tree.lightPositions[i]!.x, this.tree.lightPositions[i]!.y, this.tree.lightPositions[i]!.z);
      lights.setMatrixAt(i, this.matrix);
    }
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.glow.geometry.dispose();
    this.glowMaterial.dispose();
    this.sparkles.geometry.dispose();
    this.sparkleMaterial.dispose();
  }
}
