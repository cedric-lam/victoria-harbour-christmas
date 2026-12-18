import * as THREE from "three";
import { COLORS, HAZE, LIGHTS, SIZES } from "./config";
import { PLACES } from "./shore";
import { buildFerry, type Ferry } from "./ferry";
import { FerryRoute, type FerryPose } from "./ferry-route";
import { FERRY } from "./config";
import { buildSnow, type Snow } from "./snow";
import { TreeShow } from "./tree-show";
import { VertexBatch } from "./geometry";
import { buildHills } from "./hills";
import { buildPromenade, type Promenade } from "./promenade";
import type { SceneMetrics } from "./proportions";
import { Rng } from "./rng";
import { buildFarShore, buildSkyline, type Skyline } from "./skyline";
import { buildChristmasTree, measureTreeHeight, type ChristmasTree } from "./tree";
import { buildWaterGeometry, buildWaterLight } from "./water";

/**
 * Everything in the scene, built once and kept as named parts. Session 2 reaches in through
 * `parts` (move `ferry.root`, recolour `tree.lights`, react to clicks on `tree.group`) without
 * having to change how the scene is built.
 */
export interface HarbourParts {
  readonly water: THREE.Mesh;
  readonly waterLight: THREE.Mesh;
  readonly farShore: THREE.Mesh;
  readonly skyline: THREE.Mesh;
  readonly hills: THREE.Mesh;
  readonly promenade: THREE.Mesh;
  readonly clockTower: THREE.Mesh;
  /** All static glowing things: lit windows, lamp bulbs, clock faces, hill lights, far shore lamps. */
  readonly glow: THREE.Mesh;
  readonly tree: ChristmasTree;
  readonly ferry: Ferry;
  /** Falling snow, one draw call. Hide it to turn the snow off. */
  readonly snow: Snow;
  readonly treeShow: TreeShow;
}

export class HarbourScene {
  readonly scene = new THREE.Scene();
  readonly parts: HarbourParts;
  readonly metrics: SceneMetrics;
  readonly ferryRoute = new FerryRoute();
  /** Seconds of animation so far. It only advances while the page is drawing, so nothing jumps after a hidden tab. */
  private time = 0;
  private ferryTime: number;
  private lastPose: FerryPose;
  private readonly disposables: { dispose(): void }[] = [];

  constructor() {
    const scene = this.scene;
    scene.fog = new THREE.Fog(COLORS.fog, LIGHTS.fogNear, LIGHTS.fogFar);

    // --- Materials: five in total, shared by everything. ---
    const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
    const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const additive = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      // Additive light does not depend on draw order, so one pass is enough. Without this,
      // a transparent double-sided material is drawn twice.
      forceSinglePass: true,
      // Fog would add its own colour to the glow. The streaks are all inside the harbour, so skip it.
      fog: false,
    });
    // The clock tower is floodlit, so it carries a warm glow of its own. Without it the blue night
    // lights would turn its cream walls grey.
    const floodlit = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x6e6240 });
    const water = new THREE.MeshPhongMaterial({
      vertexColors: true,
      specular: 0x2a3f6a,
      shininess: 40,
    });
    // The tree is self-lit green, so its shape reads against the dark plaza: the scene lights alone would leave it black.
    const treeMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x14602a });
    const treeLightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starMaterial = new THREE.MeshBasicMaterial({ color: COLORS.treeStar });
    this.disposables.push(lit, floodlit, treeMaterial, glowMaterial, additive, water, treeLightMaterial, starMaterial);

    // --- Lighting: a dim night. Cool moonlight from behind the skyline, a hint of fill from the camera side. ---
    const hemi = new THREE.HemisphereLight(LIGHTS.hemiSky, LIGHTS.hemiGround, LIGHTS.hemiIntensity);
    const moon = new THREE.DirectionalLight(LIGHTS.moonColor, LIGHTS.moonIntensity);
    moon.position.set(...LIGHTS.moonPosition);
    const fill = new THREE.DirectionalLight(LIGHTS.fillColor, LIGHTS.fillIntensity);
    fill.position.set(...LIGHTS.fillPosition);
    scene.add(hemi, moon, fill);

    // --- Build the parts. ---
    const rng = new Rng(1224);
    const glow = new VertexBatch();

    const farShore = buildFarShore(glow, rng);
    const hills = buildHills(glow);
    const skyline: Skyline = buildSkyline(glow, rng, hills.islandGroundAt);
    const promenade: Promenade = buildPromenade(glow);

    const tree = buildChristmasTree(treeMaterial, treeLightMaterial, starMaterial);
    const ferry = buildFerry(lit, glowMaterial, additive);
    const snow = buildSnow();
    const treeShow = new TreeShow(tree);

    const treeColors = [0xe83a3a, 0xffc94a, 0x3fd36a, 0xfff0d0, 0xffc94a];
    const waterLight = buildWaterLight({
      windows: skyline.windowLights,
      farShoreLights: farShore.lights,
      lamps: promenade.lamps,
      treeX: PLACES.tree.x,
      treeZ: PLACES.tree.z,
      treeColors,
      clockX: PLACES.clockTower.x,
      clockZ: PLACES.clockTower.z,
      hazeZ: hills.farthestZ - HAZE.behindHills,
    });

    const make = (geometry: THREE.BufferGeometry, material: THREE.Material, name: string): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      this.disposables.push(geometry);
      return mesh;
    };

    const waterMesh = make(buildWaterGeometry(), water, "water");
    const waterLightMesh = make(waterLight.build(), additive, "water-light");
    waterLightMesh.renderOrder = 2;
    const farShoreMesh = make(farShore.ground.build(), lit, "far-shore");
    const skylineMesh = make(skyline.body.build(), lit, "skyline");
    const hillsMesh = make(hills.geometry, lit, "hills");
    const promenadeMesh = make(promenade.body.build(), lit, "promenade");
    const clockMesh = make(promenade.clockTower.build(), floodlit, "clock-tower");
    const glowMesh = make(glow.build(), glowMaterial, "glow");

    scene.add(
      waterMesh,
      waterLightMesh,
      farShoreMesh,
      skylineMesh,
      hillsMesh,
      promenadeMesh,
      clockMesh,
      glowMesh,
      tree.group,
      ferry.root,
      snow.points,
    );
    this.disposables.push(
      tree.body.geometry,
      tree.star.geometry,
      tree.lights.geometry,
      ferry.reflection.geometry,
      ferry.wake.geometry,
      snow.points.geometry,
      snow.points.material as THREE.Material,
      treeShow,
    );

    scene.updateMatrixWorld(true);

    this.parts = {
      water: waterMesh,
      waterLight: waterLightMesh,
      farShore: farShoreMesh,
      skyline: skylineMesh,
      hills: hillsMesh,
      promenade: promenadeMesh,
      clockTower: clockMesh,
      glow: glowMesh,
      tree,
      ferry,
      snow,
      treeShow,
    };

    // The ferry starts part-way through its timetable, so the first view shows it out on the water.
    this.ferryTime = FERRY.startShare * this.ferryRoute.period;
    this.lastPose = this.ferryRoute.poseAt(this.ferryTime);
    ferry.setPose(this.lastPose.x, this.lastPose.z, this.lastPose.heading, this.lastPose.speed, this.lastPose.direction, 0);

    this.metrics = {
      treeHeight: measureTreeHeight(tree),
      clockTowerHeight: promenade.clockTowerHeight,
      lampHeight: promenade.lamps[0]?.height ?? SIZES.lampHeight,
      ferryHeight: ferry.height,
      hillPeakHeight: hills.peakHeight,
      summit: hills.summit,
      buildings: skyline.records,
    };
  }

  /** Where the ferry is now. */
  get ferryPose(): FerryPose {
    return this.lastPose;
  }

  /** Puts the ferry at a given time of its timetable, in seconds. Used by the dev tools. */
  setFerryTime(seconds: number): void {
    this.ferryTime = seconds;
    this.lastPose = this.ferryRoute.poseAt(seconds);
    const p = this.lastPose;
    this.parts.ferry.setPose(p.x, p.z, p.heading, p.speed, p.direction, this.time);
  }

  /**
   * Moves everything that moves by `dt` seconds: the snow, the ferry and the tree show. Returns true when the
   * frame must be drawn: the ferry always is on its timetable, and so is the snow when it is on.
   */
  update(dt: number, camera: THREE.Camera, pixelRatio: number, zoom: number, animateFerry = true): boolean {
    this.time += dt;
    const { snow, treeShow, ferry } = this.parts;
    if (snow.points.visible) snow.update(this.time, pixelRatio, zoom);
    let moving = snow.points.visible;
    if (animateFerry) {
      this.ferryTime += dt;
      this.lastPose = this.ferryRoute.poseAt(this.ferryTime);
      const p = this.lastPose;
      ferry.setPose(p.x, p.z, p.heading, p.speed, p.direction, this.time);
      moving = true;
    }
    if (treeShow.isAnimating) {
      treeShow.update(dt, camera, pixelRatio, zoom);
      moving = true;
    }
    return moving;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
