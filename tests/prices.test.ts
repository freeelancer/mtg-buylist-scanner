import { existsSync, readFileSync } from 'node:fs';
import { strFromU8, Gunzip } from 'fflate';
import { describe, expect, it } from 'vitest';
import { deserializePrices, PriceParser, serializePrices } from '../src/buylist/parsePrices';

const FILE = '.cache/mtgjson/AllPricesToday.json.gz';
const id = (n: number) => `0000000${n}-0000-5000-8000-000000000000`;
const sample = JSON.stringify({
  meta: { date: '2026-12-20', version: 'x' },
  data: {
    [id(1)]: { paper: { cardkingdom: { buylist: { normal: { '2026-12-19': 5, '2026-12-20': 1.85 } }, retail: {}, currency: 'USD' } } },
    [id(2)]: { paper: { tcgplayer: { buylist: { normal: { '2026-12-20': 9 } } }, cardkingdom: { buylist: {}, retail: { normal: { '2026-12-20': 3 } } } } },
    [id(3)]: { mtgo: {}, paper: { cardkingdom: { retail: {}, buylist: { foil: { '2026-12-20': 0.29 }, etched: { '2026-12-20': 2 } } } } },
  },
});
const parse = (text: string, size: number) => {
  const p = new PriceParser();
  for (let i = 0; i < text.length; i += size) p.push(text.slice(i, i + size));
  return p.finish();
};

describe('price file', () => {
  it.each([1, 7, 100, 1e6])('gives the same answer in pieces of %d characters', (size) => {
    const { date, prices } = parse(sample, size);
    expect(date).toBe('2026-12-20');
    expect([...prices]).toEqual([[id(1), { nonfoil: 185 }], [id(3), { foil: 29, etched: 200 }]]);
  });
  it('rejects a cut-off download', () => expect(() => parse(sample.slice(0, -40), 50)).toThrow());
  it('survives saving and loading', () => {
    const data = parse(sample, 1000);
    expect(deserializePrices(serializePrices(data))).toEqual(data);
  });
  it.skipIf(!existsSync(FILE))('matches a plain JSON.parse of the full real file', () => {
    const parser = new PriceParser();
    const raw: string[] = [];
    const gunzip = new Gunzip((chunk) => {
      const text = strFromU8(chunk, true);
      raw.push(text);
      parser.push(text);
    });
    const file = readFileSync(FILE);
    for (let i = 0; i < file.length; i += 32768) gunzip.push(file.subarray(i, i + 32768), i + 32768 >= file.length);
    const { prices } = parser.finish();
    const truth = JSON.parse(raw.join('')).data as Record<string, { paper?: { cardkingdom?: { buylist?: Record<string, Record<string, number>> } } }>;
    let expected = 0;
    for (const [uuid, entry] of Object.entries(truth)) {
      const b = entry.paper?.cardkingdom?.buylist ?? {};
      if (!Object.keys(b).length) continue;
      expected++;
      const got = prices.get(uuid);
      const cents = (k: string) => (b[k] ? Math.round(Object.values(b[k])[0] * 100) : undefined);
      if (got?.nonfoil !== cents('normal') || got?.foil !== cents('foil') || got?.etched !== cents('etched')) throw new Error(`mismatch ${uuid}`);
    }
    expect(prices.size).toBe(expected);
    console.log(`${prices.size} printings with buy prices`);
  }, 30000);
});
