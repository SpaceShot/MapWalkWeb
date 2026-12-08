import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import type { MapSink } from "./MapSink";
import { drawPencilMap, mapSize } from "./PencilMap";

/**
 * Draws stroke pieces on a Canvas 2D context, the way MonoGame's SpriteBatch draws the C# pen's stroke texture.
 *
 * The C# stroke texture is 1 x 3 pixels (faint, solid, faint), stretched along the piece and across its thickness,
 * sampled with linear filtering. Across the stroke that gives this alpha profile, which a canvas linear gradient
 * reproduces exactly:
 * ```
 *   alpha  0.3 ──0.3──/ 1.0 \──0.3── 0.3
 *          edge  1/6    1/2    5/6  edge      (texel centres at 1/6, 1/2, 5/6 of the thickness)
 * ```
 * SpriteBatch.Draw(texture, position, null, colour, rotation, origin, scale, ...) becomes:
 * setTransform (rotate + move to the position), then fillRect over the stretched texture's rectangle.
 * SpriteBatch's colours are premultiplied by alpha; canvas colours aren't, so the colour is divided by alpha.
 */
export class CanvasMapSink implements MapSink {
  private readonly gradients = new Map<string, CanvasGradient>();

  constructor(private readonly context: CanvasRenderingContext2D) {}

  piece(x: number, y: number, rotation: number, length: number, thickness: number, r: number, g: number, b: number, a: number): void {
    if (a === 0) return;
    const ctx = this.context;
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    ctx.setTransform(cos, sin, -sin, cos, x, y);
    ctx.fillStyle = this.gradient(thickness, r, g, b, a);
    ctx.fillRect(0, -thickness / 2, length, thickness);
  }

  /** One gradient per (thickness, colour): a whole stroke shares them, so there are few. */
  private gradient(thickness: number, r: number, g: number, b: number, a: number): CanvasGradient {
    const key = `${thickness} ${r} ${g} ${b} ${a}`;
    let gradient = this.gradients.get(key);
    if (!gradient) {
      const straight = (c: number): number => Math.min(255, Math.round((c * 255) / a)); // un-premultiply
      const colour = (alpha: number): string => `rgb(${straight(r)} ${straight(g)} ${straight(b)} / ${(a / 255) * alpha})`;
      gradient = this.context.createLinearGradient(0, -thickness / 2, 0, thickness / 2);
      gradient.addColorStop(0, colour(0.3));
      gradient.addColorStop(1 / 6, colour(0.3));
      gradient.addColorStop(1 / 2, colour(1));
      gradient.addColorStop(5 / 6, colour(0.3));
      gradient.addColorStop(1, colour(0.3));
      this.gradients.set(key, gradient);
    }
    return gradient;
  }
}

/**
 * The finished map, drawn once per dungeon into its own canvas. C#: `PencilMapRenderer.Render` into a
 * RenderTarget2D, which the full map and the minimap then draw from every frame. A canvas can be drawn onto
 * another canvas with `drawImage`, exactly like a render target used as a texture.
 */
export function renderMapCanvas(grid: DungeonGrid): HTMLCanvasElement {
  const { width, height } = mapSize(grid);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2D canvas");

  // Strokes are collected first, because the paper goes underneath them and is only known at the end.
  const pieces: Parameters<MapSink["piece"]>[] = [];
  const paper = drawPencilMap(grid, { piece: (...args) => pieces.push(args) });
  context.putImageData(new ImageData(new Uint8ClampedArray(paper), width, height), 0, 0);
  const sink = new CanvasMapSink(context);
  for (const p of pieces) sink.piece(...p);
  context.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}
