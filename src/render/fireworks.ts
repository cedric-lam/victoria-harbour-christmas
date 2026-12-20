import * as THREE from "three";
import { CAMERA, CAMERA_FLASHES, FIREWORKS, TOWER_FIREWORKS, WORLD } from "./config";
import { harbourMidZ } from "./shore";
import { Rng } from "./rng";

/**
 * Fireworks over the middle of the harbour: a show of about 28 seconds, volleys of two to four shells and a
 * three-wave finale right across the harbour. Shells rise from barges on the water with
 * a short trail, burst into peonies, rings, palms and gold willows, and their sparks fall and fade. Every spark
 * is mirrored on the water below it. It is one `THREE.Points` mesh and one draw call: every particle's path is
 * worked out in the vertex shader from the show's clock, so a frame sets one uniform.
 *
 * Two IFC joins in (review 5): fans of streaks from its crown and from both sides at ten heights, longer lower
 * down, so they draw a Christmas tree round the tower, and two Wan Chai towers near Central Plaza fire small gold
 * fans from their roofs. Review 6: tiny camera flashes pop from the spectator boats at anchor, each boat on its
 * own random timetable. They are all more points in the same mesh, shown only while the show runs.
 *
 * The show lists its launches and bursts as events, so the music box can play a soft thump and crackle for each
 * one while the music is on.
 */

export type ShellKind = "peony" | "ring" | "palm" | "willow" | "fan" | "camera";

export interface Shell {
  readonly launch: number;
  readonly rise: number;
  readonly height: number;
  readonly x: number;
  readonly z: number;
  readonly kind: ShellKind;
  readonly color: number;
  /** Fans start on a building, this high; shells start on the water. */
  readonly y?: number;
}

/** One streak of a fan: its direction (unit), speed and life. */
interface Streak {
  readonly dir: THREE.Vector3;
  readonly speed: number;
  readonly life: number;
  readonly color: number;
}

/** A fan fired from a building: streaks that leave one point together. */
interface Fan {
  readonly shell: Shell;
  readonly streaks: readonly Streak[];
  readonly flash: number;
  /** Only the crown and rooftop fans make a sound, so a salvo is not a clatter. */
  readonly sound: boolean;
}

/** Where the buildings and boats that join the show are. */
export interface FireworkAnchors {
  /** Two IFC's foot, and the half-width of its plan at a height. */
  readonly twoIfc: { readonly x: number; readonly z: number; readonly heading: number; readonly halfWidthAt: (y: number) => number };
  /** Rooftops in Wan Chai that fire small fans. */
  readonly rooftops: readonly THREE.Vector3[];
  /** Spectator boats at anchor, where the camera flashes go off: position, length and heading. */
  readonly spectators?: readonly { readonly x: number; readonly z: number; readonly length: number; readonly heading: number }[];
}

const KIND_CODE: Record<ShellKind, number> = { peony: 0, ring: 1, palm: 2, willow: 3, fan: 4, camera: 5 };

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uWaterY;
  uniform vec2 uToCamera;   // horizontal unit vector towards the camera
  uniform float uCot;       // 1 / tan(elevation)
  attribute vec4 aShell;    // launch time, rise time, burst height, kind
  attribute vec3 aOrigin;   // where it was launched, on the water
  attribute vec3 aDir;      // spark direction (unit), or (trail index, 0, 0)
  attribute vec4 aSpark;    // speed, life, size, role (0 shell or trail, 1 spark, 2 flash)
  attribute vec3 color;
  attribute float aMirror;
  attribute float aSeed;
  attribute float aLag;     // sparks: how far behind the spark this point of its tail is, in seconds
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float t = uTime - aShell.x;
    float rise = aShell.y;
    float h = aShell.z;
    float kind = aShell.w;
    float role = aSpark.w;
    vec3 burst = aOrigin + vec3(0.0, h, 0.0);
    vec3 p = burst;
    float alpha = 0.0;
    float size = aSpark.z;
    if (role < 0.5) {
      // The rising shell and its trail, each trail point a little behind the one before.
      float lag = aDir.x * 0.045;
      float tt = t - lag;
      if (tt > 0.0 && t < rise) {
        float f = tt / rise;
        p = aOrigin + vec3(0.0, h * (1.0 - (1.0 - f) * (1.0 - f)), 0.0);
        alpha = (1.0 - aDir.x / 9.0) * 0.9;
      }
    } else if (role < 1.5) {
      float dt = t - rise - aLag;
      float life = aSpark.y;
      if (dt > 0.0 && dt < life) {
        float speed = aSpark.x;
        // Willows hang in the air and fall slowly; the others open fast and fall faster. Fans are streaks
        // thrown from a building, which arc over and droop.
        bool willow = kind > 2.5 && kind < 3.5;
        bool fan = kind > 3.5;
        float drag = fan ? 1.5 : willow ? 1.2 : 2.4;
        float g = fan ? 4.0 : willow ? 2.6 : 4.2;
        float open = (1.0 - exp(-drag * dt)) / drag;
        p = burst + aDir * speed * open + vec3(0.0, -0.5 * g * dt * dt, 0.0);
        float fade = 1.0 - dt / life;
        // A gentle glitter on the gold willows only, slow enough not to flicker.
        float glitter = willow ? 0.8 + 0.2 * sin(dt * 9.0 + aSeed * 40.0) : 1.0;
        // A fan's streak has a long tail, so it draws a line of light; a burst's sparks only a short one.
        float tail = fan ? 1.0 - aLag * 1.7 : 1.0 - aLag * 4.5;
        alpha = pow(fade, fan ? 1.0 : 1.4) * glitter * tail;
        size *= (0.7 + 0.3 * fade) * (fan ? 1.0 - aLag * 1.1 : 1.0 - aLag * 3.0);
      }
    } else if (kind > 4.5) {
      // A camera flash on a spectator boat: a tiny white pop, gone in about a tenth of a second.
      float dt = t;
      if (dt > 0.0 && dt < ${CAMERA_FLASHES.seconds.toFixed(3)}) {
        float f = dt / ${CAMERA_FLASHES.seconds.toFixed(3)};
        alpha = (1.0 - f) * (1.0 - f);
      }
    } else {
      // A soft bloom at the moment of the burst, quickly gone.
      float dt = t - rise;
      if (dt > 0.0 && dt < 0.45) {
        float f = dt / 0.45;
        alpha = (1.0 - f) * (1.0 - f) * 0.5;
        size *= 0.6 + 0.4 * f;
      }
    }
    if (aMirror > 0.5) {
      // The reflection, on the water below the burst towards the camera. A true mirror image of a shell this high
      // would land on the far side of the harbour, so it is drawn compressed, as a glimmer on the water in front of
      // the barges, smeared into a streak towards the viewer.
      float above = max(0.0, p.y - uWaterY);
      float streak = aSeed * 7.0;
      p = vec3(p.x, uWaterY + 0.06, p.z) + vec3(uToCamera.x, 0.0, uToCamera.y) * (above * uCot * 0.2 + streak);
      alpha *= 0.32;
      size *= 1.25;
    }
    vColor = color;
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = alpha > 0.0 ? size * uScale : 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uLevel;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d) * vAlpha * uLevel;
    if (a <= 0.004) discard;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

/** The programme: when each shell goes up, from where, how high, what kind and what colour. Built the same every time. */
function programme(): Shell[] {
  const F = FIREWORKS;
  const rng = new Rng(2025);
  const shells: Shell[] = [];
  const colors = F.colors;
  const kinds: ShellKind[] = ["peony", "ring", "palm", "willow"];
  const add = (launch: number, kind: ShellKind, color: number, x = rng.range(F.spanX[0], F.spanX[1])): void => {
    const z = harbourMidZ(x) + rng.range(-6, 6);
    shells.push({ launch, rise: rng.range(2.0, 2.6), height: rng.range(F.height[0], F.height[1]), x, z, kind, color });
  };
  // The main show: volleys of two to four shells, each from its own barge along the harbour, mixed in kind and
  // colour, a little apart in time so they open one after another.
  const span = F.spanX[1] - F.spanX[0];
  let t = 0.3;
  let v = 0;
  while (t < F.mainSeconds) {
    const size = Math.round(rng.range(F.volleySize[0], F.volleySize[1] + 0.99) - 0.49);
    const lane = rng.range(0, 1);
    for (let k = 0; k < size; k++) {
      // Spread the volley across the harbour, so its shells do not burst on top of each other.
      const x = F.spanX[0] + ((((lane + k / size) % 1) + rng.range(-0.04, 0.04) + 1) % 1) * span;
      add(t + k * rng.range(0.12, 0.3), kinds[(v + k) % 4]!, colors[(v * 2 + k) % colors.length]!, x);
    }
    v++;
    t += rng.range(F.volleyGap[0], F.volleyGap[1]);
  }
  // The finale: waves right across the harbour, the last a curtain of gold willows with white peonies over it.
  const start = Math.max(t, F.mainSeconds) + 0.3;
  const n = F.finaleShellsPerWave;
  for (let w = 0; w < F.finaleWaves; w++) {
    const last = w === F.finaleWaves - 1;
    for (let k = 0; k < n; k++) {
      const x = F.spanX[0] + (span * (k + 0.5)) / n + rng.range(-3, 3);
      const kind: ShellKind = last ? (k % 2 === 0 ? "willow" : "peony") : k % 3 === 0 ? "ring" : k % 3 === 1 ? "peony" : "palm";
      const color = last ? (k % 2 === 0 ? 0xffc860 : 0xfff2d8) : colors[(k + w * 2) % colors.length]!;
      // Each wave sweeps across, from the middle out on the last one.
      const order = last ? Math.abs(k - (n - 1) / 2) : k;
      add(start + w * F.finaleWaveGap + order * 0.07, kind, color, x);
    }
  }
  return shells;
}

/** The fans from the buildings: Two IFC's tree of light, and the Wan Chai rooftops. */
function towerFans(anchors: FireworkAnchors | undefined, finaleStart: number): Fan[] {
  if (!anchors) return [];
  const T = TOWER_FIREWORKS;
  const fans: Fan[] = [];
  const { x, z, heading, halfWidthAt } = anchors.twoIfc;
  // The tower's own left-to-right direction: its sides are this way from its middle.
  const across = { x: Math.cos(heading), z: -Math.sin(heading) };
  const shell = (launch: number, px: number, py: number, pz: number, color: number): Shell => ({ launch, rise: 0, height: 0, x: px, y: py, z: pz, kind: "fan", color });
  // Directions in the plane of the tower's face, tipped a little towards the camera so the fans read.
  const dir = (dx: number, dy: number, dz = 0.12): THREE.Vector3 => new THREE.Vector3(dx, dy, dz).normalize();
  // The last salvos go with the finale's waves, whenever those fall.
  const times = T.twoIfcAt.map((t, i, all) => (i >= all.length - 2 ? finaleStart + (i - (all.length - 2)) * 2 * FIREWORKS.finaleWaveGap : t));
  for (const t0 of times) {
    // The crown: a fan of red and gold opening upwards.
    const C = T.crown;
    fans.push({
      shell: shell(t0, x, C.y, z, C.colors[0]!),
      flash: 34,
      sound: true,
      streaks: Array.from({ length: C.streaks }, (_, i) => {
        const a = ((-C.spread + (2 * C.spread * i) / (C.streaks - 1)) * Math.PI) / 180;
        return { dir: dir(Math.sin(a), Math.cos(a)), speed: C.speed, life: C.life, color: C.colors[i % C.colors.length]! };
      }),
    });
    // The sides, from the top down: short streaks high up, long ones low down.
    T.sideLevels.forEach((y, level) => {
      const share = level / (T.sideLevels.length - 1);
      const speed = T.sideSpeed[0] + (T.sideSpeed[1] - T.sideSpeed[0]) * share;
      for (const side of [-1, 1]) {
        fans.push({
          shell: shell(t0 + level * T.cascade, x + across.x * side * (halfWidthAt(y) + 0.3), y, z + across.z * side * (halfWidthAt(y) + 0.3), T.sideColors[0]!),
          flash: 12,
          sound: false,
          streaks: T.sideAngles.map((deg, k) => {
            const a = (deg * Math.PI) / 180;
            return { dir: dir(side * Math.cos(a), Math.sin(a)), speed: speed * (1 - k * 0.06), life: T.sideLife, color: T.sideColors[(k + level) % T.sideColors.length]! };
          }),
        });
      }
    });
  }
  // Wan Chai: small gold fans off two rooftops near Central Plaza, one just after the other.
  const R = T.rooftop;
  const roofTimes = T.rooftopAt.map((t, i, all) => (i >= all.length - 2 ? finaleStart + FIREWORKS.finaleWaveGap * (0.5 + (i - (all.length - 2)) * 1.5) : t));
  for (const t0 of roofTimes) {
    anchors.rooftops.forEach((roof, k) => {
      fans.push({
        shell: shell(t0 + k * 0.4, roof.x, roof.y + 0.4, roof.z, R.color),
        flash: 22,
        sound: true,
        streaks: Array.from({ length: R.streaks }, (_, i) => {
          const a = ((-R.spread + (2 * R.spread * i) / (R.streaks - 1)) * Math.PI) / 180;
          return { dir: dir(Math.sin(a), Math.cos(a), 0.08), speed: R.speed, life: R.life, color: i % 3 === 1 ? 0xfff2d8 : R.color };
        }),
      });
    });
  }
  return fans;
}

/**
 * Camera flashes from the spectator boats: each boat on its own random timetable (gaps drawn from an exponential
 * spread, so they never fall into a rhythm), more often once the finale starts, never two from one boat within
 * `minGap` seconds. Each flash is somewhere on the boat's deck.
 */
function cameraFlashes(anchors: FireworkAnchors | undefined, finale: number, end: number): Shell[] {
  const C = CAMERA_FLASHES;
  const rng = new Rng(1226);
  const out: Shell[] = [];
  for (const boat of anchors?.spectators ?? []) {
    let t = C.firstAfter + -Math.log(1 - rng.next()) * C.meanGap * 0.6;
    while (t < end - 0.5) {
      const along = rng.range(-0.35, 0.35) * boat.length;
      const side = rng.range(-0.2, 0.2) * boat.length * 0.34;
      const c = Math.cos(boat.heading);
      const sn = Math.sin(boat.heading);
      out.push({ launch: t, rise: 0, height: 0, x: boat.x + along * c + side * sn, y: WORLD.waterY + C.height, z: boat.z - along * sn + side * c, kind: "camera", color: C.color });
      const mean = t >= finale - 1 ? C.finaleMeanGap : C.meanGap;
      t += C.minGap + -Math.log(1 - rng.next()) * (mean - C.minGap);
    }
  }
  return out;
}

/** When the finale's first wave goes up. */
function finaleStart(shells: readonly Shell[]): number {
  const n = FIREWORKS.finaleWaves * FIREWORKS.finaleShellsPerWave;
  return Math.min(...shells.slice(shells.length - n).map((s) => s.launch + s.rise));
}

export interface FireworkEvent {
  readonly kind: "launch" | "burst";
  readonly shell: Shell;
}

export class Fireworks {
  readonly points: THREE.Points;
  readonly shells: Shell[];
  /** Fans fired from Two IFC and the Wan Chai rooftops. */
  readonly fanCount: number;
  /** Camera flashes from the spectator boats over the whole show. */
  readonly flashCount: number;
  readonly particleCount: number;
  readonly duration: number;
  private readonly material: THREE.ShaderMaterial;
  private running = false;
  private time = 0;
  private level = 0;
  /** Events already reported, by index into the sorted list. */
  private nextEvent = 0;
  private readonly events: { at: number; event: FireworkEvent }[];

  constructor(anchors?: FireworkAnchors) {
    const F = FIREWORKS;
    this.shells = programme();
    const finale = finaleStart(this.shells);
    const fans = towerFans(anchors, finale);
    this.fanCount = fans.length;
    const showEnd = this.shells.reduce((m, sh) => Math.max(m, sh.launch + sh.rise + (sh.kind === "willow" ? 4 : 2.8)), 0);
    const flashes = cameraFlashes(anchors, finale, showEnd);
    this.flashCount = flashes.length;
    const rng = new Rng(77);
    const shell: number[] = [];
    const origin: number[] = [];
    const dir: number[] = [];
    const spark: number[] = [];
    const color: number[] = [];
    const mirror: number[] = [];
    const seed: number[] = [];
    const lag: number[] = [];
    const c = new THREE.Color();
    const push = (s: Shell, d: readonly number[], sp: readonly number[], col: number, m: number, tail = 0): void => {
      lag.push(tail);
      shell.push(s.launch, s.rise, s.height, KIND_CODE[s.kind]);
      origin.push(s.x, s.y ?? WORLD.waterY, s.z);
      dir.push(d[0]!, d[1]!, d[2]!);
      spark.push(sp[0]!, sp[1]!, sp[2]!, sp[3]!);
      c.set(col);
      color.push(c.r, c.g, c.b);
      mirror.push(m);
      seed.push(rng.next());
    };
    for (const s of this.shells) {
      for (const m of [0, 1]) {
        // The rising shell and its short trail (no reflection of the trail: it is small and close to the water).
        if (m === 0) for (let k = 0; k < 9; k++) push(s, [k, 0, 0], [0, 0, k === 0 ? 3.2 : 2.2, 0], k === 0 ? 0xfff0d0 : 0xffb860, 0);
        push(s, [0, 0, 0], [0, 0, F.flashSize, 2], s.color, m);
        const n = s.kind === "willow" ? F.sparks * 1.2 : F.sparks;
        for (let i = 0; i < n; i++) {
          let d: THREE.Vector3;
          if (s.kind === "ring") {
            const a = (i / n) * Math.PI * 2;
            d = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.35, Math.sin(a)).normalize();
          } else if (s.kind === "palm") {
            const a = (Math.floor(i / 12) / Math.ceil(n / 12)) * Math.PI * 2;
            const up = 0.35 + 0.5 * ((i % 12) / 12);
            d = new THREE.Vector3(Math.cos(a) * (1 - up), up, Math.sin(a) * (1 - up)).normalize();
          } else {
            // Evenly over a sphere.
            const y = 1 - (2 * (i + 0.5)) / n;
            const r = Math.sqrt(1 - y * y);
            const a = i * 2.39996;
            d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
          }
          const speed = F.speed[s.kind as Exclude<ShellKind, "fan" | "camera">] * rng.range(0.85, 1.1);
          const life = (s.kind === "willow" ? 3.4 : 2.2) * rng.range(0.85, 1.15);
          const col = s.kind === "willow" ? 0xffc860 : rng.chance(0.15) ? 0xfff2d8 : s.color;
          const size = rng.range(F.sparkSize[0], F.sparkSize[1]);
          push(s, [d.x, d.y, d.z], [speed, life, size, 1], col, m);
          // A short tail behind each spark (not on the reflection), so the burst opens in streaks of light.
          if (m === 0) for (const tail of [0.06, 0.12]) push(s, [d.x, d.y, d.z], [speed, life, size, 1], col, m, tail);
        }
      }
    }
    const T = TOWER_FIREWORKS;
    for (const fan of fans) {
      const s = fan.shell;
      push(s, [0, 0, 0], [0, 0, fan.flash, 2], s.color, 0);
      for (const st of fan.streaks) {
        const d = [st.dir.x, st.dir.y, st.dir.z];
        for (const m of [0, 1]) push(s, d, [st.speed, st.life, T.headSize, 1], st.color, m);
        // The streak: a tail of points behind its head, fainter and smaller the further back.
        for (const tail of T.tail) push(s, d, [st.speed, st.life, T.headSize, 1], st.color, 0, tail);
      }
    }
    for (const f of flashes) push(f, [0, 0, 0], [0, 0, CAMERA_FLASHES.size, 2], f.color, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(origin.length), 3));
    g.setAttribute("aShell", new THREE.Float32BufferAttribute(shell, 4));
    g.setAttribute("aOrigin", new THREE.Float32BufferAttribute(origin, 3));
    g.setAttribute("aDir", new THREE.Float32BufferAttribute(dir, 3));
    g.setAttribute("aSpark", new THREE.Float32BufferAttribute(spark, 4));
    g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute("aMirror", new THREE.Float32BufferAttribute(mirror, 1));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
    g.setAttribute("aLag", new THREE.Float32BufferAttribute(lag, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 40, -30), 300);
    this.particleCount = mirror.length;

    const az = (CAMERA.azimuthDeg * Math.PI) / 180;
    const el = (CAMERA.elevationDeg * Math.PI) / 180;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: -1 },
        uScale: { value: 1 },
        uLevel: { value: 0 },
        uWaterY: { value: WORLD.waterY },
        uToCamera: { value: new THREE.Vector2(Math.sin(az), Math.cos(az)) },
        uCot: { value: 1 / Math.tan(el) },
      },
      vertexShader,
      fragmentShader,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.name = "fireworks";
    this.points.renderOrder = 3;
    this.points.visible = false;

    const last = this.shells.reduce((m, s) => Math.max(m, s.launch + s.rise + (s.kind === "willow" ? 4 : 2.8)), 0);
    const lastFan = fans.reduce((m, f) => Math.max(m, f.shell.launch + Math.max(...f.streaks.map((st) => st.life)) + 0.2), 0);
    this.duration = Math.max(last, lastFan);
    this.events = [
      ...this.shells.flatMap((s) => [
        { at: s.launch, event: { kind: "launch" as const, shell: s } },
        { at: s.launch + s.rise, event: { kind: "burst" as const, shell: s } },
      ]),
      ...fans.filter((f) => f.sound).map((f) => ({ at: f.shell.launch, event: { kind: "burst" as const, shell: f.shell } })),
    ].sort((a, b) => a.at - b.at);
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isAnimating(): boolean {
    return this.running || this.level > 0;
  }

  /** Seconds into the show, or -1 when it is not running. */
  get showTime(): number {
    return this.running ? this.time : -1;
  }

  start(): void {
    this.running = true;
    this.time = 0;
    this.level = 1;
    this.nextEvent = 0;
    this.points.visible = true;
  }

  /** Stops early: the sparks in the air fade out over a second. */
  stop(): void {
    this.running = false;
  }

  /**
   * Advances the show and returns the launches and bursts that happened in this step, for the sound. `camera`
   * gives the angle the reflections are worked out for.
   */
  update(dt: number, camera: THREE.Camera, pixelRatio: number, zoom: number): FireworkEvent[] {
    const out: FireworkEvent[] = [];
    if (!this.isAnimating) return out;
    this.time += dt;
    if (this.running) {
      while (this.nextEvent < this.events.length && this.events[this.nextEvent]!.at <= this.time) out.push(this.events[this.nextEvent++]!.event);
      if (this.time >= this.duration) this.running = false;
    }
    if (!this.running) this.level = Math.max(0, this.level - dt);
    this.points.visible = this.level > 0;
    const u = this.material.uniforms;
    u.uTime!.value = this.time;
    u.uLevel!.value = this.level;
    u.uScale!.value = pixelRatio * Math.min(2, Math.max(0.8, Math.sqrt(zoom)));
    // Reflections follow the camera as it orbits.
    const d = new THREE.Vector3();
    camera.getWorldDirection(d);
    const h = Math.hypot(d.x, d.z) || 1;
    u.uToCamera!.value.set(-d.x / h, -d.z / h);
    u.uCot!.value = h / Math.max(0.2, -d.y);
    return out;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
