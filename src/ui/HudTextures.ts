import { DotNetRandom } from "../core/DotNetRandom";
import { f } from "../map/Float32";

/**
 * Small pictures for the minimap, painted in code like everything else. C#: `HudTextures.cs`.
 * Pure: they return premultiplied RGBA bytes (MonoGame's Color[] for SpriteBatch); `toCanvas` turns them into
 * a canvas for drawing. The tests compare the bytes with the C# ones (hashes in tests/fixtures/hud-textures.txt).
 */
export interface PixelImage { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray }

export const ArrowSize = 64;
/** Where the arrow turns around: roughly its middle, a bit below the centre of the box. */
export const ArrowPivot = { x: 32, y: 36 };

/** MonoGame's `color * scale`: each channel (int)(c * scale), clamped. */
function times(rgba: readonly number[], s: number): number[] {
  return rgba.map((c) => Math.min(255, Math.max(0, Math.trunc(f(c * s)))));
}

/**
 * A red ink arrowhead pointing up (north), 64 x 64. Edges are anti-aliased by testing 4 x 4 sample points per
 * pixel and using the fraction inside as the alpha.
 */
export function arrow(): PixelImage {
  const shape = [[32, 4], [54, 58], [32, 45], [10, 58]] as const; // tip, right barb, notch, left barb
  const ink = [150, 32, 24, 255];
  const rgba = new Uint8ClampedArray(ArrowSize * ArrowSize * 4);
  for (let y = 0; y < ArrowSize; y++)
    for (let x = 0; x < ArrowSize; x++) {
      let inside = 0;
      for (let sy = 0; sy < 4; sy++)
        for (let sx = 0; sx < 4; sx++) if (insidePolygon(shape, f(x + f(f(sx + 0.5) / 4)), f(y + f(f(sy + 0.5) / 4)))) inside++;
      rgba.set(times(ink, f(inside / 16)), (y * ArrowSize + x) * 4);
    }
  return { width: ArrowSize, height: ArrowSize, rgba };
}

/**
 * The shape of the paper scrap: a square with ragged, torn-looking edges. `mask` is white with alpha 1 inside and
 * 0 outside. `rim` is a faint dark band just inside the edge, so the scrap reads against a dark background.
 */
export function paperScrap(size: number): { mask: PixelImage; rim: PixelImage } {
  const random = new DotNetRandom(7); // same tear every time
  const top = tornEdge(random, size), bottom = tornEdge(random, size);
  const left = tornEdge(random, size), right = tornEdge(random, size);
  const mask = new Uint8ClampedArray(size * size * 4), rim = new Uint8ClampedArray(size * size * 4);
  const at = (edge: Float32Array, i: number): number => edge[i] ?? 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // Distance inside the ragged edge, in pixels (negative = outside).
      const d = Math.min(
        Math.min(f(x - at(left, y)), f(f(size - 1 - x) - at(right, y))),
        Math.min(f(y - at(top, x)), f(f(size - 1 - y) - at(bottom, x))));
      const alpha = Math.min(1, Math.max(0, f(d + 0.5))); // 1-pixel soft edge
      const i = (y * size + x) * 4;
      mask.set(times([255, 255, 255, 255], alpha), i);
      const band = f(f(0.3) * f(1 - Math.min(1, Math.max(0, f(d / 7))))); // darkest at the edge, gone 7 px in
      rim.set(times([60, 45, 30, 255], f(band * alpha)), i);
    }
  return { mask: { width: size, height: size, rgba: mask }, rim: { width: size, height: size, rgba: rim } };
}

/** How far the torn edge is from the side, at each pixel along it: a wandering 2..9 px. */
export function tornEdge(random: DotNetRandom, length: number): Float32Array {
  const edge = new Float32Array(length);
  let inset = 5;
  for (let i = 0; i < length; i++) {
    inset = Math.min(9, Math.max(2, f(inset + f(f(random.nextSingle() - 0.5) * f(1.6)))));
    edge[i] = inset;
  }
  return edge;
}

/** Even-odd rule: count how many edges a ray to the right of p crosses. */
function insidePolygon(polygon: readonly (readonly [number, number])[], px: number, py: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i] ?? [0, 0], [bx, by] = polygon[j] ?? [0, 0];
    if (ay > py !== by > py && px < f(f(f(f(bx - ax) * f(py - ay)) / f(by - ay)) + ax)) inside = !inside;
  }
  return inside;
}
