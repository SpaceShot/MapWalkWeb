/**
 * Mouse look in a browser, with the Pointer Lock API.
 *
 * In MonoGame, MapWalk hides the cursor and puts it back in the middle of the window every frame
 * (`Mouse.SetPosition`), measuring how far it moved. A web page is not allowed to move your mouse
 * cursor. Instead it asks the browser to **lock** the pointer to an element: the cursor disappears,
 * stops at no screen edge, and every `mousemove` event reports how far the mouse moved
 * (`movementX`, `movementY`), which is exactly the "distance from the centre" MapWalk measured.
 *
 * ```
 *  click on the canvas --> requestPointerLock() --> locked: mousemove gives movementX/Y
 *         ^                                              |
 *         +----- overlay shown <-- unlocked <-- Esc -----+   (Esc always unlocks: a browser rule)
 * ```
 *
 * The browser only grants the lock after a real click (a "user gesture"), so a page can't grab
 * the mouse by itself. That's why the game starts behind a "Click to play" overlay.
 */
export class PointerLook {
  private dx = 0;
  private dy = 0;
  private skipNext = false;

  /** Called with true when the pointer locks and false when it unlocks. */
  onChange: (locked: boolean) => void = () => undefined;

  constructor(private readonly element: HTMLElement) {
    document.addEventListener("pointerlockchange", () => {
      const locked = this.locked;
      this.dx = this.dy = 0;
      // Some browsers report one big jump in the first move after locking (where the cursor
      // was). Skip it, as MapWalk's KeyboardMouseInput skips its first frame (_mouseCentered).
      this.skipNext = locked;
      this.onChange(locked);
    });
    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      if (this.skipNext) {
        this.skipNext = false;
        return;
      }
      // Several mousemove events can arrive between two frames: add them all up.
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  /**
   * Ask for the lock. Must be called from a click handler. Resolves to null when locked, or to the
   * reason the browser refused (for example inside a frame that doesn't allow pointer lock).
   */
  async lock(): Promise<string | null> {
    try {
      // unadjustedMovement: raw mouse counts, without the operating system's pointer acceleration,
      // so the same hand movement always turns the same amount (what games want).
      await this.element.requestPointerLock({ unadjustedMovement: true });
      return null;
    } catch (first) {
      // Not every browser supports unadjustedMovement: then ask again without it.
      if (!(first instanceof DOMException) || first.name !== "NotSupportedError") return describe(first);
      try {
        await this.element.requestPointerLock();
        return null;
      } catch (second) {
        return describe(second);
      }
    }
  }

  /** How far the mouse moved since the last call, in pixels; then starts counting again from zero. */
  takeMovement(): { dx: number; dy: number } {
    const movement = { dx: this.dx, dy: this.dy };
    this.dx = this.dy = 0;
    return movement;
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
