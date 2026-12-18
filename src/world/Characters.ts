import { Mesh, type Scene } from "three";
import { Animator } from "../core/models/Animator";
import type { Wanderer } from "../core/world/Wanderer";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { CharacterModel } from "./CharacterModel";
import { createSkinnedEffectMaterial } from "./SkinnedEffectMaterial";

/** The player's eye is at 0.55, so these come up to about chin height. C#: `Characters.HeightInCells`. */
const HeightInCells = 0.5;

interface Models { readonly knight: CharacterModel; readonly zombie: CharacterModel }

/** What you see of one character. `bones` goes to its materials: where each bone is now. */
interface Picture {
  readonly model: CharacterModel;
  readonly mesh: Mesh;
  readonly bones: Float32Array;
  animator: Animator;
}

/**
 * The dungeon's wandering characters: a knight, and zombies. Each frame steps their game state (Wanderer), then their
 * animation (Animator), and moves their meshes. C#: `Characters.cs`; who starts where is in `core/world/Crowd.ts`.
 *
 * Web difference: the models arrive over the network. The characters don't wait for them. They walk and open doors from
 * the first frame, seen or not, so a slow connection can't change where anyone goes.
 * ```
 *   bodies     o---------walking---------------------->    from the first frame
 *   pictures              (models loaded) o----------->    join in, wherever the bodies are by then
 * ```
 */
export class Characters {
  /** Resolves when the models are in the scene; rejects if a file couldn't be loaded. */
  readonly ready: Promise<void>;
  private models: Models | undefined;
  private bodies: readonly Wanderer[] = [];
  private readonly pictures: Picture[] = []; // picture i shows body i; kept from dungeon to dungeon, spare ones hidden

  constructor(private readonly scene: Scene, private readonly lighting: BasicEffectUniforms, loading: Promise<Models> = loadModels()) {
    this.ready = loading.then((models) => {
      this.models = models;
      this.arrange();
    });
  }

  /** A new dungeon's crowd: the knight first, then zombies. */
  populate(bodies: readonly Wanderer[]): void {
    this.bodies = bodies;
    this.arrange();
  }

  update(seconds: number): void {
    for (const body of this.bodies) body.update(seconds);
    this.pose(seconds);
  }

  /** One picture for every body, each starting its animation afresh. */
  private arrange(): void {
    const { models, pictures, bodies } = this;
    if (!models) return;
    while (pictures.length < bodies.length) pictures.push(this.draw(pictures.length === 0 ? models.knight : models.zombie));
    pictures.forEach((picture, i) => {
      picture.mesh.visible = i < bodies.length;
      picture.animator = new Animator(picture.model.data.skeleton);
    });
    this.pose(0); // the first frame of "idle", not the T-pose the models are stored in
  }

  private draw(model: CharacterModel): Picture {
    const { skeleton, parts } = model.data;
    const bones = new Float32Array(skeleton.joints.length * 16);
    const materials = parts.map((part) =>
      createSkinnedEffectMaterial(model.textureFor(part), part.baseColor, bones, skeleton.joints.length, this.lighting));
    const mesh = new Mesh(model.geometry, materials);
    mesh.frustumCulled = false; // three would test the box of the T-pose in the file, not where the bones put the vertices
    this.scene.add(mesh);
    return { model, mesh, bones, animator: new Animator(skeleton) };
  }

  /** Steps the animations and puts each mesh where its body is. C#: the rest of `Update`, and `CharacterRenderer.Draw`. */
  private pose(seconds: number): void {
    this.pictures.forEach(({ model, mesh, bones, animator }, i) => {
      const body = this.bodies[i];
      if (!body) return;
      const clip = body.walking ? model.walk : model.idle;
      if (clip) animator.play(clip);
      animator.update(seconds);
      model.data.skeleton.computeSkin(animator.pose, model.nodeMatrices, bones);

      // C#'s World matrix: feet onto the floor, meters to cells, turn, then move to its spot. glTF models face +Z;
      // turning by pi - yaw points them along the compass bearing `yaw`.
      mesh.position.set(body.position.x, model.feetOffset * model.scale, body.position.z);
      mesh.rotation.y = Math.PI - body.yaw;
      mesh.scale.setScalar(model.scale);
    });
  }
}

async function loadModels(): Promise<Models> {
  const load = (name: string): Promise<CharacterModel> =>
    CharacterModel.load(`${import.meta.env.BASE_URL}models/kenney-mini/character-${name}.glb`, HeightInCells);
  const [knight, zombie] = await Promise.all([load("knight"), load("zombie")]);
  return { knight, zombie };
}
