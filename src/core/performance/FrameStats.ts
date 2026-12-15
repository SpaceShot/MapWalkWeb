/** What a run's frame times add up to. C#: `FrameSummary`. */
export interface FrameSummary {
  /** How many frames were measured (after the warm-up). */
  readonly frames: number;
  readonly averageMs: number;
  /** 95% of frames took this long or less. */
  readonly p95Ms: number;
  /** 99% of frames took this long or less: the hitches players feel live above here. */
  readonly p99Ms: number;
  readonly maxMs: number;
}

/**
 * Collects how long each frame took and sums it up. C#: `FrameStats.cs`.
 *
 * The storage is made once, up front, for at most `capacity` frames: an array that grew while we measured would itself
 * cost time and memory, and show up in the numbers. Frames past the capacity aren't kept (`dropped` counts them).
 *
 * The C# one also counts the bytes each frame allocated. A browser won't tell a page that; `tests/core/performance`
 * measures it for the game logic in Node, which will.
 */
export class FrameStats {
  private readonly milliseconds: Float64Array;
  private count = 0;

  /** Frames that didn't fit in the storage. */
  dropped = 0;

  constructor(private readonly capacity: number) {
    this.milliseconds = new Float64Array(capacity);
  }

  add(frameMilliseconds: number): void {
    if (this.count === this.capacity) this.dropped++;
    else this.milliseconds[this.count++] = frameMilliseconds;
  }

  summarize(): FrameSummary {
    const sorted = this.milliseconds.slice(0, this.count).sort(); // a Float64Array sorts as numbers (a plain array: as text!)
    return {
      frames: this.count,
      averageMs: this.count === 0 ? 0 : sorted.reduce((sum, ms) => sum + ms, 0) / this.count,
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
      maxMs: sorted.at(-1) ?? 0,
    };
  }
}

/**
 * The value that `percent`% of frames are at or below ("nearest rank"). p99 = 10 ms means 99 frames in 100 took 10 ms
 * or less; the slowest 1% took longer.
 */
export function percentile(sorted: ArrayLike<number>, percent: number): number {
  const rank = Math.ceil((percent / 100) * sorted.length); // 1-based
  return sorted[Math.min(Math.max(rank, 1), sorted.length) - 1] ?? 0;
}
