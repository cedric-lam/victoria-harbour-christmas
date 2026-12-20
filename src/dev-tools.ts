import * as THREE from "three";
import { FERRY, SIZES, WORLD } from "./render/config";
import { hullFootprint, waterClearance } from "./render/ferry-route";
import { checkBoats, closestApproach, StructureIndex, type CheckedBoat } from "./render/boat-check";
import { PassRoute, ShiftedRoute } from "./render/boat-routes";
import { BOATS } from "./render/config";
import type { MusicBox } from "./audio/music-box";
import type { Hud } from "./ui/hud";
import type { TreeClick } from "./ui/tree-click";
import { APPROXIMATE_GEO, geoToMap, LANDMARK_GEO, toMap } from "./render/map";
import { ISLAND_SHORE, KOWLOON_SHORE, PLACES } from "./render/shore";
import type { HarbourRenderer } from "./render/harbour-renderer";
import { checkProportions } from "./render/proportions";

/**
 * Handles for checking the scene from the browser console. Dev server only, not in the production build.
 *
 *   harbour.proportions()        the tree-versus-buildings checks, with the measured numbers
 *   harbour.stats()              draw calls and triangles of the last frame
 *   harbour.framing()            both shores in frame? where the tree, towers and shorelines land, as a share of the frame
 *   harbour.shores()             width of the harbour along its length, from the traced shores
 *   harbour.landmarks()          every landmark: world position, map pixel it was placed at, height
 *   harbour.topDown()            straight-down, north-up view at the scale of the traced map (or open ?map)
 *   harbour.view(az, el, zoom)   put the camera at an angle (degrees) and redraw
 *   harbour.limits()             drive the camera to its extremes and report where it ended up
 *   harbour.ferry()              where the ferry is and what it is doing
 *   harbour.ferryCheck()         sails a whole round trip and checks the hull never touches land
 *   harbour.treePoint()          where the tree is on the screen, for clicking it
 *   harbour.live()               snow, tree show, music and click state
 *   harbour.help()               this list
 */
export interface LiveHandles {
  readonly music: MusicBox;
  readonly treeClick: TreeClick;
  readonly hud: Hud;
}

export function createDevTools(renderer: HarbourRenderer, live: LiveHandles) {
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
      // The shores are curves, so the water share is measured down a vertical line of the screen at several x.
      const column = (x: number) => {
        const far = at(x, WORLD.waterY, ISLAND_SHORE.zAt(x)).y;
        const near = at(x, WORLD.waterY, KOWLOON_SHORE.zAt(x)).y;
        return { x, farShorePct: far, nearShorePct: near, waterSharePct: +(near - far).toFixed(1) };
      };
      const m = renderer.harbour.metrics;
      const parts = renderer.harbour.parts;
      const treePos = parts.tree.group.position;
      const clock = PLACES.clockTower;
      const ferry = parts.ferry.root.position;
      const find = (name: string) => m.buildings.find((b) => b.name === name)!;
      const ifc = find("Two IFC");
      const iccB = find("ICC");
      const tipX = treePos.x;
      const anchors = {
        "Kowloon tip (water's edge)": at(tipX, WORLD.waterY, KOWLOON_SHORE.zAt(tipX)),
        "tree base": at(treePos.x, 0, treePos.z),
        "tree top": at(treePos.x, m.treeHeight, treePos.z),
        "clock tower base": at(clock.x, 0, clock.z),
        "clock tower top": at(clock.x, m.clockTowerHeight, clock.z),
        "ferry": at(ferry.x, 0, ferry.z),
        "Island shore (left, Causeway Bay)": at(-110, WORLD.waterY, ISLAND_SHORE.zAt(-110)),
        "Island shore (centre, Wan Chai)": at(-20, WORLD.waterY, ISLAND_SHORE.zAt(-20)),
        "Island shore (right, Sheung Wan)": at(100, WORLD.waterY, ISLAND_SHORE.zAt(100)),
        "Kowloon shore (left, Hung Hom)": at(-100, WORLD.waterY, KOWLOON_SHORE.zAt(-100)),
        "Kowloon shore (right, West Kowloon)": at(75, WORLD.waterY, KOWLOON_SHORE.zAt(75)),
        "ICC base": at(iccB.x, 0, iccB.z),
        "ICC top": at(iccB.x, iccB.height, iccB.z),
        "Two IFC base": at(ifc.x, 0, ifc.z),
        "Two IFC top": at(ifc.x, ifc.height, ifc.z),
        "Victoria Peak summit": at(m.summit.x, m.summit.y, m.summit.z),
      };
      const rows = Object.entries(anchors).map(([name, p]) => ({ name, ...p, inFrame: inside(p, 1) }));
      const treeH = anchors["tree base"].y - anchors["tree top"].y;
      const ifcH = anchors["Two IFC base"].y - anchors["Two IFC top"].y;
      const iccX = anchors["ICC base"].x;
      const ifcX = anchors["Two IFC base"].x;
      const size = renderer.size;
      return {
        columns: [column(-100), column(0), column(100)],
        anchors: rows,
        bothShoresInFrame: rows.every((r) => r.inFrame),
        treeHeightPct: +treeH.toFixed(2),
        treeHeightPx: Math.round((treeH / 100) * size.height),
        twoIfcHeightPct: +ifcH.toFixed(1),
        treeVsTwoIfc: +(treeH / ifcH).toFixed(3),
        /** ICC and Two IFC should stand one above the other on the screen, so they read as a pair across the water. */
        iccVsTwoIfcScreenOffsetPct: +Math.abs(iccX - ifcX).toFixed(1),
        canvasPx: size,
      };
    },

    /**
     * Measures the two shorelines: z of each at several x, the width of the harbour between them, where it is
     * narrowest, and how much each shore bends. A straight channel has a constant width and constant slopes.
     */
    shores() {
      const xs = [-250, -200, -150, -100, -50, 0, 25, 50, 75, 100];
      const rows = xs.map((x) => {
        const far = ISLAND_SHORE.zAt(x);
        const near = KOWLOON_SHORE.zAt(x);
        return {
          x,
          islandZ: +far.toFixed(1),
          kowloonZ: +near.toFixed(1),
          width: +(near - far).toFixed(1),
          islandSlopeDeg: +((Math.atan(ISLAND_SHORE.slopeAt(x)) * 180) / Math.PI).toFixed(1),
          kowloonSlopeDeg: +((Math.atan(KOWLOON_SHORE.slopeAt(x)) * 180) / Math.PI).toFixed(1),
        };
      });
      const narrowest = rows.reduce((a, b) => (b.width < a.width ? b : a));
      const widths = rows.map((r) => r.width);
      const range = (k: "islandSlopeDeg" | "kowloonSlopeDeg"): number =>
        Math.max(...rows.map((r) => r[k])) - Math.min(...rows.map((r) => r[k]));
      const summary = {
        narrowest: { x: narrowest.x, width: narrowest.width },
        widthAtEnds: { east: rows[0]!.width, west: rows[rows.length - 1]!.width },
        endsOverNarrowest: +(Math.max(rows[0]!.width, rows[rows.length - 1]!.width) / narrowest.width).toFixed(2),
        widthRange: [Math.min(...widths), Math.max(...widths)],
        islandSlopeRangeDeg: +range("islandSlopeDeg").toFixed(1),
        kowloonSlopeRangeDeg: +range("kowloonSlopeDeg").toFixed(1),
      };
      console.table(rows);
      return { summary, rows };
    },

    /**
     * Every landmark with its world position and the map pixel it was placed at, so it can be checked against
     * the map. Heights are measured from the built geometry.
     */
    landmarks() {
      const geoKey: Record<string, keyof typeof LANDMARK_GEO> = {
        "Two IFC": "twoIfc",
        "One IFC": "oneIfc",
        "Observation Wheel": "observationWheel",
        "Bank of China Tower": "bankOfChina",
        "Central Plaza": "centralPlaza",
        "Convention and Exhibition Centre": "conventionCentre",
        "The Center": "theCenter",
        ICC: "icc",
        "Harbour City": "harbourCity",
        "Cultural Centre": "culturalCentre",
        "K11 MUSEA": "k11Musea",
        "The Peninsula": "peninsulaHotel",
        "Rosewood Hong Kong": "rosewood",
        "The Henderson": "henderson",
        "Cheung Kong Center II": "cheungKongCenterII",
        "The Peak Tower": "peakTower",
      };
      // Placed off its real spot on purpose: the scene's hills are compressed, so the tower keeps its real
      // longitude but stands on the slope behind Central instead of at its real distance inland.
      const notes: Record<string, string> = { "The Peak Tower": "real longitude; set nearer the shore because the hills are compressed" };
      const rows = renderer.harbour.metrics.buildings
        .filter((b) => b.kind === "landmark" || b.kind === "attraction")
        .map((b) => {
          const p = toMap(b.x, b.z);
          const key = geoKey[b.name];
          const real = key ? geoToMap(LANDMARK_GEO[key][0], LANDMARK_GEO[key][1]) : null;
          return {
            name: b.name,
            side: b.side,
            placedMap: `${Math.round(p.mx)},${Math.round(p.my)}`,
            realMap: real ? `${Math.round(real[0])},${Math.round(real[1])}` : "",
            offsetPx: real ? Math.round(Math.hypot(p.mx - real[0], p.my - real[1])) : 0,
            // The map is about 9.4 metres per pixel.
            offsetM: real ? Math.round(Math.hypot(p.mx - real[0], p.my - real[1]) * 9.4) : 0,
            realIsEstimate: key ? APPROXIMATE_GEO.has(key) : false,
            height: +b.height.toFixed(1),
            ...(notes[b.name] ? { note: notes[b.name] } : {}),
          };
        });
      console.table(rows);
      return rows;
    },

    /** Straight-down, north-up view at the scale of the traced map. Call with false to go back. */
    topDown(on = true) {
      renderer.setTopDown(on);
      renderer.invalidate();
      renderer.frame();
      return { topDown: renderer.isTopDown, mapPixelsPerScreenPixel: +renderer.topDownMapPixelsPerScreenPixel.toFixed(3) };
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
      const limits = rig.panLimits();
      out.panMinX = +limits.minX.toFixed(1);
      out.panMaxX = +limits.maxX.toFixed(1);
      out.panMinZ = +limits.minZ.toFixed(1);
      out.panMaxZ = +limits.maxZ.toFixed(1);
      controls.target.set(-500, -500, -500);
      controls.update();
      out.targetFarSideX = controls.target.x;
      out.targetFarSideY = controls.target.y;
      out.targetFarSideZ = controls.target.z;
      rig.setView(20, 35, 1);
      redraw();
      return out;
    },

    /** Where the ferry is now, and its timetable. */
    ferry() {
      const p = renderer.harbour.ferryPose;
      return {
        x: +p.x.toFixed(2),
        z: +p.z.toFixed(2),
        headingDeg: +((p.heading * 180) / Math.PI).toFixed(1),
        speed: +p.speed.toFixed(2),
        phase: p.phase,
        clearance: +Math.min(...hullFootprint(p, SIZES.ferryLength, renderer.harbour.parts.ferry.beam).map((q) => waterClearance(q.x, q.y))).toFixed(2),
        roundTripSeconds: renderer.harbour.ferryRoute.period,
        routeLength: +renderer.harbour.ferryRoute.length.toFixed(1),
      };
    },

    /**
     * Sails one whole round trip in steps of `step` seconds and checks, at every step, every point round the hull's
     * waterline (every unit or so) against both traced shores. The hull must stay on the water side of both, clear
     * of the quay. Also reports how long it is berthed at each pier, how far the route bows out of a straight line,
     * and the fastest it turns, so a sharp turn would show.
     */
    ferryCheck(step = 0.05, margin = 0.6) {
      const route = renderer.harbour.ferryRoute;
      const beam = renderer.harbour.parts.ferry.beam;
      // Everything built above the water near the route, seen from straight above: land, quays, buildings, the
      // Wheel's pavilion, landmark podiums. A hull point inside any of these triangles would be touching it.
      const parts = renderer.harbour.parts;
      const box = new THREE.Box2();
      for (let t = 0; t <= 1.0001; t += 0.01) box.expandByPoint(route.curve.getPoint(t));
      box.expandByScalar(SIZES.ferryLength);
      const cell = 4;
      const grid = new Map<string, number[]>();
      const tris: number[] = [];
      for (const mesh of [parts.skyline, parts.farShore, parts.promenade, parts.clockTower, parts.hills]) {
        const pos = mesh.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i += 3) {
          const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
          if (Math.max(...ys) < WORLD.waterY + 0.5) continue;
          const xs = [pos.getX(i), pos.getX(i + 1), pos.getX(i + 2)];
          const zs = [pos.getZ(i), pos.getZ(i + 1), pos.getZ(i + 2)];
          const area = (xs[1]! - xs[0]!) * (zs[2]! - zs[0]!) - (xs[2]! - xs[0]!) * (zs[1]! - zs[0]!);
          if (Math.abs(area) < 1e-6) continue;
          const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
          if (x1 < box.min.x || x0 > box.max.x || z1 < box.min.y || z0 > box.max.y) continue;
          const id = tris.length;
          tris.push(xs[0]!, zs[0]!, xs[1]!, zs[1]!, xs[2]!, zs[2]!);
          for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) {
            for (let gz = Math.floor(z0 / cell); gz <= Math.floor(z1 / cell); gz++) {
              const k = gx + "," + gz;
              const list = grid.get(k);
              if (list) list.push(id);
              else grid.set(k, [id]);
            }
          }
        }
      }
      const overStructure = (x: number, z: number): boolean => {
        for (const id of grid.get(Math.floor(x / cell) + "," + Math.floor(z / cell)) ?? []) {
          const [ax, az, bx, bz, cx, cz] = tris.slice(id, id + 6) as [number, number, number, number, number, number];
          const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
          const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
          const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
          const neg = d1 < 0 || d2 < 0 || d3 < 0;
          const pos = d1 > 0 || d2 > 0 || d3 > 0;
          if (!(neg && pos)) return true;
        }
        return false;
      };
      let overStructures = 0;
      let firstOver: { t: number; x: number; z: number } | null = null;
      let minClear = Infinity;
      let worst = { t: 0, x: 0, z: 0 };
      let samples = 0;
      let onLand = 0;
      const berthed: Record<string, number> = {};
      let maxTurn = 0;
      let prevHeading: number | null = null;
      let maxSpeedJump = 0;
      let prevSpeed = 0;
      for (let t = 0; t <= route.period + 1e-6; t += step) {
        const pose = route.poseAt(t);
        samples++;
        if (pose.direction === 0) berthed[pose.phase] = (berthed[pose.phase] ?? 0) + step;
        for (const q of hullFootprint(pose, SIZES.ferryLength, beam)) {
          const c = waterClearance(q.x, q.y);
          if (c < minClear) {
            minClear = c;
            worst = { t: +t.toFixed(2), x: +q.x.toFixed(1), z: +q.y.toFixed(1) };
          }
          if (c <= 0) onLand++;
        }
        // The same outline grown by `margin` all round, against everything built above the water.
        for (const q of hullFootprint(pose, SIZES.ferryLength + margin * 2, beam + margin * 2)) {
          if (overStructure(q.x, q.y)) {
            overStructures++;
            firstOver ??= { t: +t.toFixed(2), x: +q.x.toFixed(1), z: +q.y.toFixed(1) };
          }
        }
        if (prevHeading !== null) maxTurn = Math.max(maxTurn, (Math.abs(pose.heading - prevHeading) * 180) / Math.PI / step);
        prevHeading = pose.heading;
        maxSpeedJump = Math.max(maxSpeedJump, Math.abs(pose.speed - prevSpeed));
        prevSpeed = pose.speed;
      }
      // How far the route bows from the straight line between the berths.
      const a = route.curve.getPoint(0);
      const b = route.curve.getPoint(1);
      const chord = b.clone().sub(a);
      let bow = 0;
      for (let i = 0; i <= 100; i++) {
        const p = route.curve.getPoint(i / 100).sub(a);
        bow = Math.max(bow, Math.abs(p.x * chord.y - p.y * chord.x) / chord.length());
      }
      const end = route.poseAt(route.period);
      const start = route.poseAt(0);
      return {
        ok: onLand === 0 && minClear > 0 && overStructures === 0,
        samples,
        hullPointsOnLand: onLand,
        trianglesChecked: tris.length / 6,
        hullPointsOverStructures: overStructures,
        marginChecked: margin,
        firstOverStructure: firstOver,
        minClearance: +minClear.toFixed(2),
        closestAt: worst,
        berthedSeconds: Object.fromEntries(Object.entries(berthed).map(([k, v]) => [k, +v.toFixed(1)])),
        roundTripSeconds: route.period,
        backToStart: Math.hypot(end.x - start.x, end.z - start.z) < 1e-6,
        routeLength: +route.length.toFixed(1),
        straightLength: +chord.length().toFixed(1),
        bowFromStraight: +bow.toFixed(1),
        maxTurnDegPerSecond: +maxTurn.toFixed(1),
        maxSpeedChangePerStep: +maxSpeedJump.toFixed(3),
        crossingSeconds: FERRY.crossingSeconds,
      };
    },

    /**
     * How much of the harbour is on screen: a 24 by 16 grid of points across the frame is cast down onto the water
     * plane, and each counts as water if it lands between the two traced shores. Also says whether the orbit centre
     * is over the water and how high the camera is.
     */
    harbourInView() {
      const cam = renderer.activeCamera;
      cam.updateMatrixWorld();
      const ray = new THREE.Raycaster();
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WORLD.waterY);
      const hit = new THREE.Vector3();
      let water = 0;
      let total = 0;
      for (let i = 0; i < 24; i++) {
        for (let j = 0; j < 16; j++) {
          ray.setFromCamera(new THREE.Vector2(-1 + (2 * (i + 0.5)) / 24, -1 + (2 * (j + 0.5)) / 16), cam);
          total++;
          if (ray.ray.intersectPlane(plane, hit) && hit.z > ISLAND_SHORE.zAt(hit.x) && hit.z < KOWLOON_SHORE.zAt(hit.x)) water++;
        }
      }
      const t = renderer.rig.controls.target;
      return {
        waterOnScreenPct: +((water / total) * 100).toFixed(1),
        targetOverWater: t.z > ISLAND_SHORE.zAt(t.x) && t.z < KOWLOON_SHORE.zAt(t.x),
        cameraY: +cam.position.y.toFixed(1),
      };
    },

    /** Every boat with its route, the Star Ferry first. */
    boatList(): CheckedBoat[] {
      const h = renderer.harbour;
      return [
        { name: "Star Ferry", route: h.ferryRoute, length: SIZES.ferryLength, beam: h.parts.ferry.beam },
        ...h.parts.fleet.boats.map((b) => ({ name: b.name, route: b.route, length: b.length, beam: b.beam })),
      ];
    },

    /**
     * Sails every boat (the Star Ferry included) for one whole common period and checks that no hull touches land
     * or anything built, and that no two boats come closer than `minGap`.
     */
    boatCheck(step = 0.1, margin = 0.6, minGap = 2) {
      const parts = renderer.harbour.parts;
      const box = new THREE.Box2(new THREE.Vector2(-420, -200), new THREE.Vector2(420, 400));
      const index = new StructureIndex([parts.skyline, parts.farShore, parts.promenade, parts.clockTower, parts.hills], box);
      return { trianglesChecked: index.triangleCount, ...checkBoats(this.boatList(), index, step, margin, minGap) };
    },

    /** For tuning the timetables: the smallest gap between boat `name` shifted by each offset and every other boat. */
    boatOffsets(name: string, maxOffset: number, step = 1) {
      const boats = this.boatList();
      const target = boats.find((b) => b.name === name)!;
      const others = boats.filter((b) => b.name !== name);
      const rows: { offset: number; gap: number; worst: string }[] = [];
      for (let o = 0; o < maxOffset; o += step) {
        const shifted = { ...target, route: new ShiftedRoute(target.route, o) };
        let gap = Infinity;
        let worst = "";
        for (const b of others) {
          const c = closestApproach(shifted, b, 0.5);
          if (c.gap < gap) {
            gap = c.gap;
            worst = b.name;
          }
        }
        rows.push({ offset: o, gap: +gap.toFixed(2), worst });
      }
      return rows.sort((a, b) => b.gap - a.gap).slice(0, 8);
    },

    /**
     * For tuning a ship passing through: tries every crossing time in `travel` with every start offset, and
     * returns the timetables that keep it furthest from every other boat.
     */
    passTimetables(name: "cruise" | "cargo", travel: number[], step = 2) {
      const boats = this.boatList();
      const label = name === "cruise" ? "Cruise ship" : "Cargo ship";
      const others = boats.filter((b) => b.name !== label);
      const target = boats.find((b) => b.name === label)!;
      const rows: { travel: number; offset: number; gap: number; worst: string }[] = [];
      for (const t of travel) {
        for (let o = 0; o < BOATS.commonPeriod; o += step) {
          const route = new PassRoute(BOATS.routes[name].waypoints, BOATS.commonPeriod, t, o);
          let gap = Infinity;
          let worst = "";
          for (const b of others) {
            const c = closestApproach({ ...target, route }, b, 0.5);
            if (c.gap < gap) {
              gap = c.gap;
              worst = b.name;
            }
          }
          rows.push({ travel: t, offset: o, gap: +gap.toFixed(2), worst });
        }
      }
      return rows.sort((a, b) => b.gap - a.gap).slice(0, 10);
    },

    /** For tuning: for one crossing time, which start offsets keep the ship `need` clear of each other boat. */
    passConflicts(name: "cruise" | "cargo", travel: number, need = 3, step = 2) {
      const boats = this.boatList();
      const label = name === "cruise" ? "Cruise ship" : "Cargo ship";
      const target = boats.find((b) => b.name === label)!;
      const out: Record<string, string> = {};
      for (const b of boats.filter((x) => x.name !== label)) {
        let row = "";
        for (let o = 0; o < BOATS.commonPeriod; o += step) {
          const route = new PassRoute(BOATS.routes[name].waypoints, BOATS.commonPeriod, travel, o);
          row += closestApproach({ ...target, route }, b, 0.5).gap >= need ? "." : "X";
        }
        out[b.name] = row;
      }
      return out;
    },

    /** Counts of the things that make the scene live: boats, beams, outlines, shells, sparks, drones, bulbs. */
    richness() {
      const p = renderer.harbour.parts;
      return {
        boats: p.fleet.boats.length + 1,
        symphonyBeams: p.symphony.beamCount,
        symphonyOutlines: p.symphony.outlineCount,
        fireworkShells: p.fireworks.shells.length,
        fireworkParticles: p.fireworks.particleCount,
        fireworkShowSeconds: +p.fireworks.duration.toFixed(1),
        drones: p.drones.count,
        droneShapes: p.drones.shapes.map((s) => s.name),
        festiveBulbs: p.festive.count - p.marquee.ledCount - p.centerNeon.lightCount,
        centerNeonLights: p.centerNeon.lightCount,
        centerNeonLoopSeconds: p.centerNeon.loopSeconds,
        fireworkTowerFans: p.fireworks.fanCount,
        spectatorBoats: p.fleet.spectators.length,
        moonVisible: p.moon.visible,
        planes: p.aircraft.count,
        moonPathGlints: p.moon.pathGlints,
        cameraFlashes: p.fireworks.flashCount,
        marqueeLeds: p.marquee.ledCount,
        marqueeLoopSeconds: +p.marquee.loopSeconds.toFixed(1),
        festivePictures: renderer.harbour.festiveMotifs.length,
        festivePicturesByKind: renderer.harbour.festiveMotifs.reduce<Record<string, number>>((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {}),
        twinkleVertices: p.twinkle.mesh.geometry.getAttribute("position").count,
        movingVertices: p.dynamic.body.vertexCount + p.dynamic.glow.vertexCount + p.dynamic.water.vertexCount,
      };
    },

    /** Where gondola `index` of the Observation Wheel is, in the world and on the screen, so the turning can be measured. */
    wheelGondola(index = 0) {
      const w = renderer.harbour.parts.wheel.gondolaPosition(index);
      const cam = renderer.activeCamera;
      cam.updateMatrixWorld();
      const p = w.clone().project(cam);
      const rect = renderer.canvas.getBoundingClientRect();
      return { world: [+w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(2)], screen: [Math.round(rect.left + ((p.x + 1) / 2) * rect.width), Math.round(rect.top + ((1 - p.y) / 2) * rect.height)] };
    },

    /** The tree's middle on the screen, in client pixels. */
    treePoint() {
      const cam = renderer.activeCamera;
      cam.updateMatrixWorld();
      const t = renderer.harbour.parts.tree.group.position;
      const p = new THREE.Vector3(t.x, SIZES.treeHeight * 0.45, t.z).project(cam);
      const rect = renderer.canvas.getBoundingClientRect();
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    },

    /** The state of the four live features. */
    live() {
      const parts = renderer.harbour.parts;
      return {
        snowVisible: parts.snow.points.visible,
        snowFlakes: parts.snow.count,
        snowButton: live.hud.snow.element.textContent,
        treeShowOn: parts.treeShow.isOn,
        treeShowAnimating: parts.treeShow.isAnimating,
        treeClicks: live.treeClick.clicks,
        musicPlaying: live.music.isPlaying,
        audioContextCreated: live.music.hasAudioContext,
        musicButton: live.hud.music.element.textContent,
        cursor: renderer.canvas.style.cursor,
        updateMs: +renderer.lastUpdateMs.toFixed(3),
        symphonyOn: parts.symphony.isOn,
        symphonyVisible: parts.symphony.mesh.visible,
        symphonyButton: live.hud.symphony.element.textContent,
        fireworksRunning: parts.fireworks.isRunning,
        fireworksVisible: parts.fireworks.points.visible,
        fireworksShowTime: +parts.fireworks.showTime.toFixed(1),
        fireworksButton: live.hud.fireworks.element.textContent,
        dronesFlying: parts.drones.isAnimating,
        droneShape: parts.drones.shapeName,
        droneVisible: parts.drones.points.visible,
        marqueeTwoIfc: parts.marquee.messageAt(0, renderer.harbour.ambientClock),
        marqueeIcc: parts.marquee.messageAt(1, renderer.harbour.ambientClock),
        sleighInSky: parts.sleigh.poseAt(renderer.harbour.ambientClock) !== null,
        planesInSky: parts.aircraft.inSky(renderer.harbour.sceneClock),
        moonOn: parts.moon.isOn,
        moonVisible: parts.moon.visible,
        moonButton: live.hud.moon.element.textContent,
        boatClock: +renderer.harbour.boatTime.toFixed(1),
      };
    },

    help() {
      console.info(
        [
          "harbour.proportions()       tree vs buildings checks",
          "harbour.stats()             draw calls and triangles",
          "harbour.framing()          both shores in frame? water share, tree and Two IFC on screen",
          "harbour.shores()           width of the harbour along its length, from the traced shores",
          "harbour.landmarks()        landmarks: world position, map pixel, height",
          "harbour.topDown(on)        straight-down north-up view at the map scale",
          "harbour.view(az, el, zoom)  set camera angle (degrees)",
          "harbour.limits()            check the camera limits",
          "harbour.ferry()             the ferry now",
          "harbour.ferryCheck()        a whole round trip, hull against land",
          "harbour.treePoint()         the tree on the screen",
          "harbour.live()              snow, tree show, music, clicks",
        ].join("\n"),
      );
    },
  };
}
