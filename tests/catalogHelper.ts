import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ALL_ALIASES, type CardRow, PRINTINGS_BY_NAME, toPrinting } from '../src/catalog/queries';
import { NameIndex } from '../src/recognition/nameIndex';

export const CATALOG = 'assets/catalog/catalog.db';
export const hasCatalog = existsSync(CATALOG);

export function openCatalog() {
  const db = new DatabaseSync(CATALOG, { readOnly: true });
  const index = new NameIndex(db.prepare(ALL_ALIASES).all() as unknown as { alias: string; nameId: number }[]);
  const byName = db.prepare(PRINTINGS_BY_NAME);
  return { db, index, printings: (nameId: number) => (byName.all(nameId) as unknown as CardRow[]).map(toPrinting) };
}
