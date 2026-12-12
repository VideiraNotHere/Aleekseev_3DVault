using AssetVault.Api.Services;
using AssetVault.Api.Storage;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace AssetVault.Api.Controllers;

[ApiController]
[Route("api")]
public class FilesController(IVersionService versions, IFileStorage storage) : ControllerBase
{
    /// <summary>
    /// Содержимое файла версии. Записи файлов неизменяемы, поэтому ответ кэшируется
    /// браузером бессрочно, а ETag равен SHA-256 содержимого.
    /// </summary>
    [HttpGet("files/{id:int}/content")]
    public async Task<IActionResult> Content(int id, [FromQuery] bool download = false)
    {
        var file = await versions.FindFileAsync(id);
        if (file == null || !storage.Exists(file.Sha256)) return NotFound();
        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        return PhysicalFile(storage.GetPath(file.Sha256), file.ContentType,
            download ? file.FileName : null, lastModified: null,
            entityTag: new EntityTagHeaderValue($"\"{file.Sha256}\""), enableRangeProcessing: true);
    }

    [HttpGet("versions/{id:int}/thumbnail")]
    public async Task<IActionResult> Thumbnail(int id)
    {
        var version = await versions.FindAsync(id);
        if (version?.ThumbnailHash == null || !storage.Exists(version.ThumbnailHash)) return NotFound();
        Response.Headers.CacheControl = "public, max-age=3600";
        return PhysicalFile(storage.GetPath(version.ThumbnailHash), "image/png",
            lastModified: null, entityTag: new EntityTagHeaderValue($"\"{version.ThumbnailHash}\""));
    }

    /// <summary>Сохраняет PNG-миниатюру версии, сформированную клиентом при просмотре модели.</summary>
    [HttpPut("versions/{id:int}/thumbnail")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    public async Task<IActionResult> SetThumbnail(int id, IFormFile file)
    {
        if (file.ContentType != "image/png") return BadRequest(new ProblemDetails { Title = "Thumbnail must be PNG", Status = 400 });
        await using var stream = file.OpenReadStream();
        return await versions.SetThumbnailAsync(id, stream) ? NoContent() : NotFound();
    }
}
