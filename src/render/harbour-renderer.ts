import * as THREE from "three";
import { CameraRig } from "./camera-rig";
import { MAX_PIXEL_RATIO, SIZES, TREE_SHOW } from "./config";
import { MAP_SCALE, MAP_SIZE, toWorld } from "./map";
import { HarbourScene } from "./harbour-scene";
import { Sky } from "./sky";

export interface RenderStats {
  /** Draw calls in the last frame. */
  readonly calls: number;
  /** Triangles drawn in the last frame. */
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
}

/**
 * Owns the WebGL renderer, the scene, the camera rig and the sky behind the canvas.
 * Each frame it moves whatever moves (the snow, the boats, the Wheel, the tram, the lights and shows) and draws.
 * Something always moves (the Wheel turns, the tram runs), so it draws every frame. `animate = false` (dev tools)
 * stops the boats so checks and screenshots can hold them still.
 */
export class HarbourRenderer {
  readonly harbour = new HarbourScene();
  readonly rig: CameraRig;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sky: Sky;
  private readonly resizeObserver: ResizeObserver;
  private dirty = true;
  private drawn = 0;
  /** The straight-down camera for the map comparison view, or null in the normal view. */
  private topCamera: THREE.OrthographicCamera | null = null;
  private savedFog: THREE.Fog | null = null;
  private lastStats: RenderStats = { calls: 0, triangles: 0, geometries: 0, textures: 0 };
  private lastTime: number | null = null;
  /** Off, the ferry stays where it is. The dev tools turn it off to take still pictures. */
  animate = true;
  /** Milliseconds spent moving things (not drawing) in the last frame, for the dev tools. */
  lastUpdateMs = 0;

  constructor(
    private readonly container: HTMLElement,
    skyCanvas: HTMLCanvasElement,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(this.renderer.domElement);

    this.rig = new CameraRig(this.renderer.domElement);
    // OrbitControls calls its own update() inside the wheel and pointer handlers, which uses up the
    // "camera moved" result before the frame loop asks for it. Without this listener a wheel zoom
    // changes the camera but is never drawn. The controls fire "change" from inside update(), so listen to that.
    this.rig.controls.addEventListener("change", () => {
      this.dirty = true;
    });
    this.sky = new Sky(skyCanvas);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  /**
   * Switches to a straight-down view with north at the top, at the scale of the map the coastline was traced from.
   * Hold it next to the map: the harbour outline, the peninsula and the Island shore should match. Orbiting is
   * switched off while it is on.
   */
  setTopDown(on: boolean): void {
    const scene = this.harbour.scene;
    if (on && !this.topCamera) {
      this.topCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
      // North is +z in the world, so "up" on the screen is +z. East is -x, which then lands on the right.
      this.topCamera.up.set(0, 0, 1);
      this.savedFog = scene.fog as THREE.Fog | null;
      scene.fog = null;
      this.rig.controls.enabled = false;
    } else if (!on && this.topCamera) {
      this.topCamera = null;
      scene.fog = this.savedFog;
      this.rig.controls.enabled = true;
    }
    this.harbour.setMoonVisible(!this.topCamera);
    this.fitTopCamera();
    this.dirty = true;
  }

  get isTopDown(): boolean {
    return this.topCamera !== null;
  }

  private fitTopCamera(): void {
    const cam = this.topCamera;
    if (!cam) return;
    // The whole map, centred, letterboxed to the window.
    const a = toWorld(0, 0);
    const b = toWorld(MAP_SIZE.width, MAP_SIZE.height);
    const cx = (a.x + b.x) / 2;
    const cz = (a.z + b.z) / 2;
    const mapW = Math.abs(a.x - b.x);
    const mapH = Math.abs(a.z - b.z);
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const halfH = Math.max(mapH / 2, mapW / 2 / aspect);
    cam.left = -halfH * aspect;
    cam.right = halfH * aspect;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.position.set(cx, 800, cz);
    cam.lookAt(cx, 0, cz);
    cam.updateProjectionMatrix();
  }

  /** Map pixels per CSS pixel in the top-down view. Handy for checking the scale against the map. */
  get topDownMapPixelsPerScreenPixel(): number {
    const cam = this.topCamera;
    if (!cam) return NaN;
    return (cam.right - cam.left) / this.container.clientWidth / MAP_SCALE;
  }

  private resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height);
    this.rig.resize(width, height);
    this.sky.resize(width, height);
    this.fitTopCamera();
    this.dirty = true;
  }

  /** Ask for a redraw on the next frame. */
  invalidate(): void {
    this.dirty = true;
  }

  /** The camera the scene is drawn with: the top-down camera in the map view, the orbit camera otherwise. */
  get activeCamera(): THREE.OrthographicCamera {
    return this.topCamera ?? this.rig.camera;
  }

  /**
   * True when a point on the screen (client pixels) is on or near the Christmas tree. The hit area is generous:
   * anywhere within `TREE_SHOW.hitRadius` world units of the tree's axis as drawn on the screen, and never less than
   * `TREE_SHOW.hitMinScreenPx` pixels, so the tree is easy to click at every zoom.
   */
  hitsTree(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const cam = this.activeCamera;
    cam.updateMatrixWorld();
    const tree = this.harbour.parts.tree.group.position;
    const toScreen = (y: number): THREE.Vector2 => {
      const p = new THREE.Vector3(tree.x, y, tree.z).project(cam);
      return new THREE.Vector2(rect.left + ((p.x + 1) / 2) * rect.width, rect.top + ((1 - p.y) / 2) * rect.height);
    };
    const a = toScreen(0);
    const b = toScreen(SIZES.treeHeight);
    const q = new THREE.Vector2(clientX, clientY);
    const ab = b.clone().sub(a);
    const t = Math.min(1, Math.max(0, q.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq())));
    const distance = q.distanceTo(a.clone().addScaledVector(ab, t));
    const unitsPerPx = (cam.right - cam.left) / cam.zoom / rect.width;
    return distance <= Math.max(TREE_SHOW.hitMinScreenPx, TREE_SHOW.hitRadius / unitsPerPx);
  }

  /** Call once per animation frame with the frame's timestamp. Returns true if it drew. */
  frame(now = performance.now()): boolean {
    // Seconds since the last frame, capped so a hidden tab or a long pause does not make anything jump.
    const dt = this.lastTime === null ? 0 : Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const moved = this.topCamera ? false : this.rig.update();
    const start = performance.now();
    const cam = this.activeCamera;
    const animating = this.harbour.update(dt, cam, this.renderer.getPixelRatio(), cam.zoom, this.animate);
    this.lastUpdateMs = performance.now() - start;
    if (!moved && !this.dirty && !animating) return false;
    this.dirty = false;
    this.drawn++;
    this.renderer.render(this.harbour.scene, this.topCamera ?? this.rig.camera);
    const info = this.renderer.info;
    this.lastStats = {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
    return true;
  }

  /** How many frames have been drawn so far. Used by the dev tools to tell whether an input redrew the scene. */
  get drawCount(): number {
    return this.drawn;
  }

  get stats(): RenderStats {
    return this.lastStats;
  }

  /** The drawing size in CSS pixels. */
  get size(): { width: number; height: number } {
    return { width: this.container.clientWidth, height: this.container.clientHeight };
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.rig.dispose();
    this.harbour.dispose();
    this.renderer.dispose();
  }
}
