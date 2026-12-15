import type { FrameSummary } from "./FrameStats";
import { findProblems, ms, type PerformanceBudget } from "./PerformanceBudget";

/**
 * The text report a soak run writes (`soak-42.txt`): what was measured, on what machine, and the verdict. C#:
 * `SoakReport.cs`. Plain text, so it can be kept per build and compared.
 */
export function soakReport(s: FrameSummary, budget: PerformanceBudget, what: string, machine: string): string {
  const problems = findProblems(budget, s);
  const perSecond = s.averageMs > 0 ? 1000 / s.averageMs : 0;
  return [
    `MapWalk soak run: ${what}`,
    `Browser: ${machine}`,
    "",
    `Frames measured:   ${s.frames} (after the warm-up)`,
    `Frame time:        average ${ms(s.averageMs)} (${perSecond.toFixed(0)} fps), p95 ${ms(s.p95Ms)}, p99 ${ms(s.p99Ms)}, max ${ms(s.maxMs)}`,
    "",
    `Budget: p99 frame time <= ${ms(budget.p99FrameMilliseconds)}`,
    `Verdict: ${problems.length === 0 ? "WITHIN BUDGET" : "OVER BUDGET"}`,
    ...problems.map((p) => `  - ${p}`),
    "",
  ].join("\n");
}
