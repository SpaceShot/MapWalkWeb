import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { Box3, BoxGeometry, Mesh, MeshStandardMaterial, NoColorSpace, SRGBColorSpace, Texture, type ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";
import closedUrl from "../../public/models/props/Chest_Closed.glb?inline";
import openUrl from "../../public/models/props/Chest_Open.glb?inline";
import crateUrl from "../../public/models/props/Crate.glb?inline";
import { Tuning } from "../../src/core/world/Tuning";
import { createDungeonLighting } from "../../src/world/DungeonLighting";
import { Prop, readVertices } from "../../src/world/Prop";
import { measureProp, scaleToWidth } from "../../src/world/PropFit";
import expected from "../fixtures/props.json";

/**
 * Loads a .glb in Node, without its picture: Node can't decode images, and these tests are about shape and size.
 * A .glb is a 12-byte header, then a JSON chunk (the scene) and a binary chunk (the vertices), each with its length and
 * type in front. So: take the picture out of the JSON, and put the file back together.
 */
async function load(dataUrl: string): Promise<GLTF> {
  const file = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  const jsonEnd = 20 + new DataView(file.buffer).getUint32(12, true);
  const scene = JSON.parse(new TextDecoder().decode(file.subarray(20, jsonEnd))) as {
    images?: unknown; textures?: unknown; materials: { pbrMetallicRoughness: { baseColorTexture?: unknown } }[];
  };
  delete scene.images;
  delete scene.textures;
  for (const material of scene.materials) delete material.pbrMetallicRoughness.baseColorTexture;

  let json = JSON.stringify(scene);
  json = json.padEnd(Math.ceil(json.length / 4) * 4); // chunks are whole groups of 4 bytes
  const binary = file.subarray(jsonEnd);
  const result = new Uint8Array(20 + json.length + binary.length);
  result.set(file.subarray(0, 20));
  result.set(new TextEncoder().encode(json), 20);
  result.set(binary, 20 + json.length);
  const header = new DataView(result.buffer);
  header.setUint32(8, result.length, true);
  header.setUint32(12, json.length, true);
  return new GLTFLoader().parseAsync(result.buffer, "");
}

const files = { Chest_Closed: closedUrl, Chest_Open: openUrl, Crate: crateUrl };
const widths = { Chest_Closed: Tuning.chestWidth, Chest_Open: Tuning.chestWidth, Crate: Tuning.crateWidth };

describe.each(Object.keys(files) as (keyof typeof files)[])("%s, as the C# content pipeline built it", (name) => {
  const want = expected[name];

  it("same triangles, vertices and colours", async () => {
    const { scene } = await load(files[name]);
    let triangles = 0, vertices = 0;
    const colours: number[][] = [];
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mesh = o as Mesh;
      triangles += (mesh.geometry.index?.count ?? 0) / 3;
      vertices += mesh.geometry.getAttribute("position").count;
      colours.push((mesh.material as MeshStandardMaterial).color.toArray());
    });
    expect([triangles, vertices]).toEqual([want.triangles, want.vertices]);
    expect(colours.length).toBe(want.materials.length);
    colours.flat().forEach((c, i) => { expect(c).toBeCloseTo(want.materials.flat()[i] ?? NaN, 6); });
  });

  it("same box, feet and scale as PropRenderer works out", async () => {
    const measure = measureProp(readVertices((await load(files[name])).scene));
    const close = (a: { x: number; y: number; z: number }, b: number[]): void => {
      [a.x, a.y, a.z].forEach((v, i) => { expect(v).toBeCloseTo(b[i] ?? NaN, 3); });
    };
    close(measure.min, want.boxMin);
    close(measure.max, want.boxMax);
    close(measure.centreOfFeet, want.centreOfFeet);
    // The open chest's own scale isn't used: it copies the closed one's (next test).
    if (name !== "Chest_Open") expect(scaleToWidth(measure, widths[name])).toBeCloseTo(want.scale, 7);
  });
});

describe("props in the dungeon", () => {
  const lighting = createDungeonLighting();

  it("the open chest is the closed chest's size, and both stand with their feet on the same spot", async () => {
    const closed = new Prop((await load(closedUrl)).scene, Tuning.chestWidth, lighting);
    const open = new Prop((await load(openUrl)).scene, closed, lighting);
    expect(open.scale).toBe(closed.scale);
    for (const prop of [closed, open]) {
      prop.place({ x: 10.5, y: 0, z: 20.5 }, -Math.PI / 2);
      const { centreOfFeet } = measureProp(readVertices(prop.object));
      expect(centreOfFeet.x).toBeCloseTo(10.5, 4);
      expect(centreOfFeet.y).toBeCloseTo(0, 4);
      expect(centreOfFeet.z).toBeCloseTo(20.5, 4);
    }
    // The raised lid really makes the box taller: we are looking at two poses, not the same file twice.
    const height = (p: Prop): number => { const b = new Box3().setFromObject(p.object); return b.max.y - b.min.y; };
    expect(height(open)).toBeGreaterThan(height(closed) * 1.3);
  });

  it("stands in the dungeon's own light: every part's material uses the shared settings", async () => {
    const prop = new Prop((await load(crateUrl)).scene, Tuning.crateWidth, lighting);
    prop.object.traverse((o) => {
      if (o instanceof Mesh) expect(((o as Mesh).material as ShaderMaterial).uniforms.ambient).toBe(lighting.ambient);
    });
  });

  it("uses a picture's numbers as they are: the loader marks it sRGB, and that would darken it", () => {
    const picture = new Texture();
    picture.colorSpace = SRGBColorSpace;
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: picture }));
    new Prop(mesh, 1, lighting);
    expect(picture.colorSpace).toBe(NoColorSpace);
    expect((mesh.material as unknown as ShaderMaterial).uniforms.map?.value).toBe(picture);
  });
});
