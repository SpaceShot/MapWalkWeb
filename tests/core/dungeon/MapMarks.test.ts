import { describe, expect, it } from "vitest";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { mapMarks, speaksFor } from "../../../src/core/dungeon/MapMarks";
import { Facing, PropKind } from "../../../src/core/dungeon/Prop";
import { Room } from "../../../src/core/dungeon/Room";
import marksText from "../../fixtures/map-marks-1-500.txt?raw";

/* Which furniture gets a symbol on the pencil map. C#: the MapMarks tests in FurnitureTests. */
describe("map marks", () => {
  it("the same symbols as the C# game, in the same order (seeds 1-500)", () => {
    const expected = marksText.trim().split("\n");
    expect(expected.length).toBe(500);
    expect(expected.map((_, i) => {
      const marks = mapMarks(new DungeonGenerator(i + 1).generate());
      return `${i + 1} ${marks.map((m) => [PropKind[m.prop.kind], m.prop.cell.x, m.prop.cell.y, m.covers].join(",")).join(" ")}`;
    })).toEqual(expected);
  });

  it("leave things out, but never lie (200 dungeons)", () => {
    const landmarks = [PropKind.Table, PropKind.Altar, PropKind.Statue, PropKind.Chest];
    for (let seed = 1; seed <= 200; seed++) {
      const grid = new DungeonGenerator(seed).generate(), marks = mapMarks(grid);
      const problems = [
        ...marks.filter((m) => !grid.props.includes(m.prop)).map(() => "a symbol on nothing"),
        ...grid.props.filter((p) => !marks.some((m) => speaksFor(grid, m.prop, p))).map(() => "a piece without a symbol near it"),
        ...landmarks.filter((k) => grid.props.filter((p) => p.kind === k).length !== marks.filter((m) => m.prop.kind === k).length)
          .map((k) => `a ${PropKind[k]} without its own symbol`),
      ];
      expect(problems, `seed ${seed}`).toEqual([]);
      expect(marks.reduce((sum, m) => sum + m.covers, 0), `seed ${seed}: pieces counted`).toBe(grid.props.length);
    }
  });

  it("one symbol for the barrels around a spot, and not across rooms", () => {
    const grid = new DungeonGrid(20, 10, 0);
    grid.rooms.push(new Room(1, 1, 1, 8, 5), new Room(2, 10, 1, 5, 5));
    const add = (kind: PropKind, x: number): void => { grid.addProp({ kind, variant: 0, cell: { x, y: 1 }, facing: Facing.South, count: 1 }); };
    for (const x of [1, 3, 5, 8, 10]) add(PropKind.Barrel, x); // 1, 3, 5 huddle around 3; 8 is too far away; 10 is in the other room
    add(PropKind.Crate, 4); // another kind: its own symbol
    expect(mapMarks(grid).map((m) => [PropKind[m.prop.kind], m.prop.cell.x, m.covers]))
      .toEqual([["Barrel", 3, 3], ["Barrel", 8, 1], ["Barrel", 10, 1], ["Crate", 4, 1]]);
  });
});
