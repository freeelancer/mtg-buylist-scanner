import type { Printing } from '../types';
import type { Entry } from './model';

export type FindPrinting = (uuid: string) => Printing | undefined;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The one order used everywhere: newest set first, then collector number. Unknown cards go last. */
export function sortEntries(entries: Entry[], find: FindPrinting): Entry[] {
  const rows = entries.map((entry) => {
    const p = find(entry.uuid);
    const number = p?.number ?? '';
    return { entry, released: p?.released ?? '', set: p?.setName ?? '', digits: Number(/\d+/.exec(number)?.[0] ?? 0), number };
  });
  return rows
    .sort(
      (a, b) =>
        compareText(b.released, a.released) ||
        compareText(a.set, b.set) ||
        a.digits - b.digits ||
        compareText(a.number, b.number) ||
        compareText(b.entry.finish, a.entry.finish), // non-foil before foil
    )
    .map((r) => r.entry);
}
