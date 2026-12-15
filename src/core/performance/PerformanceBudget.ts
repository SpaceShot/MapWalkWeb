import type { FrameSummary } from "./FrameStats";

/**
 * The limit a soak run must stay under. C#: `PerformanceBudget.cs`. A budget turns "it feels fast" into a number
 * that can fail:
 * ```
 *   1 second / 60 frames = 16.6 ms per frame     everything (input, game logic, drawing) must fit in it
 * ```
 * We judge the 99th percentile, not the average: an average of 5 ms can hide one 80 ms frame a second, and that
 * stutter is what players notice.
 */
export interface PerformanceBudget {
  /** At least 99% of frames must take this long or less. */
  readonly p99FrameMilliseconds: number;
}

export const DefaultBudget: PerformanceBudget = { p99FrameMilliseconds: 1000 / 60 };

/** Each limit the summary breaks, in words. Empty if it's within budget. No frames at all is a problem, not a pass. */
export function findProblems(budget: PerformanceBudget, summary: FrameSummary): string[] {
  if (summary.frames === 0) return ["no frames were measured"];
  return summary.p99Ms > budget.p99FrameMilliseconds
    ? [`p99 frame time ${ms(summary.p99Ms)} is over the ${ms(budget.p99FrameMilliseconds)} budget`]
    : [];
}

export function ms(milliseconds: number): string {
  return `${milliseconds.toFixed(2)} ms`;
}
