// Stand-ins for the classes the C# game's Characters.cs draws and animates with, so the real Populate and Update can
// run without a window or model files. Only who starts where, and where they walk, is recorded.
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;

namespace MapWalk.Models
{
    public sealed record ModelData(object Skeleton);

    public static class GltfLoader
    {
        public static ModelData Load(string path) => new(path);
    }

    public sealed class Animator(object skeleton)
    {
        public object Pose => skeleton;
        public void Play(object clip) { }
        public void Update(float seconds) { }
    }
}

namespace MapWalk.World
{
    public sealed class CharacterModel(GraphicsDevice device, MapWalk.Models.ModelData data, float height) : IDisposable
    {
        public MapWalk.Models.ModelData Data => data;
        public object? Walk => null;
        public object? Idle => null;
        public override string ToString() => $"{Path.GetFileNameWithoutExtension((string)data.Skeleton)} {height} {device}";
        public void Dispose() { }
    }

    public sealed class CharacterRenderer(GraphicsDevice device) : IDisposable
    {
        public void Begin(Matrix view, Matrix projection, float fogStart, float fogEnd, float brightness) { }
        public void Draw(CharacterModel model, object pose, Vector2 position, float yaw) { }
        public void Dispose() => _ = device;
    }
}
