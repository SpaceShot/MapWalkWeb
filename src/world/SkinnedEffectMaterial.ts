import { Color, ShaderMaterial, type Texture } from "three";
import type { BasicEffectUniforms } from "./BasicEffectMaterial";

/**
 * MonoGame's SkinnedEffect, as a three.js ShaderMaterial. C#: `CharacterRenderer` sets up a SkinnedEffect with
 * WeightsPerVertex = 4 and per-pixel lighting. It is BasicEffect (texture, ambient, one directional light, fog: see
 * BasicEffectMaterial) plus one thing in the vertex shader: each vertex is moved by a weighted blend of up to four
 * bone matrices.
 *
 *     skin     = bones[j.x] * w.x + bones[j.y] * w.y + bones[j.z] * w.z + bones[j.w] * w.w
 *     position = skin * position          (then the model's World matrix, View, Projection as usual)
 *     normal   = skin * normal            (turned with the bones, so the light falls right on a raised arm)
 *
 * The CPU works out the bone matrices each frame (Skeleton.computeSkin, MonoGame's SetBoneTransforms); they arrive
 * here as one uniform array. The same numbers MonoGame uses work unchanged: WebGL reads each matrix column by column,
 * which is exactly the transpose that turns MonoGame's "v * M" into WebGL's "M * v" (see XnaMath.ts).
 *
 * The light and fog uniforms are the dungeon's own objects (shared), so characters stand in the same torchlight.
 * three.js does have skinning built in (SkinnedMesh + its own materials); writing these few lines ourselves keeps
 * the MonoGame look and the C# maths, the same reason the walls use BasicEffectMaterial.
 */
const vertexShader = /* glsl */ `
  attribute vec4 joints;
  attribute vec4 weights;
  uniform mat4 bones[JOINT_COUNT];
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    mat4 skin = bones[int(joints.x)] * weights.x + bones[int(joints.y)] * weights.y
              + bones[int(joints.z)] * weights.z + bones[int(joints.w)] * weights.w;
    vUv = uv;
    // World-space normal. The model's World matrix scales evenly (meters to cells), so normalizing later is enough.
    vNormal = mat3(modelMatrix) * (mat3(skin) * normal);
    vec4 viewPosition = modelViewMatrix * (skin * vec4(position, 1.0));
    vDepth = -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 diffuseColor;
  uniform vec3 ambient;
  uniform vec3 lightColor;
  uniform vec3 lightDirection;
  uniform vec3 fogColor;
  uniform float fogStart;
  uniform float fogEnd;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    vec4 texel = texture2D(map, vUv);
    float facing = max(0.0, dot(normalize(vNormal), -lightDirection));
    // BasicEffect / SkinnedEffect: DiffuseColor tints both the ambient and the directional light.
    vec3 colour = texel.rgb * diffuseColor * (ambient + lightColor * facing);
    float fog = clamp((vDepth - fogStart) / (fogEnd - fogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(colour, fogColor, fog), 1.0);
  }
`;

/**
 * One material per model part per character: the bone matrices (`bones`, 16 numbers per joint) belong to one
 * character, so characters can't share it. three.js compiles the shader once and reuses it for all of them.
 */
export function createSkinnedEffectMaterial(texture: Texture, diffuse: readonly number[], bones: Float32Array, jointCount: number,
  shared: BasicEffectUniforms): ShaderMaterial {
  return new ShaderMaterial({
    defines: { JOINT_COUNT: jointCount },
    uniforms: {
      ...shared,
      map: { value: texture },
      diffuseColor: { value: new Color(diffuse[0] ?? 1, diffuse[1] ?? 1, diffuse[2] ?? 1) },
      bones: { value: bones },
    },
    vertexShader,
    fragmentShader,
  });
}
