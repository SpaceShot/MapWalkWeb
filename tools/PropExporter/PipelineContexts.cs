using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Content.Pipeline;
using Microsoft.Xna.Framework.Graphics;

/// <summary>The little a ContentImporter needs to know about the build it runs in. MGCB has its own; this is ours.</summary>
internal sealed class ImporterContext : ContentImporterContext
{
    public override string IntermediateDirectory { get; } = Path.Combine(AppContext.BaseDirectory, "obj");
    public override string OutputDirectory { get; } = AppContext.BaseDirectory;
    public override ContentBuildLogger Logger { get; } = new ConsoleLogger();
    public override void AddDependency(string filename) { }
}

/// <summary>
/// The same for a ContentProcessor. ModelProcessor asks its context to convert each material, which in MGCB also
/// builds the texture it names into an .xnb. We want the material as the artist made it, so Convert returns it as it is.
/// </summary>
internal sealed class ProcessorContext : ContentProcessorContext
{
    public override string BuildConfiguration => "Release";
    public override string IntermediateDirectory { get; } = Path.Combine(AppContext.BaseDirectory, "obj");
    public override string OutputDirectory { get; } = AppContext.BaseDirectory;
    public override string OutputFilename => "";
    public override ContentBuildLogger Logger { get; } = new ConsoleLogger();
    public override ContentIdentity SourceIdentity { get; } = new();
    public override OpaqueDataDictionary Parameters { get; } = [];
    public override TargetPlatform TargetPlatform => TargetPlatform.DesktopGL;
    public override GraphicsProfile TargetProfile => GraphicsProfile.HiDef;
    public override void AddDependency(string filename) { }
    public override void AddOutputFile(string filename) { }

    public override string ProjectDirectory => AppContext.BaseDirectory;

    public override TOutput Convert<TInput, TOutput>(TInput input, IContentProcessor processor) => (TOutput)(object)input!;
    public override TOutput Convert<TInput, TOutput>(TInput input, string processorName, OpaqueDataDictionary? processorParameters) =>
        (TOutput)(object)input!;

    // Building other assets along the way: never needed, because Convert leaves the textures alone.
    public override TOutput BuildAndLoadAsset<TInput, TOutput>(ExternalReference<TInput> sourceAsset, IContentImporter importer,
        IContentProcessor processor) => throw new NotSupportedException();
    public override TOutput BuildAndLoadAsset<TInput, TOutput>(ExternalReference<TInput> sourceAsset, string processorName,
        OpaqueDataDictionary? processorParameters, string? importerName) => throw new NotSupportedException();
    public override ExternalReference<TOutput> BuildAsset<TInput, TOutput>(ExternalReference<TInput> sourceAsset, IContentImporter importer,
        IContentProcessor processor, string? assetName) => throw new NotSupportedException();
    public override ExternalReference<TOutput> BuildAsset<TInput, TOutput>(ExternalReference<TInput> sourceAsset, string processorName,
        OpaqueDataDictionary? processorParameters, string? importerName, string? assetName) => throw new NotSupportedException();
}

internal sealed class ConsoleLogger : ContentBuildLogger
{
    public override void LogMessage(string message, params object[] messageArgs) { }
    public override void LogImportantMessage(string message, params object[] messageArgs) => Console.WriteLine(message, messageArgs);
    public override void LogWarning(string helpLink, ContentIdentity contentIdentity, string message, params object[] messageArgs) =>
        Console.WriteLine("warning: " + message, messageArgs);
}
