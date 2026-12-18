import * as THREE from "three";
import { CHRISTMAS_COLORS, COLORS, COUNTS, SIZES } from "./config";
import { PLACES } from "./shore";
import { prim, Shape } from "./geometry";
import { Rng } from "./rng";

/** One tier of foliage: a cone standing from `base` up to `base + height`. */
interface Tier {
  readonly base: number;
  readonly height: number;
  readonly radius: number;
}

/**
 * The tiers are laid out so the whole tree, star included, is `SIZES.treeHeight` tall.
 * Heights are measured from the ground.
 */
/** The tree is built for a height of 8 and scaled to `SIZES.treeHeight`, a little wider than it is tall so it reads from above. */
const K = SIZES.treeHeight / 8;
const W = 1 + (K - 1) * 1.1;
const TIERS: readonly Tier[] = [
  { base: 1.15 * K, height: 3.0 * K, radius: 2.7 * W },
  { base: 2.9 * K, height: 2.7 * K, radius: 2.15 * W },
  { base: 4.7 * K, height: 2.4 * K, radius: 1.55 * W },
];

const STAR_RADIUS = 0.5 * K;

/** Light colours on the tree: warm gold and orange, with some red, green and aqua for the season. */
const LIGHT_COLORS = [CHRISTMAS_COLORS[0], CHRISTMAS_COLORS[1], CHRISTMAS_COLORS[2], CHRISTMAS_COLORS[3], CHRISTMAS_COLORS[1], CHRISTMAS_COLORS[0]] as const;

export interface ChristmasTree {
  /** The whole tree. Move or scale this to place it. */
  readonly group: THREE.Group;
  /** The trunk, planter and foliage. */
  readonly body: THREE.Mesh;
  readonly star: THREE.Mesh;
  /** Every light on the tree, drawn in one call. Each instance has its own colour. */
  readonly lights: THREE.InstancedMesh;
  /** Where each light sits, in the tree's own coordinates. */
  readonly lightPositions: readonly THREE.Vector3[];
}

function starGeometry(outer: number, inner: number, depth: number): THREE.BufferGeometry {
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

export function buildChristmasTree(bodyMaterial: THREE.Material, lightMaterial: THREE.Material, starMaterial: THREE.Material): ChristmasTree {
  const rng = new Rng(2024);
  const group = new THREE.Group();
  group.name = "christmas-tree";
  group.position.set(PLACES.tree.x, 0, PLACES.tree.z);

  const shape = new Shape();
  // Planter and trunk.
  shape.add(prim.cyl(2.9 * W, 3.1 * W, 0.55 * K, 10), COLORS.treePlanter, { y: 0.28 * K });
  shape.add(prim.cyl(0.3 * K, 0.42 * K, 0.9 * K, 6), COLORS.treeTrunk, { y: 0.8 * K });
  // Foliage tiers, each one a six-sided cone, tilted a little so the tiers do not line up.
  TIERS.forEach((tier, i) => {
    shape.add(prim.cone(tier.radius, tier.height, 7), COLORS.treeFoliage[i % COLORS.treeFoliage.length]!, {
      y: tier.base + tier.height / 2,
      ry: i * 0.5,
    });
    // A skirt under each tier gives it a heavier edge.
    shape.add(prim.cyl(tier.radius * 0.92, tier.radius, 0.35, 7), COLORS.treeFoliage[(i + 1) % COLORS.treeFoliage.length]!, {
      y: tier.base + 0.12,
      ry: i * 0.5,
    });
  });

  const body = new THREE.Mesh(shape.build(), bodyMaterial);
  body.name = "tree-body";

  // The star on top, standing upright and facing the harbour.
  const top = TIERS[TIERS.length - 1]!;
  const starY = SIZES.treeHeight - STAR_RADIUS;
  const star = new THREE.Mesh(starGeometry(STAR_RADIUS, STAR_RADIUS * 0.45, 0.3 * K), starMaterial);
  star.name = "tree-star";
  star.position.set(0, starY, 0);

  // Lights wind round the tiers in a spiral. Octahedra are the cheapest solid that still looks round.
  const lightGeometry = new THREE.OctahedronGeometry(0.3, 0);
  const lights = new THREE.InstancedMesh(lightGeometry, lightMaterial, COUNTS.treeLights);
  lights.name = "tree-lights";
  const lightPositions: THREE.Vector3[] = [];
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const totalHeight = top.base + top.height - TIERS[0]!.base;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < COUNTS.treeLights; i++) {
    // Spread lights over the height of the foliage, a little more in the wide lower tiers.
    const f = Math.pow((i + 0.5) / COUNTS.treeLights, 0.85);
    const y = TIERS[0]!.base + 0.45 + f * (totalHeight - 0.9);
    const tier = [...TIERS].reverse().find((t) => y >= t.base) ?? TIERS[0]!;
    const along = Math.min(1, Math.max(0, (y - tier.base) / tier.height));
    const radius = tier.radius * (1 - along) + 0.28;
    const angle = i * golden + rng.range(-0.15, 0.15);
    const position = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    lightPositions.push(position);
    matrix.makeTranslation(position.x, position.y, position.z);
    lights.setMatrixAt(i, matrix);
    lights.setColorAt(i, color.set(LIGHT_COLORS[i % LIGHT_COLORS.length]!));
  }
  lights.instanceMatrix.needsUpdate = true;
  if (lights.instanceColor) lights.instanceColor.needsUpdate = true;

  group.add(body, star, lights);
  return { group, body, star, lights, lightPositions };
}

/**
 * Height of the tree from the ground to the highest point of the star, measured on the real objects: the body,
 * the star and the lights. The light show's glow and sparkles hang off the same group but are not the tree.
 */
export function measureTreeHeight(tree: ChristmasTree): number {
  tree.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const part of [tree.body, tree.star, tree.lights]) box.union(new THREE.Box3().setFromObject(part));
  return box.max.y;
}
