import { pointKey, type GridPoint } from "../dungeon/GridPoint";
import type { FloorVector } from "../Facing";
import type { GameWorld } from "../world/GameWorld";

/** A snapshot of everything a replay can change. C#: `ReplayState.cs`. Cells are sorted top to bottom, then left to right. */
export interface ReplayState {
  readonly x: number; // world X (east)
  readonly z: number; // world Z (south)
  readonly yaw: number; // radians, 0 = north
  readonly pitch: number; // radians, looking up is positive
  readonly openDoors: readonly GridPoint[];
  readonly openChests: readonly GridPoint[]; // empty in replays recorded before chests existed
  /** Where each character stands, the knight first. Empty when there are none, and in a replay's start: where they begin follows from the seed. */
  readonly characters: readonly FloorVector[];
}

/**
 * How far apart two positions or angles may be and still count as "the same". The same browser gives bit-for-bit the
 * same numbers every time, but the language leaves the last digit of `Math.sin` up to each browser, so we allow a
 * thousandth of a cell (or of a radian). A real drift is far bigger: a wrong timestep moves the player whole cells.
 */
export const Tolerance = 0.001;

export function replayStateOf({ player, doors, chests, wanderers }: GameWorld): ReplayState {
  const { position, yaw, pitch } = player;
  return {
    x: position.x, z: position.z, yaw, pitch,
    openDoors: sorted(doors.doors.filter((d) => doors.isOpen(d))),
    openChests: sorted(chests.chests.map((c) => c.cell).filter((c) => chests.isOpen(c))),
    characters: wanderers.map((w) => w.position),
  };
}

function sorted(cells: GridPoint[]): GridPoint[] {
  return cells.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** What's different about `actual`, in words, or undefined if it's the same. C#: `FindDifference`. */
export function findDifference(expected: ReplayState, actual: ReplayState): string | undefined {
  const problems: string[] = [];
  const compare = (name: string, want: number, got: number): void => {
    // Written as "not within", so a NaN counts as different.
    if (!(Math.abs(want - got) <= Tolerance)) problems.push(`${name} should be ${short(want)} but is ${short(got)}`);
  };
  compare("X", expected.x, actual.x);
  compare("Z", expected.z, actual.z);
  compare("yaw", expected.yaw, actual.yaw);
  compare("pitch", expected.pitch, actual.pitch);
  if (cells(expected.openDoors) !== cells(actual.openDoors))
    problems.push(`open doors should be [${cells(expected.openDoors)}] but are [${cells(actual.openDoors)}]`);
  if (cells(expected.openChests) !== cells(actual.openChests))
    problems.push(`open chests should be [${cells(expected.openChests)}] but are [${cells(actual.openChests)}]`);
  if (expected.characters.length !== actual.characters.length)
    problems.push(`there should be ${expected.characters.length} characters but there are ${actual.characters.length}`);
  else expected.characters.forEach((want, i) => {
    const got = actual.characters[i] ?? want;
    if (!(Math.hypot(want.x - got.x, want.z - got.z) <= Tolerance)) problems.push(`character ${i + 1} should be at ${spot(want)} but is at ${spot(got)}`);
  });
  return problems.length === 0 ? undefined : problems.join("; ");
}

export function describeState(s: ReplayState): string {
  return `at X ${short(s.x)} Z ${short(s.z)}, yaw ${short(s.yaw)}, pitch ${short(s.pitch)}, ` +
    `open doors [${cells(s.openDoors)}], open chests [${cells(s.openChests)}]` +
    (s.characters.length === 0 ? "" : `, characters at [${s.characters.map(spot).join(" ")}]`);
}

function spot({ x, z }: FloorVector): string {
  return `${short(x)},${short(z)}`;
}

/** At most four decimals (C#'s "0.####"). */
function short(value: number): string {
  return String(Number(value.toFixed(4)));
}

function cells(points: readonly GridPoint[]): string {
  return points.map(pointKey).join(" ");
}
