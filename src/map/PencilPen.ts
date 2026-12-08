import type { DotNetRandom } from "../core/DotNetRandom";
import { add, div, f, length, lerp, scale, sub, v2, type V2 } from "./Float32";
import type { MapSink } from "./MapSink";

const PieceLength = 7; // pixels between wobble points
const TwoPi = f(Math.PI * 2); // MathHelper.TwoPi, a float

export interface StrokeStyle {
  /** Line width in pixels. */ thickness?: number;
  /** 0..1, how much graphite (alpha). */ darkness?: number;
  /** How far (pixels) the line may wander sideways. */ jitter?: number;
  /** Max pixels the ends may run past their points, like a quick hand. */ overshoot?: number;
  /** A second, fainter pass with different wobble, like going over a line twice. */ doublePass?: boolean;
}

/**
 * Draws wobbly "pencil" lines. C#: `PencilPen.cs`.
 *
 * A line is split into short pieces. Each joint is pushed sideways by a small random walk, so the line wanders
 * gently instead of zig-zagging. Each piece is the soft stroke texture, stretched to the piece's length and
 * rotated to its angle. By default a second, fainter pass with different wobble goes on top.
 *
 * C# named arguments with defaults (`thickness: 1.6f`) become an options object (`{ thickness: 1.6 }`).
 */
export class PencilPen {
  constructor(private readonly sink: MapSink, readonly random: DotNetRandom) {}

  stroke(points: readonly V2[], style: StrokeStyle = {}): void {
    const thickness = f(style.thickness ?? 1.6), darkness = f(style.darkness ?? 0.85);
    const jitter = f(style.jitter ?? 0.8), overshoot = f(style.overshoot ?? 0);
    this.drawPass(points, thickness, this.graphite(darkness), jitter, overshoot, v2(0, 0));
    if (style.doublePass ?? true) {
      const nudge = v2(f(this.signed() * f(0.7)), f(this.signed() * f(0.7)));
      this.drawPass(points, f(thickness * f(0.8)), this.graphite(f(darkness * 0.5)), f(jitter * f(1.3)), overshoot, nudge);
    }
  }

  line(a: V2, b: V2, style: StrokeStyle = {}): void {
    this.stroke([a, b], style);
  }

  /** Points around an ellipse, closed (first point repeated at the end). */
  static ellipse(center: V2, radius: V2, segments = 16): V2[] {
    const points: V2[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = f(f(TwoPi * i) / segments);
      points.push(add(center, v2(f(f(Math.cos(angle)) * radius.x), f(f(Math.sin(angle)) * radius.y))));
    }
    return points;
  }

  private drawPass(points: readonly V2[], thickness: number, color: readonly number[], jitter: number, overshoot: number, offset: V2): void {
    // 1. Build the wobbly path.
    const path: V2[] = [];
    let wobble = f(f(this.signed() * jitter) * f(0.5));
    for (let s = 0; s < points.length - 1; s++) {
      let a = add(points[s] ?? v2(0, 0), offset);
      let b = add(points[s + 1] ?? v2(0, 0), offset);
      const along = sub(b, a);
      const len = length(along);
      if (len < f(0.01)) continue;
      const dir = div(along, len);
      if (s === 0) a = sub(a, scale(scale(dir, overshoot), this.random.nextSingle()));
      if (s === points.length - 2) b = add(b, scale(scale(dir, overshoot), this.random.nextSingle()));

      const normal = v2(-dir.y, dir.x);
      const pieces = Math.max(1, Math.ceil(f(length(sub(b, a)) / PieceLength)));
      for (let i = path.length === 0 ? 0 : 1; i <= pieces; i++) {
        // Random walk: mostly keep the previous offset, add a little new noise.
        wobble = f(f(wobble * f(0.7)) + f(f(this.signed() * jitter) * f(0.6)));
        path.push(add(lerp(a, b, f(i / pieces)), scale(normal, wobble)));
      }
    }

    // 2. Draw each piece as a stretched, rotated stroke texture.
    const [r = 0, g = 0, b = 0, alpha = 0] = color;
    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i], to = path[i + 1];
      if (!from || !to) continue;
      const d = sub(to, from);
      const len = length(d);
      if (len < f(0.01)) continue;
      this.sink.piece(from.x, from.y, f(Math.atan2(d.y, d.x)), f(len + f(0.3)), thickness, r, g, b, alpha);
    }
  }

  /** A slightly varied dark grey, premultiplied by alpha: MonoGame's `new Color(g, g, g + 6) * amount`. */
  private graphite(darkness: number): number[] {
    const g = this.random.nextRange(45, 80);
    const amount = f(darkness * f(f(0.85) + f(f(0.15) * this.random.nextSingle())));
    const times = (c: number): number => Math.min(255, Math.max(0, Math.trunc(f(c * amount))));
    return [times(g), times(g), times(g + 6), times(255)];
  }

  private signed(): number {
    return f(f(this.random.nextSingle() * 2) - 1);
  }
}
