import { describe, expect, it } from "vitest";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { floatText, parseFloatText } from "../../../src/core/replays/FloatText";
import { RecordingInput } from "../../../src/core/replays/InputSource";
import { RandomInput } from "../../../src/core/replays/RandomInput";
import { Replay, StepSeconds } from "../../../src/core/replays/Replay";
import { endLine, readReplay, writeReplay } from "../../../src/core/replays/ReplayFile";
import { findDifference, replayStateOf } from "../../../src/core/replays/ReplayState";
import { GameWorld } from "../../../src/core/world/GameWorld";
import { Player } from "../../../src/core/world/Player";
import floats from "../../fixtures/floats.txt?raw";
import monkey1 from "../../fixtures/monkey-1.replay?raw";
import walksText from "../../fixtures/monkey-walks.txt?raw";

/** The same monkey walk, among five characters, the C# exporter records (tools/FixtureExporter, "W9"). */
function recordMonkey(seed: number, frames = 1200): Replay {
  const grid = new DungeonGenerator(seed).generate();
  const doors = new DoorSet(grid), chests = new ChestSet(grid);
  const world = new GameWorld(grid, doors, chests, Player.startInFirstRoom(grid, doors, chests), 5);
  const recording = Replay.startRecording(world);
  const input = new RecordingInput(new RandomInput(seed, frames), recording);
  while (!input.isFinished) world.step(input.nextFrame(), StepSeconds);
  recording.end = replayStateOf(world);
  return recording;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("replays match the C# game", () => {
  const walks = walksText.trim().split("\n").map((line) => {
    const [, seed, , hash, ...end] = line.split(" ");
    return { seed: Number(seed), hash, end: end.join(" ") };
  });

  it("a monkey and five characters walk the same 20 seconds in 200 dungeons, to the last bit", () => {
    expect(walks.length).toBe(200);
    expect(walks.map(({ seed }) => endLine(recordMonkey(seed).end ?? { x: 0, z: 0, yaw: 0, pitch: 0, openDoors: [], openChests: [], characters: [] })))
      .toEqual(walks.map((w) => w.end));
  });

  it("the replay file is the same text, byte for byte", async () => {
    expect(writeReplay(recordMonkey(1))).toBe(monkey1);
    const hashes = await Promise.all(walks.map(({ seed }) => sha256(writeReplay(recordMonkey(seed)))));
    expect(hashes).toEqual(walks.map((w) => w.hash));
  });

  it("a file recorded by the C# game plays back to the end it recorded", () => {
    const replay = readReplay(monkey1);
    expect(replay.end && findDifference(replay.end, replay.playHeadless())).toBeUndefined();
  });

  it("floats are written the way .NET writes them, and read back as the same float", () => {
    const view = new DataView(new ArrayBuffer(4));
    for (const line of floats.trim().split("\n")) {
      const [bits, text = ""] = line.split(" ");
      view.setUint32(0, Number(bits));
      expect(floatText(view.getFloat32(0))).toBe(text);
      expect(parseFloatText(text)).toBe(view.getFloat32(0));
    }
  });
});
