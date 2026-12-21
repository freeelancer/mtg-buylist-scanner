import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { NameIndex } from '../recognition/nameIndex';
import type { Printing } from '../types';
import { ALL_ALIASES, type CardRow, NAME_ID_BY_UUID, PRINTINGS_BY_NAME, toPrinting } from './queries';

export interface Catalog {
  index: NameIndex;
  printings(nameId: number): Printing[];
  /** The printing with this id, and the name it belongs to. */
  find(uuid: string): { printing: Printing; nameId: number } | undefined;
}

/** Loads the card names into memory; undefined until that is done. */
export function useCatalog(): { catalog?: Catalog; error?: string } {
  const db = useSQLiteContext();
  const [state, setState] = useState<{ catalog?: Catalog; error?: string }>({});
  useEffect(() => {
    let active = true;
    (async () => {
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
      const names = new Map<string, number>();
      const find = (uuid: string) => {
        const nameId = names.get(uuid) ?? db.getFirstSync<{ nameId: number }>(NAME_ID_BY_UUID, uuid)?.nameId;
        if (nameId === undefined) return undefined;
        names.set(uuid, nameId);
        const printing = printings(nameId).find((p) => p.uuid === uuid);
        return printing && { printing, nameId };
      };
      if (active) setState({ catalog: { index, printings, find } });
    })().catch((e) => active && setState({ error: String(e) }));
    return () => {
      active = false;
    };
  }, [db]);
  return state;
}
