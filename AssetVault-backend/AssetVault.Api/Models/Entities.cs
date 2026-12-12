namespace AssetVault.Api.Models;

/// <summary>Тип ассета: трёхмерная модель или текстурный материал.</summary>
public enum AssetKind
{
    Model,
    Material
}

/// <summary>Назначение файла внутри версии ассета.</summary>
public enum FileRole
{
    Model,
    BaseColor,
    Normal,
    Roughness,
    Metallic,
    AmbientOcclusion,
    Other
}

public class Category
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public List<Asset> Assets { get; set; } = [];
}

public class Tag
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public List<Asset> Assets { get; set; } = [];
}

public class Asset
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public AssetKind Kind { get; set; }
    public int CategoryId { get; set; }
    public Category Category { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Номер последней версии. Хранится в ассете, чтобы каталог не вычислял его подзапросом.</summary>
    public int LatestVersionNumber { get; set; }

    public List<AssetVersion> Versions { get; set; } = [];
    public List<Tag> Tags { get; set; } = [];
}

public class AssetVersion
{
    public int Id { get; set; }
    public int AssetId { get; set; }
    public Asset Asset { get; set; } = null!;
    public int Number { get; set; }
    public required string Changelog { get; set; }
    public required string Author { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Хэш PNG-миниатюры в файловом хранилище. Миниатюру формирует клиент после загрузки модели.</summary>
    public string? ThumbnailHash { get; set; }

    /// <summary>Номер версии, из которой выполнен откат (если версия создана восстановлением).</summary>
    public int? RestoredFromNumber { get; set; }

    public List<AssetFile> Files { get; set; } = [];
}

public class AssetFile
{
    public int Id { get; set; }
    public int AssetVersionId { get; set; }
    public AssetVersion AssetVersion { get; set; } = null!;
    public FileRole Role { get; set; }
    public required string FileName { get; set; }
    public required string ContentType { get; set; }
    public long SizeBytes { get; set; }

    /// <summary>SHA-256 содержимого в шестнадцатеричном виде. По нему файл находится в хранилище.</summary>
    public required string Sha256 { get; set; }
}
