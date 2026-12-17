import * as THREE from "three";
import { PLACEMENT, WORLD } from "./render/config";
import type { HarbourRenderer } from "./render/harbour-renderer";
import { checkProportions } from "./render/proportions";

/**
 * Handles for checking the scene from the browser console. Dev server only, not in the production build.
 *
 *   harbour.proportions()        the tree-versus-buildings checks, with the measured numbers
 *   harbour.stats()              draw calls and triangles of the last frame
 *   harbour.framing()            where the shores, tree and towers land on screen, as a share of the frame
 *   harbour.view(az, el, zoom)   put the camera at an angle (degrees) and redraw
 *   harbour.limits()             drive the camera to its extremes and report where it ended up
 *   harbour.help()               this list
 */
export function createDevTools(renderer: HarbourRenderer) {
  const redraw = (): void => {
    renderer.invalidate();
    renderer.frame();
  };

  return {
    renderer,
    scene: renderer.harbour,
    rig: renderer.rig,

    proportions() {
      const checks = checkProportions(renderer.harbour.metrics);
      console.table(checks.map((c) => ({ ok: c.ok ? "PASS" : "FAIL", rule: c.rule, detail: c.detail })));
      return checks;
    },

    stats() {
      redraw();
      return renderer.stats;
    },

    /**
     * Projects real scene points through the real camera and reports them as a percentage of the frame
     * (0,0 is the top left, 100,100 the bottom right). It gives:
     * - the water share: the height of the water between the far shoreline and the near quay,
     * - where both shores, the tree, the clock tower, the ferry, Two IFC and the Peak land, and whether
     *   each is inside the frame,
     * - the tree's on-screen height, and how it compares with Two IFC.
     */
    framing() {
      const camera = renderer.rig.camera;
      camera.updateMatrixWorld(true);
      const at = (x: number, y: number, z: number) => {
        const p = new THREE.Vector3(x, y, z).project(camera);
        return { x: +(((p.x + 1) / 2) * 100).toFixed(1), y: +(((1 - p.y) / 2) * 100).toFixed(1) };
      };
      const inside = (p: { x: number; y: number }, margin = 0): boolean =>
        p.x >= margin && p.x <= 100 - margin && p.y >= margin && p.y <= 100 - margin;
      const column = (x: number) => {
        const far = at(x, WORLD.waterY, WORLD.farShoreZ).y;
        const near = at(x, WORLD.waterY, WORLD.nearShoreZ).y;
        return { x, farShorePct: far, nearQuayPct: near, waterSharePct: +(near - far).toFixed(1) };
      };
      const m = renderer.harbour.metrics;
      const parts = renderer.harbour.parts;
      const treePos = parts.tree.group.position;
      const clock = PLACEMENT.clockTower;
      const ferry = parts.ferry.root.position;
      const ifc = m.buildings.find((b) => b.name === "Two IFC")!;
      const anchors = {
        "near quay (middle)": at(0, WORLD.waterY, WORLD.nearShoreZ),
        "tree base": at(treePos.x, 0, treePos.z),
        "tree top": at(treePos.x, m.treeHeight, treePos.z),
        "clock tower base": at(clock.x, 0, clock.z),
        "clock tower top": at(clock.x, m.clockTowerHeight, clock.z),
        "ferry": at(ferry.x, 0, ferry.z),
        "far shoreline (middle)": at(0, WORLD.waterY, WORLD.farShoreZ),
        "Two IFC base": at(ifc.x, 0, ifc.z),
        "Two IFC top": at(ifc.x, ifc.height, ifc.z),
        "Victoria Peak summit": at(m.summit.x, m.summit.y, m.summit.z),
      };
      const rows = Object.entries(anchors).map(([name, p]) => ({ name, ...p, inFrame: inside(p, 1) }));
      const treeH = anchors["tree base"].y - anchors["tree top"].y;
      const ifcH = anchors["Two IFC base"].y - anchors["Two IFC top"].y;
      const size = renderer.size;
      return {
        columns: [column(-100), column(0), column(100)],
        anchors: rows,
        bothShoresInFrame: rows.every((r) => r.inFrame),
        treeHeightPct: +treeH.toFixed(2),
        treeHeightPx: Math.round((treeH / 100) * size.height),
        twoIfcHeightPct: +ifcH.toFixed(1),
        treeVsTwoIfc: +(treeH / ifcH).toFixed(3),
        canvasPx: size,
      };
    },

    view(azimuthDeg: number, elevationDeg: number, zoom = 1) {
      renderer.rig.setView(azimuthDeg, elevationDeg, zoom);
      redraw();
      return { azimuth: renderer.rig.azimuthDeg, elevation: renderer.rig.elevationDeg, zoom: renderer.rig.camera.zoom };
    },

    /** Tries to push the camera past every limit and reports what the rig allowed. */
    limits() {
      const rig = renderer.rig;
      const camera = rig.camera;
      const controls = rig.controls;
      const out: Record<string, number> = {};
      // Ask for impossible angles. The controls clamp them on the next update.
      rig.setView(0, 1, 1);
      out.lowestElevationDeg = rig.elevationDeg;
      out.lowestCameraY = camera.position.y;
      rig.setView(0, 89, 1);
      out.highestElevationDeg = rig.elevationDeg;
      rig.setView(170, 35, 1);
      out.widestAzimuthDeg = rig.azimuthDeg;
      rig.setView(-170, 35, 1);
      out.widestNegativeAzimuthDeg = rig.azimuthDeg;
      rig.setView(20, 35, 0.01);
      out.minZoom = camera.zoom;
      rig.setView(20, 35, 1000);
      out.maxZoom = camera.zoom;
      controls.target.set(500, 500, 500);
      controls.update();
      out.targetX = controls.target.x;
      out.targetY = controls.target.y;
      out.targetZ = controls.target.z;
      rig.setView(20, 35, 1);
      redraw();
      return out;
    },

    help() {
      console.info(
        [
          "harbour.proportions()       tree vs buildings checks",
          "harbour.stats()             draw calls and triangles",
          "harbour.framing()          shores, tree and towers as a share of the frame",
          "harbour.view(az, el, zoom)  set camera angle (degrees)",
          "harbour.limits()            check the camera limits",
        ].join("\n"),
      );
    },
  };
}
