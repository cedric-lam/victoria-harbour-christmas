import { PROPORTION_RULES } from "./config";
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
  const towers = [...heights("tower"), ...heights("landmark")];
  const tallest = Math.max(...m.buildings.map((b) => b.height));
  const byHeight = [...m.buildings].sort((a, b) => b.height - a.height);
  const nextTallest = byHeight[1]!;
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
      rule: `${byHeight[0]!.name} is at least ${R.tallestVsNext}x the next tallest building`,
      ok: byHeight[0]!.name === "Two IFC" && byHeight[0]!.height >= nextTallest.height * R.tallestVsNext,
      detail: `${byHeight[0]!.name} ${f(byHeight[0]!.height)} vs ${nextTallest.name} ${f(nextTallest.height)} = ${f(byHeight[0]!.height / nextTallest.height)}x`,
    },
  ];
}
