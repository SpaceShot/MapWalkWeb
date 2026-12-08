import type { DotNetRandom } from "../core/DotNetRandom";
import { lerp as lerpF, smoothStep } from "../world/TexturePainters";
import { f } from "./Float32";

const Paper = { r: 246, g: 242, b: 230 };
const GridBlue = { r: 110, g: 150, b: 205 };

/**
 * The graph paper: off-white with fine grain, soft blotches, slightly darker edges, and light blue grid lines.
 * C#: `PaperTexture.cs`, painted pixel by pixel into RGBA bytes (MonoGame: a Color[] and SetData). The random
 * numbers it draws come before the pen's, so it must draw exactly as many as the C# one, in the same order.
 * @param gridOriginX pixel where grid line 0 sits, so the lines match the dungeon cells (same for Y)
 */
export function paintPaper(width: number, height: number, cellSize: number, gridOriginX: number, gridOriginY: number, random: DotNetRandom): Uint8ClampedArray {
  const blotches = coarseNoise(width, height, 96, random);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const byte = (v: number): number => Math.min(255, Math.max(0, Math.trunc(v))); // new Color(int, int, int) clamps

  for (let y = 0; y < height; y++) {
    const rowLine = mod(y - gridOriginY, cellSize) === 0;
    for (let x = 0; x < width; x++) {
      // Shade: big soft blotches + per-pixel grain + darker toward the edges.
      const edge = Math.min(Math.min(x, width - 1 - x), Math.min(y, height - 1 - y));
      const vignette = f(Math.max(0, f(1 - f(edge / 60))) * 14);
      const shade = f(f(f((blotches[x + y * width] ?? 0) * f(3.5)) + f(f(random.nextSingle() - 0.5) * 10)) - vignette);
      let r = byte(f(Paper.r + shade)), g = byte(f(Paper.g + shade)), b = byte(f(Paper.b + f(shade * f(1.2))));

      const columnLine = mod(x - gridOriginX, cellSize) === 0;
      if (rowLine || columnLine) {
        // MonoGame's Color.Lerp: each channel (int)MathHelper.Lerp(from, to, amount).
        const amount = f(f(0.38) + f(random.nextSingle() * f(0.08)));
        r = Math.trunc(lerpF(r, GridBlue.r, amount));
        g = Math.trunc(lerpF(g, GridBlue.g, amount));
        b = Math.trunc(lerpF(b, GridBlue.b, amount));
      }
      const i = (y * width + x) * 4;
      pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = 255;
    }
  }
  return pixels;
}

/** Random values on a coarse lattice, smoothly (bilinearly) interpolated. Range -1..1. */
function coarseNoise(width: number, height: number, step: number, random: DotNetRandom): Float32Array {
  const cols = Math.trunc(width / step) + 2, rows = Math.trunc(height / step) + 2;
  const lattice = new Float32Array(cols * rows); // [i + j * cols]
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) lattice[i + j * cols] = f(f(random.nextSingle() * 2) - 1);
  const L = (i: number, j: number): number => lattice[i + j * cols] ?? 0;

  const result = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const j = Math.trunc(y / step);
    const fy = smoothStep(f((y % step) / step));
    for (let x = 0; x < width; x++) {
      const i = Math.trunc(x / step);
      const fx = smoothStep(f((x % step) / step));
      const top = lerpF(L(i, j), L(i + 1, j), fx);
      const bottom = lerpF(L(i, j + 1), L(i + 1, j + 1), fx);
      result[x + y * width] = lerpF(top, bottom, fy);
    }
  }
  return result;
}

function mod(value: number, m: number): number {
  return ((value % m) + m) % m;
}
