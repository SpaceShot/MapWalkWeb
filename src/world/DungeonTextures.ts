import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { DotNetRandom } from "../core/DotNetRandom";
import { mipChain, paintAll, TextureSize, type Pixels } from "./TexturePainters";

/** The four surface textures of the 3D dungeon. C#: `DungeonTextures` + `ProceduralTextures.Create`. */
export interface DungeonTextures {
  readonly wall: DataTexture;
  readonly floor: DataTexture;
  readonly ceiling: DataTexture;
  readonly door: DataTexture;
}

export function createDungeonTextures(): DungeonTextures {
  const painted = paintAll(new DotNetRandom(1)); // fixed: the textures look the same in every dungeon
  return { wall: upload(painted.wall), floor: upload(painted.floor), ceiling: upload(painted.ceiling), door: upload(painted.door) };
}

/**
 * MonoGame: `new Texture2D(device, 128, 128, mipmap: true)` + `SetData` per level. three.js: a DataTexture whose
 * `mipmaps` list holds our own levels, so the GPU uses the C#-style box-filtered mipmaps rather than making its
 * own. Sampling is MonoGame's `SamplerState.LinearWrap`: smooth (trilinear) and repeating.
 */
function upload(pixels: Pixels): DataTexture {
  const texture = new DataTexture(pixels, TextureSize, TextureSize, RGBAFormat, UnsignedByteType);
  texture.mipmaps = mipChain(pixels).map((level) => ({ data: level.data, width: level.size, height: level.size }));
  texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.colorSpace = NoColorSpace; // numbers in = numbers out, like MonoGame
  texture.flipY = false; // row 0 is the top of the picture, at v = 0, as in MonoGame
  texture.needsUpdate = true;
  return texture;
}
