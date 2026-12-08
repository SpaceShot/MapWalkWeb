import { describe, expect, it } from "vitest";
import { DotNetRandom } from "../../src/core/DotNetRandom";
import { mipChain, paintAll, type Pixels } from "../../src/world/TexturePainters";
import expected from "../fixtures/textures.json";

/** The four textures must be the C# painters' pixels (tests/fixtures/textures.json, from tools/FixtureExporter). */
function decode(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function differences(actual: Pixels, wanted: Uint8Array): { pixels: number; worst: number } {
  let pixels = 0, worst = 0;
  for (let i = 0; i < wanted.length; i += 4) {
    let d = 0;
    for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs((actual[i + k] ?? 0) - (wanted[i + k] ?? 0)));
    if (d > 0) pixels++;
    worst = Math.max(worst, d);
  }
  return { pixels, worst };
}

describe("procedural textures match the C# ones", () => {
  const painted = paintAll(new DotNetRandom(1));
  it.each([
    ["StoneWall", painted.wall],
    ["Flagstones", painted.floor],
    ["Ceiling", painted.ceiling],
    ["WoodenDoor", painted.door],
  ] as const)("%s, pixel for pixel", (name, pixels) => {
    expect(differences(pixels, decode(expected[name]))).toEqual({ pixels: 0, worst: 0 });
  });

  it("builds a full mip chain down to 1x1", () => {
    expect(mipChain(painted.wall).map((l) => l.size)).toEqual([128, 64, 32, 16, 8, 4, 2, 1]);
  });
});
