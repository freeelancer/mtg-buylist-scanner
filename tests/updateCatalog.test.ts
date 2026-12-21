import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SourceCard, SourceIds } from '../src/catalog/convert';
import { type CatalogDb, setsToUpdate, updateSet } from '../src/catalog/updateCatalog';
import { CATALOG, hasCatalog } from './catalogHelper';

const HEADER = 'code,name,releaseDate,isOnlineOnly,totalSetSize';
const codes = (rows: string[], checks: Parameters<typeof setsToUpdate>[1], today = '2026-12-20') =>
  setsToUpdate([HEADER, ...rows].join('\n'), checks, today).map((s) => s.code);

describe('choosing sets to update', () => {
  it('picks new sets and sets that grew, but not online ones', () => {
    const rows = ['OLD,Old,2020-01-01,false,10', 'GREW,Grew,2020-01-01,false,12', 'NEW,"New, set",2027-01-01,false,3', 'NET,Net,2020-01-01,true,5'];
    const checks = ['OLD', 'GREW'].map((code) => ({ code, size: 10, checked: '2026-12-01' }));
    expect(codes(rows, checks)).toEqual(['GREW', 'NEW']);
  });
  it('reads a set once more a week after it comes out', () => {
    const rows = ['A,A,2026-12-10,false,10'];
    const at = (checked: string) => [{ code: 'A', size: 10, checked }];
    expect(codes(rows, at('2026-12-01'), '2026-12-16')).toEqual([]);
    expect(codes(rows, at('2026-12-01'), '2026-12-17')).toEqual(['A']);
    expect(codes(rows, at('2026-12-17'), '2026-12-20')).toEqual([]);
  });
});

const card = (uuid: string, name: string, number: string, art: string, extra: Partial<SourceCard> = {}): SourceCard & { identifiers: SourceIds } => ({
  uuid, name, number, language: 'English', layout: 'normal', artist: 'Someone', availability: ['paper'], finishes: ['foil', 'nonfoil'], ...extra,
  identifiers: { scryfallId: `s-${uuid}`, scryfallIllustrationId: art },
});

describe.skipIf(!hasCatalog)('updating a set', () => {
  let folder: string;
  let raw: DatabaseSync;
  let db: CatalogDb;
  let writes: string[];
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'catalog-'));
    copyFileSync(CATALOG, join(folder, 'c.db'));
    raw = new DatabaseSync(join(folder, 'c.db'));
    writes = [];
    db = {
      all: async <T>(sql: string, ...v: (string | number)[]) => raw.prepare(sql).all(...v) as T[],
      run: async (sql, ...v) => {
        const changes = Number(raw.prepare(sql).run(...v).changes);
        if (changes) writes.push(sql);
        return changes;
      },
      transaction: async (work) => {
        raw.exec('BEGIN');
        try {
          await work();
          raw.exec('COMMIT');
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      },
    };
  });
  afterEach(() => {
    raw.close();
    rmSync(folder, { recursive: true });
  });
  const count = (table: string) => (raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  const update = (cards: unknown[], set = { code: 'TST', name: 'Test Set', released: '2027-06-01', size: 2 }) =>
    updateSet(db, set, { data: { cards: cards as never } }, () => false, '2026-12-21');

  it('adds a new set, sharing names and artwork with older cards', async () => {
    const bolt = raw
      .prepare("SELECT c.name_id, c.art_id, a.art FROM cards c JOIN names n ON n.id = c.name_id JOIN arts a ON a.id = c.art_id WHERE n.name = 'Lightning Bolt' LIMIT 1")
      .get() as { name_id: number; art_id: number; art: string };
    const cards = [card('u1', 'Lightning Bolt', '1', bolt.art), card('u2', 'Brand New Card', '2', 'new-art'), card('u3', 'Brand New Card', '3', 'new-art')];
    const titles = await update(cards);
    expect(titles.map((t) => t.alias)).toEqual(['brand new card']);
    const row = (uuid: string) => raw.prepare('SELECT * FROM cards WHERE uuid = ?').get(uuid) as Record<string, unknown>;
    expect(row('u1')).toMatchObject({ name_id: bolt.name_id, art_id: bolt.art_id, finishes: 3 });
    expect(row('u2')).toMatchObject({ name_id: titles[0].nameId, scryfall_id: 's-u2' });
    expect(row('u3').art_id).toBe(row('u2').art_id);
    expect(raw.prepare("SELECT released FROM sets WHERE code = 'TST'").get()).toEqual({ released: '2027-06-01' });

    // Reading it again changes nothing; a corrected number is applied to the same card.
    const total = count('cards');
    writes = [];
    expect(await update(cards)).toEqual([]);
    expect(writes).toHaveLength(2); // only the set itself and when it was read
    await update([card('u1', 'Lightning Bolt', '7', bolt.art)]);
    expect(count('cards')).toBe(total);
    expect(row('u1').number).toBe('7');
  });
  it('leaves everything as it was when a set cannot be read', async () => {
    const total = count('cards');
    await expect(updateSet(db, { code: 'X', name: 'X', released: '2027-01-01', size: 1 }, {}, () => false, '2026-12-21')).rejects.toThrow('unreadable');
    await expect(update([card('u1', 'Fine', '1', 'x'), { ...card('u2', 'Bad', '2', 'y'), number: {} }])).rejects.toThrow();
    expect(count('cards')).toBe(total);
    expect(raw.prepare("SELECT 1 FROM sets WHERE code = 'TST'").get()).toBeUndefined();
  });
  it.skipIf(!process.env.SET_FILES)('reads real set files to the same cards as the bundled catalogue', async () => {
    const { readFileSync } = await import('node:fs');
    const { gunzipSync } = await import('node:zlib');
    for (const path of (process.env.SET_FILES ?? '').split(',')) {
      const file = JSON.parse(gunzipSync(readFileSync(path)).toString());
      const d = file.data;
      const dump = () => raw.prepare("SELECT c.uuid, n.name, c.number, c.artist, c.scryfall_id, c.finishes, c.label, a.art FROM cards c JOIN names n ON n.id=c.name_id JOIN sets s ON s.id=c.set_id LEFT JOIN arts a ON a.id=c.art_id WHERE s.code=? ORDER BY c.uuid").all(d.code);
      const set = { code: d.code, name: d.name, released: d.releaseDate, size: d.totalSetSize };
      const bought = new Set(raw.prepare('SELECT uuid FROM cards WHERE on_ck = 1').all().map((r) => r.uuid));
      const before = dump();
      writes = [];
      await updateSet(db, set, file, (u) => bought.has(u), '2026-12-21');
      console.log(d.code, before.length, 'cards, writes on unchanged:', writes.length);
      expect(writes).toHaveLength(2);
      raw.prepare('DELETE FROM cards WHERE set_id = (SELECT id FROM sets WHERE code=?)').run(d.code);
      await updateSet(db, set, file, (u) => bought.has(u), '2026-12-21');
      expect(dump()).toEqual(before);
    }
  }, 60_000);
});
