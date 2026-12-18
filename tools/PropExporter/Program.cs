using System.Globalization;
using System.Reflection;
using System.Text.Json;
using MapWalk.World;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Content.Pipeline;
using Microsoft.Xna.Framework.Content.Pipeline.Processors;

// Usage: dotnet run --project tools/PropExporter -- <folder with the .fbx files> <folder for the .glb files> <fixtures folder>
string source = args[0], models = args[1], fixtures = args[2];
Directory.CreateDirectory(models);

var expected = new Dictionary<string, object>();
float closedScale = 0;
foreach (string name in new[] { "Chest_Closed", "Chest_Open", "Crate", "Barrel", "Table", "Altar", "Statue" }) // the closed chest first: the open one borrows its scale
{
    var scene = new FbxImporter().Import(Path.GetFullPath(Path.Combine(source, name + ".fbx")), new ImporterContext());
    var model = new ModelProcessor().Process(scene, new ProcessorContext()); // all defaults, as in Content.mgcb
    GlbWriter.Write(Path.Combine(models, name + ".glb"), model);

    // What the C# PropRenderer works out for this model, for tests/world/PropRenderer.test.ts. CentreOfFeet is its own code.
    var vertices = new List<Vector3>();
    foreach (var mesh in model.Meshes)
    {
        var bone = Absolute(mesh.ParentBone);
        foreach (var part in mesh.MeshParts)
        {
            float[] p = PartReader.Read(part, "Position", 3);
            for (int i = 0; i < p.Length; i += 3) vertices.Add(Vector3.Transform(new Vector3(p[i], p[i + 1], p[i + 2]), bone));
        }
    }
    var box = BoundingBox.CreateFromPoints(vertices);
    var feet = (Vector3)typeof(PropRenderer).GetMethod("CentreOfFeet", BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, [vertices, box])!;
    float width = name switch
    {
        "Crate" => Tuning.CrateWidth, "Barrel" => Tuning.BarrelWidth, "Table" => Tuning.TableLength,
        "Altar" => Tuning.AltarWidth, "Statue" => Tuning.StatueWidth, _ => Tuning.ChestWidth,
    };
    float scale = name == "Chest_Open" ? closedScale : width / MathF.Max(box.Max.X - box.Min.X, box.Max.Z - box.Min.Z);
    if (name == "Chest_Closed") closedScale = scale;

    expected[name] = new
    {
        triangles = model.Meshes.Sum(m => m.MeshParts.Sum(p => p.PrimitiveCount)),
        vertices = vertices.Count,
        materials = model.Meshes.SelectMany(m => m.MeshParts).Select(p => Triple(((Microsoft.Xna.Framework.Content.Pipeline.Graphics.BasicMaterialContent)p.Material!).DiffuseColor!.Value)),
        boxMin = Triple(box.Min), boxMax = Triple(box.Max), centreOfFeet = Triple(feet), scale = (double)scale,
    };
    Console.WriteLine($"  {name}.glb");
}
File.WriteAllText(Path.Combine(fixtures, "props.json"), JsonSerializer.Serialize(expected) + "\n");
Console.WriteLine("  props.json");

static Matrix Absolute(ModelBoneContent bone) => bone.Parent is { } parent ? bone.Transform * Absolute(parent) : bone.Transform;
static double[] Triple(Vector3 v) => [v.X, v.Y, v.Z];
