import { describe, expect, it } from "vitest";
import { parseStartOptions } from "../../src/game/StartOptions";
import { loadSettings, saveSettings } from "../../src/ui/SavedSettings";

describe("start options from the URL (C#: the command line)", () => {
  it("nothing given: a random seed, the normal start", () => {
    expect(parseStartOptions("")).toEqual({ seed: undefined, spawnAt: undefined, overhead: false, showMap: false, openDoors: false, shot: false, npcs: 5, invertMouseY: undefined });
  });
  it("the golden-image views' flags", () => {
    const o = parseStartOptions("?seed=42&spawnat=38.5,8.5,270&opendoors&overhead&map&shot");
    expect(o).toEqual({ seed: 42, spawnAt: { x: 38.5, z: 8.5, facingDegrees: 270 }, overhead: true, showMap: true, openDoors: true, shot: true, npcs: 5, invertMouseY: undefined });
  });
  it("facing is optional", () => {
    expect(parseStartOptions("?spawnat=3,4").spawnAt).toEqual({ x: 3, z: 4, facingDegrees: 0 });
  });
  it("ignores what isn't a number", () => {
    expect(parseStartOptions("?seed=abc&spawnat=x,1").seed).toBeUndefined();
    expect(parseStartOptions("?seed=1.5").seed).toBeUndefined();
    expect(parseStartOptions("?seed=99999999999").seed).toBeUndefined();
    expect(parseStartOptions("?spawnat=x,1").spawnAt).toBeUndefined();
  });
});

describe("invert (web only: mouse Y for this visit)", () => {
  it("on, off, or not given", () => {
    const queries = ["", "?invert", "?invert=1", "?invert=on", "?invert=TRUE", "?invert=0", "?invert=off", "?invert=no", "?invert=maybe"];
    expect(queries.map((q) => parseStartOptions(q).invertMouseY)).toEqual([undefined, true, true, true, true, false, false, false, undefined]);
  });
});

describe("settings saved in localStorage", () => {
  function memory(): { store: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } {
    const store = new Map<string, string>();
    return { store, getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  }
  it("defaults when nothing is saved: mouse Y inverted, head bob on, minimap bottom right", () => {
    const { controls, hud } = loadSettings(memory());
    expect([controls.invertMouseY, controls.headBob, hud.minimapVisible, hud.minimapCorner]).toEqual([true, true, true, "BottomRight"]);
  });
  it("what is saved comes back", () => {
    const storage = memory();
    const { controls, hud } = loadSettings(storage);
    controls.invertMouseY = false;
    controls.headBob = false;
    hud.nextMinimapCorner();
    saveSettings(storage, controls, hud);
    const again = loadSettings(storage);
    expect([again.controls.invertMouseY, again.controls.headBob, again.hud.minimapCorner]).toEqual([false, false, "TopRight"]);
  });
  it("mouse Y chosen by the address isn't saved: the saved choice stays", () => {
    const storage = memory();
    const { controls, hud } = loadSettings(storage);
    controls.invertMouseY = false; // &invert=0
    saveSettings(storage, controls, hud, true);
    expect(loadSettings(storage).controls.invertMouseY).toBe(true);
  });
  it("junk in storage is ignored", () => {
    const storage = memory();
    storage.setItem("mapwalk.settings.v1", "{not json");
    expect(loadSettings(storage).controls.invertMouseY).toBe(true);
    storage.setItem("mapwalk.settings.v1", JSON.stringify({ invertMouseY: "no", minimapCorner: "Middle", mouseSensitivity: -1 }));
    const { controls, hud } = loadSettings(storage);
    expect([controls.invertMouseY, hud.minimapCorner, controls.mouseSensitivity]).toEqual([true, "BottomRight", 0.0025]);
  });
});

describe("npcs (C#: --npcs n, branch proto/models)", () => {
  it("defaults to 5, reads a count, 0 means none, more than 50 is capped, junk means the default", () => {
    expect(["", "?npcs=3", "?npcs=0", "?npcs=500", "?npcs=-2", "?npcs=lots"].map((q) => parseStartOptions(q).npcs)).toEqual([5, 3, 0, 50, 5, 5]);
  });
});
