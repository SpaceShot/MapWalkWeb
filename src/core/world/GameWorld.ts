import type { ChestSet } from "../dungeon/ChestSet";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { createCrowd } from "./Crowd";
import type { Player } from "./Player";
import type { PlayerInput } from "./PlayerInput";
import type { Wanderer } from "./Wanderer";

/**
 * Everything that can change while you play: the player, the doors, the chests and the wandering characters, in one
 * dungeon. C#: `GameWorld.cs`. Normal play, a recording, a replay on the page and a replay in a test all move it forward
 * with `step`, so they can't disagree about what happens in a frame, or in which order.
 *
 * No drawing and no input devices: torch flicker, head bob and swinging doors are for the eye only and live elsewhere.
 */
export class GameWorld {
  /** The knight first (if there is anyone), then the goblins and zombies. */
  readonly wanderers: readonly Wanderer[];

  /** `npcs`: how many characters to place. The player must already stand at their start: the first appears in front of them. */
  constructor(readonly grid: DungeonGrid, readonly doors: DoorSet, readonly chests: ChestSet, readonly player: Player, npcs: number) {
    this.wanderers = createCrowd(grid, doors, player, npcs);
  }

  /**
   * One frame: the player moves, then each character in turn. The order is part of the rules. If a zombie opens a door on
   * the frame you walk into it, who went first decides whether you bump your nose. Recording and replaying pass
   * `StepSeconds` every time. Returns what the player's action did.
   */
  step(input: PlayerInput, seconds: number): ReturnType<Player["apply"]> {
    const result = this.player.apply(input, seconds);
    for (const wanderer of this.wanderers) wanderer.update(seconds);
    return result;
  }
}
