using System.Text;
using AssetVault.Api.Data;
using AssetVault.Api.Dtos;
using AssetVault.Api.Models;
using AssetVault.Api.Services;
using AssetVault.Api.Storage;
using Microsoft.EntityFrameworkCore;

namespace AssetVault.Tests;

public class VersioningTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), $"assetvault-tests-{Guid.NewGuid():N}");
    private readonly AppDbContext _db;
    private readonly DiskFileStorage _storage;
    private readonly VersionService _versions;
    private readonly AssetService _assets;

    public VersioningTests()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _db = new AppDbContext(options);
        _db.Database.EnsureCreated();
        _storage = new DiskFileStorage(_root);
        _versions = new VersionService(_db, _storage);
        _assets = new AssetService(_db, _storage, _versions);
    }

    public void Dispose()
    {
        _db.Dispose();
        Directory.Delete(_root, true);
    }

    private static UploadFile File(string name, string content, FileRole role) =>
        new(new MemoryStream(Encoding.UTF8.GetBytes(content)), name, "application/octet-stream", role);

    private async Task<AssetDetailsDto> CreateCrateAsync()
    {
        var form = new CreateAssetForm { Name = "Ящик", Kind = AssetKind.Model, CategoryId = 3, Author = "tester", Tags = "Дерево, props" };
        var result = await _assets.CreateAsync(form, [File("crate.glb", "mesh-v1", FileRole.Model), File("crate.png", "tex-v1", FileRole.BaseColor)]);
        Assert.True(result.Ok, result.Message);
        return result.Value!;
    }

    [Fact]
    public async Task CreateAsset_CreatesFirstVersionWithNormalizedTags()
    {
        var asset = await CreateCrateAsync();
        Assert.Equal(1, asset.LatestVersion);
        Assert.Equal(["props", "дерево"], asset.Tags);
        Assert.Equal(2, asset.Versions.Single().Files.Count);
    }

    [Fact]
    public async Task NewVersion_KeepsUnchangedFilesAndIncrementsNumber()
    {
        var asset = await CreateCrateAsync();
        var result = await _versions.CreateAsync(asset.Id,
            new CreateVersionForm { Changelog = "Новая текстура", Author = "tester" },
            [File("crate_v2.png", "tex-v2", FileRole.BaseColor)]);

        Assert.True(result.Ok, result.Message);
        Assert.Equal(2, result.Value!.Number);
        var model = result.Value.Files.Single(f => f.Role == FileRole.Model);
        Assert.Equal(asset.Versions[0].Files.Single(f => f.Role == FileRole.Model).Sha256, model.Sha256);
    }

    [Fact]
    public async Task IdenticalFilesAreStoredOnce()
    {
        var asset = await CreateCrateAsync();
        await _versions.CreateAsync(asset.Id, new CreateVersionForm { Changelog = "v2", Author = "t" },
            [File("crate.png", "tex-v2", FileRole.BaseColor)]);
        // Три записи модели и текстур в базе, но на диске только три уникальных содержимых.
        var blobs = Directory.GetFiles(_root, "*", SearchOption.AllDirectories);
        Assert.Equal(3, blobs.Length);
        Assert.Equal(4, await _db.AssetFiles.CountAsync());
    }

    [Fact]
    public async Task UploadingSameFilesAgain_IsRejected()
    {
        var asset = await CreateCrateAsync();
        var result = await _versions.CreateAsync(asset.Id, new CreateVersionForm { Changelog = "dup", Author = "t" },
            [File("crate.glb", "mesh-v1", FileRole.Model)]);
        Assert.Equal(ServiceError.Invalid, result.Error);
    }

    [Fact]
    public async Task Compare_DetectsModifiedAndUnchangedFiles()
    {
        var asset = await CreateCrateAsync();
        await _versions.CreateAsync(asset.Id, new CreateVersionForm { Changelog = "v2", Author = "t" },
            [File("crate.glb", "mesh-v2", FileRole.Model), File("crate_n.png", "normal", FileRole.Normal)]);

        var diff = (await _versions.CompareAsync(asset.Id, 1, 2)).Value!;
        Assert.Equal(ChangeStatus.Modified, diff.Changes.Single(c => c.Role == FileRole.Model).Status);
        Assert.Equal(ChangeStatus.Unchanged, diff.Changes.Single(c => c.Role == FileRole.BaseColor).Status);
        Assert.Equal(ChangeStatus.Added, diff.Changes.Single(c => c.Role == FileRole.Normal).Status);
    }

    [Fact]
    public async Task Restore_CreatesNewVersionWithOldFiles()
    {
        var asset = await CreateCrateAsync();
        await _versions.CreateAsync(asset.Id, new CreateVersionForm { Changelog = "v2", Author = "t" },
            [File("crate.glb", "mesh-v2", FileRole.Model)]);
        var v1 = await _db.AssetVersions.Include(v => v.Files).SingleAsync(v => v.AssetId == asset.Id && v.Number == 1);

        var restored = await _versions.RestoreAsync(v1.Id, "t");

        Assert.True(restored.Ok);
        Assert.Equal(3, restored.Value!.Number);
        Assert.Equal(1, restored.Value.RestoredFromNumber);
        Assert.Equal(v1.Files.Select(f => f.Sha256).Order(), restored.Value.Files.Select(f => f.Sha256).Order());
    }

    [Theory]
    [InlineData(AssetKind.Model, "texture.png", FileRole.BaseColor, "must contain a model")]
    [InlineData(AssetKind.Material, "brick.png", FileRole.Normal, "base color")]
    [InlineData(AssetKind.Model, "model.fbx", FileRole.Model, "GLB")]
    public void Validation_RejectsInvalidComposition(AssetKind kind, string name, FileRole role, string expected)
    {
        var error = UploadRules.Validate(kind, [(role, name)]);
        Assert.NotNull(error);
        Assert.Contains(expected, error);
    }
}
