import * as THREE from "three";
import { WINDOW_COLORS } from "./config";
import type { VertexBatch } from "./geometry";
import { hash3, TwinkleMode, type TwinkleBatch } from "./twinkle";
import type { Rng } from "./rng";

/** One side of a building: four corners seen from outside, so `br` is to the right of `bl`. */
export interface Face {
  readonly bl: THREE.Vector3;
  readonly br: THREE.Vector3;
  readonly tl: THREE.Vector3;
  readonly tr: THREE.Vector3;
  /** Points away from the building. */
  readonly normal: THREE.Vector3;
  /** True when this face looks across the harbour. Only these windows are mirrored in the water. */
  readonly facesHarbour: boolean;
}

/** A lit window that the water may show a reflection of. */
export interface WindowLight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly color: number;
  readonly strength: number;
  /** Neon edges and tops: always mirrored in the water, with a longer glint. */
  readonly always?: boolean;
}

export interface WindowStyle {
  readonly pitchX: number;
  readonly pitchY: number;
  readonly winW: number;
  readonly winH: number;
  /** Chance that a floor has its lights on at all. */
  readonly floorOn: number;
  /** Chance that a window on a lit floor is lit. */
  readonly lit: number;
  /** Lit floors are drawn as broken strips instead of single windows. */
  readonly bands: boolean;
  /** Lit windows stacked in a column are drawn as one tall strip: the vertical look of a finned office tower. */
  readonly columns?: boolean;
  /** The main window colour of the building. About one window in five uses another colour. */
  readonly tint: number;
}

const OFFSET = 0.05;

/**
 * Where windows that change by themselves go. While it is set, about one window in `TWINKLE_SHARE` is drawn into
 * it instead of the still glow, chosen from its position, so the scene's random numbers (and so the city) are not
 * changed by it.
 */
let twinkleSink: TwinkleBatch | null = null;
const TWINKLE_SHARE = 0.045;
export function routeTwinklingWindows(batch: TwinkleBatch | null): void {
  twinkleSink = batch;
}

/** The four faces a building shows to a viewer in front of it: harbour side, right and left. */
export function boxFaces(
  cx: number,
  cz: number,
  y0: number,
  y1: number,
  hwBottom: number,
  hdBottom: number,
  hwTop: number = hwBottom,
  hdTop: number = hdBottom,
): Face[] {
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const make = (
    bl: THREE.Vector3,
    br: THREE.Vector3,
    tl: THREE.Vector3,
    tr: THREE.Vector3,
    facesHarbour: boolean,
  ): Face => {
    const normal = new THREE.Vector3().crossVectors(br.clone().sub(bl), tl.clone().sub(bl)).normalize();
    return { bl, br, tl, tr, normal, facesHarbour };
  };
  return [
    make(
      v(cx - hwBottom, y0, cz + hdBottom),
      v(cx + hwBottom, y0, cz + hdBottom),
      v(cx - hwTop, y1, cz + hdTop),
      v(cx + hwTop, y1, cz + hdTop),
      true,
    ),
    make(
      v(cx + hwBottom, y0, cz + hdBottom),
      v(cx + hwBottom, y0, cz - hdBottom),
      v(cx + hwTop, y1, cz + hdTop),
      v(cx + hwTop, y1, cz - hdTop),
      false,
    ),
    make(
      v(cx - hwBottom, y0, cz - hdBottom),
      v(cx - hwBottom, y0, cz + hdBottom),
      v(cx - hwTop, y1, cz - hdTop),
      v(cx - hwTop, y1, cz + hdTop),
      false,
    ),
  ];
}

/**
 * A window pattern for one building. Most are a grid of single windows, of varied size and spacing; some are
 * broken strips along each floor, some are tall strips up each column, and some are sparse, small and
 * irregular, like flats with half the lights off.
 */
export function randomStyle(rng: Rng, overrides: Partial<WindowStyle> = {}): WindowStyle {
  const pattern = rng.weighted([
    { value: "grid" as const, weight: 58 },
    { value: "bands" as const, weight: 18 },
    { value: "columns" as const, weight: 14 },
    { value: "sparse" as const, weight: 10 },
  ]);
  const sparse = pattern === "sparse";
  return {
    pitchX: sparse ? rng.range(1.3, 1.6) : rng.range(1.45, 2.0),
    pitchY: sparse ? rng.range(1.5, 1.8) : rng.range(1.65, 2.15),
    winW: sparse ? rng.range(0.6, 0.75) : rng.range(0.75, 1.15),
    winH: sparse ? rng.range(0.7, 0.85) : rng.range(0.85, 1.25),
    floorOn: rng.range(0.78, 0.99),
    lit: sparse ? rng.range(0.35, 0.55) : rng.range(0.6, 0.94),
    bands: pattern === "bands",
    columns: pattern === "columns",
    tint: rng.weighted(WINDOW_COLORS),
    ...overrides,
  };
}

const tmpLeft = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpCentre = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpUp = new THREE.Vector3();

/**
 * Fills a face with lit windows. Unlit windows are not drawn at all, so the dark wall shows through,
 * which keeps the triangle count down. Returns lit windows on the harbour side for the water to mirror.
 */
export function addFacadeWindows(
  glow: VertexBatch,
  face: Face,
  style: WindowStyle,
  rng: Rng,
  mirrorOut?: WindowLight[],
): void {
  const { bl, br, tl, tr, normal } = face;
  const height = tl.distanceTo(bl);
  const marginY = 1.2;
  const rows = Math.floor((height - marginY * 1.4) / style.pitchY);
  if (rows < 1) return;

  tmpUp.copy(tl).sub(bl).add(tr).sub(br).normalize();

  if (style.columns && !style.bands) {
    addColumnWindows(glow, face, style, rng, rows, height, marginY, mirrorOut);
    return;
  }

  for (let r = 0; r < rows; r++) {
    if (!rng.chance(style.floorOn)) continue;
    const v = (marginY + (r + 0.5) * style.pitchY) / height;
    tmpLeft.lerpVectors(bl, tl, v);
    tmpRight.lerpVectors(br, tr, v);
    const width = tmpLeft.distanceTo(tmpRight);
    const cols = Math.floor((width - 1.6) / style.pitchX);
    if (cols < 1) continue;
    tmpDir.copy(tmpRight).sub(tmpLeft).normalize();
    const edge = (width - cols * style.pitchX) / 2;

    if (style.bands) {
      // One broken strip per floor: two or three runs of light with dark gaps.
      let c = 0;
      while (c < cols) {
        const run = Math.min(cols - c, 2 + Math.floor(rng.next() * 4));
        if (rng.chance(style.lit + 0.1)) {
          const u0 = (edge + c * style.pitchX + 0.15) / width;
          const u1 = (edge + (c + run) * style.pitchX - 0.15) / width;
          pushWindow(glow, tmpLeft, tmpRight, u0, u1, normal, tmpUp, style.winH * 0.55, style.tint, 0.62);
        }
        c += run + 1;
      }
      continue;
    }

    for (let c = 0; c < cols; c++) {
      if (!rng.chance(style.lit)) continue;
      const uc = (edge + (c + 0.5) * style.pitchX) / width;
      const half = style.winW / 2 / width;
      const color = rng.chance(0.8) ? style.tint : rng.weighted(WINDOW_COLORS);
      const strength = rng.range(0.78, 1.0);
      pushWindow(glow, tmpLeft, tmpRight, uc - half, uc + half, normal, tmpUp, style.winH, color, strength);
      if (mirrorOut && face.facesHarbour) {
        tmpCentre.lerpVectors(tmpLeft, tmpRight, uc);
        if (glow.placement) tmpCentre.applyMatrix4(glow.placement);
        mirrorOut.push({
          x: tmpCentre.x,
          y: tmpCentre.y,
          z: tmpCentre.z,
          width: style.winW,
          color,
          strength,
        });
      }
    }
  }
}

/** Tall strips up each column of windows, broken where a run of floors is dark. */
function addColumnWindows(
  glow: VertexBatch,
  face: Face,
  style: WindowStyle,
  rng: Rng,
  rows: number,
  height: number,
  marginY: number,
  mirrorOut?: WindowLight[],
): void {
  const { bl, br, tl, tr, normal } = face;
  const width = Math.min(bl.distanceTo(br), tl.distanceTo(tr));
  const cols = Math.floor((width - 1.6) / style.pitchX);
  if (cols < 1) return;
  const edge = (width - cols * style.pitchX) / 2;
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  const strip = (c: number, r0: number, r1: number): void => {
    const v0 = (marginY + r0 * style.pitchY + 0.2) / height;
    const v1 = (marginY + r1 * style.pitchY - 0.2) / height;
    const vm = (v0 + v1) / 2;
    left.lerpVectors(bl, tl, vm);
    right.lerpVectors(br, tr, vm);
    const w = left.distanceTo(right);
    const uc = (edge + (c + 0.5) * style.pitchX) / w;
    const half = (style.winW * 0.32) / w;
    const span = (v1 - v0) * height;
    const color = rng.chance(0.85) ? style.tint : rng.weighted(WINDOW_COLORS);
    const strength = rng.range(0.6, 0.85);
    pushWindow(glow, left, right, uc - half, uc + half, normal, tmpUp, span, color, strength);
    if (mirrorOut && face.facesHarbour) {
      tmpCentre.lerpVectors(left, right, uc);
      if (glow.placement) tmpCentre.applyMatrix4(glow.placement);
      mirrorOut.push({ x: tmpCentre.x, y: tmpCentre.y, z: tmpCentre.z, width: style.winW * 0.6, color, strength });
    }
  };
  for (let c = 0; c < cols; c++) {
    let start = -1;
    for (let r = 0; r <= rows; r++) {
      const on = r < rows && rng.chance(style.lit * style.floorOn + 0.08);
      if (on && start < 0) start = r;
      if (!on && start >= 0) {
        strip(c, start, r);
        start = -1;
      }
    }
  }
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c2 = new THREE.Vector3();
const d = new THREE.Vector3();
const lift = new THREE.Vector3();
const halfUp = new THREE.Vector3();

function pushWindow(
  glow: VertexBatch,
  left: THREE.Vector3,
  right: THREE.Vector3,
  u0: number,
  u1: number,
  normal: THREE.Vector3,
  up: THREE.Vector3,
  winH: number,
  color: number,
  strength: number,
): void {
  lift.copy(normal).multiplyScalar(OFFSET);
  halfUp.copy(up).multiplyScalar(winH / 2);
  a.lerpVectors(left, right, u0).add(lift).sub(halfUp);
  b.lerpVectors(left, right, u1).add(lift).sub(halfUp);
  c2.lerpVectors(left, right, u1).add(lift).add(halfUp);
  d.lerpVectors(left, right, u0).add(lift).add(halfUp);
  if (twinkleSink) {
    // Choose from the window's place in the world, so the same windows change on every load.
    const w = glow.placement ? a.clone().applyMatrix4(glow.placement) : a.clone();
    const h = hash3(w.x, w.y, w.z);
    if (h < TWINKLE_SHARE) {
      const k = h / TWINKLE_SHARE;
      twinkleSink.placement = glow.placement;
      // Slow: a window changes over tens of seconds, each on its own rhythm.
      twinkleSink.quad(a.clone(), b.clone(), c2.clone(), d.clone(), color, [strength, strength, strength, strength], TwinkleMode.window, k * 40, 0.05 + 0.12 * k);
      twinkleSink.placement = null;
      return;
    }
  }
  glow.quad(a.clone(), b.clone(), c2.clone(), d.clone(), color, [strength, strength, strength, strength]);
}

/**
 * Lights a whole facade as a curtain wall: one glowing quad over the face, brighter at the foot and fainter at
 * the top, drawn just under the windows. It is what makes a tower read as a lit mass instead of a dark box.
 */
export function addFaceGlow(
  glow: VertexBatch,
  face: Face,
  color: number,
  bottom: number,
  top: number,
): void {
  const lift = face.normal.clone().multiplyScalar(0.03);
  glow.quad(
    face.bl.clone().add(lift),
    face.br.clone().add(lift),
    face.tr.clone().add(lift),
    face.tl.clone().add(lift),
    color,
    [bottom, bottom, top, top],
  );
}

/**
 * The side faces between two rings of a lofted tower (see `loftGeometry`), as window faces. Only faces that turn
 * towards local +z or sideways are returned (the camera never sees the back), and faces narrower than
 * `minWidth` are left out.
 */
export function loftFaces(lo: readonly THREE.Vector3[], hi: readonly THREE.Vector3[], minWidth = 1.6): Face[] {
  const faces: Face[] = [];
  const n = lo.length;
  const cx = lo.reduce((s, p) => s + p.x, 0) / n;
  const cz = lo.reduce((s, p) => s + p.z, 0) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = lo[i]!;
    const b = lo[j]!;
    if (a.distanceTo(b) < minWidth) continue;
    const out = new THREE.Vector3((a.x + b.x) / 2 - cx, 0, (a.z + b.z) / 2 - cz).normalize();
    if (out.z < -0.35) continue;
    // Seen from outside, "right" is up x out.
    const right = new THREE.Vector3(out.z, 0, -out.x);
    const aFirst = a.clone().sub(b).dot(right) < 0;
    const bl = (aFirst ? a : b).clone();
    const br = (aFirst ? b : a).clone();
    const tl = (aFirst ? hi[i]! : hi[j]!).clone();
    const tr = (aFirst ? hi[j]! : hi[i]!).clone();
    const normal = new THREE.Vector3().crossVectors(br.clone().sub(bl), tl.clone().sub(bl)).normalize();
    faces.push({ bl, br, tl, tr, normal, facesHarbour: normal.z > 0.7 });
  }
  return faces;
}
