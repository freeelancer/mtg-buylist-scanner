import { describe, expect, it } from 'vitest';
import { findTitle, footerLines, type TextLine } from '../src/recognition/evidence';
import { editDistance } from '../src/recognition/nameIndex';
import { currentFirst, distinctArts, parseFooter, rankPrintings, resolveFinish, versionsWithArt } from '../src/recognition/rankPrintings';
import type { Finish } from '../src/types';
import { hasCatalog, openCatalog } from './catalogHelper';

const lines = (...rows: [number, string][]): TextLine[] => rows.map(([cy, text]) => ({ text, cx: 200, cy, w: 200, h: 20 }));

describe('helpers', () => {
  it('measures edit distance with a cutoff', () => {
    expect(editDistance('goblin', 'gobiin', 2)).toBe(1);
    expect(editDistance('goblin', 'dragon', 2)).toBe(3);
  });
  it('reads old and new footers', () => {
    expect(parseFooter(['143/383 C', '10E • EN Thomas M. Baxa']).numbers.has('143')).toBe(true);
    expect(parseFooter(['C 0141', 'NEO • EN']).numbers.has('141')).toBe(true);
    expect(parseFooter(['3/3']).numbers.size).toBe(0);
  });
});

describe.skipIf(!hasCatalog)('against the real catalogue', () => {
  const { index, printings, db } = openCatalog();
  const scan = (text: TextLine[], wanted: Finish = 'nonfoil') => {
    const title = findTitle(text, index);
    if (!title) return undefined;
    const all = printings(title.nameId);
    return { all, ...rankPrintings(all, parseFooter(footerLines(text, title.line)), wanted) };
  };

  it('identifies a modern card exactly', () => {
    const r = scan(lines([60, 'Fable of the Mirror-Breaker 2'], [500, 'Enchantment — Saga'], [930, 'R 0141'], [950, 'NEO • EN Joseph Meehan']));
    expect(r).toMatchObject({ exact: true, best: { setCode: 'NEO', number: '141' } });
  });
  it('survives misread letters in the title and set code', () => {
    const r = scan(lines([60, 'Fab1e of the Mirror-Breakcr'], [500, 'Enchantment — Saga'], [930, 'R O141'], [950, 'NE0 • EN Joseph Meehan']));
    expect(r?.best?.name).toMatch(/^Fable of the Mirror-Breaker/);
    expect(r?.best?.setCode).toBe('NEO');
  });
  it('offers same-art versions in every finish, and never different art', () => {
    const r = scan(lines([60, 'Fable of the Mirror-Breaker'], [930, 'R 0141'], [950, 'NEO • EN']));
    if (!r?.best) throw new Error('not found');
    const versions = versionsWithArt(r.all, r.best.artId);
    const keys = versions.map((v) => `${v.printing.setCode} ${v.printing.number} ${v.finish}`);
    expect(keys).toEqual(expect.arrayContaining(['NEO 141 nonfoil', 'NEO 141 foil', 'NEO 465 nonfoil']));
    expect(keys.some((k) => k.startsWith('NEO 357'))).toBe(false); // showcase, by another artist
    expect(distinctArts(r.all).length).toBeGreaterThan(1);
  });
  it('lists the current version first and keeps the rest in order', () => {
    const r = scan(lines([60, 'Fable of the Mirror-Breaker'], [930, 'R 0141'], [950, 'NEO • EN']));
    if (!r?.best) throw new Error('not found');
    const all = versionsWithArt(r.all, r.best.artId);
    const last = all[all.length - 1];
    const sorted = currentFirst(all, { uuid: last.printing.uuid, finish: last.finish });
    expect(sorted[0]).toBe(last);
    // In the other finish, the same printing still leads.
    const other = sorted.filter((v) => v.finish !== last.finish);
    if (last.printing.finishes.length > 1) expect(other[0].printing.uuid).toBe(last.printing.uuid);
    const rest = (vs: typeof all) => vs.filter((v) => v.printing.uuid !== last.printing.uuid);
    expect(rest(sorted)).toEqual(rest(all));
  });
  it('flags an old card without set information instead of claiming certainty', () => {
    const r = scan(lines([60, 'Festering Goblin'], [500, 'Creature — Goblin'], [940, 'Illus. Thomas M. Baxa'], [955, '© 1993-2002 Wizards of the Coast']));
    expect(r).toMatchObject({ exact: false, artKnown: true, best: { name: 'Festering Goblin', setCode: 'ONS' } });
  });
  it('prefers the printing that exists in the wanted finish', () => {
    const footer = lines([60, 'Festering Goblin'], [930, '130/350 C'], [950, '9ED • EN']);
    expect(scan(footer, 'foil')?.best?.number).toBe('130★');
    expect(scan(footer, 'nonfoil')?.best?.number).toBe('130');
  });
  it('falls back to the only finish a printing has', () => {
    const star = printings(index.match('Festering Goblin')?.nameId ?? 0).find((p) => p.number === '130★');
    expect(star && resolveFinish(star, 'nonfoil')).toBe('foil');
  });
  it('ignores card names mentioned in rules text', () => {
    expect(scan(lines([60, 'zzqxv kkjw'], [600, 'Lightning Bolt'], [950, 'NEO • EN']))).toBeUndefined();
  });
  it('finds back faces and accented names', () => {
    expect(index.match('Reflection of Kiki-Jiki')?.nameId).toBe(index.match('Fable of the Mirror-Breaker')?.nameId);
    expect(index.match('Lim-Dul the Necromancer')?.score).toBe(1);
  });

  it('identifies nearly every modern printing from a clean title, number and set', () => {
    const sample = db
      .prepare(`SELECT c.uuid, a.alias, c.number, s.code FROM cards c JOIN sets s ON s.id = c.set_id JOIN aliases a ON a.name_id = c.name_id
        WHERE s.year >= 2015 AND length(s.code) = 3 AND c.finishes & 1 GROUP BY c.uuid ORDER BY c.uuid LIMIT 3000`)
      .all() as { uuid: string; alias: string; number: string; code: string }[];
    const wrong = sample.filter((c) => scan(lines([60, c.alias], [500, 'Creature'], [930, `R ${c.number.padStart(4, '0')}`], [950, `${c.code} • EN`]))?.best?.uuid !== c.uuid);
    console.log(`clean modern scans: ${sample.length - wrong.length}/${sample.length} correct; misses:`, wrong.slice(0, 5));
    expect(wrong.length / sample.length).toBeLessThan(0.02);
  });
});
