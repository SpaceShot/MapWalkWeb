import { describe, expect, it } from "vitest";
import { DungeonGenerator } from "../../src/core/dungeon/DungeonGenerator";
import type { MapSink } from "../../src/map/MapSink";
import { drawPencilMap } from "../../src/map/PencilMap";
import map42 from "../fixtures/pencilmap-42.txt?raw";
import map7 from "../fixtures/pencilmap-7.txt?raw";

/**
 * The pencil map draws what the C# one draws: the same paper pixels and the same 16,000-odd stroke pieces, in the
 * same order, at the same places. The fixtures come from tools/MapRecorder, which runs the C# map code with a
 * SpriteBatch stand-in that writes each draw down.
 */
async function sha256(bytes: Uint8ClampedArray): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

class Recorder implements MapSink {
  readonly pieces: number[][] = [];
  piece(...values: number[]): void {
    this.pieces.push(values);
  }
}

describe.each([[42, map42], [7, map7]])("seed %i's pencil map matches the C# one", (seed, fixture) => {
  const lines = fixture.trim().split("\n");
  const expectedPaper = lines[0]?.split(" ")[1];
  const expected = lines.slice(2).map((line) => line.split(" ").map(Number));
  const recorder = new Recorder();
  const paper = drawPencilMap(new DungeonGenerator(seed).generate(), recorder);

  it("same paper, pixel for pixel", async () => {
    expect(await sha256(paper)).toBe(expectedPaper);
  });

  it("same number of stroke pieces", () => {
    expect(recorder.pieces.length).toBe(expected.length);
  });

  it("every piece in the same place, angle, size and colour", () => {
    // Positions may differ in the last float bit (sin, cos and atan2 aren't bit-identical between .NET and V8),
    // so compare to a thousandth of a pixel; colours exactly.
    let firstWrong = -1;
    for (let i = 0; i < expected.length && firstWrong < 0; i++) {
      const a = recorder.pieces[i] ?? [], e = expected[i] ?? [];
      const close = e.every((v, k) => (k < 5 ? Math.abs(v - (a[k] ?? NaN)) < 1e-3 : v === a[k]));
      if (!close) firstWrong = i;
    }
    expect(firstWrong < 0 ? "all match" : `piece ${firstWrong}: got ${recorder.pieces[firstWrong]?.join(" ")}, expected ${expected[firstWrong]?.join(" ")}`).toBe("all match");
  });
});
