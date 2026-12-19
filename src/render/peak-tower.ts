import * as THREE from "three";
import type { Builder, BuildingRecord } from "./building-kit";
import { addFaceGlow, loftFaces } from "./facade";
import { loftGeometry, placementAt, prim, stripGeometry } from "./geometry";
import { LANDMARK_PX, toWorld } from "./map";
import { litEdge } from "./outline";
import { ISLAND_SHORE } from "./shore";

/**
 * The Peak Tower (山頂凌霄閣) at Victoria Gap, just below the summit of Victoria Peak: a podium, and on piers above
 * it the wide bowl whose two ends sweep up, the "wok". It stands at the tower's real longitude. The scene's hills
 * are pressed closer to the shore than the real ones, so it sits on the scene's Peak, near the top of the slope
 * behind Central, where it shows against the ridge. It is drawn larger than life (as every landmark here is) so it
 * reads at this distance, and lit warm, with a gold line round the rim.
 *
 * Also returns the Peak Tram's track: a line of small lights from Garden Road, behind Central, up the slope to the
 * tower, for the tram car to run on.
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const WARM = 0xffd9a0;
const GOLD = 0xf2c46a;

/** How far behind the shore the tower stands, and the tram's lower end (Garden Road), in map pixels. */
const TOWER_INLAND = 65;
/** Drawn this much larger than the other landmarks' scale, so its shape reads on the far slope. */
const SCALE = 1.4;
const TRAM_LOWER_PX = [344, 486] as const;

export interface PeakTower {
  readonly record: BuildingRecord;
  readonly track: THREE.Vector3[];
}

export function buildPeakTower(b: Builder, groundAt: (x: number, inland: number) => number): PeakTower {
  const x = toWorld(LANDMARK_PX.peakTower[0], LANDMARK_PX.peakTower[1]).x;
  const p = ISLAND_SHORE.pointInland(x, TOWER_INLAND);
  // Stand on the lowest ground under the footprint, sunk a little, so no corner floats over the slope.
  const ground = Math.min(groundAt(x - 4, TOWER_INLAND), groundAt(x + 4, TOWER_INLAND), groundAt(x, TOWER_INLAND - 2), groundAt(x, TOWER_INLAND));
  const m = placementAt(p.x, p.z, ISLAND_SHORE.smoothHeadingAt(x, 20), ground - 0.6).multiply(new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE));
  b.body.placement = m;
  b.glow.placement = m;

  // The podium: a long low block, lit along its windows.
  const podiumH = 3.4;
  b.body.add(prim.block(7.4, podiumH, 4.2), 0x8a8270, { y: podiumH / 2 });
  for (const face of loftFaces(
    [v(3.7, 0.6, 2.1), v(3.7, 0.6, -2.1), v(-3.7, 0.6, -2.1), v(-3.7, 0.6, 2.1)],
    [v(3.7, podiumH, 2.1), v(3.7, podiumH, -2.1), v(-3.7, podiumH, -2.1), v(-3.7, podiumH, 2.1)],
    1,
  )) {
    addFaceGlow(b.glow, face, WARM, 0.55, 0.35);
  }
  for (const y of [1.4, 2.5]) litEdge(b.glow, v(-3.5, y, 2.15), v(3.5, y, 2.15), 0.22, 0xffe0a8, 0.85);
  // Four piers carry the bowl.
  for (const sx of [-2.2, 2.2]) {
    for (const sz of [-1, 1]) b.body.add(prim.box(0.5, 2.2, 0.5), 0x8a8270, { x: sx, y: podiumH + 1.1, z: sz });
  }

  // The wok: an elliptical bowl, narrow at its foot and wide at its rim, the rim rising towards both ends.
  const n = 20;
  const ellipse = (rx: number, rz: number, y: number, rise: number): THREE.Vector3[] => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const cx = Math.cos(a);
      out.push(v(cx * rx, y + rise * cx * cx, Math.sin(a) * rz));
    }
    return out;
  };
  const foot = ellipse(3.4, 1.4, podiumH + 2.1, 0.2);
  const rim = ellipse(6.2, 2.5, podiumH + 3.9, 1.5);
  const inner = ellipse(5.4, 2.0, podiumH + 3.5, 1.1);
  b.body.add(loftGeometry([foot, ellipse(5.0, 2.1, podiumH + 3.1, 0.9), rim], false), 0x9a9080);
  b.body.add(stripGeometry([...rim, rim[0]!], [...inner, inner[0]!], new THREE.Vector3(0, 1, 0)), 0x6a6458);
  // The roof deck inside the bowl, closing it.
  const deckY = podiumH + 3.3;
  const centre = inner.map(() => v(0, deckY, 0));
  b.body.add(stripGeometry([...inner, inner[0]!], [...centre, centre[0]!], new THREE.Vector3(0, 1, 0)), 0x5a554c);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const up = new THREE.Vector3(0, 0.05, 0);
    b.glow.tri(v(0, deckY + 0.05, 0), inner[j]!.clone().add(up), inner[i]!.clone().add(up), 0xc8a870, [0.12, 0.25, 0.25]);
  }
  b.body.add(loftGeometry([foot, ellipse(3.0, 1.2, podiumH + 2.1, 0.1)], true), 0x6a6458);
  // The bowl is floodlit warm from below, brightest at its foot; the rim is a gold line.
  for (const face of loftFaces(foot, rim, 0.5)) addFaceGlow(b.glow, face, WARM, 0.75, 0.45);
  // Light spills up over the inside of the bowl too, so its whole shape shows, not only the rim.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const lift = new THREE.Vector3(0, 0.04, 0);
    b.glow.quad(rim[i]!.clone().add(lift), rim[j]!.clone().add(lift), inner[j]!.clone().add(lift), inner[i]!.clone().add(lift), 0xc8a870, [0.45, 0.45, 0.25, 0.25]);
  }
  for (let i = 0; i < n; i++) litEdge(b.glow, rim[i]!.clone().setY(rim[i]!.y + 0.05), rim[(i + 1) % n]!.clone().setY(rim[(i + 1) % n]!.y + 0.05), 0.24, GOLD, 0.95);
  // The glass of the viewing terrace under the rim, a band of warm light.
  for (let i = 0; i < n; i++) {
    const a = foot[i]!.clone().lerp(rim[i]!, 0.55);
    const c = foot[(i + 1) % n]!.clone().lerp(rim[(i + 1) % n]!, 0.55);
    if (a.z + c.z < -0.5) continue;
    litEdge(b.glow, a, c, 0.16, 0xffe6b8, 0.7);
  }
  const top = (podiumH + 3.9 + 1.5) * SCALE;
  b.mirror({ x: 0, y: top, z: 0, width: 1, color: GOLD, strength: 0.5, always: false });
  b.body.placement = null;
  b.glow.placement = null;

  // The tram track: from Garden Road up the slope to the tower, following the ground, a light every step.
  const lower = toWorld(TRAM_LOWER_PX[0], TRAM_LOWER_PX[1]);
  const lowerInland = ISLAND_SHORE.zAt(lower.x) - lower.z;
  const track: THREE.Vector3[] = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const tx = lower.x + (x - lower.x) * f;
    const inland = lowerInland + (TOWER_INLAND - 2.5 - lowerInland) * f;
    const q = ISLAND_SHORE.pointInland(tx, inland);
    const y = groundAt(tx, inland) + 0.25;
    track.push(v(q.x, y, q.z));
  }
  for (let i = 0; i < track.length; i++) {
    const q = track[i]!;
    b.glow.gem(q.x, q.y + 0.6, q.z, 0.32, i % 4 === 0 ? 0xfff2d0 : 0xffd27a);
    if (i > 0) litEdge(b.glow, track[i - 1]!.clone().setY(track[i - 1]!.y + 0.15), q.clone().setY(q.y + 0.15), 0.12, 0x8a6a40, 0.6);
  }

  return {
    record: { kind: "attraction", side: "island", name: "The Peak Tower", x: p.x, z: p.z, halfWidth: 6.2 * SCALE, height: top },
    track,
  };
}
