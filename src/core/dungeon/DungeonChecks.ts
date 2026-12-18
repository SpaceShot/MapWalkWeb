import { CellType, isDoor } from "./CellType";
import { DungeonGenerator } from "./DungeonGenerator";
import type { DungeonGrid } from "./DungeonGrid";
import type { GeneratorSettings } from "./GeneratorSettings";
import { pointKey, samePoint, type GridPoint } from "./GridPoint";
import { isNorthSouth, PropKind, RoomTheme } from "./Prop";
import { footprint } from "./PropLayout";
import { countCutOffByFurniture, countUnreachable } from "./Reachability";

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
  return !sameCells(a, b) || JSON.stringify(a.props) !== JSON.stringify(b.props) ? "not deterministic" :
    a.rooms.length < MinRooms ? `only ${a.rooms.length} rooms` :
    checkLayout(a);
}

/** Every lasting layout rule, in one call. */
export function checkLayout(grid: DungeonGrid): string | undefined {
  const lost = countUnreachable(grid);
  if (lost > 0) return `${lost} open cells unreachable`;
  const cutOff = countCutOffByFurniture(grid);
  return findDoorNotBetweenAreas(grid) ?? findDeadEndSecretDoor(grid) ??
    (cutOff > 0 ? `furniture cuts off ${cutOff} open cells` : undefined) ??
    findMisplacedProp(grid) ?? findLopsidedShrine(grid);
}

export function sameCells(a: DungeonGrid, b: DungeonGrid): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) if (a.get(x, y) !== b.get(x, y)) return false;
  return true;
}

/**
 * Rule: furniture stands on plain floor inside a room (never the first; only chests and crates outside themed rooms),
 * never next to a way into the room (a door or an open wall), never on the room's number on the map, and fits inside
 * its cell.
 */
export function findMisplacedProp(grid: DungeonGrid): string | undefined {
  for (const prop of grid.props) {
    const { x, y } = prop.cell;
    const name = `${PropKind[prop.kind]} at (${x}, ${y})`;
    const room = grid.roomAt(x, y), body = footprint(prop);
    if (room === undefined || room === grid.rooms[0]) return `${name} is in ${room ? "the first room" : "no room"}`;
    if (grid.themeOf(room) === RoomTheme.None && prop.kind !== PropKind.Chest && prop.kind !== PropKind.Crate) return `${name} is not in a themed room`;
    if (grid.get(x, y) !== CellType.Floor) return `${name} stands on ${CellType[grid.get(x, y)]}`;
    if (neighbours(prop.cell).some((n) => !room.contains(n.x, n.y) && grid.isOpen(n.x, n.y))) return `${name} is in a way into room ${room.number}`;
    if (room.isLabelCell(x, y)) return `${name} covers room ${room.number}'s number on the map`;
    if (body.minX < x || body.minZ < y || body.maxX > x + 1 || body.maxZ > y + 1) return `${name} sticks out of its cell`;
  }
  return undefined;
}

/**
 * Rule: a shrine has one altar and at least one pair of statues, and every statue has a twin mirrored across the line
 * that runs from the altar into the room.
 */
export function findLopsidedShrine(grid: DungeonGrid): string | undefined {
  for (const room of grid.rooms.filter((r) => grid.themeOf(r) === RoomTheme.Shrine)) {
    const props = grid.props.filter((p) => room.contains(p.cell.x, p.cell.y));
    const altars = props.filter((p) => p.kind === PropKind.Altar);
    const statues = props.filter((p) => p.kind === PropKind.Statue).map((p) => p.cell);
    const [altar] = altars;
    if (!altar || altars.length !== 1 || statues.length < 2) return `shrine ${room.number} has ${altars.length} altars and ${statues.length} statues`;
    for (const s of statues) {
      const twin = isNorthSouth(altar.facing) ? { x: 2 * altar.cell.x - s.x, y: s.y } : { x: s.x, y: 2 * altar.cell.y - s.y };
      if (samePoint(twin, s) || !statues.some((other) => samePoint(other, twin))) return `the statue at (${s.x}, ${s.y}) in shrine ${room.number} has no twin`;
    }
  }
  return undefined;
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
  const themed = (theme: RoomTheme): number => [...grid.themes.values()].filter((t) => t === theme).length;
  const chests = grid.props.filter((p) => p.kind === PropKind.Chest).length;
  const looseCrates = grid.props.filter((p) => {
    const room = grid.roomAt(p.cell.x, p.cell.y);
    return p.kind === PropKind.Crate && room && grid.themeOf(room) === RoomTheme.None;
  }).length;
  const expectedSecret = Math.min(settings.secretDoors, Math.max(doors - 1, 0));
  return (
    grid.width !== settings.width || grid.height !== settings.height ? `size ${grid.width} x ${grid.height}, asked for ${settings.width} x ${settings.height}` :
    grid.rooms.length > settings.maxRooms ? `${grid.rooms.length} rooms, asked for at most ${settings.maxRooms}` :
    secret !== expectedSecret ? `${secret} secret doors out of ${doors} doors, expected ${expectedSecret}` :
    traps > settings.traps ? `${traps} traps, asked for at most ${settings.traps}` :
    pits > settings.pits ? `${pits} pits, asked for at most ${settings.pits}` :
    themed(RoomTheme.Storeroom) > settings.storerooms ? `more storerooms than the ${settings.storerooms} asked for` :
    themed(RoomTheme.Shrine) > settings.shrines ? `more shrines than the ${settings.shrines} asked for` :
    chests > settings.chests ? `more chests than the ${settings.chests} asked for` :
    looseCrates > settings.looseCrates ? `more loose crates than the ${settings.looseCrates} asked for` :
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
