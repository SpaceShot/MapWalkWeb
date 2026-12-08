import { describe, expect, it } from "vitest";
import { CellType } from "../../../src/core/dungeon/CellType";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { isOpen } from "../../../src/core/dungeon/CellType";
import { cellInFrontOf, populateCrowd } from "../../../src/core/world/Crowd";
import { findPath } from "../../../src/core/world/GridPath";
import { Player } from "../../../src/core/world/Player";
import { Wanderer, wrapAngle } from "../../../src/core/world/Wanderer";
import walks from "../../fixtures/wanderers.json";

/** Pathfinding and the prototype wanderers. C#: WandererTests (proto/models), plus walks recorded from the C# code. */
const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

describe("paths and wanderers (C#: WandererTests)", () => {
  it("the path between the first and last room is a chain of neighbouring open cells (seeds 1-200)", () => {
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate();
      const from = grid.rooms[0]?.center, to = grid.rooms[grid.rooms.length - 1]?.center;
      if (!from || !to) throw new Error("rooms");
      const path = findPath(grid, from, to, (c) => isOpen(grid.at(c)));
      expect(path, `seed ${seed}`).toBeDefined();
      expect(path?.at(-1)).toEqual(to);
      let previous = from;
      for (const cell of path ?? []) {
        expect(isOpen(grid.at(cell))).toBe(true);
        expect(Math.abs(cell.x - previous.x) + Math.abs(cell.y - previous.y)).toBe(1);
        previous = cell;
      }
    }
  });

  it("for two minutes, a wanderer only stands where it may go (seeds 1-200)", () => {
    for (const seed of seeds) {
      const grid = new DungeonGenerator(seed).generate();
      const wanderer = new Wanderer(grid, new DoorSet(grid), grid.rooms[0]?.center ?? { x: 0, y: 0 }, seed);
      expect(wanderer.canEnter(wanderer.cell)).toBe(true);
      for (let frame = 0; frame < 120 * 60; frame++) {
        wanderer.update(1 / 60);
        if (!wanderer.canEnter(wanderer.cell)) throw new Error(`seed ${seed}, frame ${frame}: in a ${CellType[grid.at(wanderer.cell)]} cell`);
      }
    }
  });

  it("never enters traps, pits, secret doors or rock", () => {
    const grid = new DungeonGenerator(42).generate();
    const wanderer = new Wanderer(grid, new DoorSet(grid), grid.rooms[0]?.center ?? { x: 0, y: 0 }, 1);
    for (const type of [CellType.Rock, CellType.Trap, CellType.Pit, CellType.SecretDoor])
      for (let y = 0; y < grid.height; y++)
        for (let x = 0; x < grid.width; x++)
          if (grid.get(x, y) === type) expect(wanderer.canEnter({ x, y })).toBe(false);
  });

  it("wrapAngle keeps angles in (-pi, pi], like MonoGame's MathHelper.WrapAngle", () => {
    expect(wrapAngle(0.5)).toBe(0.5);
    expect(wrapAngle(Math.fround(3 * Math.PI / 2))).toBeCloseTo(-Math.PI / 2, 5);
    expect(wrapAngle(Math.fround(-3 * Math.PI / 2))).toBeCloseTo(Math.PI / 2, 5);
  });
});

describe("wanderers walk where the C# ones walk (tests/fixtures/wanderers.json)", () => {
  it.each(walks)("seed $seed: same dungeon, same route, same moments, same doors opened", ({ seed, grid: cells, samples, openDoors }) => {
    const grid = new DungeonGenerator(seed).generate();
    let text = "";
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) text += String(grid.get(x, y));
    expect(text).toBe(cells); // the prototype's (older) generator made the same dungeon

    const doors = new DoorSet(grid);
    const wanderer = new Wanderer(grid, doors, grid.rooms[0]?.center ?? { x: 0, y: 0 }, seed);
    let s = 0;
    for (let frame = 1; frame <= 120 * 60; frame++) {
      wanderer.update(1 / 60);
      if (frame % 30 !== 0) continue;
      const [x, z, yaw, walking] = samples[s++] ?? [];
      expect([wanderer.position.x, wanderer.position.z, wanderer.walking ? 1 : 0], `frame ${frame}`).toEqual([Math.fround(x ?? NaN), Math.fround(z ?? NaN), walking]); // JSON writes floats in their shortest form
      expect(Math.abs(wrapAngle(Math.fround(wanderer.yaw - (yaw ?? 0)))), `frame ${frame} yaw`).toBeLessThan(1e-4);
    }
    expect(doors.doors.filter((d) => doors.isOpen(d)).map((d) => [d.x, d.y])).toEqual(openDoors);
  });
});

describe("the crowd (C#: Characters.Populate)", () => {
  it("everyone starts somewhere a wanderer may stand, the first one in front of the player in room 1", () => {
    for (const seed of seeds.slice(0, 50)) {
      const grid = new DungeonGenerator(seed).generate();
      const doors = new DoorSet(grid);
      const player = Player.startInFirstRoom(grid, doors);
      const near = cellInFrontOf(grid, player);
      expect(grid.rooms[0]?.contains(near.x, near.y)).toBe(true);
      const crowd = populateCrowd(grid, doors, 5, near, 2);
      expect(crowd.length).toBeGreaterThan(0);
      for (const { body } of crowd) expect(body.canEnter(body.cell)).toBe(true);
      expect(crowd[0]?.body.cell).toEqual(near);
      // Same seed, same crowd.
      const again = populateCrowd(grid, new DoorSet(grid), 5, near, 2);
      expect(again.map((m) => [m.body.position, m.modelIndex])).toEqual(crowd.map((m) => [m.body.position, m.modelIndex]));
    }
  });
});
