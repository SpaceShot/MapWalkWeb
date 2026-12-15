/**
 * Turns real time into whole steps of exactly the same length. MonoGame does this for you (`IsFixedTimeStep = true`,
 * its default); a browser calls us once per screen refresh, whatever the monitor's rate, so we do it ourselves:
 * ```
 *   144 Hz screen:  |  7 ms |  7 ms |  7 ms |  7 ms |  7 ms |       a frame arrives
 *   saved up:          7      14      21->4    11     18->1
 *   steps of 16.7:     0       0       1       0       1            how many times to update
 *
 *   30 Hz screen:   |      33 ms      |      33 ms      |           2 steps each time
 * ```
 * Time that doesn't fill a step is kept for the next frame, so nothing is lost. The well-known name for this is an
 * accumulator.
 */
export class FixedTimestep {
  private saved = 0;

  constructor(readonly stepSeconds: number) {}

  /** Adds the real time that passed; returns how many steps to play now. */
  advance(realSeconds: number): number {
    this.saved += realSeconds;
    const steps = Math.floor(this.saved / this.stepSeconds);
    this.saved -= steps * this.stepSeconds;
    return steps;
  }
}
