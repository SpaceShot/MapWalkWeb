import type { DotNetRandom } from "../core/DotNetRandom";

/**
 * The C# game's procedural textures, painted pixel by pixel: stone blocks, flagstones, rough ceiling,
 * wooden planks. C#: `ProceduralTextures.cs`. Pure maths (no three.js, no DOM), so the tests can compare
 * every pixel with the C# painters' own output (tests/fixtures/textures.json).
 *
 * To match the C# pixels exactly, the maths follows C#'s `float` rules: `f()` (Math.fround) rounds each
 * result to 32 bits where C# would, and `Math.trunc` is C#'s `(int)` cast. Every pattern wraps at the edges,
 * so the textures tile without seams.
 */
export const TextureSize = 128;

/** RGBA bytes, TextureSize x TextureSize, row 0 at the top (like MonoGame's Color[]). */
export type Pixels = Uint8ClampedArray;

const f = Math.fround;

interface Rgb { r: number; g: number; b: number }
const rgb = (r: number, g: number, b: number): Rgb => ({ r, g, b });

/** All four, from one Random(1), in the C# order. */
export function paintAll(random: DotNetRandom): { wall: Pixels; floor: Pixels; ceiling: Pixels; door: Pixels } {
  return { wall: stoneWall(random), floor: flagstones(random), ceiling: ceiling(random), door: woodenDoor(random) };
}

/** Rows of 64x32 blocks, every other row shifted half a block, with dark mortar. */
export function stoneWall(random: DotNetRandom): Pixels {
  const BlockW = 64, BlockH = 32, Mortar = 3;
  const noise = tileNoise(random, 8);
  const tints = randomTints(random, 16);
  return paint((x, y) => {
    const row = Math.trunc(y / BlockH);
    const bx = mod(x + (row % 2) * (BlockW / 2), TextureSize);
    const lx = bx % BlockW, ly = y % BlockH;
    const n = f(f(at(noise, x, y) * 12) + grain(random, 14));
    if (lx < Mortar || ly < Mortar) return shade(rgb(52, 48, 44), f(n * 0.5));

    const tint = tints[(row * 2 + Math.trunc(bx / BlockW)) % tints.length] ?? 0;
    const c = shade(rgb(116, 108, 96), f(f(tint * 18) + n));
    const edge = Math.min(Math.min(lx - Mortar, BlockW - 1 - lx), Math.min(ly - Mortar, BlockH - 1 - ly));
    return edge < 3 ? shade(c, -(3 - edge) * 6) : c; // darker rim makes blocks look bevelled
  });
}

/** A 2x2 pattern of square flagstones with wide grout. */
export function flagstones(random: DotNetRandom): Pixels {
  const Stone = 64, Grout = 4;
  const noise = tileNoise(random, 8);
  const tints = randomTints(random, 4);
  return paint((x, y) => {
    const lx = x % Stone, ly = y % Stone;
    const n = f(f(at(noise, x, y) * 14) + grain(random, 12));
    if (lx < Grout || ly < Grout) return shade(rgb(45, 42, 38), f(n * 0.4));
    const tint = tints[Math.trunc(y / Stone) * 2 + Math.trunc(x / Stone)] ?? 0;
    return shade(rgb(98, 92, 84), f(f(tint * 16) + n));
  });
}

/** Dark, lumpy rock. */
export function ceiling(random: DotNetRandom): Pixels {
  const coarse = tileNoise(random, 4);
  const fine = tileNoise(random, 16);
  return paint((x, y) => shade(rgb(66, 62, 57), f(f(f(at(coarse, x, y) * 16) + f(at(fine, x, y) * 10)) + grain(random, 10))));
}

/** Four vertical planks with wavy grain, two iron bands and rivets. */
export function woodenDoor(random: DotNetRandom): Pixels {
  const Plank = 32;
  const noise = tileNoise(random, 8);
  const tints = randomTints(random, 4);
  return paint((x, y) => {
    const lx = x % Plank;
    const band = (y >= 22 && y < 32) || (y >= 96 && y < 106);
    if (band) {
      const dx = lx - Plank / 2, dy = (y % 74) - 27; // y % 74 maps both bands to 22..31
      const rivet = dx * dx + dy * dy < 5;
      return rivet ? rgb(140, 140, 145) : shade(rgb(48, 48, 52), grain(random, 10));
    }
    if (lx < 2) return rgb(30, 20, 12); // gap between planks
    const grainWave = f(f(Math.sin(f(f(x + f(at(noise, x, y) * 6)) * f(0.9))) * 8));
    const tint = tints[Math.trunc(x / Plank)] ?? 0;
    return shade(rgb(112, 74, 42), f(f(f(tint * 14) + grainWave) + grain(random, 8)));
  });
}

// ---- Helpers ----

function paint(pixel: (x: number, y: number) => Rgb): Pixels {
  const pixels = new Uint8ClampedArray(TextureSize * TextureSize * 4);
  for (let y = 0; y < TextureSize; y++) {
    for (let x = 0; x < TextureSize; x++) {
      const c = pixel(x, y), i = (y * TextureSize + x) * 4;
      pixels[i] = c.r; pixels[i + 1] = c.g; pixels[i + 2] = c.b; pixels[i + 3] = 255;
    }
  }
  return pixels;
}

/** Adds `amount` to each channel, like `new Color((int)(c.R + amount), ...)`, which clamps to 0..255. */
function shade(c: Rgb, amount: number): Rgb {
  const channel = (v: number): number => Math.min(255, Math.max(0, Math.trunc(f(v + amount))));
  return rgb(channel(c.r), channel(c.g), channel(c.b));
}

function grain(random: DotNetRandom, strength: number): number {
  return f(f(random.nextSingle() - 0.5) * strength);
}

function randomTints(random: DotNetRandom, count: number): number[] {
  return Array.from({ length: count }, () => f(f(random.nextSingle() * 2) - 1));
}

/** Smooth noise in -1..1 from a cells x cells lattice of random values that wraps, so the noise tiles. */
function tileNoise(random: DotNetRandom, cells: number): Float32Array {
  const lattice = new Float32Array(cells * cells); // index i + j * cells (C#: lattice[i, j])
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) lattice[i + j * cells] = f(f(random.nextSingle() * 2) - 1);

  const L = (i: number, j: number): number => lattice[i + j * cells] ?? 0;
  const step = TextureSize / cells;
  const result = new Float32Array(TextureSize * TextureSize);
  for (let y = 0; y < TextureSize; y++) {
    for (let x = 0; x < TextureSize; x++) {
      const i = Math.trunc(x / step), j = Math.trunc(y / step);
      const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      const fx = smoothStep(f((x % step) / step));
      const fy = smoothStep(f((y % step) / step));
      const top = lerp(L(i, j), L(i1, j), fx);
      const bottom = lerp(L(i, j1), L(i1, j1), fx);
      result[x + y * TextureSize] = lerp(top, bottom, fy);
    }
  }
  return result;
}

function at(noise: Float32Array, x: number, y: number): number {
  return noise[x + y * TextureSize] ?? 0;
}

/** MonoGame's `MathHelper.SmoothStep(0, 1, t)`: a Hermite curve worked out in double, then cast to float. */
export function smoothStep(t: number): number {
  const s = Math.min(1, Math.max(0, t));
  if (s === 0) return 0;
  if (s === 1) return 1;
  return f(-2 * s * s * s + 3 * s * s);
}

/** MonoGame's `MathHelper.Lerp`, in float: `a + (b - a) * t`. */
export function lerp(a: number, b: number, t: number): number {
  return f(a + f(f(b - a) * t));
}

function mod(value: number, m: number): number {
  return ((value % m) + m) % m;
}

/**
 * The mipmap chain, made the C# way: each level averages 2x2 blocks of the level above (integer average,
 * like `new Color((a.R + b.R + c.R + d.R) / 4, ...)`), down to 1x1.
 */
export function mipChain(pixels: Pixels, size = TextureSize): { data: Pixels; size: number }[] {
  const levels = [{ data: pixels, size }];
  let current = pixels, s = size;
  while (s > 1) {
    const half = s / 2;
    const next = new Uint8ClampedArray(half * half * 4);
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        for (let k = 0; k < 4; k++) {
          const p = (yy: number, xx: number): number => current[(yy * s + xx) * 4 + k] ?? 0;
          next[(y * half + x) * 4 + k] = Math.trunc((p(2 * y, 2 * x) + p(2 * y, 2 * x + 1) + p(2 * y + 1, 2 * x) + p(2 * y + 1, 2 * x + 1)) / 4);
        }
      }
    }
    levels.push({ data: next, size: half });
    current = next;
    s = half;
  }
  return levels;
}
