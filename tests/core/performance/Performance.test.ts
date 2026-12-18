import { getHeapStatistics } from "node:v8";
import { describe, expect, it } from "vitest";
import { ChestSet } from "../../../src/core/dungeon/ChestSet";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { FrameStats, percentile } from "../../../src/core/performance/FrameStats";
import { DefaultBudget, findProblems } from "../../../src/core/performance/PerformanceBudget";
import { soakReport } from "../../../src/core/performance/SoakReport";
import { RandomInput } from "../../../src/core/replays/RandomInput";
import { StepSeconds } from "../../../src/core/replays/Replay";
import { DoorAnimator } from "../../../src/core/world/DoorAnimator";
import { FirstPersonCamera } from "../../../src/core/world/FirstPersonCamera";
import { Player } from "../../../src/core/world/Player";
import { TorchLight } from "../../../src/core/world/TorchLight";
import { Wanderer } from "../../../src/core/world/Wanderer";

/**
 * Bytes allocated per frame by the game logic while a monkey plays, once warmed up. C#: `AllocationChecks`. No browser
 * tells a page this number, but Node runs the same JavaScript engine as Chrome and does.
 */
function gameLogicBytesPerFrame(seed: number, frames = 6000, warmupFrames = 20_000): number | undefined {
  const allocated = (): number | undefined => getHeapStatistics().total_allocated_bytes;
  const grid = new DungeonGenerator(seed).generate();
  const doors = new DoorSet(grid);
  const player = Player.startInFirstRoom(grid, doors, new ChestSet(grid));
  const wanderers = grid.rooms.slice(0, 5).map((room, i) => new Wanderer(grid, doors, room.center, seed + i));
  const animator = new DoorAnimator(grid, doors), torch = new TorchLight(), camera = new FirstPersonCamera();
  const monkey = new RandomInput(seed, warmupFrames + frames);

  let start: number | undefined;
  for (let frame = 0; frame < warmupFrames + frames; frame++) {
    if (frame === warmupFrames) start = allocated();
    player.apply(monkey.nextFrame(), StepSeconds);
    for (const wanderer of wanderers) wanderer.update(StepSeconds);
    animator.update(StepSeconds);
    torch.update(StepSeconds);
    camera.update(player, StepSeconds, true);
  }
  const end = allocated();
  return start === undefined || end === undefined ? undefined : (end - start) / frames;
}

describe("garbage (C#: GameLogic_AllocatesNothingPerFrame_OnceWarmedUp)", () => {
  it("the game logic stays under 4 KB a frame", () => {
    // Not zero, as in C#: JavaScript has no structs, so every { x, z } is an object. About 1.5 KB a frame, and
    // 2.6 KB with five wanderers; it was over 6 KB when the collision check built a string for each cell it looked up. A budget with room for other
    // versions of the engine, but tight enough to catch that coming back. Older Nodes don't report the number: skipped.
    const bytes = gameLogicBytesPerFrame(42);
    if (bytes !== undefined) expect(bytes).toBeLessThan(4096);
  });
});

describe("frame times (C#: PerformanceTests)", () => {
  const stats = (...times: number[]): FrameStats => {
    const s = new FrameStats(1000);
    for (const t of times) s.add(t);
    return s;
  };

  it("a percentile is the nearest rank", () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    expect([percentile(sorted, 50), percentile(sorted, 95), percentile(sorted, 99), percentile(sorted, 100)]).toEqual([50, 95, 99, 100]);
    expect([percentile([7], 99), percentile([], 99)]).toEqual([7, 0]);
  });

  it("one slow frame in 100 shows in the max, not in the p95", () => {
    const summary = stats(...Array.from({ length: 99 }, () => 5), 80).summarize();
    expect(summary).toEqual({ frames: 100, averageMs: 5.75, p95Ms: 5, p99Ms: 5, maxMs: 80 });
  });

  it("sorts frame times as numbers (a plain array would put 10 before 9)", () => {
    expect(stats(9, 10, 100).summarize().maxMs).toBe(100);
  });

  it("past its capacity, counts what it dropped", () => {
    const s = new FrameStats(2);
    for (const t of [1, 2, 3]) s.add(t);
    expect([s.summarize().frames, s.dropped]).toEqual([2, 1]);
  });

  it("the budget names the limit that broke, and a run that measured nothing doesn't pass", () => {
    expect(findProblems(DefaultBudget, stats(5, 6).summarize())).toEqual([]);
    expect(findProblems(DefaultBudget, stats(5, 25).summarize())).toEqual(["p99 frame time 25.00 ms is over the 16.67 ms budget"]);
    expect(findProblems(DefaultBudget, stats().summarize())).toEqual(["no frames were measured"]);
  });

  it("the report says the verdict", () => {
    expect(soakReport(stats(5).summarize(), DefaultBudget, "seed 42", "test")).toContain("Verdict: WITHIN BUDGET");
    expect(soakReport(stats(50).summarize(), DefaultBudget, "seed 42", "test")).toContain("Verdict: OVER BUDGET\n  - p99");
  });
});
