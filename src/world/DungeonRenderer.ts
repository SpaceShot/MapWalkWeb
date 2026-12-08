import { Color, Mesh, Scene, type BufferGeometry, type ShaderMaterial } from "three";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { pointKey } from "../core/dungeon/GridPoint";
import type { GridPoint } from "../core/dungeon/GridPoint";
import { DoorLayout } from "../core/world/DoorLayout";
import { createBasicEffectMaterial, createBasicEffectUniforms } from "./BasicEffectMaterial";
import { buildDoorPanel, buildDungeonMeshes } from "./DungeonMeshBuilder";
import { createDungeonTextures } from "./DungeonTextures";

// Light and fog, from the C# DungeonRenderer. Colours are 0..1 numbers, used as they are (no colour management).
export const FogColor = new Color(6 / 255, 5 / 255, 4 / 255); // near-black: the torchlight fades into darkness
const Ambient = new Color(0.38, 0.34, 0.30);
const Diffuse = new Color(0.75, 0.62, 0.45); // warm, torch-like

/**
 * The 3D dungeon: a three.js Scene holding the dungeon's meshes and one Mesh per door. C#: `DungeonRenderer.cs`.
 *
 * MonoGame draws immediately: every frame, set the effect, DrawIndexedPrimitives, repeat for each mesh and door.
 * three.js is *retained*: we build the Scene once per dungeon, and each frame only change what moved
 * (door poses, light and fog uniforms); `renderer.render(scene, camera)` then draws all of it.
 */
export class DungeonRenderer {
  readonly scene = new Scene();
  /** The light and fog settings, shared with every material that should stand in the same light (walls, characters). */
  readonly lighting = createBasicEffectUniforms();
  private readonly materials: { wall: ShaderMaterial; floor: ShaderMaterial; ceiling: ShaderMaterial; door: ShaderMaterial };
  private readonly doorPanel: BufferGeometry;
  private dungeonObjects: Mesh[] = [];
  private doors: { layout: DoorLayout; mesh: Mesh }[] = [];

  constructor() {
    const textures = createDungeonTextures();
    const m = (t: typeof textures.wall): ShaderMaterial => createBasicEffectMaterial(t, this.lighting);
    this.materials = { wall: m(textures.wall), floor: m(textures.floor), ceiling: m(textures.ceiling), door: m(textures.door) };
    this.doorPanel = buildDoorPanel();
    // One light, from above and slightly to the side, so walls facing different ways get different brightness.
    this.lighting.lightDirection.value.set(-0.5, -0.8, -0.35).normalize();
    this.lighting.fogColor.value.copy(FogColor);
  }

  /** Rebuilds the geometry for a new dungeon. C#: `Load(grid, doors)`. */
  load(grid: DungeonGrid, doorCells: Iterable<GridPoint>): void {
    for (const object of [...this.dungeonObjects, ...this.doors.map((d) => d.mesh)]) {
      this.scene.remove(object);
      if (object.geometry !== this.doorPanel) object.geometry.dispose(); // GPU buffers: free them, like Dispose()
    }
    const meshes = buildDungeonMeshes(grid);
    this.dungeonObjects = [];
    const add = (geometry: BufferGeometry | undefined, material: ShaderMaterial): void => {
      if (!geometry) return;
      const mesh = new Mesh(geometry, material);
      this.dungeonObjects.push(mesh);
      this.scene.add(mesh);
    };
    add(meshes.stone, this.materials.wall);
    add(meshes.floor, this.materials.floor);
    add(meshes.ceiling, this.materials.ceiling);
    add(meshes.wood, this.materials.door);

    // The moving parts. Door panels: one shared geometry, one Mesh (and so one transform) per door.
    // Secret slabs: each has its own geometry, already in place; its Mesh only slides.
    this.doors = [];
    for (const cell of doorCells) {
      const layout = DoorLayout.for(grid, cell);
      const geometry = layout.secret ? meshes.secretSlabs.get(pointKey(cell)) : this.doorPanel;
      if (!geometry) continue;
      const mesh = new Mesh(geometry, layout.secret ? this.materials.wall : this.materials.door);
      this.doors.push({ layout, mesh });
      this.scene.add(mesh);
    }
  }

  /**
   * Sets this frame's light, fog and door poses. C#: the top half of `Draw(...)`.
   * @param openness how open each door looks, 0..1 (from the DoorAnimator)
   * @param brightness torch flicker, about 1.0: scales the lights and how far you can see
   */
  update(fogStart: number, fogEnd: number, openness: (cell: GridPoint) => number, brightness = 1): void {
    this.lighting.ambient.value.copy(Ambient).multiplyScalar(brightness);
    this.lighting.lightColor.value.copy(Diffuse).multiplyScalar(brightness);
    this.lighting.fogStart.value = fogStart;
    this.lighting.fogEnd.value = fogEnd * brightness; // a brighter flare reaches a little further
    for (const { layout, mesh } of this.doors) {
      const pose = layout.pose(openness(layout.cell));
      mesh.rotation.y = pose.rotationY;
      mesh.position.set(pose.position.x, pose.position.y, pose.position.z);
    }
  }
}
