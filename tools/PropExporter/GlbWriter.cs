using System.Text.Json;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Content.Pipeline.Graphics;
using Microsoft.Xna.Framework.Content.Pipeline.Processors;

/// <summary>
/// Writes a processed MonoGame model as a .glb: a JSON description plus one block of raw numbers (and the texture).
/// <code>
///   .glb:  "glTF" 2 length | JSON chunk: nodes, meshes, materials, "this accessor starts at byte n" | BIN chunk
/// </code>
/// Two things change on the way; everything else is copied bit for bit:
///   winding    MonoGame's front faces are clockwise on screen, glTF's counter-clockwise: each triangle is reversed
///   matrices   none, although it looks like it: MonoGame multiplies v * M, glTF M * v, and glTF stores matrices
///              column by column. Those two differences cancel out, so the 16 numbers go across in the same order.
/// </summary>
internal static class GlbWriter
{
    public static void Write(string path, ModelContent model)
    {
        var bin = new MemoryStream();
        var views = new List<object>();
        var accessors = new List<object>();
        var materials = new List<object>();
        var images = new List<object>();
        var meshes = new List<object>();

        int View(ReadOnlySpan<byte> bytes, int? target)
        {
            while (bin.Length % 4 != 0) bin.WriteByte(0); // glTF wants numbers aligned to their size
            int start = (int)bin.Length;
            bin.Write(bytes);
            views.Add(target is { } t ? new { buffer = 0, byteOffset = start, byteLength = bytes.Length, target = t }
                : new { buffer = 0, byteOffset = start, byteLength = bytes.Length });
            return views.Count - 1;
        }

        int Floats(float[] values, int perVertex, string type, bool withBounds)
        {
            int view = View(System.Runtime.InteropServices.MemoryMarshal.AsBytes<float>(values), target: 34962); // a vertex buffer
            var accessor = new Dictionary<string, object> { ["bufferView"] = view, ["componentType"] = 5126, ["count"] = values.Length / perVertex, ["type"] = type };
            if (withBounds)
            {
                accessor["min"] = Enumerable.Range(0, perVertex).Select(c => values.Where((_, i) => i % perVertex == c).Min()).ToArray();
                accessor["max"] = Enumerable.Range(0, perVertex).Select(c => values.Where((_, i) => i % perVertex == c).Max()).ToArray();
            }
            accessors.Add(accessor);
            return accessors.Count - 1;
        }

        foreach (var mesh in model.Meshes)
        {
            var primitives = new List<object>();
            foreach (var part in mesh.MeshParts)
            {
                var attributes = new Dictionary<string, int>
                {
                    ["POSITION"] = Floats(PartReader.Read(part, "Position", 3), 3, "VEC3", withBounds: true),
                    ["NORMAL"] = Floats(PartReader.Read(part, "Normal", 3), 3, "VEC3", withBounds: false),
                };
                if (PartReader.Has(part, "TextureCoordinate"))
                    attributes["TEXCOORD_0"] = Floats(PartReader.Read(part, "TextureCoordinate", 2), 2, "VEC2", withBounds: false);

                var indices = new ushort[part.PrimitiveCount * 3];
                for (int i = 0; i < indices.Length; i += 3)
                {
                    indices[i] = (ushort)part.IndexBuffer![part.StartIndex + i];
                    indices[i + 1] = (ushort)part.IndexBuffer![part.StartIndex + i + 2]; // swapped: the winding
                    indices[i + 2] = (ushort)part.IndexBuffer![part.StartIndex + i + 1];
                }
                int view = View(System.Runtime.InteropServices.MemoryMarshal.AsBytes<ushort>(indices), target: 34963); // an index buffer
                accessors.Add(new { bufferView = view, componentType = 5123, count = indices.Length, type = "SCALAR" });

                primitives.Add(new { attributes, indices = accessors.Count - 1, material = materials.Count });
                materials.Add(Material((BasicMaterialContent)part.Material!, images, View));
            }
            meshes.Add(new { name = mesh.Name, primitives });
        }

        // The node tree: each bone is a transform relative to its parent, as in the Model.
        var nodes = model.Bones.Select(bone =>
        {
            var node = new Dictionary<string, object> { ["name"] = bone.Name ?? "", ["matrix"] = Numbers(bone.Transform) };
            if (bone.Children.Count > 0) node["children"] = bone.Children.Select(c => c.Index).ToArray();
            int mesh = model.Meshes.ToList().FindIndex(m => m.ParentBone.Index == bone.Index);
            if (mesh >= 0) node["mesh"] = mesh;
            return node;
        }).ToArray();

        while (bin.Length % 4 != 0) bin.WriteByte(0);
        var gltf = new Dictionary<string, object>
        {
            ["asset"] = new { version = "2.0", generator = "MapWalkWeb tools/PropExporter" },
            ["scene"] = 0,
            ["scenes"] = new[] { new { nodes = new[] { model.Root.Index } } },
            ["nodes"] = nodes, ["meshes"] = meshes, ["materials"] = materials,
            ["accessors"] = accessors, ["bufferViews"] = views, ["buffers"] = new[] { new { byteLength = bin.Length } },
        };
        if (images.Count > 0)
        {
            gltf["images"] = images;
            gltf["samplers"] = new[] { new { magFilter = 9729, minFilter = 9987, wrapS = 10497, wrapT = 10497 } }; // LinearWrap
            gltf["textures"] = images.Select((_, i) => new { source = i, sampler = 0 }).ToArray();
        }

        byte[] json = JsonSerializer.SerializeToUtf8Bytes(gltf);
        int jsonLength = (json.Length + 3) / 4 * 4;
        using var o = new BinaryWriter(File.Create(path));
        o.Write("glTF"u8); o.Write(2u); o.Write((uint)(12 + 8 + jsonLength + 8 + bin.Length));
        o.Write((uint)jsonLength); o.Write("JSON"u8); o.Write(json);
        for (int i = json.Length; i < jsonLength; i++) o.Write((byte)' ');
        o.Write((uint)bin.Length); o.Write("BIN\0"u8); o.Write(bin.ToArray());
    }

    private delegate int ViewWriter(ReadOnlySpan<byte> bytes, int? target);

    private static object Material(BasicMaterialContent material, List<object> images, ViewWriter view)
    {
        var diffuse = material.DiffuseColor ?? Vector3.One;
        var pbr = new Dictionary<string, object> { ["baseColorFactor"] = new[] { diffuse.X, diffuse.Y, diffuse.Z, 1f }, ["metallicFactor"] = 0f };
        if (material.Texture is { } texture)
        {
            // The FBX only names its picture. Put the PNG inside the .glb, so one file holds everything.
            images.Add(new { bufferView = view(File.ReadAllBytes(texture.Filename), null), mimeType = "image/png", name = Path.GetFileNameWithoutExtension(texture.Filename) });
            pbr["baseColorTexture"] = new { index = images.Count - 1 };
        }
        return new { name = material.Name, pbrMetallicRoughness = pbr };
    }

    private static float[] Numbers(Matrix m) =>
        [m.M11, m.M12, m.M13, m.M14, m.M21, m.M22, m.M23, m.M24, m.M31, m.M32, m.M33, m.M34, m.M41, m.M42, m.M43, m.M44];
}
