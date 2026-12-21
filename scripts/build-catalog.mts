/**
 * Builds assets/catalog/catalog.db, the card database bundled in the app.
 *   npm run catalog            uses cached downloads when present
 *   npm run catalog -- --fresh re-downloads from MTGJSON first
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { normalizeName } from '../src/catalog/normalize.ts';

const CACHE = '.cache/mtgjson';
const OUT = 'assets/catalog/catalog.db';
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

type Row = Record<string, string>;

function* parseCsv(text: string): Generator<Row> {
  let header: string[] | undefined;
  let row: string[] = [];
  let i = 0;
  while (i < text.length) {
    let value: string;
    if (text[i] === '"') {
      let end = i + 1;
      while (true) {
        end = text.indexOf('"', end);
        if (end < 0) throw new Error('CSV: unterminated quote');
        if (text[end + 1] !== '"') break;
        end += 2;
      }
      value = text.slice(i + 1, end).replaceAll('""', '"');
      i = end + 1;
    } else {
      let end = i;
      while (end < text.length && text[end] !== ',' && text[end] !== '\n') end++;
      value = text.slice(i, end).replace(/\r$/, '');
      i = end;
    }
    row.push(value);
    if (text[i] === '\r') i++;
    if (text[i] === ',') {
      i++;
      if (i === text.length) row.push('');
      continue;
    }
    i++; // newline or end of file
    if (!header) header = row;
    else yield Object.fromEntries(header.map((h, n) => [h, row[n] ?? '']));
    row = [];
  }
}

const list = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);
/** Faces whose name is printed as a title, so either one may be scanned. */
const TITLED_BACKS = new Set(['transform', 'modal_dfc', 'split', 'aftermath', 'flip', 'reversible_card', 'meld']);
const HIDDEN_LABELS = new Set(['boosterfun', 'legendary', 'enchantment', 'nyxtouched', 'fandfc', 'compasslanddfc', 'sunmoondfc', 'originpwdfc', 'mooneldrazidfc', 'waxingandwaningmoondfc', 'convertdfc', 'miracle', 'tombstone', 'draft', 'devoid', 'companion', 'snow', 'lesson']);

function labelFor(card: Row, year: number): string {
  const parts: string[] = [];
  if (card.borderColor === 'borderless') parts.push('borderless');
  if (card.frameVersion === '1997' && year >= 2015) parts.push('retro frame');
  for (const tag of [...list(card.frameEffects), ...list(card.promoTypes)]) {
    if (HIDDEN_LABELS.has(tag) || parts.includes(tag)) continue;
    parts.push(tag.replace(/^extendedart$/, 'extended art').replace(/(.)foil$/, '$1 foil'));
  }
  return parts.join(', ');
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
  if (!id || !set || !list(card.availability).includes('paper')) continue;
  const onCk = Boolean(id.cardKingdomId || id.cardKingdomFoilId || id.cardKingdomEtchedId) || buying.has(card.uuid);
  if (card.language !== 'English' && !onCk) continue;
  const front = card.side === '' || card.side === 'a';
  if (!front && !TITLED_BACKS.has(card.layout)) continue;

  const nameId = idFor(nameIds, card.name, (n) => addName.run(n, card.name));
  for (const title of [card.faceName || card.name, card.faceFlavorName, card.flavorName, card.facePrintedName, card.printedName]) {
    const alias = normalizeName(title ?? '');
    if (alias) addAlias.run(alias, nameId);
  }
  if (!front) continue;

  const finishes = list(card.finishes);
  const bits = (finishes.includes('nonfoil') ? 1 : 0) | (finishes.includes('foil') ? 2 : 0) | (finishes.includes('etched') ? 4 : 0);
  if (!bits) continue;
  const year = Number(set.releaseDate.slice(0, 4));
  const setId = idFor(setIds, set.code, (n) => addSet.run(n, set.code, set.name, year, set.releaseDate));
  const artId = idFor(artIds, id.scryfallIllustrationId || `own:${card.uuid}`);
  addCard.run(card.uuid, nameId, setId, card.number, card.artist, artId, id.scryfallId, bits, labelFor(card, year), onCk ? 1 : 0);
  known.add(card.uuid);
}

const unmatched = [...buying].filter((uuid) => !known.has(uuid)).length;
const addMeta = db.prepare('INSERT INTO meta VALUES (?,?)');
addMeta.run('date', prices.meta.date);
addMeta.run('unmatched', String(unmatched));
db.exec('COMMIT; CREATE INDEX cards_name ON cards (name_id); CREATE UNIQUE INDEX cards_uuid ON cards (uuid); VACUUM;');
db.close();
renameSync(tmp, OUT);
console.log(
  `${known.size} printings, ${nameIds.size} names, ${artIds.size} artworks, ` +
    `${unmatched} buylist entries without a card (tokens etc.), ${(statSync(OUT).size / 1e6).toFixed(1)} MB, data ${prices.meta.date}`,
);
