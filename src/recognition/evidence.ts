import type { NameIndex, NameMatch } from './nameIndex';

/** One recognised line of text; cx/cy is its centre, in image pixels. */
export interface TextLine {
  text: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export interface TitleHit extends NameMatch {
  line: TextLine;
}

/** Finds the card title: the topmost line that matches a real card name. */
export function findTitle(lines: TextLine[], index: NameIndex): TitleHit | undefined {
  if (!lines.length) return undefined;
  const top = Math.min(...lines.map((l) => l.cy));
  const bottom = Math.max(...lines.map((l) => l.cy));
  // Rules text can mention other cards, so only trust the upper part of the text.
  const limit = top + (bottom - top) * 0.35;
  for (const line of [...lines].sort((a, b) => a.cy - b.cy)) {
    if (line.cy > limit) break;
    const m = index.match(line.text);
    if (m) return { ...m, line };
  }
  return undefined;
}

/** Lines in the bottom part of the card, where set code, number and artist are printed. */
export function footerLines(lines: TextLine[], title: TextLine): string[] {
  const below = lines.filter((l) => l.cy > title.cy);
  if (!below.length) return [];
  const bottom = Math.max(...below.map((l) => l.cy));
  const limit = title.cy + (bottom - title.cy) * 0.8;
  return below.filter((l) => l.cy >= limit).map((l) => l.text);
}
