import { describe, expect, it } from "vitest";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DefaultSettings } from "../../../src/core/dungeon/GeneratorSettings";
import { drawGridText } from "../../../src/core/dungeon/GridText";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import gridsText from "../../fixtures/grids-default-1-500.txt?raw";
import varied from "../../fixtures/grids-varied.json";
import { furnitureLine } from "./furnitureLine";

/**
 * Same seed, same dungeon: the grids must match the ones the C# generator made (tools/FixtureExporter),
 * cell for cell, and the rooms must have the same numbers, places and sizes.
 */
function rooms(grid: DungeonGrid): string {
  return grid.rooms.map((r) => `${r.number}:${r.x},${r.y},${r.width}x${r.height}`).join(" ");
}

/** The fixture file: a "seed N rooms ..." line, then the grid's rows, for each seed. */
function parseGrids(text: string): { seed: number; rooms: string; grid: string }[] {
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  const result: { seed: number; rooms: string; grid: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^seed (\d+) rooms (.*)$/.exec(lines[i] ?? "");
    if (!match) continue;
    result.push({ seed: Number(match[1]), rooms: match[2] ?? "", grid: lines.slice(i + 1, i + 1 + DefaultSettings.height).join("\n") + "\n" });
  }
  return result;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("the generator matches the C# one", () => {
  const expected = parseGrids(gridsText);

  it("has all 500 seeds in the fixture", () => {
    expect(expected.map((e) => e.seed)).toEqual(Array.from({ length: 500 }, (_, i) => i + 1));
  });

  it("seeds 1-500 with the default settings, cell for cell", () => {
    const wrong: number[] = [];
    for (const e of expected) {
      const grid = new DungeonGenerator(e.seed).generate();
      if (drawGridText(grid) !== e.grid || rooms(grid) !== e.rooms) wrong.push(e.seed);
    }
    expect(wrong).toEqual([]);
  });

  it("seed 42, shown in full if it differs", () => {
    const e = expected.find((x) => x.seed === 42);
    expect(drawGridText(new DungeonGenerator(42).generate())).toBe(e?.grid);
  });

  it("300 random (seed, settings) pairs, like the C# property tests", async () => {
    const wrong: string[] = [];
    for (const v of varied) {
      const settings = {
        ...DefaultSettings, width: v.Width, height: v.Height, maxRooms: v.MaxRooms, extraLoops: v.ExtraLoops,
        secretDoors: v.SecretDoors, traps: v.Traps, pits: v.Pits,
        storerooms: v.Storerooms, shrines: v.Shrines, chests: v.Chests, looseCrates: v.LooseCrates,
      };
      const grid = new DungeonGenerator(v.seed, settings).generate();
      if (rooms(grid) !== v.rooms || (await sha256(drawGridText(grid))) !== v.sha256 ||
        (await sha256(furnitureLine(grid))) !== v.furnitureSha256) wrong.push(`seed ${v.seed} ${JSON.stringify(settings)}`);
    }
    expect(wrong).toEqual([]);
  });
});
