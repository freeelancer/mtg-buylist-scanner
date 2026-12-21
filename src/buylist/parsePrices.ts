import type { BuyPrices, Finish } from '../types';
import type { BuylistData } from './source';

const PRICE_KEY: Record<string, Finish> = { normal: 'nonfoil', foil: 'foil', etched: 'etched' };
const ENTRY = /"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})":\{/g;
const CK = '"cardkingdom":';

/** The {...} starting at `start`. Price data has no braces inside strings. */
function objectAt(text: string, start: number): string | undefined {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 123) depth++;
    else if (c === 125 && --depth === 0) return text.slice(start, i + 1);
  }
  return undefined;
}

/**
 * Extracts Card Kingdom buy prices from MTGJSON's AllPricesToday.json piece by
 * piece, so a phone never has to hold or parse the whole 55 MB document.
 */
export class PriceParser {
  private buffer = '';
  private date: string | undefined;
  private readonly prices = new Map<string, BuyPrices>();

  push(chunk: string): void {
    this.buffer += chunk;
    this.date ??= /"meta":\{"date":"(\d{4}-\d{2}-\d{2})"/.exec(this.buffer)?.[1];
    // Everything before the last entry key is complete; keep the rest for later.
    const starts = [...this.buffer.matchAll(ENTRY)];
    for (let i = 0; i + 1 < starts.length; i++) {
      this.entry(starts[i][1], this.buffer.slice(starts[i].index, starts[i + 1].index));
    }
    const last = starts.at(-1);
    if (last) this.buffer = this.buffer.slice(last.index);
  }

  finish(): BuylistData {
    const last = [...this.buffer.matchAll(ENTRY)].at(-1);
    if (last) this.entry(last[1], this.buffer.slice(last.index));
    if (!this.date || !this.buffer.trimEnd().endsWith('}}')) throw new Error('The price download was incomplete.');
    return { date: this.date, prices: this.prices };
  }

  private entry(uuid: string, text: string): void {
    const at = text.indexOf(CK);
    if (at < 0) return;
    const json = objectAt(text, at + CK.length);
    if (!json) return;
    const { buylist } = JSON.parse(json) as { buylist?: Record<string, Record<string, number>> };
    const result: BuyPrices = {};
    for (const [key, byDate] of Object.entries(buylist ?? {})) {
      const finish = PRICE_KEY[key];
      const newest = Object.keys(byDate).sort().at(-1);
      if (finish && newest && byDate[newest] > 0) result[finish] = Math.round(byDate[newest] * 100);
    }
    if (Object.keys(result).length) this.prices.set(uuid, result);
  }
}

/** Compact text form saved on the phone: "date\nuuid,nonfoil,foil,etched\n...". */
export function serializePrices({ date, prices }: BuylistData): string {
  const lines = [date];
  for (const [uuid, p] of prices) lines.push(`${uuid},${p.nonfoil ?? ''},${p.foil ?? ''},${p.etched ?? ''}`);
  return lines.join('\n');
}

export function deserializePrices(text: string): BuylistData {
  const [date, ...lines] = text.split('\n');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Saved prices are unreadable.');
  const prices = new Map<string, BuyPrices>();
  for (const line of lines) {
    const [uuid, nonfoil, foil, etched] = line.split(',');
    const p: BuyPrices = {};
    if (nonfoil) p.nonfoil = Number(nonfoil);
    if (foil) p.foil = Number(foil);
    if (etched) p.etched = Number(etched);
    prices.set(uuid, p);
  }
  return { date, prices };
}
