import { add, clamp, distance, f, scale, sub, v2, type V2 } from "./Float32";
import { PencilPen } from "./PencilPen";
import { drawText, measureWidth } from "./StrokeFont";

/**
 * The classic D&D map symbols, each drawn inside one grid cell. C#: `MapSymbols.cs`.
 * `cell` is the cell size in pixels; every method takes the cell's top-left pixel.
 */
export class MapSymbols {
  constructor(private readonly pen: PencilPen, private readonly cell: number) {}

  private at(topLeft: V2, u: number, v: number): V2 {
    return add(topLeft, scale(v2(u, v), this.cell));
  }

  /** A small rectangle spanning the passage, wall to wall. */
  door(topLeft: V2, passageRunsEastWest: boolean): void {
    // Long side across the passage, short side along it.
    const [halfAlong, halfAcross] = [0.17, 0.5];
    const [hx, hy] = passageRunsEastWest ? [halfAlong, halfAcross] : [halfAcross, halfAlong];
    const c = this.at(topLeft, 0.5, 0.5);
    const h = scale(v2(hx, hy), this.cell);
    const corner = (sx: number, sy: number): V2 => add(c, v2(sx * h.x, sy * h.y));
    this.pen.stroke([corner(-1, -1), corner(1, -1), add(c, h), corner(-1, 1), corner(-1, -1)], { thickness: 1.6, darkness: 0.9, jitter: 0.5 });
  }

  /** An "S" written over a wall line (the line itself runs unbroken through the secret door). */
  secretDoor(center: V2): void {
    this.letterAt("S", center, 0.62);
  }

  /** Steps: parallel lines between two rails, plus a small U or D next to them. */
  stairs(topLeft: V2, down: boolean): void {
    const Steps = 5;
    const rail = { thickness: 1.4, darkness: 0.8, jitter: 0.4 };
    this.pen.line(this.at(topLeft, 0.12, 0.1), this.at(topLeft, 0.12, 0.9), rail);
    this.pen.line(this.at(topLeft, 0.88, 0.1), this.at(topLeft, 0.88, 0.9), rail);
    for (let i = 0; i < Steps; i++) {
      const v = f(f(0.15) + f(f(f(0.7) * i) / (Steps - 1)));
      this.pen.line(this.at(topLeft, 0.12, v), this.at(topLeft, 0.88, v), { thickness: 1.2, darkness: 0.75, jitter: 0.4, doublePass: false });
    }
    drawText(this.pen, down ? "D" : "U", this.at(topLeft, 1.12, 0.1), f(this.cell * f(0.45)), 1.3);
  }

  trap(topLeft: V2): void {
    this.letterAt("T", this.at(topLeft, 0.5, 0.5), 0.6);
  }

  /** A circle with an X in it. */
  pit(topLeft: V2): void {
    const c = this.at(topLeft, 0.5, 0.5);
    const r = f(this.cell * f(0.34));
    this.pen.stroke(PencilPen.ellipse(c, v2(r, r), 14), { thickness: 1.6, darkness: 0.9, jitter: 0.5 });
    const d = f(r * f(0.7));
    const cross = { thickness: 1.3, darkness: 0.8, jitter: 0.3, doublePass: false };
    this.pen.line(add(c, v2(-d, -d)), add(c, v2(d, d)), cross);
    this.pen.line(add(c, v2(d, -d)), add(c, v2(-d, d)), cross);
  }

  /** Shading for solid rock next to the rooms: short parallel diagonal strokes, leaning one way or the other. */
  hatch(topLeft: V2): void {
    const random = this.pen.random;
    const slashForward = random.nextMax(2) === 0;
    const Inset = f(0.06);
    const jiggle = (): V2 => {
      const x = f(random.nextSingle() - 0.5), y = f(random.nextSingle() - 0.5); // C# evaluates X, then Y
      return scale(v2(x, y), f(0.07));
    };
    for (let k = f(0.2); k < 2; k = f(k + f(0.27))) {
      const kk = f(k + f(f(random.nextSingle() - 0.5) * f(0.1)));
      // The line u + v = kk, clipped to the unit square.
      let [a, b] = kk <= 1 ? [v2(kk, 0), v2(0, kk)] : [v2(1, f(kk - 1)), v2(f(kk - 1), 1)];
      a = clamp(a, Inset, f(1 - Inset));
      b = clamp(b, Inset, f(1 - Inset));
      // Nudge each end on its own so strokes aren't perfectly parallel.
      a = add(a, jiggle());
      b = add(b, jiggle());
      if (distance(a, b) < f(0.12)) continue;
      if (!slashForward) [a, b] = [v2(f(1 - a.x), a.y), v2(f(1 - b.x), b.y)]; // mirror to "\"
      this.pen.line(add(topLeft, scale(a, this.cell)), add(topLeft, scale(b, this.cell)), { thickness: 1.4, darkness: 0.55, jitter: 0.4, doublePass: false });
    }
  }

  private letterAt(text: string, center: V2, size: number): void {
    const h = f(this.cell * f(size));
    const origin = sub(center, scale(v2(measureWidth(text, h), h), 0.5));
    drawText(this.pen, text, origin, h, 1.6);
  }
}
