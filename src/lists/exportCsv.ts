import type { BuyPrices } from '../types';
import { type Bucket, bucketOf, type Entry, priceOf, type SortOrder } from './model';
import { type FindPrinting, sortEntries } from './sort';

/** Which of the three lists go into the file. */
export type ExportScope = 'all' | 'buying' | 'aboveMinimum';

const LISTS: Record<ExportScope, Bucket[]> = {
  all: ['above', 'below', 'notBuying'],
  buying: ['above', 'below'],
  aboveMinimum: ['above'],
};
const LABEL: Record<Bucket, string> = { above: 'Buying', below: 'Buying, below minimum', notBuying: 'Not buying' };

const cell = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const dollars = (cents: number) => (cents / 100).toFixed(2);

export interface ExportOptions {
  scope: ExportScope;
  sort: SortOrder;
  minimum: number;
  prices: Map<string, BuyPrices>;
  find: FindPrinting;
}

/** Spreadsheet text with one line per entry: each list in turn, sorted within itself. */
export function toCsv(entries: Entry[], { scope, sort, minimum, prices, find }: ExportOptions): { csv: string; copies: number } {
  const rows: (string | number)[][] = [
    ['List', 'Quantity', 'Name', 'Set', 'Set code', 'Number', 'Finish', 'Buy price', 'Total', 'Note'],
  ];
  let copies = 0;
  const sorted = sortEntries(entries, sort, find, prices);
  for (const bucket of LISTS[scope]) {
    for (const entry of sorted) {
      const price = priceOf(prices, entry);
      if (bucketOf(price, minimum) !== bucket) continue;
      const p = find(entry.uuid);
      copies += entry.quantity;
      rows.push([
        LABEL[bucket],
        entry.quantity,
        p?.name ?? `Unknown card ${entry.uuid}`,
        p?.setName ?? '',
        p?.setCode ?? '',
        p?.number ?? '',
        entry.finish,
        price === undefined ? '' : dollars(price),
        price === undefined ? '' : dollars(price * entry.quantity),
        entry.uncertain ? 'Check version' : '',
      ]);
    }
  }
  return { csv: `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`, copies };
}
