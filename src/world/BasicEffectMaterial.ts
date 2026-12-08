import { Color, ShaderMaterial, Vector3, type Texture } from "three";

/**
 * MonoGame's BasicEffect, as a three.js ShaderMaterial: one texture, ambient light, one directional light (no
 * specular), and linear distance fog. MapWalk's look comes from exactly these few lines, so we write them out
 * instead of approximating them with three's MeshLambertMaterial (whose lights follow physically based rules
 * and different numbers).
 *
 * What BasicEffect computes, per pixel (PreferPerPixelLighting = true):
 * ```
 *   light  = ambient + diffuse * max(0, dot(normal, -lightDirection))     (DiffuseColor = white)
 *   colour = texture * light
 *   fog    = saturate((depth - fogStart) / (fogEnd - fogStart))           depth = distance in front of the camera
 *   result = lerp(colour, fogColor, fog)
 * ```
 * "depth" is along the view direction (view-space z), not the straight-line distance: that's how BasicEffect
 * fogs, so the darkness has straight edges as you turn.
 *
 * Shared settings (lights, fog) live in uniform objects that every material created from the same `uniforms`
 * points at, so the renderer changes them once per frame for all surfaces, like setting them on one effect.
 */
export interface BasicEffectUniforms {
  ambient: { value: Color };
  lightColor: { value: Color };
  lightDirection: { value: Vector3 };
  fogColor: { value: Color };
  fogStart: { value: number };
  fogEnd: { value: number };
}

export function createBasicEffectUniforms(): BasicEffectUniforms {
  return {
    ambient: { value: new Color(0, 0, 0) },
    lightColor: { value: new Color(1, 1, 1) },
    lightDirection: { value: new Vector3(0, -1, 0) },
    fogColor: { value: new Color(0, 0, 0) },
    fogStart: { value: 0 },
    fogEnd: { value: 1 },
  };
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    vUv = uv;
    // World-space normal. Our meshes are only rotated (around Y) and moved, never scaled, so mat3(modelMatrix) will do.
    vNormal = mat3(modelMatrix) * normal;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vDepth = -viewPosition.z; // three's camera looks down -Z: distance in front of the camera
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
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
    vec3 colour = texel.rgb * (ambient + lightColor * facing);
    float fog = clamp((vDepth - fogStart) / (fogEnd - fogStart), 0.0, 1.0);
    gl_FragColor = vec4(mix(colour, fogColor, fog), 1.0);
  }
`;

/** One material per texture, all sharing `shared` (the light and fog settings). */
export function createBasicEffectMaterial(texture: Texture, shared: BasicEffectUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, map: { value: texture } },
    vertexShader,
    fragmentShader,
  });
}
