import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { fetchSet, fetchSetList } from '../buylist/mtgjson';
import type { BuylistData } from '../buylist/source';
import { NameIndex } from '../recognition/nameIndex';
import type { Printing } from '../types';
import { ALL_ALIASES, ALL_SET_CHECKS, type CardRow, CARDS_DATE, NAME_ID_BY_UUID, PRINTINGS_BY_NAME, SET_CARDS_DATE, toPrinting } from './queries';
import { type CatalogDb, setsToUpdate, updateSet } from './updateCatalog';

export interface Catalog {
  index: NameIndex;
  printings(nameId: number): Printing[];
  /** The printing with this id, and the name it belongs to. */
  find(uuid: string): { printing: Printing; nameId: number } | undefined;
}

export interface CatalogState {
  catalog?: Catalog;
  error?: string;
  /** Day the card list was last brought up to date. */
  date?: string;
  /** What is being added, or why that failed. */
  update?: string;
}

function readCatalog(db: SQLiteDatabase, index: NameIndex): Catalog {
  const cache = new Map<number, Printing[]>();
  const printings = (nameId: number) => {
    let found = cache.get(nameId);
    if (!found) {
      found = db.getAllSync<CardRow>(PRINTINGS_BY_NAME, nameId).map(toPrinting);
      cache.set(nameId, found);
    }
    return found;
  };
  const names = new Map<string, number>();
  const find = (uuid: string) => {
    const nameId = names.get(uuid) ?? db.getFirstSync<{ nameId: number }>(NAME_ID_BY_UUID, uuid)?.nameId;
    if (nameId === undefined) return undefined;
    names.set(uuid, nameId);
    const printing = printings(nameId).find((p) => p.uuid === uuid);
    return printing && { printing, nameId };
  };
  return { index, printings, find };
}

const adapt = (db: SQLiteDatabase): CatalogDb => ({
  all: (sql, ...values) => db.getAllAsync(sql, ...values),
  run: async (sql, ...values) => (await db.runAsync(sql, ...values)).changes,
  transaction: (work) => db.withTransactionAsync(work),
});

/** Loads the card names into memory, then adds new sets whenever the prices are newer than the cards. */
export function useCatalog(prices?: BuylistData): CatalogState {
  const db = useSQLiteContext();
  const [state, setState] = useState<CatalogState>({});
  const updating = useRef(false);
  /** Day whose update was already attempted; a failed one waits for the next start or newer prices. */
  const tried = useRef<string>(undefined);

  useEffect(() => {
    let active = true;
    (async () => {
      const rows = await db.getAllAsync<{ alias: string; nameId: number }>(ALL_ALIASES);
      const date = (await db.getFirstAsync<{ value: string }>(CARDS_DATE))?.value;
      const catalog = readCatalog(db, new NameIndex(rows));
      if (active) setState({ catalog, date });
    })().catch((e) => active && setState({ error: String(e) }));
    return () => {
      active = false;
    };
  }, [db]);

  const { catalog, date } = state;
  useEffect(() => {
    if (!catalog || !date || !prices || prices.date <= date || updating.current || tried.current === prices.date) return;
    updating.current = true;
    tried.current = prices.date;
    const { index } = catalog;
    const today = prices.date;
    const bought = (uuid: string) => prices.prices.has(uuid);
    (async () => {
      const sets = setsToUpdate(await fetchSetList(), await db.getAllAsync(ALL_SET_CHECKS), today);
      let failed = 0;
      for (const [i, set] of sets.entries()) {
        setState((s) => ({ ...s, update: `Adding new cards: ${set.name} (${i + 1} of ${sets.length})` }));
        try {
          index.add(await updateSet(adapt(db), set, await fetchSet(set.code), bought, today));
          // A fresh reader, because the old one remembers the cards from before.
          setState((s) => ({ ...s, catalog: readCatalog(db, index) }));
        } catch {
          failed++;
        }
      }
      if (failed) throw new Error(`${failed} of ${sets.length} sets`);
      await db.runAsync(SET_CARDS_DATE, today);
      setState((s) => ({ ...s, date: today, update: undefined }));
    })()
      .catch((e) => setState((s) => ({ ...s, update: `New cards could not be added (${e instanceof Error ? e.message : e}). Trying again next time.` })))
      .finally(() => {
        updating.current = false;
      });
  }, [db, catalog, date, prices]);
  return state;
}
