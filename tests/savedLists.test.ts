import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/lists/exportCsv';
import { addScan, EMPTY, type Entry, type ListsState, parseLists, restoreCards, setQuantity } from '../src/lists/model';
import { combineLists, deleteLists, mergeEntries, renameList, reopenList, saveList } from '../src/lists/savedLists';
import { sortEntries } from '../src/lists/sort';
import type { BuyPrices, Finish, Printing } from '../src/types';

const now = new Date(2026, 11, 21, 9, 5);
const printing = (uuid: string, name: string, setName: string, number: string, released: string): Printing => ({
  uuid, name, setName, number, released, setCode: setName.slice(0, 3).toUpperCase(), year: 2020, artist: '', artId: 1, scryfallId: '', finishes: ['nonfoil', 'foil'], label: '', onCardKingdom: true,
});
const cards = new Map(
  [printing('a', 'Bolt', 'Beta', '10', '2020-02-01'), printing('b', 'Arcane, "Odd"', 'Beta', '9', '2020-02-01'), printing('c', 'Zap', 'Alpha', 'A2', '2020-01-01')].map((p) => [p.uuid, p]),
);
const find = (uuid: string) => cards.get(uuid);
const prices = new Map<string, BuyPrices>([['a', { nonfoil: 50, foil: 900 }], ['b', { nonfoil: 200 }]]);

function scan(...items: [string, Finish, number][]): ListsState {
  return items.reduce((s, [uuid, finish, n]) => {
    const r = addScan(s, { uuid, finish, uncertain: false, artUnknown: false });
    return setQuantity(r.state, r.entryId, n);
  }, EMPTY);
}
const show = (entries: Entry[]) => entries.map((e) => `${e.uuid} ${e.finish} ${e.quantity}`);

describe('sorting', () => {
  const { entries } = scan(['a', 'nonfoil', 1], ['b', 'nonfoil', 1], ['c', 'nonfoil', 1], ['a', 'foil', 1]);
  it('puts the newest set first, then orders by card number', () => {
    // Both sets are from 2020; 9 comes before 10, and non-foil before foil.
    expect(show(sortEntries(entries, find))).toEqual(['b nonfoil 1', 'a nonfoil 1', 'a foil 1', 'c nonfoil 1']);
  });
  it('puts unknown cards last', () => {
    expect(show(sortEntries(scan(['a', 'nonfoil', 1], ['?', 'nonfoil', 1]).entries, find))).toEqual(['a nonfoil 1', '? nonfoil 1']);
  });
});

describe('saved lists', () => {
  const first = scan(['a', 'nonfoil', 2], ['b', 'nonfoil', 1]);
  it('saves and starts a new list, or keeps the cards', () => {
    const kept = saveList(first, 'Binder', first.entries, false, now);
    expect(kept.entries).toEqual(first.entries);
    const fresh = saveList(first, '  ', first.entries, true, now);
    expect(fresh.entries).toEqual([]);
    expect(fresh.saved).toMatchObject([{ name: 'Cards 2026-12-21 09:05', entries: first.entries }]);
    expect(saveList(EMPTY, 'x', [], true, now)).toBe(EMPTY);
  });
  it('combines lists without losing copies or the originals', () => {
    let s = saveList(first, 'One', first.entries, true, now);
    const more = scan(['a', 'nonfoil', 3], ['a', 'foil', 1]);
    s = saveList({ ...s, entries: more.entries }, 'Two', more.entries, true, now);
    const both = combineLists(s, new Set(s.saved.map((l) => l.id)), 'All', find, now);
    expect(both.saved.map((l) => l.name)).toEqual(['All', 'Two', 'One']);
    expect(show(both.saved[0].entries).sort()).toEqual(['a foil 1', 'a nonfoil 5', 'b nonfoil 1']);
    expect(show(s.saved[1].entries)).toEqual(show(first.entries)); // originals untouched
    expect(new Set(both.saved.map((l) => l.id)).size).toBe(3);
    expect(combineLists(s, new Set([s.saved[0].id]), 'x', find, now)).toBe(s);
  });
  it('keeps a check-version warning when combining', () => {
    const [e] = first.entries;
    expect(mergeEntries([[e], [{ ...e, uncertain: true }]], 1)).toMatchObject([{ quantity: e.quantity * 2, uncertain: true }]);
  });
  it('reopens a list into the scan list with unique ids', () => {
    const s = saveList(first, 'One', first.entries, true, now);
    const busy = { ...s, entries: scan(['a', 'nonfoil', 1]).entries };
    const back = reopenList(busy, s.saved[0].id);
    expect(show(back.entries)).toEqual(['a nonfoil 3', 'b nonfoil 1']);
    expect(back.saved).toEqual([]);
    const ids = back.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(back.nextId).toBeGreaterThan(Math.max(...ids));
  });
  it('renames one list and ignores blank or unchanged names', () => {
    let s = saveList(first, 'One', first.entries, false, now);
    s = saveList(s, 'Two', first.entries, false, now);
    const renamed = renameList(s, s.saved[1].id, '  Binder ');
    expect(renamed.saved).toEqual([s.saved[0], { ...s.saved[1], name: 'Binder' }]);
    expect(renameList(s, s.saved[1].id, '  ')).toBe(s);
    expect(renameList(s, s.saved[1].id, 'One')).toBe(s);
    expect(restoreCards(renamed, s).saved).toEqual(s.saved);
  });
  it('undo brings back deleted lists, and saves survive a restart', () => {
    const s = saveList(first, 'One', first.entries, true, now);
    const gone = deleteLists(s, new Set([s.saved[0].id]));
    expect(gone.saved).toEqual([]);
    expect(restoreCards(gone, s).saved).toEqual(s.saved);
    expect(parseLists(JSON.stringify(s))).toEqual(s);
  });
  it('loads cards saved by versions without saved lists', () => {
    const { saved: _, ...old } = first;
    expect(parseLists(JSON.stringify({ ...old, sort: 'price' }))).toEqual(first);
  });
});

describe('export', () => {
  const { entries } = scan(['c', 'nonfoil', 4], ['a', 'nonfoil', 2], ['b', 'nonfoil', 1]);
  const options = { minimum: 100, sellAll: false, prices, find } as const;
  it('writes every list, escaping commas and quotes', () => {
    const { csv, copies } = toCsv(entries, { ...options, scope: 'all' });
    expect(csv.split('\r\n')).toEqual([
      'List,Quantity,Name,Set,Set code,Number,Finish,Buy price,Total,Pile,Note',
      'Buying,1,"Arcane, ""Odd""",Beta,BET,9,nonfoil,2.00,2.00,Sell,',
      '"Buying, below minimum",2,Bolt,Beta,BET,10,nonfoil,0.50,1.00,Keep,',
      'Not buying,4,Zap,Alpha,ALP,A2,nonfoil,,,Keep,',
      '',
    ]);
    expect(copies).toBe(7);
  });
  it('writes only the buylists', () => {
    expect(toCsv(entries, { ...options, scope: 'buying' }).copies).toBe(3);
    expect(toCsv(entries, { ...options, scope: 'aboveMinimum' }).copies).toBe(1);
  });
});
