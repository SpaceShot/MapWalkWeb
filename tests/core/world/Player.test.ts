import { describe, expect, it } from "vitest";
import { CellType } from "../../../src/core/dungeon/CellType";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { box, boxAround, boxFromCorners, overlaps } from "../../../src/core/world/Box2";
import { DoorAnimator } from "../../../src/core/world/DoorAnimator";
import { describeDungeon } from "../../../src/core/world/DungeonReport";
import { Player } from "../../../src/core/world/Player";
import describe42 from "../../fixtures/describe-42.txt?raw";
import { checkDoor, checkRandomWalk } from "./PlayerChecks";

const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

describe("walking (C#: PlayerTests, seeds 1-200)", () => {
  it("every door stops the player when closed and lets them through when opened", () => {
    const problems: string[] = [];
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate();
      for (const door of new DoorSet(grid).doors) problems.push(...checkDoor(grid, door).map((p) => `seed ${seed}: ${p}`));
    }
    expect(problems).toEqual([]);
  });

  it("a random walk never ends up inside rock", () => {
    const problems = seeds.map((seed) => checkRandomWalk(new DungeonGenerator(seed).generate(), seed)).filter((p) => p !== undefined);
    expect(problems).toEqual([]);
  });

  it("the start in the first room is not blocked", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = Player.startInFirstRoom(grid, new DoorSet(grid));
    expect(player.isBlocked()).toBe(false);
    expect(grid.roomAt(player.cell.x, player.cell.y)).toBe(grid.rooms[0]);
  });

  it("spawning in rock or off the map is refused with a reason", () => {
    const grid = new DungeonGenerator(42).generate();
    expect(Player.trySpawnAt(grid, new DoorSet(grid), 0.5, 0.5, 0)).toContain("rock");
    expect(Player.trySpawnAt(grid, new DoorSet(grid), -5, 10, 0)).toContain("off the map");
  });

  it("spawning by seed 42's secret door faces west", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = Player.trySpawnAt(grid, new DoorSet(grid), 38.5, 8.5, 270);
    if (typeof player === "string") throw new Error(player);
    expect(player.forward.x).toBeCloseTo(-1, 3);
  });

  it("sliding: walking diagonally into a wall keeps the sideways motion", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = Player.startInFirstRoom(grid, new DoorSet(grid));
    for (let i = 0; i < 200; i++) player.move({ x: 0.05, z: -0.05 }); // north-east, into the room's corner area
    expect(player.isBlocked()).toBe(false);
  });
});

describe("Box2 (C#: Box2Tests)", () => {
  it("overlapping boxes overlap", () => {
    const a = boxFromCorners(0, 0, 1, 1), b = boxFromCorners(0.5, 0.5, 1.5, 1.5);
    expect(overlaps(a, b) && overlaps(b, a)).toBe(true);
  });
  it("touching at an edge is not overlapping (or the player would stick to walls)", () => {
    expect(overlaps(boxFromCorners(0, 0, 1, 1), boxFromCorners(1, 0, 2, 1))).toBe(false);
  });
  it("around makes a box centred on the point", () => {
    expect(boxAround(2, 3, 0.25)).toEqual(box(1.75, 2.75, 2.25, 3.25));
  });
});

describe("DoorSet (C#: DoorSetTests)", () => {
  /** A 5x3 grid: one row of floor with a door in the middle. */
  function corridorWithDoor(): DungeonGrid {
    const grid = new DungeonGrid(5, 3, 0);
    for (let x = 0; x < 5; x++) grid.set(x, 1, CellType.Floor);
    grid.set(2, 1, CellType.Door);
    return grid;
  }
  it("finds the door, and it starts closed", () => {
    const doors = new DoorSet(corridorWithDoor());
    expect(doors.doors).toEqual([{ x: 2, y: 1 }]);
    expect(doors.isOpen({ x: 2, y: 1 })).toBe(false);
  });
  it("opens and closes a door", () => {
    const doors = new DoorSet(corridorWithDoor());
    doors.setOpen({ x: 2, y: 1 }, true);
    expect(doors.isOpen({ x: 2, y: 1 })).toBe(true);
    doors.setOpen({ x: 2, y: 1 }, false);
    expect(doors.isOpen({ x: 2, y: 1 })).toBe(false);
  });
  it("ignores a floor cell", () => {
    const doors = new DoorSet(corridorWithDoor());
    doors.setOpen({ x: 0, y: 1 }, true);
    expect(doors.isDoor({ x: 0, y: 1 }) || doors.isOpen({ x: 0, y: 1 })).toBe(false);
  });
});

describe("DoorAnimator", () => {
  it("settle puts every door where it's heading, without waiting", () => {
    const grid = new DungeonGenerator(42).generate();
    const doors = new DoorSet(grid);
    const [opened, ...others] = doors.doors;
    if (!opened) throw new Error("seed 42 has doors");
    doors.setOpen(opened, true);
    const animator = new DoorAnimator(grid, doors);
    animator.settle();
    expect(animator.eased(opened)).toBe(1);
    expect(others.map((d) => animator.eased(d))).toEqual(others.map(() => 0));
  });
  it("eases toward open over the door's time", () => {
    const grid = new DungeonGenerator(42).generate();
    const doors = new DoorSet(grid);
    const door = doors.doors.find((d) => grid.at(d) === CellType.Door);
    if (!door) throw new Error("seed 42 has an ordinary door");
    doors.setOpen(door, true);
    const animator = new DoorAnimator(grid, doors);
    animator.update(0.225); // half of DoorOpenSeconds
    expect(animator.eased(door)).toBeCloseTo(0.5, 5);
    animator.update(1);
    expect(animator.eased(door)).toBe(1);
  });
});

describe("the dungeon report matches the C# --describe output", () => {
  it("seed 42", () => {
    expect(describeDungeon(new DungeonGenerator(42).generate())).toBe(describe42.replaceAll("\r\n", "\n"));
  });
});
