import { DotNetRandom } from "../../../src/core/DotNetRandom";
import { isOpen } from "../../../src/core/dungeon/CellType";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import type { GridPoint } from "../../../src/core/dungeon/GridPoint";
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

/** Wanders randomly (turning, walking, opening doors) and checks we never end up inside rock. */
export function checkRandomWalk(grid: DungeonGrid, seed: number, steps = 4000): string | undefined {
  const random = new DotNetRandom(seed);
  const player = Player.startInFirstRoom(grid, new DoorSet(grid));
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
