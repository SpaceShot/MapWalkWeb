import { BufferAttribute, BufferGeometry, DataTexture, NearestFilter, NoColorSpace, RGBAFormat, Texture, ClampToEdgeWrapping } from "three";
import type { AnimationClip } from "../core/models/AnimationClip";
import { loadGlb } from "../core/models/GltfLoader";
import type { ModelData, ModelImage, ModelPart } from "../core/models/ModelData";
import type { Mat4 } from "../core/models/XnaMath";

/**
 * A loaded model ready for the GPU: one BufferGeometry (vertex and index buffers) and its textures, made from the
 * plain arrays in ModelData. Shared by every character that uses this model; what differs per character (where it
 * stands, which frame of which clip) lives elsewhere. C#: `CharacterModel.cs`.
 *
 * MonoGame: a VertexBuffer of SkinnedVertex structs (52 bytes each, described by a VertexDeclaration) + IndexBuffer.
 * three.js: one BufferAttribute per field; the attribute names are what the shader's `attribute` lines ask for.
 */
export class CharacterModel {
  readonly geometry = new BufferGeometry();

  /** Multiply file units by this to get cells. */
  readonly scale: number;

  /** Added to Y (in file units) so the lowest point of the rest pose is at y = 0. */
  readonly feetOffset: number;

  // Looked up once, here: searching by name is too slow to do for every character in every frame.
  readonly walk: AnimationClip | undefined;
  readonly idle: AnimationClip | undefined;

  /** Scratch space for posing one character, reused for each one (so posing makes less garbage). */
  readonly nodeMatrices: Mat4[];

  constructor(readonly data: ModelData, private readonly textures: Texture[], heightInCells: number) {
    const g = this.geometry;
    g.setAttribute("position", new BufferAttribute(data.positions, 3));
    g.setAttribute("normal", new BufferAttribute(data.normals, 3));
    g.setAttribute("uv", new BufferAttribute(data.uvs, 2));
    g.setAttribute("joints", new BufferAttribute(data.joints, 4)); // bytes, read by the shader as 0.0, 1.0, ... (C#: Byte4 BlendIndices)
    g.setAttribute("weights", new BufferAttribute(data.weights, 4));
    // 16-bit indices when they fit (half the memory), like the C# version.
    g.setIndex(new BufferAttribute(data.vertexCount <= 65535 ? Uint16Array.from(data.indices) : data.indices, 1));
    data.parts.forEach((part, i) => { g.addGroup(part.startIndex, part.indexCount, i); }); // part i draws with material i

    // Model files are in meters; the dungeon is in cells. Scale so the model stands this tall, and move it so its
    // feet are on the floor (y = 0).
    const bounds = data.restBounds();
    const height = bounds.max.y - bounds.min.y;
    this.scale = height > 0 ? heightInCells / height : 1;
    this.feetOffset = -bounds.min.y;
    this.walk = data.findClip("walk");
    this.idle = data.findClip("idle");
    this.nodeMatrices = data.skeleton.makeWorldScratch();
  }

  /** Fetches a .glb (and any picture files it points at) and makes the GPU objects. */
  static async load(url: string, heightInCells: number): Promise<CharacterModel> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Couldn't load ${url} (${response.status})`);
    const name = url.slice(url.lastIndexOf("/") + 1).replace(/\.glb$/i, "");
    const data = loadGlb(name, await response.arrayBuffer());
    const base = new URL(url, location.href);
    const textures = await Promise.all(data.images.map((image) => loadTexture(image, base)));
    return new CharacterModel(data, textures, heightInCells);
  }

  textureFor(part: ModelPart): Texture {
    return this.textures[part.image] ?? white;
  }
}

/** Untextured parts use plain white (SkinnedEffect always samples a texture). */
const white = pointClamp(new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat));

async function loadTexture(image: ModelImage, base: URL): Promise<Texture> {
  const blob = "uri" in image
    ? await (await fetch(new URL(image.uri, base))).blob()
    : new Blob([new Uint8Array(image.bytes)], { type: image.mimeType });
  // Decode without colour conversion or premultiplying: numbers in = numbers out, as in MonoGame.
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  return pointClamp(new Texture(bitmap));
}

/**
 * MonoGame's SamplerState.PointClamp: no smoothing, no mipmaps. Kenney's texture is a palette of flat colour swatches,
 * and smoothing would bleed neighbouring swatches into each other.
 */
function pointClamp<T extends Texture>(texture: T): T {
  texture.magFilter = texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.colorSpace = NoColorSpace;
  texture.flipY = false; // glTF's v = 0 is the top row, as in MonoGame
  texture.needsUpdate = true;
  return texture;
}
