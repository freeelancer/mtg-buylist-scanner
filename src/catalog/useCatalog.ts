import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { NameIndex } from '../recognition/nameIndex';
import type { Printing } from '../types';
import { ALL_ALIASES, type CardRow, PRINTINGS_BY_NAME, toPrinting } from './queries';

export interface Catalog {
  index: NameIndex;
  printings(nameId: number): Printing[];
  /** How long the name index took to build on this phone. */
  loadMs: number;
}

/** Loads the card names into memory; undefined until that is done. */
export function useCatalog(): { catalog?: Catalog; error?: string } {
  const db = useSQLiteContext();
  const [state, setState] = useState<{ catalog?: Catalog; error?: string }>({});
  useEffect(() => {
    let active = true;
    (async () => {
      const start = Date.now();
      const rows = await db.getAllAsync<{ alias: string; nameId: number }>(ALL_ALIASES);
      const index = new NameIndex(rows);
      const cache = new Map<number, Printing[]>();
      const printings = (nameId: number) => {
        let found = cache.get(nameId);
        if (!found) {
          found = db.getAllSync<CardRow>(PRINTINGS_BY_NAME, nameId).map(toPrinting);
          cache.set(nameId, found);
        }
        return found;
      };
      if (active) setState({ catalog: { index, printings, loadMs: Date.now() - start } });
    })().catch((e) => active && setState({ error: String(e) }));
    return () => {
      active = false;
    };
  }, [db]);
  return state;
}
