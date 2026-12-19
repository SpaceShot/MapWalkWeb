import { describe, expect, it } from "vitest";
import { DotNetRandom } from "../../../src/core/DotNetRandom";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { RecordingInput, ReplayInput } from "../../../src/core/replays/InputSource";
import { RandomInput } from "../../../src/core/replays/RandomInput";
import { FramesPerSecond, Replay, StepSeconds } from "../../../src/core/replays/Replay";
import { endLine, readReplay, writeReplay } from "../../../src/core/replays/ReplayFile";
import { findDifference, Tolerance, type ReplayState } from "../../../src/core/replays/ReplayState";
import { Player } from "../../../src/core/world/Player";
import { NoInput, type PlayerInput } from "../../../src/core/world/PlayerInput";
import { Tuning } from "../../../src/core/world/Tuning";

const f = Math.fround;
const origin: ReplayState = { x: 0, z: 0, yaw: 0, pitch: 0, openDoors: [], openChests: [], characters: [] };

/**
 * Every replay file that ships with the game: drop one in public/replays (a bug you fixed, say) and it is checked from
 * then on. C#: `--checkreplay file`. If you meant to change where it ends, copy the end line from the failure message.
 */
const files = import.meta.glob<string>("../../../public/replays/*.replay", { query: "?raw", import: "default", eager: true });

describe("the replay files in public/replays", () => {
  it.each(Object.entries(files).map(([path, text]) => [path.slice(path.lastIndexOf("/") + 1), text]))("%s ends where it was recorded", (name, text) => {
    const replay = readReplay(text, name);
    const actual = replay.playHeadless();
    if (!replay.end) throw new Error(`${name} has no end line; it ends at: ${endLine(actual)}`);
    expect(findDifference(replay.end, actual), `now it ends at: ${endLine(actual)}`).toBeUndefined();
  });

  const play = (name: string): ReplayState => readReplay(files[`../../../public/replays/${name}`] ?? "").playHeadless();

  it("the smoke replay finds seed 42's secret door and ends up beyond it, whatever the exact numbers", () => {
    const end = play("seed42-secret-door.replay");
    expect(end.openDoors).toContainEqual({ x: 36, y: 8 });
    expect(end.x).toBeLessThan(36);
  });

  it("characters change how a replay ends, so they must be part of it", () => {
    // The player stands still for two minutes while five characters wander. Leave them out, and other doors are open.
    const { start } = readReplay(files["../../../public/replays/seed42-secret-door.replay"] ?? "");
    const end = (npcs: number): ReplayState => {
      const replay = new Replay(42, start, npcs);
      for (let i = 0; i < 2 * 60 * FramesPerSecond; i++) replay.frames.push(NoInput);
      return replay.playHeadless();
    };
    const withThem = end(5);
    expect(findDifference(withThem, end(5))).toBeUndefined();
    expect(withThem.openDoors).not.toEqual([]);
    expect(findDifference(withThem, end(0))).toContain("open doors should be");
  });

  it("the chest replay ends with the chest open", () => {
    expect(play("seed42-chest.replay").openChests).toEqual([{ x: 39, y: 5 }]);
  });
});

describe("player.apply (C#: ReplayTests)", () => {
  /** Plays 4 seconds of walking while turning, in the middle of seed 42's room 3. */
  function walkAndTurn(frameSeconds: (frame: number) => number): { x: number; z: number } {
    const grid = new DungeonGenerator(42).generate();
    const player = new Player(grid, new DoorSet(grid), { x: 39, z: 8.5 }, 0);
    for (let frame = 0; frame < 4 * FramesPerSecond; frame++) player.apply({ ...NoInput, forward: 1, turn: 1 }, frameSeconds(frame));
    return player.position;
  }

  it("a second of walking covers the walk speed", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = new Player(grid, new DoorSet(grid), { x: 39, z: 5.5 }, Math.PI); // south, away from any wall
    for (let frame = 0; frame < FramesPerSecond; frame++) player.apply({ ...NoInput, forward: 1 }, StepSeconds);
    expect(Math.abs(player.position.z - (5.5 + Tuning.walkSpeed))).toBeLessThan(0.001);
  });

  it("walking diagonally isn't faster than walking straight", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = new Player(grid, new DoorSet(grid), { x: 39, z: 8.5 }, 0);
    player.apply({ ...NoInput, forward: 1, strafe: 1 }, StepSeconds);
    expect(Math.hypot(player.position.x - 39, player.position.z - 8.5)).toBeCloseTo(Tuning.walkSpeed * StepSeconds, 5);
  });

  it("uneven frame times end somewhere else, so replays use a fixed timestep", () => {
    // The same keys for the same 4 seconds: steady 1/60 s frames, then frames alternating 1/50 and 1/75 s. Turning
    // and walking in big steps traces a different curve than in small ones. On the web this is every player: a
    // 144 Hz monitor has other frame times than a 60 Hz one.
    const steady = walkAndTurn(() => StepSeconds);
    const uneven = walkAndTurn((frame) => (frame % 2 === 0 ? 1 / 50 : 1 / 75));
    expect(Math.hypot(steady.x - uneven.x, steady.z - uneven.z)).toBeGreaterThan(Tolerance);
  });
});

describe("the replay file (C#: ReplayFileTests)", () => {
  function sample(): Replay {
    const replay = new Replay(42, { ...origin, x: 38.5, z: 8.5, yaw: f(4.712389) }, 2);
    for (let i = 0; i < 60; i++) replay.frames.push({ ...NoInput, forward: 1 });
    replay.frames.push({ ...NoInput, lookYaw: f(0.0123456789), lookPitch: f(-0.001), run: true, act: true });
    replay.end = { x: f(37.2), z: 8.5, yaw: f(-1.5707964), pitch: f(-0.001), openDoors: [{ x: 36, y: 8 }, { x: 41, y: 8 }], openChests: [{ x: 50, y: 2 }],
      characters: [{ x: 10.5, z: f(4.123457) }, { x: 60.5, z: 40.5 }] };
    return replay;
  }

  it("writing then reading gives back the same replay", () => {
    expect(readReplay(writeReplay(sample()))).toEqual(sample());
  });

  it("notices a chest that should be open", () => {
    const end = sample().end ?? origin;
    expect(findDifference(end, { ...end, openChests: [] })).toContain("open chests should be [50,2]");
  });

  it("notices a character in the wrong place, or missing", () => {
    const end = sample().end ?? origin, [first = { x: 0, z: 0 }] = end.characters;
    expect(findDifference(end, { ...end, characters: [first, { x: 60.5, z: 39.5 }] })).toContain("character 2 should be at 60.5,40.5 but is at 60.5,39.5");
    expect(findDifference(end, { ...end, characters: [] })).toContain("there should be 2 characters but there are 0");
  });

  it("a NaN never counts as the same place", () => {
    expect(findDifference(origin, { ...origin, x: Number.NaN })).toContain("X should be 0");
  });

  it("numbers read back bit for bit", () => {
    const random = new DotNetRandom(1);
    const replay = new Replay(1, origin);
    for (let i = 0; i < 1000; i++) replay.frames.push({ ...NoInput, lookYaw: f(random.nextSingle() - 0.5), lookPitch: f(random.nextSingle() * f(1e-6)) });
    expect(readReplay(writeReplay(replay)).frames).toEqual(replay.frames);
  });

  it("repeated frames are written once, with a count", () => {
    const replay = new Replay(1, origin);
    for (let i = 0; i < 3600; i++) replay.frames.push(NoInput); // a minute standing still
    const lines = writeReplay(replay).split("\n").filter((line) => line.startsWith("frame"));
    expect(lines).toEqual(["frame 3600 0 0 0 0 0 0 0"]);
  });

  it("comments, blank lines and Windows line endings are fine", () => {
    const replay = readReplay("# by hand\r\nmapwalk-replay 1\r\n\r\nseed 42\r\nstart 38.5 8.5 4.712389 0   # facing west\r\nframe 2 1 0 0 0 0 0 0  # two steps\r\n");
    expect([replay.seed, replay.frames.length, replay.end]).toEqual([42, 2, undefined]);
    expect(replay.npcs).toBe(0); // files from before characters existed have no "npcs" line
  });

  it.each([
    ["seed 42\nstart 0 0 0 0", "isn't a MapWalk replay"],
    ["mapwalk-replay 2\nseed 1\nstart 0 0 0 0", "version 2 isn't supported"],
    ["mapwalk-replay 1\nseed 1\nstart 0 0 0 0\nframe 1 1 0", "line 4"],
    ["mapwalk-replay 1\nseed 1\nstart 0 0 0 0\nframe 1 1 0 0 0 0x1 0 0", "line 4"],
    ["mapwalk-replay 1\nseed 1\nstart 0 0 0 0\njump 3", 'unknown line "jump"'],
    ["mapwalk-replay 1\nseed 1\nnpcs -1\nstart 0 0 0 0", "line 3"],
    ["mapwalk-replay 1\nseed 1", 'needs a "seed" and a "start"'],
    ["mapwalk-replay 1\nseed 12abc\nstart 0 0 0 0", "line 2"],
  ])("a bad file says what's wrong: %j", (text, expected) => {
    expect(() => readReplay(text)).toThrow(expected);
  });
});

describe("input sources (C#: InputSourceTests)", () => {
  const playAll = (source: { nextFrame(): PlayerInput; readonly isFinished: boolean }): PlayerInput[] => {
    const frames: PlayerInput[] = [];
    while (!source.isFinished) frames.push(source.nextFrame());
    return frames;
  };

  it("recording passes the input through and keeps a copy", () => {
    const recording = new Replay(1, origin);
    const passedOn = playAll(new RecordingInput(new RandomInput(7, 100), recording));
    expect(passedOn.length).toBe(100);
    expect(recording.frames).toEqual(passedOn);
  });

  it("a replay plays its frames in order, then finishes; asking again is harmless", () => {
    const replay = new Replay(1, origin);
    replay.frames.push({ ...NoInput, forward: 1 }, { ...NoInput, strafe: 1, act: true });
    const input = new ReplayInput(replay);
    expect(playAll(input)).toEqual(replay.frames);
    expect(input.nextFrame()).toEqual(NoInput);
  });

  it("the same seed makes the same monkey", () => {
    expect(playAll(new RandomInput(3, 500))).toEqual(playAll(new RandomInput(3, 500)));
    expect(playAll(new RandomInput(3, 500))).not.toEqual(playAll(new RandomInput(4, 500)));
  });
});
