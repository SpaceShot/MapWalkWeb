/**
 * C#'s `float` maths for the pencil map. The C# map uses MonoGame's `Vector2` (two floats) and `MathF`, and its
 * lengths decide how many random numbers get drawn (a line of 15 pixels has 3 wobbly pieces, of 14 pixels 2).
 * A rounding difference could change a count, after which every later random number lands somewhere else and
 * the whole drawing changes. So the pen rounds every result to a 32-bit float with `Math.fround`, as C# does.
 */
export const f = Math.fround;

export interface V2 { readonly x: number; readonly y: number }

export const v2 = (x: number, y: number): V2 => ({ x: f(x), y: f(y) });
export const add = (a: V2, b: V2): V2 => ({ x: f(a.x + b.x), y: f(a.y + b.y) });
export const sub = (a: V2, b: V2): V2 => ({ x: f(a.x - b.x), y: f(a.y - b.y) });
export const scale = (a: V2, s: number): V2 => ({ x: f(a.x * s), y: f(a.y * s) });
export const mul = (a: V2, b: V2): V2 => ({ x: f(a.x * b.x), y: f(a.y * b.y) });
export const div = (a: V2, s: number): V2 => ({ x: f(a.x / s), y: f(a.y / s) });
/** `Vector2.Length()`: sqrt of x*x + y*y, each step in float. */
export const length = (a: V2): number => f(Math.sqrt(f(f(a.x * a.x) + f(a.y * a.y))));
export const distance = (a: V2, b: V2): number => length(sub(a, b));
/** `Vector2.Lerp(a, b, t)` = a * (1 - t) + b * t. */
export const lerp = (a: V2, b: V2, t: number): V2 => add(scale(a, f(1 - t)), scale(b, t));
export const clamp = (a: V2, min: number, max: number): V2 => ({ x: Math.min(max, Math.max(min, a.x)), y: Math.min(max, Math.max(min, a.y)) });
