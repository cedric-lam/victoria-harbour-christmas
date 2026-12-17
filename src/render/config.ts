/**
 * Every tunable number for the scene lives here: sizes, colours, camera and light settings.
 * World units are arbitrary. x runs along the harbour (east is to the left of the default view, as seen
 * from Tsim Sha Tsui facing the Island), z runs across it with the camera side at +z, and y is up.
 * The ground is y = 0.
 */

export const WORLD = {
  /** The ground, the promenade and the foot of every building are at this height. */
  groundY: 0,
  /** The water surface. The quays stand one unit above it. */
  waterY: -1,
  /** How far the scenery runs left and right. Fog hides the ends. */
  halfWidth: 380,
} as const;

/**
 * The two shorelines. They are curves, not lines: the harbour is narrowest in the middle and opens up
 * at both ends, like the real one.
 *
 * The Island shore (far) bows away from the viewer at both ends, runs at a slight angle, and has two
 * small bulges where land was reclaimed (Wan Chai and Central). The Kowloon shore (near) is a peninsula:
 * its tip juts out towards the Island at Tsim Sha Tsui and the shore falls back on both sides.
 */
export const SHORE = {
  island: {
    /** z of the shoreline at its centre, where the harbour is narrowest. */
    z: -84,
    /** Where along x the narrowest point is. */
    centreX: 36,
    /** How fast the shore bows away from the viewer, per unit of x squared. */
    bow: 0.0013,
    /** Slope added along x: the far shore is nearer on the east side (left) than the west side (right). */
    skew: -0.06,
    /** Reclaimed land that juts out towards the viewer: Wan Chai and Central. */
    bulges: [
      { x: -60, height: 8, width: 34 },
      { x: 52, height: 6, width: 30 },
    ],
  },
  kowloon: {
    /** z of the tip of the peninsula, its point nearest the Island. */
    tipZ: 2,
    tipX: 14,
    /** How far the shore falls back from the tip on the east side (left of the default view) and the west side (right). */
    reachEast: 28,
    reachWest: 13,
    /** Half width of the peninsula. */
    width: 62,
    /** Beyond the peninsula the shore keeps falling back, faster the further out, east and west. */
    flareEast: 0.0005,
    flareWest: 0.0002,
    flareFrom: 50,
  },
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
  /** Two IFC is the tallest building on the Island side. */
  twoIfcHeight: 86,
  /** No other building may be taller than this, so Two IFC stays the clear tallest. */
  nextTallestMax: 54,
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
  /** Two IFC is at least this many times the height of the next tallest building. */
  tallestVsNext: 1.5,
} as const;

/**
 * Where the main props stand. Positions along the shore are given as x; the z comes from the shoreline
 * curve, so a prop always stands on its shore. `inland` is how far back from the water's edge it stands.
 */
export const PLACEMENT = {
  /** The Christmas tree and the clock tower stand on the tip of the Kowloon peninsula, facing the Island. */
  tree: { x: 30, inland: 9 },
  clockTower: { x: -4, inland: 9 },
  /** Mid-harbour. z is halfway between the shores at this x. */
  ferry: { x: -30, heading: -0.12 },
  /** The Observation Wheel stands on the Central waterfront, in front of the buildings. */
  wheel: { x: 14, inland: 6 },
  /** Victoria Peak: the highest point of the far hills, behind Central. */
  peakX: 24,
} as const;

export const CAMERA = {
  /** Horizontal angle of the camera around the scene. 0 looks straight across the harbour. */
  azimuthDeg: 8,
  /** A high oblique aerial view: high enough to see both shores and down into the harbour. */
  elevationDeg: 42,
  /** How far the camera sits from its target. With an orthographic camera this only has to clear the scene. */
  distance: 520,
  near: 1,
  far: 1700,
  /** World units visible from top to bottom at zoom 1. */
  viewHeight: 176,
  /** Moves the frame up from the orbit centre, so the orbit centre can sit mid-harbour while the skyline fits. */
  frameShift: 40,
  /** On a narrow window the view widens so at least this much of the harbour is visible. */
  minViewWidth: 260,
  /** Where the camera looks at start: the middle of the harbour. */
  target: [0, 0, -36] as const,
  zoomMin: 0.7,
  zoomMax: 4,
  /** Lowest and highest elevation the user can orbit to. The camera never goes near the water plane. */
  minElevationDeg: 12,
  maxElevationDeg: 62,
  /** The user can swing this far left and right of straight-on. */
  maxAzimuthDeg: 62,
  /** Where the orbit target may be panned to, as half-extents around the start. */
  panLimit: { x: 90, y: 24, z: 60 },
} as const;

/** Cap on the device pixel ratio. A 2x laptop screen would otherwise draw four times the pixels. */
export const MAX_PIXEL_RATIO = 1.5;

/**
 * A natural night palette: deep blue sky and water, dark navy buildings, warm yellow-white windows,
 * white and gold on the landmarks, green on the Star Ferry, red, gold and green on the Christmas decorations.
 */
export const COLORS = {
  skyTop: 0x02040a,
  skyMid: 0x050a18,
  skyHorizon: 0x0d1a34,
  fog: 0x0a1428,

  waterNear: 0x040a1a,
  waterFar: 0x0a1a38,
  land: 0x070b14,
  quay: 0x16233a,

  buildings: [0x0c1220, 0x0e1626, 0x101a2c, 0x0a0f1c, 0x121c30, 0x0d1424],
  buildingTop: 0x1c2a44,
  landmark: 0x1e2e4a,
  /** Bank of China Tower reads lighter than its neighbours, like its silver-blue glass. */
  bankOfChina: 0x34496c,
  ifc: 0x2a3a58,
  roofMetal: 0x26364f,

  hillNear: 0x0b1424,
  hillFar: 0x101c34,

  paving: [0x131b2c, 0x172136],
  kerb: 0x2a3a58,
  metal: 0x080c16,
  plaza: 0x1f2c46,

  clockCream: 0xcfc59a,
  clockCreamShade: 0xa89f78,
  clockRoof: 0x3a4a62,
  clockBody: 0x080c16,
  clockTrim: 0xb8ae86,
  clockFace: 0xf0e6c0,

  treeFoliage: [0x1a6a3a, 0x1e7a42, 0x155a30],
  treeTrunk: 0x3a2c20,
  treePlanter: 0x2a3a4a,
  treeStar: 0xffd36e,

  ferryGreen: 0x2a9d5c,
  ferryGreenDark: 0x1b6b3c,
  ferryWhite: 0xe6eef2,
  ferryWhiteShade: 0xb4c0cc,
  ferryFunnel: 0xe9d9a2,
} as const;

/** Window colours, as a weighted list: mostly warm yellow and white. */
export const WINDOW_COLORS = [
  { value: 0xffe6a8, weight: 38 },
  { value: 0xffd27a, weight: 28 },
  { value: 0xfff2d0, weight: 20 },
  { value: 0xffb860, weight: 10 },
  { value: 0xcfe0ff, weight: 4 },
] as const;

export const LIGHTS = {
  hemiSky: 0x5a6f9c,
  hemiGround: 0x0a0c16,
  hemiIntensity: 1.4,
  /** Moon, behind the far shore, so the skyline faces stay dark and the water catches glints. */
  moonColor: 0xb8c8e8,
  moonIntensity: 1.8,
  moonPosition: [-90, 70, -180] as const,
  /** A dim fill from the camera side so building faces keep a hint of form. */
  fillColor: 0x6a78a0,
  fillIntensity: 0.9,
  fillPosition: [110, 70, 140] as const,
  /** Fog starts this far behind the camera's orbit centre and is complete at `fogFar`. */
  fogNear: 500,
  fogFar: 1000,
};

/** Warm lights on the hills and the far waterfront. A few are red or green for the season. */
export const FESTIVE_LIGHT_COLORS = [
  { value: 0xffe6a8, weight: 56 },
  { value: 0xffd27a, weight: 22 },
  { value: 0xe0463c, weight: 8 },
  { value: 0x3fd36a, weight: 8 },
  { value: 0xfff2d0, weight: 6 },
] as const;

/** The red, gold and green of the Christmas lights on the tree and along the promenade. */
export const CHRISTMAS_COLORS = [0xe83a3a, 0xffc94a, 0x3fd36a, 0xfff0d0] as const;

/** How many lights wind round the Christmas tree. */
export const COUNTS = {
  treeLights: 64,
};

/** Coloured outlines on a few buildings, as on the real waterfront at Christmas. Mostly gold and white. */
export const OUTLINE_COLORS = [
  { value: 0xf2c46a, weight: 4 },
  { value: 0xfff0d0, weight: 3 },
  { value: 0xe0463c, weight: 1 },
  { value: 0x3fd36a, weight: 1 },
] as const;

/** The haze above the city: a subtle blue-grey. */
export const HAZE = {
  color: 0x5a6c92,
  /** How far behind the farthest hills the haze wall stands. */
  behindHills: 10,
  halfWidth: 900,
} as const;
