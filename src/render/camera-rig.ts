import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CAMERA, WORLD } from "./config";
import { ISLAND_SHORE, KOWLOON_SHORE } from "./shore";

const DEG = Math.PI / 180;

/**
 * An orthographic camera on an orbit rig. Left-drag orbits, right-drag (or a two-finger drag on touch) pans over
 * the ground, the wheel (or a pinch) zooms. All limits come from `CAMERA`: the camera cannot dip below a minimum
 * elevation, so it never goes near or under the water, and the pan is held where the harbour stays on screen.
 */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, CAMERA.near, CAMERA.far);
  readonly controls: OrbitControls;
  private readonly home = new THREE.Vector3(...CAMERA.target);

  constructor(domElement: HTMLElement) {
    this.placeCamera(CAMERA.azimuthDeg, CAMERA.elevationDeg);
    this.controls = new OrbitControls(this.camera, domElement);
    const c = this.controls;
    c.target.copy(this.home);

    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.rotateSpeed = 0.55;
    // One wheel notch (100 units) zooms by about 12%, so the whole range takes about a dozen notches.
    c.zoomSpeed = 2.2;
    c.panSpeed = CAMERA.pan.speed;
    // Panning slides the orbit centre over the ground plane: dragging up or down moves the view up or down the
    // harbour, and the centre never lifts off the ground or sinks under the water.
    c.screenSpacePanning = false;

    c.minZoom = CAMERA.zoomMin;
    c.maxZoom = CAMERA.zoomMax;
    // Polar angle is measured from straight up, so a high elevation is a low polar angle.
    c.minPolarAngle = (90 - CAMERA.maxElevationDeg) * DEG;
    c.maxPolarAngle = (90 - CAMERA.minElevationDeg) * DEG;
    c.minAzimuthAngle = -CAMERA.maxAzimuthDeg * DEG;
    c.maxAzimuthAngle = CAMERA.maxAzimuthDeg * DEG;

    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    c.addEventListener("change", () => this.clampTarget());
    c.update();
  }

  private placeCamera(azimuthDeg: number, elevationDeg: number): void {
    const az = azimuthDeg * DEG;
    const el = elevationDeg * DEG;
    const t = this.home;
    this.camera.position.set(
      t.x + CAMERA.distance * Math.sin(az) * Math.cos(el),
      t.y + CAMERA.distance * Math.sin(el),
      t.z + CAMERA.distance * Math.cos(az) * Math.cos(el),
    );
    this.camera.lookAt(t);
  }

  /**
   * How far the orbit centre may stand back from a shore, measured across the shore on the ground, so the shore
   * still crosses the frame at `share` of the way from the middle to its nearest edge. A shore running along x
   * shows on screen as a line `d * sin(el) / sqrt(cos(az)^2 + sin(az)^2 sin(el)^2)` from the orbit centre. The
   * nearest edge of the frame is below it: `frameShift` lifts the frame by a fixed amount that does not shrink with
   * the zoom, so the orbit centre sits that far below the middle of the frame at every zoom.
   */
  private reachFromShore(share: number): number {
    const cam = this.camera;
    const lowerHalf = Math.max(4, (cam.top - cam.bottom) / 2 / cam.zoom - (cam.top + cam.bottom) / 2);
    const halfWidth = (cam.right - cam.left) / 2 / cam.zoom;
    const nearest = Math.min(lowerHalf, halfWidth);
    const el = Math.max(CAMERA.minElevationDeg, this.elevationDeg) * DEG;
    const az = this.azimuthDeg * DEG;
    const e = Math.sin(el);
    const across = Math.sqrt(Math.cos(az) ** 2 + Math.sin(az) ** 2 * e * e);
    return (share * nearest * across) / e;
  }

  /** Where the orbit centre may be: the limits of the pan, at the current zoom and angle. */
  panLimits(x = this.controls.target.x): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const pan = CAMERA.pan;
    const halfWidth = (this.camera.right - this.camera.left) / 2 / this.camera.zoom;
    // Along the harbour: stop before the frame runs off the end of the scenery, and never beyond `maxX`.
    const reachX = Math.max(0, Math.min(pan.maxX, pan.edgeX - halfWidth));
    const minX = this.home.x - reachX;
    const maxX = this.home.x + reachX;
    const cx = THREE.MathUtils.clamp(x, minX, maxX);
    // Across it: no further inland from either shore than the frame can show, so the water stays in view.
    const inland = this.reachFromShore(pan.keepWater);
    const minZ = Math.max(ISLAND_SHORE.zAt(cx) - inland, this.home.z - pan.maxSouth);
    const maxZ = Math.min(KOWLOON_SHORE.zAt(cx) + inland, this.home.z + pan.maxNorth);
    return { minX, maxX, minZ, maxZ: Math.max(minZ, maxZ) };
  }

  /** Keeps the orbit centre inside the pan limits and on the ground, moving the camera with it. */
  private clampTarget(): void {
    const t = this.controls.target;
    const limits = this.panLimits();
    const x = THREE.MathUtils.clamp(t.x, limits.minX, limits.maxX);
    const z = THREE.MathUtils.clamp(t.z, limits.minZ, limits.maxZ);
    const y = this.home.y;
    const shift = new THREE.Vector3(x - t.x, y - t.y, z - t.z);
    if (shift.lengthSq() > 0) {
      t.add(shift);
      this.camera.position.add(shift);
    }
    // The elevation limit already keeps the camera hundreds of units up; this is a guard for any future change.
    const minY = WORLD.waterY + CAMERA.pan.minCameraHeight;
    if (this.camera.position.y < minY) this.camera.position.y = minY;
  }

  /** Fits the frustum to the window. A narrow window gets a taller view so the harbour stays in frame. */
  resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    const viewHeight = Math.max(CAMERA.viewHeight, CAMERA.minViewWidth / aspect);
    const viewWidth = viewHeight * aspect;
    const cam = this.camera;
    cam.left = -viewWidth / 2;
    cam.right = viewWidth / 2;
    cam.top = CAMERA.frameShift + viewHeight / 2;
    cam.bottom = CAMERA.frameShift - viewHeight / 2;
    cam.updateProjectionMatrix();
    // A smaller window shows less ground, so the pan limits close in.
    this.clampTarget();
  }

  /** Moves the camera to a given angle and zoom. Used by the dev tools to check the limits. */
  setView(azimuthDeg: number, elevationDeg: number, zoom = 1): void {
    // Drop any orbit or pan still easing out from the last drag, so the view lands exactly where asked.
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.controls.target.copy(this.home);
    this.placeCamera(azimuthDeg, elevationDeg);
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  /** Call every frame. Returns true when the view moved and the scene must be drawn again. */
  update(): boolean {
    return this.controls.update();
  }

  /** Current elevation above the water plane, in degrees. */
  get elevationDeg(): number {
    const p = this.camera.position;
    const t = this.controls.target;
    const d = p.clone().sub(t);
    return Math.asin(d.y / d.length()) / DEG;
  }

  get azimuthDeg(): number {
    const p = this.camera.position;
    const t = this.controls.target;
    return Math.atan2(p.x - t.x, p.z - t.z) / DEG;
  }

  dispose(): void {
    this.controls.dispose();
  }
}
