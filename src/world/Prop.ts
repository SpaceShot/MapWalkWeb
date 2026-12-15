import { Group, Mesh, NoColorSpace, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import type { Vector3Like } from "../core/Facing";
import { createBasicEffectMaterial, type BasicEffectUniforms } from "./BasicEffectMaterial";
import { measureProp, scaleToWidth } from "./PropFit";

/**
 * One imported model standing on the dungeon floor. C#: `PropRenderer.cs`. A loaded glTF is a small tree, like a
 * MonoGame Model:
 * ```
 *   MonoGame                                    three.js (from GLTFLoader)
 *   Model                                       Group ("scene")
 *    +- Bones: transforms, parent to child       +- Object3D, each with its own transform and children
 *    +- Meshes -> MeshParts                           +- Mesh: one geometry + one material
 *        +- Effects: a BasicEffect per part               +- material: MeshStandardMaterial
 * ```
 * Different tools export different sizes and put the origin anywhere, so instead of trusting the file we measure the
 * model once and fit it: a given width, standing on the floor, with its feet centred on its spot.
 *
 * C# multiplies three matrices per mesh per frame (bone * fit * placement). Here the tree does it: the model sits in
 * a group that fits it, inside a group that places it, and three.js multiplies them when it draws.
 */
export class Prop {
  /** Add this to the scene. Its position and rotation are the placement. */
  readonly object = new Group();
  readonly scale: number;

  /**
   * @param size how wide the prop should be, in cells (its longer side on the floor), or another Prop to copy the size
   *   of: an open chest's raised lid makes its box bigger, so fitting that box to the same width would shrink the
   *   chest as it opens. The position always comes from its own feet, because the two files disagree on the origin.
   */
  constructor(model: Object3D, size: number | Prop, lighting: BasicEffectUniforms) {
    const measure = measureProp(readVertices(model));
    this.scale = typeof size === "number" ? scaleToWidth(measure, size) : size.scale;

    const fit = new Group();
    const feet = measure.centreOfFeet;
    fit.scale.setScalar(this.scale);
    fit.position.set(-feet.x * this.scale, -feet.y * this.scale, -feet.z * this.scale); // three scales first, then moves
    fit.add(model);
    this.object.add(fit);

    for (const mesh of meshesOf(model)) mesh.material = lit(mesh.material as MeshStandardMaterial, lighting);
  }

  /** Puts the prop on the floor at `spot`, turned `yaw` radians. */
  place(spot: Vector3Like, yaw: number): void {
    this.object.position.set(spot.x, spot.y, spot.z);
    this.object.rotation.y = yaw;
  }
}

/**
 * The loader makes three's physically based materials. We keep only their colour and picture and put those in our
 * BasicEffect, with the dungeon's own light and fog, or the prop would look pasted in.
 */
function lit(material: MeshStandardMaterial, lighting: BasicEffectUniforms): ReturnType<typeof createBasicEffectMaterial> {
  const { map, color } = material;
  if (map) map.colorSpace = NoColorSpace; // the loader marks pictures as sRGB, and the GPU would convert them: numbers in = numbers out
  material.dispose();
  return createBasicEffectMaterial(map, lighting, color);
}

function meshesOf(model: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  model.traverse((object) => { if (object instanceof Mesh) meshes.push(object as Mesh); });
  return meshes;
}

/** Every vertex in model space: each mesh's own numbers, moved by its place in the tree. */
export function readVertices(model: Object3D): number[] {
  model.updateMatrixWorld(true); // C#: CopyAbsoluteBoneTransformsTo
  const vertices: number[] = [], v = new Vector3();
  for (const mesh of meshesOf(model)) {
    const position = mesh.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      vertices.push(v.x, v.y, v.z);
    }
  }
  return vertices;
}
