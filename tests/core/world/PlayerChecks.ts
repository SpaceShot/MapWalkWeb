import { DotNetRandom } from "../../../src/core/DotNetRandom";
import { CellType, isOpen } from "../../../src/core/dungeon/CellType";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import type { GridPoint } from "../../../src/core/dungeon/GridPoint";
import { chestCell, crateCell } from "../../../src/core/dungeon/StartRoom";
import { DoorLayout } from "../../../src/core/world/DoorLayout";
import { Player } from "../../../src/core/world/Player";
import { Tuning } from "../../../src/core/world/Tuning";

/** The C# `PlayerChecks` (movement and doors), ported for the tests. Each returns the problems found. */

/** Walk at a closed door (must stop), open it with Space, walk through (must pass). */
export function checkDoor(grid: DungeonGrid, cell: GridPoint): string[] {
  const problems: string[] = [];
  const doors = new DoorSet(grid);
  const layout = DoorLayout.for(grid, cell);
  const start = layout.toWorld(-0.5, 0, 0.5); // middle of the cell before the door
  const yaw = layout.eastWest ? Math.PI / 2 : Math.PI; // face +along
  const player = new Player(grid, doors, { x: start.x, z: start.z }, yaw);

  walk(player, 1.5);
  let along = alongOf(layout, player);
  if (along > layout.closedNearAlong - Tuning.playerRadius + 0.01)
    problems.push(`walked through closed door at (${cell.x}, ${cell.y}) (along ${along.toFixed(2)})`);

  const result = player.act();
  const expected = layout.secret ? "FoundSecretDoor" : "OpenedDoor";
  if (result !== expected) problems.push(`Act at (${cell.x}, ${cell.y}) gave ${result}, expected ${expected}`);

  walk(player, 1.5);
  along = alongOf(layout, player);
  if (along < 1.0) problems.push(`couldn't pass open door at (${cell.x}, ${cell.y}) (along ${along.toFixed(2)})`);
  return problems;
}

/** The first room's crate stands on free floor, and not where the chest is. */
export function checkStartCrate(grid: DungeonGrid): string[] {
  const cell = crateCell(grid), chest = chestCell(grid);
  if (!cell) return ["expected a crate in the first room, found none"];
  const problems: string[] = [];
  if (grid.at(cell) !== CellType.Floor) problems.push(`the crate at (${cell.x}, ${cell.y}) doesn't stand on floor`);
  if (chest?.x === cell.x && chest.y === cell.y) problems.push("the crate and the chest share a cell");
  return problems;
}

/** The first room's chest stands on free floor, and Space in front of it opens it, then closes it. */
export function checkStartChest(grid: DungeonGrid): string[] {
  const chests = ChestSet.inStartRoom(grid);
  const [cell] = chests.chests;
  if (!cell) return ["expected one chest in the first room, found none"];
  const problems: string[] = [];
  if (grid.at(cell) !== CellType.Floor) problems.push(`the chest at (${cell.x}, ${cell.y}) doesn't stand on floor`);
  // Stand one cell west of it, facing east. (That's the cell north of the stairs, always inside the room.)
  const player = new Player(grid, new DoorSet(grid), { x: cell.x - 0.5, z: cell.y + 0.5 }, Math.PI / 2, chests);
  for (const [expected, open] of [["OpenedChest", true], ["ClosedChest", false]] as const) {
    const result = player.act();
    if (result !== expected || chests.isOpen(cell) !== open) problems.push(`Act at the chest gave ${result}, expected ${expected}`);
  }
  return problems;
}

/** Wanders randomly (turning, walking, opening doors) and checks we never end up inside rock. */
export function checkRandomWalk(grid: DungeonGrid, seed: number, steps = 4000): string | undefined {
  const random = new DotNetRandom(seed);
  const player = Player.startInFirstRoom(grid, new DoorSet(grid), ChestSet.inStartRoom(grid));
  for (let step = 0; step < steps; step++) {
    if (random.nextMax(20) === 0) player.look(random.nextSingle() * 3 - 1.5, 0);
    if (random.nextMax(15) === 0) player.act();
    const f = player.forward;
    player.move({ x: f.x * Tuning.runSpeed * 0.05, z: f.z * Tuning.runSpeed * 0.05 });

    const p = player.position, r = Tuning.playerRadius - 0.001;
    for (const [x, z] of [[p.x - r, p.z - r], [p.x + r, p.z - r], [p.x - r, p.z + r], [p.x + r, p.z + r]] as const)
      if (!isOpen(grid.get(Math.floor(x), Math.floor(z))))
        return `random walk ended up inside rock at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) on step ${step}`;
  }
  return undefined;
}

function walk(player: Player, distance: number): void {
  const Step = 0.05; // the size of one frame's move at running speed
  for (let d = 0; d < distance; d += Step) {
    const f = player.forward;
    player.move({ x: f.x * Step, z: f.z * Step });
  }
}

/** How far along the passage the player is, in the door cell's local units. */
function alongOf(layout: DoorLayout, player: Player): number {
  return layout.eastWest ? player.position.x - layout.cell.x : player.position.z - layout.cell.y;
}
