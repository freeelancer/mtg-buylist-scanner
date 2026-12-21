import { describe, expect, it } from 'vitest';
import { addScan, bucketOf, EMPTY, parseLists, parseMinimum, restoreCards, setQuantity, setVersion, summarize } from '../src/lists/model';

const A = { uuid: 'a', finish: 'nonfoil', uncertain: false, artUnknown: false } as const;
const B = { ...A, uuid: 'b' } as const;

describe('three lists', () => {
  it('counts exactly the minimum as above', () => {
    expect(bucketOf(99, 100)).toBe('below');
    expect(bucketOf(100, 100)).toBe('above');
    expect(bucketOf(101, 100)).toBe('above');
    expect(bucketOf(undefined, 100)).toBe('notBuying');
  });
  it('never uses the below list without a minimum', () => expect(bucketOf(1, 0)).toBe('above'));
  it('reads typed minimums', () => {
    expect(parseMinimum('1')).toBe(100);
    expect(parseMinimum('$1.50')).toBe(150);
    expect(parseMinimum('0,29')).toBe(29);
    expect(parseMinimum('.5')).toBe(50);
    expect(parseMinimum('')).toBe(0);
    expect(parseMinimum('abc')).toBeUndefined();
    expect(parseMinimum('1.234')).toBeUndefined();
  });
});

describe('quantity', () => {
  it('A, B, A gives A x2 and B x1', () => {
    let s = addScan(EMPTY, A).state;
    s = addScan(s, B).state;
    s = addScan(s, A).state;
    expect(s.entries.map((e) => [e.uuid, e.quantity])).toEqual([['a', 2], ['b', 1]]);
  });
  it('keeps foil and non-foil apart', () => {
    const s = addScan(addScan(EMPTY, A).state, { ...A, finish: 'foil' }).state;
    expect(s.entries).toHaveLength(2);
  });
  it('accepts a typed quantity, removes at 0, ignores nonsense', () => {
    const { state, entryId } = addScan(EMPTY, A);
    expect(setQuantity(state, entryId, 12).entries[0].quantity).toBe(12);
    expect(setQuantity(state, entryId, 0).entries).toEqual([]);
    expect(setQuantity(state, entryId, -1)).toBe(state);
    expect(setQuantity(state, entryId, Number.NaN)).toBe(state);
  });
});

describe('version fixes', () => {
  it('re-scans go to the corrected version', () => {
    const first = addScan(EMPTY, A);
    let s = setVersion(first.state, first.entryId, { uuid: 'a2', finish: 'foil' }, A).state;
    s = addScan(s, B).state;
    s = addScan(s, A).state;
    expect(s.entries.map((e) => [e.uuid, e.finish, e.quantity])).toEqual([['a2', 'foil', 2], ['b', 'nonfoil', 1]]);
  });
  it('does not apply the fix after the foil toggle changes', () => {
    const first = addScan(EMPTY, A);
    const s = setVersion(first.state, first.entryId, { uuid: 'a2', finish: 'nonfoil' }, A).state;
    expect(addScan({ ...s, foilDefault: true }, A).state.entries[0].uuid).toBe('a');
  });
  it('merges quantities when the version already exists', () => {
    let s = addScan(EMPTY, A).state;
    s = addScan(s, A).state;
    const second = addScan(s, { ...B, uncertain: true });
    const merged = setVersion(second.state, second.entryId, A, B);
    expect(merged.state.entries).toHaveLength(1);
    expect(merged.state.entries[0]).toMatchObject({ uuid: 'a', quantity: 3, uncertain: false });
    expect(merged.state.entries[0].id).toBe(merged.entryId);
  });
});

describe('totals, undo and saving', () => {
  const prices = new Map([['a', { nonfoil: 185 }], ['b', { nonfoil: 40 }]]);
  let s = addScan(EMPTY, A).state;
  s = addScan(s, A).state;
  s = addScan(s, B).state;
  s = addScan(s, { ...A, uuid: 'c' }).state;

  it('counts copies per list and totals the first list', () => {
    expect(summarize({ ...s, minimum: 100 }, prices)).toEqual({ counts: { above: 2, below: 1, notBuying: 1 }, value: 370 });
    expect(summarize(s, prices)).toEqual({ counts: { above: 3, below: 0, notBuying: 1 }, value: 410 });
  });
  it('undoes card changes but keeps settings and never reuses ids', () => {
    const after = { ...addScan(s, { ...A, uuid: 'd' }).state, minimum: 250, foilDefault: true };
    const undone = restoreCards(after, s);
    expect(undone.entries).toEqual(s.entries);
    expect(undone).toMatchObject({ minimum: 250, foilDefault: true, nextId: after.nextId });
  });
  it('survives saving and rejects damaged saves', () => {
    expect(parseLists(JSON.stringify(s))).toEqual(s);
    expect(() => parseLists('{"entries":')).toThrow();
    expect(() => parseLists('null')).toThrow();
  });
});
