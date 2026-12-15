import { FrameStats } from "../core/performance/FrameStats";
import { DefaultBudget, findProblems } from "../core/performance/PerformanceBudget";
import { soakReport } from "../core/performance/SoakReport";

const WarmupSeconds = 2;
const MaxFrames = 1_000_000; // 8 MB of samples, made once

/**
 * `&soak=60`: times every frame for a number of real (wall-clock) seconds, then writes the report. C#: `SoakMeter.cs`.
 *
 * The first two seconds aren't measured: the browser is still compiling our JavaScript to machine code (it starts by
 * interpreting it, and compiles what runs often), and the graphics driver is still compiling shaders. Those frames are
 * slow for reasons a player never meets again.
 */
export class SoakMeter {
  private readonly stats = new FrameStats(MaxFrames);
  private readonly started = performance.now();

  constructor(readonly seconds: number) {}

  private get elapsed(): number { return (performance.now() - this.started) / 1000; }

  /** True once the warm-up and the measured seconds have both passed. */
  get isDone(): boolean { return this.elapsed >= WarmupSeconds + this.seconds; }

  /** Runs one frame and times it. */
  measure(frame: () => void): void {
    const warmedUp = this.elapsed >= WarmupSeconds;
    const start = performance.now();
    frame();
    if (warmedUp) this.stats.add(performance.now() - start);
  }

  finish(what: string): { ok: boolean; text: string } {
    const summary = this.stats.summarize();
    return { ok: findProblems(DefaultBudget, summary).length === 0, text: soakReport(summary, DefaultBudget, what, navigator.userAgent) };
  }
}
