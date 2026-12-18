/**
 * Turns a seed and a name ("dressing") into a new seed that is the same on every computer, in every run, forever. C#:
 * `StableHash.cs`. That's what lets one part of the generator have its own random numbers: changing how the furniture
 * is rolled can't move a wall, because the walls never see these numbers.
 *
 * It's FNV-1a, a tiny, well-known hash with fixed constants. C# does it in `uint`, which wraps around at 32 bits. In
 * JavaScript a product that big would lose its last digits (a double holds 53 bits), so `Math.imul` multiplies the way
 * a 32-bit processor does. The final `| 0` is C#'s cast to `int`.
 */
export function stableHash(seed: number, name: string): number {
  const prime = 16777619;
  let h = 2166136261 | 0;
  for (let shift = 0; shift < 32; shift += 8) h = Math.imul(h ^ ((seed >> shift) & 0xff), prime);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), prime);
  return h | 0;
}
