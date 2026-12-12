using AssetVault.Api.Data;
using AssetVault.Api.Dtos;
using AssetVault.Api.Models;
using AssetVault.Api.Storage;
using Microsoft.EntityFrameworkCore;

namespace AssetVault.Api.Services;

public interface IVersionService
{
    Task<List<AssetFile>> StoreFilesAsync(IReadOnlyList<UploadFile> files);
    Task<ServiceResult<AssetVersionDto>> CreateAsync(int assetId, CreateVersionForm form, IReadOnlyList<UploadFile> files);
    Task<ServiceResult<AssetVersionDto>> RestoreAsync(int versionId, string author);
    Task<ServiceResult<VersionComparisonDto>> CompareAsync(int assetId, int fromNumber, int toNumber);
    Task<bool> SetThumbnailAsync(int versionId, Stream png);
    Task<AssetVersion?> FindAsync(int versionId);
    Task<AssetFile?> FindFileAsync(int fileId);
}

public class VersionService(AppDbContext db, IFileStorage storage) : IVersionService
{
    public async Task<List<AssetFile>> StoreFilesAsync(IReadOnlyList<UploadFile> files)
    {
        var result = new List<AssetFile>();
        foreach (var file in files)
        {
            var blob = await storage.SaveAsync(file.Content);
            result.Add(new AssetFile
            {
                Role = file.Role,
                FileName = Path.GetFileName(file.FileName),
                ContentType = UploadRules.ContentTypeFor(file.FileName),
                SizeBytes = blob.SizeBytes,
                Sha256 = blob.Sha256
            });
        }
        return result;
    }

    public async Task<ServiceResult<AssetVersionDto>> CreateAsync(int assetId, CreateVersionForm form, IReadOnlyList<UploadFile> files)
    {
        var asset = await db.Assets.FirstOrDefaultAsync(a => a.Id == assetId);
        if (asset == null) return ServiceResult<AssetVersionDto>.NotFound("Asset not found");

        var previous = await db.AssetVersions.Include(v => v.Files)
            .FirstAsync(v => v.AssetId == assetId && v.Number == asset.LatestVersionNumber);

        var newFiles = await StoreFilesAsync(files);
        if (form.KeepUnchanged)
        {
            // Файлы ролей, которые не заменены, переносятся из предыдущей версии.
            // Копируется только запись в базе: содержимое уже лежит в хранилище под тем же хэшем.
            var replacedRoles = newFiles.Select(f => f.Role).Where(r => r != FileRole.Other).ToHashSet();
            newFiles.AddRange(previous.Files
                .Where(f => f.Role == FileRole.Other ? newFiles.All(n => n.FileName != f.FileName) : !replacedRoles.Contains(f.Role))
                .Select(CopyFile));
        }

        var error = UploadRules.Validate(asset.Kind, newFiles.Select(f => (f.Role, f.FileName)).ToList());
        if (error != null) return ServiceResult<AssetVersionDto>.Invalid(error);
        if (SameContent(previous.Files, newFiles))
            return ServiceResult<AssetVersionDto>.Invalid("Files are identical to the latest version");

        var version = new AssetVersion
        {
            AssetId = assetId,
            Number = asset.LatestVersionNumber + 1,
            Changelog = form.Changelog.Trim(),
            Author = form.Author.Trim(),
            Files = newFiles
        };
        return await SaveNewVersionAsync(asset, version);
    }

    public async Task<ServiceResult<AssetVersionDto>> RestoreAsync(int versionId, string author)
    {
        var source = await db.AssetVersions.Include(v => v.Files).Include(v => v.Asset)
            .FirstOrDefaultAsync(v => v.Id == versionId);
        if (source == null) return ServiceResult<AssetVersionDto>.NotFound("Version not found");
        if (source.Number == source.Asset.LatestVersionNumber)
            return ServiceResult<AssetVersionDto>.Invalid("This version is already the latest");

        // Откат не изменяет историю: создаётся новая версия с тем же набором файлов.
        var version = new AssetVersion
        {
            AssetId = source.AssetId,
            Number = source.Asset.LatestVersionNumber + 1,
            Changelog = $"Восстановлена версия v{source.Number}",
            Author = author.Trim(),
            RestoredFromNumber = source.Number,
            ThumbnailHash = source.ThumbnailHash,
            Files = source.Files.Select(CopyFile).ToList()
        };
        return await SaveNewVersionAsync(source.Asset, version);
    }

    public async Task<ServiceResult<VersionComparisonDto>> CompareAsync(int assetId, int fromNumber, int toNumber)
    {
        var pair = await db.AssetVersions.AsNoTracking().Include(v => v.Files)
            .Where(v => v.AssetId == assetId && (v.Number == fromNumber || v.Number == toNumber))
            .ToListAsync();
        var from = pair.FirstOrDefault(v => v.Number == fromNumber);
        var to = pair.FirstOrDefault(v => v.Number == toNumber);
        if (from == null || to == null) return ServiceResult<VersionComparisonDto>.NotFound("Version not found");

        // Файлы сопоставляются по роли (для роли Other — по имени), а изменение определяется по SHA-256.
        static string Key(AssetFile f) => f.Role == FileRole.Other ? $"Other:{f.FileName}" : f.Role.ToString();
        var fromMap = from.Files.ToDictionary(Key);
        var toMap = to.Files.ToDictionary(Key);
        var changes = fromMap.Keys.Union(toMap.Keys)
            .Select(key =>
            {
                fromMap.TryGetValue(key, out var a);
                toMap.TryGetValue(key, out var b);
                var status = a == null ? ChangeStatus.Added
                    : b == null ? ChangeStatus.Removed
                    : a.Sha256 == b.Sha256 ? ChangeStatus.Unchanged
                    : ChangeStatus.Modified;
                return new FileChangeDto((a ?? b)!.Role, status,
                    a == null ? null : UploadRules.ToDto(a), b == null ? null : UploadRules.ToDto(b));
            })
            .OrderBy(c => c.Role)
            .ToList();
        return ServiceResult<VersionComparisonDto>.Success(new VersionComparisonDto(assetId, fromNumber, toNumber, changes));
    }

    public async Task<bool> SetThumbnailAsync(int versionId, Stream png)
    {
        var version = await db.AssetVersions.FindAsync(versionId);
        if (version == null) return false;
        var blob = await storage.SaveAsync(png);
        version.ThumbnailHash = blob.Sha256;
        await db.SaveChangesAsync();
        return true;
    }

    public Task<AssetVersion?> FindAsync(int versionId) =>
        db.AssetVersions.AsNoTracking().FirstOrDefaultAsync(v => v.Id == versionId);

    public Task<AssetFile?> FindFileAsync(int fileId) =>
        db.AssetFiles.AsNoTracking().FirstOrDefaultAsync(f => f.Id == fileId);

    private async Task<ServiceResult<AssetVersionDto>> SaveNewVersionAsync(Asset asset, AssetVersion version)
    {
        db.AssetVersions.Add(version);
        asset.LatestVersionNumber = version.Number;
        asset.UpdatedAt = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Уникальный индекс (AssetId, Number) не позволил двум параллельным загрузкам получить один номер.
            return ServiceResult<AssetVersionDto>.Invalid("Another version was uploaded at the same time, retry");
        }
        return ServiceResult<AssetVersionDto>.Success(ToDto(version));
    }

    private static AssetFile CopyFile(AssetFile f) => new()
    {
        Role = f.Role,
        FileName = f.FileName,
        ContentType = f.ContentType,
        SizeBytes = f.SizeBytes,
        Sha256 = f.Sha256
    };

    private static bool SameContent(IEnumerable<AssetFile> a, IEnumerable<AssetFile> b) =>
        a.Select(f => $"{f.Role}:{f.Sha256}").Order().SequenceEqual(b.Select(f => $"{f.Role}:{f.Sha256}").Order());

    public static AssetVersionDto ToDto(AssetVersion v) => new(
        v.Id, v.Number, v.Changelog, v.Author, v.CreatedAt, v.ThumbnailHash != null, v.RestoredFromNumber,
        v.Files.Sum(f => f.SizeBytes),
        v.Files.OrderBy(f => f.Role).Select(UploadRules.ToDto).ToList());
}
