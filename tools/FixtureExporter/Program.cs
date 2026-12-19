using System.Globalization;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MapWalk.Dungeon;
using MapWalk.Replays;
using MapWalk.World;
using Microsoft.Xna.Framework;

// Writes JSON and text fixtures for MapWalkWeb's conformance tests, from the C# reference code.
// Usage: dotnet run --project tools/FixtureExporter -- <output folder>
// Every number is written with "R" (round-trip) formatting, so JavaScript reads back the exact double.

string outDir = args.Length > 0 ? args[0] : Path.Combine("tests", "fixtures");
Directory.CreateDirectory(outDir);
var json = new JsonSerializerOptions { WriteIndented = false };

// ---- W1: System.Random -------------------------------------------------------------------------
int[] seeds = [0, 1, 7, 42, 1000, -7, 123456789, int.MaxValue, int.MinValue];
var randomCases = new List<object>();
foreach (int seed in seeds)
{
    var r = new Random(seed);
    // One mixed sequence, in this order, so a port must keep the draws in step, not just each method.
    var draws = new List<string>();
    for (int i = 0; i < 12; i++) draws.Add("next " + r.Next().ToString(CultureInfo.InvariantCulture));
    for (int i = 0; i < 12; i++) draws.Add("max10 " + r.Next(10).ToString(CultureInfo.InvariantCulture));
    for (int i = 0; i < 12; i++) draws.Add("range-5,100 " + r.Next(-5, 100).ToString(CultureInfo.InvariantCulture));
    for (int i = 0; i < 6; i++) draws.Add("huge " + r.Next(int.MinValue, int.MaxValue).ToString(CultureInfo.InvariantCulture));
    for (int i = 0; i < 12; i++) draws.Add("double " + r.NextDouble().ToString("R", CultureInfo.InvariantCulture));
    for (int i = 0; i < 12; i++) draws.Add("single " + ((double)r.NextSingle()).ToString("R", CultureInfo.InvariantCulture));
    for (int i = 0; i < 1000; i++) r.Next();
    draws.Add("after1000 " + r.Next().ToString(CultureInfo.InvariantCulture));
    randomCases.Add(new { seed, draws });
}
Write("random.json", JsonSerializer.Serialize(randomCases, json));

// ---- W2: the generator ------------------------------------------------------------------------
var grids = new StringBuilder();
for (int seed = 1; seed <= 500; seed++)
{
    var grid = new DungeonGenerator(seed).Generate();
    grids.Append(CultureInfo.InvariantCulture, $"seed {seed} rooms {Rooms(grid)}\n");
    grids.Append(GridText.Draw(grid));
}
Write("grids-default-1-500.txt", grids.ToString());

// Random settings, like the CsCheck property tests: (seed, settings) pairs and a hash of each grid.
var pick = new Random(2026);
var pickFurniture = new Random(2027); // its own, so the sizes and hazards picked before step W11 stay the same
var varied = new List<object>();
for (int i = 0; i < 300; i++)
{
    int seed = pick.Next(1, 1_000_000_000);
    var s = GeneratorSettings.Default with
    {
        Width = pick.Next(40, 101), Height = pick.Next(30, 81), MaxRooms = pick.Next(2, 25),
        ExtraLoops = pick.Next(0, 7), SecretDoors = pick.Next(0, 7), Traps = pick.Next(0, 4), Pits = pick.Next(0, 4),
        Storerooms = pickFurniture.Next(0, 7), Shrines = pickFurniture.Next(0, 4), Chests = pickFurniture.Next(0, 7), LooseCrates = pickFurniture.Next(0, 7),
    };
    var grid = new DungeonGenerator(seed, s).Generate();
    varied.Add(new
    {
        seed, s.Width, s.Height, s.MaxRooms, s.ExtraLoops, s.SecretDoors, s.Traps, s.Pits, s.Storerooms, s.Shrines, s.Chests, s.LooseCrates,
        rooms = Rooms(grid),
        sha256 = Convert.ToHexStringLower(SHA256.HashData(Encoding.ASCII.GetBytes(GridText.Draw(grid)))),
        furnitureSha256 = Convert.ToHexStringLower(SHA256.HashData(Encoding.ASCII.GetBytes(Furniture(grid)))),
    });
}
Write("grids-varied.json", JsonSerializer.Serialize(varied, json));

using (var report = new StringWriter(CultureInfo.InvariantCulture))
{
    report.NewLine = "\n";
    DungeonReport.Write(report, new DungeonGenerator(42).Generate());
    Write("describe-42.txt", report.ToString());
}

// ---- W3: the procedural textures (private painters, called by reflection in the game's order) ---
var painters = typeof(MapWalk.World.ProceduralTextures);
var textureRandom = new Random(1);
var textures = new Dictionary<string, string>();
foreach (string name in new[] { "StoneWall", "Flagstones", "Ceiling", "WoodenDoor" })
{
    var method = painters.GetMethod(name, BindingFlags.NonPublic | BindingFlags.Static)!;
    var pixels = (Color[])method.Invoke(null, [textureRandom])!;
    textures[name] = Convert.ToBase64String(Rgba(pixels));
}
Write("textures.json", JsonSerializer.Serialize(textures, json));

// ---- W7: the torn edges of the minimap scrap ---------------------------------------------------
var hud = typeof(MapWalk.UI.HudTextures);
var tornEdge = hud.GetMethod("TornEdge", BindingFlags.NonPublic | BindingFlags.Static)!;
var scrapRandom = new Random(7);
var edges = new List<float[]>();
for (int i = 0; i < 4; i++) edges.Add((float[])tornEdge.Invoke(null, [scrapRandom, 200])!);
Write("torn-edges-200.json", JsonSerializer.Serialize(edges.Select(e => e.Select(v => ((double)v).ToString("R", CultureInfo.InvariantCulture))), json));

// ---- W9: replays (T4). A seeded "monkey" plays 1,200 frames in 200 dungeons, among five characters --
// The port must press the same random keys, walk the same path (to the last bit) and write the same file.
var walks = new StringBuilder();
for (int seed = 1; seed <= 200; seed++)
{
    var world = NewWorld(seed);
    var recording = Replay.StartRecording(world);
    var input = new RecordingInput(new RandomInput(seed, 1200), recording);
    while (!input.IsFinished) world.Step(input.NextFrame(), Replay.StepSeconds);
    recording.End = ReplayState.Of(world);
    using var text = new StringWriter { NewLine = "\n" };
    ReplayFile.Write(recording, text);
    string file = text.ToString();
    walks.Append(CultureInfo.InvariantCulture, $"seed {seed} sha256 {Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(file)))} {ReplayFile.EndLine(recording.End)}\n");
    if (seed == 1) Write("monkey-1.replay", file);
}
Write("monkey-walks.txt", walks.ToString());

// Floats as .NET writes them: 2,000 random bit patterns, and 500 everyday sizes. "bits text" per line.
var floatRandom = new Random(9);
Write("floats.txt", string.Concat(Enumerable.Range(0, 2500).Select(i =>
{
    float value = i < 2000 ? BitConverter.Int32BitsToSingle(floatRandom.Next(int.MinValue, int.MaxValue))
        : (floatRandom.NextSingle() - 0.5f) * MathF.Pow(10, i % 14 - 7);
    return float.IsFinite(value) ? $"{BitConverter.SingleToUInt32Bits(value)} {value.ToString(CultureInfo.InvariantCulture)}\n" : "";
})));

// ---- W11: furniture ------------------------------------------------------------------------------
// Every piece of seeds 1-500, in the order it was placed, and the rooms' themes.
Write("furniture-1-500.txt", string.Concat(Enumerable.Range(1, 500).Select(seed =>
    $"{seed} {Furniture(new DungeonGenerator(seed).Generate())}\n")));

// Which pieces get a symbol on the map, in drawing order, and how many pieces each symbol stands for (step W12).
Write("map-marks-1-500.txt", string.Concat(Enumerable.Range(1, 500).Select(seed =>
    $"{seed} {string.Join(" ", MapMarks.Of(new DungeonGenerator(seed).Generate()).Select(m => $"{m.Prop.Kind},{m.Prop.Cell.X},{m.Prop.Cell.Y},{m.Covers}"))}\n")));

// Where each item stands, which way it's turned, and the box you bump into: every kind, facing and count, in several cells.
var layout = new StringBuilder();
foreach (var kind in Enum.GetValues<PropKind>())
    foreach (var facing in Enum.GetValues<Facing>())
        for (int count = 1; count <= PropLayout.ShapeOf(kind).MaxCount; count++)
            foreach (var cell in new GridPoint[] { new(0, 0), new(5, 5), new(39, 5), new(63, 47), new(99, 79) }) // far cells overflow the hash
            {
                var prop = new Prop(kind, 0, cell, facing, count);
                var box = PropLayout.Footprint(prop);
                layout.Append(CultureInfo.InvariantCulture, $"{kind} {facing} {count} {cell.X} {cell.Y} box {F(box.MinX)} {F(box.MinZ)} {F(box.MaxX)} {F(box.MaxZ)}");
                for (int i = 0; i < count; i++)
                {
                    var spot = PropLayout.ItemCentre(prop, i);
                    layout.Append(CultureInfo.InvariantCulture, $" item {F(spot.X)} {F(spot.Y)} {F(PropLayout.ItemYaw(prop, i))}");
                }
                layout.Append('\n');
            }
Write("prop-layout.txt", layout.ToString());

// ---- W13: the knight and four zombies ------------------------------------------------------------
// Two minutes in 200 dungeons, all five sharing the doors, while the player stands still. Everyone's place, facing and
// whether they walk: at the start, then every ten seconds. Then the open doors.
var crowds = new StringBuilder();
for (int seed = 1; seed <= 200; seed++)
{
    var world = NewWorld(seed);
    string Everyone() => string.Join(" ", world.Wanderers.Select(w => $"{F(w.Position.X)},{F(w.Position.Y)},{F(w.Yaw)},{(w.Walking ? 1 : 0)}"));
    crowds.Append(CultureInfo.InvariantCulture, $"seed {seed}\n{Everyone()}\n");
    for (int frame = 1; frame <= 120 * 60; frame++)
    {
        world.Step(PlayerInput.None, Replay.StepSeconds);
        if (frame % 600 == 0) crowds.Append(Everyone()).Append('\n');
    }
    crowds.Append(CultureInfo.InvariantCulture, $"open {string.Join(" ", world.Doors.Doors.Where(world.Doors.IsOpen).Select(d => $"{d.X},{d.Y}"))}\n");
}
Write("crowds.txt", crowds.ToString());

Console.WriteLine($"Fixtures written to {Path.GetFullPath(outDir)}");
return 0;

// A new dungeon with the player at the start and five characters, as the game makes it.
static GameWorld NewWorld(int seed)
{
    var grid = new DungeonGenerator(seed).Generate();
    var doors = new DoorSet(grid);
    var chests = new ChestSet(grid);
    return new GameWorld(grid, doors, chests, Player.StartInFirstRoom(grid, doors, chests), npcs: 5);
}

static string F(float value) => ((double)value).ToString("R", CultureInfo.InvariantCulture);

static string Furniture(DungeonGrid grid) =>
    string.Join(" ", grid.Themes.OrderBy(t => t.Key).Select(t => $"{t.Key}:{t.Value}")) + " | " +
    string.Join(" ", grid.Props.Select(p => $"{p.Kind},{p.Variant},{p.Cell.X},{p.Cell.Y},{p.Facing},{p.Count}"));

string Rooms(DungeonGrid grid) => string.Join(" ", grid.Rooms.Select(r => $"{r.Number}:{r.X},{r.Y},{r.Width}x{r.Height}"));

static byte[] Rgba(Color[] pixels)
{
    var bytes = new byte[pixels.Length * 4];
    for (int i = 0; i < pixels.Length; i++)
        (bytes[4 * i], bytes[4 * i + 1], bytes[4 * i + 2], bytes[4 * i + 3]) = (pixels[i].R, pixels[i].G, pixels[i].B, pixels[i].A);
    return bytes;
}

void Write(string name, string text)
{
    File.WriteAllText(Path.Combine(outDir, name), text.Replace("\r\n", "\n", StringComparison.Ordinal), new UTF8Encoding(false));
    Console.WriteLine($"  {name}");
}
