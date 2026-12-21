import { describe, expect, it } from 'vitest';
import { ScanGuard } from '../src/recognition/scanGuard';

/** Feeds one sample every 250 ms and returns the names that counted. */
function run(samples: (number | undefined)[], exact = true) {
  const guard = new ScanGuard();
  return samples.filter((s, i) => guard.sample(s, exact, i * 250));
}
const x = (n: number | undefined, times: number) => Array<number | undefined>(times).fill(n);

describe('ScanGuard', () => {
  it('counts a held card once', () => expect(run(x(1, 60))).toEqual([1]));
  it('counts A, B, A as three scans', () => expect(run([...x(1, 5), ...x(2, 5), ...x(1, 5)])).toEqual([1, 2, 1]));
  it('ignores short dropouts while held', () => expect(run([...x(1, 5), ...x(undefined, 3), ...x(1, 5)])).toEqual([1]));
  it('ignores a single misread while held', () => expect(run([...x(1, 5), 2, ...x(1, 5)])).toEqual([1]));
  it('counts again after leaving view', () => expect(run([...x(1, 5), ...x(undefined, 8), ...x(1, 5)])).toEqual([1, 1]));
  it('waits longer when the printing is unclear', () => {
    expect(run(x(1, 5), false)).toEqual([]);
    expect(run(x(1, 6), false)).toEqual([1]);
  });
});
