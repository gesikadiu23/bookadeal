using System.Security.Claims;
using BookADeal.Api.Contracts;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using BookADeal.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Endpoints;

public static class OwnerEndpoints
{
    public const string Policy = "Owner";

    public static void MapOwnerEndpoints(this IEndpointRouteBuilder app)
    {
        var owner = app.MapGroup("/api/owner").RequireAuthorization(Policy);

        owner.MapGet("/summary", Summary);

        // ---------- Listings ----------
        owner.MapGet("/properties", async (ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var id = me.UserId();
            var today = Clock.Today;
            var list = await db.Properties.AsNoTracking().Where(p => p.OwnerId == id).OrderByDescending(p => p.CreatedAt).ToListAsync(ct);
            var ids = list.Select(p => p.Id).ToList();
            var upcoming = await db.Bookings.Where(b => ids.Contains(b.PropertyId) && b.Status == BookingStatus.Confirmed && b.CheckOut > today)
                .GroupBy(b => b.PropertyId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            var pending = await db.Offers.Where(o => ids.Contains(o.PropertyId) && o.Status == OfferStatus.Pending)
                .GroupBy(o => o.PropertyId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            return list.Select(p => p.ToOwnerDto(upcoming.GetValueOrDefault(p.Id), pending.GetValueOrDefault(p.Id))).ToList();
        });

        owner.MapGet("/properties/{id:int}", async (int id, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
            (await LoadOwned(db, id, me, ct)).ToOwnerDto(0, 0));

        owner.MapPost("/properties", async (PropertyInput input, ClaimsPrincipal me, AppDbContext db, SettingsService settings, CancellationToken ct) =>
        {
            var p = new Property { Name = "", City = "", OwnerId = me.UserId(), Status = PropertyStatus.PendingReview };
            await Apply(p, input, settings, ct);
            db.Properties.Add(p);
            await db.SaveChangesAsync(ct);
            return p.ToOwnerDto(0, 0);
        });

        owner.MapPut("/properties/{id:int}", async (int id, PropertyInput input, ClaimsPrincipal me, AppDbContext db, SettingsService settings, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            await Apply(p, input, settings, ct);
            await db.SaveChangesAsync(ct);
            return p.ToOwnerDto(0, 0);
        });

        owner.MapPost("/properties/{id:int}/pause", async (int id, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            if (p.Status != PropertyStatus.Active) throw new AppException("Only live listings can be paused.");
            p.Status = PropertyStatus.Paused;
            await db.SaveChangesAsync(ct);
            return p.ToOwnerDto(0, 0);
        });

        owner.MapPost("/properties/{id:int}/resume", async (int id, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            if (p.Status != PropertyStatus.Paused) throw new AppException("Only paused listings can be resumed.");
            p.Status = PropertyStatus.Active;
            await db.SaveChangesAsync(ct);
            return p.ToOwnerDto(0, 0);
        });

        // ---------- Calendar ----------
        owner.MapGet("/properties/{id:int}/calendar", async (int id, DateOnly from, DateOnly to, ClaimsPrincipal me, AppDbContext db, StayService stays, CancellationToken ct) =>
        {
            if (to <= from || to.DayNumber - from.DayNumber > 120) throw new AppException("Choose a range of up to 120 days.");
            var p = await LoadOwned(db, id, me, ct);
            var ctx = (await stays.LoadAsync([p.Id], from, to, ct))[p.Id];
            var days = new List<CalendarDayDto>();
            for (var d = from; d < to; d = d.AddDays(1))
            {
                var hasOverride = ctx.PriceOverrides.TryGetValue(d, out var price);
                days.Add(new CalendarDayDto(d, hasOverride ? price : p.BasePricePerNight, hasOverride,
                    ctx.ClosedNights.Contains(d), ctx.BookedRooms.GetValueOrDefault(d), p.Units));
            }
            return days;
        });

        owner.MapPut("/properties/{id:int}/calendar", async (int id, CalendarUpdateRequest r, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            if (r.To < r.From || r.To.DayNumber - r.From.DayNumber > 366) throw new AppException("Choose a range of up to a year.");
            if (r.Price is <= 0) throw new AppException("Price must be more than zero.");

            var existing = await db.CalendarDays.Where(d => d.PropertyId == p.Id && d.Date >= r.From && d.Date <= r.To)
                .ToDictionaryAsync(d => d.Date, ct);
            for (var d = r.From; d <= r.To; d = d.AddDays(1))
            {
                existing.TryGetValue(d, out var day);
                var price = day?.Price;
                var closed = day?.Closed ?? false;
                if (r.ResetPrice) price = null;
                else if (r.Price is { } newPrice) price = Math.Round(newPrice, 2);
                if (r.Closed is { } newClosed) closed = newClosed;

                // A day back at base price and open needs no row.
                if (price is null && !closed)
                {
                    if (day is not null) db.CalendarDays.Remove(day);
                    continue;
                }
                if (day is null)
                {
                    day = new CalendarDay { PropertyId = p.Id, Date = d };
                    db.CalendarDays.Add(day);
                }
                day.Price = price;
                day.Closed = closed;
            }
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        // ---------- Offers ----------
        owner.MapGet("/offers", async (string? status, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var id = me.UserId();
            var q = db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.Guest).Where(o => o.Property.OwnerId == id);
            if (Enum.TryParse<OfferStatus>(status, true, out var s)) q = q.Where(o => o.Status == s);
            var list = await q.OrderByDescending(o => o.CreatedAt).Take(300).ToListAsync(ct);
            return list.OrderBy(o => o.Status == OfferStatus.Pending ? 0 : 1).ThenByDescending(o => o.CreatedAt)
                .Select(o => o.ToOwnerDto()).ToList();
        });

        owner.MapPost("/offers/{id:int}/accept", async (int id, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForOwnerAsync(id, me.UserId(), me.IsAdmin(), ct);
            await svc.AcceptAsync(offer, ct);
            return offer.ToOwnerDto();
        });

        owner.MapPost("/offers/{id:int}/decline", async (int id, RespondRequest r, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForOwnerAsync(id, me.UserId(), me.IsAdmin(), ct);
            await svc.DeclineAsync(offer, r.Message, ct);
            return offer.ToOwnerDto();
        });

        owner.MapPost("/offers/{id:int}/counter", async (int id, CounterRequest r, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForOwnerAsync(id, me.UserId(), me.IsAdmin(), ct);
            await svc.CounterAsync(offer, r.Amount, r.Message, ct);
            return offer.ToOwnerDto();
        });

        // ---------- Bookings ----------
        owner.MapGet("/bookings", async (string? scope, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var id = me.UserId();
            var today = Clock.Today;
            var q = db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.Guest).Include(b => b.Review)
                .Where(b => b.Property.OwnerId == id);
            q = scope switch
            {
                "upcoming" => q.Where(b => b.Status == BookingStatus.Confirmed && b.CheckOut > today),
                "past" => q.Where(b => b.Status == BookingStatus.Completed || (b.Status == BookingStatus.Confirmed && b.CheckOut <= today)),
                "cancelled" => q.Where(b => b.Status == BookingStatus.Cancelled),
                _ => q,
            };
            var list = await q.OrderBy(b => b.CheckIn).Take(500).ToListAsync(ct);
            return list.Select(b => b.ToDto(includeGuest: true)).ToList();
        });
    }

    private static async Task<OwnerSummaryDto> Summary(ClaimsPrincipal me, AppDbContext db, CancellationToken ct)
    {
        var id = me.UserId();
        var today = Clock.Today;
        var monthStart = new DateOnly(today.Year, today.Month, 1);

        var props = await db.Properties.AsNoTracking().Where(p => p.OwnerId == id).Select(p => new { p.Id, p.Status }).ToListAsync(ct);
        var bookings = await db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.Guest).Include(b => b.Review)
            .Where(b => b.Property.OwnerId == id && b.Status != BookingStatus.Cancelled).ToListAsync(ct);
        var offers = await db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.Guest)
            .Where(o => o.Property.OwnerId == id).OrderByDescending(o => o.CreatedAt).ToListAsync(ct);

        decimal Net(Booking b) => b.PaidTotal - b.CommissionAmount;
        var discounted = bookings.Where(b => b.ListTotal > b.PaidTotal).ToList();
        var decided = offers.Count(o => o.Status is OfferStatus.Accepted or OfferStatus.Declined or OfferStatus.Countered
            or OfferStatus.CounterAccepted or OfferStatus.CounterDeclined);
        var accepted = offers.Count(o => o.Status is OfferStatus.Accepted or OfferStatus.CounterAccepted);

        return new OwnerSummaryDto(
            props.Count,
            props.Count(p => p.Status == PropertyStatus.Active),
            offers.Count(o => o.Status == OfferStatus.Pending),
            bookings.Count(b => b.Status == BookingStatus.Confirmed && b.CheckOut > today),
            bookings.Where(b => b.CheckIn >= monthStart).Sum(Net),
            bookings.Sum(Net),
            discounted.Count == 0 ? 0 : Math.Round(discounted.Average(b => (b.ListTotal - b.PaidTotal) / b.ListTotal * 100), 1),
            decided == 0 ? 0 : (int)Math.Round(accepted * 100.0 / decided),
            bookings.Where(b => b.Status == BookingStatus.Confirmed && b.CheckIn >= today).OrderBy(b => b.CheckIn).Take(5)
                .Select(b => b.ToDto(includeGuest: true)).ToList(),
            offers.Where(o => o.Status == OfferStatus.Pending).Take(5).Select(o => o.ToOwnerDto()).ToList());
    }

    private static async Task<Property> LoadOwned(AppDbContext db, int id, ClaimsPrincipal me, CancellationToken ct)
    {
        var p = await db.Properties.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw AppException.NotFound("Listing not found.");
        if (p.OwnerId != me.UserId() && !me.IsAdmin()) throw AppException.Forbidden();
        return p;
    }

    private static async Task Apply(Property p, PropertyInput i, SettingsService settings, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(i.Name)) throw new AppException("Give your listing a name.");
        if (string.IsNullOrWhiteSpace(i.City)) throw new AppException("Choose a city.");
        if (i.BasePricePerNight <= 0) throw new AppException("Set a nightly price above zero.");
        if (i.Units < 1 || i.MaxGuestsPerUnit < 1 || i.Bedrooms < 0) throw new AppException("Check the rooms and guests numbers.");
        if (i.Stars is < 0 or > 5) throw new AppException("Stars go from 0 to 5.");
        var s = await settings.GetAsync(ct);
        if (PricingEngine.ValidateTiers(i.AutoAcceptDiscountPercent, i.ManualApprovalDiscountPercent, s.MaxDiscountPercent) is { } error)
            throw new AppException(error);

        p.Name = i.Name.Trim();
        p.Type = i.Type;
        p.Description = i.Description.Trim();
        p.City = i.City.Trim();
        p.Area = i.Area.Trim();
        p.Address = i.Address.Trim();
        p.DistanceFromCenterKm = Math.Max(0, i.DistanceFromCenterKm);
        p.Stars = i.Stars;
        p.Units = i.Units;
        p.MaxGuestsPerUnit = i.MaxGuestsPerUnit;
        p.Bedrooms = i.Bedrooms;
        p.BasePricePerNight = Math.Round(i.BasePricePerNight, 2);
        p.AutoAcceptDiscountPercent = i.AutoAcceptDiscountPercent;
        p.ManualApprovalDiscountPercent = i.ManualApprovalDiscountPercent;
        p.Photos = i.Photos.Where(x => !string.IsNullOrWhiteSpace(x)).Take(20).ToList();
        p.Facilities = i.Facilities.Where(Catalog.Facilities.Contains).Distinct().ToList();
        p.Tags = i.Tags.Where(Catalog.Tags.Contains).Distinct().ToList();
    }
}
