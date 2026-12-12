using AssetVault.Api.Dtos;
using AssetVault.Api.Models;

namespace AssetVault.Api.Services;

/// <summary>Правила проверки состава файлов версии.</summary>
public static class UploadRules
{
    public static readonly string[] ModelExtensions = [".glb", ".gltf", ".obj"];
    public static readonly string[] TextureExtensions = [".png", ".jpg", ".jpeg", ".webp"];

    public static string ContentTypeFor(string fileName) => Path.GetExtension(fileName).ToLowerInvariant() switch
    {
        ".glb" => "model/gltf-binary",
        ".gltf" => "model/gltf+json",
        ".obj" => "model/obj",
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        _ => "application/octet-stream"
    };

    /// <summary>Проверяет файлы одной версии. Возвращает текст ошибки или null, если состав корректен.</summary>
    public static string? Validate(AssetKind kind, IReadOnlyCollection<(FileRole Role, string FileName)> files, long maxBytes = 0, IEnumerable<long>? sizes = null)
    {
        if (files.Count == 0) return "Version must contain at least one file";

        foreach (var (role, name) in files)
        {
            var ext = Path.GetExtension(name).ToLowerInvariant();
            if (role == FileRole.Model && !ModelExtensions.Contains(ext))
                return $"File '{name}': model must be GLB, glTF or OBJ";
            if (role is not FileRole.Model and not FileRole.Other && !TextureExtensions.Contains(ext))
                return $"File '{name}': texture must be PNG, JPEG or WebP";
        }

        var duplicated = files.Where(f => f.Role != FileRole.Other).GroupBy(f => f.Role).FirstOrDefault(g => g.Count() > 1);
        if (duplicated != null) return $"Only one file with role {duplicated.Key} is allowed";

        if (kind == AssetKind.Model && files.All(f => f.Role != FileRole.Model))
            return "Model asset must contain a model file";
        if (kind == AssetKind.Material && files.All(f => f.Role != FileRole.BaseColor))
            return "Material asset must contain a base color texture";
        if (kind == AssetKind.Material && files.Any(f => f.Role == FileRole.Model))
            return "Material asset cannot contain a model file";

        if (maxBytes > 0 && sizes != null && sizes.Any(s => s > maxBytes))
            return $"File size must not exceed {maxBytes / 1024 / 1024} MB";
        return null;
    }

    public static List<string> ParseTags(string? raw) =>
        (raw ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(t => t.ToLowerInvariant())
            .Where(t => t.Length is > 0 and <= 32)
            .Distinct()
            .Take(10)
            .ToList();

    public static AssetFileDto ToDto(AssetFile f) => new(f.Id, f.Role, f.FileName, f.ContentType, f.SizeBytes, f.Sha256);
}
