import { gzipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readPrices } from '../src/buylist/mtgjson';

const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-5000-8000-000000000000`;
const data = Object.fromEntries(
  Array.from({ length: 5000 }, (_, n) => [uuid(n), { paper: { cardkingdom: { buylist: { normal: { '2026-12-20': (n + 1) / 100 } } } } }]),
);
const file = gzipSync(strToU8(JSON.stringify({ meta: { date: '2026-12-20', version: 'x' }, data })));

function reader(bytes: Uint8Array, size: number) {
  let at = 0;
  return async () => {
    if (at >= bytes.length) return { done: true };
    const value = bytes.slice(at, at + size);
    at += size;
    return { done: false, value };
  };
}

describe('price download', () => {
  it.each([997, 1e7])('reads a file arriving in pieces of %d bytes', async (size) => {
    const seen: number[] = [];
    const { date, prices } = await readPrices(reader(file, size), file.length, (f) => seen.push(f));
    expect(date).toBe('2026-12-20');
    expect(prices.size).toBe(5000);
    expect(prices.get(uuid(4999))).toEqual({ nonfoil: 5000 });
    expect(seen.at(-1)).toBe(1);
  });
  it('rejects a cut-off download', async () => {
    await expect(readPrices(reader(file.slice(0, file.length / 2), 997), file.length, () => {})).rejects.toThrow('incomplete');
  });
});
