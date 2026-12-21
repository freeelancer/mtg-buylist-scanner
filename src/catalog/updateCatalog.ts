import { convertCard, type SourceCard, type SourceIds } from './convert.ts';
import { parseCsv } from './csv.ts';

/** The few database calls needed, so this can be tested outside the app. */
export interface CatalogDb {
  all<T>(sql: string, ...values: (string | number)[]): Promise<T[]>;
  /** Resolves to the number of changed rows. */
  run(sql: string, ...values: (string | number)[]): Promise<number>;
  transaction(work: () => Promise<void>): Promise<void>;
}

export interface SetInfo {
  code: string;
  name: string;
  released: string;
  size: number;
}

/** A set's data is still being corrected around its release, so it is read once more after this many days. */
const SETTLE_DAYS = 7;

/** Sets that are new, have gained cards, or have come out since they were last read. */
export function setsToUpdate(setsCsv: string, checks: { code: string; size: number; checked: string }[], today: string): SetInfo[] {
  const known = new Map(checks.map((c) => [c.code, c]));
  const settledBy = new Date(Date.parse(today) - SETTLE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const wanted: SetInfo[] = [];
  for (const row of parseCsv(setsCsv)) {
    const set = { code: row.code, name: row.name, released: row.releaseDate, size: Number(row.totalSetSize) };
    if (!set.code || row.isOnlineOnly === 'true') continue;
    const check = known.get(set.code);
    const checkedAfterSettling = check && Date.parse(check.checked) >= Date.parse(set.released) + SETTLE_DAYS * 86_400_000;
    if (!check || check.size !== set.size || (!checkedAfterSettling && set.released <= settledBy)) wanted.push(set);
  }
  return wanted;
}

interface SetFile {
  data?: { cards?: (SourceCard & { identifiers?: SourceIds })[] };
}

interface Row {
  uuid: string;
  name: string;
  number: string;
  artist: string;
  scryfallId: string;
  finishes: number;
  label: string;
  artId: number;
}

const SAME: (keyof Row & string)[] = ['name', 'number', 'artist', 'scryfallId', 'finishes', 'label'];

/** Adds or corrects one set's cards. Returns the titles that were not known before. */
export async function updateSet(
  db: CatalogDb,
  set: SetInfo,
  file: SetFile,
  isBought: (uuid: string) => boolean,
  today: string,
): Promise<{ alias: string; nameId: number }[]> {
  const cards = file.data?.cards;
  if (!Array.isArray(cards)) throw new Error(`The card list of ${set.name} is unreadable.`);
  const year = Number(set.released.slice(0, 4));
  const converted = cards.flatMap((c) => convertCard(c, c.identifiers ?? {}, year, isBought(c.uuid)) ?? []);
  const newTitles: { alias: string; nameId: number }[] = [];

  await db.transaction(async () => {
    const one = async (sql: string, ...values: (string | number)[]) => (await db.all<{ id: number }>(sql, ...values))[0]?.id;
    const nextId = async (table: 'names' | 'sets') => ((await one(`SELECT max(id) AS id FROM ${table}`)) ?? 0) + 1;

    const uuids = JSON.stringify(converted.flatMap((c) => c.printing?.uuid ?? []));
    const before = new Map(
      (
        await db.all<Row>(
          `SELECT c.uuid, n.name, c.number, c.artist, c.scryfall_id AS scryfallId, c.finishes, c.label, c.art_id AS artId
           FROM cards c JOIN names n ON n.id = c.name_id WHERE c.uuid IN (SELECT value FROM json_each(?))`,
          uuids,
        )
      ).map((r) => [r.uuid, r]),
    );
    const artKeys = JSON.stringify(converted.flatMap((c) => c.printing?.art || []));
    const arts = new Map(
      (await db.all<{ art: string; id: number }>('SELECT art, id FROM arts WHERE art IN (SELECT value FROM json_each(?))', artKeys)).map((a) => [a.art, a.id]),
    );
    let lastArt = (await one('SELECT max(art_id) AS id FROM cards')) ?? 0;
    let setId = await one('SELECT id FROM sets WHERE code = ?', set.code);
    const names = JSON.stringify(converted.map((c) => c.name));
    const nameIds = new Map(
      (await db.all<{ name: string; id: number }>('SELECT name, id FROM names WHERE name IN (SELECT value FROM json_each(?))', names)).map((n) => [n.name, n.id]),
    );

    for (const { name, aliases, printing: p } of converted) {
      const old = p && before.get(p.uuid);
      const knownArt = p?.art ? arts.get(p.art) : old?.artId;
      if (p && old && knownArt === old.artId && SAME.every((key) => old[key] === { ...p, name }[key as 'name'])) continue;

      let nameId = nameIds.get(name);
      if (nameId === undefined) {
        nameId = await nextId('names');
        await db.run('INSERT INTO names VALUES (?,?)', nameId, name);
        nameIds.set(name, nameId);
      }
      for (const alias of aliases) {
        if (await db.run('INSERT OR IGNORE INTO aliases VALUES (?,?)', alias, nameId)) newTitles.push({ alias, nameId });
      }
      if (!p) continue;
      if (setId === undefined) {
        setId = await nextId('sets');
        await db.run('INSERT INTO sets VALUES (?,?,?,?,?)', setId, set.code, set.name, year, set.released);
      }
      const artId = knownArt ?? ++lastArt;
      if (p.art && !arts.has(p.art)) {
        arts.set(p.art, artId);
        await db.run('INSERT INTO arts VALUES (?,?)', p.art, artId);
      }
      await db.run(
        'INSERT OR REPLACE INTO cards VALUES (?,?,?,?,?,?,?,?,?,?)',
        p.uuid, nameId, setId, p.number, p.artist, artId, p.scryfallId, p.finishes, p.label, p.onCk ? 1 : 0,
      );
    }
    await db.run('UPDATE sets SET name = ?, year = ?, released = ? WHERE code = ?', set.name, year, set.released, set.code);
    await db.run('INSERT OR REPLACE INTO set_checks VALUES (?,?,?)', set.code, set.size, today);
  });
  return newTitles;
}
