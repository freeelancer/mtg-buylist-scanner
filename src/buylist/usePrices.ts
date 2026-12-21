import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { readSaved, save } from '../storage';
import { mtgjson } from './mtgjson';
import { deserializePrices, serializePrices } from './parsePrices';
import type { BuylistData } from './source';

const FILE = 'prices.csv';
const RECHECK_MS = 60 * 60 * 1000;

export interface PricesState {
  data?: BuylistData;
  /** 0..1 while downloading. */
  progress?: number;
  error?: string;
  refresh: () => void;
}

/** Saved buy prices, refreshed when MTGJSON has a newer day. */
export function usePrices(): PricesState {
  const [data, setData] = useState<BuylistData>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  const held = useRef<BuylistData>(undefined);
  const busy = useRef(false);
  const checkedAt = useRef(0);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setError(undefined);
    try {
      if (!held.current) {
        // An unreadable save is simply downloaded again.
        const text = await readSaved(FILE).catch(() => undefined);
        try {
          if (text) held.current = deserializePrices(text);
        } catch {}
        setData(held.current);
      }
      const latest = await mtgjson.latestDate();
      if (!held.current || latest > held.current.date) {
        setProgress(0);
        let shown = 0;
        const fresh = await mtgjson.fetch((f) => {
          if (f - shown >= 0.02) {
            shown = f;
            setProgress(f);
          }
        });
        held.current = fresh;
        setData(fresh);
        await save(FILE, serializePrices(fresh));
      }
      checkedAt.current = Date.now();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setProgress(undefined);
    }
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - checkedAt.current > RECHECK_MS) refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return { data, progress, error, refresh };
}
