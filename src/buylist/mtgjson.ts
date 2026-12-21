import { Gunzip, strFromU8 } from 'fflate';
import { PriceParser } from './parsePrices';
import type { BuylistData, BuylistSource } from './source';

const BASE = 'https://mtgjson.com/api/v5';
const STALL_MS = 30_000;
const WHOLE_FILE_MS = 180_000;
/** Compressed bytes handled before the screen gets a turn (expands roughly tenfold). */
const SLICE = 16_384;

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Unpacks and reads the price file as it arrives. */
export async function readPrices(
  read: () => Promise<{ done: boolean; value?: Uint8Array }>,
  total: number,
  onProgress: (fraction: number) => void,
): Promise<BuylistData> {
  const parser = new PriceParser();
  // Everything kept from this file is plain ASCII, so the fast Latin-1 decoding is safe.
  const gunzip = new Gunzip((chunk) => parser.push(strFromU8(chunk, true)));
  let received = 0;
  for (;;) {
    const { done, value } = await read();
    if (done) break;
    if (!value) continue;
    for (let i = 0; i < value.length; i += SLICE) {
      const part = value.subarray(i, i + SLICE);
      gunzip.push(part);
      received += part.length;
      if (total) onProgress(Math.min(received / total, 1));
      await breathe();
    }
  }
  return parser.finish(); // throws when the download was cut short
}

/** Runs a request that is cancelled when nothing arrives for a while. */
async function withStallLimit<T>(run: (signal: AbortSignal, alive: () => void) => Promise<T>, limit = STALL_MS): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), limit);
  };
  alive();
  try {
    return await run(controller.signal, alive);
  } finally {
    clearTimeout(timer);
  }
}

/** A whole file at once; the phone unpacks the compressed transfer itself. */
const download = <T>(path: string, read: (res: Response) => Promise<T>) =>
  withStallLimit(async (signal) => {
    const res = await fetch(`${BASE}/${path}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return read(res);
  }, WHOLE_FILE_MS);

/** Every set with its size, as CSV. */
export const fetchSetList = () => download('csv/sets.csv', (res) => res.text());
/** All cards of one set. MTGJSON renames CON because Windows cannot store a file with that name. */
export const fetchSet = (code: string) => download(`${code === 'CON' ? 'CON_' : code}.json`, (res) => res.json());

/** Card Kingdom buy prices as republished daily by MTGJSON. */
export const mtgjson: BuylistSource = {
  latestDate: () =>
    withStallLimit(async (signal) => {
      const res = await fetch(`${BASE}/Meta.json`, { signal });
      if (!res.ok) throw new Error(`Price check failed (HTTP ${res.status}).`);
      const date = ((await res.json()) as { data?: { date?: string } }).data?.date;
      if (!date) throw new Error('Price check gave no date.');
      return date;
    }),
  fetch: (onProgress) =>
    withStallLimit(async (signal, alive) => {
      const res = await fetch(`${BASE}/AllPricesToday.json.gz`, { signal });
      if (!res.ok || !res.body) throw new Error(`Price download failed (HTTP ${res.status}).`);
      const reader = res.body.getReader();
      const read = async () => {
        alive();
        return reader.read();
      };
      return readPrices(read, Number(res.headers.get('content-length')) || 0, onProgress);
    }),
};
