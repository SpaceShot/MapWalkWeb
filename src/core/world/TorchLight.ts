import { Tuning } from "./Tuning";

/**
 * A flickering brightness for the "torch": about 1.0, wandering a few percent up and down. C#: `TorchLight.cs`.
 * The renderer multiplies the light colours and the fog distance by it, so the walls breathe a little.
 * A few sine waves at unrelated speeds (so the pattern never visibly repeats) plus a smoothed random wobble.
 * The C# one uses an unseeded `new Random()`; the flicker needn't match, so `random` defaults to Math.random.
 */
export class TorchLight {
  private time = 0;
  private wobble = 0;

  /** Current brightness, around 1.0. */
  brightness = 1;

  constructor(private readonly random: () => number = Math.random) {}

  update(seconds: number): void {
    this.time += seconds;
    // Random walk, pulled back toward 0 so it can't drift away.
    this.wobble += ((this.random() - 0.5) * 6 - this.wobble * 4) * seconds;
    const t = this.time;
    const waves = 0.5 * Math.sin(t * 7.3) + 0.3 * Math.sin(t * 13.1 + 1.3) + 0.2 * Math.sin(t * 2.9 + 0.4);
    this.brightness = 1 + Tuning.torchFlicker * (waves + this.wobble);
  }
}
