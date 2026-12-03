using System.Security.Claims;
using BookADeal.Api.Contracts;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Endpoints;

public static class AdminEndpoints
{
    public const string Policy = "Admin";

    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin").RequireAuthorization(Policy);

        admin.MapGet("/stats", Stats);

        // ---------- Users ----------
        admin.MapGet("/users", async (string? q, string? role, AppDbContext db, CancellationToken ct) =>
        {
            var users = db.Users.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim().ToLower();
                users = users.Where(u => u.Email.ToLower().Contains(term) || u.FullName.ToLower().Contains(term));
            }
            if (Enum.TryParse<UserRole>(role, true, out var r)) users = users.Where(u => u.Role == r);
            return await users.OrderByDescending(u => u.CreatedAt).Take(500)
                .Select(u => new AdminUserDto(u.Id, u.Email, u.FullName, u.Role, u.IsSuspended, u.CreatedAt,
                    u.Properties.Count, db.Bookings.Count(b => b.GuestId == u.Id)))
                .ToListAsync(ct);
        });

        admin.MapPut("/users/{id:int}", async (int id, AdminUserUpdate r, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var user = await db.Users.FindAsync([id], ct) ?? throw AppException.NotFound("User not found.");
            if (user.Id == me.UserId() && (r.IsSuspended == true || (r.Role is { } newRole && newRole != UserRole.Admin)))
                throw new AppException("You cannot suspend or demote your own account.");
            if (r.Role is { } role) user.Role = role;
            if (r.IsSuspended is { } suspended) user.IsSuspended = suspended;
            await db.SaveChangesAsync(ct);
            if (user.IsSuspended)
            {
                // A suspended guest's open offers are withdrawn so owners can't turn them into bookings.
                await db.Offers.Where(o => o.GuestId == id && (o.Status == OfferStatus.Pending || o.Status == OfferStatus.Countered))
                    .ExecuteUpdateAsync(u => u.SetProperty(o => o.Status, OfferStatus.Withdrawn), ct);
            }
            return new AdminUserDto(user.Id, user.Email, user.FullName, user.Role, user.IsSuspended, user.CreatedAt,
                await db.Properties.CountAsync(p => p.OwnerId == id, ct), await db.Bookings.CountAsync(b => b.GuestId == id, ct));
        });

        // ---------- Properties ----------
        admin.MapGet("/properties", async (string? q, string? status, AppDbContext db, CancellationToken ct) =>
        {
            var props = db.Properties.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim().ToLower();
                props = props.Where(p => p.Name.ToLower().Contains(term) || p.City.ToLower().Contains(term) || p.Owner.Email.ToLower().Contains(term));
            }
            if (Enum.TryParse<PropertyStatus>(status, true, out var s)) props = props.Where(p => p.Status == s);
            var list = await props.Include(p => p.Owner)
                .OrderBy(p => p.Status == PropertyStatus.PendingReview ? 0 : 1).ThenByDescending(p => p.CreatedAt)
                .Take(500).ToListAsync(ct);
            var ids = list.Select(p => p.Id).ToList();
            var counts = await db.Bookings.Where(b => ids.Contains(b.PropertyId)).GroupBy(b => b.PropertyId)
                .Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            return list.Select(p => new AdminPropertyDto(
                p.Id, p.Name, p.Type, p.Status, p.City, p.Area, p.Owner.FullName, p.Owner.Email, p.Stars, Math.Round(p.Rating, 1),
                p.BasePricePerNight, p.AutoAcceptDiscountPercent, p.ManualApprovalDiscountPercent, p.Photos.FirstOrDefault(),
                p.CreatedAt, counts.GetValueOrDefault(p.Id))).ToList();
        });

        admin.MapPost("/properties/{id:int}/status", async (int id, StatusUpdate r, AppDbContext db, CancellationToken ct) =>
        {
            var p = await db.Properties.FindAsync([id], ct) ?? throw AppException.NotFound("Property not found.");
            p.Status = r.Status;
            await db.SaveChangesAsync(ct);
            if (r.Status == PropertyStatus.Suspended)
            {
                // Guests waiting on a suspended listing get a clear answer instead of an offer that can never be accepted.
                await db.Offers.Where(o => o.PropertyId == id && (o.Status == OfferStatus.Pending || o.Status == OfferStatus.Countered))
                    .ExecuteUpdateAsync(u => u
                        .SetProperty(o => o.Status, OfferStatus.Declined)
                        .SetProperty(o => o.OwnerMessage, "This listing is no longer available."), ct);
            }
            return Results.NoContent();
        });

        // ---------- Bookings and offers ----------
        admin.MapGet("/bookings", async (string? status, string? q, AppDbContext db, CancellationToken ct) =>
        {
            var bookings = db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.Guest).Include(b => b.Review).AsQueryable();
            if (Enum.TryParse<BookingStatus>(status, true, out var s)) bookings = bookings.Where(b => b.Status == s);
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim().ToLower();
                bookings = bookings.Where(b => b.Reference.ToLower().Contains(term) || b.Guest.Email.ToLower().Contains(term) || b.Property.Name.ToLower().Contains(term));
            }
            var list = await bookings.OrderByDescending(b => b.CreatedAt).Take(500).ToListAsync(ct);
            return list.Select(b => b.ToDto(includeGuest: true)).ToList();
        });

        admin.MapPost("/bookings/{id:int}/cancel", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var b = await db.Bookings.Include(x => x.Property).Include(x => x.Guest).Include(x => x.Review).FirstOrDefaultAsync(x => x.Id == id, ct)
                    ?? throw AppException.NotFound("Booking not found.");
            if (b.Status != BookingStatus.Confirmed) throw new AppException("Only confirmed bookings can be cancelled.");
            b.Status = BookingStatus.Cancelled;
            b.CancelledAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return b.ToDto(includeGuest: true);
        });

        admin.MapGet("/offers", async (string? status, AppDbContext db, CancellationToken ct) =>
        {
            var offers = db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.Guest).AsQueryable();
            if (Enum.TryParse<OfferStatus>(status, true, out var s)) offers = offers.Where(o => o.Status == s);
            var list = await offers.OrderByDescending(o => o.CreatedAt).Take(500).ToListAsync(ct);
            return list.Select(o => o.ToOwnerDto()).ToList();
        });

        // ---------- Settings ----------
        admin.MapGet("/settings", async (SettingsService s, CancellationToken ct) =>
        {
            var x = await s.GetAsync(ct);
            return new SettingsDto(x.CommissionPercent, x.OfferExpiryHours, x.MaxDiscountPercent);
        });

        admin.MapPut("/settings", async (SettingsDto r, AppDbContext db, CancellationToken ct) =>
        {
            if (r.CommissionPercent is < 0 or > 50) throw new AppException("Commission must be between 0% and 50%.");
            if (r.OfferExpiryHours is < 1 or > 168) throw new AppException("Offers can stay open from 1 hour to 7 days.");
            if (r.MaxDiscountPercent is < 0 or > 90) throw new AppException("The maximum discount must be between 0% and 90%.");
            var x = await db.Settings.FirstOrDefaultAsync(ct);
            if (x is null) db.Settings.Add(x = new PlatformSettings());
            x.CommissionPercent = r.CommissionPercent;
            x.OfferExpiryHours = r.OfferExpiryHours;
            x.MaxDiscountPercent = r.MaxDiscountPercent;
            await db.SaveChangesAsync(ct);
            return r;
        });
    }

    private static async Task<AdminStatsDto> Stats(AppDbContext db, CancellationToken ct)
    {
        var users = await db.Users.AsNoTracking().Select(u => u.Role).ToListAsync(ct);
        var props = await db.Properties.AsNoTracking().Select(p => p.Status).ToListAsync(ct);
        var bookings = await db.Bookings.AsNoTracking().Where(b => b.Status != BookingStatus.Cancelled)
            .Select(b => new { b.ListTotal, b.PaidTotal, b.CommissionAmount, b.Source, b.CreatedAt }).ToListAsync(ct);
        var offers = await db.Offers.AsNoTracking().Select(o => o.Status).ToListAsync(ct);

        var discounted = bookings.Where(b => b.ListTotal > b.PaidTotal).ToList();
        var decided = offers.Count(s => s is OfferStatus.Accepted or OfferStatus.Declined or OfferStatus.Countered
            or OfferStatus.CounterAccepted or OfferStatus.CounterDeclined);
        var accepted = offers.Count(s => s is OfferStatus.Accepted or OfferStatus.CounterAccepted);

        // Bucket by the platform's local day (Tirana), like every other date on the site.
        var tz = TimeZoneInfo.FindSystemTimeZoneById("Europe/Tirane");
        DateOnly LocalDay(DateTime utc) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), tz));
        var today = Clock.Today;
        var last30 = Enumerable.Range(0, 30).Select(i => today.AddDays(i - 29)).Select(d =>
        {
            var day = bookings.Where(b => LocalDay(b.CreatedAt) == d).ToList();
            return new DailyPointDto(d, day.Count, day.Sum(b => b.PaidTotal));
        }).ToList();

        return new AdminStatsDto(
            users.Count, users.Count(r => r == UserRole.Guest), users.Count(r => r == UserRole.Owner),
            props.Count, props.Count(s => s == PropertyStatus.Active), props.Count(s => s == PropertyStatus.PendingReview),
            bookings.Count, bookings.Sum(b => b.PaidTotal), bookings.Sum(b => b.CommissionAmount),
            discounted.Count == 0 ? 0 : Math.Round(discounted.Average(b => (b.ListTotal - b.PaidTotal) / b.ListTotal * 100), 1),
            offers.Count, offers.Count(s => s is OfferStatus.Pending or OfferStatus.Countered),
            decided == 0 ? 0 : (int)Math.Round(accepted * 100.0 / decided),
            Enum.GetValues<BookingSource>().ToDictionary(s => s.ToString(), s => bookings.Count(b => b.Source == s)),
            last30);
    }
}
