import type { BuyPrices, Finish } from '../types';

/** Where a card goes after scanning. */
export type Pile = 'sell' | 'keep';

/** One line in the lists: a printing + finish and how many copies were scanned. */
export interface Entry {
  id: number;
  uuid: string;
  finish: Finish;
  quantity: number;
  /** The printing was a best guess. */
  uncertain: boolean;
  /** The artwork itself was a guess, not just the set or finish. */
  artUnknown: boolean;
  /** The user's own choice; without one the price decides. */
  pile?: Pile;
}

/** A named copy of scanned cards. */
export interface SavedList {
  id: number;
  name: string;
  /** ISO date and time. */
  savedAt: string;
  entries: Entry[];
  /** Buy prices when it was saved. Lists saved before version 1.5 have none. */
  priced?: { date: string; cents: Record<string, number> };
}

export interface ListsState {
  entries: Entry[]; // most recently scanned first
  nextId: number;
  /** Remembers version fixes: printing the scanner detected -> printing the user chose. The finish is never remembered. */
  corrections: Record<string, string>;
  /** Minimum buy price in cents; 0 means no minimum. */
  minimum: number;
  foilDefault: boolean;
  /** Every card goes to the sell pile, whatever was chosen or the price. */
  sellAll: boolean;
  /** Play a sound for each scan. */
  sounds: boolean;
  saved: SavedList[]; // newest first
}

export const EMPTY: ListsState = { entries: [], nextId: 1, corrections: {}, minimum: 0, foilDefault: false, sellAll: false, sounds: true, saved: [] };
export const MAX_QUANTITY = 9999;

export type Bucket = 'above' | 'below' | 'notBuying';

/** Which list a card belongs to. Exactly the minimum counts as above. */
export function bucketOf(price: number | undefined, minimum: number): Bucket {
  if (price === undefined) return 'notBuying';
  return price >= minimum ? 'above' : 'below';
}

export type PileRules = Pick<ListsState, 'minimum' | 'sellAll'>;

/** The sell-all switch comes first, then the user's choice, then whether the price reaches the minimum. */
export function pileOf(entry: Pick<Entry, 'pile'>, price: number | undefined, { minimum, sellAll }: PileRules): Pile {
  if (sellAll) return 'sell';
  return entry.pile ?? (bucketOf(price, minimum) === 'above' ? 'sell' : 'keep');
}

export const setPile = (state: ListsState, id: number, pile: Pile): ListsState => ({
  ...state,
  entries: state.entries.map((e) => (e.id === id ? { ...e, pile } : e)),
});

export const priceOf = (prices: Map<string, BuyPrices>, entry: { uuid: string; finish: Finish }) => prices.get(entry.uuid)?.[entry.finish];

/** Identifies a version: the same printing in the same finish. */
export const versionKey = ({ uuid, finish }: { uuid: string; finish: Finish }) => `${uuid}|${finish}`;

export interface Detection {
  uuid: string;
  finish: Finish;
  uncertain: boolean;
  artUnknown: boolean;
}

export interface AddResult {
  state: ListsState;
  entryId: number;
}

/**
 * Adds one scanned copy. When the exact printing is unclear, a copy in the same finish is
 * assumed to be the same card as an entry it `couldBe`, so only the quantity goes up.
 */
export function addScan(state: ListsState, detection: Detection, couldBe: ReadonlySet<string> = new Set()): AddResult {
  const sameFinish = state.entries.filter((e) => e.finish === detection.finish);
  const existing =
    sameFinish.find((e) => e.uuid === detection.uuid) ?? (detection.uncertain ? sameFinish.find((e) => couldBe.has(e.uuid)) : undefined);
  if (existing) {
    const updated = { ...existing, quantity: Math.min(existing.quantity + 1, MAX_QUANTITY) };
    if (!detection.uncertain) Object.assign(updated, { uncertain: false, artUnknown: false });
    return { state: { ...state, entries: [updated, ...state.entries.filter((e) => e !== existing)] }, entryId: existing.id };
  }
  const { uuid, finish, uncertain, artUnknown } = detection;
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

/**
 * Changes the version of `count` copies (all by default), merging with an entry that already
 * has that version. Changing every copy also fixes later scans when `detectedUuid` is given.
 */
export function setVersion(
  state: ListsState,
  id: number,
  version: { uuid: string; finish: Finish },
  { count, detectedUuid }: { count?: number; detectedUuid?: string } = {},
): AddResult {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry || (count !== undefined && count < 1)) return { state, entryId: id };
  const moving = Math.min(count ?? entry.quantity, entry.quantity);
  const settled = { uuid: version.uuid, finish: version.finish, uncertain: false, artUnknown: false };
  const isSame = entry.uuid === version.uuid && entry.finish === version.finish;
  const other = state.entries.find((e) => e.id !== id && e.uuid === version.uuid && e.finish === version.finish);

  if (moving < entry.quantity && !isSame) {
    const rest = { ...entry, quantity: entry.quantity - moving };
    if (other) {
      const grown = { ...other, ...settled, quantity: Math.min(other.quantity + moving, MAX_QUANTITY) };
      return { state: { ...state, entries: state.entries.map((e) => (e === entry ? rest : e === other ? grown : e)) }, entryId: other.id };
    }
    const split: Entry = { ...settled, ...(entry.pile && { pile: entry.pile }), id: state.nextId, quantity: moving };
    return {
      state: { ...state, nextId: state.nextId + 1, entries: state.entries.flatMap((e) => (e === entry ? [rest, split] : [e])) },
      entryId: split.id,
    };
  }

  const corrections = { ...state.corrections };
  if (detectedUuid) {
    if (version.uuid === detectedUuid) delete corrections[detectedUuid];
    else corrections[detectedUuid] = version.uuid;
  }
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

/** "+$1.50", "-$0.20" or "no change". */
export const formatChange = (cents: number) => (cents ? `${cents > 0 ? '+' : '-'}${formatPrice(Math.abs(cents))}` : 'no change');

export interface Summary {
  /** Copies (not lines) in each list. */
  counts: Record<Bucket, number>;
  /** Total cents for every copy at or above the minimum. */
  value: number;
}

export function summarize({ entries, minimum }: Pick<ListsState, 'entries' | 'minimum'>, prices: Map<string, BuyPrices>): Summary {
  const summary: Summary = { counts: { above: 0, below: 0, notBuying: 0 }, value: 0 };
  for (const entry of entries) {
    const price = priceOf(prices, entry);
    const bucket = bucketOf(price, minimum);
    summary.counts[bucket] += entry.quantity;
    if (bucket === 'above') summary.value += (price ?? 0) * entry.quantity;
  }
  return summary;
}

/** Copies in each pile, and what Card Kingdom pays for the sell pile. */
export function countPiles(entries: Entry[], rules: PileRules, prices: Map<string, BuyPrices>): Record<Pile, number> & { value: number } {
  const count = { sell: 0, keep: 0, value: 0 };
  for (const entry of entries) {
    const price = priceOf(prices, entry);
    const pile = pileOf(entry, price, rules);
    count[pile] += entry.quantity;
    if (pile === 'sell') count.value += (price ?? 0) * entry.quantity;
  }
  return count;
}

/** Puts the cards and saved lists back as they were, keeping the current settings. */
export function restoreCards(state: ListsState, previous: ListsState): ListsState {
  return { ...state, entries: previous.entries, corrections: previous.corrections, saved: previous.saved };
}

/** Reads saved lists, throwing when the text is not a usable save. */
export function parseLists(text: string): ListsState {
  const saved = JSON.parse(text) as Partial<ListsState> | null;
  if (!saved || !Array.isArray(saved.entries) || !Number.isInteger(saved.nextId)) throw new Error('Saved cards are unreadable.');
  const corrections: Record<string, string> = {};
  for (const [key, value] of Object.entries(saved.corrections ?? {}) as [string, string | { uuid: string }][]) {
    // Up to version 1.2 the finish was remembered too: "uuid|finish|switch" -> { uuid, finish }.
    const from = key.split('|')[0];
    const to = typeof value === 'string' ? value : value.uuid;
    if (from !== to) corrections[from] = to;
  }
  const { entries, nextId, minimum = EMPTY.minimum, foilDefault = EMPTY.foilDefault, sellAll = EMPTY.sellAll, sounds = EMPTY.sounds } = saved as ListsState;
  return { entries, nextId, corrections, minimum, foilDefault, sellAll, sounds, saved: Array.isArray(saved.saved) ? saved.saved : [] };
}
