import { describe, expect, it } from "vitest";
import { Replay } from "../../src/core/replays/Replay";
import { RandomInput } from "../../src/core/replays/RandomInput";
import { NoInput } from "../../src/core/world/PlayerInput";
import { Player } from "../../src/core/world/Player";
import { DungeonGenerator } from "../../src/core/dungeon/DungeonGenerator";
import { DoorSet } from "../../src/core/dungeon/DoorSet";
import { ChestSet } from "../../src/core/dungeon/ChestSet";
import { StepSeconds } from "../../src/core/replays/Replay";
import { GameWorld } from "../../src/core/world/GameWorld";
import { FixedTimestep } from "../../src/game/FixedTimestep";
import { checkReplayEnd, Session } from "../../src/game/Session";

function newWorld(seed: number): GameWorld {
  const grid = new DungeonGenerator(seed).generate();
  const doors = new DoorSet(grid), chests = new ChestSet(grid);
  return new GameWorld(grid, doors, chests, Player.startInFirstRoom(grid, doors, chests), 5);
}

describe("FixedTimestep", () => {
  it.each([30, 60, 144, 165])("plays the same number of steps in ten seconds on a %i Hz screen", (rate) => {
    const clock = new FixedTimestep(1 / 60);
    let steps = 0;
    for (let frame = 0; frame < rate * 10; frame++) steps += clock.advance(1 / rate);
    expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
  });
  it("keeps the time that doesn't fill a step", () => {
    const clock = new FixedTimestep(10);
    expect([7, 7, 7, 25].map((t) => clock.advance(t))).toEqual([0, 1, 1, 2]);
  });
});

describe("Session", () => {
  it("a recorded session plays back to the same end; a changed one is reported", () => {
    const world = newWorld(42);
    const recording = Session.record(new RandomInput(7, 1200), world);
    while (!recording.input.isFinished) world.step(recording.input.nextFrame(), StepSeconds);
    const replay = recording.replay;
    if (!replay) throw new Error("a recording keeps its replay");
    expect(replay.frames.length).toBe(1200);
    expect(checkReplayEnd(replay, world).text).toContain("no end was recorded");
    replay.end = replay.playHeadless();
    expect(checkReplayEnd(replay, world)).toMatchObject({ ok: true });

    replay.frames.splice(0, 300, ...Array.from({ length: 300 }, () => NoInput)); // someone stood still for 5 s
    const other = replay.createWorld();
    for (const input of replay.frames) other.step(input, StepSeconds);
    expect(checkReplayEnd(replay, other).ok).toBe(false);
  });

  it("only normal play follows the screen's clock", () => {
    const monkey = new RandomInput(1, 1);
    const world = newWorld(1);
    const kinds = [Session.play(monkey), Session.record(monkey, world), Session.playBack(Replay.startRecording(world)), Session.soak()];
    expect(kinds.map((s) => [s.kind, s.fixedTimestep])).toEqual([["play", false], ["record", true], ["replay", true], ["soak", true]]);
  });
});
