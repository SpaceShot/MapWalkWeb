import { AnimationClip, type NodeTrack, type Track } from "./AnimationClip";
import { ModelData, type ModelImage, type ModelPart } from "./ModelData";
import { Skeleton, type SkeletonNode } from "./Skeleton";
import { decompose, identity, mat4, multiply, normalize, transformNormal, transformPoint, type Mat4, type Quat, type Vec3 } from "./XnaMath";

/**
 * Reads a glTF 2.0 binary file (.glb) and copies what we need into ModelData. C#: `GltfLoader.cs`, which lets the
 * SharpGLTF library parse the file. In the browser we parse it ourselves: a .glb is simple enough to read with a
 * DataView, and doing it here keeps the loader pure (bytes in, ModelData out), so Node tests can check it against
 * what the C# loader produced. (three.js has a GLTFLoader too; it builds three.js objects instead of plain data.)
 *
 * A .glb file:
 * ```
 *   "glTF" | version 2 | total length                  12-byte header
 *   length | "JSON" | { nodes, meshes, skins, ... }     chunk 0: the description
 *   length | "BIN\0" | raw bytes                        chunk 1: vertex data, keyframes, maybe images
 * ```
 * "Accessors" in the JSON say how to read the bytes: "970 VEC3 floats, starting at byte 0 of buffer view 0".
 * glTF is Y-up, right-handed and in meters, like MonoGame (apart from meters), so no axis flips are needed.
 */
export function loadGlb(name: string, file: ArrayBuffer): ModelData {
  const { json, bin } = splitGlb(file);
  const gltf = new GltfReader(json, bin);
  return gltf.read(name);
}

interface GltfJson {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: { name?: string; children?: number[]; mesh?: number; skin?: number; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[];
  skins?: { joints: number[]; inverseBindMatrices?: number }[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string; sparse?: unknown }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  materials?: { pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number } } }[];
  textures?: { source?: number }[];
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  animations?: { name?: string; channels: { sampler: number; target: { node?: number; path: string } }[]; samplers: { input: number; output: number; interpolation?: string }[] }[];
}

function splitGlb(file: ArrayBuffer): { json: GltfJson; bin: DataView } {
  const view = new DataView(file);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("Not a .glb file (no 'glTF' at the start).");
  if (view.getUint32(4, true) !== 2) throw new Error("Only glTF 2.0 is supported.");
  let json: GltfJson | undefined;
  let bin = new DataView(new ArrayBuffer(0));
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, start, length))) as GltfJson; // "JSON"
    else if (type === 0x004e4942) bin = new DataView(file, start, length); // "BIN\0"
    offset = start + length;
  }
  if (!json) throw new Error("The .glb file has no JSON chunk.");
  return { json, bin };
}

const componentSizes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const typeSizes: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

class GltfReader {
  constructor(private readonly gltf: GltfJson, private readonly bin: DataView) {}

  read(name: string): ModelData {
    const gltf = this.gltf;
    const scene = gltf.scenes?.[gltf.scene ?? 0];
    if (!scene) throw new Error(`${name} has no scene.`);
    const gltfNodes = gltf.nodes ?? [];

    // 1. Nodes, parents before children (a breadth-first walk from the scene's roots).
    const nodes: SkeletonNode[] = [];
    const indexOf = new Map<number, number>(); // glTF node index -> our node index
    const parentOf = new Map<number, number>(); // glTF node index -> glTF parent index
    const order: number[] = [];
    const queue: [number, number][] = (scene.nodes ?? []).map((n) => [n, -1]);
    for (let head = 0; head < queue.length; head++) {
      const [index, parent] = queue[head] as [number, number];
      const node = gltfNodes[index] ?? {};
      indexOf.set(index, nodes.length);
      order.push(index);
      nodes.push({ name: node.name ?? `node${index}`, parent, rest: restOf(node) });
      for (const child of node.children ?? []) {
        parentOf.set(child, index);
        queue.push([child, nodes.length - 1]);
      }
    }

    // 2. The skins, merged into one joint list. A file can have several skins: Kenney's characters give the body and
    //    the head one each, over the same seven joints. A joint here is a (node, inverse bind matrix) pair, so
    //    identical pairs are shared and everything else is kept. jointMap[skin][i] = our joint number for that skin's joint i.
    const skins = gltf.skins ?? [];
    if (skins.length === 0) throw new Error(`${name} has no skin (no skeleton), so it can't be animated as a character.`);
    const joints: number[] = [];
    const inverseBinds: Mat4[] = [];
    const jointMap: number[][] = skins.map((skin) => {
      const matrices = skin.inverseBindMatrices === undefined ? undefined : this.accessor(skin.inverseBindMatrices);
      return skin.joints.map((joint, j) => {
        const node = indexOf.get(joint) ?? 0;
        const ibm = matrices ? Float64Array.from(matrices.subarray(j * 16, j * 16 + 16)) : mat4();
        let existing = joints.findIndex((n, k) => n === node && sameMatrix(inverseBinds[k], ibm));
        if (existing < 0) {
          existing = joints.length;
          joints.push(node);
          inverseBinds.push(ibm);
        }
        return existing;
      });
    });
    const skeleton = new Skeleton(nodes, joints, inverseBinds);

    // 3. Meshes. Skinned meshes keep their vertices as they are (the joints place them). A mesh with no skin (a hat or
    //    sword hung on a bone) is baked into place and tied to its nearest joint ancestor with weight 1, so it moves
    //    rigidly with that bone.
    const restWorld = skeleton.makeWorldScratch();
    skeleton.computeSkin(skeleton.restPose(), restWorld, new Float64Array(joints.length * 16));
    const out = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], joints: [] as number[], weights: [] as number[] };
    const indices: number[] = [];
    const parts: ModelPart[] = [];
    const images: ModelImage[] = [];
    const imageIndex = new Map<number, number>();
    for (const index of order) {
      const node = gltfNodes[index] ?? {};
      if (node.mesh === undefined) continue;
      const map = node.skin === undefined ? undefined : jointMap[node.skin];
      const rigidJoint = map ? 0 : nearestJoint(index, joints, indexOf, parentOf);
      const bake = map ? identity(mat4()) : multiply(restWorld[indexOf.get(index) ?? 0] ?? mat4(), inverseBinds[rigidJoint] ?? mat4(), mat4());

      for (const primitive of gltf.meshes?.[node.mesh]?.primitives ?? []) {
        if ((primitive.mode ?? 4) !== 4) continue; // TRIANGLES only
        const first = out.positions.length / 3;
        const count = this.addVertices(primitive.attributes, map, rigidJoint, bake, out);
        const start = indices.length;
        if (primitive.indices === undefined) for (let i = 0; i < count; i++) indices.push(first + i);
        else for (const i of this.accessor(primitive.indices)) indices.push(first + i);
        const [image, color] = this.readMaterial(primitive.material, images, imageIndex);
        parts.push({ startIndex: start, indexCount: indices.length - start, image, baseColor: color });
      }
    }
    if (out.positions.length === 0) throw new Error(`${name} has no triangle meshes.`);

    // 4. Animation clips: keyframe tracks per node.
    const clips = new Map<string, AnimationClip>();
    (gltf.animations ?? []).forEach((animation, a) => {
      const tracks = new Map<number, NodeTrack>();
      for (const channel of animation.channels) {
        const n = channel.target.node === undefined ? undefined : indexOf.get(channel.target.node);
        const sampler = animation.samplers[channel.sampler];
        if (n === undefined || !sampler) continue;
        const track = tracks.get(n) ?? { node: n, translation: undefined, rotation: undefined, scale: undefined };
        const path = channel.target.path;
        if (path === "translation") tracks.set(n, { ...track, translation: this.vec3Track(sampler) });
        else if (path === "rotation") tracks.set(n, { ...track, rotation: this.rotationTrack(sampler) });
        else if (path === "scale") tracks.set(n, { ...track, scale: this.vec3Track(sampler) });
        else tracks.set(n, track); // morph target weights: not used
      }
      const clipName = animation.name ? animation.name : `clip${a}`;
      clips.set(clipName.toLowerCase(), new AnimationClip(clipName, [...tracks.values()]));
    });

    return new ModelData(name, Float32Array.from(out.positions), Float32Array.from(out.normals), Float32Array.from(out.uvs),
      Uint8Array.from(out.joints), Float32Array.from(out.weights), Uint32Array.from(indices), parts, images, skeleton, clips);
  }

  private addVertices(attributes: Record<string, number>, jointMap: number[] | undefined, rigidJoint: number, bake: Mat4,
    out: { positions: number[]; normals: number[]; uvs: number[]; joints: number[]; weights: number[] }): number {
    const at = (key: string): Float32Array | undefined => attributes[key] === undefined ? undefined : this.accessor(attributes[key]);
    const positions = at("POSITION");
    if (!positions) return 0;
    const normals = at("NORMAL"), uvs = at("TEXCOORD_0");
    const joints = jointMap ? at("JOINTS_0") : undefined, weights = jointMap ? at("WEIGHTS_0") : undefined;
    const f = Math.fround; // the C# loader keeps float vertices
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const v3 = (a: Float32Array, k: number): Vec3 => ({ x: a[k * 3] ?? 0, y: a[k * 3 + 1] ?? 0, z: a[k * 3 + 2] ?? 0 });
      const p = transformPoint(v3(positions, i), bake);
      const n = normals ? normalize(transformNormal(v3(normals, i), bake)) : { x: 0, y: 1, z: 0 };
      out.positions.push(p.x, p.y, p.z);
      out.normals.push(n.x, n.y, n.z);
      out.uvs.push(uvs?.[i * 2] ?? 0, uvs?.[i * 2 + 1] ?? 0); // glTF's UV origin is top-left, like MonoGame's
      if (jointMap && joints && weights) {
        for (let k = 0; k < 4; k++) out.joints.push(jointMap[joints[i * 4 + k] ?? 0] ?? 0); // the skin's joint numbers -> ours
        const w = [0, 1, 2, 3].map((k) => weights[i * 4 + k] ?? 0);
        const sum = f(f(f((w[0] ?? 0) + (w[1] ?? 0)) + (w[2] ?? 0)) + (w[3] ?? 0));
        if (sum > 0) out.weights.push(...w.map((x) => f(x / sum))); // weights must add up to 1
        else out.weights.push(1, 0, 0, 0);
      } else {
        out.joints.push(rigidJoint, 0, 0, 0);
        out.weights.push(1, 0, 0, 0);
      }
    }
    return count;
  }

  private readMaterial(material: number | undefined, images: ModelImage[], imageIndex: Map<number, number>): [number, readonly [number, number, number, number]] {
    const pbr = material === undefined ? undefined : this.gltf.materials?.[material]?.pbrMetallicRoughness;
    const c = pbr?.baseColorFactor ?? [1, 1, 1, 1];
    const color = [c[0] ?? 1, c[1] ?? 1, c[2] ?? 1, c[3] ?? 1] as const;
    const texture = pbr?.baseColorTexture === undefined ? undefined : this.gltf.textures?.[pbr.baseColorTexture.index];
    const source = texture?.source;
    const image = source === undefined ? undefined : this.gltf.images?.[source];
    if (source === undefined || !image) return [-1, color];
    let index = imageIndex.get(source);
    if (index === undefined) {
      index = images.length;
      if (image.uri !== undefined) images.push({ uri: image.uri });
      else images.push({ bytes: this.viewBytes(image.bufferView ?? 0), mimeType: image.mimeType ?? "image/png" });
      imageIndex.set(source, index);
    }
    return [index, color];
  }

  private vec3Track(sampler: { input: number; output: number; interpolation?: string }): Track<Vec3> {
    const [times, values] = this.keys(sampler, 3);
    return AnimationClip.vector3Track(times, values.map((v) => ({ x: v[0] ?? 0, y: v[1] ?? 0, z: v[2] ?? 0 })), sampler.interpolation === "STEP");
  }

  private rotationTrack(sampler: { input: number; output: number; interpolation?: string }): Track<Quat> {
    const [times, values] = this.keys(sampler, 4);
    return AnimationClip.rotationTrack(times, values.map((v) => ({ x: v[0] ?? 0, y: v[1] ?? 0, z: v[2] ?? 0, w: v[3] ?? 1 })), sampler.interpolation === "STEP");
  }

  /** Key times and values. CUBICSPLINE stores in-tangent, value, out-tangent per key: keep the values, drop the tangents. */
  private keys(sampler: { input: number; output: number; interpolation?: string }, size: number): [Float32Array, Float32Array[]] {
    const times = this.accessor(sampler.input), output = this.accessor(sampler.output);
    const cubic = sampler.interpolation === "CUBICSPLINE";
    const values: Float32Array[] = [];
    for (let k = 0; k < times.length; k++) {
      const start = cubic ? (k * 3 + 1) * size : k * size;
      values.push(output.subarray(start, start + size));
    }
    return [times, values];
  }

  /** Reads an accessor as floats (normalized integers become 0..1 or -1..1, as glTF says). */
  private accessor(index: number): Float32Array {
    const accessor = this.gltf.accessors?.[index];
    if (!accessor) throw new Error(`Accessor ${index} is missing.`);
    if (accessor.sparse) throw new Error("Sparse accessors are not supported.");
    const components = typeSizes[accessor.type] ?? 1, size = componentSizes[accessor.componentType] ?? 4;
    const out = new Float32Array(accessor.count * components);
    if (accessor.bufferView === undefined) return out; // all zeros, by the glTF rules
    const view = this.gltf.bufferViews?.[accessor.bufferView];
    if (!view) throw new Error(`Buffer view ${accessor.bufferView} is missing.`);
    const stride = view.byteStride ?? components * size;
    const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const d = this.bin, n = accessor.normalized === true;
    for (let i = 0; i < accessor.count; i++)
      for (let c = 0; c < components; c++) {
        const at = base + i * stride + c * size;
        let value: number;
        switch (accessor.componentType) {
          case 5126: value = d.getFloat32(at, true); break;
          case 5125: value = d.getUint32(at, true); break;
          case 5123: value = d.getUint16(at, true); if (n) value /= 65535; break;
          case 5122: value = d.getInt16(at, true); if (n) value = Math.max(value / 32767, -1); break;
          case 5121: value = d.getUint8(at); if (n) value /= 255; break;
          default: value = d.getInt8(at); if (n) value = Math.max(value / 127, -1); break;
        }
        out[i * components + c] = value;
      }
    return out;
  }

  private viewBytes(bufferView: number): Uint8Array {
    const view = this.gltf.bufferViews?.[bufferView];
    if (!view) throw new Error(`Buffer view ${bufferView} is missing.`);
    return new Uint8Array(this.bin.buffer, this.bin.byteOffset + (view.byteOffset ?? 0), view.byteLength).slice();
  }
}

function restOf(node: { translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }): SkeletonNode["rest"] {
  if (node.matrix) {
    const { t, r, s } = decompose(node.matrix);
    return { translation: t, rotation: r, scale: s };
  }
  const t = node.translation ?? [0, 0, 0], r = node.rotation ?? [0, 0, 0, 1], s = node.scale ?? [1, 1, 1];
  return {
    translation: { x: t[0] ?? 0, y: t[1] ?? 0, z: t[2] ?? 0 },
    rotation: { x: r[0] ?? 0, y: r[1] ?? 0, z: r[2] ?? 0, w: r[3] ?? 1 },
    scale: { x: s[0] ?? 1, y: s[1] ?? 1, z: s[2] ?? 1 },
  };
}

/** The closest ancestor (or the node itself) that is a joint, as a joint number; 0 if none. */
function nearestJoint(index: number, joints: number[], indexOf: Map<number, number>, parentOf: Map<number, number>): number {
  for (let n: number | undefined = index; n !== undefined; n = parentOf.get(n)) {
    const j = joints.indexOf(indexOf.get(n) ?? -1);
    if (j >= 0) return j;
  }
  return 0;
}

function sameMatrix(a: Mat4 | undefined, b: Mat4): boolean {
  return a !== undefined && a.every((x, i) => Math.fround(x) === Math.fround(b[i] ?? NaN));
}

