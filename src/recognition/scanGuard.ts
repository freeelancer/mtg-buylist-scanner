/**
 * Turns a stream of per-sample title matches into "a card was presented" events.
 * A held card counts once. It counts again after it has left view, or after a
 * different card was scanned (A, B, A).
 */
export interface GuardOptions {
  /** Consecutive samples that must agree before a card counts. */
  confirmSamples: number;
  /** Extra samples to wait for the small print before settling for a guess. */
  patienceSamples: number;
  /** How long a card must be out of view before it may count again. */
  rearmMs: number;
}

export const DEFAULT_GUARD: GuardOptions = { confirmSamples: 2, patienceSamples: 6, rearmMs: 1500 };

export class ScanGuard {
  private current: number | undefined;
  private count = 0;
  private locked: number | undefined;
  private lastSeenLocked = 0;
  private readonly options: GuardOptions;

  constructor(options: GuardOptions = DEFAULT_GUARD) {
    this.options = options;
  }

  /** @returns true when this sample completes a new scan of `nameId`. */
  sample(nameId: number | undefined, exact: boolean, now: number): boolean {
    if (nameId !== undefined && nameId === this.locked) {
      // Only a gap in sightings re-arms; brief misreads in between do not.
      if (now - this.lastSeenLocked < this.options.rearmMs) {
        this.lastSeenLocked = now;
        this.current = undefined;
        this.count = 0;
        return false;
      }
      this.locked = undefined;
    }
    if (nameId === undefined) {
      this.current = undefined;
      this.count = 0;
      return false;
    }
    if (nameId !== this.current) {
      this.current = nameId;
      this.count = 0;
    }
    this.count++;
    const needed = exact ? this.options.confirmSamples : this.options.patienceSamples;
    if (this.count < needed) return false;
    this.locked = nameId;
    this.lastSeenLocked = now;
    this.current = undefined;
    this.count = 0;
    return true;
  }

  /** Keeps the lock alive while the app was busy (e.g. taking a close-up photo). */
  touch(now: number): void {
    if (this.locked !== undefined) this.lastSeenLocked = now;
  }
}
