import { describe, expect, it } from 'vitest';
import { type Bitmap, bestArt, cardSignature, estimateCard, estimateOutlines, type Rect, scoreArt } from '../src/recognition/artMatch';
import { shrinkFrame } from '../src/recognition/shrinkFrame';

/** A smooth pseudo-random picture; different seeds give different "artworks". */
function picture(seed: number, width = 146, height = 204): Bitmap {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const u = x / width;
      const v = y / height;
      for (let c = 0; c < 3; c++) {
        data[i + c] = 128 + 60 * Math.sin(seed * 1.7 + u * (5 + seed) + c) + 60 * Math.cos(seed * 2.3 + v * (7 + seed * 2) - c * 2);
      }
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Pastes the card into a larger, dimmer, colour-shifted photo. */
function photograph(card: Bitmap, scale: number, ox: number, oy: number): Bitmap {
  const width = 480;
  const height = 640;
  const data = new Uint8Array(width * height * 4).fill(40);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cx = Math.floor((x - ox) / scale);
      const cy = Math.floor((y - oy) / scale);
      if (cx < 0 || cy < 0 || cx >= card.width || cy >= card.height) continue;
      const i = (y * width + x) * 4;
      const j = (cy * card.width + cx) * 4;
      data[i] = card.data[j] * 0.7 + 20;
      data[i + 1] = card.data[j + 1] * 0.65 + 10;
      data[i + 2] = card.data[j + 2] * 0.5 + 10;
    }
  }
  return { width, height, data };
}

const match = (photo: Bitmap, outline: Rect, arts: Bitmap[]) => bestArt(scoreArt(photo, [outline], arts.map(cardSignature)));

describe('artwork comparison', () => {
  const arts = [1, 2, 3, 4].map((s) => picture(s));
  it('finds the right art despite dim, tinted light and a misplaced outline', () => {
    arts.forEach((art, i) => {
      const photo = photograph(art, 2.4, 60, 50);
      const outline = { x: 60 + 12, y: 50 - 10, width: 146 * 2.4 * 1.05, height: 204 * 2.4 * 1.05 };
      expect(match(photo, outline, arts)).toEqual({ index: i, clear: true });
    });
  });
  it('refuses to guess when the art is not among the candidates', () => {
    expect(match(photograph(picture(9), 2.4, 60, 50), { x: 60, y: 50, width: 350, height: 490 }, arts)?.clear).toBe(false);
  });
  it('refuses to guess between identical candidates', () => {
    expect(match(photograph(arts[0], 2.4, 60, 50), { x: 60, y: 50, width: 350, height: 490 }, [arts[0], arts[0]])?.clear).toBe(false);
  });
  it('estimates the outline from the text', () => {
    const r = estimateCard({ cx: 200, cy: 70, w: 200 }, 945);
    expect(r?.height).toBeCloseTo(1000);
    expect(r?.y).toBeCloseTo(0);
  });
  it('uses the type line when the small print was not read', () => {
    const title = { text: 'Sol Ring', cx: 200, cy: 70, w: 200 };
    const [r] = estimateOutlines(title, [title, { text: 'Artifact', cx: 180, cy: 590, w: 100 }, { text: 'Add two mana.', cx: 300, cy: 700, w: 300 }]);
    expect(r.height).toBeCloseTo(1000);
  });
});

describe('camera frame', () => {
  // Upright 2x4 picture whose red value is its position: 0 1 / 2 3 / 4 5 / 6 7
  const upright = [[0, 1], [2, 3], [4, 5], [6, 7]];
  /** Stores the picture the way a sensor does, with padding at the end of each row. */
  const store = (rows: number[][], pad: number) => {
    const stride = rows[0].length * 4 + pad;
    const data = new Uint8Array(stride * rows.length);
    for (const [y, row] of rows.entries()) for (const [x, v] of row.entries()) data.set([v, 100, 200, 255], y * stride + x * 4);
    return { data, width: rows[0].length, height: rows.length, stride };
  };
  const turnCw = (rows: number[][]) => rows[0].map((_, x) => rows.map((r) => r[x]).reverse());
  it.each([
    ['up', upright],
    ['right', turnCw(upright)],
    ['down', turnCw(turnCw(upright))],
    ['left', turnCw(turnCw(turnCw(upright)))],
  ])('is turned upright from "%s"', (orientation, rows) => {
    const f = store(rows, 8);
    const out = shrinkFrame(f.data, f.width, f.height, f.stride, orientation, false, 2);
    expect([out.width, out.height]).toEqual([2, 4]);
    expect([...out.data].filter((_, i) => i % 4 === 0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect([...out.data.slice(0, 4)]).toEqual([0, 100, 200, 255]);
  });
});
