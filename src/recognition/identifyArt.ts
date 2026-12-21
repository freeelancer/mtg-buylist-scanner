import { decode } from 'jpeg-js';
import { cardImage } from '../catalog/cardImage';
import type { Printing } from '../types';
import { type Bitmap, bestArt, cardSignature, estimateOutlines, scoreArt } from './artMatch';
import type { TextLine } from './evidence';
import { distinctArts } from './rankPrintings';

/** Only basic lands and a few others have more artworks than this. */
const MAX_ARTS = 80;
const PARALLEL = 8;
const TIME_LIMIT_MS = 6000;

const signatures = new Map<string, Float32Array>();

async function loadSignature(scryfallId: string): Promise<Float32Array | undefined> {
  const known = signatures.get(scryfallId);
  if (known) return known;
  try {
    const { uri, headers } = cardImage(scryfallId, 'small');
    const res = await fetch(uri, { headers });
    if (!res.ok) return undefined;
    const sig = cardSignature(decode(await res.arrayBuffer(), { useTArray: true }));
    signatures.set(scryfallId, sig);
    return sig;
  } catch {
    return undefined; // offline or a damaged picture: judged without it
  }
}

export interface ArtResult {
  artId: number;
  /** False when another artwork fits almost as well, or pictures were missing. */
  clear: boolean;
}

/** Finds which artwork the camera sees. Undefined when no pictures could be loaded in time. */
export async function identifyArt(
  photo: Bitmap,
  /** Camera pixels per photo pixel; text positions are in camera pixels. */
  scale: number,
  title: TextLine,
  lines: TextLine[],
  printings: Printing[],
): Promise<ArtResult | undefined> {
  const all = distinctArts(printings);
  const arts = all.slice(0, MAX_ARTS);
  const found: { artId: number; sig: Float32Array }[] = [];
  const queue = [...arts];
  let expired = false;
  const worker = async () => {
    for (let p = queue.shift(); p && !expired; p = queue.shift()) {
      const sig = await loadSignature(p.scryfallId);
      if (sig && !expired) found.push({ artId: p.artId, sig });
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(Array.from({ length: PARALLEL }, worker)),
    new Promise((resolve) => {
      timer = setTimeout(resolve, TIME_LIMIT_MS);
    }),
  ]);
  clearTimeout(timer);
  expired = true;
  const outlines = estimateOutlines(title, lines).map((r) => ({ x: r.x / scale, y: r.y / scale, width: r.width / scale, height: r.height / scale }));
  if (!outlines.length) return undefined;
  const best = bestArt(scoreArt(photo, outlines, found.map((f) => f.sig)));
  return best && { artId: found[best.index].artId, clear: best.clear && found.length === arts.length };
}
