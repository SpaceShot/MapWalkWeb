import { FrameStats } from "../core/performance/FrameStats";
import { DefaultBudget, findProblems } from "../core/performance/PerformanceBudget";
import { soakReport } from "../core/performance/SoakReport";

const WarmupSeconds = 2;
const WarmupFrames = 120;
const MaxFrames = 1_000_000; // 8 MB of samples, made once

/**
 * `&soak=60`: times every frame for a number of real (wall-clock) seconds, then writes the report. C#: `SoakMeter.cs`.
 *
 * The first two seconds aren't measured: the browser is still compiling our JavaScript to machine code (it starts by
 * interpreting it, and compiles what runs often), and the graphics driver is still compiling shaders. Those frames are
 * slow for reasons a player never meets again. The warm-up's clock starts at the first frame, not when the page opens:
 * loading could eat it all on a busy PC. It also needs a minimum number of frames, so a slow PC gets past the first-use
 * work too.
 */
export class SoakMeter {
  private readonly stats = new FrameStats(MaxFrames);
  private warmupStarted: number | undefined; // the first frame
  private measuredFrom: number | undefined; // the first frame after the warm-up
  private warmupFrames = 0;

  constructor(readonly seconds: number) {}

  /** True once the warm-up and the measured seconds have both passed. */
  get isDone(): boolean {
    return this.measuredFrom !== undefined && performance.now() - this.measuredFrom >= this.seconds * 1000;
  }

  /** Runs one frame and times it. */
  measure(frame: () => void): void {
    const start = performance.now();
    this.warmupStarted ??= start;
    if (this.measuredFrom === undefined && this.warmupFrames++ >= WarmupFrames && start - this.warmupStarted >= WarmupSeconds * 1000)
      this.measuredFrom = start;
    frame();
    if (this.measuredFrom !== undefined) this.stats.add(performance.now() - start);
  }

  finish(what: string): { ok: boolean; text: string } {
    const summary = this.stats.summarize();
    return { ok: findProblems(DefaultBudget, summary).length === 0, text: soakReport(summary, DefaultBudget, what, navigator.userAgent) };
  }
}
