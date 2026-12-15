import { Color } from "three";
import { createBasicEffectUniforms, type BasicEffectUniforms } from "./BasicEffectMaterial";

/*
 * The dungeon's light and fog, in one place, so everything drawn in 3D is lit the same way: the walls (DungeonRenderer)
 * and imported models (Prop). C#: `DungeonLighting.cs`. Colours are 0..1 numbers, used as they are (no colour
 * management).
 */
export const FogColor = new Color(6 / 255, 5 / 255, 4 / 255); // near-black: the torchlight fades into darkness
const Ambient = new Color(0.38, 0.34, 0.30);
const Diffuse = new Color(0.75, 0.62, 0.45); // warm, torch-like

/**
 * The settings that never change. C# calls `Setup(effect)` on every effect, the walls' and each model part's. Here all
 * materials share these uniform objects, so there is one set of numbers for the whole scene.
 */
export function createDungeonLighting(): BasicEffectUniforms {
  const lighting = createBasicEffectUniforms();
  // One light, from above and slightly to the side, so surfaces facing different ways get different brightness.
  lighting.lightDirection.value.set(-0.5, -0.8, -0.35).normalize();
  lighting.fogColor.value.copy(FogColor);
  return lighting;
}

/** The settings that change every frame. `brightness`: torch flicker, about 1.0; scales the light and how far you see. */
export function updateDungeonLighting(lighting: BasicEffectUniforms, fogStart: number, fogEnd: number, brightness: number): void {
  lighting.ambient.value.copy(Ambient).multiplyScalar(brightness);
  lighting.lightColor.value.copy(Diffuse).multiplyScalar(brightness);
  lighting.fogStart.value = fogStart;
  lighting.fogEnd.value = fogEnd * brightness; // a brighter flare reaches a little further
}
