namespace BookADeal.Api.Endpoints;

public static class UploadEndpoints
{
    private static readonly Dictionary<string, string> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp",
    };

    private const long MaxBytes = 8 * 1024 * 1024;

    /// <summary>Where listing photos are stored, outside wwwroot so a front-end build never wipes them.</summary>
    public static string Folder(IWebHostEnvironment env)
    {
        var dir = Path.Combine(env.ContentRootPath, "App_Data", "uploads");
        Directory.CreateDirectory(dir);
        return dir;
    }

    /// <summary>Stores listing photos on disk and serves them from /uploads. Swap for blob storage in production.</summary>
    public static void MapUploadEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/uploads", async (IFormFile file, IWebHostEnvironment env, CancellationToken ct) =>
        {
            if (file.Length is 0 or > MaxBytes)
                return Results.BadRequest(new { error = "Photos must be smaller than 8 MB." });
            if (!Allowed.TryGetValue(file.ContentType, out var ext))
                return Results.BadRequest(new { error = "Upload a JPG, PNG or WebP image." });

            var dir = Folder(env);
            var name = $"{Guid.NewGuid():N}{ext}";
            await using (var stream = File.Create(Path.Combine(dir, name)))
                await file.CopyToAsync(stream, ct);

            return Results.Ok(new { url = $"/uploads/{name}" });
        })
        .RequireAuthorization(OwnerEndpoints.Policy)
        .DisableAntiforgery();
    }
}
