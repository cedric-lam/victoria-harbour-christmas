/**
 * The lettering for the scrolling light bands on Two IFC and ICC, as grids of LEDs 14 rows tall, top row first.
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

/** One column of the strip: which of the 14 LEDs are lit, and in what colour. */
export interface MarqueeColumn {
  readonly on: readonly boolean[];
  readonly color: number;
}

function columns(glyph: readonly string[], color: number): MarqueeColumn[] {
  const w = glyph[0]!.length;
  return Array.from({ length: w }, (_, c) => ({ on: glyph.map((row) => row[c] === "X"), color }));
}

const blank = (n: number): MarqueeColumn[] => Array.from({ length: n }, () => ({ on: Array(MARQUEE_ROWS).fill(false), color: 0 }));

/** A message as columns: Chinese characters, Latin letters, spaces, and `♥` for the heart shape. */
export function messageColumns(text: string, color: number, heart: number): MarqueeColumn[] {
  const out: MarqueeColumn[] = [];
  for (const ch of text) {
    if (ch === " ") out.push(...blank(6));
    else if (ch === "♥") out.push(...columns(HEART, heart), ...blank(3));
    else if (HANZI[ch]) out.push(...columns(HANZI[ch]!, color), ...blank(3));
    else if (LATIN[ch]) out.push(...columns(double(LATIN[ch]!), color), ...blank(2));
    else throw new Error(`no marquee glyph for ${ch}`);
  }
  return out;
}

/** The whole loop of messages, each followed by a gap, so they come round one after another. */
export function marqueeStrip(messages: readonly { text: string; color: number }[], heart: number, gap: number): MarqueeColumn[] {
  return messages.flatMap((m) => [...messageColumns(m.text, m.color, heart), ...blank(gap)]);
}
