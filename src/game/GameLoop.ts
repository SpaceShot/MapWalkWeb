import { StepSeconds } from "../core/replays/Replay";
import { FixedTimestep } from "./FixedTimestep";

/**
 * The game loop: MonoGame's `Game.Run()`, written out by hand.
 *
 * MonoGame calls `Update` then `Draw` over and over for you. In a browser we ask for that with
 * `requestAnimationFrame(callback)`: "call me just before you next paint the screen", usually 60
 * times a second (or 120, 144... to match the monitor). Each call asks for the next one:
 *
 * ```
 *  requestAnimationFrame --> frame(now) --> update(seconds) --> draw() --> requestAnimationFrame ...
 * ```
 *
 * The browser stops calling while the tab is hidden, so the first frame after coming back can
 * be seconds later. As in MapWalk's Game1, the time step is capped at 0.05 s: a long gap would
 * otherwise move the player a long way in one step (through a door, later).
 *
 * Normal play uses however long the frame really took. A recording or replay needs every step to be exactly the same
 * length on every machine (`fixedTimestep`), so then real time is cut into equal steps first (FixedTimestep.ts).
 */
export interface Game {
  /** True while every update must last exactly StepSeconds. */
  readonly fixedTimestep: boolean;
  update(seconds: number): void;
  draw(): void;
}

const MaxStepSeconds = 0.05;

export function runGameLoop(game: Game): void {
  let last: number | undefined;
  const clock = new FixedTimestep(StepSeconds);

  const frame = (now: DOMHighResTimeStamp) => {
    // `now` is in milliseconds since the page loaded; MonoGame's GameTime would give us this.
    const seconds = last === undefined ? 0 : Math.min((now - last) / 1000, MaxStepSeconds);
    last = now;

    if (game.fixedTimestep) for (let steps = clock.advance(seconds); steps > 0; steps--) game.update(StepSeconds);
    else game.update(seconds);
    game.draw();
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

/**
 * The soak run's loop: frame after frame as fast as the machine can, until `frame` returns false. `requestAnimationFrame`
 * can't do that: it always waits for the screen, and a page can't switch that off (C#: `SynchronizeWithVerticalRetrace =
 * false`). Nor can a plain `while` loop, because the page would freeze. So after each frame we post ourselves a message,
 * which lets the browser do its own work and then calls us straight back. (`setTimeout(f, 0)` would wait 4 ms.)
 */
export function runFlatOut(frame: () => boolean): void {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    if (frame()) channel.port2.postMessage(null);
  };
  channel.port2.postMessage(null);
}
