export type ScreenCorner = "BottomRight" | "TopRight" | "TopLeft" | "BottomLeft";

/**
 * Player preferences for what's on screen. C#: `HudSettings.cs`. Like ControlSettings, a future options screen
 * will edit this; for now these defaults apply and the keys change them.
 */
export class HudSettings {
  /** Tab shows or hides the minimap. */
  minimapVisible = true;

  /** Shift+Tab moves it to the next corner. */
  minimapCorner: ScreenCorner = "BottomRight";

  /** Lower right, then upper right, upper left, lower left, and round again. */
  nextMinimapCorner(): void {
    const order: ScreenCorner[] = ["BottomRight", "TopRight", "TopLeft", "BottomLeft"];
    this.minimapCorner = order[(order.indexOf(this.minimapCorner) + 1) % order.length] ?? "BottomRight";
  }
}
