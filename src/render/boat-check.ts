import * as THREE from "three";
import { BOATS, WORLD } from "./config";
import type { BoatPose, BoatRoute } from "./ferry-route";
import { hullFootprint, waterClearance } from "./ferry-route";

/**
 * Checks for the boats, used by the dev tools only (so not in the production bundle). Every boat's route is a
 * timetable, and every timetable repeats within `BOATS.commonPeriod`, so sailing them all for one common period
 * covers every situation they will ever be in.
 */
export interface CheckedBoat {
  readonly name: string;
  readonly route: BoatRoute;
  readonly length: number;
  readonly beam: number;
}

/** Plan-view triangles of everything built above the water near the harbour, in a grid, for "is this point on something?". */
export class StructureIndex {
  private readonly grid = new Map<string, number[]>();
  private readonly tris: number[] = [];
  private readonly cell = 4;

  constructor(meshes: readonly THREE.Mesh[], box: THREE.Box2) {
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute("position");
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
        if (Math.max(...ys) < WORLD.waterY + 0.5) continue;
        const xs = [pos.getX(i), pos.getX(i + 1), pos.getX(i + 2)];
        const zs = [pos.getZ(i), pos.getZ(i + 1), pos.getZ(i + 2)];
        const area = (xs[1]! - xs[0]!) * (zs[2]! - zs[0]!) - (xs[2]! - xs[0]!) * (zs[1]! - zs[0]!);
        if (Math.abs(area) < 1e-6) continue;
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
        if (x1 < box.min.x || x0 > box.max.x || z1 < box.min.y || z0 > box.max.y) continue;
        const id = this.tris.length;
        this.tris.push(xs[0]!, zs[0]!, xs[1]!, zs[1]!, xs[2]!, zs[2]!);
        for (let gx = Math.floor(x0 / this.cell); gx <= Math.floor(x1 / this.cell); gx++) {
          for (let gz = Math.floor(z0 / this.cell); gz <= Math.floor(z1 / this.cell); gz++) {
            const k = gx + "," + gz;
            const list = this.grid.get(k);
            if (list) list.push(id);
            else this.grid.set(k, [id]);
          }
        }
      }
    }
  }

  get triangleCount(): number {
    return this.tris.length / 6;
  }

  covers(x: number, z: number): boolean {
    for (const id of this.grid.get(Math.floor(x / this.cell) + "," + Math.floor(z / this.cell)) ?? []) {
      const t = this.tris;
      const ax = t[id]!, az = t[id + 1]!, bx = t[id + 2]!, bz = t[id + 3]!, cx = t[id + 4]!, cz = t[id + 5]!;
      const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
      const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
      const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  }
}

/** The hull as a segment along its length with a radius of half its beam: cheap, and never smaller than the hull. */
function capsule(pose: BoatPose, length: number, beam: number): { ax: number; az: number; bx: number; bz: number; r: number } {
  const half = Math.max(0, length / 2 - beam / 2);
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  // Hull local +x is (cos h, -sin h) in world x, z.
  return { ax: pose.x - c * half, az: pose.z + s * half, bx: pose.x + c * half, bz: pose.z - s * half, r: beam / 2 };
}

function segmentDistance(a: { ax: number; az: number; bx: number; bz: number }, b: { ax: number; az: number; bx: number; bz: number }): number {
  const P = new THREE.Vector3(a.ax, 0, a.az);
  const Q = new THREE.Vector3(a.bx, 0, a.bz);
  const R = new THREE.Vector3(b.ax, 0, b.az);
  const S = new THREE.Vector3(b.bx, 0, b.bz);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  new THREE.Line3(P, Q).closestPointToPoint(R, true, p1);
  let best = p1.distanceTo(R);
  new THREE.Line3(P, Q).closestPointToPoint(S, true, p1);
  best = Math.min(best, p1.distanceTo(S));
  new THREE.Line3(R, S).closestPointToPoint(P, true, p2);
  best = Math.min(best, p2.distanceTo(P));
  new THREE.Line3(R, S).closestPointToPoint(Q, true, p2);
  best = Math.min(best, p2.distanceTo(Q));
  // Crossing segments: distance 0.
  const cross = (o: THREE.Vector3, a2: THREE.Vector3, b2: THREE.Vector3): number => (a2.x - o.x) * (b2.z - o.z) - (a2.z - o.z) * (b2.x - o.x);
  const d1 = cross(R, S, P), d2 = cross(R, S, Q), d3 = cross(P, Q, R), d4 = cross(P, Q, S);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return best;
}

/** The smallest gap between two hulls over a common period, sampled every `step` seconds, and when it happens. */
export function closestApproach(a: CheckedBoat, b: CheckedBoat, step = 0.25, offsetB = 0): { gap: number; at: number } {
  let gap = Infinity;
  let at = 0;
  for (let t = 0; t < BOATS.commonPeriod; t += step) {
    const pa = a.route.poseAt(t);
    const pb = b.route.poseAt(t + offsetB);
    if (!pa.visible || !pb.visible) continue;
    const ca = capsule(pa, a.length, a.beam);
    const cb = capsule(pb, b.length, b.beam);
    const d = segmentDistance(ca, cb) - ca.r - cb.r;
    if (d < gap) {
      gap = d;
      at = t;
    }
  }
  return { gap, at };
}

/**
 * Sails every boat for one common period. For each, every point round its waterline is checked against both
 * traced shores, and its outline grown by `margin` against everything built above the water. Every pair of boats
 * is checked for the smallest gap between their hulls (as capsules, which are never smaller than the hulls).
 */
export function checkBoats(boats: readonly CheckedBoat[], structures: StructureIndex, step = 0.1, margin = 0.6, minGap = 2) {
  const perBoat = boats.map((boat) => {
    let minClear = Infinity;
    let onLand = 0;
    let overStructures = 0;
    let first: { t: number; x: number; z: number } | null = null;
    for (let t = 0; t < BOATS.commonPeriod; t += step) {
      const pose = boat.route.poseAt(t);
      if (!pose.visible) continue;
      for (const q of hullFootprint(pose, boat.length, boat.beam)) {
        const c = waterClearance(q.x, q.y);
        minClear = Math.min(minClear, c);
        if (c <= 0) onLand++;
      }
      for (const q of hullFootprint(pose, boat.length + margin * 2, boat.beam + margin * 2)) {
        if (structures.covers(q.x, q.y)) {
          overStructures++;
          first ??= { t: +t.toFixed(1), x: +q.x.toFixed(1), z: +q.y.toFixed(1) };
        }
      }
    }
    return { name: boat.name, minClearance: +minClear.toFixed(2), hullPointsOnLand: onLand, hullPointsOverStructures: overStructures, firstOverStructure: first };
  });
  const pairs: { a: string; b: string; minGap: number; at: number }[] = [];
  for (let i = 0; i < boats.length; i++) {
    for (let j = i + 1; j < boats.length; j++) {
      const c = closestApproach(boats[i]!, boats[j]!, step);
      pairs.push({ a: boats[i]!.name, b: boats[j]!.name, minGap: +c.gap.toFixed(2), at: +c.at.toFixed(1) });
    }
  }
  const ok = perBoat.every((b) => b.hullPointsOnLand === 0 && b.hullPointsOverStructures === 0) && pairs.every((p) => p.minGap >= minGap);
  return { ok, periodSeconds: BOATS.commonPeriod, stepSeconds: step, marginChecked: margin, minGapRequired: minGap, boats: perBoat, pairs };
}
