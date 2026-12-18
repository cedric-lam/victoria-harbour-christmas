import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CAMERA } from "./config";

const DEG = Math.PI / 180;

/**
 * An orthographic camera on an orbit rig. The view starts isometric-leaning (like tower-defence)
 * and the user can orbit, pan a little and zoom with the wheel. All limits come from `CAMERA`:
 * the camera cannot dip below a minimum elevation, so it never goes near or under the water.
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
    c.panSpeed = 0.8;
    // Panning slides over the ground plane, not up and down the screen.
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

  /** Keeps the orbit centre inside the panning box, moving the camera with it. */
  private clampTarget(): void {
    const t = this.controls.target;
    const limit = CAMERA.panLimit;
    const x = THREE.MathUtils.clamp(t.x, this.home.x - limit.x, this.home.x + limit.x);
    const y = THREE.MathUtils.clamp(t.y, this.home.y - limit.y, this.home.y + limit.y);
    const z = THREE.MathUtils.clamp(t.z, this.home.z - limit.z, this.home.z + limit.z);
    if (x === t.x && y === t.y && z === t.z) return;
    const shift = new THREE.Vector3(x - t.x, y - t.y, z - t.z);
    t.add(shift);
    this.camera.position.add(shift);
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
  }

  /** Moves the camera to a given angle and zoom. Used by the dev tools to check the limits. */
  setView(azimuthDeg: number, elevationDeg: number, zoom = 1): void {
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
