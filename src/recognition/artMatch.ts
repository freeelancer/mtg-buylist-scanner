/** Compares the artwork in a photo with candidate thumbnails. */
export interface Bitmap {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8Array;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const GRID = 14;
/** Where the art sits on a normal card frame, as fractions of the card. */
const ART: Rect = { x: 0.1, y: 0.13, width: 0.8, height: 0.4 };

/** Average colour per grid cell, brightness- and contrast-normalised per channel. */
export function signature(image: Bitmap, rect: Rect): Float32Array {
  const out = new Float32Array(GRID * GRID * 3);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const x0 = rect.x + (rect.width * gx) / GRID;
      const y0 = rect.y + (rect.height * gy) / GRID;
      const sum = [0, 0, 0];
      let n = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const x = Math.floor(x0 + (rect.width / GRID) * ((sx + 0.5) / 4));
          const y = Math.floor(y0 + (rect.height / GRID) * ((sy + 0.5) / 4));
          if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
          const i = (y * image.width + x) * 4;
          sum[0] += image.data[i];
          sum[1] += image.data[i + 1];
          sum[2] += image.data[i + 2];
          n++;
        }
      }
      for (let c = 0; c < 3; c++) out[(gy * GRID + gx) * 3 + c] = n ? sum[c] / n : 0;
    }
  }
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = c; i < out.length; i += 3) mean += out[i];
    mean /= GRID * GRID;
    let variance = 0;
    for (let i = c; i < out.length; i += 3) variance += (out[i] - mean) ** 2;
    const dev = Math.sqrt(variance) || 1;
    for (let i = c; i < out.length; i += 3) out[i] = (out[i] - mean) / dev;
  }
  return out;
}

const correlate = (a: Float32Array, b: Float32Array) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum / 3; // three channels, each contributing at most 1
};

const artRect = (card: Rect): Rect => ({
  x: card.x + ART.x * card.width,
  y: card.y + ART.y * card.height,
  width: ART.width * card.width,
  height: ART.height * card.height,
});

/**
 * Index of the best-matching candidate, or undefined when no candidate clearly wins.
 * The card outline is only estimated from its text, so small offsets are searched too.
 */
export function matchArt(photo: Bitmap, card: Rect, candidates: Bitmap[]): number | undefined {
  const targets = candidates.map((c) => signature(c, artRect({ x: 0, y: 0, width: c.width, height: c.height })));
  const scores = targets.map(() => -1);
  for (const scale of [0.92, 1, 1.08]) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const width = card.width * scale;
        const height = card.height * scale;
        const moved = {
          x: card.x + (card.width - width) / 2 + dx * 0.03 * card.width,
          y: card.y + (card.height - height) / 2 + dy * 0.025 * card.height,
          width,
          height,
        };
        const sig = signature(photo, artRect(moved));
        targets.forEach((t, i) => {
          scores[i] = Math.max(scores[i], correlate(sig, t));
        });
      }
    }
  }
  const order = scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s);
  if (!order.length || order[0].s < 0.5) return undefined;
  if (order[1] && order[0].s - order[1].s < 0.1) return undefined;
  return order[0].i;
}

/** Estimates the card outline from the title line and the lowest line of small print. */
export function estimateCard(title: { cx: number; cy: number; w: number }, bottomCy: number): Rect | undefined {
  const span = bottomCy - title.cy;
  if (span <= 0) return undefined;
  const height = span / 0.875; // title sits ~7% down, the artist line ~94.5% down
  const width = height * (63 / 88);
  return { x: title.cx - title.w / 2 - width * 0.08, y: title.cy - height * 0.07, width, height };
}
