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

/** Heights that the proportions are judged by. Buildings and the tree are built to these numbers. */
export const SIZES = {
  /** The Christmas tree, from the ground to the tip of the star. Must stay a mid-rise or less. */
  treeHeight: 12.5,
  /** Mid-rise buildings on the far shore are this tall (roof height). */
  midRise: { min: 9, max: 16 },
  /** Low-rise podiums and shopfronts. */
  lowRise: { min: 5, max: 8.5 },
  /** Anything taller than this counts as a skyline tower. */
  skylineTowerMin: 22,
  clockTowerHeight: 16.5,
  /** Two IFC is the tallest building on the Island side. */
  twoIfcHeight: 86,
  /** No other Island building may be taller than this, so Two IFC stays the clear tallest there. */
  nextTallestMax: 54,
  /** ICC in West Kowloon faces Two IFC across the harbour. It is a little shorter in the scene, so the pair reads together. */
  iccHeight: 80,
  /** Tallest ordinary building on the Kowloon side. */
  kowloonTallestMax: 46,
  lampHeight: 3.8,
  ferryLength: 14,
} as const;

/** The proportion rules `proportions.ts` checks against the real built scene. */
export const PROPORTION_RULES = {
  /** The tree is at most this fraction of the height of the median mid-rise building (1 = as tall). */
  treeVsMedianMidRise: 1,
  /** The tree is at most this fraction of the shortest skyline tower. */
  treeVsShortestTower: 0.6,
  /** The tree is at most this fraction of the tallest building in the scene. */
  treeVsTallestBuilding: 0.2,
  /** The tree is at least this many times a lamp post, so it still reads as a tree. */
  treeVsLampMin: 1.8,
  /** Two IFC is at least this many times the height of the next tallest Island building. */
  tallestVsNext: 1.5,
  /** ICC is between these fractions of Two IFC's height, so the two read as a pair. */
  iccVsTwoIfc: [0.85, 1] as readonly [number, number],
} as const;

/** The ferry's heading, in radians, added to the direction of its route. Where props stand comes from the map: see `map.ts`. */
export const PLACEMENT = {
  /** The Star Ferry route runs from the pier at the tip of Tsim Sha Tsui to the Central piers: about 50 degrees. */
  ferry: { heading: 0.88 },
} as const;

/**
 * The Star Ferry crossing (Session 2). It sails between the Tsim Sha Tsui pier and the Central pier on a gentle
 * arc, pauses at each, and eases in and out. It is double-ended, so it never turns round: it just sails the other way.
 */
export const FERRY = {
  /** Seconds from one pier to the other. */
  crossingSeconds: 32,
  /** Seconds berthed at each pier. */
  pauseSeconds: 6,
  /** Share of each crossing spent speeding up, and again slowing down. */
  rampShare: 0.22,
  /** Gap between the hull's end and the quay when berthed. */
  berthGap: 1.2,
  /** How far the middle of the route bows out of a straight line, as a share of the route's length. */
  arc: 0.07,
  /** The crossing starts here, as a share of the round trip, so the first view shows the ferry mid-harbour. */
  startShare: 0.25,
} as const;

/**
 * The other boats (Session 2, review 2). Every route repeats within `commonPeriod` seconds (three Star Ferry round
 * trips), so sailing them all for one common period checks them for good (`harbour.boatCheck()`). Waypoints are
 * map pixels. The offsets were chosen by searching every second of the period for the timetables that keep the
 * crossing boats furthest apart.
 */
export const BOATS = {
  commonPeriod: 228,
  cargo: { length: 34, beam: 6 },
  cruise: { length: 46, beam: 7.6 },
  largeFerry: { length: 18, beam: 4.4 },
  junk: { length: 10, beam: 2.8 },
  launch: { length: 5.5, beam: 1.9 },
  routes: {
    /** In from Lei Yue Mun in the east, along the middle of the fairway, out past Kennedy Town in the west. */
    cargo: {
      waypoints: [
        [1160, 270], [1000, 262], [860, 268], [760, 282], [690, 300], [620, 330], [560, 352], [470, 362],
        [400, 350], [330, 318], [250, 306], [150, 312], [0, 302], [-120, 292], [-270, 288],
      ] as [number, number][],
      travelSeconds: 190,
      offset: 142,
    },
    /**
     * A cruise liner sailing through eastwards, the other way to the cargo ship and on the Kowloon side of its
     * lane, from the western approach past Tsim Sha Tsui and out towards Lei Yue Mun. It passes under the drone
     * show off Tsim Sha Tsui East.
     */
    cruise: {
      waypoints: [
        [-282.3, 307.3], [-120.5, 311.8], [-0.5, 321.8], [150.5, 331.8], [250.5, 327.3], [330.5, 338.2], [399.5, 369.1], [470.5, 380], [517.7, 361.8], [559.5, 350], [599.5, 340], [645, 320], [690.5, 285.5], [759.5, 263.6], [859.5, 248], [999.5, 242], [1172.3, 250],
      ] as [number, number][],
      travelSeconds: 212,
      /** Chosen with `harbour.passTimetables()`: at least 3.4 units clear of every other boat. */
      offset: 27,
    },
    /** The cross-harbour ferry between Hung Hom and North Point. */
    largeFerry: { hungHom: [610, 214] as [number, number], northPoint: [770, 308] as [number, number], crossingSeconds: 42, pauseSeconds: 15, offset: 0 },
    /** The junk cruising off Wan Chai and the Convention Centre. */
    junk: {
      waypoints: [[520, 388], [548, 374], [600, 370], [648, 380], [660, 393], [630, 405], [575, 409], [535, 403]] as [number, number][],
      period: 114,
      offset: 0,
    },
    /** A launch off Tsim Sha Tsui East and Hung Hom. */
    launchEast: {
      waypoints: [[540, 318], [562, 303], [584, 290], [598, 292], [590, 305], [568, 318], [548, 330]] as [number, number][],
      period: 76,
      offset: 0,
    },
    /** A launch off West Kowloon, in front of ICC. */
    launchWest: {
      waypoints: [[296, 262], [330, 256], [362, 264], [360, 280], [328, 286], [298, 278]] as [number, number][],
      period: 57,
      offset: 0,
    },
  },
  /**
   * Yachts and pleasure boats at anchor watching the fireworks (review 6), in two clusters clear of every route:
   * off the Avenue of Stars, between the Kowloon shore and the fairway, and off Admiralty, between the fairway and
   * the Island shore, east of the Star Ferry. Map pixels, length in world units. At anchor they all lie roughly
   * the same way to the tide, bows east, and swing a few degrees over a couple of minutes.
   */
  spectators: [
    { px: [462, 322], kind: "motor", length: 6, color: 0xe8edf2, turn: 0.1 },
    { px: [478, 334], kind: "sail", length: 5.5, color: 0xe8edf2, turn: -0.12, dressed: true },
    { px: [494, 318], kind: "motor", length: 5, color: 0x24324a, turn: 0.05 },
    { px: [508, 331], kind: "sail", length: 6, color: 0xe8edf2, turn: 0.16 },
    { px: [524, 320], kind: "motor", length: 4.5, color: 0xe8edf2, turn: -0.08 },
    { px: [418, 396], kind: "sail", length: 5, color: 0x24324a, turn: 0.2, dressed: true },
    { px: [432, 401], kind: "motor", length: 6, color: 0xe8edf2, turn: -0.06 },
    { px: [450, 407], kind: "motor", length: 4.5, color: 0xe8edf2, turn: 0.12 },
    { px: [467, 404], kind: "sail", length: 5.5, color: 0xe8edf2, turn: -0.15 },
  ] as readonly { px: [number, number]; kind: "motor" | "sail"; length: number; color: number; turn: number; dressed?: boolean }[],
  /** How far a boat at anchor swings either way (radians), and how long a swing takes. */
  anchorSwing: 0.1,
  anchorSwingSeconds: 140,
} as const;

/** The Observation Wheel's turning parts (Session 2, review 2). */
export const WHEEL = {
  radius: 8,
  hubY: 10.4,
  rimZ: 0.7,
  gondolas: 20,
  /** Seconds for one full turn: slow and calm, like the real wheel's few turns a ride. */
  turnSeconds: 150,
} as const;

/**
 * The Symphony of Lights. Colours are the natural night palette: warm white, gold, green, red, a cool white-blue
 * and amber. No pink, magenta or teal. Every sweep takes tens of seconds and every colour change cross-fades.
 */
export const SYMPHONY = {
  palette: [0xfff0d0, 0xffc860, 0x4fd27a, 0xe8453c, 0xb8ccff, 0xffa040] as const,
  lasersPerRoof: 3,
  laserLength: 150,
  laserWidth: 2.4,
  /** Radians above the horizon, and how far either way they sweep (radians), how fast (radians a second). */
  laserElevation: 0.85,
  laserSweep: 0.7,
  laserSpeed: 0.22,
  searchLength: 210,
  searchWidth: 10,
  searchElevation: 0.22,
  searchSweep: 0.55,
  searchSpeed: 0.13,
  beamStrength: 0.5,
  outlineStrength: 0.85,
  fadeSeconds: 1.6,
} as const;

/** Fireworks over the middle of the harbour: about 26 seconds, from barges on the water. Natural colours only. */
export const FIREWORKS = {
  /** Where the barges are along the harbour: the whole stretch from Wan Chai to West Kowloon. */
  spanX: [-115, 85] as const,
  height: [86, 124] as const,
  colors: [0xffc860, 0xe8453c, 0x4fd27a, 0xfff2d8, 0xb8ccff, 0xffa040] as const,
  /** The main show: a volley of two to four shells every `volleyGap` seconds, then the finale. */
  mainSeconds: 17.5,
  volleyGap: [1.3, 2.0] as const,
  volleySize: [2, 4] as const,
  /** The finale: waves of shells right across the harbour, then a curtain of gold willows. */
  finaleWaves: 3,
  finaleShellsPerWave: 9,
  finaleWaveGap: 1.1,
  sparks: 190,
  /** How fast sparks leave a burst, by kind; a burst opens to about speed / 2.4 units across. */
  speed: { peony: 80, ring: 80, palm: 66, willow: 44 },
  flashSize: 120,
  sparkSize: [5.5, 9] as const,
} as const;

/**
 * Camera flashes from the spectator boats while the fireworks run (review 6): each boat on its own random
 * timetable, a flash every few seconds on average and more often during the finale, never two from one boat
 * closer than `minGap`. Each is a tiny white pop of a tenth of a second.
 */
export const CAMERA_FLASHES = {
  meanGap: 3.4,
  finaleMeanGap: 1.7,
  minGap: 0.8,
  /** No one photographs an empty sky: the first flashes come once the first shells have burst. */
  firstAfter: 2.6,
  seconds: 0.11,
  size: 13,
  color: 0xffffff,
  /** Where on the boat: height above the water. */
  height: 1.6,
} as const;

/**
 * The moon (review 6): a near-full supermoon, as on Christmas night 2026 (full on 24 December, about 98.5% lit on
 * the 25th). It rises in the east-north-east, which from Tsim Sha Tsui is behind the viewer's left shoulder, so
 * it is drawn in the eastern sky at the left of the view, low over the hills, where it can be seen. It stands at
 * the back of the view, so the hills, the skyline and the towers always stand in front of it. The disc and its
 * light on the water (a path of glints under it) are parts of the moving water layer: no draw call of their own.
 */
export const MOON = {
  /** The moon's centre as shares of the window's width and height, and its radius as a share of the height. */
  x: 0.155,
  y: 0.12,
  radius: 0.029,
  /** Brightness of the face (1 is full), and of the glow next to the limb; the glow reaches `glow` radii out. */
  face: 0.78,
  halo: 0.13,
  glow: 3.4,
  /** Lit share of the disc: a hair of shadow on the waning limb. */
  illuminated: 0.985,
  path: {
    glints: 80,
    /** Units of water from the far shore towards the viewer, and the path's half-width at its far and near ends. */
    length: 135,
    halfWidth: [0.8, 5.5] as const,
    brightness: [0.27, 0.05] as const,
    color: 0xffe8c4,
  },
} as const;

/**
 * Airliners crossing the sky above the harbour (review 7): one eastbound departure over the Island, climbing, one
 * westbound arrival over Kowloon, descending, at different heights and speeds. Each flies along the default
 * camera's horizontal, so it crosses the view level, in the strip of sky above the highest fireworks and well
 * above the drone show, then is gone for a while. World units; seconds.
 */
export const AIRCRAFT = {
  planes: [
    // Over the Island hills, climbing; in the default view it crosses about 25 to 50 px from the top.
    { name: "Eastbound departure", eastbound: true, z: -120, y: [80, 88] as const, crossSeconds: 56, period: 150, start: 14, scale: 1, landingLight: 0.55 },
    // High over Kowloon, nearer the viewer, descending; about 45 to 60 px from the top, above the sleigh.
    { name: "Westbound arrival", eastbound: false, z: 60, y: [268, 263] as const, crossSeconds: 72, period: 196, start: 86, scale: 1.15, landingLight: 1 },
  ] as readonly { name: string; eastbound: boolean; z: number; y: readonly [number, number]; crossSeconds: number; period: number; start: number; scale: number; landingLight: number }[],
  /** How far either side of the middle of the view a crossing starts and ends: well off screen. */
  reach: 340,
  /** White strobes: a double flash every `period` seconds. A red beacon: one flash every `beacon` seconds. */
  strobe: { period: 1.4, flash: 0.06, second: 0.16 },
  beacon: { period: 1.05, flash: 0.14 },
} as const;

/** Santa's sleigh: crosses the sky high over the Island hills now and then. */
export const SLEIGH = {
  periodSeconds: 95,
  /** First crossing this many seconds into each period. */
  startSeconds: 20,
  crossSeconds: 24,
  /** East (negative x) to west. */
  fromX: -240,
  toX: 240,
  height: 96,
  rise: 5,
  z: -92,
  scale: 1,
} as const;

/**
 * Christmas bulbs on the waterfront buildings of both shores (review 3): rooflines, corner strings and pictures in
 * lights. Points in world units, one draw call.
 */
export const FESTIVE = {
  colors: {
    red: 0xe83a3a,
    gold: 0xffc94a,
    green: 0x3fd36a,
    white: 0xfff0d0,
    warm: 0xffd9a0,
    amber: 0xffa040,
    /** Cool white for snowflakes, never blue enough to read as teal. */
    ice: 0xdce6ff,
  },
  /** Share of each Island row (0 by the water) that wears bulbs. */
  islandRowShare: [0.66, 0.46, 0.24] as readonly number[],
  /** Kowloon blocks this close to the water, and the share of them that wear bulbs. */
  kowloonFromWater: 36,
  kowloonShare: 0.5,
  minHeight: 7,
  roofSpacing: 1.0,
  roofBulb: 0.46,
  dropSpacing: 1.2,
  dropBulb: 0.38,
  /** Share of the decorated buildings with strings down their front corners, and with a picture on the front. */
  cornerShare: 0.4,
  motifShare: 0.85,
  /** A picture's grid cell, smallest and largest, in world units; it takes at most this share of the face's height. */
  motifCell: [0.75, 1.5] as const,
  motifShareOfFace: 0.8,
  motifMargin: 0.5,
  /** A picture's bulb radius, as a share of its cell. */
  motifBulb: 0.5,
  /** How often each picture is chosen, among those that fit the face. */
  motifWeights: { tree: 3, star: 2.5, wreath: 2, xmas: 2, noel: 1.6, xmasTall: 2, noelTall: 1.6, snowflake: 1.5, bell: 0.3, gift: 0.3 } as Record<string, number>,
  /**
   * Each bulb's soft glow is drawn this many times its radius across, and never smaller than `minPixels`, so the
   * pictures read at the default zoom.
   */
  halo: 1.7,
  minPixels: 3,
  /** How far in front of the wall the bulbs hang. */
  standOff: 0.16,
  /** Slow: a chase wave takes about 5 s to pass, a picture's glow about 7 s. */
  chaseRate: 1.2,
  motifRate: 0.9,
} as const;

/**
 * The light text down the harbour faces of Two IFC and ICC (review 5), as the real towers show it: large
 * characters stacked one above the next, drawn by the facade's own horizontal LED strips on the dark glass. A
 * page holds for a while, then the column scrolls up to the next. "MERRY XMAS" is two pages, so its letters stay
 * as large as the others.
 */
export const MARQUEE = {
  /** Each page, and the message it belongs to (for the dev tools). `♥` is the heart shape. */
  pages: [
    { message: "聖誕快樂", text: "聖誕快樂" },
    { message: "MERRY XMAS", text: "MERRY" },
    { message: "MERRY XMAS", text: "XMAS" },
    { message: "I ♥ HK", text: "I♥HK" },
  ] as readonly { message: string; text: string }[],
  heartColor: 0xe83a3a,
  /** LED columns across the face: one for each column of the 13-wide characters. */
  columns: 13,
  /** The text column is this many LED rows tall: five characters of 14 rows with 3 between them. */
  windowRows: 82,
  glyphGap: 3,
  pageGap: 10,
  /** Seconds a page holds still, and LED rows a second while it scrolls (eased in and out, so it glides). */
  holdSeconds: 7,
  rowsPerSecond: 12,
  /** The lit part of each LED row, as a share of the row pitch: the dark gaps between are the facade's strips. */
  barShare: 0.62,
  standOff: 0.12,
  brightness: 0.95,
  /** The unlit strips glow faintly, so the facade reads as a wall of LED strips. */
  unlit: 0.035,
  /** Where the text runs on each tower, in its own heights, the light colour, and how far into the loop it starts. */
  twoIfc: { bottom: 6.5, top: 55.5, color: 0xa8c0ff, phase: 0 },
  /** ICC's text starts above the Kowloon roofs in front of it, so the lowest character is not hidden. */
  icc: { bottom: 18, top: 70.5, color: 0xeef2ff, phase: 28 },
} as const;

/**
 * The Center (中環中心): neon lines round every few floors that slowly change colour, a wave of colour rising up
 * the tower. Only the approved palette: red, amber, gold, warm white, blue-white, blue and green. The order never
 * blends green into blue or blue into red, so no teal or magenta appears between them.
 */
export const CENTER_NEON = {
  sequence: [0xe83a3a, 0xffa040, 0xffc94a, 0xfff0d0, 0xc8d6ff, 0x5a78ff, 0xc8d6ff, 0xfff0d0, 0x3fd36a, 0xffc94a, 0xffa040] as readonly number[],
  /** Seconds each colour lasts; a full round is the sequence length times this. */
  stepSeconds: 4,
  /** How far behind the ring below each ring is, in steps, so the colour climbs the tower. */
  ringLag: 0.07,
  spacing: 0.3,
  radius: 0.17,
  brightness: 0.85,
} as const;

/**
 * Fireworks from the buildings (review 5). Two IFC fires fans from its crown and from both sides at many heights,
 * longer lower down, so together they draw a Christmas tree round the tower. Two Wan Chai towers near Central
 * Plaza fire small gold fans from their roofs.
 */
export const TOWER_FIREWORKS = {
  /** Seconds into the show of each Two IFC salvo, and of each Wan Chai rooftop fan. */
  twoIfcAt: [3, 9, 15, 19.2, 21.4] as readonly number[],
  rooftopAt: [5.5, 11.5, 16.5, 20.3, 22.5] as readonly number[],
  crown: { y: 84, streaks: 15, spread: 65, speed: 30, life: 1.8, colors: [0xe8453c, 0xffc860] as readonly number[] },
  /** Side fans: heights, top first; three streaks a side at these angles above the horizontal. */
  sideLevels: [70, 64, 58, 52, 46, 40, 34, 28, 22, 16] as readonly number[],
  sideAngles: [52, 28, 6] as readonly number[],
  sideSpeed: [12, 32] as const,
  sideLife: 1.8,
  sideColors: [0xfff2d8, 0xfff2d8, 0xffc860] as readonly number[],
  /** Seconds between one level and the next below it: the tree draws itself from the top down. */
  cascade: 0.05,
  rooftop: { streaks: 9, spread: 42, speed: 18, life: 1.5, color: 0xffc860 },
  /** Points behind each streak's head, and how far behind each is, in seconds. */
  tail: Array.from({ length: 14 }, (_, i) => (i + 1) * 0.034) as readonly number[],
  headSize: 4.6,
} as const;

/**
 * The drone show flown while the tree's light show is on: `count` drones over the open water east of the Tsim Sha
 * Tsui tip, flying a Christmas tree, a star, a snowflake, a heart and "MERRY CHRISTMAS" in turn. It sits low over
 * the water, on the Kowloon side of the harbour, so the default view sees it against the dark water: higher up it
 * would sit in front of the lit Island skyline, and further out it would sit in front of the junk's red sails.
 * The base is above the cruise ship's funnel, so the ship can pass underneath.
 */
export const DRONES = {
  count: 256,
  centre: [-92, 15] as const,
  base: 16,
  /** Where they take off from and land: a grid of pads on the water under the show. */
  launch: [-92, 15] as const,
  /** Each light's radius, in world units. */
  size: 0.5,
  brightness: 1.15,
  reflection: 0.34,
  /**
   * A true mirror image of the show would land on the Kowloon shore in the default view, so it is drawn squashed
   * to this share of its height, as a glimmer on the water in front of the drones (as the fireworks are).
   */
  reflectionSquash: 0.42,
  /** Letter grid cell for "MERRY CHRISTMAS". */
  textCell: 1.3,
  liftSeconds: 7,
  holdSeconds: 6.5,
  morphSeconds: 3.6,
  landSeconds: 5,
  /** Share of a flight over which the drones set off one after another. */
  liftStagger: 0.4,
  morphStagger: 0.25,
} as const;

/** The Peak Tram: up and down its track, pausing at each end. */
export const TRAM = { rideSeconds: 40, pauseSeconds: 12 } as const;

/** Falling snow (Session 2): one draw call of soft points over the whole harbour. */
export const SNOW = {
  count: 16000,
  /**
   * The box the snow falls through: x and z half-extents round its centre, and the heights it falls between. It is
   * big enough that the sky is full of snow at every camera angle the orbit allows, down to 24 degrees and out to
   * zoom 0.7.
   */
  centre: [0, -30] as const,
  halfX: 400,
  halfZ: 380,
  top: 160,
  bottom: -1,
  /** World units per second, for the slowest and the fastest flakes. */
  fallSpeed: [2.2, 3.6] as const,
  /** Side-to-side drift, in world units. */
  sway: 1.4,
  /** Flake size in CSS pixels at zoom 1. */
  size: [2.0, 3.8] as const,
  color: 0xdfe6f2,
  opacity: 0.85,
} as const;

/** The tree light show (Session 2). */
export const TREE_SHOW = {
  /** Seconds each pattern plays before the next one. */
  patternSeconds: 7,
  /** Seconds to fade the show in, and out again back to the calm lights. */
  fadeSeconds: 0.6,
  sparkles: 44,
  glowColor: 0xffc870,
  /** The invisible hit area: a cylinder this wide and tall round the tree. */
  hitRadius: 9,
  hitHeight: 16,
  /** Any click this close to the middle of the tree on screen counts too, so it is easy at every zoom. */
  hitMinScreenPx: 26,
} as const;

/** Music (Session 2): a soft music-box tune, synthesised with WebAudio. Off until the user turns it on. */
export const MUSIC = {
  /** Master volume, 0 to 1. Kept modest: a single note peaks under a tenth of full scale. */
  volume: 0.25,
  /** Seconds per eighth note. Silent Night in 6/8 at a calm pace. */
  eighth: 0.34,
  /** Peak level of a firework's thump, before the master volume: soft, under the music. */
  fireworkLevel: 0.35,
} as const;

export const CAMERA = {
  /** Horizontal angle of the camera around the scene. 0 looks straight across the harbour. */
  azimuthDeg: -7,
  /** A high oblique aerial view: high enough to see both shores and down into the harbour. */
  elevationDeg: 46,
  /** How far the camera sits from its target. With an orthographic camera this only has to clear the scene. */
  distance: 520,
  near: 1,
  far: 1700,
  /** World units visible from top to bottom at zoom 1. */
  viewHeight: 228,
  /** Moves the frame up from the orbit centre, so the orbit centre can sit mid-harbour while the skyline fits. */
  frameShift: 14,
  /** On a narrow window the view widens so at least this much of the harbour is visible. */
  minViewWidth: 260,
  /** Where the camera looks at start: the middle of the harbour. */
  target: [0, 0, -36] as const,
  zoomMin: 0.7,
  zoomMax: 4,
  /** Lowest and highest elevation the user can orbit to. The camera never goes near the water plane. */
  minElevationDeg: 24,
  maxElevationDeg: 62,
  /** The user can swing this far left and right of straight-on. */
  maxAzimuthDeg: 62,
  /**
   * Panning (right-drag, or two-finger drag on touch) slides the orbit centre over the ground. It is kept where the
   * harbour cannot be lost off-screen: along the harbour within `maxX` of its middle, and never so far inland that
   * the nearest shore sits more than `keepWater` of the way from the middle of the frame to its edge, at the
   * current zoom and angle. Zoomed in, the frame is small, so the centre stays close to the water; zoomed out, it
   * can roam further inland.
   */
  pan: {
    /** Furthest the orbit centre may go east (negative x) or west along the harbour. */
    maxX: 250,
    /** Panning along the harbour stops when the side of the frame reaches this far from the middle: the scenery ends at 380. */
    edgeX: 370,
    /** How far from the middle of the frame towards its edge the nearest shore may sit at the pan limit. */
    keepWater: 0.45,
    /** And never further than this towards the Island hills (-z) or into Kowloon (+z) from the start, so the frame stays on built scenery. */
    maxSouth: 150,
    maxNorth: 200,
    /** The camera stays at least this high above the water, whatever the pan and orbit. */
    minCameraHeight: 150,
    /** 1 moves the ground with the mouse, across the screen. */
    speed: 1,
  },
} as const;

/** Cap on the device pixel ratio. A 2x laptop screen would otherwise draw four times the pixels. */
export const MAX_PIXEL_RATIO = 1.5;

/**
 * A natural night palette: deep blue sky and water, dark navy buildings, warm yellow-white windows,
 * white and gold on the landmarks, green on the Star Ferry, red, gold and green on the Christmas decorations.
 */
export const COLORS = {
  skyTop: 0x03060f,
  skyMid: 0x07102a,
  skyHorizon: 0x142446,
  fog: 0x0e1a34,

  waterNear: 0x050d22,
  waterFar: 0x0e2148,
  /** Dark neutral ground, warmer and greyer than the water, so land and harbour read apart. */
  land: 0x14161d,
  quay: 0x262a36,

  /** Building bodies: dark and only faintly blue. The lit windows carry the night look, not the walls. */
  buildings: [0x2a2f3e, 0x2e3343, 0x323848, 0x272c3a, 0x363c4d, 0x2c3141],
  /** Roofs are within a shade of the bodies, so the city does not read as a toy model from above. */
  buildingTop: 0x1d2029,
  landmark: 0x2a3040,
  /** Bank of China Tower reads lighter than its neighbours, like its silver-blue glass. */
  bankOfChina: 0x3a4660,
  ifc: 0x3a4152,
  icc: 0x323a4e,
  roofMetal: 0x20232c,

  hillNear: 0x1a2236,
  hillFar: 0x222c46,

  paving: [0x1c1e26, 0x21232c],
  kerb: 0x30343f,
  metal: 0x0a0e1a,
  plaza: 0x2c2e38,

  clockCream: 0xdccf9e,
  clockCreamShade: 0xb5a97e,
  clockRoof: 0x4a5a74,
  clockBody: 0x0a0e1a,
  clockTrim: 0xb8ae86,
  clockFace: 0xf0e6c0,

  /** Warm stone and cream for the Cultural Centre and the Peninsula. */
  stone: 0xb0a47c,
  cream: 0xd8ceb0,

  treeFoliage: [0x2a8a4a, 0x309a52, 0x237a40],
  treeTrunk: 0x4a3a28,
  treePlanter: 0x3a4a60,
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
  /** Dim and grey: it is what lights the roofs, and a bright blue sky light made them read as blue plastic. */
  hemiSky: 0x3c4458,
  hemiGround: 0x0c0d12,
  hemiIntensity: 1.3,
  /** Moon, behind the far shore, so the skyline faces stay dark and the water catches glints. */
  moonColor: 0xc8d4f0,
  moonIntensity: 2.0,
  moonPosition: [-90, 70, -180] as const,
  /** A dim fill from the camera side so building faces keep a hint of form. */
  fillColor: 0x9aa0b8,
  fillIntensity: 2.4,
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
  treeLights: 110,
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
  color: 0x6a7ca2,
  /** How far behind the farthest hills the haze wall stands. */
  behindHills: 10,
  halfWidth: 900,
} as const;
