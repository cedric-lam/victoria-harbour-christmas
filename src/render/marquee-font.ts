/**
 * The lettering for the light text on Two IFC and ICC, as grids of LEDs 14 rows tall, top row first, stacked
 * one character above the next.
 * The Chinese characters are drawn by hand on a 13 by 14 grid (there are no font files in the project, and a
 * system font would look different on every machine). The Latin letters are a 5 by 7 font drawn at double size,
 * so their strokes are as bold as the characters'. The heart is a shape, not a character.
 */

export const MARQUEE_ROWS = 14;

/** 聖誕快樂, Merry Christmas in traditional Chinese, as used in Hong Kong. */
const HANZI: Record<string, readonly string[]> = {
  聖: [
    "XXXXXX.......",
    ".X..X..XXXXXX",
    ".XXXX..X....X",
    ".X..X..X....X",
    ".XXXX..X....X",
    ".X..X..XXXXXX",
    "XXXXXX.......",
    ".............",
    ".XXXXXXXXXXX.",
    "......X......",
    "......X......",
    "..XXXXXXXXX..",
    "......X......",
    "XXXXXXXXXXXXX",
  ],
  誕: [
    ".X.........X.",
    "XXXX....XXXX.",
    ".....XXX..X..",
    "XXX....X..X..",
    "......X...XXX",
    "XXX..XXX..X..",
    ".......XX.X..",
    "XXX...X.X.X..",
    "X.X..X..XXXXX",
    "X.X...X......",
    "XXX....XX....",
    ".........XXXX",
    ".............",
    ".............",
  ],
  快: [
    ".X.....X.....",
    ".X..XXXXXXX..",
    ".XX....X..X..",
    "XX.....X..X..",
    "XX.....X..X..",
    ".X.....X..X..",
    ".X..XXXXXXXXX",
    ".X.....X.....",
    ".X....X.X....",
    ".X....X..X...",
    ".X...X....X..",
    ".X..X......X.",
    ".X.X........X",
    ".X...........",
  ],
  樂: [
    ".X....X....X.",
    "X....XXX..X..",
    ".X...X.X...X.",
    "X.X..XXX..X.X",
    "XXX..X.X..XXX",
    ".....XXX.....",
    "......X......",
    "XXXXXXXXXXXXX",
    "......X......",
    ".....XXX.....",
    "....X.X.X....",
    "...X..X..X...",
    "..X...X...X..",
    ".X....X....X.",
  ],
};

const LATIN: Record<string, readonly string[]> = {
  M: ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
  E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
  R: ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  X: ["X...X", "X...X", ".X.X.", "..X..", ".X.X.", "X...X", "X...X"],
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  S: [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
  I: [".XXX.", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  K: ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
};

/** A heart, 12 wide, centred in the 14 rows. */
const HEART: readonly string[] = [
  "............",
  "............",
  ".XXX....XXX.",
  "XXXXX..XXXXX",
  "XXXXXXXXXXXX",
  "XXXXXXXXXXXX",
  "XXXXXXXXXXXX",
  ".XXXXXXXXXX.",
  "..XXXXXXXX..",
  "...XXXXXX...",
  "....XXXX....",
  ".....XX.....",
  "............",
  "............",
];

function double(rows: readonly string[]): string[] {
  return rows.flatMap((r) => {
    const wide = [...r].map((c) => c + c).join("");
    return [wide, wide];
  });
}

/** Every character is drawn in a cell this many LEDs wide (narrower ones centred in it). */
export const MARQUEE_COLUMNS = 13;

/** One LED row of a column of text: which of the 13 LEDs are lit, and in what colour. */
export interface MarqueeRow {
  readonly on: readonly boolean[];
  readonly color: number;
}

const blankRows = (n: number): MarqueeRow[] =>
  Array.from({ length: n }, () => ({ on: Array<boolean>(MARQUEE_COLUMNS).fill(false), color: 0 }));

function glyphRows(glyph: readonly string[], color: number): MarqueeRow[] {
  const w = glyph[0]!.length;
  const left = Math.floor((MARQUEE_COLUMNS - w) / 2);
  return glyph.map((row) => ({
    on: Array.from({ length: MARQUEE_COLUMNS }, (_, c) => row[c - left] === "X"),
    color,
  }));
}

function glyphFor(ch: string, color: number, heart: number): MarqueeRow[] {
  if (ch === "♥") return glyphRows(HEART, heart);
  if (HANZI[ch]) return glyphRows(HANZI[ch]!, color);
  if (LATIN[ch]) return glyphRows(double(LATIN[ch]!), color);
  throw new Error(`no marquee glyph for ${ch}`);
}

/** A page of text stacked top to bottom, one character above the next, `gap` blank rows between them. */
export function stackedRows(text: string, color: number, heart: number, gap: number): MarqueeRow[] {
  const out: MarqueeRow[] = [];
  [...text].forEach((ch, i) => {
    if (i > 0) out.push(...blankRows(gap));
    out.push(...glyphFor(ch, color, heart));
  });
  return out;
}

export { blankRows };
