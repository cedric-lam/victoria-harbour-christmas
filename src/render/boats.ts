import * as THREE from "three";
import { BOATS, COLORS, WORLD } from "./config";
import type { DynamicLayers, DynamicPart } from "./dynamic-layer";
import { FerryRoute, type BoatPose, type BoatRoute } from "./ferry-route";
import { LoopRoute, PassRoute, ShiftedRoute } from "./boat-routes";
import { loftGeometry, prim, Shape, VertexBatch } from "./geometry";
import { ISLAND_SHORE, KOWLOON_SHORE } from "./shore";

/**
 * The other boats on the harbour, each on a slow route of its own: a cargo ship passing through along the
 * fairway, a larger double-ended ferry between North Point and Hung Hom, the red-sailed junk cruising off Wan
 * Chai, and two launches. Every boat is lit, with a wake and glints that follow it. They draw into the shared
 * dynamic layers, so all of them together cost three draw calls. The routes are timetables (pure functions of
 * time), so `harbour.boatCheck()` can sail every boat for a whole common period and check that none touches land
 * or another boat.
 */

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A hull outline in plan, pointed at the bow (+x) and either pointed or square at the stern. */
function hullPlan(length: number, beam: number, bow: number, stern: number): [number, number][] {
  const l = length / 2;
  const b = beam / 2;
  return [
    [l, 0],
    [l - bow, b],
    [-l + stern, b],
    [-l, b * 0.8],
    [-l, -b * 0.8],
    [-l + stern, -b],
    [l - bow, -b],
  ];
}

function ring(plan: readonly (readonly [number, number])[], y: number, s = 1): THREE.Vector3[] {
  return plan.map(([x, z]) => v(x * s, y, z * s));
}

/** A hull: narrower at the waterline, flaring to the deck, with a lit band of colour along its top edge. */
function hull(shape: Shape, length: number, beam: number, bow: number, stern: number, color: number, band: number, deckY: number): void {
  const plan = hullPlan(length, beam, bow, stern);
  shape.add(loftGeometry([ring(plan, -0.6, 0.88), ring(plan, deckY - 0.3), ring(plan, deckY)]), color);
  shape.add(loftGeometry([ring(plan, deckY - 0.3, 1.005), ring(plan, deckY, 1.005)], false), band);
}

/** A row of lit windows down both sides of a deckhouse. */
function windows(glow: VertexBatch, x0: number, x1: number, y: number, halfBeam: number, spacing: number, color: number, w = 0.32, h = 0.22): void {
  for (let x = x0; x <= x1 + 1e-6; x += spacing) {
    for (const side of [1, -1]) {
      const z = side * (halfBeam + 0.03);
      glow.quad(v(x - w, y - h, z), v(x + w, y - h, z), v(x + w, y + h, z), v(x - w, y + h, z), color, [0.9, 0.9, 0.9, 0.9]);
    }
  }
}

/** Glints on the water beside a hull, under its lit windows, broken into short diamonds. */
function glints(water: VertexBatch, length: number, beam: number, seed: number, color = 0xffb868): void {
  let s = seed;
  const random = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const n = Math.round(length * 0.7);
  for (let i = 0; i < n; i++) {
    for (const side of [1, -1]) {
      if (random() < 0.35) continue;
      const x = -length * 0.4 + (length * 0.8 * i) / Math.max(1, n - 1) + (random() - 0.5) * 0.5;
      for (let k = 0; k < 3; k++) {
        if (random() < 0.3) continue;
        const z = side * (beam / 2 + 0.5 + k * 0.7);
        const half = 0.25 + random() * 0.2;
        const g = 0.36 * (1 - k / 3);
        water.quad(v(x - half, 0.12, z), v(x, 0.12, z - 0.13), v(x + half, 0.12, z), v(x, 0.12, z + 0.13), color, [0, g, 0, g]);
      }
    }
  }
}

/** A V of broken foam behind the stern (towards local -x), sized to the boat, with a curl at the bow. */
function wake(water: VertexBatch, length: number, beam: number, seed: number, strength = 1): void {
  let s = seed;
  const random = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const stern = -length / 2;
  const n = Math.round(6 + length * 0.4);
  const step = 0.9 + length * 0.05;
  for (const side of [1, -1]) {
    for (let k = 0; k < n; k++) {
      if (k > 2 && random() < 0.25) continue;
      const back = 0.5 + k * step;
      const spread = beam * 0.3 + back * 0.34;
      const g = 0.34 * strength * Math.pow(1 - k / n, 1.3);
      const cx = stern - back;
      const cz = side * spread;
      const half = 0.4 + random() * 0.3 + length * 0.012;
      water.quad(v(cx - half, 0.1, cz - side * 0.1), v(cx, 0.1, cz - side * 0.26), v(cx + half, 0.1, cz + side * 0.1), v(cx, 0.1, cz + side * 0.26), 0xcfdcf0, [0, g, 0, g]);
    }
  }
  for (let k = 0; k < Math.round(n * 0.6); k++) {
    const cx = stern - 0.4 - k * step * 0.9;
    const w = beam * 0.3 + k * 0.1;
    const g = 0.26 * strength * (1 - k / (n * 0.6));
    water.quad(v(cx + 0.6, 0.1, -w), v(cx + 0.6, 0.1, w), v(cx - 0.6, 0.1, w * 0.8), v(cx - 0.6, 0.1, -w * 0.8), 0xa8bcd8, [g, g, g * 0.6, g * 0.6]);
  }
  for (const side of [1, -1]) {
    const l = length / 2;
    water.quad(v(l + 0.2, 0.1, 0), v(l - 1.2, 0.1, side * (beam / 2 + 0.5)), v(l - 2.4, 0.1, side * (beam / 2 + 0.25)), v(l - 1, 0.1, side * (beam / 2 - 0.1)), 0xcfdcf0, [0.26 * strength, 0.18 * strength, 0, 0.08]);
  }
}

/** Navigation lights: red to port (local +z is port when the bow is +x), green to starboard, white on the mast. */
function navLights(glow: VertexBatch, x: number, y: number, halfBeam: number, mastX: number, mastY: number): void {
  glow.gem(x, y, halfBeam, 0.16, 0xe2584a);
  glow.gem(x, y, -halfBeam, 0.16, 0x5fd39a);
  glow.gem(mastX, mastY, 0, 0.18, 0xf4f2ea);
}

interface BoatModel {
  readonly body: THREE.BufferGeometry;
  readonly glow: THREE.BufferGeometry;
  readonly glints: THREE.BufferGeometry;
  readonly wake: THREE.BufferGeometry;
  readonly length: number;
  readonly beam: number;
}

function finish(shape: Shape, glow: VertexBatch, length: number, beam: number, seed: number, wakeStrength = 1): BoatModel {
  const g = new VertexBatch();
  glints(g, length, beam, seed);
  const w = new VertexBatch();
  wake(w, length, beam, seed + 3, wakeStrength);
  return { body: shape.build(), glow: glow.build(), glints: g.build(), wake: w.build(), length, beam };
}

/**
 * A container ship: a long dark hull, containers stacked in muted colours, the bridge and accommodation block at
 * the stern with lit windows, a funnel, deck lights and a white masthead light.
 */
function cargoShip(): BoatModel {
  const L = BOATS.cargo.length;
  const B = BOATS.cargo.beam;
  const shape = new Shape();
  const glow = new VertexBatch();
  hull(shape, L, B, 5, 1.2, 0x23262f, 0x5a2e26, 1.6);
  // Containers in rows across the deck, in the dull colours of real boxes at night.
  const colors = [0x5e3a30, 0x3a4658, 0x34483a, 0x6a5a34, 0x4a4e58, 0x6a3a30];
  let k = 0;
  for (let x = -L / 2 + 8; x < L / 2 - 5.5; x += 2.5) {
    const tiers = 2 + ((k * 7) % 3 === 0 ? 1 : 0);
    for (let t = 0; t < tiers; t++) {
      for (const z of [-B * 0.25, B * 0.25]) {
        shape.add(prim.block(2.3, 0.95, B * 0.46), colors[(k + t * 2 + (z > 0 ? 1 : 0)) % colors.length]!, { x, y: 1.6 + 0.48 + t * 0.97, z });
      }
    }
    k++;
  }
  // Bridge and accommodation at the stern.
  const bx = -L / 2 + 4;
  shape.add(prim.block(4.5, 4.2, B * 0.82), 0xd6dbe2, { x: bx, y: 1.6 + 2.1 });
  shape.add(prim.block(1.8, 0.3, B * 1.02), 0xd6dbe2, { x: bx + 0.6, y: 1.6 + 4.2 });
  shape.add(prim.cyl(0.55, 0.65, 2, 8), 0x2e2f36, { x: bx - 1.4, y: 1.6 + 4.2 + 1 });
  windows(glow, bx - 1.6, bx + 1.6, 1.6 + 1.2, (B * 0.82) / 2, 0.8, 0xffe0a0, 0.26, 0.18);
  windows(glow, bx - 1.6, bx + 1.6, 1.6 + 2.4, (B * 0.82) / 2, 0.8, 0xfff0d0, 0.26, 0.18);
  // The bridge front, lit across.
  glow.quad(v(bx + 2.27, 1.6 + 3.3, -B * 0.38), v(bx + 2.27, 1.6 + 3.3, B * 0.38), v(bx + 2.27, 1.6 + 3.8, B * 0.38), v(bx + 2.27, 1.6 + 3.8, -B * 0.38), 0xfff0d0, [0.8, 0.8, 0.8, 0.8]);
  // Deck lights along the rails, a mast forward.
  for (let x = -L / 2 + 7; x < L / 2 - 3; x += 3.2) {
    glow.gem(x, 1.75, B / 2 - 0.1, 0.12, 0xffd27a);
    glow.gem(x, 1.75, -B / 2 + 0.1, 0.12, 0xffd27a);
  }
  shape.add(prim.cyl(0.06, 0.1, 4, 4), COLORS.metal, { x: L / 2 - 4, y: 1.6 + 2 });
  navLights(glow, bx + 2.2, 1.6 + 4.4, (B * 1.02) / 2, L / 2 - 4, 1.6 + 4.1);
  glow.gem(bx - 1.4, 1.6 + 6.6, 0, 0.16, 0xe0463c);
  return finish(shape, glow, L, B, 11, 1.2);
}

/**
 * A cruise liner: a long white hull with a dark boot topping, five decks of white superstructure stepping back at
 * the bow, every deck lined with lit cabin windows, a lit bridge, a dark funnel with a gold band, and a string of
 * dressing lights from the bow over the mast and funnel to the stern, as liners show in port at night.
 */
function cruiseShip(): BoatModel {
  const L = BOATS.cruise.length;
  const B = BOATS.cruise.beam;
  const shape = new Shape();
  const glow = new VertexBatch();
  const deckY = 2.4;
  hull(shape, L, B, 10, 1.6, 0xdfe4ea, 0x1e2a44, deckY);
  // The boot topping: a dark band at the waterline, just proud of the hull.
  const plan = hullPlan(L, B, 10, 1.6);
  shape.add(loftGeometry([ring(plan, -0.55, 0.9), ring(plan, 0.55, 0.945)], false), 0x1a2030);
  // A row of portholes along the hull.
  windows(glow, -L / 2 + 3, L / 2 - 11, 1.45, B / 2 - 0.05, 1.1, 0xffd9a0, 0.16, 0.12);
  const tierH = 1.1;
  let y = deckY;
  const decks = 5;
  for (let t = 0; t < decks; t++) {
    // Each deck steps back at the bow and a little at the stern; the top two are narrower.
    const x0 = -L / 2 + 2.5 + t * 0.9;
    const x1 = L / 2 - 11 - t * 1.6;
    const w = B * (t < 3 ? 0.9 : t === 3 ? 0.82 : 0.68);
    const len = x1 - x0;
    shape.add(prim.block(len, tierH - 0.12, w), 0xe8ecf0, { x: (x0 + x1) / 2, y: y + (tierH - 0.12) / 2 });
    shape.add(prim.block(len + 0.3, 0.12, w + 0.3), 0x2a3346, { x: (x0 + x1) / 2, y: y + tierH - 0.06 });
    // Cabin windows: warm, with a few dark cabins and a few cooler white ones.
    let k = 0;
    for (let x = x0 + 0.6; x <= x1 - 0.5; x += 0.9) {
      k++;
      if ((k * 7 + t * 3) % 11 === 0) continue;
      const color = (k + t) % 5 === 0 ? 0xfff0d0 : 0xffdc98;
      for (const side of [1, -1]) {
        const z = side * (w / 2 + 0.03);
        glow.quad(v(x - 0.3, y + 0.3, z), v(x + 0.3, y + 0.3, z), v(x + 0.3, y + 0.72, z), v(x - 0.3, y + 0.72, z), color, [0.9, 0.9, 0.9, 0.9]);
      }
    }
    // The front of each deck, lit across; the bridge on the fourth is brighter.
    const bright = t === 3 ? 0.95 : 0.55;
    glow.quad(v(x1 + 0.03, y + 0.3, -w * 0.42), v(x1 + 0.03, y + 0.3, w * 0.42), v(x1 + 0.03, y + 0.75, w * 0.42), v(x1 + 0.03, y + 0.75, -w * 0.42), 0xfff0d0, [bright, bright, bright, bright]);
    y += tierH;
  }
  const top = y;
  // The funnel, aft, dark with a gold band near the top.
  const fx = -L / 2 + 8;
  shape.add(prim.block(3.4, 2.6, 2.4), 0x1e2a44, { x: fx, y: top + 1.3 });
  for (const side of [1, -1]) {
    const z = side * 1.23;
    glow.quad(v(fx - 1.7, top + 1.7, z), v(fx + 1.7, top + 1.7, z), v(fx + 1.7, top + 2.1, z), v(fx - 1.7, top + 2.1, z), 0xffc860, [0.7, 0.7, 0.7, 0.7]);
  }
  // The mast over the bridge.
  const mx = L / 2 - 17;
  shape.add(prim.cyl(0.06, 0.1, 3.2, 4), COLORS.metal, { x: mx, y: top + 1.6 });
  // Dressing lights: bow to masthead, masthead to funnel, funnel to stern.
  const line: [THREE.Vector3, THREE.Vector3, number][] = [
    [v(L / 2, deckY + 0.2, 0), v(mx, top + 3.2, 0), 13],
    [v(mx, top + 3.2, 0), v(fx, top + 2.7, 0), 10],
    [v(fx, top + 2.7, 0), v(-L / 2, deckY + 0.3, 0), 7],
  ];
  const dress = [0xfff0d0, 0xffc94a, 0xe83a3a, 0x3fd36a];
  let n = 0;
  for (const [a, b, steps] of line) {
    for (let i = 0; i < steps; i++) {
      const p = a.clone().lerp(b, i / steps);
      // The string sags a little between its ends.
      p.y -= Math.sin((Math.PI * i) / steps) * 0.6;
      glow.gem(p.x, p.y, p.z, 0.14, dress[n++ % dress.length]!);
    }
  }
  navLights(glow, mx + 3, top - 0.6, B * 0.45, mx, top + 3.4);
  return finish(shape, glow, L, B, 71, 0.85);
}

/** A larger double-ended ferry: dark blue hull, two white decks with rows of warm windows, a wheelhouse at each end. */
function largeFerry(): BoatModel {
  const L = BOATS.largeFerry.length;
  const B = BOATS.largeFerry.beam;
  const shape = new Shape();
  const glow = new VertexBatch();
  const plan = (l: number, b: number): [number, number][] => [
    [l / 2, 0],
    [l / 2 - b * 0.45, b / 2],
    [-l / 2 + b * 0.45, b / 2],
    [-l / 2, 0],
    [-l / 2 + b * 0.45, -b / 2],
    [l / 2 - b * 0.45, -b / 2],
  ];
  const p = plan(L, B);
  shape.add(loftGeometry([ring(p, -0.6, 0.9), ring(p, 1.1)]), 0x1e2a44);
  shape.add(loftGeometry([ring(p, 1.1, 1.01), ring(p, 1.35, 1.01)], false), 0xe6eef2);
  const d1 = plan(L * 0.78, B * 0.86);
  shape.add(loftGeometry([ring(d1, 1.35), ring(d1, 2.75)]), 0xe6eef2);
  shape.add(loftGeometry([ring(plan(L * 0.82, B * 0.92), 2.75), ring(plan(L * 0.82, B * 0.92), 2.95)]), 0x1e2a44);
  const d2 = plan(L * 0.6, B * 0.74);
  shape.add(loftGeometry([ring(d2, 2.95), ring(d2, 4.1)]), 0xe6eef2);
  shape.add(loftGeometry([ring(plan(L * 0.64, B * 0.8), 4.1), ring(plan(L * 0.64, B * 0.8), 4.3)]), 0x1e2a44);
  windows(glow, -L * 0.3, L * 0.3, 2.05, (B * 0.86) / 2 - 0.25, 0.95, 0xffdc98);
  windows(glow, -L * 0.2, L * 0.2, 3.5, (B * 0.74) / 2 - 0.2, 0.9, 0xfff0d0);
  shape.add(prim.cyl(0.05, 0.08, 1.8, 4), COLORS.metal, { y: 4.3 + 0.9 });
  glow.gem(0, 5.3, 0, 0.17, 0xf4f2ea);
  for (const end of [1, -1]) {
    glow.gem(end * L * 0.3, 4.4, B * 0.36, 0.14, 0xe2584a);
    glow.gem(end * L * 0.3, 4.4, -B * 0.36, 0.14, 0x5fd39a);
  }
  return finish(shape, glow, L, B, 23);
}

/**
 * The junk: a dark wooden hull with a raised stern, three masts, and battened sails in deep red, floodlit from the
 * deck as the harbour junks are at night. The sails are self-lit, so they glow red against the dark water.
 */
function junk(): BoatModel {
  const L = BOATS.junk.length;
  const B = BOATS.junk.beam;
  const shape = new Shape();
  const glow = new VertexBatch();
  const plan = hullPlan(L, B, 2.2, 0.3);
  // The deck rises towards the stern.
  const deck = plan.map(([x, z]) => v(x, 1.0 + (x < 0 ? (-x / (L / 2)) * 0.8 : 0.2 * (x / (L / 2))), z));
  shape.add(loftGeometry([ring(plan, -0.5, 0.85), deck]), 0x4a2e1c);
  shape.add(prim.block(2.4, 0.9, B * 0.7), 0x5a3a24, { x: -L / 2 + 1.6, y: 1.9 });
  // Masts and sails: main amidships, fore forward, mizzen at the stern. Each sail is a fan of battened panels.
  const masts = [
    { x: 0.6, h: 7.2, w: 3.8 },
    { x: L / 2 - 2.2, h: 5.4, w: 2.8 },
    { x: -L / 2 + 1.5, h: 4.4, w: 2.2 },
  ];
  for (const m of masts) {
    shape.add(prim.cyl(0.07, 0.1, m.h, 4), 0x3a2a1c, { x: m.x, y: 1.2 + m.h / 2 });
    const foot = 1.8;
    const top = 1.2 + m.h - 0.3;
    const panels = 5;
    for (let i = 0; i < panels; i++) {
      const y0 = foot + ((top - foot) * i) / panels;
      const y1 = foot + ((top - foot) * (i + 1)) / panels;
      // The sail is wider at the top and leans aft, the shape of a junk's lug sail; lit brighter low down.
      const w0 = m.w * (0.8 + 0.2 * (i / panels));
      const w1 = m.w * (0.8 + 0.2 * ((i + 1) / panels));
      const lean0 = 0.25 * i;
      const lean1 = 0.25 * (i + 1);
      const b0 = 0.62 - i * 0.05;
      const b1 = 0.62 - (i + 1) * 0.05;
      const a = v(m.x + 0.15 - lean0, y0, 0.02);
      const b = v(m.x - w0 - lean0, y0, 0.02);
      const c = v(m.x - w1 - lean1, y1, 0.02);
      const d = v(m.x + 0.15 - lean1, y1, 0.02);
      glow.quad(a, b, c, d, 0xb8372a, [b0, b0, b1, b1]);
      // Battens: thin dark lines across the sail, drawn as slightly darker strips.
      glow.quad(v(m.x + 0.15 - lean1, y1 - 0.07, 0.05), v(m.x - w1 - lean1, y1 - 0.07, 0.05), v(m.x - w1 - lean1, y1 + 0.03, 0.05), v(m.x + 0.15 - lean1, y1 + 0.03, 0.05), 0x3a120c, [1, 1, 1, 1]);
    }
  }
  // Lanterns along the rail, warm.
  for (let x = -L / 2 + 0.8; x < L / 2 - 1; x += 1.3) {
    glow.gem(x, 1.5, B / 2 - 0.1, 0.13, 0xffc870);
    glow.gem(x, 1.5, -B / 2 + 0.1, 0.13, 0xffc870);
  }
  navLights(glow, L / 2 - 2.6, 1.5, B / 2, 0.6, 1.2 + 7.3);
  return finish(shape, glow, L, B, 37, 0.7);
}

/** A small launch: white hull, a cabin with warm windows, navigation lights. */
function launch(color: number, seed: number): BoatModel {
  const L = BOATS.launch.length;
  const B = BOATS.launch.beam;
  const shape = new Shape();
  const glow = new VertexBatch();
  hull(shape, L, B, 1.6, 0.2, color, 0x1e2a44, 0.9);
  shape.add(prim.block(2.2, 0.9, B * 0.7), 0xe6eef2, { x: -0.3, y: 0.9 + 0.45 });
  shape.add(prim.block(2.4, 0.12, B * 0.78), 0x1e2a44, { x: -0.3, y: 0.9 + 0.96 });
  windows(glow, -1, 0.4, 1.4, (B * 0.7) / 2, 0.7, 0xffe0a0, 0.22, 0.16);
  navLights(glow, 0.6, 1.2, B / 2, -0.3, 2.6);
  shape.add(prim.cyl(0.03, 0.05, 0.8, 4), COLORS.metal, { x: -0.3, y: 2.2 });
  return finish(shape, glow, L, B, seed, 0.8);
}

export interface Boat {
  readonly name: string;
  readonly route: BoatRoute;
  readonly length: number;
  readonly beam: number;
  /** One-way boats always sail bow first; double-ended ferries sail either way. */
  readonly doubleEnded: boolean;
  readonly parts: { body: DynamicPart; glow: DynamicPart; glints: DynamicPart; wake: DynamicPart };
}

/** The routes, in map pixels. Each was laid out clear of the shores, the piers and the other routes. */
function routes(): Record<string, BoatRoute> {
  const R = BOATS.routes;
  return {
    cargo: new PassRoute(R.cargo.waypoints, BOATS.commonPeriod, R.cargo.travelSeconds, R.cargo.offset),
    cruise: new PassRoute(R.cruise.waypoints, BOATS.commonPeriod, R.cruise.travelSeconds, R.cruise.offset),
    largeFerry: new ShiftedRoute(
      new FerryRoute({
        from: { shore: KOWLOON_SHORE, px: R.largeFerry.hungHom },
        to: { shore: ISLAND_SHORE, px: R.largeFerry.northPoint },
        length: BOATS.largeFerry.length,
        berthGap: 1.4,
        crossingSeconds: R.largeFerry.crossingSeconds,
        pauseSeconds: R.largeFerry.pauseSeconds,
        rampShare: 0.24,
        arc: 0.05,
        bowSide: -1,
      }),
      R.largeFerry.offset,
    ),
    junk: new LoopRoute(R.junk.waypoints, R.junk.period, R.junk.offset),
    launchEast: new LoopRoute(R.launchEast.waypoints, R.launchEast.period, R.launchEast.offset),
    launchWest: new LoopRoute(R.launchWest.waypoints, R.launchWest.period, R.launchWest.offset, -1),
  };
}

export class Fleet {
  readonly boats: Boat[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly w = new THREE.Matrix4();

  constructor(layers: DynamicLayers) {
    const r = routes();
    const add = (name: string, route: BoatRoute, model: BoatModel, doubleEnded: boolean): void => {
      this.boats.push({
        name,
        route,
        length: model.length,
        beam: model.beam,
        doubleEnded,
        parts: {
          body: layers.body.add(model.body),
          glow: layers.glow.add(model.glow),
          glints: layers.water.add(model.glints),
          wake: layers.water.add(model.wake),
        },
      });
    };
    add("Cargo ship", r.cargo!, cargoShip(), false);
    add("Cruise ship", r.cruise!, cruiseShip(), false);
    add("North Point ferry", r.largeFerry!, largeFerry(), true);
    add("Junk", r.junk!, junk(), false);
    add("Launch (Hung Hom)", r.launchEast!, launch(0xe6eef2, 51), false);
    add("Launch (West Kowloon)", r.launchWest!, launch(0x2a4a6a, 63), false);
  }

  /** Puts every boat where its timetable says at `time` seconds. */
  update(time: number): void {
    for (const boat of this.boats) {
      const pose = boat.route.poseAt(time);
      this.place(boat, pose, time);
    }
  }

  private place(boat: Boat, pose: BoatPose, time: number): void {
    const { body, glow, glints, wake } = boat.parts;
    if (!pose.visible) {
      body.hide();
      glow.hide();
      glints.hide();
      wake.hide();
      return;
    }
    // A gentle roll on the swell, each boat on its own rhythm; small boats roll a little more.
    const roll = (0.012 + 0.25 / boat.length) * Math.sin(time * 0.8 + boat.length);
    this.m.makeRotationY(pose.heading);
    this.w.makeRotationX(roll);
    this.m.multiply(this.w).setPosition(pose.x, WORLD.waterY, pose.z);
    body.set(this.m);
    glow.set(this.m);
    this.w.makeRotationY(pose.heading).setPosition(pose.x, WORLD.waterY, pose.z);
    glints.set(this.w);
    if (pose.speed > 0.03 && pose.direction !== 0) {
      const s = 0.35 + 0.65 * pose.speed;
      this.w.multiply(new THREE.Matrix4().makeScale(pose.direction > 0 ? s : -s, 1, 0.85 + 0.15 * pose.speed));
      wake.set(this.w);
    } else {
      wake.hide();
    }
  }
}
