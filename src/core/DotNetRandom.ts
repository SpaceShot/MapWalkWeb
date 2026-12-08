/**
 * .NET's `System.Random` created with a seed (`new Random(seed)`), ported number for number.
 *
 * Why not `Math.random()`? It can't be seeded, and the C# game is the reference: seed 42 must give the
 * same dungeon in both. Every random choice the generator makes comes from this one sequence, so the
 * sequence itself must match the C# one exactly, draw by draw. `tests/core/DotNetRandom.test.ts`
 * checks it against numbers exported from the real .NET (see `tools/FixtureExporter`).
 *
 * The algorithm is Knuth's subtractive generator, which .NET has used since 1.0 for seeded Randoms
 * (`Net5CompatSeedImpl` / `CompatPrng` in the .NET source). `new Random()` without a seed uses a
 * different, faster algorithm in modern .NET, but the C# game always passes a seed where it matters.
 *
 * ```
 *   seedArray[1..55]   55 numbers in 0..int.MaxValue-1, mixed from the seed
 *   each draw:         seedArray[i] = seedArray[i] - seedArray[i + 21]   (indices wrap 1..55)
 *                      and that difference is the random number
 * ```
 *
 * C# does this in `int`, which wraps around on overflow (extreme seeds such as int.MaxValue get there).
 * JavaScript numbers are doubles and never wrap, so each subtraction ends in `| 0`, which turns the
 * result into a wrapped 32-bit integer: the same as C#'s unchecked `int` maths.
 */
export class DotNetRandom {
  private static readonly IntMax = 2147483647; // int.MaxValue
  private static readonly MSeed = 161803398;

  private readonly seedArray = new Array<number>(56).fill(0);
  private inext = 0;
  private inextp = 21;

  constructor(seed: number) {
    if (!Number.isInteger(seed) || seed < -2147483648 || seed > DotNetRandom.IntMax) {
      throw new RangeError(`seed must be a 32-bit integer, got ${seed}`);
    }
    const max = DotNetRandom.IntMax;
    const s = this.seedArray;
    const subtraction = seed === -2147483648 ? max : Math.abs(seed);
    let mj = (DotNetRandom.MSeed - subtraction) | 0;
    s[55] = mj;
    let mk = 1;
    let ii = 0;
    for (let i = 1; i < 55; i++) {
      if ((ii += 21) >= 55) ii -= 55;
      s[ii] = mk;
      mk = (mj - mk) | 0;
      if (mk < 0) mk += max;
      mj = s[ii] ?? 0;
    }
    for (let k = 1; k < 5; k++) {
      for (let i = 1; i < 56; i++) {
        let n = i + 30;
        if (n >= 55) n -= 55;
        let v = ((s[i] ?? 0) - (s[1 + n] ?? 0)) | 0;
        if (v < 0) v += max;
        s[i] = v;
      }
    }
  }

  /** C# `Next()`: 0 <= n < int.MaxValue. */
  next(): number {
    return this.internalSample();
  }

  /** C# `Next(maxValue)`: 0 <= n < maxValue. */
  nextMax(maxValue: number): number {
    if (maxValue < 0) throw new RangeError("maxValue must not be negative");
    return Math.trunc(this.sample() * maxValue);
  }

  /** C# `Next(minValue, maxValue)`: minValue <= n < maxValue. */
  nextRange(minValue: number, maxValue: number): number {
    if (minValue > maxValue) throw new RangeError("minValue must not be greater than maxValue");
    const range = maxValue - minValue;
    return range <= DotNetRandom.IntMax
      ? Math.trunc(this.sample() * range) + minValue
      : Math.trunc(this.sampleForLargeRange() * range) + minValue;
  }

  /** C# `NextDouble()`: 0 <= x < 1. */
  nextDouble(): number {
    return this.sample();
  }

  /**
   * C# `NextSingle()`: the same sample, rounded to a 32-bit float. `Math.fround` does that rounding;
   * the C# code does its maths in `float`, so code that uses this keeps `Math.fround` where it matters.
   */
  nextSingle(): number {
    return Math.fround(this.sample());
  }

  private sample(): number {
    return this.internalSample() * (1.0 / DotNetRandom.IntMax);
  }

  private internalSample(): number {
    const s = this.seedArray;
    let locINext = this.inext;
    if (++locINext >= 56) locINext = 1;
    let locINextp = this.inextp;
    if (++locINextp >= 56) locINextp = 1;

    let retVal = ((s[locINext] ?? 0) - (s[locINextp] ?? 0)) | 0;
    if (retVal === DotNetRandom.IntMax) retVal--;
    if (retVal < 0) retVal += DotNetRandom.IntMax;

    s[locINext] = retVal;
    this.inext = locINext;
    this.inextp = locINextp;
    return retVal;
  }

  /** For ranges wider than int.MaxValue (only `Next(min, max)` with a huge span uses it). */
  private sampleForLargeRange(): number {
    let result = this.internalSample();
    const negative = this.internalSample() % 2 === 0;
    if (negative) result = -result;
    let d = result;
    d += DotNetRandom.IntMax - 1;
    d /= 2 * DotNetRandom.IntMax - 1;
    return d;
  }
}
