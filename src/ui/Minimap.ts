import type { FloorVector } from "../core/Facing";
import { CellSize, cellCorner } from "../map/PencilMap";
import type { ScreenCorner } from "./HudSettings";
import { arrow, ArrowPivot, paperScrap, type PixelImage } from "./HudTextures";

const ViewCells = 11; // how many cells across the scrap shows
const TiltDegrees = -1.5; // a slightly crooked scrap looks hand-placed
const ScreenMargin = 18;

/** Where a world position (X, Z) falls on the full map, in pixels. C#: `Minimap.MapPixel`. */
export function mapPixel(p: FloorVector): { x: number; y: number } {
  const corner = cellCorner(0, 0);
  return { x: corner.x + p.x * CellSize, y: corner.y + p.z * CellSize };
}

/** The scrap's size in pixels for a screen height: about a third of it. C#: `Minimap.SizeFor`. */
export function minimapSizeFor(screenHeight: number): number {
  return Math.min(380, Math.max(160, Math.trunc(screenHeight * 0.34)));
}

/**
 * The minimap: a torn scrap of the pencil map, centred on the player, in a corner of the screen. C#: `Minimap.cs`.
 *
 * MonoGame builds it each frame in its own render target, then draws that on screen. Canvas 2D does the same with
 * an off-screen canvas:
 * ```
 *  1. prepare:  map (part of it) ──> scrap canvas, + player arrow + dark rim,
 *               then cut out the torn shape:  globalCompositeOperation = "destination-in" + the mask
 *  2. draw:     shadow + scrap canvas, tilted, in the chosen corner of the HUD canvas
 * ```
 * MonoGame's custom `CutOut` BlendState (keep the destination, times the source's alpha) is exactly Canvas's
 * "destination-in" compositing mode: one of a dozen built-in ways to combine a new drawing with what's there.
 */
export class Minimap {
  private readonly arrowImage = toCanvas(arrow());
  private scrap: HTMLCanvasElement | undefined;
  private mask: HTMLCanvasElement | undefined;
  private shadow: HTMLCanvasElement | undefined;
  private rim: HTMLCanvasElement | undefined;

  /** Renders this frame's scrap, `size` pixels square. */
  prepare(map: HTMLCanvasElement, player: { position: FloorVector; yaw: number }, size: number): void {
    const { scrap, mask, rim } = this.ensureSize(size);
    const ctx = context(scrap);

    // Which part of the map to show: a ViewCells-wide square around the player, kept inside the map
    // (near the map's edge the player is off-centre instead).
    const playerOnMap = mapPixel(player.position);
    const span = ViewCells * CellSize;
    const left = Math.trunc(Math.min(Math.max(playerOnMap.x - span / 2, 0), map.width - span));
    const top = Math.trunc(Math.min(Math.max(playerOnMap.y - span / 2, 0), map.height - span));
    const scale = size / span;

    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(map, left, top, span, span, 0, 0, size, size);
    this.drawArrow(ctx, (playerOnMap.x - left) * scale, (playerOnMap.y - top) * scale, player.yaw, size * 0.085);
    ctx.drawImage(rim, 0, 0);

    ctx.globalCompositeOperation = "destination-in"; // C#: the CutOut blend state
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }

  /**
   * Draws the prepared scrap (and its shadow) in a corner of the screen. Sizes are in CSS pixels; on a HiDPI screen
   * the scrap was prepared with pixelRatio times as many pixels, so it stays sharp.
   */
  draw(ctx: CanvasRenderingContext2D, screenWidth: number, screenHeight: number, corner: ScreenCorner, pixelRatio = 1): void {
    if (!this.scrap || !this.shadow) return;
    const size = this.scrap.width / pixelRatio, half = size / 2 + ScreenMargin;
    const x = corner === "BottomRight" || corner === "TopRight" ? screenWidth - half : half;
    const y = corner === "BottomRight" || corner === "BottomLeft" ? screenHeight - half : half;
    const tilt = (TiltDegrees * Math.PI) / 180;

    ctx.save();
    ctx.translate(x + 5, y + 6);
    ctx.rotate(tilt);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this.shadow, -size / 2, -size / 2, size, size); // C#: the mask drawn in Color.Black * 0.5
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.drawImage(this.scrap, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /**
   * The red arrow at (x, y), turned to the player's facing, `size` pixels tall. On the map, up is north (-Z) and
   * yaw turns clockwise toward east, exactly like a canvas rotation (clockwise, because y points down).
   */
  drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, size: number): void {
    const s = size / this.arrowImage.height;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(yaw);
    ctx.scale(s, s);
    ctx.drawImage(this.arrowImage, -ArrowPivot.x, -ArrowPivot.y);
    ctx.restore();
  }

  private ensureSize(size: number): { scrap: HTMLCanvasElement; mask: HTMLCanvasElement; rim: HTMLCanvasElement } {
    if (!this.scrap || !this.mask || !this.rim || this.scrap.width !== size) {
      this.scrap = document.createElement("canvas");
      this.scrap.width = this.scrap.height = size;
      const pictures = paperScrap(size);
      this.mask = toCanvas(pictures.mask);
      this.rim = toCanvas(pictures.rim);
      // The shadow: the mask's shape in black.
      this.shadow = toCanvas(pictures.mask);
      const shadow = context(this.shadow);
      shadow.globalCompositeOperation = "source-in";
      shadow.fillStyle = "#000";
      shadow.fillRect(0, 0, size, size);
    }
    return { scrap: this.scrap, mask: this.mask, rim: this.rim };
  }
}

/**
 * A painted picture into a canvas. Our pictures are premultiplied (SpriteBatch's format); ImageData is not, so
 * each colour is divided by its alpha on the way in.
 */
export function toCanvas(image: PixelImage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const straight = new Uint8ClampedArray(image.rgba.length);
  for (let i = 0; i < image.rgba.length; i += 4) {
    const a = image.rgba[i + 3] ?? 0;
    straight[i + 3] = a;
    if (a === 0) continue;
    for (let k = 0; k < 3; k++) straight[i + k] = Math.round(((image.rgba[i + k] ?? 0) * 255) / a);
  }
  context(canvas).putImageData(new ImageData(straight, image.width, image.height), 0, 0);
  return canvas;
}

export function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  return ctx;
}
