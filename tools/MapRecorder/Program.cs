using System.Security.Cryptography;
using System.Text;
using MapWalk.Dungeon;
using MapWalk.Map;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;

// Usage: dotnet run --project tools/MapRecorder -- <output folder> [seed...]
string outDir = args.Length > 0 ? args[0] : Path.Combine("tests", "fixtures");
int[] seeds = args.Length > 1 ? [.. args.Skip(1).Select(int.Parse)] : [42, 7];
Directory.CreateDirectory(outDir);
var device = new GraphicsDevice();

foreach (int seed in seeds)
{
    SpriteBatch.Log.Clear();
    var grid = new DungeonGenerator(seed).Generate();
    using var target = new PencilMapRenderer(device).Render(grid);
    var paper = SpriteBatch.LastPaper!.Pixels!;
    var bytes = new byte[paper.Length * 4];
    for (int i = 0; i < paper.Length; i++)
        (bytes[4 * i], bytes[4 * i + 1], bytes[4 * i + 2], bytes[4 * i + 3]) = (paper[i].R, paper[i].G, paper[i].B, paper[i].A);
    string text = $"paper-sha256 {Convert.ToHexStringLower(SHA256.HashData(bytes))}\n" + string.Join("\n", SpriteBatch.Log) + "\n";
    File.WriteAllText(Path.Combine(outDir, $"pencilmap-{seed}.txt"), text, new UTF8Encoding(false));
    Console.WriteLine($"  pencilmap-{seed}.txt: {SpriteBatch.Log.Count} draws");
}

// The minimap's arrow and torn scrap (premultiplied RGBA), for W7.
var arrow = MapWalk.UI.HudTextures.Arrow(device);
var (mask, rim) = MapWalk.UI.HudTextures.PaperScrap(device, 200);
File.WriteAllText(Path.Combine(outDir, "hud-textures.txt"),
    $"arrow {Hash(arrow)}\nmask200 {Hash(mask)}\nrim200 {Hash(rim)}\n", new UTF8Encoding(false));
Console.WriteLine("  hud-textures.txt");

static string Hash(Texture2D t)
{
    var p = t.Pixels!;
    var bytes = new byte[p.Length * 4];
    for (int i = 0; i < p.Length; i++) (bytes[4 * i], bytes[4 * i + 1], bytes[4 * i + 2], bytes[4 * i + 3]) = (p[i].R, p[i].G, p[i].B, p[i].A);
    return Convert.ToHexStringLower(SHA256.HashData(bytes));
}
