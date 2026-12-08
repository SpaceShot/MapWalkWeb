import { describe, expect, it } from "vitest";
import { DotNetRandom } from "../../src/core/DotNetRandom";
import { HudSettings } from "../../src/ui/HudSettings";
import { arrow, paperScrap, tornEdge } from "../../src/ui/HudTextures";
import hashes from "../fixtures/hud-textures.txt?raw";
import edges from "../fixtures/torn-edges-200.json";

async function sha256(bytes: Uint8ClampedArray): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const expected = new Map(hashes.trim().split("\n").map((line) => line.split(" ") as [string, string]));

describe("the minimap's pictures match the C# ones", () => {
  it("torn edges, number for number", () => {
    const random = new DotNetRandom(7);
    const mine = [0, 1, 2, 3].map(() => [...tornEdge(random, 200)]);
    expect(mine).toEqual(edges.map((edge) => edge.map(Number)));
  });
  it("the arrow", async () => { expect(await sha256(arrow().rgba)).toBe(expected.get("arrow")); });
  it("the scrap's mask and rim", async () => {
    const { mask, rim } = paperScrap(200);
    expect(await sha256(mask.rgba)).toBe(expected.get("mask200"));
    expect(await sha256(rim.rgba)).toBe(expected.get("rim200"));
  });
});

describe("HudSettings", () => {
  it("Shift+Tab goes round the corners and back", () => {
    const hud = new HudSettings();
    const seen = [hud.minimapCorner];
    for (let i = 0; i < 4; i++) { hud.nextMinimapCorner(); seen.push(hud.minimapCorner); }
    expect(seen).toEqual(["BottomRight", "TopRight", "TopLeft", "BottomLeft", "BottomRight"]);
  });
});
