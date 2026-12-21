import { FINISHES } from '../types';
import { type Entry, type ListsState, MAX_QUANTITY, parseLists, type SavedList } from './model';

const KIND = 'mtg-buylist-backup';

export type Backup = Pick<ListsState, 'entries' | 'corrections' | 'saved'>;

export const makeBackup = ({ entries, corrections, saved, nextId }: ListsState, now: Date): string =>
  JSON.stringify({ kind: KIND, madeAt: now.toISOString(), entries, corrections, saved, nextId });

const isEntry = (e: Partial<Entry> | null) =>
  e !== null &&
  typeof e === 'object' &&
  Number.isInteger(e.id) &&
  typeof e.uuid === 'string' &&
  FINISHES.includes(e.finish as never) &&
  Number.isInteger(e.quantity) &&
  (e.quantity as number) > 0 &&
  (e.quantity as number) <= MAX_QUANTITY &&
  (e.pile === undefined || e.pile === 'sell' || e.pile === 'keep');
const isPriced = (p: SavedList['priced'] | null) =>
  p === undefined || (typeof p?.date === 'string' && typeof p.cents === 'object' && p.cents !== null && Object.values(p.cents).every(Number.isInteger));
const areEntries = (value: unknown) => Array.isArray(value) && value.every(isEntry);

/** Reads a backup file, throwing a readable message when it is anything else. */
export function readBackup(text: string): Backup {
  let kind: unknown;
  try {
    kind = (JSON.parse(text) as { kind?: unknown } | null)?.kind;
  } catch {}
  if (kind !== KIND) throw new Error('This is not a backup made by this app.');
  try {
    const { entries, corrections, saved } = parseLists(text);
    const listsAreFine = saved.every((l) => Number.isInteger(l.id) && typeof l.name === 'string' && typeof l.savedAt === 'string' && areEntries(l.entries) && isPriced(l.priced));
    if (areEntries(entries) && listsAreFine) return { entries, corrections, saved };
  } catch {}
  throw new Error('This backup is damaged and cannot be used.');
}

/** Replaces all cards and saved lists with the backup's, keeping the current settings. */
export function applyBackup(state: ListsState, { entries, corrections, saved }: Backup): ListsState {
  const highest = [...entries, ...saved].reduce((max, { id }) => Math.max(max, id), 0);
  return { ...state, entries, corrections, saved, nextId: Math.max(state.nextId, highest + 1) };
}

export const countCopies = (entries: Entry[]) => entries.reduce((n, e) => n + e.quantity, 0);
