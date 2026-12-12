using System.ComponentModel.DataAnnotations;
using AssetVault.Api.Models;

namespace AssetVault.Api.Dtos;

public record CategoryDto(int Id, string Name, int AssetsCount);

public record TagDto(int Id, string Name, int AssetsCount);

public record AssetListItemDto(
    int Id,
    string Name,
    AssetKind Kind,
    string Category,
    IReadOnlyList<string> Tags,
    int LatestVersion,
    int? LatestVersionId,
    bool HasThumbnail,
    long TotalSizeBytes,
    DateTime UpdatedAt);

public record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public record AssetFileDto(int Id, FileRole Role, string FileName, string ContentType, long SizeBytes, string Sha256);

public record AssetVersionDto(
    int Id,
    int Number,
    string Changelog,
    string Author,
    DateTime CreatedAt,
    bool HasThumbnail,
    int? RestoredFromNumber,
    long TotalSizeBytes,
    IReadOnlyList<AssetFileDto> Files);

public record AssetDetailsDto(
    int Id,
    string Name,
    string? Description,
    AssetKind Kind,
    int CategoryId,
    string Category,
    IReadOnlyList<string> Tags,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    int LatestVersion,
    IReadOnlyList<AssetVersionDto> Versions);

public class UpdateAssetDto
{
    [Required, StringLength(128, MinimumLength = 1)]
    public string Name { get; set; } = "";

    [StringLength(2000)]
    public string? Description { get; set; }

    [Range(1, int.MaxValue)]
    public int CategoryId { get; set; }

    public List<string> Tags { get; set; } = [];
}

/// <summary>Данные формы загрузки нового ассета. Файлы и их роли передаются параллельными списками.</summary>
public class CreateAssetForm
{
    [Required, StringLength(128, MinimumLength = 1)]
    public string Name { get; set; } = "";

    [StringLength(2000)]
    public string? Description { get; set; }

    public AssetKind Kind { get; set; }

    [Range(1, int.MaxValue)]
    public int CategoryId { get; set; }

    /// <summary>Теги через запятую.</summary>
    public string? Tags { get; set; }

    [StringLength(1000)]
    public string? Changelog { get; set; }

    [Required, StringLength(64, MinimumLength = 1)]
    public string Author { get; set; } = "";

    public List<IFormFile> Files { get; set; } = [];
    public List<FileRole> Roles { get; set; } = [];
}

public class CreateVersionForm
{
    [Required, StringLength(1000, MinimumLength = 1)]
    public string Changelog { get; set; } = "";

    [Required, StringLength(64, MinimumLength = 1)]
    public string Author { get; set; } = "";

    public List<IFormFile> Files { get; set; } = [];
    public List<FileRole> Roles { get; set; } = [];

    /// <summary>Перенести из предыдущей версии файлы тех ролей, для которых не загружен новый файл.</summary>
    public bool KeepUnchanged { get; set; } = true;
}

public class RestoreVersionDto
{
    [Required, StringLength(64, MinimumLength = 1)]
    public string Author { get; set; } = "";
}

public enum ChangeStatus
{
    Added,
    Removed,
    Modified,
    Unchanged
}

public record FileChangeDto(FileRole Role, ChangeStatus Status, AssetFileDto? From, AssetFileDto? To);

public record VersionComparisonDto(int AssetId, int FromNumber, int ToNumber, IReadOnlyList<FileChangeDto> Changes);

public record UploadFile(Stream Content, string FileName, string ContentType, FileRole Role);
