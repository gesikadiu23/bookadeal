using System.Security.Claims;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

/// <summary>An expected failure with a message the user can read. Turned into <c>{ "error": "..." }</c>.</summary>
public sealed class AppException(string message, int statusCode = StatusCodes.Status400BadRequest) : Exception(message)
{
    public int StatusCode { get; } = statusCode;

    public static AppException NotFound(string what = "Not found") => new(what, StatusCodes.Status404NotFound);
    public static AppException Forbidden(string what = "You do not have access to this.") => new(what, StatusCodes.Status403Forbidden);
    public static AppException Conflict(string what) => new(what, StatusCodes.Status409Conflict);
}

public static class ClaimsExtensions
{
    public static int UserId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new AppException("Sign in required.", StatusCodes.Status401Unauthorized);

    public static bool IsAdmin(this ClaimsPrincipal user) => user.IsInRole(nameof(UserRole.Admin));
}

public class SettingsService(AppDbContext db)
{
    public async Task<PlatformSettings> GetAsync(CancellationToken ct = default) =>
        await db.Settings.FirstOrDefaultAsync(ct) ?? new PlatformSettings();
}

public static class Clock
{
    /// <summary>
    /// The platform's time zone. All properties are in Albania (CET/CEST). Slim Linux images can lack time zone data,
    /// so fall back to the Windows name and finally to a fixed UTC+1.
    /// </summary>
    public static readonly TimeZoneInfo Zone = FindZone();

    /// <summary>Today in the platform's time zone.</summary>
    public static DateOnly Today => LocalDay(DateTime.UtcNow);

    public static DateOnly LocalDay(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Zone));

    private static TimeZoneInfo FindZone()
    {
        foreach (var id in new[] { "Europe/Tirane", "Central European Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
            catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException) { }
        }
        return TimeZoneInfo.CreateCustomTimeZone("CET", TimeSpan.FromHours(1), "CET", "CET");
    }
}

public static class References
{
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public static string NewBookingReference() =>
        "BAD-" + new string(Enumerable.Range(0, 6).Select(_ => Alphabet[Random.Shared.Next(Alphabet.Length)]).ToArray());
}
