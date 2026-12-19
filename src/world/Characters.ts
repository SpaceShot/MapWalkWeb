import { Mesh, type Scene } from "three";
import { Animator } from "../core/models/Animator";
import type { Wanderer } from "../core/world/Wanderer";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { CharacterModel } from "./CharacterModel";
import { createSkinnedEffectMaterial } from "./SkinnedEffectMaterial";

/**
 * The models and how tall each one is, in cells. The player's eye is at 0.55, so the knight and the zombies come up to about
 * chin height. The goblin's walk clip is made for exactly this height and the wanderers' speed: change either and its feet
 * slide. C#: `Characters.ModelFiles`.
 */
const modelFiles = {
  knight: ["kenney-mini/character-knight.glb", 0.5],
  zombie: ["kenney-mini/character-zombie.glb", 0.5],
  goblin: ["goblin/character-goblin.glb", 0.42],
} as const;

type Models = Readonly<Record<keyof typeof modelFiles, CharacterModel>>;

/** What you see of one character. `bones` goes to its materials: where each bone is now. */
interface Picture {
  readonly model: CharacterModel;
  readonly mesh: Mesh;
  readonly bones: Float32Array;
  animator: Animator;
}

/**
 * Draws the dungeon's wandering characters: a knight, goblins and zombies. Pairs each wanderer with a model, and each frame plays
 * its animation (Animator) and moves its mesh. C#: `Characters.cs`. The wanderers belong to `GameWorld`, which moves them.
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

  /** Gives each wanderer of a new dungeon a body: the first is the knight, then goblins and zombies in turn. */
  show(bodies: readonly Wanderer[]): void {
    this.bodies = bodies;
    this.arrange();
  }

  /** One picture for every body, each starting its animation afresh. */
  private arrange(): void {
    const { models, pictures, bodies } = this;
    if (!models) return;
    while (pictures.length < bodies.length) pictures.push(this.draw(models[modelOf(pictures.length)]));
    pictures.forEach((picture, i) => {
      picture.mesh.visible = i < bodies.length;
      picture.animator = new Animator(picture.model.data.skeleton);
    });
    this.animate(0); // the first frame of "idle", not the T-pose the models are stored in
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

  /** Moves the animations on (walking legs for whoever walks, "idle" for whoever stands) and puts each mesh where its body is. C#: `Animate`, and `CharacterRenderer.Draw`. */
  animate(seconds: number): void {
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

/** Which model character `i` gets: the knight, then a goblin, a zombie, a goblin... */
function modelOf(i: number): keyof Models {
  return i === 0 ? "knight" : i % 2 === 1 ? "goblin" : "zombie";
}

async function loadModels(): Promise<Models> {
  const load = ([file, heightInCells]: readonly [string, number]): Promise<CharacterModel> =>
    CharacterModel.load(`${import.meta.env.BASE_URL}models/${file}`, heightInCells);
  const [knight, zombie, goblin] = await Promise.all([load(modelFiles.knight), load(modelFiles.zombie), load(modelFiles.goblin)]);
  return { knight, zombie, goblin };
}
