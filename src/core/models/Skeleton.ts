import { boneMatrix, type BoneTransform } from "./BoneTransform";
import { mat4, multiply, type Mat4 } from "./XnaMath";

/**
 * One node of the model's hierarchy. Only some nodes are skin joints (bones that move vertices); the others still
 * matter because a joint's parent can be a plain node (for example the model root). C#: `SkeletonNode`.
 * `parent` is the index of the parent node, or -1 for a root; `rest` is the pose when no animation touches it.
 */
export interface SkeletonNode {
  readonly name: string;
  readonly parent: number;
  readonly rest: BoneTransform;
}

/**
 * The node hierarchy plus the skin: which nodes are joints and their inverse bind matrices. C#: `Skeleton.cs`.
 *
 * How skinning works, in one paragraph: the mesh was modelled in a "bind pose" (here a T-pose). A joint's inverse
 * bind matrix takes a vertex from model space into that joint's own space (as the joint stood in the bind pose).
 * Multiplying by the joint's *current* world matrix takes it back out to where the joint is now. So
 * skin matrix = inverseBind * currentWorld, and in the bind pose that is the identity: nothing moves. Each vertex
 * blends up to four skin matrices by its weights.
 *
 *     model space --inverseBind--> joint space (as bound) --world now--> model space, moved with the joint
 */
export class Skeleton {
  private readonly product = mat4(); // reused by computeSkin

  constructor(readonly nodes: readonly SkeletonNode[], readonly joints: readonly number[], readonly inverseBindMatrices: readonly Mat4[]) {
    // A node's world matrix needs its parent's first, so parents must come before children.
    nodes.forEach((node, i) => {
      if (node.parent >= i) throw new Error(`Node ${i} (${node.name}) comes before its parent ${node.parent}.`);
    });
    if (joints.length !== inverseBindMatrices.length) throw new Error("Every joint needs one inverse bind matrix.");
  }

  /** A pose array with every node at rest. */
  restPose(): BoneTransform[] {
    return this.nodes.map((n) => n.rest);
  }

  /** Scratch space for `computeSkin`: one matrix per node (made once, so nothing is allocated per frame). */
  makeWorldScratch(): Mat4[] {
    return this.nodes.map(() => mat4());
  }

  /**
   * Turns a local pose (each node relative to its parent) into skin matrices, one per joint, written one after
   * another into `skin` (16 numbers each), ready for the shader.
   */
  computeSkin(pose: readonly BoneTransform[], world: Mat4[], skin: Float32Array | Float64Array): void {
    this.nodes.forEach((node, i) => {
      const local = boneMatrix(pose[i] ?? node.rest, world[i] ?? mat4());
      const parent = node.parent < 0 ? undefined : world[node.parent];
      if (parent) multiply(local, parent, local); // child first, then the parent's placement
    });
    const { product } = this;
    this.joints.forEach((node, j) => {
      multiply(this.inverseBindMatrices[j] ?? product, world[node] ?? product, product);
      skin.set(product, j * 16);
    });
  }
}
