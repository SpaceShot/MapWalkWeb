using Microsoft.Xna.Framework.Content.Pipeline.Processors;

/// <summary>Picks one field (position, normal, texture coordinate) out of a part's interleaved vertex buffer.</summary>
internal static class PartReader
{
    public static bool Has(ModelMeshPartContent part, string usage) =>
        part.VertexBuffer!.VertexDeclaration.VertexElements.Any(e => e.VertexElementUsage.ToString() == usage);

    public static float[] Read(ModelMeshPartContent part, string usage, int floats)
    {
        var buffer = part.VertexBuffer!;
        var element = buffer.VertexDeclaration.VertexElements.First(e => e.VertexElementUsage.ToString() == usage);
        int stride = buffer.VertexDeclaration.VertexStride!.Value;
        var values = new float[part.NumVertices * floats];
        for (int v = 0; v < part.NumVertices; v++)
            for (int i = 0; i < floats; i++)
                values[v * floats + i] = BitConverter.ToSingle(buffer.VertexData, (part.VertexOffset + v) * stride + element.Offset + i * 4);
        return values;
    }
}
