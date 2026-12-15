import type { Scene } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { ChestSet } from "../core/dungeon/ChestSet";
import type { GridPoint } from "../core/dungeon/GridPoint";
import { Tuning } from "../core/world/Tuning";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { Prop } from "./Prop";

interface Models { readonly closedChest: Prop; readonly openChest: Prop; readonly crate: Prop }

/**
 * The first room's chest and crate. In C# this is a few lines of `Game1` (`LoadContent` and `DrawWorld`).
 *
 * Web difference: files arrive over the network, so loading takes a while and `ready` says when it's done. Until then
 * the dungeon is playable, just without its props. (`Content.Load` blocks until the file is read: fine for a disk.)
 */
export class Props {
  /** Resolves when the models are in the scene; rejects if a file couldn't be loaded. */
  readonly ready: Promise<void>;
  private models: Models | undefined;
  private chests: ChestSet | undefined;
  private crate: GridPoint | undefined;

  constructor(private readonly scene: Scene, lighting: BasicEffectUniforms) {
    this.ready = this.load(lighting);
  }

  private async load(lighting: BasicEffectUniforms): Promise<void> {
    const loader = new GLTFLoader();
    const model = async (name: string) => (await loader.loadAsync(`${import.meta.env.BASE_URL}models/props/${name}.glb`)).scene;
    const [closed, open, crate] = await Promise.all([model("Chest_Closed"), model("Chest_Open"), model("Crate")]); // all at once
    const closedChest = new Prop(closed, Tuning.chestWidth, lighting);
    this.models = { closedChest, openChest: new Prop(open, closedChest, lighting), crate: new Prop(crate, Tuning.crateWidth, lighting) };
    for (const prop of Object.values(this.models) as Prop[]) this.scene.add(prop.object);
    this.arrange();
  }

  /** A new dungeon: stand the props in their cells. */
  place(chests: ChestSet, crate: GridPoint | undefined): void {
    this.chests = chests;
    this.crate = crate;
    this.arrange();
  }

  private arrange(): void {
    const { models } = this;
    if (!models) return;
    const [chest] = this.chests?.chests ?? []; // one per dungeon for now
    if (chest) for (const prop of [models.closedChest, models.openChest]) prop.place(centreOf(chest), -Math.PI / 2); // its front faces west
    if (this.crate) models.crate.place(centreOf(this.crate), 0.4); // turned a little: someone put it down in a hurry
    models.crate.object.visible = this.crate !== undefined;
    this.update();
  }

  /** Opening a chest is just showing the other model in the same spot. Nobody tells us it opened: we look every frame. */
  update(): void {
    const { models, chests } = this;
    if (!models) return;
    const [chest] = chests?.chests ?? [];
    const open = chest !== undefined && (chests?.isOpen(chest) ?? false);
    models.closedChest.object.visible = chest !== undefined && !open;
    models.openChest.object.visible = open;
  }
}

/** The middle of a cell's floor. C#: `WorldUnits.CellCenter`. */
function centreOf(cell: GridPoint): { x: number; y: number; z: number } {
  return { x: cell.x + 0.5, y: 0, z: cell.y + 0.5 };
}
