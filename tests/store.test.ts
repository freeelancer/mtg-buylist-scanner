import { describe, expect, it } from 'vitest';
import { addScan, setQuantity } from '../src/lists/model';
import { LISTS_FILE, ListsStore } from '../src/lists/store';

const A = { uuid: 'a', finish: 'nonfoil', uncertain: false, artUnknown: false } as const;

/** A pretend phone: files survive when the app (the store) is opened again. */
function phone(files = new Map<string, string>()) {
  let broken = false;
  const storage = {
    read: async (name: string) => files.get(name),
    save: async (name: string, text: string) => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (broken) throw new Error('disk full');
      files.set(name, text);
    },
  };
  const open = async () => {
    const store = new ListsStore(storage);
    await store.load();
    return store;
  };
  return { files, open, breakDisk: (value: boolean) => (broken = value) };
}

describe('saved cards', () => {
  it('are still there after closing and reopening', async () => {
    const { open } = phone();
    const first = await open();
    for (const uuid of ['a', 'b', 'a']) first.change(addScan(first.get().state, { ...A, uuid }).state);
    first.configure({ minimum: 150 });
    await first.settled();
    const second = await open();
    expect(second.get()).toMatchObject({ ready: true, state: first.get().state });
    expect(second.get().state.entries.map((e) => [e.uuid, e.quantity])).toEqual([['a', 2], ['b', 1]]);
  });
  it('ignores changes until the saved cards are loaded', async () => {
    const { files, open } = phone();
    const first = await open();
    first.change(addScan(first.get().state, A).state);
    await first.settled();
    const saved = files.get(LISTS_FILE);
    const early = new ListsStore({ read: async (n) => files.get(n), save: async (n, t) => void files.set(n, t) });
    early.change(addScan(early.get().state, { ...A, uuid: 'z' }).state);
    await early.settled();
    expect(files.get(LISTS_FILE)).toBe(saved);
  });
  it('saves undone changes too', async () => {
    const { open } = phone();
    const store = await open();
    const { state, entryId } = addScan(store.get().state, A);
    store.change(state);
    store.change(setQuantity(state, entryId, 0));
    store.undo();
    await store.settled();
    expect((await open()).get().state.entries).toHaveLength(1);
  });
  it('reports a failed save and recovers with the next one', async () => {
    const { open, breakDisk } = phone();
    const store = await open();
    breakDisk(true);
    store.change(addScan(store.get().state, A).state);
    await store.settled();
    expect(store.get().error).toContain('disk full');
    breakDisk(false);
    store.change(addScan(store.get().state, A).state);
    await store.settled();
    expect(store.get().error).toBeUndefined();
    expect((await open()).get().state.entries[0].quantity).toBe(2);
  });
  it('keeps a copy of a damaged save', async () => {
    const { files, open } = phone(new Map([[LISTS_FILE, '{"entr']]));
    const store = await open();
    expect(store.get()).toMatchObject({ ready: true, state: { entries: [] } });
    expect(files.get('lists-damaged.json')).toBe('{"entr');
  });
});
