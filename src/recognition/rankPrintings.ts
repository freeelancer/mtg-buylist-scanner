import { normalizeName } from '../catalog/normalize';
import type { Finish, Printing } from '../types';

/** Folds letters and digits that text recognition commonly confuses. */
const fold = (s: string) =>
  s.toUpperCase().replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
const numberKey = (s: string) => fold(s).replace(/^0+(?=.)/, '');

export interface Footer {
  setTokens: Set<string>;
  numbers: Set<string>;
  years: Set<number>;
  text: string;
}

export function parseFooter(lines: string[]): Footer {
  const setTokens = new Set<string>();
  const numbers = new Set<string>();
  const years = new Set<number>();
  for (const raw of lines) {
    const line = raw.toUpperCase();
    for (const t of line.split(/[^A-Z0-9|]+/)) if (t.length >= 2 && t.length <= 6) setTokens.add(fold(t));
    // "143/383": keep only the part before the slash. "3/3" is power/toughness.
    for (const m of line.matchAll(/([0-9OIL]{1,4}[A-Z★]?)\s*\/\s*([0-9OIL]{2,4})/g)) numbers.add(numberKey(m[1]));
    const rest = line.replace(/[0-9OIL]+[A-Z★]?\s*\/\s*[0-9OIL]+/g, ' ');
    // "C 0143", "0143"
    for (const m of rest.matchAll(/(?:^|[^A-Z0-9])([0-9][0-9OIL]{0,4}[A-Z★]?)(?![A-Z0-9])/g)) numbers.add(numberKey(m[1]));
    for (const m of line.matchAll(/(?:19|20)\d{2}/g)) years.add(Number(m[0]));
  }
  return { setTokens, numbers, years, text: normalizeName(lines.join(' ')) };
}

export interface Ranking {
  /** Best guess, or undefined when there are no printings. */
  best: Printing | undefined;
  /** Printings that fit the evidence equally well (includes best). */
  tied: Printing[];
  /** Set code and collector number were both read: the printing is certain. */
  exact: boolean;
  /** Every tied printing shows the same artwork. */
  artKnown: boolean;
}

export function rankPrintings(printings: Printing[], footer: Footer, wanted: Finish): Ranking {
  let top = -1;
  let tied: Printing[] = [];
  let topExact = false;
  for (const p of printings) {
    // Promo sets are "PNEO" in the data but print "NEO"; their numbers end in p or s.
    const codes = [p.setCode, ...(p.setCode.length === 4 && p.setCode.startsWith('P') ? [p.setCode.slice(1)] : [])];
    const setHit = codes.some((c) => footer.setTokens.has(fold(c)));
    const ownNumber = numberKey(p.number.replace('★', ''));
    const numberHit = footer.numbers.has(ownNumber);
    const artist = normalizeName(p.artist);
    const artistHit = artist.length > 3 && footer.text.includes(artist);
    const yearHit = footer.years.has(p.year);
    const exact = setHit && numberHit;
    const score = (exact ? 100 : 0) + (setHit ? 8 : 0) + (numberHit ? 4 : 0) + (artistHit ? 3 : 0) + (yearHit ? 3 : 0);
    if (score > top) {
      top = score;
      tied = [p];
      topExact = exact;
    } else if (score === top) tied.push(p);
  }
  const preferred = tied.filter((p) => p.finishes.includes(wanted));
  if (topExact && preferred.length) tied = preferred;
  // With nothing else to go on, a regular printing is likelier than a special one.
  const best = tied.find((p) => !p.label && p.finishes.includes(wanted)) ?? tied.find((p) => !p.label) ?? preferred[0] ?? tied[0];
  return {
    best,
    tied,
    exact: topExact && tied.length === 1,
    artKnown: tied.length > 0 && tied.every((p) => p.artId === tied[0].artId),
  };
}

/** Uses the wanted finish when this printing has it, otherwise the one it does have. */
export function resolveFinish(printing: Printing, wanted: Finish): Finish {
  if (printing.finishes.includes(wanted)) return wanted;
  if (wanted === 'foil' && printing.finishes.includes('etched')) return 'etched';
  return printing.finishes[0];
}

export interface Version {
  printing: Printing;
  finish: Finish;
}

/** Everything the scanned card could be mistaken for: same artwork, every finish. */
export function versionsWithArt(printings: Printing[], artId: number): Version[] {
  return printings.filter((p) => p.artId === artId).flatMap((printing) => printing.finishes.map((finish) => ({ printing, finish })));
}

/** Moves the current printing to the top, its current finish first; the rest keep their order. */
export function currentFirst(versions: Version[], current: { uuid: string; finish: Finish }): Version[] {
  const rank = (v: Version) => (v.printing.uuid !== current.uuid ? 2 : v.finish === current.finish ? 0 : 1);
  return [...versions].sort((a, b) => rank(a) - rank(b));
}

/** One representative printing per artwork, newest first. */
export function distinctArts(printings: Printing[]): Printing[] {
  const seen = new Map<number, Printing>();
  for (const p of printings) if (!seen.has(p.artId)) seen.set(p.artId, p);
  return [...seen.values()];
}
