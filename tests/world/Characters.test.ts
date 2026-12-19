import { Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import goblinFile from "../../public/models/goblin/character-goblin.glb?inline";
import knightFile from "../../public/models/kenney-mini/character-knight.glb?inline";
import zombieFile from "../../public/models/kenney-mini/character-zombie.glb?inline";
import { DoorSet } from "../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../src/core/dungeon/DungeonGenerator";
import { loadGlb } from "../../src/core/models/GltfLoader";
import { StepSeconds } from "../../src/core/replays/Replay";
import { createCrowd } from "../../src/core/world/Crowd";
import { Player } from "../../src/core/world/Player";
import type { Wanderer } from "../../src/core/world/Wanderer";
import { createBasicEffectUniforms } from "../../src/world/BasicEffectMaterial";
import { CharacterModel } from "../../src/world/CharacterModel";
import { Characters } from "../../src/world/Characters";

/* The characters in the scene. Web only: in C# the models are there before the first frame. */
function crowd(seed: number, count: number): Wanderer[] {
  const grid = new DungeonGenerator(seed).generate(), doors = new DoorSet(grid);
  return createCrowd(grid, doors, Player.startInFirstRoom(grid, doors), count);
}
const model = async (file: string, height: number): Promise<CharacterModel> =>
  new CharacterModel(loadGlb("model", await (await fetch(file)).arrayBuffer()), [], height);
const allModels = async (): Promise<Record<"knight" | "zombie" | "goblin", CharacterModel>> =>
  ({ knight: await model(knightFile, 0.5), zombie: await model(zombieFile, 0.5), goblin: await model(goblinFile, 0.42) });
const places = (bodies: readonly Wanderer[]): number[][] => bodies.map((b) => [b.position.x, b.position.z, b.yaw]);
const meshes = (scene: Scene): Mesh[] => scene.children.filter((c): c is Mesh => c instanceof Mesh && c.visible);

describe("characters", () => {
  it("walk the same way however long their models take to load", async () => {
    const late = crowd(42, 5), expected = crowd(42, 5), scene = new Scene();
    let arrive: (models: Awaited<ReturnType<typeof allModels>>) => void = () => undefined;
    const characters = new Characters(scene, createBasicEffectUniforms(), new Promise((resolve) => { arrive = resolve; }));
    characters.show(late);
    for (let frame = 0; frame < 1800; frame++) {
      if (frame === 900) {
        expect(meshes(scene)).toEqual([]); // fifteen seconds in: walking, and nothing to see yet
        arrive(await allModels());
        await characters.ready;
      }
      for (const body of late) body.update(StepSeconds);
      characters.animate(StepSeconds);
      for (const body of expected) body.update(StepSeconds);
    }
    expect(places(late)).toEqual(places(expected));
    expect(meshes(scene).map((m) => [m.position.x, m.position.z])).toEqual(expected.map((b) => [b.position.x, b.position.z]));
  });

  it("a new dungeon reuses the meshes, and an empty one hides them", async () => {
    const scene = new Scene();
    const characters = new Characters(scene, createBasicEffectUniforms(), allModels());
    await characters.ready;
    characters.show(crowd(1, 5));
    const first = meshes(scene);
    characters.show(crowd(2, 5));
    expect(meshes(scene)).toEqual(first);
    characters.show([]);
    expect([first.length, meshes(scene).length, scene.children.length]).toEqual([5, 0, 5]);
  });

  it("the first is the knight, then goblins and zombies in turn", async () => {
    const scene = new Scene(), models = await allModels();
    const characters = new Characters(scene, createBasicEffectUniforms(), Promise.resolve(models));
    await characters.ready;
    characters.show(crowd(42, 5));
    const names = new Map(Object.entries(models).map(([name, { geometry }]) => [geometry as unknown, name]));
    expect(meshes(scene).map((m) => names.get(m.geometry))).toEqual(["knight", "goblin", "zombie", "goblin", "zombie"]);
  });
});
