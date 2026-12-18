import * as THREE from "three";
import { COLORS, HAZE, LIGHTS, SIZES } from "./config";
import { PLACES } from "./shore";
import { buildFerry, type Ferry } from "./ferry";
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
}

export class HarbourScene {
  readonly scene = new THREE.Scene();
  readonly parts: HarbourParts;
  readonly metrics: SceneMetrics;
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
    );
    this.disposables.push(
      tree.body.geometry,
      tree.star.geometry,
      tree.lights.geometry,
      ferry.reflection.geometry,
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
    };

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

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
