import * as THREE from "three";
import { CameraRig } from "./camera-rig";
import { MAX_PIXEL_RATIO } from "./config";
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
 * The scene is static in Session 1, so it is drawn only when something changed: the camera moved,
 * the window was resized, or `invalidate()` was called.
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

  /** Call once per animation frame. Draws only when needed. Returns true if it drew. */
  frame(): boolean {
    const moved = this.topCamera ? false : this.rig.update();
    if (!moved && !this.dirty) return false;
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
