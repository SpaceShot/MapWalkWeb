import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkSeed, findDeadEndSecretDoor, findDoorNotBetweenAreas, findLopsidedShrine, findMisplacedProp, findSettingIgnored, sameCells,
} from "../../../src/core/dungeon/DungeonChecks";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { DefaultSettings, findSettingsProblem, type GeneratorSettings } from "../../../src/core/dungeon/GeneratorSettings";
import { cellSymbol, drawGridText } from "../../../src/core/dungeon/GridText";
import { CellType } from "../../../src/core/dungeon/CellType";
import { countCutOffByFurniture, countUnreachable } from "../../../src/core/dungeon/Reachability";

describe("DungeonChecks over seeds 1-500 (C#: --selftest and the seed theories)", () => {
  it("every seed passes every lasting rule", () => {
    const problems: string[] = [];
    for (let seed = 1; seed <= 500; seed++) {
      const problem = checkSeed(seed);
      if (problem !== undefined) problems.push(`seed ${seed}: ${problem}`);
    }
    expect(problems).toEqual([]);
  });
});

/**
 * Property tests with fast-check, the TypeScript cousin of CsCheck: random (seed, settings) pairs, and a rule
 * that must hold for every one. A failure is shrunk to the simplest input that still fails.
 */
const settingsArb: fc.Arbitrary<GeneratorSettings> = fc.record({
  width: fc.integer({ min: 40, max: 100 }),
  height: fc.integer({ min: 30, max: 80 }),
  maxRooms: fc.integer({ min: 2, max: 24 }),
  extraLoops: fc.integer({ min: 0, max: 6 }),
  secretDoors: fc.integer({ min: 0, max: 6 }),
  traps: fc.integer({ min: 0, max: 3 }),
  pits: fc.integer({ min: 0, max: 3 }),
  storerooms: fc.integer({ min: 0, max: 6 }),
  shrines: fc.integer({ min: 0, max: 3 }),
  chests: fc.integer({ min: 0, max: 6 }),
  looseCrates: fc.integer({ min: 0, max: 6 }),
}).map((v) => ({ ...DefaultSettings, ...v }));
const seedArb = fc.integer({ min: 1, max: 1_000_000_000 });

function sample(rule: (grid: DungeonGrid, settings: GeneratorSettings) => string | undefined): void {
  fc.assert(
    fc.property(seedArb, settingsArb, (seed, settings) => {
      const problem = rule(new DungeonGenerator(seed, settings).generate(), settings);
      if (problem !== undefined) throw new Error(problem);
    }),
    { numRuns: 300 },
  );
}

describe("generator properties (C#: GeneratorPropertyTests)", () => {
  it("every open cell is reachable", () => {
    sample((grid) => { const lost = countUnreachable(grid); return lost > 0 ? `${lost} open cells unreachable` : undefined; });
  });
  it("the same seed and settings give the same dungeon", () => {
    sample((grid, settings) => (sameCells(grid, new DungeonGenerator(grid.seed, settings).generate()) ? undefined : "a second run was different"));
  });
  it("every door joins two areas", () => { sample((grid) => findDoorNotBetweenAreas(grid)); });
  it("every secret door leads somewhere", () => { sample((grid) => findDeadEndSecretDoor(grid)); });
  it("furniture never blocks the way", () => {
    sample((grid) => { const cut = countCutOffByFurniture(grid); return cut > 0 ? `furniture cuts off ${cut} open cells` : undefined; });
  });
  it("furniture stands only where it may, and shrines are symmetrical", () => {
    sample((grid) => findMisplacedProp(grid) ?? findLopsidedShrine(grid));
  });
  it("respects the settings", () => { sample(findSettingIgnored); });
});

describe("GeneratorSettings (C#: GeneratorSettingsTests)", () => {
  it("the defaults are fine", () => { expect(findSettingsProblem(DefaultSettings)).toBeUndefined(); });
  it.each([
    [{ minRoomWidth: 0 }, "at least 1 x 1"],
    [{ maxRoomWidth: 3 }, "smaller than its minimum"],
    [{ width: 15 }, "too small"],
    [{ maxRooms: 0 }, "at least one room"],
    [{ minRoomGap: 0 }, "must not touch"],
    [{ traps: -1 }, "negative"],
    [{ chests: -1 }, "negative"],
  ])("refuses %o", (change, message) => {
    expect(findSettingsProblem({ ...DefaultSettings, ...change })).toContain(message);
    expect(() => new DungeonGenerator(1, { ...DefaultSettings, ...change })).toThrow(message);
  });
});

describe("GridText", () => {
  it("has one symbol per cell type", () => {
    expect([CellType.Rock, CellType.Floor, CellType.Door, CellType.SecretDoor, CellType.StairsDown, CellType.StairsUp, CellType.Trap, CellType.Pit]
      .map(cellSymbol).join("")).toBe("#.+S><^O");
  });
  it("draws one line per row", () => {
    const text = drawGridText(new DungeonGenerator(1).generate());
    expect(text.split("\n")).toHaveLength(DefaultSettings.height + 1);
  });
});
