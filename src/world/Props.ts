import { Group, type Object3D, type Scene } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { ChestSet } from "../core/dungeon/ChestSet";
import type { GridPoint } from "../core/dungeon/GridPoint";
import { PropKind, type Prop } from "../core/dungeon/Prop";
import { itemCentre, itemYaw } from "../core/dungeon/PropLayout";
import { Tuning } from "../core/world/Tuning";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";
import { PropRenderer } from "./PropRenderer";

interface Models {
  /** By kind, then by variant: more barrels later means more models in the barrel row, and nothing else changes. */
  readonly furniture: Readonly<Record<PropKind, readonly PropRenderer[]>>;
  readonly openChest: PropRenderer;
}

/** A chest is in the scene twice, open and closed, and only one of the two is visible. */
interface ChestPair {
  readonly cell: GridPoint;
  readonly closed: Object3D;
  readonly open: Object3D;
}

/**
 * All the dungeon's furniture. In C# this is part of `Game1` (`LoadContent` and `DrawWorld`).
 *
 * Web difference: files arrive over the network, so loading takes a while and `ready` says when it's done. Until then
 * the dungeon is playable: you bump into furniture you can't see yet, because the rules don't wait for pictures.
 */
export class Props {
  /** Resolves when the models are in the scene; rejects if a file couldn't be loaded. */
  readonly ready: Promise<void>;
  private readonly group = new Group();
  private models: Models | undefined;
  private furniture: readonly Prop[] = [];
  private chests: ChestSet | undefined;
  private chestPairs: ChestPair[] = [];

  constructor(scene: Scene, lighting: BasicEffectUniforms) {
    scene.add(this.group);
    this.ready = this.load(lighting);
  }

  private async load(lighting: BasicEffectUniforms): Promise<void> {
    const loader = new GLTFLoader();
    const model = async (name: string, size: number | PropRenderer): Promise<PropRenderer> =>
      new PropRenderer((await loader.loadAsync(`${import.meta.env.BASE_URL}models/props/${name}.glb`)).scene, size, lighting);
    const chest = async (): Promise<[PropRenderer, PropRenderer]> => {
      const closed = await model("Chest_Closed", Tuning.chestWidth);
      return [closed, await model("Chest_Open", closed)]; // the open one needs the closed one's size
    };
    const [[closedChest, openChest], crate, barrel, table, altar, statue] = await Promise.all([ // all at once
      chest(), model("Crate", Tuning.crateWidth), model("Barrel", Tuning.barrelWidth), model("Table", Tuning.tableLength),
      model("Altar", Tuning.altarWidth), model("Statue", Tuning.statueWidth),
    ]);
    this.models = {
      furniture: {
        [PropKind.Crate]: [crate], [PropKind.Barrel]: [barrel], [PropKind.Table]: [table],
        [PropKind.Altar]: [altar], [PropKind.Statue]: [statue], [PropKind.Chest]: [closedChest],
      },
      openChest,
    };
    this.arrange();
  }

  /** A new dungeon: stand its furniture in its cells. */
  place(furniture: readonly Prop[], chests: ChestSet): void {
    this.furniture = furniture;
    this.chests = chests;
    this.arrange();
  }

  private arrange(): void {
    const { models, group } = this;
    if (!models) return;
    group.clear(); // only copies: the vertices and pictures belong to the models, which stay
    this.chestPairs = [];
    for (const prop of this.furniture) {
      const variants = models.furniture[prop.kind];
      const model = variants[prop.variant % variants.length]; // a variant we have no model for yet draws as another
      if (!model) continue;
      for (let i = 0; i < prop.count; i++) {
        const spot = itemCentre(prop, i), yaw = itemYaw(prop, i);
        const item = model.stand(spot, yaw);
        group.add(item);
        if (prop.kind !== PropKind.Chest) continue;
        const open = models.openChest.stand(spot, yaw);
        group.add(open);
        this.chestPairs.push({ cell: prop.cell, closed: item, open });
      }
    }
    this.update();
  }

  /** Opening a chest is just showing the other model in the same spot. Nobody tells us it opened: we look every frame. */
  update(): void {
    for (const { cell, closed, open } of this.chestPairs) {
      const isOpen = this.chests?.isOpen(cell) ?? false;
      closed.visible = !isOpen;
      open.visible = isOpen;
    }
  }
}
