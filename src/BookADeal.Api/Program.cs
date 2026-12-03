using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json.Serialization;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Endpoints;
using BookADeal.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// Hosts like Render tell the app which port to listen on.
if (Environment.GetEnvironmentVariable("PORT") is { Length: > 0 } port)
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// ---------- Configuration ----------
var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (jwt.SigningKey.Length < 32)
    throw new InvalidOperationException("Set Jwt:SigningKey (32+ characters) in user secrets or an environment variable.");
builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection("Jwt"));

// ---------- Services ----------
builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlite(builder.Configuration.GetConnectionString("Default")));
// Keys that sign the anonymous special-deal tokens. Kept next to the database (on the Render disk in production)
// so they survive deploys; otherwise every deploy would invalidate deals guests are looking at.
var keysFolder = Directory.CreateDirectory(Path.Combine(builder.Environment.ContentRootPath, "App_Data", "keys"));
builder.Services.AddDataProtection().SetApplicationName("bookadeal").PersistKeysToFileSystem(keysFolder);
builder.Services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddSingleton<DealTokenService>();
builder.Services.AddScoped<SettingsService>();
builder.Services.AddScoped<StayService>();
builder.Services.AddScoped<BookingService>();
builder.Services.AddScoped<OfferService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddHostedService<BackgroundJobs>();

builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
// Outside development, a request that can't be read (broken JSON, a missing required value) would get an empty 400.
// Throwing instead sends it through the exception handler below, which answers with a readable { "error" }.
builder.Services.Configure<Microsoft.AspNetCore.Routing.RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = jwt.Key(),
            NameClaimType = ClaimTypes.Name,
            RoleClaimType = ClaimTypes.Role,
        };
        o.Events = new JwtBearerEvents
        {
            // A suspended account loses access straight away, not when its token runs out.
            OnTokenValidated = async ctx =>
            {
                var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var id = int.TryParse(ctx.Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var n) ? n : 0;
                var user = await db.Users.AsNoTracking().Where(u => u.Id == id).Select(u => new { u.IsSuspended, u.Role }).FirstOrDefaultAsync();
                if (user is null || user.IsSuspended) ctx.Fail("Account unavailable.");
                else if (ctx.Principal?.IsInRole(user.Role.ToString()) != true) ctx.Fail("Role changed. Sign in again.");
            },
        };
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(OwnerEndpoints.Policy, p => p.RequireRole(nameof(UserRole.Owner), nameof(UserRole.Admin)))
    .AddPolicy(AdminEndpoints.Policy, p => p.RequireRole(nameof(UserRole.Admin)));

var app = builder.Build();

// ---------- Database ----------
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    // Migrations update an existing database in place, so deploys keep the data.
    try
    {
        await db.Database.MigrateAsync();
    }
    catch (Microsoft.Data.Sqlite.SqliteException e) when (e.Message.Contains("already exists"))
    {
        throw new InvalidOperationException(
            "This database was created before bookadeal used migrations. Delete it (bookadeal.db) and start again; it will be re-seeded.", e);
    }
    if (app.Configuration.GetValue("Seed:DemoData", true))
    {
        // Outside development the demo accounts never use the password from the source code.
        var password = app.Configuration["Seed:DemoPassword"];
        if (string.IsNullOrWhiteSpace(password))
        {
            password = app.Environment.IsDevelopment() ? SeedData.DemoPassword : Convert.ToBase64String(RandomNumberGenerator.GetBytes(18));
            if (!app.Environment.IsDevelopment())
                app.Logger.LogWarning("Seed:DemoPassword is not set; demo accounts got a random password nobody knows.");
        }
        await SeedData.EnsureSeededAsync(db, scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>(), password);
    }
}

// ---------- Pipeline ----------
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    // Expected failures (wrong password, dates taken…) are answers, not errors: keep them out of the error log.
    SuppressDiagnosticsCallback = c => c.Exception is AppException or BadHttpRequestException,
    ExceptionHandler = async ctx =>
    {
        var error = ctx.Features.Get<IExceptionHandlerFeature>()?.Error;
        var (status, message) = error switch
        {
            AppException a => (a.StatusCode, a.Message),
            BadHttpRequestException b => (b.StatusCode, "Some of the details sent were not valid."),
            _ => (StatusCodes.Status500InternalServerError, "Something went wrong. Please try again."),
        };
        ctx.Response.StatusCode = status;
        await ctx.Response.WriteAsJsonAsync(new { error = message });
    },
});

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(UploadEndpoints.Folder(app.Environment)),
    RequestPath = "/uploads",
});
app.UseAuthentication();
app.UseAuthorization();

app.MapPublicEndpoints();
app.MapGuestEndpoints();
app.MapOwnerEndpoints();
app.MapAdminEndpoints();
app.MapUploadEndpoints();

// The built React app is copied to wwwroot. Any non-API route falls back to it.
app.MapFallback("/api/{**rest}", () => Results.NotFound(new { error = "Not found." }));
app.MapFallbackToFile("index.html");

app.Run();

public partial class Program;
