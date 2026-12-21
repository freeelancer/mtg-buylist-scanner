import { normalizeName } from '../catalog/normalize';

export interface NameMatch {
  nameId: number;
  /** 1 = exact, lower = more misread letters. */
  score: number;
}

const MIN_SCORE = 0.8;

function trigrams(text: string): string[] {
  const padded = ` ${text} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
  return [...out];
}

/** Edit distance, giving up (returning max + 1) once it must exceed `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/** In-memory lookup from (possibly misread) card titles to name ids. */
export class NameIndex {
  private readonly aliases: string[] = [];
  private readonly nameIds: number[] = [];
  private readonly exact = new Map<string, number>();
  private readonly grams = new Map<string, number[]>();

  constructor(rows: Iterable<{ alias: string; nameId: number }>) {
    this.add(rows);
  }

  add(rows: Iterable<{ alias: string; nameId: number }>): void {
    for (const { alias, nameId } of rows) {
      const i = this.aliases.length;
      this.aliases.push(alias);
      this.nameIds.push(nameId);
      if (!this.exact.has(alias)) this.exact.set(alias, nameId);
      for (const g of trigrams(alias)) {
        const list = this.grams.get(g);
        if (list) list.push(i);
        else this.grams.set(g, [i]);
      }
    }
  }

  /** Cards for a typed name, best first: whole name, start of the name, start of a word, then likely typos. */
  search(typed: string, limit: number): number[] {
    const query = normalizeName(typed);
    if (query.length < 2) return [];
    const found = new Map<number, number>();
    for (let i = 0; i < this.aliases.length; i++) {
      const at = ` ${this.aliases[i]}`.indexOf(` ${query}`);
      if (at < 0) continue;
      const rank = (at > 0 ? 2000 : this.aliases[i].length === query.length ? 0 : 1000) + this.aliases[i].length;
      const nameId = this.nameIds[i];
      if (rank < (found.get(nameId) ?? Number.POSITIVE_INFINITY)) found.set(nameId, rank);
    }
    if (!found.size) {
      const guess = this.match(query);
      return guess ? [guess.nameId] : [];
    }
    return [...found].sort((a, b) => a[1] - b[1]).slice(0, limit).map(([nameId]) => nameId);
  }

  match(rawTitle: string): NameMatch | undefined {
    const full = normalizeName(rawTitle);
    if (full.length < 3) return undefined;
    // The mana cost is often read as one or two stray characters after the title.
    const words = full.split(' ');
    const variants = [full];
    for (let drop = 1; drop <= 2 && words.length > drop; drop++) {
      if (words[words.length - drop].length > 2) break;
      variants.push(words.slice(0, -drop).join(' '));
    }
    for (const v of variants) {
      const id = this.exact.get(v);
      if (id !== undefined) return { nameId: id, score: 1 };
    }
    let best: NameMatch | undefined;
    for (const v of variants) {
      const m = this.fuzzy(v);
      if (m && (!best || m.score > best.score)) best = m;
    }
    return best;
  }

  private fuzzy(text: string): NameMatch | undefined {
    if (text.length < 5) return undefined; // too short to guess safely
    const query = trigrams(text);
    const hits = new Map<number, number>();
    for (const g of query) {
      for (const i of this.grams.get(g) ?? []) hits.set(i, (hits.get(i) ?? 0) + 1);
    }
    const shortlist = [...hits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
    const max = Math.floor(text.length * (1 - MIN_SCORE));
    let best: { i: number; d: number } | undefined;
    let tie = false;
    for (const [i] of shortlist) {
      const d = editDistance(text, this.aliases[i], max);
      if (d > max) continue;
      if (!best || d < best.d) {
        best = { i, d };
        tie = false;
      } else if (d === best.d && this.nameIds[i] !== this.nameIds[best.i]) tie = true;
    }
    if (!best || tie) return undefined; // two different cards fit equally well
    return { nameId: this.nameIds[best.i], score: 1 - best.d / text.length };
  }
}
