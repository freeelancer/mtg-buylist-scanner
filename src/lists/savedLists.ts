import type { BuylistData } from '../buylist/source';
import { type Entry, type ListsState, priceOf, type SavedList, versionKey } from './model';
import { type FindPrinting, sortEntries } from './sort';

/** Puts lists together: the same printing and finish becomes one entry with the total quantity. */
export function mergeEntries(groups: readonly Entry[][], firstId: number): Entry[] {
  const merged = new Map<string, Entry>();
  for (const entry of groups.flat()) {
    const key = versionKey(entry);
    const found = merged.get(key);
    if (found) {
      found.quantity += entry.quantity;
      // Still worth checking when any of the copies was.
      found.uncertain ||= entry.uncertain;
      found.artUnknown ||= entry.artUnknown;
      if (found.pile !== entry.pile) delete found.pile; // the lists disagree, so the price decides
    } else merged.set(key, { ...entry, id: firstId + merged.size });
  }
  return [...merged.values()];
}

function pricesNow(entries: Entry[], { date, prices }: BuylistData): SavedList['priced'] {
  const cents: Record<string, number> = {};
  for (const entry of entries) {
    const price = priceOf(prices, entry);
    if (price !== undefined) cents[versionKey(entry)] = price;
  }
  return { date, cents };
}

const store = (state: ListsState, name: string, entries: Entry[], now: Date, prices?: BuylistData): ListsState => {
  const list: SavedList = { id: state.nextId, name: name.trim() || defaultName(now), savedAt: now.toISOString(), entries };
  if (prices) list.priced = pricesNow(entries, prices);
  return { ...state, nextId: state.nextId + 1, saved: [list, ...state.saved] };
};

export const defaultName = (now: Date) => {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Cards ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}`;
};

/** Saves the scanned cards, given in the order to keep; `startNew` also empties the scan list. */
export function saveList(state: ListsState, name: string, sorted: Entry[], startNew: boolean, now: Date, prices?: BuylistData): ListsState {
  if (!sorted.length) return state;
  const next = store(state, name, sorted, now, prices);
  return startNew ? { ...next, entries: [] } : next;
}

/** Adds one new list with the cards of all chosen lists; the originals stay. */
export function combineLists(state: ListsState, ids: ReadonlySet<number>, name: string, find: FindPrinting, now: Date, prices?: BuylistData): ListsState {
  const chosen = state.saved.filter((l) => ids.has(l.id));
  if (chosen.length < 2) return state;
  return store(state, name, sortEntries(mergeEntries(chosen.map((l) => l.entries), 1), find), now, prices);
}

/** Gives a saved list another name; a blank name changes nothing. */
export function renameList(state: ListsState, id: number, name: string): ListsState {
  const clean = name.trim();
  if (!clean || !state.saved.some((l) => l.id === id && l.name !== clean)) return state;
  return { ...state, saved: state.saved.map((l) => (l.id === id ? { ...l, name: clean } : l)) };
}

export function deleteLists(state: ListsState, ids: ReadonlySet<number>): ListsState {
  return { ...state, saved: state.saved.filter((l) => !ids.has(l.id)) };
}

/** Moves a saved list back to the scan list, adding to any cards already there. */
export function reopenList(state: ListsState, id: number): ListsState {
  const list = state.saved.find((l) => l.id === id);
  if (!list) return state;
  const entries = mergeEntries([state.entries, list.entries], state.nextId);
  return { ...deleteLists(state, new Set([id])), entries, nextId: state.nextId + entries.length };
}
