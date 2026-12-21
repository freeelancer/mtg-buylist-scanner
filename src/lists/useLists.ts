import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { readSaved, save } from '../storage';
import { type ListsSnapshot, ListsStore } from './store';

export type Lists = ListsSnapshot & Pick<ListsStore, 'get' | 'change' | 'configure' | 'undo' | 'settled'>;

/** The scanned cards saved on this phone. */
export function useLists(): Lists {
  const [store] = useState(() => new ListsStore({ read: readSaved, save }));
  const snapshot = useSyncExternalStore(store.subscribe, store.get);
  useEffect(() => {
    store.load();
  }, [store]);
  return useMemo(() => ({ ...snapshot, get: store.get, change: store.change, configure: store.configure, undo: store.undo, settled: store.settled }), [snapshot, store]);
}
