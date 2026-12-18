import { add, clamp, distance, f, scale, sub, v2, type V2 } from "./Float32";
import { PencilPen, type StrokeStyle } from "./PencilPen";
import { drawText, measureWidth } from "./StrokeFont";

const QuarterTurn = f(Math.PI / 2); // MathHelper.PiOver2, a float
/** A thin line between two boards. */
const board: StrokeStyle = { thickness: 1.0, darkness: 0.6, jitter: 0.2, doublePass: false };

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

  // ---- Furniture: one symbol per mark (MapMarks.ts), filling its cell, always seen from above ----

  /** "Barrels are stored here": three round lids huddled together. One circle alone could be a well. */
  barrels(topLeft: V2): void {
    this.barrelLid(this.at(topLeft, 0.28, 0.31));
    this.barrelLid(this.at(topLeft, 0.72, 0.33));
    this.barrelLid(this.at(topLeft, 0.49, 0.71));
  }

  private barrelLid(center: V2): void {
    const r = f(this.cell * f(0.21));
    this.pen.stroke(PencilPen.ellipse(center, v2(r, r), 12), { thickness: 1.5, darkness: 0.9, jitter: 0.3 });
    for (const side of [-0.33, 0.33]) // the gaps between the lid's boards
      this.pen.line(add(center, scale(v2(side, -0.75), r)), add(center, scale(v2(side, 0.75), r)), board);
  }

  /** "Crates are stored here": a boarded square lid, lying askew over the corner of another. */
  crates(topLeft: V2): void {
    // The lower crate: only the part that sticks out, as a pencil can't be covered up afterwards.
    const lower = [[0.40, 0.34], [0.40, 0.08], [0.93, 0.08], [0.93, 0.61], [0.70, 0.61]] as const;
    this.pen.stroke(lower.map(([u, v]) => this.at(topLeft, u, v)), { thickness: 1.5, darkness: 0.85, jitter: 0.3 });
    this.pen.line(this.at(topLeft, 0.40, 0.21), this.at(topLeft, 0.93, 0.21), board);

    // The upper crate, turned a little.
    const half = f(0.29), turn = f(0.14);
    const c = this.at(topLeft, 0.38, 0.63);
    this.box(c, half, half, turn, { thickness: 1.6, darkness: 0.9, jitter: 0.3 });
    for (const v of [f(-half / 3), f(half / 3)]) this.pen.line(this.corner(c, -half, v, turn), this.corner(c, half, v, turn), board);
  }

  /**
   * A table from above, the way it stands: a long top of two boards, with a strip across each end. The old keys write a
   * T in it, but a bare T is already our trap.
   */
  table(topLeft: V2, longSideEastWest: boolean): void {
    const short = f(0.25), strip = f(0.31), turn = longSideEastWest ? 0 : QuarterTurn;
    const c = this.at(topLeft, 0.5, 0.5);
    this.box(c, f(0.44), short, turn, { thickness: 1.6, darkness: 0.9, jitter: 0.3 });
    for (const u of [-strip, strip])
      this.pen.line(this.corner(c, u, -short, turn), this.corner(c, u, short, turn), { thickness: 1.1, darkness: 0.7, jitter: 0.2, doublePass: false });
    this.pen.line(this.corner(c, -strip, 0, turn), this.corner(c, strip, 0, turn), board);
  }

  /** An altar: a wide block with two dots, its candles seen from above. */
  altar(topLeft: V2, longSideEastWest: boolean): void {
    const turn = longSideEastWest ? 0 : QuarterTurn;
    const c = this.at(topLeft, 0.5, 0.5);
    this.box(c, f(0.46), f(0.3), turn, { thickness: 1.7, darkness: 0.9, jitter: 0.3 });
    for (const u of [f(-0.2), f(0.2)])
      for (const size of [0.05, 0.02]) { // scribbled in: a ring and its middle
        const r = f(f(size) * this.cell);
        this.pen.stroke(PencilPen.ellipse(this.corner(c, u, 0, turn), v2(r, r), 8), { thickness: 2, darkness: 0.9, jitter: 0.1, doublePass: false });
      }
  }

  /** A chest: a box with a C in it, as in the old keys. */
  chest(topLeft: V2): void {
    const box = [[0.12, 0.22], [0.88, 0.22], [0.88, 0.78], [0.12, 0.78], [0.12, 0.22]] as const;
    const letterC = [[0.62, 0.40], [0.54, 0.34], [0.44, 0.36], [0.39, 0.5], [0.44, 0.64], [0.54, 0.66], [0.62, 0.60]] as const;
    this.pen.stroke(box.map(([u, v]) => this.at(topLeft, u, v)), { thickness: 1.6, darkness: 0.9, jitter: 0.3 });
    this.pen.stroke(letterC.map(([u, v]) => this.at(topLeft, u, v)), { thickness: 1.4, darkness: 0.85, jitter: 0.2 }); // the stroke font has no C
  }

  /** A statue: a filled star in a circle (the figure on its round base). */
  statue(topLeft: V2): void {
    const c = this.at(topLeft, 0.5, 0.5);
    const base = f(f(0.42) * this.cell);
    this.pen.stroke(PencilPen.ellipse(c, v2(base, base), 16), { thickness: 1.6, darkness: 0.9, jitter: 0.3 });
    for (const size of [1, 0.75, 0.5, 0.25]) { // smaller and smaller outlines fill it in
      const star = Array.from({ length: 11 }, (_, i) => {
        const angle = f(f(f(Math.PI) * i) / 5);
        const radius = f(f((i % 2 === 0 ? f(0.31) : f(0.13)) * size) * this.cell);
        return add(c, scale(v2(Math.sin(angle), -Math.cos(angle)), radius));
      });
      this.pen.stroke(star, { thickness: 1.5, darkness: 0.85, jitter: 0.15, doublePass: false });
    }
  }

  /** A closed box around `center` (half sizes in cells), turned by `turn` radians. */
  private box(center: V2, halfLong: number, halfShort: number, turn: number, style: StrokeStyle): void {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
    this.pen.stroke(corners.map(([u, v]) => this.corner(center, u * halfLong, v * halfShort, turn)), style);
  }

  /** A corner of a box (half sizes in cells) turned by `turn` radians, in pixels. */
  private corner(center: V2, u: number, v: number, turn: number): V2 {
    const sin = f(Math.sin(turn)), cos = f(Math.cos(turn));
    return add(center, scale(v2(f(f(u * cos) + f(v * sin)), f(f(-u * sin) + f(v * cos))), this.cell));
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
