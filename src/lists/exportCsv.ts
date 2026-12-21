import type { BuyPrices } from '../types';
import { type Bucket, bucketOf, type Entry, type PileRules, pileOf, priceOf } from './model';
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

const toText = (rows: (string | number)[][]) => `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

export interface ExportOptions extends PileRules {
  scope: ExportScope;
  prices: Map<string, BuyPrices>;
  find: FindPrinting;
}

/** Spreadsheet text with one line per entry: each list in turn, sorted within itself. */
export function toCsv(entries: Entry[], { scope, minimum, sellAll, prices, find }: ExportOptions): { csv: string; copies: number } {
  const rows: (string | number)[][] = [
    ['List', 'Quantity', 'Name', 'Set', 'Set code', 'Number', 'Finish', 'Buy price', 'Total', 'Pile', 'Note'],
  ];
  let copies = 0;
  const sorted = sortEntries(entries, find);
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
        pileOf(entry, price, { minimum, sellAll }) === 'sell' ? 'Sell' : 'Keep',
        entry.uncertain ? 'Check version' : '',
      ]);
    }
  }
  return { csv: toText(rows), copies };
}

/** Card Kingdom's limits for one uploaded file. */
export const UPLOAD_LINES = 500;
export const UPLOAD_COPIES = 5000;

/**
 * Files for Card Kingdom's sell list importer: name, edition, foil, quantity.
 * Only cards in the sell pile that are being bought, split where one file would be too large.
 */
export function toUploadFiles(entries: Entry[], { prices, find, ...rules }: Omit<ExportOptions, 'scope'>): { csv: string; copies: number }[] {
  const files: { rows: (string | number)[][]; copies: number }[] = [];
  for (const entry of sortEntries(entries, find)) {
    const p = find(entry.uuid);
    const price = priceOf(prices, entry);
    if (!p || price === undefined || pileOf(entry, price, rules) !== 'sell') continue;
    let left = entry.quantity;
    while (left > 0) {
      let file = files.at(-1);
      if (!file || file.rows.length > UPLOAD_LINES || file.copies >= UPLOAD_COPIES) {
        file = { rows: [['Card Name', 'Edition', 'Foil', 'Quantity']], copies: 0 };
        files.push(file);
      }
      const now = Math.min(left, UPLOAD_COPIES - file.copies);
      file.rows.push([p.name, p.setName, entry.finish === 'nonfoil' ? 0 : 1, now]);
      file.copies += now;
      left -= now;
    }
  }
  return files.map(({ rows, copies }) => ({ csv: toText(rows), copies }));
}
