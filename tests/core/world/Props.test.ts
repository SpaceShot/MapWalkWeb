import { describe, expect, it } from "vitest";
import { CellType } from "../../../src/core/dungeon/CellType";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { pointKey, type GridPoint } from "../../../src/core/dungeon/GridPoint";
import { chestCell, crateCell } from "../../../src/core/dungeon/StartRoom";
import { Player } from "../../../src/core/world/Player";
import { Tuning } from "../../../src/core/world/Tuning";
import startProps from "../../fixtures/start-props.txt?raw";
import { checkStartChest, checkStartCrate } from "./PlayerChecks";

const Chest: GridPoint = { x: 3, y: 2 };
const East = Math.PI / 2, West = -Math.PI / 2;

/** A 9x5 grid with a 7x3 open room. The chest stands at (3, 2), its centre at X 3.5 Z 2.5. */
function world(x: number, yaw: number, door?: GridPoint): { player: Player; chests: ChestSet; doors: DoorSet } {
  const grid = new DungeonGrid(9, 5, 0);
  for (let y = 1; y <= 3; y++) for (let cx = 1; cx <= 7; cx++) grid.set(cx, y, CellType.Floor);
  if (door) {
    grid.set(door.x, door.y - 1, CellType.Rock); // a door needs walls beside it
    grid.set(door.x, door.y + 1, CellType.Rock);
    grid.setAt(door, CellType.Door);
  }
  const doors = new DoorSet(grid), chests = new ChestSet([Chest]);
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
    ["two cells off: out of reach", 1.5, East],
    ["standing on it", 3.4, East],
  ])("%s: nothing happens", (_, x, yaw) => {
    const { player, chests } = world(x, yaw);
    expect([player.act(), chests.isOpen(Chest)]).toEqual(["Nothing", false]);
  });

  it("with a door behind it, both in reach: the nearer chest wins", () => {
    // From X 3.35 Z 2.0 the chest is 0.5 away and the door 1.25 (reach is 1.3); face south-east, toward both.
    const door = { x: 4, y: 2 };
    const { player, chests, doors } = world(3.35, East, door);
    player.move({ x: 0, z: -0.5 });
    player.look(Math.PI / 4, 0);
    const to = { x: 4.5 - player.position.x, z: 2.5 - player.position.z }, distance = Math.hypot(to.x, to.z);
    expect(distance).toBeLessThan(Tuning.reachDistance); // or this would pass without comparing them
    expect((to.x * player.forward.x + to.z * player.forward.z) / distance).toBeGreaterThan(0.5);

    expect(player.act()).toBe("OpenedChest");
    expect([chests.isOpen(Chest), doors.isOpen(door)]).toEqual([true, false]);
  });

  it("standing on the chest still opens the door ahead", () => {
    const door = { x: 4, y: 2 };
    const { player, chests, doors } = world(3.5, East, door);
    expect(player.act()).toBe("OpenedDoor");
    expect([chests.isOpen(Chest), doors.isOpen(door)]).toEqual([false, true]);
  });

  it("a cell without a chest can't be opened", () => {
    const chests = new ChestSet([Chest]);
    chests.setOpen({ x: 1, y: 1 }, true);
    expect(chests.isOpen({ x: 1, y: 1 })).toBe(false);
  });
});

describe("the first room's props (C#: StartRoomTests)", () => {
  it("stand where the C# game puts them, seeds 1-500", () => {
    const cell = (c: GridPoint | undefined): string => (c ? pointKey(c) : "none");
    const actual = Array.from({ length: 500 }, (_, i) => {
      const grid = new DungeonGenerator(i + 1).generate();
      return `${i + 1} chest ${cell(chestCell(grid))} crate ${cell(crateCell(grid))}\n`;
    }).join("");
    expect(actual).toBe(startProps);
  });

  it("in 200 dungeons: on free floor, apart, and the chest opens and closes", () => {
    const problems = Array.from({ length: 200 }, (_, i) => i + 1).flatMap((seed) => {
      const grid = new DungeonGenerator(seed).generate();
      return [...checkStartChest(grid), ...checkStartCrate(grid)].map((p) => `seed ${seed}: ${p}`);
    });
    expect(problems).toEqual([]);
  });
});
