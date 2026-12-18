import { describe, expect, it } from "vitest";
import { CellType } from "../../../src/core/dungeon/CellType";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import type { GridPoint } from "../../../src/core/dungeon/GridPoint";
import { Facing, PropKind } from "../../../src/core/dungeon/Prop";
import { toRadians } from "../../../src/core/Facing";
import { Player } from "../../../src/core/world/Player";
import { Tuning } from "../../../src/core/world/Tuning";
import { checkChests, checkFurnitureIsSolid } from "./PlayerChecks";

const Chest: GridPoint = { x: 3, y: 2 };
const East = Math.PI / 2, West = -Math.PI / 2;

/**
 * A 9x5 grid with a 7x3 open room. The chest in cell (3, 2) faces west, its back against the east side of the cell: it
 * stands at X 3.76 Z 2.5. A chest put elsewhere faces north.
 */
function world(x: number, yaw: number, door?: GridPoint, chest?: GridPoint): { player: Player; chests: ChestSet; doors: DoorSet } {
  const grid = new DungeonGrid(9, 5, 0);
  for (let y = 1; y <= 3; y++) for (let cx = 1; cx <= 7; cx++) grid.set(cx, y, CellType.Floor);
  if (door) {
    grid.set(door.x, door.y - 1, CellType.Rock); // a door needs walls beside it
    grid.set(door.x, door.y + 1, CellType.Rock);
    grid.setAt(door, CellType.Door);
  }
  const doors = new DoorSet(grid);
  grid.addProp({ kind: PropKind.Chest, variant: 0, cell: chest ?? Chest, facing: chest ? Facing.North : Facing.West, count: 1 });
  const chests = new ChestSet(grid);
  return { player: new Player(grid, doors, { x, z: 2.5 }, yaw, chests), chests, doors };
}

describe("Space and the chest (C#: ChestTests)", () => {
  it("facing the chest: opens it, then closes it", () => {
    const { player, chests } = world(2.5, East);
    expect([player.act(), chests.isOpen(Chest)]).toEqual(["OpenedChest", true]);
    expect([player.act(), chests.isOpen(Chest)]).toEqual(["ClosedChest", false]);
  });

  it.each([
    ["facing away", 2.5, West],
    ["more than two cells off: out of reach", 1.5, East],
  ])("%s: nothing happens", (_, x, yaw) => {
    const { player, chests } = world(x, yaw);
    expect([player.act(), chests.isOpen(Chest)]).toEqual(["Nothing", false]);
  });

  it("with a door and a chest in reach: the nearer chest wins", () => {
    // The door at (4, 2) is ahead to the left, the chest at (3, 3) ahead to the right, against the south wall.
    const door = { x: 4, y: 2 }, chest = { x: 3, y: 3 };
    const { player, chests, doors } = world(3.3, toRadians(120), door, chest);
    player.move({ x: 0, z: 0.4 });
    for (const spot of [{ x: 4.5, z: 2.5 }, chests.chests[0]?.spot ?? { x: 0, z: 0 }]) { // or this would pass without comparing them
      const to = { x: spot.x - player.position.x, z: spot.z - player.position.z }, distance = Math.hypot(to.x, to.z);
      expect(distance).toBeLessThan(Tuning.reachDistance);
      expect((to.x * player.forward.x + to.z * player.forward.z) / distance).toBeGreaterThan(0.5);
    }
    expect(player.act()).toBe("OpenedChest");
    expect([chests.isOpen(chest), doors.isOpen(door)]).toEqual([true, false]);
  });

  it("pressed right up against the chest, it still opens", () => {
    // The chest stands against its wall, so the player can walk past the middle of its cell. Measuring to the cell's
    // middle would put the chest behind them.
    const { player, chests } = world(2.5, East);
    for (let frame = 0; frame < 60; frame++) player.move({ x: 0.05, z: 0 });
    expect(player.position.x).toBeGreaterThan(3.2);
    expect([player.act(), chests.isOpen(Chest)]).toEqual(["OpenedChest", true]);
  });

  it("a cell without a chest can't be opened", () => {
    const { chests } = world(2.5, East);
    chests.setOpen({ x: 1, y: 1 }, true);
    expect(chests.isOpen({ x: 1, y: 1 })).toBe(false);
  });
});

describe("furniture in 200 dungeons", () => {
  const problems = (check: (grid: DungeonGrid) => string[]): string[] =>
    Array.from({ length: 200 }, (_, i) => i + 1).flatMap((seed) => check(new DungeonGenerator(seed).generate()).map((p) => `seed ${seed}: ${p}`));

  it("every chest can be stood in front of, opened and closed", () => { expect(problems(checkChests)).toEqual([]); });
  it("the player can't walk through any of it (C#: FurnitureTests)", () => { expect(problems(checkFurnitureIsSolid)).toEqual([]); });
});
