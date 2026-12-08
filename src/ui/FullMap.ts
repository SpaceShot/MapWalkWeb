import type { FloorVector } from "../core/Facing";
import { CellSize } from "../map/PencilMap";
import { mapPixel, type Minimap } from "./Minimap";

const Desk = "rgb(38 34 30)"; // dark "desk" behind the paper
const Padding = 12;

/**
 * The M screen: the whole map, fitted to the window, with a "you are here" arrow. C#: `Game1.DrawFullMap`.
 * MonoGame shrinks the map with mipmaps (smooth pencil lines); a canvas's `imageSmoothingQuality = "high"`
 * filters a shrunk image well, which is the browser's way of asking for the same thing.
 */
export function drawFullMap(ctx: CanvasRenderingContext2D, width: number, height: number, map: HTMLCanvasElement,
  minimap: Minimap, player: { position: FloorVector; yaw: number }): void {
  ctx.fillStyle = Desk;
  ctx.fillRect(0, 0, width, height);

  // The largest rectangle with the map's shape that fits inside the screen, centred.
  const scale = Math.min((width - 2 * Padding) / map.width, (height - 2 * Padding) / map.height);
  const w = Math.trunc(map.width * scale), h = Math.trunc(map.height * scale);
  const x = Math.trunc((width - w) / 2), y = Math.trunc((height - h) / 2);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(map, x, y, w, h);

  // "You are here": the same arrow as the minimap, scaled with the map.
  const at = mapPixel(player.position);
  const shown = w / map.width;
  minimap.drawArrow(ctx, x + at.x * shown, y + at.y * shown, player.yaw, Math.max(14, CellSize * 0.9 * shown));
}
