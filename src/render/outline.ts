import * as THREE from "three";
import { CAMERA } from "./config";
import type { VertexBatch } from "./geometry";

/** The direction from the scene towards the default camera. Lit lines are turned to face it. */
const VIEW = new THREE.Vector3(
  Math.sin((CAMERA.azimuthDeg * Math.PI) / 180) * Math.cos((CAMERA.elevationDeg * Math.PI) / 180),
  Math.sin((CAMERA.elevationDeg * Math.PI) / 180),
  Math.cos((CAMERA.azimuthDeg * Math.PI) / 180) * Math.cos((CAMERA.elevationDeg * Math.PI) / 180),
).normalize();

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/**
 * A thin glowing line from `a` to `b`, turned to face the camera so it stays visible from the front.
 * Used for X-braces, crowns and the coloured outlines on buildings.
 */
export function litEdge(
  batch: VertexBatch,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  color: number,
  brightness = 1,
): void {
  const direction = b.clone().sub(a);
  const side = new THREE.Vector3().crossVectors(direction, VIEW);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  batch.strip(a, b, width, side.normalize(), color, brightness);
}

/** The four corners of a thin strip from `a` to `b`, turned to face the default camera, as `litEdge` draws it. */
export function edgeCorners(a: THREE.Vector3, b: THREE.Vector3, width: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const side = new THREE.Vector3().crossVectors(b.clone().sub(a), VIEW);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(width / 2);
  return [a.clone().sub(side), a.clone().add(side), b.clone().add(side), b.clone().sub(side)];
}

/** A lit ring around a square tower at height `y`. */
export function litRing(
  batch: VertexBatch,
  cx: number,
  cz: number,
  y: number,
  half: number,
  color: number,
  width = 0.3,
  brightness = 0.95,
): void {
  const h = half + 0.08;
  const c: [number, number][] = [
    [cx - h, cz + h],
    [cx + h, cz + h],
    [cx + h, cz - h],
    [cx - h, cz - h],
  ];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i]!;
    const [bx, bz] = c[(i + 1) % 4]!;
    litEdge(batch, v(ax, y, az), v(bx, y, bz), width, color, brightness);
  }
}

/**
 * Outlines a box-shaped building in a colour: its four vertical edges and its roofline, and optionally
 * a ring part-way up. Hong Kong's waterfront buildings are outlined like this at Christmas.
 * The outline stands just outside the walls so it never sinks into them.
 */
export function lightOutline(
  batch: VertexBatch,
  cx: number,
  cz: number,
  y0: number,
  y1: number,
  halfWidth: number,
  halfDepth: number,
  color: number,
  rings: readonly number[] = [],
  width = 0.3,
): void {
  const hw = halfWidth + 0.08;
  const hd = halfDepth + 0.08;
  const corners: [number, number][] = [
    [cx - hw, cz + hd],
    [cx + hw, cz + hd],
    [cx + hw, cz - hd],
    [cx - hw, cz - hd],
  ];
  for (const [x, z] of corners) litEdge(batch, v(x, y0, z), v(x, y1, z), width, color, 0.95);
  const ring = (y: number, w: number): void => {
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i]!;
      const [bx, bz] = corners[(i + 1) % 4]!;
      litEdge(batch, v(ax, y, az), v(bx, y, bz), w, color, 0.95);
    }
  };
  ring(y1, width);
  for (const f of rings) ring(y0 + (y1 - y0) * f, width * 0.8);
}

/** A lit rectangle on a roof, at height `y`. */
export function litRect(
  batch: VertexBatch,
  cx: number,
  cz: number,
  y: number,
  halfWidth: number,
  halfDepth: number,
  color: number,
  width = 0.3,
  brightness = 0.95,
): void {
  const hw = halfWidth + 0.1;
  const hd = halfDepth + 0.1;
  const c: [number, number][] = [
    [cx - hw, cz + hd],
    [cx + hw, cz + hd],
    [cx + hw, cz - hd],
    [cx - hw, cz - hd],
  ];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i]!;
    const [bx, bz] = c[(i + 1) % 4]!;
    litEdge(batch, v(ax, y, az), v(bx, y, bz), width, color, brightness);
  }
}
