import { describe, expect, it } from "vitest";
import { DotNetRandom } from "../../src/core/DotNetRandom";
import cases from "../fixtures/random.json";

/**
 * Conformance: every draw must equal what .NET's own `new Random(seed)` produced.
 * The fixture (tests/fixtures/random.json) is written by tools/FixtureExporter, which runs the real .NET.
 * Each line is "<method> <value>", in the order the C# exporter drew them, so the draws must stay in step.
 */
describe("DotNetRandom matches .NET's seeded System.Random", () => {
  for (const { seed, draws } of cases) {
    it(`seed ${seed}`, () => {
      const random = new DotNetRandom(seed);
      for (const draw of draws) {
        const [method = "", expected = ""] = draw.split(" ");
        const actual = drawOne(random, method);
        expect(`${method} ${actual}`).toBe(`${method} ${Number(expected)}`);
      }
    });
  }
});

function drawOne(random: DotNetRandom, method: string): number {
  switch (method) {
    case "next": return random.next();
    case "max10": return random.nextMax(10);
    case "range-5,100": return random.nextRange(-5, 100);
    case "huge": return random.nextRange(-2147483648, 2147483647);
    case "double": return random.nextDouble();
    case "single": return random.nextSingle();
    case "after1000":
      for (let i = 0; i < 1000; i++) random.next();
      return random.next();
    default: throw new Error(`unknown draw "${method}"`);
  }
}

describe("DotNetRandom", () => {
  it("refuses a seed that isn't a 32-bit integer", () => {
    expect(() => new DotNetRandom(1.5)).toThrow(RangeError);
    expect(() => new DotNetRandom(2 ** 31)).toThrow(RangeError);
  });

  it("keeps Next(max) below max and Next(min, max) inside its range", () => {
    const random = new DotNetRandom(99);
    for (let i = 0; i < 1000; i++) {
      const a = random.nextMax(7);
      const b = random.nextRange(3, 9);
      expect(a >= 0 && a < 7).toBe(true);
      expect(b >= 3 && b < 9).toBe(true);
    }
  });
});
