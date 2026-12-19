import { describe, expect, it } from "vitest";
import { Animator } from "../../../src/core/models/Animator";
import { loadGlb } from "../../../src/core/models/GltfLoader";
import type { ModelData } from "../../../src/core/models/ModelData";
import knightFile from "../../../public/models/kenney-mini/character-knight.glb?inline";
import archerFile from "../../../public/models/goblin/character-goblin-archer.glb?inline";
import fighterFile from "../../../public/models/goblin/character-goblin-fighter.glb?inline";
import mageFile from "../../../public/models/goblin/character-goblin-mage.glb?inline";
import goblinFile from "../../../public/models/goblin/character-goblin.glb?inline";
import zombieFile from "../../../public/models/kenney-mini/character-zombie.glb?inline";
import goblin from "../../fixtures/goblin.json";
import kenney from "../../fixtures/models.json";

/**
 * The characters, loaded by our .glb reader, against what the C# loader (SharpGLTF) made of the same files
 * (tests/fixtures/models.json and goblin.json, written by tools/ModelFixtures). Plus the C# asset checks (CharacterAssetTests).
 */
function bytes(dataUrl: string): ArrayBuffer {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out.buffer;
}

const fixtures = [...kenney, ...goblin];
const models: Record<string, ModelData> = {
  "character-knight.glb": loadGlb("character-knight", bytes(knightFile)),
  "character-zombie.glb": loadGlb("character-zombie", bytes(zombieFile)),
  "character-goblin.glb": loadGlb("character-goblin", bytes(goblinFile)),
  "character-goblin-fighter.glb": loadGlb("character-goblin-fighter", bytes(fighterFile)),
  "character-goblin-mage.glb": loadGlb("character-goblin-mage", bytes(mageFile)),
  "character-goblin-archer.glb": loadGlb("character-goblin-archer", bytes(archerFile)),
};

const close = (actual: ArrayLike<number>, expected: ArrayLike<number>, digits = 4): void => {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) expect(actual[i]).toBeCloseTo(expected[i] ?? NaN, digits);
};
const xyz = (v: { x: number; y: number; z: number }): number[] => [v.x, v.y, v.z];

describe.each(fixtures)("$file, as the C# loader read it", (expected) => {
  const model = models[expected.file] as ModelData;

  it("has the same vertices, triangles and parts", () => {
    expect(model.name).toBe(expected.name);
    expect(model.vertexCount).toBe(expected.vertexCount);
    // Every triangle, corner by corner. glTF and three.js list a front face counter-clockwise; MonoGame wants it
    // clockwise, so the C# loader swaps the last two corners.
    const swapped = expected.indices.map((_, i, all) => all[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]);
    expect([...model.indices]).toEqual(swapped);
    const sum = (f: (i: number) => number): number => { let s = 0; for (let i = 0; i < model.vertexCount; i++) s += f(i); return s; };
    const p = model.positions, n = model.normals, uv = model.uvs, j = model.joints, w = model.weights;
    close([
      sum((i) => (p[i * 3] ?? 0) + (p[i * 3 + 1] ?? 0) + (p[i * 3 + 2] ?? 0)),
      sum((i) => (n[i * 3] ?? 0) + (n[i * 3 + 1] ?? 0) + (n[i * 3 + 2] ?? 0)),
      sum((i) => (uv[i * 2] ?? 0) + (uv[i * 2 + 1] ?? 0)),
      sum((i) => (j[i * 4] ?? 0) + (j[i * 4 + 1] ?? 0) * 2 + (j[i * 4 + 2] ?? 0) * 3 + (j[i * 4 + 3] ?? 0) * 4),
      sum((i) => (w[i * 4] ?? 0) + (w[i * 4 + 1] ?? 0) * 2 + (w[i * 4 + 2] ?? 0) * 3 + (w[i * 4 + 3] ?? 0) * 4),
    ], expected.vertexSums, 2);
    expected.firstVertices.forEach((v, i) => {
      close([...p.subarray(i * 3, i * 3 + 3), ...n.subarray(i * 3, i * 3 + 3), ...uv.subarray(i * 2, i * 2 + 2), ...j.subarray(i * 4, i * 4 + 4), ...w.subarray(i * 4, i * 4 + 4)], v, 6);
    });
    expect(model.parts.map((x) => [x.startIndex, x.indexCount, x.image, ...x.baseColor]))
      .toEqual(expected.parts.map((x) => [x.StartIndex, x.IndexCount, x.Image, ...x.color]));
    // Kenney's files name a picture next to them (the C# loader read the same one: 10,852 bytes); the goblins' are inside.
    expect(model.images.map((image) => "uri" in image ? image.uri : image.bytes.length))
      .toEqual(expected.file.includes("goblin") ? expected.images : ["Textures/colormap.png"]);
    if (!expected.file.includes("goblin")) expect(expected.images).toEqual([10852]);
  });

  it("has the same skeleton", () => {
    const { skeleton } = model;
    expect(skeleton.nodes.map((x) => [x.name, x.parent])).toEqual(expected.nodes.map((x) => [x.Name, x.Parent]));
    expected.nodes.forEach((x, i) => {
      const rest = skeleton.nodes[i]?.rest;
      if (!rest) throw new Error("missing node");
      close([...xyz(rest.translation), rest.rotation.x, rest.rotation.y, rest.rotation.z, rest.rotation.w, ...xyz(rest.scale)], [...x.t, ...x.r, ...x.s], 5);
    });
    expect(skeleton.joints).toEqual(expected.joints);
    expected.inverseBinds.forEach((m, i) => { close(skeleton.inverseBindMatrices[i] ?? [], m, 5); });
    const rest = model.restBounds();
    close([...xyz(rest.min), ...xyz(rest.max)], expected.restBounds.flat(), 5);
  });

  it("has the same clips, with the same mid-clip sizes", () => {
    expect([...model.clips.values()].map((c) => [c.name, c.tracks.length])).toEqual(expected.clips.map((c) => [c.Name, c.tracks]));
    for (const c of expected.clips) {
      const clip = model.findClip(c.Name);
      if (!clip) throw new Error(c.Name);
      expect(clip.duration).toBeCloseTo(c.Duration, 5);
      const pose = model.skeleton.restPose();
      clip.sample(clip.duration / 2, pose);
      const mid = model.bounds(pose);
      close([...xyz(mid.min), ...xyz(mid.max)], c.midBounds.flat(), 4);
    }
  });

  it("poses like the C# Animator: idle, the cross-fade into walk, and walking (skin matrices)", () => {
    const { skeleton } = model;
    const animator = new Animator(skeleton);
    const skin = new Float64Array(skeleton.joints.length * 16), world = skeleton.makeWorldScratch();
    const check = (label: string): void => {
      skeleton.computeSkin(animator.pose, world, skin);
      const fixture = expected.poses.find((p) => p.label === label);
      if (!fixture) throw new Error(label);
      close(skin, fixture.skin.flat(), 4);
    };
    const idle = model.findClip("idle"), walk = model.findClip("walk");
    if (!idle || !walk) throw new Error("clips");
    animator.play(idle);
    animator.update(0.3);
    check("idle 0.3");
    animator.play(walk);
    animator.update(0.1);
    check("walk 0.1 (fading)");
    animator.update(0.5);
    check("walk 0.6");
    for (let i = 0; i < 40; i++) animator.update(1 / 60);
    check("walk +40 frames");
  });
});

describe("every character fits the rules (C#: CharacterAssetTests)", () => {
  it.each(Object.entries(models))("%s", (_, model) => {
    expect(model.skeleton.joints.length).toBeGreaterThanOrEqual(1);
    expect(model.skeleton.joints.length).toBeLessThanOrEqual(72); // SkinnedEffect.MaxBones; our shader is sized to fit
    expect(model.findClip("walk")).toBeDefined();
    expect(model.findClip("idle")).toBeDefined();
    for (let i = 0; i < model.vertexCount; i++) {
      const w = model.weights.subarray(i * 4, i * 4 + 4);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
      for (const j of model.joints.subarray(i * 4, i * 4 + 4)) expect(j).toBeLessThan(model.skeleton.joints.length);
    }
    for (const part of model.parts) expect(part.image).toBeLessThan(model.images.length);
    if (!model.name.includes("goblin")) expect(model.parts).toHaveLength(2); // Kenney's body and head: the head has its own skin, and must not be dropped
    const rest = model.restBounds();
    expect(rest.max.y - rest.min.y).toBeGreaterThan(0.1); // meters: a person-sized thing, not cm or km
    expect(rest.max.y - rest.min.y).toBeLessThan(3);
  });
});
