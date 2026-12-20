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
import { routeTwinklingWindows } from "./facade";
import { buildTwinkle, TwinkleBatch, type Twinkle } from "./twinkle";
import { DynamicLayer, type DynamicLayers } from "./dynamic-layer";
import { Fleet } from "./boats";
import { Sleigh, Tram, Wheel } from "./movers";
import { DroneShow } from "./drone-show";
import { buildFestiveLights, FestiveBatch, type FestiveLights } from "./festive-lights";
import { Marquee } from "./marquee";
import { CenterNeon } from "./center-neon";
import { Moon } from "./moon";
import { Aircraft } from "./aircraft";
import { twoIfcHalfWidthAt } from "./landmarks";
import { ISLAND_SHORE } from "./shore";
import { centralDisplay, islandStrings, kowloonStrings } from "./decorations";
import { Symphony } from "./symphony";
import { Fireworks, type FireworkEvent } from "./fireworks";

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
  /** Lights that change by themselves: windows, strings, hill lights, street-lamp glows. One draw call. */
  readonly twinkle: Twinkle;
  /** Christmas bulbs on the waterfront buildings: rooflines, corners and pictures in lights. One draw call, points. */
  readonly festive: FestiveLights;
  /** Scrolling light text round Two IFC and ICC, drawn in the festive layer. */
  readonly marquee: Marquee;
  readonly centerNeon: CenterNeon;
  readonly moon: Moon;
  readonly aircraft: Aircraft;
  /** Everything small that moves (boats, the Wheel, the sleigh, the tram), in three shared meshes. */
  readonly dynamic: DynamicLayers;
  readonly fleet: Fleet;
  readonly wheel: Wheel;
  readonly sleigh: Sleigh;
  /** The drone show, flown while the tree light show is on. One draw call, shown only while it flies. */
  readonly drones: DroneShow;
  readonly tram: Tram;
  readonly symphony: Symphony;
  readonly fireworks: Fireworks;
}

export class HarbourScene {
  readonly scene = new THREE.Scene();
  readonly parts: HarbourParts;
  readonly metrics: SceneMetrics;
  readonly ferryRoute = new FerryRoute();
  /** The pictures in lights on the waterfront buildings, one entry each (dev tools). */
  festiveMotifs: readonly string[] = [];
  /** Seconds of animation so far. It only advances while the page is drawing, so nothing jumps after a hidden tab. */
  private time = 0;
  private ferryTime: number;
  private lastPose: FerryPose;
  private readonly disposables: { dispose(): void }[] = [];
  /** Twinkling windows and strings, and the sleigh, keep still while this is off (reduced motion). */
  private ambientMotion = true;
  private ambientTime = 0;
  /** Firework launches and bursts since the last `takeFireworkEvents`, for the sound. */
  private fireworkEvents: FireworkEvent[] = [];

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
    const twinkleBatch = new TwinkleBatch();
    const festiveBatch = new FestiveBatch();

    const farShore = buildFarShore(glow, rng);
    const hills = buildHills(glow, twinkleBatch);
    // While the city is built, a few windows go to the twinkle layer instead of the still glow.
    routeTwinklingWindows(twinkleBatch);
    const skyline: Skyline = buildSkyline(glow, rng, hills.islandGroundAt, twinkleBatch, festiveBatch);
    routeTwinklingWindows(null);
    this.festiveMotifs = skyline.festiveMotifs;
    const marquee = new Marquee(festiveBatch, skyline.marquees);
    const centerNeon = new CenterNeon(festiveBatch, skyline.neons);
    const promenade: Promenade = buildPromenade(glow);
    // Christmas strings along both waterfronts, and the light display beside the Wheel.
    kowloonStrings(twinkleBatch, promenade.lamps);
    islandStrings(twinkleBatch);
    centralDisplay(skyline.body, glow, twinkleBatch);

    const tree = buildChristmasTree(treeMaterial, treeLightMaterial, starMaterial);
    const ferry = buildFerry(lit, glowMaterial, additive);
    const snow = buildSnow();
    const treeShow = new TreeShow(tree);

    const dynamic: DynamicLayers = {
      body: new DynamicLayer("moving-bodies", lit, true),
      glow: new DynamicLayer("moving-lights", glowMaterial, false),
      water: new DynamicLayer("moving-water-light", additive, false),
    };
    dynamic.water.mesh.renderOrder = 2;
    const fleet = new Fleet(dynamic);
    // The moon low in the eastern sky, and its light on the water, placed again whenever the camera moves.
    const moonAndPath = new Moon(dynamic.water);
    const aircraft = new Aircraft(dynamic);
    const wheel = new Wheel(dynamic);
    const sleigh = new Sleigh(dynamic);
    const drones = new DroneShow();
    const tram = new Tram(dynamic, skyline.tramTrack);
    const symphony = new Symphony(skyline.show);
    // Two IFC and two Wan Chai rooftops near Central Plaza join the fireworks.
    const twoIfcRecord = skyline.records.find((r) => r.name === "Two IFC")!;
    const plaza = skyline.records.find((r) => r.name === "Central Plaza")!;
    const rooftops = [-1, 1].flatMap((side) => {
      const near = skyline.records
        .filter((r) => r.side === "island" && (r.kind === "tower" || r.kind === "high") && side * (r.x - plaza.x) > 7)
        .filter((r) => Math.hypot(r.x - plaza.x, r.z - plaza.z) < 30 && r.height < plaza.height - 8)
        .sort((a, c) => c.height - a.height);
      return near.length ? [new THREE.Vector3(near[0]!.x, near[0]!.height, near[0]!.z)] : [];
    });
    const fireworks = new Fireworks({
      twoIfc: { x: twoIfcRecord.x, z: twoIfcRecord.z, heading: ISLAND_SHORE.headingAt(twoIfcRecord.x), halfWidthAt: twoIfcHalfWidthAt },
      rooftops,
      spectators: fleet.spectators,
    });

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
    const twinkle = buildTwinkle(twinkleBatch);
    this.disposables.push(twinkle.mesh.geometry, twinkle.material);
    const festive = buildFestiveLights(festiveBatch);
    marquee.attach(festive.points.geometry.getAttribute("color") as THREE.BufferAttribute);
    centerNeon.attach(festive.points.geometry.getAttribute("color") as THREE.BufferAttribute);
    this.disposables.push(festive.points.geometry, festive.material);
    for (const layer of [dynamic.body, dynamic.glow, dynamic.water]) {
      layer.finish();
      this.disposables.push(layer.mesh.geometry);
    }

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
      twinkle.mesh,
      festive.points,
      dynamic.body.mesh,
      dynamic.glow.mesh,
      dynamic.water.mesh,
      symphony.mesh,
      fireworks.points,
      drones.points,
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
      symphony,
      fireworks,
      drones,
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
      twinkle,
      festive,
      marquee,
      centerNeon,
      moon: moonAndPath,
      aircraft,
      dynamic,
      fleet,
      wheel,
      sleigh,
      drones,
      tram,
      symphony,
      fireworks,
    };

    // The ferry starts part-way through its timetable, so the first view shows it out on the water.
    this.ferryTime = FERRY.startShare * this.ferryRoute.period;
    this.lastPose = this.ferryRoute.poseAt(this.ferryTime);
    ferry.setPose(this.lastPose.x, this.lastPose.z, this.lastPose.heading, this.lastPose.speed, this.lastPose.direction, 0);
    // The other boats run on the same clock as the Star Ferry: their timetables were checked against it.
    fleet.update(this.ferryTime);
    this.updateLayers();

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
    this.parts.fleet.update(seconds);
    this.updateLayers();
  }

  /**
   * For people who ask for reduced motion: the windows and strings stop changing and the sleigh stays away. The
   * boats, the Wheel and anything the user turns on still move.
   */
  /** The map view has no sky, so no moon and no moonlight on the water. */
  setMoonVisible(on: boolean): void {
    this.parts.moon.setMapView(!on);
  }

  /** The moon button. */
  setMoonOn(on: boolean): void {
    this.parts.moon.setOn(on);
  }

  setAmbientMotion(on: boolean): void {
    this.ambientMotion = on;
    this.parts.sleigh.setEnabled(on);
    this.parts.aircraft.setEnabled(on);
  }

  /** The firework launches and bursts that happened since the last call. */
  takeFireworkEvents(): FireworkEvent[] {
    const out = this.fireworkEvents;
    this.fireworkEvents = [];
    return out;
  }

  /** Seconds on the clock the twinkling lights and the sleigh run on. */
  get ambientClock(): number {
    return this.ambientTime;
  }

  /** Seconds since the scene started: the Wheel, the sleigh and the planes run on it. */
  get sceneClock(): number {
    return this.time;
  }

  /** Seconds on the boats' shared clock. */
  get boatTime(): number {
    return this.ferryTime;
  }

  private updateLayers(): void {
    const d = this.parts.dynamic;
    d.body.update();
    d.glow.update();
    d.water.update();
  }

  /**
   * Moves everything that moves by `dt` seconds: the snow, the boats, the Wheel, the tram, the sleigh, the
   * twinkling lights, and the light shows and fireworks when they are on. Returns true when the frame must be
   * drawn, which is always: the Wheel always turns and the tram always runs.
   */
  update(dt: number, camera: THREE.Camera, pixelRatio: number, zoom: number, animateBoats = true): boolean {
    this.time += dt;
    const p = this.parts;
    if (p.snow.points.visible) p.snow.update(this.time, pixelRatio, zoom);
    if (animateBoats) {
      this.ferryTime += dt;
      this.lastPose = this.ferryRoute.poseAt(this.ferryTime);
      const f = this.lastPose;
      p.ferry.setPose(f.x, f.z, f.heading, f.speed, f.direction, this.time);
      p.fleet.update(this.ferryTime);
    }
    if (this.ambientMotion) this.ambientTime += dt;
    p.twinkle.update(this.ambientTime);
    p.festive.update(this.ambientTime);
    p.marquee.update(this.ambientTime);
    p.centerNeon.update(this.ambientTime);
    p.wheel.update(this.time);
    p.sleigh.update(this.time);
    p.aircraft.update(this.time, camera);
    p.tram.update(this.time);
    if (p.fireworks.isAnimating) this.fireworkEvents.push(...p.fireworks.update(dt, camera, pixelRatio, zoom));
    if (p.symphony.isAnimating) p.symphony.update(dt);
    // The drones fly while the tree's light show is on.
    p.drones.set(p.treeShow.isOn);
    if (p.drones.isAnimating) p.drones.update(dt, this.time, camera);
    p.moon.update(camera as THREE.OrthographicCamera);
    this.updateLayers();
    if (p.treeShow.isAnimating) p.treeShow.update(dt, camera, pixelRatio, zoom);
    return true;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
