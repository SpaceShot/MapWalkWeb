import { describe, expect, it } from "vitest";
import { findLopsidedShrine, sameCells } from "../../../src/core/dungeon/DungeonChecks";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { DefaultSettings, type GeneratorSettings } from "../../../src/core/dungeon/GeneratorSettings";
import { stableHash } from "../../../src/core/dungeon/generation/StableHash";
import { Facing, PropKind, RoomTheme, type Prop } from "../../../src/core/dungeon/Prop";
import { footprint, itemCentre, itemYaw, shapeOf } from "../../../src/core/dungeon/PropLayout";
import { Room } from "../../../src/core/dungeon/Room";
import furnitureText from "../../fixtures/furniture-1-500.txt?raw";
import layoutText from "../../fixtures/prop-layout.txt?raw";
import { furnitureLine } from "./furnitureLine";

/*
 * C#: FurnitureTests and ShrineTests. The lasting rules (furniture never blocks the way, stands only where it may,
 * shrines are symmetrical) are in DungeonChecks and run over 500 seeds in Generator.test.ts.
 */
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
const generate = (seed: number, change: Partial<GeneratorSettings> = {}): DungeonGrid =>
  new DungeonGenerator(seed, { ...DefaultSettings, ...change }).generate();
const kinds = [PropKind.Crate, PropKind.Barrel, PropKind.Table, PropKind.Altar, PropKind.Statue, PropKind.Chest];
const facings = [Facing.North, Facing.East, Facing.South, Facing.West];
const prop = (kind: PropKind, x: number, y: number, facing: Facing, count = 1): Prop => ({ kind, variant: 0, cell: { x, y }, facing, count });

describe("furniture matches the C# game", () => {
  it("every piece and theme of seeds 1-500, in the order they were placed", () => {
    const expected = furnitureText.trim().split("\n");
    expect(expected.length).toBe(500);
    expect(expected.map((_, i) => `${i + 1} ${furnitureLine(generate(i + 1))}`)).toEqual(expected);
  });

  it("every item's place, turn and collision box, to the last bit", () => {
    const lines = layoutText.trim().split("\n");
    expect(lines.length).toBe(180); // 9 kinds and counts x 4 facings x 5 cells
    for (const line of lines) {
      const [kind, facing, count, x, y, ...numbers] = line.split(" ");
      const p = prop(PropKind[kind as keyof typeof PropKind], Number(x), Number(y), Facing[facing as keyof typeof Facing], Number(count));
      const box = footprint(p);
      const items = Array.from({ length: p.count }, (_, i) => ({ ...itemCentre(p, i), yaw: itemYaw(p, i) }));
      expect([box.minX, box.minZ, box.maxX, box.maxZ, ...items.flatMap((i) => [i.x, i.z, i.yaw])], line)
        .toEqual(numbers.filter((n) => n !== "box" && n !== "item").map(Number));
    }
  });
});

describe("streams: decorating never moves a wall", () => {
  it("the hash gives the same numbers on every computer", () => {
    // The same pinned values as the C# test. If these change, every dungeon's furniture moves.
    expect([stableHash(42, "dressing"), stableHash(1, "dressing")]).toEqual([-289596818, 169273905]);
    expect(stableHash(42, "lore")).not.toBe(stableHash(42, "dressing"));
  });

  it("the same dungeon with and without furniture has the same cells", () => {
    for (const seed of seeds) {
      const bare = generate(seed, { storerooms: 0, shrines: 0, chests: 0, looseCrates: 0 });
      expect(bare.props).toEqual([]);
      expect(sameCells(bare, generate(seed)), `seed ${seed}`).toBe(true);
    }
  });

  it("shrines never move a storeroom", () => {
    for (const seed of seeds) {
      const without = generate(seed, { chests: 0, looseCrates: 0, shrines: 0 }).props;
      const withShrine = generate(seed, { chests: 0, looseCrates: 0 }).props;
      expect(withShrine.slice(0, without.length), `seed ${seed}`).toEqual(without);
      expect(withShrine.slice(without.length).every((p) => p.kind === PropKind.Altar || p.kind === PropKind.Statue)).toBe(true);
    }
  });

  it("more loose crates never move a chest", () => {
    const chests = (grid: DungeonGrid): Prop[] => grid.props.filter((p) => p.kind === PropKind.Chest);
    for (const seed of seeds) expect(chests(generate(seed, { looseCrates: 6 })), `seed ${seed}`).toEqual(chests(generate(seed)));
  });
});

describe("what a dungeon holds", () => {
  it("two furnished storerooms, never the first room", () => {
    for (const seed of seeds) {
      const grid = generate(seed);
      expect([...grid.themes.values()].filter((t) => t === RoomTheme.Storeroom).length, `seed ${seed}`)
        .toBe(Math.min(DefaultSettings.storerooms, grid.rooms.length - 1));
      expect(grid.themes.has(1)).toBe(false);
      for (const number of grid.themes.keys()) expect(grid.props.some((p) => grid.roomAt(p.cell.x, p.cell.y)?.number === number)).toBe(true);
    }
  });

  it("a shrine in most dungeons", () => {
    // It needs a big room with a middle to its wall, so some have none. If that becomes common, nothing else would tell us.
    expect(seeds.filter((seed) => [...generate(seed).themes.values()].includes(RoomTheme.Shrine)).length).toBeGreaterThanOrEqual(150);
  });

  it("one to three chests, one per room, none in a shrine", () => {
    for (const seed of seeds) {
      const grid = generate(seed);
      const rooms = grid.props.filter((p) => p.kind === PropKind.Chest).map((p) => grid.roomAt(p.cell.x, p.cell.y));
      expect(rooms.length).toBeGreaterThanOrEqual(1);
      expect(rooms.length).toBeLessThanOrEqual(DefaultSettings.chests);
      expect(new Set(rooms).size, `seed ${seed}`).toBe(rooms.length);
      expect(rooms.some((r) => r && grid.themeOf(r) === RoomTheme.Shrine)).toBe(false);
    }
  });

  it("the symmetry rule catches a statue without a twin", () => {
    const grid = new DungeonGrid(12, 12, 0);
    grid.rooms.push(new Room(1, 1, 1, 7, 7));
    grid.themes.set(1, RoomTheme.Shrine);
    grid.addProp(prop(PropKind.Altar, 4, 1, Facing.South));
    grid.addProp(prop(PropKind.Statue, 2, 1, Facing.South));
    grid.addProp(prop(PropKind.Statue, 6, 1, Facing.South));
    expect(findLopsidedShrine(grid)).toBeUndefined();
    grid.addProp(prop(PropKind.Statue, 1, 4, Facing.East));
    expect(findLopsidedShrine(grid)).toContain("no twin");
  });
});

describe("where it stands", () => {
  it("every kind fits inside its cell, in every facing, at its largest count", () => {
    for (const kind of kinds)
      for (const facing of facings) {
        const box = footprint(prop(kind, 5, 5, facing, shapeOf(kind).maxCount));
        expect(box.minX >= 5 && box.minZ >= 5 && box.maxX <= 6 && box.maxZ <= 6, `${PropKind[kind]} facing ${Facing[facing]}`).toBe(true);
      }
  });

  it("wall furniture stands against the wall behind it, not in the middle", () => {
    const box = footprint(prop(PropKind.Barrel, 5, 5, Facing.South)); // wall to the north
    expect(box.minZ).toBeLessThan(5.1);
    expect(box.maxZ).toBeLessThan(5.5);
  });

  it("one piece per cell, and the last one can be taken back", () => {
    const grid = new DungeonGrid(8, 8, 0), barrel = prop(PropKind.Barrel, 5, 5, Facing.South);
    grid.addProp(barrel);
    expect(() => { grid.addProp(barrel); }).toThrow("already has furniture");
    grid.removeLastProp();
    expect([grid.hasProp(5, 5), grid.props.length]).toEqual([false, 0]);
  });
});
