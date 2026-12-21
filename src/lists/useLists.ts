import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readSaved, save } from '../storage';
import { EMPTY, type ListsState, parseLists, restoreCards } from './model';

const FILE = 'lists.json';
const MAX_UNDO = 20;

export interface ListsStore {
  state: ListsState;
  /** False until the saved cards are loaded; nothing may be changed before that. */
  ready: boolean;
  error?: string;
  canUndo: boolean;
  /** The newest state, also between renders. */
  current: () => ListsState;
  /** Changes cards; can be undone. */
  change: (next: ListsState) => void;
  /** Changes the minimum or foil setting. */
  configure: (settings: Partial<Pick<ListsState, 'minimum' | 'foilDefault'>>) => void;
  undo: () => void;
}

/** The scanned cards, saved on the phone after every change. */
export function useLists(): ListsStore {
  const [state, setState] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const [canUndo, setCanUndo] = useState(false);
  const latest = useRef(EMPTY);
  const history = useRef<ListsState[]>([]);
  const writing = useRef(false);
  const written = useRef(EMPTY);

  useEffect(() => {
    let active = true;
    (async () => {
      const text = await readSaved(FILE);
      if (!active) return;
      if (text) {
        try {
          latest.current = parseLists(text);
        } catch {
          await save('lists-damaged.json', text); // keep it: the next save replaces the original
          setError('Your saved cards could not be read, so the list starts empty.');
        }
      }
      written.current = latest.current;
      setState(latest.current);
      setReady(true);
    })().catch((e) => active && setError(`Could not load your saved cards: ${e}`));
    return () => {
      active = false;
    };
  }, []);

  /** Saves until the newest state is on disk; one write at a time. */
  const persist = useCallback(async () => {
    if (writing.current) return;
    writing.current = true;
    try {
      while (written.current !== latest.current) {
        const target = latest.current;
        await save(FILE, JSON.stringify(target));
        written.current = target;
      }
      setError(undefined);
    } catch (e) {
      setError(`Could not save your cards: ${e}`);
    } finally {
      writing.current = false;
    }
  }, []);

  const apply = useCallback(
    (next: ListsState) => {
      latest.current = next;
      setState(next);
      persist();
    },
    [persist],
  );

  const actions = useMemo(
    () => ({
      current: () => latest.current,
      change: (next: ListsState) => {
        if (next === latest.current) return;
        history.current = [...history.current, latest.current].slice(-MAX_UNDO);
        setCanUndo(true);
        apply(next);
      },
      configure: (settings: Partial<ListsState>) => apply({ ...latest.current, ...settings }),
      undo: () => {
        const previous = history.current.pop();
        setCanUndo(history.current.length > 0);
        if (previous) apply(restoreCards(latest.current, previous));
      },
    }),
    [apply],
  );

  return { state, ready, error, canUndo, ...actions };
}
