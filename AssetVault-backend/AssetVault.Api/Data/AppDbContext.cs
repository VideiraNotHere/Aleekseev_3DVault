using AssetVault.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AssetVault.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<Asset> Assets => Set<Asset>();
    public DbSet<AssetVersion> AssetVersions => Set<AssetVersion>();
    public DbSet<AssetFile> AssetFiles => Set<AssetFile>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Category>(e =>
        {
            e.Property(c => c.Name).HasMaxLength(64);
            e.HasIndex(c => c.Name).IsUnique();
            e.HasData(
                new Category { Id = 1, Name = "Персонажи" },
                new Category { Id = 2, Name = "Окружение" },
                new Category { Id = 3, Name = "Пропсы" },
                new Category { Id = 4, Name = "Материалы" });
        });

        model.Entity<Tag>(e =>
        {
            e.Property(t => t.Name).HasMaxLength(32);
            e.HasIndex(t => t.Name).IsUnique();
        });

        model.Entity<Asset>(e =>
        {
            e.Property(a => a.Name).HasMaxLength(128);
            e.Property(a => a.Description).HasMaxLength(2000);
            e.Property(a => a.Kind).HasConversion<string>().HasMaxLength(16);
            e.HasIndex(a => a.Name);
            e.HasIndex(a => new { a.Kind, a.UpdatedAt });
            e.HasOne(a => a.Category).WithMany(c => c.Assets).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(a => a.Tags).WithMany(t => t.Assets).UsingEntity("AssetTags");
        });

        model.Entity<AssetVersion>(e =>
        {
            e.Property(v => v.Changelog).HasMaxLength(1000);
            e.Property(v => v.Author).HasMaxLength(64);
            e.Property(v => v.ThumbnailHash).HasMaxLength(64);
            // Номер версии уникален в пределах ассета.
            e.HasIndex(v => new { v.AssetId, v.Number }).IsUnique();
            e.HasOne(v => v.Asset).WithMany(a => a.Versions).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<AssetFile>(e =>
        {
            e.Property(f => f.Role).HasConversion<string>().HasMaxLength(24);
            e.Property(f => f.FileName).HasMaxLength(255);
            e.Property(f => f.ContentType).HasMaxLength(100);
            e.Property(f => f.Sha256).HasMaxLength(64).IsFixedLength();
            e.HasIndex(f => f.Sha256);
            e.HasOne(f => f.AssetVersion).WithMany(v => v.Files).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
