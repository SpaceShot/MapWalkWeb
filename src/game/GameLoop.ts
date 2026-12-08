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
 */
export interface Game {
  update(seconds: number): void;
  draw(): void;
}

const MaxStepSeconds = 0.05;

export function runGameLoop(game: Game): void {
  let last: number | undefined;

  const frame = (now: DOMHighResTimeStamp) => {
    // `now` is in milliseconds since the page loaded; MonoGame's GameTime would give us this.
    const seconds = last === undefined ? 0 : Math.min((now - last) / 1000, MaxStepSeconds);
    last = now;

    game.update(seconds);
    game.draw();
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}
