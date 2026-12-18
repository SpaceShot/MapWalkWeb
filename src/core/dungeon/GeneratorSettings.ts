/**
 * Every number the generator uses, in one place. C#: `record GeneratorSettings` with `init` properties.
 * `DefaultSettings` is today's dungeon; ask for something else with a spread, the TypeScript version of
 * C#'s `with`: `{ ...DefaultSettings, secretDoors: 3 }`.
 * The settings are part of a dungeon's identity: same seed + same settings = same dungeon.
 */
export interface GeneratorSettings {
  // Size
  readonly width: number;
  readonly height: number;
  // Rooms
  /** Stop placing rooms once there are this many. */
  readonly maxRooms: number;
  /** How many random rectangles to try before giving up on reaching maxRooms. */
  readonly roomAttempts: number;
  readonly minRoomWidth: number;
  readonly maxRoomWidth: number; // inclusive
  readonly minRoomHeight: number;
  readonly maxRoomHeight: number; // inclusive
  /** Rock cells kept between rooms, so corridors have walls on both sides. */
  readonly minRoomGap: number;
  // Corridors
  /** Corridors added beyond the minimum that connects every room, so there are some loops. */
  readonly extraLoops: number;
  // Doors and features
  /** How many doors become secret doors (at least one ordinary door is always kept). */
  readonly secretDoors: number;
  readonly traps: number;
  readonly pits: number;
  // Room themes (furniture)
  /** How many rooms become storerooms (crates, barrels, maybe a table). Never the first room. */
  readonly storerooms: number;
  /** How many rooms become shrines, at most: a shrine needs a big, symmetrical room. Never the first room. */
  readonly shrines: number;
  // Things left around
  /** How many chests, at most: one per room, never in the first room or a shrine. */
  readonly chests: number;
  /** How many crates stand alone in otherwise empty rooms, at most (the storerooms have their own). */
  readonly looseCrates: number;
}

export const DefaultSettings: GeneratorSettings = Object.freeze({
  width: 64,
  height: 48,
  maxRooms: 12,
  roomAttempts: 300,
  minRoomWidth: 4,
  maxRoomWidth: 10,
  minRoomHeight: 4,
  maxRoomHeight: 8,
  minRoomGap: 3,
  extraLoops: 2,
  secretDoors: 1,
  traps: 1,
  pits: 1,
  storerooms: 2,
  shrines: 1,
  chests: 3,
  looseCrates: 2,
});

/** What's wrong with these settings, or undefined if the generator can use them. C#: `FindProblem()`. */
export function findSettingsProblem(s: GeneratorSettings): string | undefined {
  return (
    s.minRoomWidth < 1 || s.minRoomHeight < 1 ? "rooms must be at least 1 x 1" :
    s.maxRoomWidth < s.minRoomWidth || s.maxRoomHeight < s.minRoomHeight ? "a room's maximum size is smaller than its minimum" :
    s.width < s.maxRoomWidth + 6 || s.height < s.maxRoomHeight + 6 ? "the map is too small for the largest room plus its walls" :
    s.maxRooms < 1 || s.roomAttempts < 1 ? "there must be at least one room and one attempt" :
    // Touching rooms would merge into one open area with two numbers.
    s.minRoomGap < 1 ? "rooms must not touch (minRoomGap at least 1)" :
    s.extraLoops < 0 || s.secretDoors < 0 || s.traps < 0 || s.pits < 0 ||
      s.storerooms < 0 || s.shrines < 0 || s.chests < 0 || s.looseCrates < 0 ? "counts can't be negative" :
    undefined
  );
}
