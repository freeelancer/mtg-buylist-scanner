import type { BuyPrices } from '../types';
import { type Entry, priceOf, type SavedList, versionKey } from './model';

export interface PriceChange {
  entry: Entry;
  /** Cents for one copy; undefined when it was or is not being bought. */
  before?: number;
  now?: number;
  /** Difference in cents for every copy together. */
  total: number;
}

export interface ListChanges {
  /** Day of the prices it was saved with. */
  since: string;
  /** Buy value of the whole list in cents, whatever the minimum. */
  before: number;
  now: number;
  /** Largest first. */
  rises: PriceChange[];
  drops: PriceChange[];
}

/** Compares a saved list's prices with today's; undefined when it was saved without prices. */
export function priceChanges(list: SavedList, prices: Map<string, BuyPrices>): ListChanges | undefined {
  if (!list.priced) return undefined;
  const { date, cents } = list.priced;
  const result: ListChanges = { since: date, before: 0, now: 0, rises: [], drops: [] };
  for (const entry of list.entries) {
    const before = cents[versionKey(entry)];
    const now = priceOf(prices, entry);
    result.before += (before ?? 0) * entry.quantity;
    result.now += (now ?? 0) * entry.quantity;
    const total = ((now ?? 0) - (before ?? 0)) * entry.quantity;
    if (total) (total > 0 ? result.rises : result.drops).push({ entry, before, now, total });
  }
  result.rises.sort((a, b) => b.total - a.total);
  result.drops.sort((a, b) => a.total - b.total);
  return result;
}
