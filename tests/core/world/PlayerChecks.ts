import { DotNetRandom } from "../../../src/core/DotNetRandom";
import { isOpen } from "../../../src/core/dungeon/CellType";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { samePoint, type GridPoint } from "../../../src/core/dungeon/GridPoint";
import { PropKind, stepOf } from "../../../src/core/dungeon/Prop";
import { footprint, shapeOf } from "../../../src/core/dungeon/PropLayout";
import { StepSeconds } from "../../../src/core/replays/Replay";
import { boxAround, overlaps } from "../../../src/core/world/Box2";
import { DoorLayout } from "../../../src/core/world/DoorLayout";
import { Player } from "../../../src/core/world/Player";
import { NoInput } from "../../../src/core/world/PlayerInput";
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

/** Every chest has room in front of it to stand, and Space there opens it, then closes it. */
export function checkChests(grid: DungeonGrid): string[] {
  const problems: string[] = [];
  const chests = new ChestSet(grid);
  for (const { kind, facing, cell } of grid.props) {
    if (kind !== PropKind.Chest) continue;
    const front = stepOf(facing), spot = chests.chests.find((c) => samePoint(c.cell, cell))?.spot ?? { x: 0, z: 0 };
    const player = new Player(grid, new DoorSet(grid), { x: spot.x + front.x * 0.7, z: spot.z + front.y * 0.7 }, Math.atan2(-front.x, front.y), chests);
    if (player.isBlocked() || grid.hasProp(cell.x + front.x, cell.y + front.y)) problems.push(`no room to stand in front of the chest at (${cell.x}, ${cell.y})`);
    for (const [expected, open] of [["OpenedChest", true], ["ClosedChest", false]] as const) {
      const result = player.act();
      if (result !== expected || chests.isOpen(cell) !== open) problems.push(`Act at the chest (${cell.x}, ${cell.y}) gave ${result}, expected ${expected}`);
    }
  }
  return problems;
}

/** Walks straight at every piece against a wall for two seconds, from 1.3 cells away: must stop at its front edge. */
export function checkFurnitureIsSolid(grid: DungeonGrid): string[] {
  const problems: string[] = [];
  const doors = new DoorSet(grid);
  for (const prop of grid.props) {
    if (!shapeOf(prop.kind).againstWall) continue;
    const front = stepOf(prop.facing), box = footprint(prop);
    const start = { x: (box.minX + box.maxX) / 2 + front.x * 1.3, z: (box.minZ + box.maxZ) / 2 + front.y * 1.3 };
    const player = new Player(grid, doors, start, Math.atan2(-front.x, front.y)); // facing the wall
    if (player.isBlocked()) continue; // something else stands there; other pieces cover the rule
    for (let frame = 0; frame < 120; frame++) player.apply({ ...NoInput, forward: 1 }, StepSeconds);
    if (overlaps(boxAround(player.position.x, player.position.z, Tuning.playerRadius), box))
      problems.push(`walked into the ${PropKind[prop.kind]} at (${prop.cell.x}, ${prop.cell.y})`);
  }
  return problems;
}

/** Wanders randomly (turning, walking, opening doors) and checks we never end up inside rock. */
export function checkRandomWalk(grid: DungeonGrid, seed: number, steps = 4000): string | undefined {
  const random = new DotNetRandom(seed);
  const player = Player.startInFirstRoom(grid, new DoorSet(grid), new ChestSet(grid));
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
