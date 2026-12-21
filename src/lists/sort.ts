import type { BuyPrices, Printing } from '../types';
import { type Entry, priceOf, type SortOrder } from './model';

export type FindPrinting = (uuid: string) => Printing | undefined;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Sorted copy; "recent" keeps the given order. Cards that tie are ordered by name, set and number. */
export function sortEntries(entries: Entry[], order: SortOrder, find: FindPrinting, prices?: Map<string, BuyPrices>): Entry[] {
  if (order === 'recent') return entries;
  const rows = entries.map((entry) => {
    const p = find(entry.uuid);
    return {
      entry,
      name: p?.name.toLowerCase() ?? '\uffff',
      set: p?.setName.toLowerCase() ?? '\uffff',
      number: Number.parseInt(p?.number.replace(/^\D+/, '') ?? '', 10) || 0,
      suffix: p?.number ?? '',
      price: (prices && priceOf(prices, entry)) ?? -1,
    };
  });
  type Row = (typeof rows)[number];
  const byName = (a: Row, b: Row) => compareText(a.name, b.name);
  const bySet = (a: Row, b: Row) => compareText(a.set, b.set) || a.number - b.number || compareText(a.suffix, b.suffix);
  const byFinish = (a: Row, b: Row) => compareText(b.entry.finish, a.entry.finish);
  const first = { name: byName, set: bySet, price: (a: Row, b: Row) => b.price - a.price }[order];
  return rows.sort((a, b) => first(a, b) || byName(a, b) || bySet(a, b) || byFinish(a, b)).map((r) => r.entry);
}
