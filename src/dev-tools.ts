import * as THREE from "three";
import { WORLD } from "./render/config";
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
     * Projects real scene points through the real camera. Gives the water share (far shoreline to near
     * quay, down the middle of the screen and at the sides), and the on-screen height of the tree and
     * the tallest tower as a share of the frame height.
     */
    framing() {
      const camera = renderer.rig.camera;
      camera.updateMatrixWorld(true);
      const project = (x: number, y: number, z: number): number => {
        const p = new THREE.Vector3(x, y, z).project(camera);
        return ((1 - p.y) / 2) * 100; // percent down from the top of the frame
      };
      const column = (x: number) => {
        const far = project(x, WORLD.waterY, WORLD.farShoreZ);
        const near = project(x, WORLD.waterY, WORLD.nearShoreZ);
        return { x, farShorePct: +far.toFixed(1), nearQuayPct: +near.toFixed(1), waterSharePct: +(near - far).toFixed(1) };
      };
      const m = renderer.harbour.metrics;
      const tree = renderer.harbour.parts.tree.group.position;
      const tallest = [...m.buildings].sort((a, b) => b.height - a.height)[0]!;
      const treeShare = project(tree.x, 0, tree.z) - project(tree.x, m.treeHeight, tree.z);
      const towerShare = project(tallest.x, 0, tallest.z) - project(tallest.x, tallest.height, tallest.z);
      return {
        columns: [column(-100), column(0), column(100)],
        treeHeightPct: +treeShare.toFixed(1),
        tallestBuilding: tallest.name,
        tallestBuildingHeightPct: +towerShare.toFixed(1),
        treeVsTallest: +(treeShare / towerShare).toFixed(3),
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
