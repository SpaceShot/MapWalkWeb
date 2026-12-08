import { Color, ColorManagement, LinearSRGBColorSpace, Mesh, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { Animator } from "../core/models/Animator";
import { modelReport } from "../core/models/ModelReport";
import type { Mat4 } from "../core/models/XnaMath";
import { createBasicEffectUniforms } from "../world/BasicEffectMaterial";
import { CharacterModel } from "../world/CharacterModel";
import { FogColor } from "../world/DungeonRenderer";
import { createSkinnedEffectMaterial } from "../world/SkinnedEffectMaterial";

/**
 * models.html: the web version of the C# `--modelinfo file.glb` (proto/models), plus a live view: each model on a
 * turntable, in the dungeon's light, playing the clip picked in the list (walk to start with).
 */
ColorManagement.enabled = false;
const files = ["kenney-mini/character-knight.glb", "kenney-mini/character-zombie.glb"];
const holder = document.getElementById("models");

const lighting = createBasicEffectUniforms(); // the dungeon's light, without the flicker; fog far away
lighting.ambient.value.set(0.38, 0.34, 0.30);
lighting.lightColor.value.set(0.75, 0.62, 0.45);
lighting.lightDirection.value.set(-0.5, -0.8, -0.35).normalize();
lighting.fogColor.value.copy(FogColor);
lighting.fogStart.value = 50;
lighting.fogEnd.value = 100;

const views: { animator: Animator; model: CharacterModel; mesh: Mesh; bones: Float32Array; render: () => void }[] = [];

for (const file of files) {
  const model = await CharacterModel.load(`${import.meta.env.BASE_URL}models/${file}`, 1);
  const { skeleton } = model.data;
  const row = document.createElement("div");
  row.className = "model";
  const canvas = document.createElement("canvas");
  const side = document.createElement("div");
  const report = document.createElement("pre");
  report.textContent = modelReport(model.data);
  const select = document.createElement("select");
  for (const clip of model.data.clips.values()) select.add(new Option(clip.name, clip.name.toLowerCase(), false, clip.name === "walk"));
  side.append(report, select);
  row.append(canvas, side);
  holder?.append(row);

  const renderer = new WebGLRenderer({ canvas, antialias: false });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(new Color(FogColor));
  renderer.setSize(320, 320, false);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.05, 50);
  camera.position.set(0, 0.75, 2.2);
  camera.lookAt(0, 0.45, 0);
  const bones = new Float32Array(skeleton.joints.length * 16);
  const mesh = new Mesh(model.geometry, model.data.parts.map((part) =>
    createSkinnedEffectMaterial(model.textureFor(part), part.baseColor, bones, skeleton.joints.length, lighting)));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const animator = new Animator(skeleton);
  const play = (): void => { const clip = model.data.findClip(select.value); if (clip) animator.play(clip); };
  select.addEventListener("change", play);
  play();
  views.push({ animator, model, mesh, bones, render: () => { renderer.render(scene, camera); } });
}

const scratch = new Map<CharacterModel, Mat4[]>();
let last = performance.now();
function frame(now: number): void {
  const seconds = Math.min((now - last) / 1000, 0.05);
  last = now;
  for (const view of views) {
    const { skeleton } = view.model.data;
    let world = scratch.get(view.model);
    if (!world) scratch.set(view.model, world = skeleton.makeWorldScratch());
    view.animator.update(seconds);
    skeleton.computeSkin(view.animator.pose, world, view.bones);
    view.mesh.position.y = view.model.feetOffset * view.model.scale;
    view.mesh.scale.setScalar(view.model.scale);
    view.mesh.rotation.y = (now / 1000) * 0.6; // a slow turntable
    view.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
