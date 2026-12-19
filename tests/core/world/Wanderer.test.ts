import { describe, expect, it } from "vitest";
import { CellType, isDoor, isOpen } from "../../../src/core/dungeon/CellType";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import type { GridPoint } from "../../../src/core/dungeon/GridPoint";
import { wrapAngle } from "../../../src/core/Facing";
import { StepSeconds } from "../../../src/core/replays/Replay";
import { createCrowd } from "../../../src/core/world/Crowd";
import { GridPath } from "../../../src/core/world/GridPath";
import { Player } from "../../../src/core/world/Player";
import { Wanderer } from "../../../src/core/world/Wanderer";
import crowdsText from "../../fixtures/crowds.txt?raw";

/* Pathfinding, and the characters that wander the dungeon. C#: WandererTests. */
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
const centre = (grid: DungeonGrid, room: number): GridPoint => grid.rooms.at(room)?.center ?? { x: 0, y: 0 };

describe("paths (C#: GridPath)", () => {
  it("from the first room to the last: a chain of neighbouring open cells (200 dungeons)", () => {
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate(), search = new GridPath(grid);
      const path = new Int32Array(search.maxSteps);
      const steps = search.find(centre(grid, 0), centre(grid, -1), (x, y) => grid.isOpen(x, y), path);
      const cells = [centre(grid, 0), ...[...path.subarray(0, steps)].map((slot) => search.cellAt(slot))];
      expect(steps, `seed ${seed}`).toBeGreaterThan(0);
      expect(cells.at(-1)).toEqual(centre(grid, -1));
      expect(cells.filter((c) => !isOpen(grid.at(c)))).toEqual([]);
      expect(cells.slice(1).every((c, i) => Math.abs(c.x - (cells[i]?.x ?? 0)) + Math.abs(c.y - (cells[i]?.y ?? 0)) === 1)).toBe(true);
    }
  });

  it("walled off: -1; already there: 0", () => {
    const grid = new DungeonGenerator(42).generate(), search = new GridPath(grid), path = new Int32Array(search.maxSteps);
    expect(search.find(centre(grid, 0), centre(grid, 1), () => false, path)).toBe(-1);
    expect(search.find(centre(grid, 0), centre(grid, 0), () => false, path)).toBe(0);
  });
});

describe("a wanderer (C#: Wanderer)", () => {
  it("for two minutes: stands only where it may, and never in a closed or secret door (200 dungeons)", () => {
    const problems: string[] = [];
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate(), doors = new DoorSet(grid);
      const wanderer = new Wanderer(grid, doors, centre(grid, 0), seed);
      for (let frame = 0; frame < 120 * 60; frame++) {
        wanderer.update(StepSeconds);
        const { cell } = wanderer, type = grid.at(cell);
        if (!wanderer.canEnter(cell.x, cell.y) || grid.hasProp(cell.x, cell.y) || (isDoor(type) && !doors.isOpen(cell))) {
          problems.push(`seed ${seed}, frame ${frame}: in a ${CellType[type]} cell at ${cell.x},${cell.y}`);
          break;
        }
      }
      for (const door of doors.doors) if (grid.at(door) === CellType.SecretDoor && doors.isOpen(door)) problems.push(`seed ${seed}: opened a secret door`);
    }
    expect(problems).toEqual([]);
  });

  it("stands still for as long as it says (200 dungeons)", () => { // the archer counts on it before he changes weapons
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate();
      const wanderer = new Wanderer(grid, new DoorSet(grid), centre(grid, 0), seed);
      let promised = 0, broken = -1;
      for (let frame = 0; frame < 120 * 60 && broken < 0; frame++) {
        wanderer.update(StepSeconds);
        promised -= StepSeconds;
        if (promised > 0.01 && wanderer.walking) broken = frame;
        promised = Math.max(promised, wanderer.standsFor);
      }
      expect(broken, `seed ${seed}: walks off early, at this frame`).toBe(-1);
    }
  });

  it("does open doors: ten minutes in seed 42", () => { // the test above would also pass for one that never leaves its room
    const grid = new DungeonGenerator(42).generate(), doors = new DoorSet(grid);
    const wanderer = new Wanderer(grid, doors, centre(grid, 0), 1);
    for (let frame = 0; frame < 10 * 60 * 60; frame++) wanderer.update(StepSeconds);
    expect(doors.doors.some((door) => doors.isOpen(door))).toBe(true);
  });

  it("never enters rock, traps, pits or secret doors, even one the player has opened", () => {
    const grid = new DungeonGenerator(42).generate(), doors = new DoorSet(grid);
    for (const door of doors.doors) doors.setOpen(door, true);
    const wanderer = new Wanderer(grid, doors, centre(grid, 0), 1);
    const refused = new Set<CellType>();
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++)
        if (!wanderer.canEnter(x, y) && !grid.hasProp(x, y)) refused.add(grid.get(x, y));
        else refused.delete(grid.get(x, y));
    expect([...refused].sort()).toEqual([CellType.Rock, CellType.Trap, CellType.Pit, CellType.SecretDoor].sort());
  });
});

describe("the crowd (C#: Crowd)", () => {
  it("starts where it may stand: the first in the first room, the rest elsewhere (200 dungeons)", () => {
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate(), doors = new DoorSet(grid);
      const crowd = createCrowd(grid, doors, Player.startInFirstRoom(grid, doors), 5);
      expect(crowd.filter((c) => !c.canEnter(c.cell.x, c.cell.y)), `seed ${seed}`).toEqual([]);
      expect(crowd.map((c) => grid.rooms[0]?.contains(c.cell.x, c.cell.y)), `seed ${seed}`).toEqual([true, false, false, false, false]);
    }
  });
});

describe("the knight and four zombies match the C# game (200 dungeons, two minutes)", () => {
  const LinesPerSeed = 15; // the seed, the start, 12 samples, open doors
  const lines = crowdsText.trimEnd().split("\n");
  const numbers = (line = ""): number[][] => line.split(" ").map((one) => one.split(",").map(Number));

  it("same starts, same routes at the same moments, same doors opened", () => {
    expect(lines.length).toBe(200 * LinesPerSeed);
    for (const seed of seeds) {
      const block = lines.slice((seed - 1) * LinesPerSeed, seed * LinesPerSeed);
      const grid = new DungeonGenerator(seed).generate(), doors = new DoorSet(grid);
      const crowd = createCrowd(grid, doors, Player.startInFirstRoom(grid, doors), 5);
      expect(`seed ${seed}`).toBe(block[0]);
      for (let sample = 0; sample <= 12; sample++) {
        if (sample > 0) for (let frame = 0; frame < 600; frame++) for (const one of crowd) one.update(StepSeconds);
        const expected = numbers(block[1 + sample]), when = `seed ${seed}, ${sample * 10} s`;
        // Places to the last bit. Facing to a ten-thousandth: atan2 may differ in its last bit between .NET and V8.
        expect(crowd.map((c) => [c.position.x, c.position.z, c.walking ? 1 : 0]), when).toEqual(expected.map(([x, z, , walking]) => [x, z, walking]));
        const turned = crowd.map((c, i) => Math.abs(wrapAngle(c.yaw - (expected[i]?.[2] ?? NaN))));
        expect(Math.max(...turned), `${when}: facing`).toBeLessThan(1e-4);
      }
      expect(`open ${doors.doors.filter((d) => doors.isOpen(d)).map((d) => `${d.x},${d.y}`).join(" ")}`.trimEnd()).toBe(block[14]?.trimEnd());
    }
  });
});
