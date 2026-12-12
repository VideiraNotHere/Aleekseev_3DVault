using System.Text.Json.Serialization;
using AssetVault.Api.Data;
using AssetVault.Api.Services;
using AssetVault.Api.Storage;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddOpenApi();

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));

builder.Services.AddSingleton<IFileStorage, DiskFileStorage>();
builder.Services.AddScoped<IVersionService, VersionService>();
builder.Services.AddScoped<IAssetService, AssetService>();

builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = 512L * 1024 * 1024);
builder.Services.AddResponseCompression(o => o.EnableForHttps = true);

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

// Сжатие ответов уменьшает объём JSON каталога; бинарные файлы GLB и PNG не сжимаются.
app.UseResponseCompression();
app.MapControllers();
app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));

app.Run();

public partial class Program;
