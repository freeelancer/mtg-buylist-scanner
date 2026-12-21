import { describe, expect, it } from 'vitest';
import { applyBackup, makeBackup, readBackup } from '../src/lists/backup';
import { toUploadFiles, UPLOAD_COPIES, UPLOAD_LINES } from '../src/lists/exportCsv';
import { addScan, EMPTY, type Entry, formatChange, parseLists } from '../src/lists/model';
import { priceChanges } from '../src/lists/priceChanges';
import { saveList } from '../src/lists/savedLists';
import { NameIndex } from '../src/recognition/nameIndex';
import type { BuyPrices, Finish, Printing } from '../src/types';
import { hasCatalog, openCatalog } from './catalogHelper';

const now = new Date(2026, 11, 21, 9, 5);
const entry = (id: number, uuid: string, quantity: number, finish: Finish = 'nonfoil'): Entry => ({ id, uuid, finish, quantity, uncertain: false, artUnknown: false });
const find = (uuid: string): Printing => ({
  uuid, name: uuid === 'odd' ? 'Odd, "Card"' : `Card ${uuid}`, setName: 'Alpha', number: '1', released: '2020-01-01', setCode: 'ALP', year: 2020, artist: '', artId: 1, scryfallId: '', finishes: ['nonfoil', 'foil'], label: '', onCardKingdom: true,
});

describe('Card Kingdom upload file', () => {
  const prices = new Map<string, BuyPrices>([['a', { nonfoil: 300, foil: 900 }], ['odd', { etched: 100 }], ['low', { nonfoil: 5 }]]);
  it('lists only cards bought at the minimum or more', () => {
    const files = toUploadFiles([entry(1, 'a', 2), entry(2, 'a', 1, 'foil'), entry(3, 'odd', 4, 'etched'), entry(4, 'low', 9), entry(5, 'none', 9)], { minimum: 100, prices, find });
    expect(files).toHaveLength(1);
    expect(files[0].copies).toBe(7);
    expect(files[0].csv.split('\r\n').sort()).toEqual(['', '"Odd, ""Card""",Alpha,1,4', 'Card Name,Edition,Foil,Quantity', 'Card a,Alpha,0,2', 'Card a,Alpha,1,1'].sort());
  });
  it('gives no file when nothing is bought', () => {
    expect(toUploadFiles([entry(1, 'none', 1)], { minimum: 0, prices, find })).toEqual([]);
  });
  it('splits at the line and copy limits without losing copies', () => {
    const many = Array.from({ length: 1201 }, (_, i) => entry(i, `x${i}`, 1));
    const all = new Map(many.map((e) => [e.uuid, { nonfoil: 100 }]));
    const lines = toUploadFiles(many, { minimum: 0, prices: all, find }).map((f) => f.csv.trim().split('\r\n').length - 1);
    expect(lines).toEqual([UPLOAD_LINES, UPLOAD_LINES, 201]);
    const copies = toUploadFiles([entry(1, 'a', 9000), entry(2, 'a', 3000, 'foil')], { minimum: 0, prices, find }).map((f) => f.copies);
    expect(copies).toEqual([UPLOAD_COPIES, UPLOAD_COPIES, 2000]);
  });
});

describe('price changes', () => {
  const entries = [entry(1, 'up', 2), entry(2, 'down', 3), entry(3, 'gone', 1), entry(4, 'new', 1), entry(5, 'same', 4), entry(6, 'up', 1, 'foil')];
  const then = { date: '2026-12-01', prices: new Map<string, BuyPrices>([['up', { nonfoil: 100, foil: 50 }], ['down', { nonfoil: 200 }], ['gone', { nonfoil: 1000 }], ['same', { nonfoil: 10 }]]) };
  const today = new Map<string, BuyPrices>([['up', { nonfoil: 150, foil: 50 }], ['down', { nonfoil: 190 }], ['new', { nonfoil: 500 }], ['same', { nonfoil: 10 }]]);
  it('compares with the prices kept when the list was saved', () => {
    const [list] = parseLists(JSON.stringify(saveList(EMPTY, 'L', entries, true, now, then))).saved;
    const c = priceChanges(list, today);
    expect(c).toMatchObject({ since: '2026-12-01', before: 200 + 600 + 1000 + 40 + 50, now: 300 + 570 + 500 + 40 + 50 });
    expect(c?.rises.map((r) => [r.entry.uuid, r.before, r.now, r.total])).toEqual([['new', undefined, 500, 500], ['up', 100, 150, 100]]);
    expect(c?.drops.map((r) => [r.entry.uuid, r.total])).toEqual([['gone', -1000], ['down', -30]]);
  });
  it('is unknown for lists saved without prices', () => {
    expect(priceChanges(saveList(EMPTY, 'L', entries, true, now).saved[0], today)).toBeUndefined();
  });
  it('writes changes with a sign', () => {
    expect([150, -20, 0].map(formatChange)).toEqual(['+$1.50', '-$0.20', 'no change']);
  });
});

describe('backup', () => {
  const full = { ...saveList(EMPTY, 'One', [entry(1, 'a', 2)], false, now, { date: '2026-12-01', prices: new Map([['a', { nonfoil: 5 }]]) }), entries: [entry(7, 'b', 3)], corrections: { a: 'b' }, nextId: 9 };
  it('comes back complete on another phone, with its own settings and unused ids', () => {
    const phone = { ...EMPTY, minimum: 250, sounds: false };
    const restored = applyBackup(phone, readBackup(makeBackup(full, now)));
    expect(restored).toMatchObject({ entries: full.entries, saved: full.saved, corrections: full.corrections, minimum: 250, sounds: false });
    const next = addScan(restored, { uuid: 'c', finish: 'foil', uncertain: false, artUnknown: false });
    expect([...full.entries, ...full.saved].map((x) => x.id)).not.toContain(next.entryId);
  });
  it('refuses other files and damaged backups', () => {
    for (const text of ['', 'hello', 'null', '[]', '{"entries":[],"nextId":1}']) expect(() => readBackup(text)).toThrow('not a backup');
    const damage = (change: object) => JSON.stringify({ ...JSON.parse(makeBackup(full, now)), ...change });
    const bad = [{ entries: 'x' }, { entries: [{ ...entry(1, 'a', 1), quantity: -1 }] }, { entries: [null] }, { entries: [{ ...entry(1, 'a', 1), finish: 'gold' }] }, { saved: [{ id: 1, name: 'x', savedAt: 'y', entries: [], priced: null }] }, { saved: [null] }];
    for (const change of bad) expect(() => readBackup(damage(change)), JSON.stringify(change)).toThrow('damaged');
  });
});

describe('searching by name', () => {
  const index = new NameIndex([{ alias: 'lightning bolt', nameId: 1 }, { alias: 'bolt', nameId: 2 }, { alias: 'bolt bend', nameId: 3 }, { alias: 'thunderbolt', nameId: 4 }]);
  it('puts whole names first, then starts of names, then later words', () => {
    expect(index.search('bolt', 10)).toEqual([2, 3, 1]);
    expect(index.search('bolt', 2)).toEqual([2, 3]);
    expect(index.search('b', 10)).toEqual([]);
  });
  it('forgives a typo and finds names added later', () => {
    expect(index.search('lightnig bolt', 10)).toEqual([1]);
    index.add([{ alias: 'brand new card', nameId: 9 }]);
    expect(index.search('brand n', 10)).toEqual([9]);
    expect(index.match('Brand New Card')?.nameId).toBe(9);
  });
  it.skipIf(!hasCatalog)('is quick and exact on the real card names', () => {
    const { index: real, printings } = openCatalog();
    const first = (text: string) => printings(real.search(text, 5)[0])[0]?.name;
    expect(first('Lightning Bolt')).toBe('Lightning Bolt');
    expect(first('jace, the mind')).toBe('Jace, the Mind Sculptor');
    expect(first('Insectile Aberration')).toContain('Delver of Secrets');
  });
});
