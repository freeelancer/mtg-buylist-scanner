import type { BuyPrices, Finish } from '../types';

/** One line in the lists: a printing + finish and how many copies were scanned. */
export interface Entry {
  id: number;
  uuid: string;
  finish: Finish;
  quantity: number;
  /** The printing was a best guess. */
  uncertain: boolean;
  /** Several artworks were possible, so the user must pick one first. */
  artUnknown: boolean;
}

export interface ListsState {
  entries: Entry[]; // most recently scanned first
  nextId: number;
  /** Remembers version fixes: what the scanner detected -> what the user chose. */
  corrections: Record<string, { uuid: string; finish: Finish }>;
  /** Minimum buy price in cents; 0 means no minimum. */
  minimum: number;
  foilDefault: boolean;
}

export const EMPTY: ListsState = { entries: [], nextId: 1, corrections: {}, minimum: 0, foilDefault: false };
export const MAX_QUANTITY = 9999;

export type Bucket = 'above' | 'below' | 'notBuying';

/** Which list a card belongs to. Exactly the minimum counts as above. */
export function bucketOf(price: number | undefined, minimum: number): Bucket {
  if (price === undefined) return 'notBuying';
  return price >= minimum ? 'above' : 'below';
}

export const priceOf = (prices: Map<string, BuyPrices>, entry: { uuid: string; finish: Finish }) => prices.get(entry.uuid)?.[entry.finish];

export interface Detection {
  uuid: string;
  finish: Finish;
  uncertain: boolean;
  artUnknown: boolean;
}

/** Foil is part of the key, so a fix made with the toggle off is not applied with it on. */
const correctionKey = (d: { uuid: string; finish: Finish }, foil: boolean) => `${d.uuid}|${d.finish}|${foil ? 'foil' : 'regular'}`;

export interface AddResult {
  state: ListsState;
  entryId: number;
}

export function addScan(state: ListsState, detection: Detection): AddResult {
  const fixed = state.corrections[correctionKey(detection, state.foilDefault)];
  const target = fixed ? { ...fixed, uncertain: false, artUnknown: false } : detection;
  const existing = state.entries.find((e) => e.uuid === target.uuid && e.finish === target.finish);
  if (existing) {
    const updated = { ...existing, quantity: Math.min(existing.quantity + 1, MAX_QUANTITY) };
    if (!target.uncertain) Object.assign(updated, { uncertain: false, artUnknown: false });
    return { state: { ...state, entries: [updated, ...state.entries.filter((e) => e !== existing)] }, entryId: existing.id };
  }
  const { uuid, finish, uncertain, artUnknown } = target;
  const entry: Entry = { id: state.nextId, uuid, finish, uncertain, artUnknown, quantity: 1 };
  return { state: { ...state, nextId: state.nextId + 1, entries: [entry, ...state.entries] }, entryId: entry.id };
}

/** Sets the number of copies; 0 removes the card. */
export function setQuantity(state: ListsState, id: number, quantity: number): ListsState {
  if (!Number.isInteger(quantity) || quantity < 0) return state;
  const q = Math.min(quantity, MAX_QUANTITY);
  return {
    ...state,
    entries: q === 0 ? state.entries.filter((e) => e.id !== id) : state.entries.map((e) => (e.id === id ? { ...e, quantity: q } : e)),
  };
}

/** Changes the version. Merges into an existing line for that version if there is one. */
export function setVersion(
  state: ListsState,
  id: number,
  version: { uuid: string; finish: Finish },
  detected?: { uuid: string; finish: Finish },
): AddResult {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return { state, entryId: id };
  const corrections = detected ? { ...state.corrections, [correctionKey(detected, state.foilDefault)]: version } : state.corrections;
  const settled = { uuid: version.uuid, finish: version.finish, uncertain: false, artUnknown: false };
  const other = state.entries.find((e) => e.id !== id && e.uuid === version.uuid && e.finish === version.finish);
  if (!other) {
    return { state: { ...state, corrections, entries: state.entries.map((e) => (e.id === id ? { ...e, ...settled } : e)) }, entryId: id };
  }
  const merged = { ...other, ...settled, quantity: Math.min(other.quantity + entry.quantity, MAX_QUANTITY) };
  const entries = state.entries.filter((e) => e !== other).map((e) => (e.id === id ? merged : e));
  return { state: { ...state, corrections, entries }, entryId: other.id };
}

/** "1", "1.5", "$1.50", "1,50" -> cents. Blank -> 0. Invalid -> undefined. */
export function parseMinimum(text: string): number | undefined {
  const clean = text.replace(/[$\s]/g, '').replace(',', '.');
  if (!clean) return 0;
  if (!/^(\d{1,6}(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return undefined;
  return Math.round(Number(clean) * 100);
}

export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export interface Summary {
  /** Copies (not lines) in each list. */
  counts: Record<Bucket, number>;
  /** Total cents for every copy at or above the minimum. */
  value: number;
}

export function summarize({ entries, minimum }: ListsState, prices: Map<string, BuyPrices>): Summary {
  const summary: Summary = { counts: { above: 0, below: 0, notBuying: 0 }, value: 0 };
  for (const entry of entries) {
    const price = priceOf(prices, entry);
    const bucket = bucketOf(price, minimum);
    summary.counts[bucket] += entry.quantity;
    if (bucket === 'above') summary.value += (price ?? 0) * entry.quantity;
  }
  return summary;
}

/** Puts the cards back as they were, keeping the current minimum and foil settings. */
export function restoreCards(state: ListsState, previous: ListsState): ListsState {
  return { ...state, entries: previous.entries, corrections: previous.corrections };
}

/** Reads saved lists, throwing when the text is not a usable save. */
export function parseLists(text: string): ListsState {
  const saved = JSON.parse(text) as Partial<ListsState> | null;
  if (!saved || !Array.isArray(saved.entries) || !Number.isInteger(saved.nextId)) throw new Error('Saved cards are unreadable.');
  return { ...EMPTY, ...saved };
}
