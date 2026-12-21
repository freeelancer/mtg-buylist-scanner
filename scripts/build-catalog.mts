/**
 * Builds assets/catalog/catalog.db, the card database bundled in the app.
 *   npm run catalog            uses cached downloads when present
 *   npm run catalog -- --fresh re-downloads from MTGJSON first
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { convertCard, type SourceCard } from '../src/catalog/convert.ts';
import { parseCsv } from '../src/catalog/csv.ts';

const CACHE = '.cache/mtgjson';
const OUT = 'assets/catalog/catalog.db';
/** Tells the app which copy it holds, so a new catalogue replaces the one on the phone. */
const VERSION = 'assets/catalog/version.json';
const BASE = 'https://mtgjson.com/api/v5';
const fresh = process.argv.includes('--fresh');

async function load(path: string): Promise<string> {
  const file = `${CACHE}/${path.split('/').pop()}`;
  if (fresh || !existsSync(file)) {
    console.log(`downloading ${path}`);
    const res = await fetch(`${BASE}/${path}`);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return gunzipSync(readFileSync(file)).toString('utf8');
}

const setsCsv = await load('csv/sets.csv.gz');
const idsCsv = await load('csv/cardIdentifiers.csv.gz');
const cardsCsv = await load('csv/cards.csv.gz');
const prices = JSON.parse(await load('AllPricesToday.json.gz')) as {
  meta: { date: string };
  data: Record<string, { paper?: { cardkingdom?: { buylist?: object } } }>;
};
const sets = new Map([...parseCsv(setsCsv)].map((s) => [s.code, s]));
const ids = new Map([...parseCsv(idsCsv)].map((r) => [r.uuid, r]));
const buying = new Set(
  Object.entries(prices.data)
    .filter(([, p]) => Object.keys(p.paper?.cardkingdom?.buylist ?? {}).length > 0)
    .map(([uuid]) => uuid),
);

mkdirSync('assets/catalog', { recursive: true });
const tmp = `${OUT}.tmp`;
rmSync(tmp, { force: true });
const db = new DatabaseSync(tmp);
db.exec(`
  PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE sets (id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, year INTEGER NOT NULL, released TEXT NOT NULL);
  -- Every paper set as last checked, so the phone can tell which sets have new cards.
  CREATE TABLE set_checks (code TEXT PRIMARY KEY, size INTEGER NOT NULL, checked TEXT NOT NULL) WITHOUT ROWID;
  -- Scryfall's artwork id for each art_id, so new cards can share artwork with old ones.
  CREATE TABLE arts (art TEXT PRIMARY KEY, id INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE names (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE aliases (alias TEXT NOT NULL, name_id INTEGER NOT NULL, PRIMARY KEY (alias, name_id)) WITHOUT ROWID;
  CREATE TABLE cards (
    uuid TEXT NOT NULL, name_id INTEGER NOT NULL, set_id INTEGER NOT NULL, number TEXT NOT NULL,
    artist TEXT NOT NULL, art_id INTEGER NOT NULL, scryfall_id TEXT NOT NULL,
    finishes INTEGER NOT NULL, label TEXT NOT NULL, on_ck INTEGER NOT NULL);
  BEGIN;
`);
const addSet = db.prepare('INSERT INTO sets VALUES (?,?,?,?,?)');
const addName = db.prepare('INSERT INTO names VALUES (?,?)');
const addAlias = db.prepare('INSERT OR IGNORE INTO aliases VALUES (?,?)');
const addCard = db.prepare('INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?)');
const addArt = db.prepare('INSERT INTO arts VALUES (?,?)');

const setIds = new Map<string, number>();
const nameIds = new Map<string, number>();
const artIds = new Map<string, number>();
const known = new Set<string>();
const idFor = (map: Map<string, number>, key: string, onNew?: (id: number) => void) => {
  let id = map.get(key);
  if (id === undefined) {
    id = map.size + 1;
    map.set(key, id);
    onNew?.(id);
  }
  return id;
};

for (const card of parseCsv(cardsCsv)) {
  const id = ids.get(card.uuid);
  const set = sets.get(card.setCode);
  if (!id || !set) continue;
  const year = Number(set.releaseDate.slice(0, 4));
  const converted = convertCard(card as unknown as SourceCard, id, year, buying.has(card.uuid));
  if (!converted) continue;
  const nameId = idFor(nameIds, converted.name, (n) => addName.run(n, converted.name));
  for (const alias of converted.aliases) addAlias.run(alias, nameId);
  const p = converted.printing;
  if (!p) continue;
  const setId = idFor(setIds, set.code, (n) => addSet.run(n, set.code, set.name, year, set.releaseDate));
  const artId = idFor(artIds, p.art || `own:${p.uuid}`, (n) => p.art && addArt.run(p.art, n));
  addCard.run(p.uuid, nameId, setId, p.number, p.artist, artId, p.scryfallId, p.finishes, p.label, p.onCk ? 1 : 0);
  known.add(p.uuid);
}
const addCheck = db.prepare('INSERT INTO set_checks VALUES (?,?,?)');
for (const set of sets.values()) {
  if (set.isOnlineOnly !== 'true') addCheck.run(set.code, Number(set.totalSetSize), prices.meta.date);
}

const unmatched = [...buying].filter((uuid) => !known.has(uuid)).length;
const addMeta = db.prepare('INSERT INTO meta VALUES (?,?)');
addMeta.run('date', prices.meta.date);
addMeta.run('unmatched', String(unmatched));
db.exec('COMMIT; CREATE INDEX cards_name ON cards (name_id); CREATE UNIQUE INDEX cards_uuid ON cards (uuid); VACUUM;');
db.close();
renameSync(tmp, OUT);
const hash = createHash('sha256').update(readFileSync(OUT)).digest('hex').slice(0, 8);
writeFileSync(VERSION, `${JSON.stringify({ file: `catalog-${prices.meta.date}-${hash}.db` })}\n`);
console.log(
  `${known.size} printings, ${nameIds.size} names, ${artIds.size} artworks, ` +
    `${unmatched} buylist entries without a card (tokens etc.), ${(statSync(OUT).size / 1e6).toFixed(1)} MB, data ${prices.meta.date}`,
);
