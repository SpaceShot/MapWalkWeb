import type { ModelData } from "./ModelData";

const n3 = (x: number): string => x.toFixed(3).replace(/\.?0+$/, "");
const n2 = (x: number): string => x.toFixed(2);

/**
 * What's inside a model: sizes, skeleton, clips. A first look before drawing anything. C#: `ModelReport.cs`
 * (`--modelinfo file.glb`); here `models.html` shows it.
 */
export function modelReport(model: ModelData): string {
  const lines: string[] = [];
  const box = model.restBounds();
  const size = { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
  const { skeleton } = model;
  lines.push(`Model ${model.name}`);
  lines.push(`  ${model.vertexCount} vertices, ${model.indices.length / 3} triangles, ${model.parts.length} parts, ${model.images.length} images`);
  lines.push(`  Rest size (file units, glTF = meters): ${n3(size.x)} wide, ${n3(size.y)} tall, ${n3(size.z)} deep; feet at y = ${n3(box.min.y)}`);
  lines.push(`  ${skeleton.nodes.length} nodes, ${skeleton.joints.length} joints (SkinnedEffect allows 72)`);
  lines.push(`  Joints: ${skeleton.joints.map((j) => skeleton.nodes[j]?.name ?? "?").join(", ")}`);
  for (const node of skeleton.nodes) {
    const t = node.rest.translation;
    lines.push(`    node ${node.name.padEnd(12)} parent ${String(node.parent).padStart(2)}  T (${n3(t.x)}, ${n3(t.y)}, ${n3(t.z)})`);
  }
  lines.push(`  ${model.clips.size} clips:`);
  for (const clip of model.clips.values()) {
    // The box at the clip's midpoint, skinned on the CPU: a broken clip or broken maths shows up as a silly size.
    const pose = skeleton.restPose();
    clip.sample(clip.duration / 2, pose);
    const mid = model.bounds(pose);
    lines.push(`    ${clip.name.padEnd(24)} ${clip.duration.toFixed(2).padStart(6)} s, ${clip.tracks.length} tracks, ` +
      `mid-clip size ${n2(mid.max.x - mid.min.x)} x ${n2(mid.max.y - mid.min.y)} x ${n2(mid.max.z - mid.min.z)}`);
  }
  return lines.join("\n");
}
