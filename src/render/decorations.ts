import * as THREE from "three";
import { CHRISTMAS_COLORS, COLORS } from "./config";
import { placementAt, prim, type Shape, type VertexBatch } from "./geometry";
import type { LampRecord } from "./promenade";
import { ISLAND_SHORE, PLACES } from "./shore";
import { TwinkleMode, type TwinkleBatch } from "./twinkle";

/**
 * Christmas decorations on both waterfronts: strings of coloured bulbs hung between the lamp posts of the Tsim
 * Sha Tsui promenade and along the Island's waterfront, with a slow wave of light running along them, and a light
 * display on the Central waterfront beside the Observation Wheel: a tree made of strings of light (not a second
 * Christmas tree; the one tree stands on the Tsim Sha Tsui tip) and a few glowing gift boxes.
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Bulbs strung between two points, sagging in the middle. `start` numbers the bulbs along the whole string. */
function swag(t: TwinkleBatch, a: THREE.Vector3, b: THREE.Vector3, sag: number, spacing: number, start: number): number {
  const n = Math.max(2, Math.round(a.distanceTo(b) / spacing));
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const p = a.clone().lerp(b, f);
    p.y -= sag * 4 * f * (1 - f);
    const k = start + i;
    t.bulb(p, 0.42, CHRISTMAS_COLORS[k % 4]!, 0.95, TwinkleMode.chase, 0, 1.4, k);
  }
  return start + n;
}

/** Strings between the Kowloon promenade's lamp heads, one swag per pair of neighbouring lamps. */
export function kowloonStrings(t: TwinkleBatch, lamps: readonly LampRecord[]): number {
  const sorted = [...lamps].sort((p, q) => p.shoreX - q.shoreX);
  let k = 0;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const p = sorted[i]!;
    const q = sorted[i + 1]!;
    if (Math.hypot(p.x - q.x, p.z - q.z) > 18) continue;
    k = swag(t, v(p.x, p.height - 0.5, p.z), v(q.x, q.height - 0.5, q.z), 0.9, 1.3, k);
  }
  return k;
}

/** Strings along the Island waterfront, swagged between posts every few units along the quay. */
export function islandStrings(t: TwinkleBatch): number {
  let k = 0;
  let x = -300;
  let prev: THREE.Vector3 | null = null;
  while (x < 300) {
    const p = ISLAND_SHORE.pointInland(x, 1.9);
    const post = v(p.x, 2.2, p.z);
    if (prev && post.distanceTo(prev) < 14) k = swag(t, prev, post, 0.6, 1.4, k);
    prev = post;
    x = ISLAND_SHORE.advance(x, 7);
  }
  return k;
}

/**
 * The light display on the Central waterfront, just east of the Observation Wheel: a tall cone of light strings
 * spiralling up to a gold star, on a low round base, with three gift boxes tied with glowing ribbon.
 */
export function centralDisplay(body: Shape, glow: VertexBatch, t: TwinkleBatch): { x: number; z: number; height: number } {
  const shoreX = PLACES.wheel.x - 11.5;
  const p = ISLAND_SHORE.pointInland(shoreX, 4.6);
  const m = placementAt(p.x, p.z, ISLAND_SHORE.headingAt(shoreX));
  body.placement = m;
  glow.placement = m;
  t.placement = m;
  const H = 7.5;
  const R = 2.3;
  body.add(prim.cyl(R + 0.3, R + 0.4, 0.4, 12), COLORS.stone, { y: 0.2 });
  body.add(prim.cyl(0.08, 0.08, H, 4), COLORS.metal, { y: 0.4 + H / 2 });
  // Spiral strings of bulbs up the cone, three of them, each in its own colour, chasing upwards.
  const strings = [0xfff0d0, 0xffc94a, 0x3fd36a];
  strings.forEach((color, s) => {
    const n = 30;
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const a = f * Math.PI * 6 + (s * Math.PI * 2) / 3;
      const r = R * (1 - f) + 0.15;
      t.bulb(v(Math.cos(a) * r, 0.5 + f * H, Math.sin(a) * r), 0.36, color, 0.95, TwinkleMode.chase, s * 2, 2, i);
    }
  });
  // Upright strings from the base to the top, in red, so the cone's outline shows.
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * Math.PI * 2;
    for (let i = 0; i < 9; i++) {
      const f = i / 9;
      t.bulb(v(Math.cos(a) * R * (1 - f), 0.5 + f * H, Math.sin(a) * R * (1 - f)), 0.3, 0xe83a3a, 0.8, TwinkleMode.twinkle, j * 1.7 + i, 1.6);
    }
  }
  glow.gem(0, 0.6 + H, 0, 0.55, 0xffd36e);
  // Gift boxes round the base.
  const gifts = [
    { x: R + 1.6, z: 0.6, s: 1.1, c: 0xc8382c },
    { x: -R - 1.4, z: 0.9, s: 0.9, c: 0x2f8a4a },
    { x: R + 0.6, z: 2.2, s: 0.8, c: 0xd8b050 },
  ];
  for (const g of gifts) {
    body.add(prim.box(g.s, g.s, g.s), g.c, { x: g.x, y: g.s / 2, z: g.z });
    const h = g.s / 2 + 0.03;
    glow.quad(v(g.x - 0.08, 0, g.z + h), v(g.x + 0.08, 0, g.z + h), v(g.x + 0.08, g.s + 0.02, g.z + h), v(g.x - 0.08, g.s + 0.02, g.z + h), 0xffe6a8, [0.9, 0.9, 0.9, 0.9]);
    glow.quad(v(g.x - h, g.s + 0.03, g.z - 0.08), v(g.x + h, g.s + 0.03, g.z - 0.08), v(g.x + h, g.s + 0.03, g.z + 0.08), v(g.x - h, g.s + 0.03, g.z + 0.08), 0xffe6a8, [0.9, 0.9, 0.9, 0.9]);
    t.pool(g.x, 0.12, g.z, g.s * 1.6, 0xffd9a0, 0.18, 6);
  }
  t.pool(0, 0.12, 0, R * 2.4, 0xffd9a0, 0.22, 10);
  body.placement = null;
  glow.placement = null;
  t.placement = null;
  return { x: p.x, z: p.z, height: H + 1.2 };
}
