import * as THREE from "three";
import { MOON, WORLD } from "./config";
import type { DynamicLayer, DynamicPart } from "./dynamic-layer";
import { waterClearance } from "./ferry-route";
import { VertexBatch } from "./geometry";
import { Rng } from "./rng";

/** How much darker each part of the face is: the maria, soft patches roughly where they are on the near side. */
const MARIA: readonly (readonly [number, number, number, number])[] = [
  // x, y (up is +y), radius, depth
  [-0.34, 0.34, 0.3, 0.2], // Imbrium
  [0.16, 0.36, 0.18, 0.2], // Serenitatis
  [0.3, 0.06, 0.21, 0.2], // Tranquillitatis
  [0.62, 0.26, 0.11, 0.16], // Crisium
  [0.5, -0.18, 0.15, 0.14], // Fecunditatis
  [-0.58, -0.04, 0.3, 0.17], // Procellarum
  [-0.16, -0.36, 0.18, 0.14], // Nubium
];

function moonShade(x: number, y: number): number {
  let dark = 0;
  for (const [mx, my, r, depth] of MARIA) {
    const d = Math.hypot(x - mx, y - my) / r;
    if (d < 1) dark += depth * (1 - d * d);
  }
  return Math.max(0.6, 1 - dark);
}

/**
 * The moon's disc and glow, in local units (radius 1, facing +z): rings of vertices whose colours make a warm
 * white face, a little darker at the limb and where the maria are, and around it a soft glow fading to nothing.
 * Drawn additively, so it brightens the sky behind it and anything nearer hides it.
 */
function moonGeometry(): THREE.BufferGeometry {
  const M = MOON;
  const batch = new VertexBatch();
  const SEG = 24;
  const rings = [0, 0.42, 0.75, 0.94, 1];
  const face = new THREE.Color(0xfff2da);
  const glow = new THREE.Color(0xffe6c0);
  const at = (r: number, k: number): THREE.Vector3 => {
    const a = (k / SEG) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
  };
  const shade = (p: THREE.Vector3): number => {
    const r = Math.hypot(p.x, p.y);
    // Limb darkening, and a hair of shadow on the waning (right) limb: it is 98.5% lit.
    const limb = 1 - 0.16 * Math.pow(r, 3) - (p.x > 0 ? (1 - M.illuminated) * 6 * Math.pow(r, 6) * p.x : 0);
    return M.face * limb * moonShade(p.x, p.y);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = at(rings[i]!, k);
      const b = at(rings[i]!, k + 1);
      const c = at(rings[i + 1]!, k + 1);
      const d = at(rings[i + 1]!, k);
      if (i === 0) batch.tri(a, c, d, face, [shade(a), shade(c), shade(d)]);
      else batch.quad(a, b, c, d, face, [shade(a), shade(b), shade(c), shade(d)]);
    }
  }
  // The glow: from the limb out to `MOON.glow` radii.
  const glowRings: readonly (readonly [number, number])[] = [
    [1, M.halo],
    [1.25, M.halo * 0.42],
    [1.7, M.halo * 0.16],
    [2.4, M.halo * 0.05],
    [M.glow, 0],
  ];
  for (let i = 0; i < glowRings.length - 1; i++) {
    const [r0, b0] = glowRings[i]!;
    const [r1, b1] = glowRings[i + 1]!;
    for (let k = 0; k < SEG; k++) batch.quad(at(r0, k), at(r0, k + 1), at(r1, k + 1), at(r1, k), glow, [b0, b0, b1, b1]);
  }
  return batch.build();
}

/**
 * The moon, a near-full supermoon low in the eastern sky (see `MOON`), and its light on the water. Like the stars
 * it is fixed on the screen: it is so far away that panning does not move it. The disc faces the camera at the
 * back of the view, behind everything, so the hills and the skyline always stand in front of it. Both the disc
 * and the path are parts of the moving water layer (additive light): no draw call of their own.
 */
export class Moon {
  private readonly disc: DynamicPart;
  private readonly path: MoonPath;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly last = new Float64Array(34);
  private shown = true;
  /** The moon button, and the map view: the moon shows when the button is on and the map view is off. */
  private on = true;
  private mapView = false;

  constructor(layer: DynamicLayer) {
    this.disc = layer.add(moonGeometry());
    this.path = new MoonPath(layer);
  }

  /** How many glints are on the water now, for the dev tools. */
  get pathGlints(): number {
    return this.path.litGlints;
  }

  get visible(): boolean {
    return this.shown;
  }

  /** True when the moon button is on. */
  get isOn(): boolean {
    return this.on;
  }

  /** The moon button: hides or shows the moon and its light on the water, and nothing else. */
  setOn(on: boolean): void {
    this.on = on;
    this.refresh();
  }

  /** The map view has no sky, so no moon and no moonlight on the water. */
  setMapView(on: boolean): void {
    this.mapView = on;
    this.refresh();
  }

  private refresh(): void {
    this.shown = this.on && !this.mapView;
    this.last[0] = NaN;
  }

  /** Puts the moon and its path where they belong for this camera. Only does any work when the camera moved. */
  update(camera: THREE.OrthographicCamera): void {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    const pe = camera.projectionMatrix.elements;
    let same = this.last[32] === (this.shown ? 1 : 0) && this.last[33] === camera.zoom;
    for (let i = 0; i < 16; i++) {
      if (this.last[i] !== e[i] || this.last[16 + i] !== pe[i]) same = false;
      this.last[i] = e[i]!;
      this.last[16 + i] = pe[i]!;
    }
    this.last[32] = this.shown ? 1 : 0;
    this.last[33] = camera.zoom;
    if (same) return;
    if (!this.shown) {
      this.disc.hide();
      this.path.lay(camera, false);
      return;
    }
    // At the back of the view, just in front of the far plane, at the moon's place on the screen.
    const back = camera.far - 40;
    const zNdc = (2 * back - camera.far - camera.near) / (camera.far - camera.near);
    const centre = new THREE.Vector3(MOON.x * 2 - 1, 1 - MOON.y * 2, zNdc).unproject(camera);
    // The radius is a share of the window's height, whatever the zoom.
    const radius = (MOON.radius * (camera.top - camera.bottom)) / camera.zoom;
    camera.getWorldQuaternion(this.q);
    this.m.compose(centre, this.q, new THREE.Vector3(radius, radius, radius));
    this.disc.set(this.m, true);
    this.path.lay(camera, true);
  }
}

interface Glint {
  /** Distance from the far shore along the path, sideways share (-1 to 1), half-length across, half-thickness. */
  readonly d: number;
  readonly s: number;
  readonly half: number;
  readonly thick: number;
}

/**
 * The moon's light on the water: a path of glints on the harbour straight below the moon on the screen, from the
 * far shore towards the viewer, narrow and brightest far away, wider and fainter nearer. A real moon path always
 * runs from the viewer towards the moon, so it is worked out again whenever the camera moves, and glints that
 * would fall on land are left out. It is one part of the moving water layer: no draw call of its own.
 */
class MoonPath {
  private readonly part: DynamicPart;
  private readonly glints: Glint[] = [];
  /** How many glints are on the water now. */
  litGlints = 0;
  private readonly identity = new THREE.Matrix4();

  constructor(layer: DynamicLayer) {
    const P = MOON.path;
    const rng = new Rng(2412);
    const batch = new VertexBatch();
    const zero = new THREE.Vector3();
    for (let i = 0; i < P.glints; i++) {
      // More glints far away, where the path is narrow and bright.
      const u = Math.pow(rng.next(), 1.35);
      const d = u * P.length;
      const s = rng.next() + rng.next() - 1;
      this.glints.push({ d, s, half: rng.range(0.5, 1.4) + u * 1.1, thick: rng.range(0.09, 0.16) + u * 0.08 });
      const b = (P.brightness[0] + (P.brightness[1] - P.brightness[0]) * u) * rng.range(0.6, 1);
      // A diamond: dark at its tips across, bright along its middle line.
      batch.quad(zero, zero, zero, zero, P.color, [0, b, 0, b]);
    }
    this.part = layer.add(batch.build());
  }

  /** Lays the path under the moon for this camera, or clears it. */
  lay(camera: THREE.OrthographicCamera, shown: boolean): void {
    const out = this.part.positions;
    out.fill(0);
    this.litGlints = 0;
    if (shown) this.place(camera, out);
    this.part.set(this.identity, true);
  }

  private place(camera: THREE.OrthographicCamera, out: Float32Array): void {
    const P = MOON.path;
    const ndcX = MOON.x * 2 - 1;
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    if (forward.y > -0.05) return;
    // Where the screen column under the moon meets the water, at the top and the bottom of the screen.
    const onWater = (ndcY: number): THREE.Vector3 => {
      const p = new THREE.Vector3(ndcX, ndcY, -1).unproject(camera);
      return p.addScaledVector(forward, (WORLD.waterY - p.y) / forward.y);
    };
    const top = onWater(1);
    const bottom = onWater(-1);
    const along = bottom.clone().sub(top).setY(0);
    const span = Math.min(along.length(), 900);
    along.normalize();
    const across = new THREE.Vector3(-along.z, 0, along.x);
    // From the top of the screen towards the viewer: the far shore is where the water starts.
    let start = -1;
    let end = span;
    for (let d = 0; d < span; d += 0.5) {
      const c = waterClearance(top.x + along.x * d, top.z + along.z * d);
      if (start < 0) {
        if (c > 1) start = d;
      } else if (c < 0.5) {
        end = d;
        break;
      }
    }
    if (start < 0) return;
    const length = Math.min(P.length, end - start);
    const y = WORLD.waterY + 0.13;
    const corner = new THREE.Vector3();
    this.glints.forEach((g, i) => {
      if (g.d > length) return;
      const half = P.halfWidth[0] + (P.halfWidth[1] - P.halfWidth[0]) * (g.d / P.length);
      const cx = top.x + along.x * (start + g.d) + across.x * g.s * half;
      const cz = top.z + along.z * (start + g.d) + across.z * g.s * half;
      if (waterClearance(cx - across.x * g.half, cz - across.z * g.half) < 0.6 || waterClearance(cx + across.x * g.half, cz + across.z * g.half) < 0.6) return;
      // The quad's corners: left tip, near middle, right tip, far middle (two triangles, as VertexBatch.quad).
      const pts = [
        corner.set(cx - across.x * g.half, y, cz - across.z * g.half).clone(),
        corner.set(cx + along.x * g.thick, y, cz + along.z * g.thick).clone(),
        corner.set(cx + across.x * g.half, y, cz + across.z * g.half).clone(),
        corner.set(cx - along.x * g.thick, y, cz - along.z * g.thick).clone(),
      ];
      const order = [0, 1, 2, 0, 2, 3];
      const base = i * 18;
      order.forEach((k, j) => {
        out[base + j * 3] = pts[k]!.x;
        out[base + j * 3 + 1] = pts[k]!.y;
        out[base + j * 3 + 2] = pts[k]!.z;
      });
      this.litGlints++;
    });
  }
}
