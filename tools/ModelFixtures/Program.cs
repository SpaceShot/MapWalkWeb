// The animated characters as the C# code sees them: what its glTF loader reads, and the poses its Animator computes
// (as skin matrices). Usage: dotnet run --project tools/ModelFixtures -- <output folder> [C# repo]
using System.Globalization;
using System.Text.Json;
using MapWalk.Models;
using Microsoft.Xna.Framework;

CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
string output = args.Length > 0 ? args[0] : "tests/fixtures";
string repo = args.Length > 1 ? args[1] : Path.Combine("..", "MapWalk");
var json = new JsonSerializerOptions { WriteIndented = false };

var models = new List<object>();
foreach (var file in new[] { "character-knight.glb", "character-zombie.glb" })
{
    var model = GltfLoader.Load(Path.Combine(repo, "assets", "models", "kenney-mini", file));
    var skeleton = model.Skeleton;
    var rest = model.RestBounds();

    // Poses through the Animator: idle for 0.3 s, then walk (mid-crossfade after 0.1 s, settled after 0.5 s more).
    var animator = new Animator(skeleton);
    var poses = new List<object>();
    animator.Play(model.FindClip("idle")!);
    animator.Update(0.3f);
    poses.Add(new { label = "idle 0.3", skin = Skin(skeleton, animator.Pose) });
    animator.Play(model.FindClip("walk")!);
    animator.Update(0.1f);
    poses.Add(new { label = "walk 0.1 (fading)", skin = Skin(skeleton, animator.Pose) });
    animator.Update(0.5f);
    poses.Add(new { label = "walk 0.6", skin = Skin(skeleton, animator.Pose) });
    for (int i = 0; i < 40; i++) animator.Update(1f / 60);
    poses.Add(new { label = "walk +40 frames", skin = Skin(skeleton, animator.Pose) });

    models.Add(new
    {
        file,
        name = model.Name,
        vertexCount = model.Vertices.Length,
        indices = model.Indices,
        vertexSums = new[]
        {
            model.Vertices.Sum(v => (double)v.Position.X + v.Position.Y + v.Position.Z),
            model.Vertices.Sum(v => (double)v.Normal.X + v.Normal.Y + v.Normal.Z),
            model.Vertices.Sum(v => (double)v.TexCoord.X + v.TexCoord.Y),
            model.Vertices.Sum(v => (double)v.Joints.A + v.Joints.B * 2 + v.Joints.C * 3 + v.Joints.D * 4),
            model.Vertices.Sum(v => (double)v.Weights.X + v.Weights.Y * 2 + v.Weights.Z * 3 + v.Weights.W * 4),
        },
        firstVertices = model.Vertices.Take(3).Select(v => new[] { v.Position.X, v.Position.Y, v.Position.Z, v.Normal.X, v.Normal.Y, v.Normal.Z, v.TexCoord.X, v.TexCoord.Y, v.Joints.A, v.Joints.B, v.Joints.C, v.Joints.D, v.Weights.X, v.Weights.Y, v.Weights.Z, v.Weights.W }),
        parts = model.Parts.Select(p => new { p.StartIndex, p.IndexCount, p.Image, color = new[] { p.BaseColor.X, p.BaseColor.Y, p.BaseColor.Z, p.BaseColor.W } }),
        images = model.Images.Select(i => i.Length),
        nodes = skeleton.Nodes.Select(n => new { n.Name, n.Parent, t = V(n.Rest.Translation), r = Q(n.Rest.Rotation), s = V(n.Rest.Scale) }),
        joints = skeleton.Joints,
        inverseBinds = skeleton.InverseBindMatrices.Select(M),
        restBounds = new[] { V(rest.Min), V(rest.Max) },
        clips = model.Clips.Values.Select(c =>
        {
            var pose = skeleton.RestPose();
            c.Sample(c.Duration / 2, pose);
            var mid = model.Bounds(pose);
            return new { c.Name, c.Duration, tracks = c.Tracks.Count, midBounds = new[] { V(mid.Min), V(mid.Max) } };
        }),
        poses,
    });
}
File.WriteAllText(Path.Combine(output, "models.json"), JsonSerializer.Serialize(models, json) + "\n");
Console.WriteLine("  models.json");

static float[] V(Vector3 v) => [v.X, v.Y, v.Z];
static float[] Q(Quaternion q) => [q.X, q.Y, q.Z, q.W];
static float[] M(Matrix m) => [m.M11, m.M12, m.M13, m.M14, m.M21, m.M22, m.M23, m.M24, m.M31, m.M32, m.M33, m.M34, m.M41, m.M42, m.M43, m.M44];
static float[][] Skin(Skeleton skeleton, ReadOnlySpan<BoneTransform> pose)
{
    var world = new Matrix[skeleton.Nodes.Count];
    var skin = new Matrix[skeleton.Joints.Count];
    skeleton.ComputeSkin(pose, world, skin);
    return [.. skin.Select(M)];
}
