import { DotNetRandom } from "../DotNetRandom";
import { DungeonGrid } from "./DungeonGrid";
import { DefaultSettings, findSettingsProblem, type GeneratorSettings } from "./GeneratorSettings";
import { GenerationContext } from "./generation/GenerationContext";
import { corridorStage } from "./generation/CorridorStage";
import { doorStage } from "./generation/DoorStage";
import { dressingStage } from "./generation/DressingStage";
import { hazardStage } from "./generation/HazardStage";
import { roomStage } from "./generation/RoomStage";
import { secretDoorStage } from "./generation/SecretDoorStage";
import { shrineStage } from "./generation/ShrineStage";
import { stairsStage } from "./generation/StairsStage";
import { treasureStage } from "./generation/TreasureStage";

/** One step of dungeon generation: it reads and adds to the shared context. C#: `IGenerationStage`. */
export type GenerationStage = (context: GenerationContext) => void;

/**
 * Builds a DungeonGrid from a seed and settings by running a fixed list of stages in order. C#: `DungeonGenerator`.
 * Same seed + same settings = same dungeon, in this game and in the C# one: every random choice comes from a
 * DotNetRandom made from the seed, and the stages run in the same order and draw the same numbers.
 *
 * C# makes each stage a class implementing `IGenerationStage`; a stage has one method and no state, so here a
 * stage is simply a function. Same idea, less ceremony.
 */
export class DungeonGenerator {
  private static readonly stages: readonly GenerationStage[] = [
    roomStage, corridorStage, doorStage, secretDoorStage, stairsStage, hazardStage,
    dressingStage, // storerooms, with their own random stream: furniture never moves anything above
    shrineStage, // rolls nothing at all: takes the grandest room the storerooms left
    treasureStage, // chests and loose crates, after the themed rooms, each with their own stream
  ];

  readonly settings: GeneratorSettings;

  /** Throws if the settings can't make a dungeon (see findSettingsProblem). */
  constructor(private readonly seed: number, settings: GeneratorSettings = DefaultSettings) {
    this.settings = settings;
    const problem = findSettingsProblem(settings);
    if (problem !== undefined) throw new RangeError(`Can't generate a dungeon: ${problem}.`);
  }

  generate(): DungeonGrid {
    const grid = new DungeonGrid(this.settings.width, this.settings.height, this.seed);
    const context = new GenerationContext(grid, this.settings, new DotNetRandom(this.seed));
    for (const stage of DungeonGenerator.stages) stage(context);
    return grid;
  }
}
