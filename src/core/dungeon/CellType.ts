/**
 * What occupies one square of the dungeon grid. The numbers match the C# `enum CellType : byte`,
 * so a grid could be sent between the two games as bytes.
 */
export enum CellType {
  Rock = 0,
  Floor = 1,
  Door = 2,
  SecretDoor = 3,
  StairsDown = 4,
  StairsUp = 5,
  Trap = 6,
  Pit = 7,
}

/** True for every cell the player can stand in (everything except solid rock). C#: `cell.IsOpen`. */
export function isOpen(cell: CellType): boolean {
  return cell !== CellType.Rock;
}

/** True for normal and secret doors. C#: `cell.IsDoor`. */
export function isDoor(cell: CellType): boolean {
  return cell === CellType.Door || cell === CellType.SecretDoor;
}
