using AssetVault.Api.Data;
using AssetVault.Api.Dtos;
using AssetVault.Api.Models;
using AssetVault.Api.Storage;
using Microsoft.EntityFrameworkCore;

namespace AssetVault.Api.Services;

public interface IAssetService
{
    Task<PagedResult<AssetListItemDto>> SearchAsync(string? search, AssetKind? kind, int? categoryId, string? tag,
        string sort, int page, int pageSize);
    Task<AssetDetailsDto?> GetAsync(int id);
    Task<ServiceResult<AssetDetailsDto>> CreateAsync(CreateAssetForm form, IReadOnlyList<UploadFile> files);
    Task<ServiceResult<AssetDetailsDto>> UpdateAsync(int id, UpdateAssetDto dto);
    Task<bool> DeleteAsync(int id);
    Task<List<CategoryDto>> GetCategoriesAsync();
    Task<List<TagDto>> GetTagsAsync();
}

public class AssetService(AppDbContext db, IFileStorage storage, IVersionService versions) : IAssetService
{
    public async Task<PagedResult<AssetListItemDto>> SearchAsync(string? search, AssetKind? kind, int? categoryId,
        string? tag, string sort, int page, int pageSize)
    {
        var query = db.Assets.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim()}%";
            query = query.Where(a => EF.Functions.ILike(a.Name, pattern)
                                     || (a.Description != null && EF.Functions.ILike(a.Description, pattern))
                                     || a.Tags.Any(t => EF.Functions.ILike(t.Name, pattern)));
        }
        if (kind.HasValue) query = query.Where(a => a.Kind == kind);
        if (categoryId.HasValue) query = query.Where(a => a.CategoryId == categoryId);
        if (!string.IsNullOrWhiteSpace(tag)) query = query.Where(a => a.Tags.Any(t => t.Name == tag.ToLower()));

        query = sort switch
        {
            "name" => query.OrderBy(a => a.Name),
            "versions" => query.OrderByDescending(a => a.LatestVersionNumber).ThenBy(a => a.Name),
            _ => query.OrderByDescending(a => a.UpdatedAt)
        };

        var total = await query.CountAsync();
        // Проекция выбирает только поля, нужные карточке каталога: файлы и история версий не загружаются.
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                a.Id, a.Name, a.Kind, Category = a.Category.Name, a.UpdatedAt, a.LatestVersionNumber,
                Tags = a.Tags.OrderBy(t => t.Name).Select(t => t.Name).ToList(),
                Latest = a.Versions.Where(v => v.Number == a.LatestVersionNumber)
                    .Select(v => new { v.Id, v.ThumbnailHash, Size = v.Files.Sum(f => f.SizeBytes) })
                    .FirstOrDefault()
            })
            .ToListAsync();

        return new PagedResult<AssetListItemDto>(
            items.Select(a => new AssetListItemDto(a.Id, a.Name, a.Kind, a.Category, a.Tags, a.LatestVersionNumber,
                a.Latest?.Id, a.Latest?.ThumbnailHash != null, a.Latest?.Size ?? 0, a.UpdatedAt)).ToList(),
            total, page, pageSize);
    }

    public async Task<AssetDetailsDto?> GetAsync(int id)
    {
        var asset = await db.Assets.AsNoTracking()
            .Include(a => a.Category)
            .Include(a => a.Tags)
            .Include(a => a.Versions).ThenInclude(v => v.Files)
            .AsSplitQuery()
            .FirstOrDefaultAsync(a => a.Id == id);
        return asset == null ? null : ToDetails(asset);
    }

    public async Task<ServiceResult<AssetDetailsDto>> CreateAsync(CreateAssetForm form, IReadOnlyList<UploadFile> files)
    {
        var error = UploadRules.Validate(form.Kind, files.Select(f => (f.Role, f.FileName)).ToList());
        if (error != null) return ServiceResult<AssetDetailsDto>.Invalid(error);
        if (!await db.Categories.AnyAsync(c => c.Id == form.CategoryId))
            return ServiceResult<AssetDetailsDto>.Invalid("Category does not exist");

        var asset = new Asset
        {
            Name = form.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(form.Description) ? null : form.Description.Trim(),
            Kind = form.Kind,
            CategoryId = form.CategoryId,
            Tags = await ResolveTagsAsync(UploadRules.ParseTags(form.Tags)),
            LatestVersionNumber = 1
        };
        var version = new AssetVersion
        {
            Number = 1,
            Changelog = string.IsNullOrWhiteSpace(form.Changelog) ? "Первая версия" : form.Changelog.Trim(),
            Author = form.Author.Trim(),
            Files = await versions.StoreFilesAsync(files)
        };
        asset.Versions.Add(version);
        db.Assets.Add(asset);
        await db.SaveChangesAsync();
        return ServiceResult<AssetDetailsDto>.Success((await GetAsync(asset.Id))!);
    }

    public async Task<ServiceResult<AssetDetailsDto>> UpdateAsync(int id, UpdateAssetDto dto)
    {
        var asset = await db.Assets.Include(a => a.Tags).FirstOrDefaultAsync(a => a.Id == id);
        if (asset == null) return ServiceResult<AssetDetailsDto>.NotFound();
        if (!await db.Categories.AnyAsync(c => c.Id == dto.CategoryId))
            return ServiceResult<AssetDetailsDto>.Invalid("Category does not exist");

        asset.Name = dto.Name.Trim();
        asset.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        asset.CategoryId = dto.CategoryId;
        asset.Tags = await ResolveTagsAsync(UploadRules.ParseTags(string.Join(',', dto.Tags)));
        asset.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return ServiceResult<AssetDetailsDto>.Success((await GetAsync(id))!);
    }

    public async Task<bool> DeleteAsync(int id)
    {
        var asset = await db.Assets.Include(a => a.Versions).ThenInclude(v => v.Files).FirstOrDefaultAsync(a => a.Id == id);
        if (asset == null) return false;
        var hashes = asset.Versions.SelectMany(v => v.Files.Select(f => f.Sha256))
            .Concat(asset.Versions.Where(v => v.ThumbnailHash != null).Select(v => v.ThumbnailHash!))
            .Distinct()
            .ToList();
        db.Assets.Remove(asset);
        await db.SaveChangesAsync();

        // Файл удаляется с диска, только если на него не ссылается ни одна оставшаяся версия.
        foreach (var hash in hashes)
        {
            var used = await db.AssetFiles.AnyAsync(f => f.Sha256 == hash)
                       || await db.AssetVersions.AnyAsync(v => v.ThumbnailHash == hash);
            if (!used) storage.Delete(hash);
        }
        return true;
    }

    public Task<List<CategoryDto>> GetCategoriesAsync() =>
        db.Categories.AsNoTracking().OrderBy(c => c.Id)
            .Select(c => new CategoryDto(c.Id, c.Name, c.Assets.Count)).ToListAsync();

    public Task<List<TagDto>> GetTagsAsync() =>
        db.Tags.AsNoTracking().Where(t => t.Assets.Any()).OrderByDescending(t => t.Assets.Count).ThenBy(t => t.Name)
            .Select(t => new TagDto(t.Id, t.Name, t.Assets.Count)).ToListAsync();

    private async Task<List<Tag>> ResolveTagsAsync(List<string> names)
    {
        var existing = await db.Tags.Where(t => names.Contains(t.Name)).ToListAsync();
        var created = names.Except(existing.Select(t => t.Name)).Select(n => new Tag { Name = n });
        return [.. existing, .. created];
    }

    public static AssetDetailsDto ToDetails(Asset a) => new(
        a.Id, a.Name, a.Description, a.Kind, a.CategoryId, a.Category.Name,
        a.Tags.Select(t => t.Name).OrderBy(t => t).ToList(),
        a.CreatedAt, a.UpdatedAt, a.LatestVersionNumber,
        a.Versions.OrderByDescending(v => v.Number).Select(VersionService.ToDto).ToList());
}
