import { describe, expect, it } from "vitest";
import { parseStartOptions } from "../../src/game/StartOptions";
import { loadSettings, saveSettings } from "../../src/ui/SavedSettings";

describe("start options from the URL (C#: the command line)", () => {
  it("nothing given: a random seed, the normal start", () => {
    expect(parseStartOptions("")).toEqual({ seed: undefined, spawnAt: undefined, overhead: false, showMap: false, openDoors: false, openChests: false,
      record: false, replay: undefined, soakSeconds: 0, shot: false, npcs: 5, invertMouseY: undefined });
  });
  it("the golden-image views' flags", () => {
    const o = parseStartOptions("?seed=42&spawnat=38.5,8.5,270&opendoors&openchests&overhead&map&shot");
    expect(o).toEqual({ seed: 42, spawnAt: { x: 38.5, z: 8.5, facingDegrees: 270 }, overhead: true, showMap: true, openDoors: true, openChests: true,
      record: false, replay: undefined, soakSeconds: 0, shot: true, npcs: 0, invertMouseY: undefined });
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

describe("recording, replaying and soaking", () => {
  it("a replay is a plain file name, never a path or another site", () => {
    const names = ["seed42-chest", "seed42-chest.replay", "../secret", "https://example.com/x", "a/b", ""];
    expect(names.map((n) => parseStartOptions(`?replay=${encodeURIComponent(n)}`).replay)).toEqual(["seed42-chest", "seed42-chest", undefined, undefined, undefined, undefined]);
  });
  it("soak takes whole seconds; anything else is normal play", () => {
    expect(["60", "0", "-5", "1.5", "abc", ""].map((n) => parseStartOptions(`?soak=${n}`).soakSeconds)).toEqual([60, 0, 0, 0, 0, 0]);
  });
  it("record is a flag", () => {
    expect(parseStartOptions("?record").record).toBe(true);
  });
});

describe("npcs (C#: --npcs)", () => {
  const npcs = (query: string): number => parseStartOptions(query).npcs;
  it("five unless you ask; none below zero, at most fifty; junk means five", () => {
    expect(["", "?npcs=3", "?npcs=0", "?npcs=-2", "?npcs=5000", "?npcs=lots"].map(npcs)).toEqual([5, 3, 0, 0, 50, 5]);
  });
  it("never while recording or replaying; in a still picture only when asked", () => {
    expect(["?record&npcs=3", "?replay=seed42-chest&npcs=3", "?shot", "?shot&npcs=1"].map(npcs)).toEqual([0, 0, 0, 1]);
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
