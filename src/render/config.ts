/**
 * Every tunable number for the scene lives here: sizes, colours, camera and light settings.
 * World units are arbitrary. x runs along the harbour, z runs across it (the camera side is +z),
 * y is up, and the water surface is y = 0.
 */

/** Where things sit across the harbour. The water is the stretch between the two shorelines. */
export const WORLD = {
  /** The ground, the promenade and the foot of every building are at this height. */
  groundY: 0,
  /** The water surface. The quays stand one unit above it. */
  waterY: -1,
  /** Waterline of the near shore (the promenade). */
  nearShoreZ: 32,
  /** Waterline of the far shore (the skyline side). */
  farShoreZ: -60,
  /** How far the scenery runs left and right. Fog hides the ends. */
  halfWidth: 340,
} as const;

/** Heights that the proportions are judged by. Buildings and the tree are built to these numbers. */
export const SIZES = {
  /** The Christmas tree, from the ground to the tip of the star. Must stay a mid-rise or less. */
  treeHeight: 8,
  /** Mid-rise buildings on the far shore are this tall (roof height). */
  midRise: { min: 9, max: 16 },
  /** Low-rise podiums and shopfronts. */
  lowRise: { min: 5, max: 8.5 },
  /** Anything taller than this counts as a skyline tower. */
  skylineTowerMin: 22,
  clockTowerHeight: 16.5,
  lampHeight: 3.8,
  ferryLength: 14,
} as const;

/** The proportion rules `proportions.ts` checks against the real built scene. */
export const PROPORTION_RULES = {
  /** The tree is at most this fraction of the height of the median mid-rise building (1 = as tall). */
  treeVsMedianMidRise: 1,
  /** The tree is at most this fraction of the shortest skyline tower. */
  treeVsShortestTower: 0.4,
  /** The tree is at most this fraction of the tallest building in the scene. */
  treeVsTallestBuilding: 0.2,
  /** The tree is at least this many times a lamp post, so it still reads as a tree. */
  treeVsLampMin: 1.8,
} as const;

/** Where the two main props stand, and the ferry. The ferry heading is in radians around the y axis. */
export const PLACEMENT = {
  tree: { x: 24, z: 37 },
  clockTower: { x: -30, z: 43 },
  ferry: { x: -16, z: -8, heading: -0.07 },
} as const;

export const CAMERA = {
  /** Horizontal angle of the camera around the scene. 0 looks straight across the harbour. */
  azimuthDeg: 16,
  /** Angle above the water. 35 is close to tower-defence's 35.264 (true isometric). */
  elevationDeg: 35,
  /** How far the camera sits from its target. With an orthographic camera this only has to clear the scene. */
  distance: 520,
  near: 1,
  far: 1400,
  /** World units visible from top to bottom at zoom 1. */
  viewHeight: 143,
  /** Moves the frame up from the orbit centre, so the orbit centre can sit mid-harbour while the skyline fits. */
  frameShift: 30.5,
  /** On a narrow window the view widens so at least this much of the harbour is visible. */
  minViewWidth: 150,
  /** Where the camera looks at start. */
  target: [0, 0, -14] as const,
  zoomMin: 0.7,
  zoomMax: 4,
  /** Lowest and highest elevation the user can orbit to. The camera never goes near the water plane. */
  minElevationDeg: 12,
  maxElevationDeg: 62,
  /** The user can swing this far left and right of straight-on. */
  maxAzimuthDeg: 62,
  /** Where the orbit target may be panned to, as half-extents around the origin. */
  panLimit: { x: 60, y: 14, z: 30 },
} as const;

/** Cap on the device pixel ratio. A 2x laptop screen would otherwise draw four times the pixels. */
export const MAX_PIXEL_RATIO = 1.5;

export const COLORS = {
  skyTop: 0x02080c,
  skyMid: 0x051218,
  skyHorizon: 0x0d3138,
  fog: 0x0a2a31,

  waterNear: 0x020a0e,
  waterFar: 0x05191f,
  land: 0x041216,
  quay: 0x0b2e35,

  buildings: [0x081b23, 0x0a212b, 0x0b2832, 0x071820, 0x0c2a34, 0x091f29],
  buildingTop: 0x15495a,
  landmark: 0x12404c,
  roofMetal: 0x1a5864,

  hillNear: 0x08262c,
  hillFar: 0x0e373d,

  paving: [0x0a2a31, 0x0c3139],
  kerb: 0x14434c,
  metal: 0x06181e,
  plaza: 0x103a42,

  clockBody: 0x06181e,
  clockTrim: 0x0d2c34,
  clockFace: 0xe6d9a8,

  treeFoliage: [0x0a4a3c, 0x0c5645, 0x09402f],
  treeTrunk: 0x24302a,
  treePlanter: 0x123a40,
  treeStar: 0xffd36e,

  ferryGreen: 0x1f9a62,
  ferryGreenDark: 0x146e47,
  ferryWhite: 0xcfe2dd,
  ferryWhiteShade: 0x9ab8b2,
  ferryFunnel: 0xe9d9a2,
} as const;

/** Window colours, as a weighted list. Kept warm and a bit dim so the skyline glows rather than glares. */
export const WINDOW_COLORS = [
  { value: 0xf2c46a, weight: 52 },
  { value: 0xe8964a, weight: 18 },
  { value: 0xa8e0d0, weight: 20 },
  { value: 0xd9efe6, weight: 6 },
  { value: 0x6fd0c8, weight: 4 },
] as const;

export const LIGHTS = {
  hemiSky: 0x2f7586,
  hemiGround: 0x061217,
  hemiIntensity: 1.5,
  /** Moon, behind the far shore, so the skyline faces stay dark and the water catches glints. */
  moonColor: 0x8cc9d8,
  moonIntensity: 2.0,
  moonPosition: [-90, 70, -180] as const,
  /** A dim fill from the camera side so building faces keep a hint of form. */
  fillColor: 0x3d8d9c,
  fillIntensity: 0.9,
  fillPosition: [110, 70, 140] as const,
  /** Fog starts this far behind the camera's orbit centre and is complete at `fogFar`. */
  fogNear: 520,
  fogFar: 900,
};

/** Warm lights on the hills and the far waterfront. A few are red or green for the season. */
export const FESTIVE_LIGHT_COLORS = [
  { value: 0xffd9a0, weight: 50 },
  { value: 0xf2a54a, weight: 22 },
  { value: 0xe2584a, weight: 10 },
  { value: 0x5fd39a, weight: 10 },
  { value: 0xa9e6e0, weight: 8 },
] as const;

/** How many lights wind round the Christmas tree. */
export const COUNTS = {
  treeLights: 46,
};
