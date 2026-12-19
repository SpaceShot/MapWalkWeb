import { ChestSet } from "../dungeon/ChestSet";
import { DoorSet } from "../dungeon/DoorSet";
import { DungeonGenerator } from "../dungeon/DungeonGenerator";
import { GameWorld } from "../world/GameWorld";
import { Player } from "../world/Player";
import type { PlayerInput } from "../world/PlayerInput";
import { replayStateOf, type ReplayState } from "./ReplayState";

export const FramesPerSecond = 60;

/** How long every recorded frame lasts: exactly 1/60 s as a 32-bit float, the C# `Replay.StepSeconds`. */
export const StepSeconds = Math.fround(1 / FramesPerSecond);

/**
 * A recorded play session: which dungeon, where the player started, one PlayerInput per frame, and where the player
 * ended up. C#: `Replay.cs`. Playing the frames again from the same start must end in the same place with the same
 * doors and chests open, and every character in the same spot. That's the determinism test.
 *
 * Every frame lasts exactly `StepSeconds`, both when recording and when playing back: the "fixed timestep". A browser
 * draws at whatever rate the monitor runs (60, 144, 165 a second), so without it the same keys would walk a slightly
 * different path on every screen. `GameLoop` turns real time into these fixed steps.
 */
export class Replay {
  readonly frames: PlayerInput[] = [];

  /** The player, doors, chests and characters after the last frame, as recorded. Undefined if not known yet. */
  end: ReplayState | undefined;

  constructor(
    /** The dungeon's seed (with the default GeneratorSettings). */
    readonly seed: number,
    /** The player, doors and chests before the first frame. */
    readonly start: ReplayState,
    /**
     * How many characters wander the dungeon. A number is enough: where they start and what they do follows from the seed.
     * 0 in replays recorded before characters existed.
     */
    readonly npcs = 0,
  ) {}

  get lengthSeconds(): number { return this.frames.length / FramesPerSecond; }

  /**
   * A new, empty recording of a world nobody has stepped yet. (The file keeps how many characters there are, not where
   * they've got to, so a recording can't start halfway through.)
   */
  static startRecording(world: GameWorld): Replay {
    return new Replay(world.grid.seed, { ...replayStateOf(world), characters: [] }, world.wanderers.length);
  }

  /** Builds the dungeon and puts the player, doors, chests and characters where the replay starts. */
  createWorld(): GameWorld {
    const { start } = this;
    const grid = new DungeonGenerator(this.seed).generate();
    const doors = new DoorSet(grid);
    for (const door of start.openDoors) doors.setOpen(door, true);
    const chests = new ChestSet(grid);
    for (const chest of start.openChests) chests.setOpen(chest, true);
    const player = new Player(grid, doors, { x: start.x, z: start.z }, start.yaw, chests);
    player.look(0, start.pitch);
    return new GameWorld(grid, doors, chests, player, this.npcs);
  }

  /** Plays every frame with no window and no drawing (thousands of frames take milliseconds); returns the end. */
  playHeadless(): ReplayState {
    const world = this.createWorld();
    for (const input of this.frames) world.step(input, StepSeconds);
    return replayStateOf(world);
  }
}
