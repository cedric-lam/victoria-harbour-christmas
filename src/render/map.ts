/**
 * The real harbour, traced from a map of Victoria Harbour (OpenStreetMap, north up, 1024 x 594 pixels).
 *
 * Every coordinate here is a pixel on that map: (mx, my) with mx to the right (east) and my down (south).
 * The coastline was traced by eye and simplified into a few dozen corners per shore, so the harbour is a
 * low-poly polygon, not a smooth curve. Land and water are built from these corners, so the outline of the
 * harbour seen from above is the outline on the map.
 *
 * Calibration. The map is about 9.4 metres per pixel. Labelled places pin it to real coordinates:
 *   x = 445 + (longitude - 114.1688) * 10950       y = 300 - (latitude - 22.2935) * 11806
 * where (445, 300) is the Star Ferry pier at the tip of Tsim Sha Tsui. For example North Point
 * (114.200 E, 22.2915 N) comes out at (786, 324) and the map labels it at (770, 320); Kowloon Station
 * (114.1612 E, 22.3045 N) comes out at (362, 170), on the blue station square at (375, 165).
 */

/** World units per map pixel. The scene is compressed: the real harbour is about 9 m per pixel, a world unit is 17 m. */
export const MAP_SCALE = 0.55;
/** The map pixel that is the world origin: the tip of Tsim Sha Tsui. */
export const MAP_ORIGIN = { x: 445, y: 300 } as const;
/** The size of the map the trace was made on, used by the top-down comparison view. */
export const MAP_SIZE = { width: 1024, height: 594 } as const;

export type MapPoint = readonly [number, number];

/**
 * The south edge of the Kowloon landmass, west to east: the harbour's north shore.
 * West Kowloon (the reclamation that juts out), the Tsim Sha Tsui peninsula, Hung Hom and the Kai Tak runway.
 */
export const KOWLOON_COAST: readonly MapPoint[] = [
  [130, -400], // the west coast of Kowloon runs north, off the map
  [205, -130],
  [236, 60],
  [246, 160],
  [250, 235], // West Kowloon: the reclamation juts out here, its south-west corner
  [290, 236],
  [330, 235], // its south-east corner
  [346, 229], // the inlet between West Kowloon and Tsim Sha Tsui
  [372, 238],
  [384, 262], // Ocean Terminal and Harbour City: the west coast of the peninsula
  [392, 284],
  [414, 292],
  [432, 301], // the Star Ferry pier
  [462, 304], // the clock tower and the Cultural Centre: the tip
  [500, 302], // Avenue of Stars
  [520, 296], // K11 MUSEA
  [538, 276], // Tsim Sha Tsui East
  [552, 250],
  [562, 224],
  [592, 215], // Hung Hom
  [625, 213],
  [665, 206],
  [694, 189], // Hung Hom Bay
  [707, 150],
  [718, 95],
  [728, 30], // To Kwa Wan: the shore turns north along Kowloon Bay
  [738, -60],
  [748, -400],
];

/** The Kai Tak runway: a long strip of land out into Kowloon Bay, from its root to its tip (the cruise terminal). */
export const KAI_TAK_RUNWAY = { root: [806, -6], tip: [1006, 166], halfWidth: 11 } as const;

/**
 * The north edge of Hong Kong Island, west to east: Kennedy Town, Sheung Wan, Central, Admiralty, Wan Chai,
 * Causeway Bay (and its typhoon shelter), then the shore turns north-east to North Point and Quarry Bay.
 */
export const ISLAND_COAST: readonly MapPoint[] = [
  [-100, 342],
  [0, 348], // Kennedy Town
  [70, 352],
  [140, 358], // Sai Ying Pun
  [200, 366],
  [250, 373], // Sheung Wan
  [290, 380],
  [322, 386],
  [330, 390], // Two IFC: the Central reclamation juts out
  [348, 384],
  [362, 386], // the Central piers and the Observation Wheel
  [378, 396],
  [392, 404],
  [410, 414], // Admiralty
  [432, 420],
  [455, 418],
  [478, 408],
  [495, 402], // the Wan Chai reclamation and the Convention Centre
  [512, 410],
  [532, 424],
  [560, 432], // Causeway Bay
  [590, 434],
  [618, 432],
  [645, 424],
  [670, 408],
  [690, 385],
  [708, 358],
  [728, 332], // the shore turns north-east
  [752, 315], // North Point
  [790, 300],
  [830, 291],
  [880, 291], // Quarry Bay
  [940, 310],
  [1000, 333],
  [1070, 352],
];

/**
 * Where the landmarks stand on the map, in map pixels. Placed with the calibration above from their real
 * coordinates, then nudged onto the traced shore where the trace is a few pixels off.
 */
export const LANDMARK_PX = {
  // Tsim Sha Tsui peninsula, Kowloon. The clock tower and the tree stand on the tip, facing the Island.
  clockTower: [462, 291],
  tree: [440, 284],
  // Along the waterfront east of the clock tower: the Cultural Centre, then Victoria Dockside (K11 MUSEA on the
  // promenade, the Rosewood tower behind it). The Peninsula stands across Salisbury Road, north of the Cultural Centre.
  culturalCentre: [482, 295],
  k11Musea: [514, 284],
  rosewood: [527, 272],
  peninsulaHotel: [485, 263],
  harbourCity: [402, 253],
  // West Kowloon: ICC, directly across the harbour from Two IFC.
  icc: [355, 172],
  // Hong Kong Island.
  twoIfc: [328, 396],
  oneIfc: [347, 409],
  observationWheel: [364, 392],
  bankOfChina: [363, 467],
  // East of Bank of China: Cheung Kong Center II on Harcourt Road, nearer the water, and The Henderson on Murray
  // Road behind it. Both are moved east of their real places (by about 160 m and 180 m) so that neither stands in
  // front of Bank of China, or of each other, from the default view.
  henderson: [391, 458],
  cheungKongCenterII: [382, 441],
  centralPlaza: [492, 466],
  // The Convention and Exhibition Centre's harbour wing, on the Wan Chai reclamation in front of Central Plaza. It
  // is built along the traced shore from here, so this is the middle of its front.
  conventionCentre: [494, 414],
  // The Center, 99 Queen's Road Central, west of Two IFC.
  theCenter: [291, 404],
  victoriaPeak: [235, 508],
  // The Peak Tower at Victoria Gap, from its real coordinates. Only its x (longitude) is used: the scene's hills are
  // pressed towards the shore, so it stands on the scene's Peak rather than this far inland.
  peakTower: [239, 562],
  // The Star Ferry crosses from the pier at the tip to the Central piers. This is the middle of its route.
  ferryMid: [396, 346],
  // The two Star Ferry piers, on the water's edge: Tsim Sha Tsui, west of the clock tower, and Central Pier 7,
  // just west of the Observation Wheel.
  ferryPierTst: [432, 301],
  ferryPierCentral: [349, 384],
} as const satisfies Record<string, MapPoint>;

/**
 * The real longitude and latitude of each landmark. `geoToMap` turns them into map pixels with the calibration
 * above, so the placed positions can be checked against the real ones. The two differ by a few pixels where the
 * trace is rough, and by more where two buildings would overlap at this scale: the scene's buildings are about
 * twice as wide, for their real size, as the map pixels they stand on, so crowded places are spread a little.
 */
export const LANDMARK_GEO = {
  clockTower: [114.1695, 22.2939],
  tree: [114.169, 22.2935],
  culturalCentre: [114.1704, 22.2938],
  k11Musea: [114.1746, 22.2935],
  peninsulaHotel: [114.1722, 22.2953],
  // The middle of the complex, which runs along the west coast from the Gateway to Ocean Terminal.
  harbourCity: [114.1648, 22.2972],
  // Rosewood Hong Kong, in the Victoria Dockside tower (the tower's office floors are K11 ATELIER).
  rosewood: [114.17581, 22.2947],
  icc: [114.16, 22.3037],
  twoIfc: [114.1582, 22.2855],
  oneIfc: [114.1593, 22.2848],
  observationWheel: [114.161, 22.2865],
  bankOfChina: [114.1613, 22.2791],
  centralPlaza: [114.1731, 22.2795],
  conventionCentre: [114.1733, 22.2834],
  theCenter: [114.1547, 22.2847],
  henderson: [114.1621333, 22.2801722],
  // An estimate: no published coordinates were found for 10 Harcourt Road (the former Hutchison House), so this is
  // read off the map, on Harcourt Road just north of The Henderson.
  cheungKongCenterII: [114.1617, 22.281],
  victoriaPeak: [114.1496, 22.2759],
  peakTower: [114.14996, 22.27133],
} as const satisfies Record<string, readonly [number, number]>;

/**
 * The Avenue of Stars: the promenade along the water from the Cultural Centre's east end (map x 500) to the
 * InterContinental Grand Stanford in Tsim Sha Tsui East (map x 560), as world x. East is smaller x.
 */
export const AVENUE_OF_STARS = { fromX: (MAP_ORIGIN.x - 500) * MAP_SCALE, toX: (MAP_ORIGIN.x - 560) * MAP_SCALE } as const;

/** Landmarks whose real position is an estimate, not a published coordinate. */
export const APPROXIMATE_GEO: ReadonlySet<keyof typeof LANDMARK_GEO> = new Set(["cheungKongCenterII"]);

/** A longitude and latitude as a map pixel, using the calibration at the top of this file. */
export function geoToMap(lon: number, lat: number): MapPoint {
  return [445 + (lon - 114.1688) * 10950, 300 - (lat - 22.2935) * 11806];
}

/** A map pixel as a world position: x to the right of the default view (west), z towards the camera (north). */
export function toWorld(mx: number, my: number): { x: number; z: number } {
  return { x: (MAP_ORIGIN.x - mx) * MAP_SCALE, z: (MAP_ORIGIN.y - my) * MAP_SCALE };
}

/** A world position as a map pixel. The inverse of `toWorld`. */
export function toMap(x: number, z: number): { mx: number; my: number } {
  return { mx: MAP_ORIGIN.x - x / MAP_SCALE, my: MAP_ORIGIN.y - z / MAP_SCALE };
}
