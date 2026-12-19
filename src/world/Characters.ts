import { Mesh, type Scene } from "three";
import { StancePlayer } from "../core/models/StancePlayer";
import type { Wanderer } from "../core/world/Wanderer";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { CharacterModel } from "./CharacterModel";
import { createSkinnedEffectMaterial } from "./SkinnedEffectMaterial";

/**
 * The models and how tall each one is, in cells. The player's eye is at 0.55, so the knight and the zombies come up to about
 * chin height. Each goblin's walk clip is made for exactly this height and the wanderers' speed: change either and its feet
 * slide. (They differ because the height includes the hat: the goblins themselves are about the same size.)
 * C#: `Characters.ModelFiles`.
 */
const modelFiles: readonly (readonly [file: string, heightInCells: number])[] = [
  ["kenney-mini/character-knight.glb", 0.5],
  ["kenney-mini/character-zombie.glb", 0.5],
  ["goblin/character-goblin.glb", 0.42], // the rogue
  ["goblin/character-goblin-fighter.glb", 0.4635],
  ["goblin/character-goblin-mage.glb", 0.4358],
  ["goblin/character-goblin-archer.glb", 0.4904], // has a bow and a sling, and swaps them when he pauses
];

/** Who comes after the knight, as places in `modelFiles`: the goblin squad, then two zombies. Then round again. C#: `Cast`. */
const cast = [2, 3, 4, 5, 1, 1];

/** What you see of one character. `bones` goes to its materials: where each bone is now. */
interface Picture {
  readonly model: CharacterModel;
  readonly mesh: Mesh;
  readonly bones: Float32Array;
  animation: StancePlayer;
}

/**
 * Draws the dungeon's wandering characters: a knight, goblins and zombies. Pairs each wanderer with a model, and each frame plays
 * its animation (StancePlayer) and moves its mesh. C#: `Characters.cs`. The wanderers belong to `GameWorld`, which moves them.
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
  private models: readonly CharacterModel[] | undefined;
  private bodies: readonly Wanderer[] = [];
  private readonly pictures: Picture[] = []; // picture i shows body i; kept from dungeon to dungeon, spare ones hidden

  constructor(private readonly scene: Scene, private readonly lighting: BasicEffectUniforms, loading: Promise<readonly CharacterModel[]> = loadModels()) {
    this.ready = loading.then((models) => {
      this.models = models;
      this.arrange();
    });
  }

  /** Gives each wanderer of a new dungeon a body: the first is the knight, then everyone in `cast`. */
  show(bodies: readonly Wanderer[]): void {
    this.bodies = bodies;
    this.arrange();
  }

  /** One picture for every body, each starting its animation afresh. */
  private arrange(): void {
    const { models, pictures, bodies } = this;
    if (!models) return;
    while (pictures.length < bodies.length) pictures.push(this.draw(models[modelOf(pictures.length)] as CharacterModel));
    pictures.forEach((picture, i) => {
      picture.mesh.visible = i < bodies.length;
      picture.animation = new StancePlayer(picture.model.data.skeleton, picture.model.stances);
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
    return { model, mesh, bones, animation: new StancePlayer(skeleton, model.stances) };
  }

  /** Moves the animations on (walking legs for whoever walks, "idle" or a change of weapon for whoever stands) and puts each mesh where its body is. C#: `Animate`, and `CharacterRenderer.Draw`. */
  animate(seconds: number): void {
    this.pictures.forEach(({ model, mesh, bones, animation }, i) => {
      const body = this.bodies[i];
      if (!body) return;
      animation.update(body.walking, body.standsFor, seconds);
      model.data.skeleton.computeSkin(animation.pose, model.nodeMatrices, bones);

      // C#'s World matrix: feet onto the floor, meters to cells, turn, then move to its spot. glTF models face +Z;
      // turning by pi - yaw points them along the compass bearing `yaw`.
      mesh.position.set(body.position.x, model.feetOffset * model.scale, body.position.z);
      mesh.rotation.y = Math.PI - body.yaw;
      mesh.scale.setScalar(model.scale);
    });
  }
}

/** Which model character `i` gets, as a place in `modelFiles`. */
function modelOf(i: number): number {
  return i === 0 ? 0 : cast[(i - 1) % cast.length] ?? 0;
}

function loadModels(): Promise<CharacterModel[]> {
  return Promise.all(modelFiles.map(([file, height]) => CharacterModel.load(`${import.meta.env.BASE_URL}models/${file}`, height)));
}
