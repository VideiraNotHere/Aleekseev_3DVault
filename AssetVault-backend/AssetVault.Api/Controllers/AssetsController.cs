using AssetVault.Api.Dtos;
using AssetVault.Api.Models;
using AssetVault.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace AssetVault.Api.Controllers;

[ApiController]
[Route("api")]
public class AssetsController(IAssetService assets, IVersionService versions, IConfiguration config) : ControllerBase
{
    private long MaxFileBytes => config.GetValue("Storage:MaxFileSizeMb", 100) * 1024L * 1024L;

    [HttpGet("assets")]
    public Task<PagedResult<AssetListItemDto>> Search(
        [FromQuery] string? search, [FromQuery] AssetKind? kind, [FromQuery] int? categoryId,
        [FromQuery] string? tag, [FromQuery] string sort = "updated",
        [FromQuery] int page = 1, [FromQuery] int pageSize = 24) =>
        assets.SearchAsync(search, kind, categoryId, tag, sort, Math.Max(page, 1), Math.Clamp(pageSize, 1, 100));

    [HttpGet("assets/{id:int}")]
    public async Task<ActionResult<AssetDetailsDto>> Get(int id) =>
        await assets.GetAsync(id) is { } asset ? asset : NotFound();

    [HttpPost("assets")]
    [RequestSizeLimit(512 * 1024 * 1024)]
    public async Task<ActionResult<AssetDetailsDto>> Create([FromForm] CreateAssetForm form)
    {
        if (TryReadFiles(form.Files, form.Roles, out var files) is { } error) return error;
        var result = await assets.CreateAsync(form, files);
        return result.Ok ? CreatedAtAction(nameof(Get), new { id = result.Value!.Id }, result.Value) : Problem(result);
    }

    [HttpPut("assets/{id:int}")]
    public async Task<ActionResult<AssetDetailsDto>> Update(int id, UpdateAssetDto dto)
    {
        var result = await assets.UpdateAsync(id, dto);
        return result.Ok ? result.Value! : Problem(result);
    }

    [HttpDelete("assets/{id:int}")]
    public async Task<IActionResult> Delete(int id) => await assets.DeleteAsync(id) ? NoContent() : NotFound();

    [HttpPost("assets/{id:int}/versions")]
    [RequestSizeLimit(512 * 1024 * 1024)]
    public async Task<ActionResult<AssetVersionDto>> CreateVersion(int id, [FromForm] CreateVersionForm form)
    {
        if (TryReadFiles(form.Files, form.Roles, out var files, allowEmpty: form.KeepUnchanged) is { } error) return error;
        var result = await versions.CreateAsync(id, form, files);
        return result.Ok ? StatusCode(StatusCodes.Status201Created, result.Value) : Problem(result);
    }

    [HttpGet("assets/{id:int}/compare")]
    public async Task<ActionResult<VersionComparisonDto>> Compare(int id, [FromQuery] int from, [FromQuery] int to)
    {
        var result = await versions.CompareAsync(id, from, to);
        return result.Ok ? result.Value! : Problem(result);
    }

    [HttpPost("versions/{id:int}/restore")]
    public async Task<ActionResult<AssetVersionDto>> Restore(int id, RestoreVersionDto dto)
    {
        var result = await versions.RestoreAsync(id, dto.Author);
        return result.Ok ? StatusCode(StatusCodes.Status201Created, result.Value) : Problem(result);
    }

    [HttpGet("categories")]
    public Task<List<CategoryDto>> Categories() => assets.GetCategoriesAsync();

    [HttpGet("tags")]
    public Task<List<TagDto>> Tags() => assets.GetTagsAsync();

    private BadRequestObjectResult? TryReadFiles(List<IFormFile> formFiles, List<FileRole> roles,
        out List<UploadFile> files, bool allowEmpty = false)
    {
        files = [];
        if (formFiles.Count != roles.Count)
            return BadRequest(new ProblemDetails { Title = "Each file must have a role", Status = 400 });
        if (formFiles.Count == 0 && !allowEmpty)
            return BadRequest(new ProblemDetails { Title = "At least one file is required", Status = 400 });
        if (formFiles.Any(f => f.Length > MaxFileBytes))
            return BadRequest(new ProblemDetails { Title = $"File size must not exceed {MaxFileBytes / 1024 / 1024} MB", Status = 400 });
        files = formFiles.Select((f, i) => new UploadFile(f.OpenReadStream(), f.FileName, f.ContentType, roles[i])).ToList();
        return null;
    }

    private ActionResult Problem<T>(ServiceResult<T> result) => result.Error == ServiceError.NotFound
        ? NotFound(new ProblemDetails { Title = result.Message, Status = 404 })
        : BadRequest(new ProblemDetails { Title = result.Message, Status = 400 });
}
