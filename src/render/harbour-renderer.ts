import * as THREE from "three";
import { CameraRig } from "./camera-rig";
import { MAX_PIXEL_RATIO } from "./config";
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

  private resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height);
    this.rig.resize(width, height);
    this.sky.resize(width, height);
    this.dirty = true;
  }

  /** Ask for a redraw on the next frame. */
  invalidate(): void {
    this.dirty = true;
  }

  /** Call once per animation frame. Draws only when needed. Returns true if it drew. */
  frame(): boolean {
    const moved = this.rig.update();
    if (!moved && !this.dirty) return false;
    this.dirty = false;
    this.drawn++;
    this.renderer.render(this.harbour.scene, this.rig.camera);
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
