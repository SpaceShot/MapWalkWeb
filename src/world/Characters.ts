import { Mesh, type Scene, type ShaderMaterial } from "three";
import type { DoorSet } from "../core/dungeon/DoorSet";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import type { GridPoint } from "../core/dungeon/GridPoint";
import { Animator } from "../core/models/Animator";
import type { Mat4 } from "../core/models/XnaMath";
import { populateCrowd, type CrowdMember } from "../core/world/Crowd";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { CharacterModel } from "./CharacterModel";
import { createSkinnedEffectMaterial } from "./SkinnedEffectMaterial";

/** The player's eye is at 0.55, so these come up to about chin height. C#: `Characters.HeightInCells`. */
export const HeightInCells = 0.5;

const modelFiles = ["kenney-mini/character-knight.glb", "kenney-mini/character-zombie.glb"];

interface Character {
  readonly member: CrowdMember;
  readonly animator: Animator;
  readonly model: CharacterModel;
  readonly mesh: Mesh;
  readonly bones: Float32Array;
  readonly materials: ShaderMaterial[];
}

/**
 * Prototype: the dungeon's wandering characters. C#: `Characters.cs` (branch proto/models). Loads the models once,
 * makes a new crowd for each dungeon, and each frame steps their game state (Wanderer), their animation (Animator)
 * and poses their meshes in the dungeon's scene.
 *
 * Web difference: files arrive over the network, so loading is asynchronous (`ready`). Until the models are in,
 * there is simply no crowd; the dungeon is playable straight away.
 */
export class Characters {
  readonly ready: Promise<void>;
  private models: CharacterModel[] = [];
  private crowd: Character[] = [];
  private pending: (() => void) | undefined;

  constructor(private readonly scene: Scene, private readonly lighting: BasicEffectUniforms) {
    const folder = `${import.meta.env.BASE_URL}models/`;
    this.ready = Promise.all(modelFiles.map((file) => CharacterModel.load(folder + file, HeightInCells))).then((models) => {
      this.models = models;
      this.pending?.(); // a dungeon was made before the models arrived: populate it now
      this.pending = undefined;
    });
  }

  get count(): number {
    return this.crowd.length;
  }

  /** A new crowd for a new dungeon. Seeded from the dungeon, so the same seed starts the same way. */
  populate(grid: DungeonGrid, doors: DoorSet, count: number, nearPlayer: GridPoint): void {
    this.clear();
    if (this.models.length === 0) {
      this.pending = () => { this.populate(grid, doors, count, nearPlayer); };
      return;
    }
    for (const member of populateCrowd(grid, doors, count, nearPlayer, this.models.length)) {
      const model = this.models[member.modelIndex] as CharacterModel;
      const { skeleton } = model.data;
      const bones = new Float32Array(skeleton.joints.length * 16);
      const materials = model.data.parts.map((part) =>
        createSkinnedEffectMaterial(model.textureFor(part), part.baseColor, bones, skeleton.joints.length, this.lighting));
      const mesh = new Mesh(model.geometry, materials);
      mesh.frustumCulled = false; // the geometry's box is the T-pose in file units; posed and scaled, it would be wrong
      this.scene.add(mesh);
      this.crowd.push({ member, animator: new Animator(skeleton), model, mesh, bones, materials });
    }
  }

  /** Steps every character's game state and animation, and poses its mesh. C#: `Update` + the per-character part of `Draw`. */
  update(seconds: number): void {
    for (const { member: { body }, animator, model, mesh, bones } of this.crowd) {
      body.update(seconds);
      const clip = body.walking ? model.data.findClip("walk") : model.data.findClip("idle");
      if (clip) animator.play(clip);
      animator.update(seconds);
      model.data.skeleton.computeSkin(animator.pose, this.scratch(model), bones);

      // The model's World matrix (C#): feet onto the floor, meters to cells, turn, then move to its spot. As a
      // three.js transform: the feet offset only moves up and down, so it becomes part of the position (scaled).
      // glTF models face +Z; turning by pi - yaw points them along the compass bearing `yaw`.
      mesh.position.set(body.position.x, model.feetOffset * model.scale, body.position.z);
      mesh.rotation.y = Math.PI - body.yaw;
      mesh.scale.setScalar(model.scale);
    }
  }

  private readonly scratches = new Map<CharacterModel, Mat4[]>();

  /** World-matrix scratch space per model, made once (no garbage per frame). */
  private scratch(model: CharacterModel): Mat4[] {
    let scratch = this.scratches.get(model);
    if (!scratch) this.scratches.set(model, scratch = model.data.skeleton.makeWorldScratch());
    return scratch;
  }

  private clear(): void {
    for (const { mesh, materials } of this.crowd) {
      this.scene.remove(mesh);
      for (const material of materials) material.dispose();
    }
    this.crowd = [];
    this.pending = undefined;
  }
}
