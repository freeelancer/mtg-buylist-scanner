import { EMPTY, type ListsState, parseLists, restoreCards } from './model';

export interface Storage {
  read(name: string): Promise<string | undefined>;
  save(name: string, text: string): Promise<void>;
}

export interface ListsSnapshot {
  state: ListsState;
  /** False until the saved cards are loaded; nothing may be changed before that. */
  ready: boolean;
  canUndo: boolean;
  error?: string;
}

export const LISTS_FILE = 'lists.json';
const MAX_UNDO = 20;

/** Holds the scanned cards and saves them after every change. */
export class ListsStore {
  private snapshot: ListsSnapshot = { state: EMPTY, ready: false, canUndo: false };
  private saved = EMPTY;
  private history: ListsState[] = [];
  private writing: Promise<void> | undefined;
  private readonly listeners = new Set<() => void>();
  private readonly storage: Storage;

  constructor(storage: Storage) {
    this.storage = storage;
  }

  readonly get = () => this.snapshot;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  async load(): Promise<void> {
    if (this.snapshot.ready) return;
    try {
      const text = await this.storage.read(LISTS_FILE);
      let state = EMPTY;
      let error: string | undefined;
      if (text !== undefined) {
        try {
          state = parseLists(text);
        } catch {
          // Keep the damaged copy, because the next change replaces the original.
          await this.storage.save('lists-damaged.json', text);
          error = 'Your saved cards could not be read, so the list starts empty.';
        }
      }
      this.saved = state;
      this.set({ state, ready: true, error });
    } catch (e) {
      this.set({ error: `Could not load your saved cards: ${e}` });
    }
  }

  /** Changes cards; can be undone. */
  readonly change = (next: ListsState) => {
    if (!this.snapshot.ready || next === this.snapshot.state) return;
    this.history = [...this.history, this.snapshot.state].slice(-MAX_UNDO);
    this.apply(next);
  };

  /** Changes the minimum or foil setting. */
  readonly configure = (settings: Partial<Pick<ListsState, 'minimum' | 'foilDefault' | 'sellAll' | 'sounds'>>) => {
    if (this.snapshot.ready) this.apply({ ...this.snapshot.state, ...settings });
  };

  readonly undo = () => {
    const previous = this.history.pop();
    if (previous) this.apply(restoreCards(this.snapshot.state, previous));
  };

  /** Resolves once every change so far has been written (or failed). */
  settled = () => this.writing ?? Promise.resolve();

  private apply(state: ListsState) {
    this.set({ state, canUndo: this.history.length > 0 });
    this.writing ??= this.persist().finally(() => {
      this.writing = undefined;
    });
  }

  /** One write at a time, until the newest state is saved. */
  private async persist() {
    try {
      while (this.saved !== this.snapshot.state) {
        const target = this.snapshot.state;
        await this.storage.save(LISTS_FILE, JSON.stringify(target));
        this.saved = target;
      }
      if (this.snapshot.error) this.set({ error: undefined });
    } catch (e) {
      this.set({ error: `Could not save your cards: ${e}` });
    }
  }

  private set(changes: Partial<ListsSnapshot>) {
    this.snapshot = { ...this.snapshot, ...changes };
    for (const listener of this.listeners) listener();
  }
}
