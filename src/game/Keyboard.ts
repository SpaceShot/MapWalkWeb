/**
 * Keyboard state you can poll, like MonoGame's `Keyboard.GetState()`.
 *
 * The browser doesn't let you ask "is W down right now?". It only sends events: `keydown` when a
 * key goes down (and again, repeatedly, while it's held) and `keyup` when it comes up. So we keep
 * our own set of keys that are down, updated by those events, and the game reads it once a frame:
 *
 * ```
 *  browser events (any time)          game loop (once a frame)
 *  keydown "KeyW"  -> add to set      isDown("KeyW")    true while held
 *  keyup   "KeyW"  -> remove          pressed("KeyR")   true only on the frame it went down
 *                                     endFrame()        remember this frame for pressed()
 * ```
 *
 * Keys are named by `event.code`, the key's *position* ("KeyW" is the key where W is on a US keyboard),
 * not `event.key`, the letter it types. So W A S D stay in the same place on a French AZERTY keyboard.
 */
export class Keyboard {
  private readonly down = new Set<string>();
  private previous = new Set<string>();

  /** Keys the game uses: the browser's own action for them (scrolling, moving focus) is cancelled. */
  private readonly gameKeys: ReadonlySet<string>;

  /** While false, keys are ignored (the overlay is up and the mouse is free). */
  enabled = false;

  constructor(gameKeys: Iterable<string>) {
    this.gameKeys = new Set(gameKeys);
    window.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      if (this.gameKeys.has(e.code)) e.preventDefault(); // e.g. Space would scroll, Tab would move focus
      this.down.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.down.delete(e.code));
    // If the window loses focus while a key is held, its keyup goes to another window and never
    // reaches us: the key would be "stuck" down and the player would walk on forever.
    window.addEventListener("blur", () => {
      this.clear();
    });
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** True only on the frame the key goes down, not while it is held. */
  pressed(code: string): boolean {
    return this.down.has(code) && !this.previous.has(code);
  }

  /** Call at the end of each Update: this frame's keys become "the previous frame's". */
  endFrame(): void {
    this.previous = new Set(this.down);
  }

  /** Forget every key (when the game pauses), so nothing stays stuck down. */
  clear(): void {
    this.down.clear();
  }
}
