import { ChestSet } from "../dungeon/ChestSet";
import { DoorSet } from "../dungeon/DoorSet";
import { DungeonGenerator } from "../dungeon/DungeonGenerator";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { Player } from "../world/Player";
import type { PlayerInput } from "../world/PlayerInput";
import { replayStateOf, type ReplayState } from "./ReplayState";

export const FramesPerSecond = 60;

/** How long every recorded frame lasts: exactly 1/60 s as a 32-bit float, the C# `Replay.StepSeconds`. */
export const StepSeconds = Math.fround(1 / FramesPerSecond);

/** A dungeon, its doors and chests, and a player, ready to play a replay in. */
export interface ReplayWorld {
  readonly grid: DungeonGrid;
  readonly doors: DoorSet;
  readonly chests: ChestSet;
  readonly player: Player;
}

/**
 * A recorded play session: which dungeon, where the player started, one PlayerInput per frame, and where the player
 * ended up. C#: `Replay.cs`. Playing the frames again from the same start must end in the same place with the same
 * doors and chests open. That's the determinism test.
 *
 * Every frame lasts exactly `StepSeconds`, both when recording and when playing back: the "fixed timestep". A browser
 * draws at whatever rate the monitor runs (60, 144, 165 a second), so without it the same keys would walk a slightly
 * different path on every screen. `GameLoop` turns real time into these fixed steps.
 */
export class Replay {
  readonly frames: PlayerInput[] = [];

  /** The player, doors and chests after the last frame, as recorded. Undefined if not known yet. */
  end: ReplayState | undefined;

  constructor(
    /** The dungeon's seed (with the default GeneratorSettings). */
    readonly seed: number,
    /** The player, doors and chests before the first frame. */
    readonly start: ReplayState,
  ) {}

  get lengthSeconds(): number { return this.frames.length / FramesPerSecond; }

  /** A new, empty recording that starts from the game as it is now. */
  static startRecording({ grid, player, doors, chests }: ReplayWorld): Replay {
    return new Replay(grid.seed, replayStateOf(player, doors, chests));
  }

  /** Builds the dungeon and puts the player, doors and chests where the replay starts. */
  createWorld(): ReplayWorld {
    const { start } = this;
    const grid = new DungeonGenerator(this.seed).generate();
    const doors = new DoorSet(grid);
    for (const door of start.openDoors) doors.setOpen(door, true);
    const chests = ChestSet.inStartRoom(grid);
    for (const chest of start.openChests) chests.setOpen(chest, true);
    const player = new Player(grid, doors, { x: start.x, z: start.z }, start.yaw, chests);
    player.look(0, start.pitch);
    return { grid, doors, chests, player };
  }

  /** Plays every frame with no window and no drawing (thousands of frames take milliseconds); returns the end. */
  playHeadless(): ReplayState {
    const { player, doors, chests } = this.createWorld();
    for (const input of this.frames) player.apply(input, StepSeconds);
    return replayStateOf(player, doors, chests);
  }
}
