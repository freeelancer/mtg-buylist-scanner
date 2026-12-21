import { describe, expect, it } from 'vitest';
import { type Bitmap, estimateCard, matchArt } from '../src/recognition/artMatch';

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

describe('artwork comparison', () => {
  const arts = [1, 2, 3, 4].map((s) => picture(s));
  it('finds the right art despite dim, tinted light and a misplaced outline', () => {
    arts.forEach((art, i) => {
      const photo = photograph(art, 2.4, 60, 50);
      const outline = { x: 60 + 12, y: 50 - 10, width: 146 * 2.4 * 1.05, height: 204 * 2.4 * 1.05 };
      expect(matchArt(photo, outline, arts)).toBe(i);
    });
  });
  it('refuses to guess when the art is not among the candidates', () => {
    expect(matchArt(photograph(picture(9), 2.4, 60, 50), { x: 60, y: 50, width: 350, height: 490 }, arts)).toBeUndefined();
  });
  it('refuses to guess between identical candidates', () => {
    expect(matchArt(photograph(arts[0], 2.4, 60, 50), { x: 60, y: 50, width: 350, height: 490 }, [arts[0], arts[0]])).toBeUndefined();
  });
  it('estimates the outline from the text', () => {
    const r = estimateCard({ cx: 200, cy: 70, w: 200 }, 945);
    expect(r?.height).toBeCloseTo(1000);
    expect(r?.y).toBeCloseTo(0);
  });
});
