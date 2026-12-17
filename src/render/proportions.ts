import { PROPORTION_RULES, SIZES } from "./config";
import type { BuildingRecord } from "./skyline";

/** Heights measured from the geometry that was actually built, all from the ground (y = 0). */
export interface SceneMetrics {
  readonly treeHeight: number;
  readonly clockTowerHeight: number;
  readonly lampHeight: number;
  readonly ferryHeight: number;
  readonly hillPeakHeight: number;
  /** Top of Victoria Peak, in world coordinates. */
  readonly summit: { readonly x: number; readonly y: number; readonly z: number };
  readonly buildings: readonly BuildingRecord[];
}

export interface ProportionCheck {
  readonly rule: string;
  readonly ok: boolean;
  readonly detail: string;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const f = (n: number): string => n.toFixed(1);

/** Checks the Christmas tree against the buildings. Every number comes from the built scene. */
export function checkProportions(m: SceneMetrics): ProportionCheck[] {
  const heights = (kind: BuildingRecord["kind"]): number[] =>
    m.buildings.filter((b) => b.kind === kind).map((b) => b.height);
  const mids = heights("mid");
  // Skyline towers: ordinary towers and the tall landmarks. Low landmarks (the Cultural Centre, K11 MUSEA) are not towers.
  const towers = [...heights("tower"), ...heights("landmark").filter((h) => h >= SIZES.skylineTowerMin)];
  const tallest = Math.max(...m.buildings.map((b) => b.height));
  // Two IFC is the tallest on the Island. ICC, in West Kowloon, is its pair across the water.
  const island = m.buildings.filter((b) => b.side === "island" || b.side === undefined).sort((a, b) => b.height - a.height);
  const twoIfc = island[0]!;
  const nextIsland = island[1]!;
  const iccB = m.buildings.find((b) => b.name === "ICC");
  const shortestTower = Math.min(...towers);
  const medianMid = median(mids);
  const R = PROPORTION_RULES;

  return [
    {
      rule: "Tree is no taller than the median mid-rise building",
      ok: m.treeHeight <= medianMid * R.treeVsMedianMidRise,
      detail: `tree ${f(m.treeHeight)} vs median mid-rise ${f(medianMid)} (${mids.length} mid-rises, shortest ${f(Math.min(...mids))})`,
    },
    {
      rule: `Tree is at most ${R.treeVsShortestTower * 100}% of the shortest skyline tower`,
      ok: m.treeHeight <= shortestTower * R.treeVsShortestTower,
      detail: `tree ${f(m.treeHeight)} vs shortest tower ${f(shortestTower)} = ${f((m.treeHeight / shortestTower) * 100)}%`,
    },
    {
      rule: `Tree is at most ${R.treeVsTallestBuilding * 100}% of the tallest building`,
      ok: m.treeHeight <= tallest * R.treeVsTallestBuilding,
      detail: `tree ${f(m.treeHeight)} vs tallest ${f(tallest)} = ${f((m.treeHeight / tallest) * 100)}%`,
    },
    {
      rule: `Tree is at least ${R.treeVsLampMin}x a lamp post`,
      ok: m.treeHeight >= m.lampHeight * R.treeVsLampMin,
      detail: `tree ${f(m.treeHeight)} vs lamp ${f(m.lampHeight)} = ${f(m.treeHeight / m.lampHeight)}x`,
    },
    {
      rule: "Clock tower is taller than the tree but shorter than half the tallest building",
      ok: m.clockTowerHeight > m.treeHeight && m.clockTowerHeight < tallest * 0.5,
      detail: `clock tower ${f(m.clockTowerHeight)}, tree ${f(m.treeHeight)}, tallest ${f(tallest)}`,
    },
    {
      rule: `Two IFC is at least ${R.tallestVsNext}x the next tallest building on the Island`,
      ok: twoIfc.name === "Two IFC" && twoIfc.height >= nextIsland.height * R.tallestVsNext,
      detail: `${twoIfc.name} ${f(twoIfc.height)} vs ${nextIsland.name} ${f(nextIsland.height)} = ${f(twoIfc.height / nextIsland.height)}x`,
    },
    {
      rule: `ICC is ${R.iccVsTwoIfc[0] * 100}% to ${R.iccVsTwoIfc[1] * 100}% of Two IFC, so the two read as a pair across the harbour`,
      ok: !!iccB && iccB.height >= twoIfc.height * R.iccVsTwoIfc[0] && iccB.height <= twoIfc.height * R.iccVsTwoIfc[1],
      detail: iccB ? `ICC ${f(iccB.height)} vs Two IFC ${f(twoIfc.height)} = ${f((iccB.height / twoIfc.height) * 100)}%` : "ICC not found",
    },
  ];
}
