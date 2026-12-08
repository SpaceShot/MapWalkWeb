import { add, f, v2, type V2 } from "./Float32";
import { PencilPen } from "./PencilPen";

const Advance = f(0.8); // distance from one letter to the next, in glyph heights

const P = (pairs: readonly number[]): V2[] => {
  const points: V2[] = [];
  for (let i = 0; i + 1 < pairs.length; i += 2) points.push(v2(pairs[i] ?? 0, pairs[i + 1] ?? 0));
  return points;
};

/**
 * A tiny handwriting font. C#: `StrokeFont.cs`. Each glyph is a few polylines in a box 0.6 wide and 1 tall
 * (y goes down), drawn with the PencilPen so letters wobble like the rest of the map.
 */
const Glyphs = new Map<string, V2[][]>([
  ["0", [PencilPen.ellipse(v2(0.3, 0.5), v2(0.3, 0.5), 12)]],
  ["1", [P([0.12, 0.2, 0.32, 0, 0.32, 1])]],
  ["2", [P([0, 0.2, 0.12, 0.04, 0.32, 0, 0.52, 0.06, 0.6, 0.25, 0.5, 0.45, 0, 1, 0.62, 1])]],
  ["3", [P([0, 0.06, 0.42, 0, 0.56, 0.18, 0.45, 0.4, 0.2, 0.48, 0.48, 0.54, 0.6, 0.76, 0.5, 0.95, 0.25, 1, 0, 0.92])]],
  ["4", [P([0.45, 1, 0.45, 0, 0, 0.7, 0.62, 0.7])]],
  ["5", [P([0.56, 0, 0.06, 0, 0, 0.45, 0.3, 0.38, 0.55, 0.5, 0.6, 0.75, 0.45, 0.95, 0.2, 1, 0, 0.9])]],
  ["6", [P([0.5, 0.02, 0.25, 0.1, 0.05, 0.4, 0, 0.7, 0.1, 0.95, 0.3, 1, 0.55, 0.9, 0.6, 0.7, 0.45, 0.5, 0.2, 0.5, 0.03, 0.62])]],
  ["7", [P([0, 0, 0.6, 0, 0.2, 1])]],
  ["8", [P([0.3, 0.48, 0.06, 0.35, 0.06, 0.12, 0.3, 0, 0.54, 0.12, 0.54, 0.35, 0.3, 0.48, 0, 0.7, 0.06, 0.92, 0.3, 1, 0.55, 0.92, 0.6, 0.7, 0.3, 0.48])]],
  ["9", [P([0.57, 0.38, 0.4, 0.5, 0.15, 0.48, 0, 0.3, 0.08, 0.07, 0.3, 0, 0.52, 0.08, 0.6, 0.35, 0.55, 0.7, 0.4, 0.95, 0.1, 1])]],
  ["S", [P([0.56, 0.1, 0.35, 0, 0.1, 0.03, 0, 0.2, 0.1, 0.4, 0.5, 0.58, 0.6, 0.78, 0.5, 0.96, 0.25, 1, 0, 0.9])]],
  ["T", [P([0, 0, 0.62, 0]), P([0.31, 0, 0.31, 1])]],
  ["U", [P([0, 0, 0, 0.75, 0.1, 0.95, 0.3, 1, 0.5, 0.95, 0.6, 0.75, 0.6, 0])]],
  ["D", [P([0, 0, 0, 1, 0.3, 1, 0.55, 0.8, 0.6, 0.5, 0.55, 0.2, 0.3, 0, 0, 0])]],
  ["E", [P([0.6, 0, 0, 0, 0, 1, 0.6, 1]), P([0, 0.5, 0.45, 0.5])]],
  ["N", [P([0, 1, 0, 0, 0.6, 1, 0.6, 0])]],
]);

export function measureWidth(text: string, height: number): number {
  return text.length === 0 ? 0 : f(f(f(f((text.length - 1) * Advance) + f(0.6))) * height);
}

/** Writes `text` with its top-left corner at `topLeft`. */
export function drawText(pen: PencilPen, text: string, topLeft: V2, height: number, thickness = 1.5, darkness = 0.9): void {
  let cursor = topLeft;
  for (const c of text) {
    const strokes = Glyphs.get(c.toUpperCase());
    if (strokes) {
      // Lean each letter a little differently, like handwriting.
      const slant = f(pen.random.nextSingle() * f(0.12));
      for (const stroke of strokes) {
        const points = stroke.map((p) => add(cursor, v2(f(f(p.x + f(slant * f(1 - p.y))) * height), f(p.y * height))));
        pen.stroke(points, { thickness, darkness, jitter: f(height * f(0.02)), doublePass: false });
      }
    }
    cursor = v2(f(cursor.x + f(Advance * height)), cursor.y);
  }
}
