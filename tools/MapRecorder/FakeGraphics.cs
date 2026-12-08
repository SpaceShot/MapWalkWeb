// Stand-ins for the MonoGame graphics classes the map code uses. They keep pixels and record sprite draws.
using System.Globalization;
using System.Text;
using Microsoft.Xna.Framework;

namespace Microsoft.Xna.Framework.Graphics;

public class GraphicsDevice
{
    public void SetRenderTarget(RenderTarget2D? target) { }
    public void Clear(Color color) { }
}

public class Texture2D : IDisposable
{
    private static int _next;
    public Texture2D(GraphicsDevice device, int width, int height) { Width = width; Height = height; Id = _next++; }
    public int Width { get; }
    public int Height { get; }
    public int Id { get; }
    public Color[]? Pixels { get; private set; }
    public void SetData(Color[] data) => Pixels = (Color[])data.Clone();
    public void Dispose() { }
}

public sealed class RenderTarget2D(GraphicsDevice device, int width, int height, bool mipMap, SurfaceFormat format,
    DepthFormat depth, int preferredMultiSampleCount, RenderTargetUsage usage) : Texture2D(device, width, height);

public sealed class SpriteBatch(GraphicsDevice device) : IDisposable
{
    public static readonly List<string> Log = [];
    public static Texture2D? LastPaper;

    public void Begin(SpriteSortMode sortMode = SpriteSortMode.Deferred, BlendState? blendState = null, SamplerState? samplerState = null) { }
    public void End() { }
    public void Dispose() { }

    public void Draw(Texture2D texture, Vector2 position, Color color)
    {
        LastPaper = texture;
        Log.Add($"paper {texture.Width}x{texture.Height}");
    }

    public void Draw(Texture2D texture, Vector2 position, Rectangle? sourceRectangle, Color color, float rotation,
        Vector2 origin, Vector2 scale, SpriteEffects effects, float layerDepth)
    {
        // One stroke piece: where, angle, length (scale.X), thickness (scale.Y * texture height), colour (premultiplied).
        Log.Add(string.Create(CultureInfo.InvariantCulture,
            $"{R(position.X)} {R(position.Y)} {R(rotation)} {R(scale.X)} {R(scale.Y * texture.Height)} {color.R} {color.G} {color.B} {color.A}"));
    }

    private static string R(float v) => ((double)v).ToString("R", CultureInfo.InvariantCulture);
}
