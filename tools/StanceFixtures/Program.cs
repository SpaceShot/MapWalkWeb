// The goblin archer wanders for five minutes in 20 dungeons. Every time his clip or stance changes: the frame, the clip,
// the stance, and whether he is changing weapons. Plus his skin matrices at some moments, mostly halfway through a switch.
// Usage: dotnet run --project tools/StanceFixtures -- <output file> <archer.glb>
using System.Globalization;
using System.Text.Json;
using MapWalk.Dungeon;
using MapWalk.Models;
using MapWalk.World;
using Microsoft.Xna.Framework;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
const float Frame = 1f / 60;
var model = GltfLoader.Load(args[1]);
var walks = new List<object>();
for (int seed = 1; seed <= 20; seed++)
{
    var player = new StancePlayer(model.Skeleton, Stance.Find(model));
    var grid = new DungeonGenerator(seed).Generate();
    var wanderer = new Wanderer(grid, new DoorSet(grid), grid.Rooms[0].Center, seed);
    var changes = new List<string>();
    var poses = new List<object>();
    string last = "";
    int sinceSwitch = -1;
    for (int frame = 0; frame < 300 * 60; frame++)
    {
        wanderer.Update(Frame);
        player.Update(wanderer.Walking, wanderer.StandsFor, Frame);
        string now = $"{player.Clip!.Name} {player.Current} {(player.Switching ? 1 : 0)}";
        if (now != last)
        {
            changes.Add($"{frame} {now}");
            if (player.Switching) sinceSwitch = 0;
        }
        last = now;
        // Fading in, then through the switch, then fading out of it.
        if (sinceSwitch >= 0 && seed <= 2 && sinceSwitch++ is 5 or 40 or 80 or 120 or 165)
            poses.Add(new { frame, skin = Skin(player.Pose) });
    }
    walks.Add(new { seed, changes, poses });
}
File.WriteAllText(args[0], JsonSerializer.Serialize(walks) + "\n");
Console.WriteLine($"  {Path.GetFileName(args[0])}");

// Rounded to six decimals: the test allows more than that.
double[] Skin(ReadOnlySpan<BoneTransform> pose)
{
    var skin = new Matrix[model.Skeleton.Joints.Count];
    model.Skeleton.ComputeSkin(pose, new Matrix[model.Skeleton.Nodes.Count], skin);
    return [.. skin.SelectMany(Matrix.ToFloatArray).Select(v => Math.Round(v, 6))];
}
