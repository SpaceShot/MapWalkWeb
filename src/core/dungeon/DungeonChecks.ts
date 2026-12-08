import { CellType, isDoor } from "./CellType";
import { DungeonGenerator } from "./DungeonGenerator";
import type { DungeonGrid } from "./DungeonGrid";
import type { GeneratorSettings } from "./GeneratorSettings";
import { pointKey, samePoint, type GridPoint } from "./GridPoint";

/**
 * Rules every generated dungeon must follow. C#: `DungeonChecks`. Each `find...` returns a description of the
 * first broken spot, or undefined when the rule holds. Run by the Vitest seed sweeps and fast-check properties.
 * These are rules meant to last as the dungeon grows, not today's layout choices.
 */
export const MinRooms = 4;

/** Checks one seed with the default settings. Returns the first problem found, or undefined if it's fine. */
export function checkSeed(seed: number): string | undefined {
  const a = new DungeonGenerator(seed).generate();
  const b = new DungeonGenerator(seed).generate();
  return !sameCells(a, b) ? "not deterministic" :
    a.rooms.length < MinRooms ? `only ${a.rooms.length} rooms` :
    checkLayout(a);
}

/** Every lasting layout rule, in one call. */
export function checkLayout(grid: DungeonGrid): string | undefined {
  const lost = countUnreachable(grid);
  return lost > 0 ? `${lost} open cells unreachable` : findDoorNotBetweenAreas(grid) ?? findDeadEndSecretDoor(grid);
}

export function sameCells(a: DungeonGrid, b: DungeonGrid): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) if (a.get(x, y) !== b.get(x, y)) return false;
  return true;
}

/** Flood fill from the first room's centre, then count open cells it didn't reach. */
export function countUnreachable(grid: DungeonGrid): number {
  const first = grid.rooms[0];
  if (first === undefined) return 0;
  const seen = new Set<string>([pointKey(first.center)]);
  const queue: GridPoint[] = [first.center];
  for (let p = queue.shift(); p !== undefined; p = queue.shift()) {
    for (const n of neighbours(p)) {
      if (!grid.isOpen(n.x, n.y) || seen.has(pointKey(n))) continue;
      seen.add(pointKey(n));
      queue.push(n);
    }
  }
  let unreachable = 0;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) if (grid.isOpen(x, y) && !seen.has(pointKey({ x, y }))) unreachable++;
  return unreachable;
}

/** Rule: a door is a doorway between two different areas (two rooms, or a room and a corridor). */
export function findDoorNotBetweenAreas(grid: DungeonGrid): string | undefined {
  for (const door of allDoors(grid)) {
    const sides = passage(grid, door);
    if (sides === undefined) return `door at (${door.x}, ${door.y}) isn't shaped like a doorway`;
    const [a, b] = sides;
    if (grid.roomAt(a.x, a.y) === grid.roomAt(b.x, b.y)) return `door at (${door.x}, ${door.y}) has the same area on both sides`;
  }
  return undefined;
}

/** Rule: a secret door leads somewhere: following a corridor beyond it reaches another door or a room. */
export function findDeadEndSecretDoor(grid: DungeonGrid): string | undefined {
  for (const secret of allDoors(grid).filter((d) => grid.at(d) === CellType.SecretDoor)) {
    const sides = passage(grid, secret);
    if (sides === undefined) continue; // findDoorNotBetweenAreas reports this
    const [a, b] = sides;
    const roomSide = grid.doorRoomSide(secret);
    const farSide = samePoint(roomSide, a) ? b : a;
    if (grid.roomAt(farSide.x, farSide.y) !== undefined) continue; // opens straight into another room

    const seen = new Set<string>([pointKey(secret), pointKey(farSide)]);
    const queue: GridPoint[] = [farSide];
    let found = false;
    for (let p = queue.shift(); !found && p !== undefined; p = queue.shift()) {
      for (const n of neighbours(p)) {
        if (seen.has(pointKey(n)) || !grid.isOpen(n.x, n.y)) { seen.add(pointKey(n)); continue; }
        seen.add(pointKey(n));
        if (isDoor(grid.at(n)) || grid.roomAt(n.x, n.y) !== undefined) { found = true; break; }
        queue.push(n);
      }
    }
    if (!found) return `secret door at (${secret.x}, ${secret.y}) opens onto a dead end`;
  }
  return undefined;
}

/** Rule: the dungeon is what the settings asked for. */
export function findSettingIgnored(grid: DungeonGrid, settings: GeneratorSettings): string | undefined {
  let doors = 0, secret = 0, traps = 0, pits = 0;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      switch (grid.get(x, y)) {
        case CellType.Door: doors++; break;
        case CellType.SecretDoor: doors++; secret++; break;
        case CellType.Trap: traps++; break;
        case CellType.Pit: pits++; break;
        default: break;
      }
    }
  const expectedSecret = Math.min(settings.secretDoors, Math.max(doors - 1, 0));
  return (
    grid.width !== settings.width || grid.height !== settings.height ? `size ${grid.width} x ${grid.height}, asked for ${settings.width} x ${settings.height}` :
    grid.rooms.length > settings.maxRooms ? `${grid.rooms.length} rooms, asked for at most ${settings.maxRooms}` :
    secret !== expectedSecret ? `${secret} secret doors out of ${doors} doors, expected ${expectedSecret}` :
    traps > settings.traps ? `${traps} traps, asked for at most ${settings.traps}` :
    pits > settings.pits ? `${pits} pits, asked for at most ${settings.pits}` :
    undefined
  );
}

/** Every door and secret door, in reading order. */
export function allDoors(grid: DungeonGrid): GridPoint[] {
  const doors: GridPoint[] = [];
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) if (isDoor(grid.get(x, y))) doors.push({ x, y });
  return doors;
}

/** A door's two open sides, if it is doorway-shaped. */
function passage(grid: DungeonGrid, d: GridPoint): [GridPoint, GridPoint] | undefined {
  const west = grid.isOpen(d.x - 1, d.y), east = grid.isOpen(d.x + 1, d.y);
  const north = grid.isOpen(d.x, d.y - 1), south = grid.isOpen(d.x, d.y + 1);
  if (west && east && !north && !south) return [{ x: d.x - 1, y: d.y }, { x: d.x + 1, y: d.y }];
  if (north && south && !west && !east) return [{ x: d.x, y: d.y - 1 }, { x: d.x, y: d.y + 1 }];
  return undefined;
}

function neighbours(p: GridPoint): GridPoint[] {
  return [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
}
