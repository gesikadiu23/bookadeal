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
            var list = await db.Properties.AsNoTracking().Include(p => p.RoomTypes)
                .Where(p => p.OwnerId == id).OrderByDescending(p => p.CreatedAt).ToListAsync(ct);
            var ids = list.Select(p => p.Id).ToList();
            var upcoming = await db.Bookings.Where(b => ids.Contains(b.PropertyId) && b.Status == BookingStatus.Confirmed && b.CheckOut > today)
                .GroupBy(b => b.PropertyId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            var pending = await db.Offers.Where(o => ids.Contains(o.PropertyId) && o.Status == OfferStatus.Pending)
                .GroupBy(o => o.PropertyId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            return list.Select(p => p.ToOwnerDto(upcoming.GetValueOrDefault(p.Id), pending.GetValueOrDefault(p.Id))).ToList();
        });

        owner.MapGet("/properties/{id:int}", async (int id, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
            (await LoadOwned(db, id, me, ct)).ToOwnerDto(0, 0));

        // New listings go live straight away. Admins can still pause or suspend them.
        owner.MapPost("/properties", async (PropertyInput input, ClaimsPrincipal me, AppDbContext db, SettingsService settings, CancellationToken ct) =>
        {
            var p = new Property { Name = "", City = "", OwnerId = me.UserId(), Status = PropertyStatus.Active };
            await Apply(db, p, input, settings, ct);
            db.Properties.Add(p);
            await db.SaveChangesAsync(ct);
            return p.ToOwnerDto(0, 0);
        });

        owner.MapPut("/properties/{id:int}", async (int id, PropertyInput input, ClaimsPrincipal me, AppDbContext db, SettingsService settings, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            // Removing room types declines their open offers; that and the save succeed or fail together.
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await Apply(db, p, input, settings, ct);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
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
        owner.MapGet("/properties/{id:int}/calendar", async (int id, int roomTypeId, DateOnly from, DateOnly to, ClaimsPrincipal me, AppDbContext db, StayService stays, CancellationToken ct) =>
        {
            if (to <= from || to.DayNumber - from.DayNumber > 120) throw new AppException("Choose a range of up to 120 days.");
            var p = await LoadOwned(db, id, me, ct);
            var room = OwnedRoom(p, roomTypeId);
            var ctx = (await stays.LoadAsync([room.Id], from, to, ct))[room.Id];
            var days = new List<CalendarDayDto>();
            for (var d = from; d < to; d = d.AddDays(1))
            {
                var hasOverride = ctx.PriceOverrides.TryGetValue(d, out var price);
                days.Add(new CalendarDayDto(d, hasOverride ? price : PricingEngine.NightlyPrice(room, d), hasOverride,
                    ctx.ClosedNights.Contains(d), ctx.BookedRooms.GetValueOrDefault(d), room.Units));
            }
            return days;
        });

        owner.MapPut("/properties/{id:int}/calendar", async (int id, CalendarUpdateRequest r, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var p = await LoadOwned(db, id, me, ct);
            var room = OwnedRoom(p, r.RoomTypeId);
            if (r.To < r.From || r.To.DayNumber - r.From.DayNumber > 366) throw new AppException("Choose a range of up to a year.");
            if (r.Price is <= 0) throw new AppException("Price must be more than zero.");

            var existing = await db.CalendarDays.Where(d => d.RoomTypeId == room.Id && d.Date >= r.From && d.Date <= r.To)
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
                    day = new CalendarDay { PropertyId = p.Id, RoomTypeId = room.Id, Date = d };
                    db.CalendarDays.Add(day);
                }
                day.Price = price;
                day.Closed = closed;
            }
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        // ---------- Offers ----------
        // The host portal polls this: owners have only a few minutes to answer.
        owner.MapGet("/offers", async (string? status, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            await OfferService.ExpireAsync(db, ct);
            var id = me.UserId();
            var q = db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.RoomType).Include(o => o.Guest).Where(o => o.Property.OwnerId == id);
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
            var q = db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.RoomType).Include(b => b.Guest).Include(b => b.Review)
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

        await OfferService.ExpireAsync(db, ct);
        var props = await db.Properties.AsNoTracking().Where(p => p.OwnerId == id).Select(p => new { p.Id, p.Status }).ToListAsync(ct);
        var bookings = await db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.RoomType).Include(b => b.Guest).Include(b => b.Review)
            .Where(b => b.Property.OwnerId == id && b.Status != BookingStatus.Cancelled).ToListAsync(ct);
        var offers = await db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.RoomType).Include(o => o.Guest)
            .Where(o => o.Property.OwnerId == id).OrderByDescending(o => o.CreatedAt).ToListAsync(ct);

        decimal Net(Booking b) => b.PaidTotal - b.CommissionAmount;
        var discounted = bookings.Where(b => b.ListTotal > b.PaidTotal).ToList();

        return new OwnerSummaryDto(
            props.Count,
            props.Count(p => p.Status == PropertyStatus.Active),
            offers.Count(o => o.Status == OfferStatus.Pending),
            bookings.Count(b => b.Status == BookingStatus.Confirmed && b.CheckOut > today),
            bookings.Where(b => b.CheckIn >= monthStart).Sum(Net),
            bookings.Sum(Net),
            discounted.Count == 0 ? 0 : Math.Round(discounted.Average(b => (b.ListTotal - b.PaidTotal) / b.ListTotal * 100), 1),
            OfferService.AcceptancePercent(offers.Select(o => (o.RespondedAt, o.Status, o.CounterAmount))),
            bookings.Where(b => b.Status == BookingStatus.Confirmed && b.CheckIn >= today).OrderBy(b => b.CheckIn).Take(5)
                .Select(b => b.ToDto(includeGuest: true)).ToList(),
            offers.Where(o => o.Status == OfferStatus.Pending).Take(5).Select(o => o.ToOwnerDto()).ToList());
    }

    private static async Task<Property> LoadOwned(AppDbContext db, int id, ClaimsPrincipal me, CancellationToken ct)
    {
        var p = await db.Properties.Include(x => x.RoomTypes).FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw AppException.NotFound("Listing not found.");
        if (p.OwnerId != me.UserId() && !me.IsAdmin()) throw AppException.Forbidden();
        return p;
    }

    private static RoomType OwnedRoom(Property p, int roomTypeId) =>
        p.RoomTypes.FirstOrDefault(r => r.Id == roomTypeId && !r.IsArchived) ?? throw AppException.NotFound("Room type not found.");

    private const int MaxRoomTypes = 20;

    private static async Task Apply(AppDbContext db, Property p, PropertyInput i, SettingsService settings, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(i.Name)) throw new AppException("Give your listing a name.");
        if (string.IsNullOrWhiteSpace(i.City)) throw new AppException("Choose a city.");
        if (i.Stars is < 0 or > 5) throw new AppException("Stars go from 0 to 5.");
        if (i.Latitude is not { } lat || i.Longitude is not { } lng) throw new AppException("Pin your property on the map.");
        if (lat is < -90 or > 90 || lng is < -180 or > 180) throw new AppException("That map position isn't valid. Drop the pin again.");
        var s = await settings.GetAsync(ct);
        if (PricingEngine.ValidateTiers(i.AutoAcceptDiscountPercent, i.ManualApprovalDiscountPercent, s.MaxDiscountPercent) is { } error)
            throw new AppException(error);
        ValidateRooms(i.RoomTypes);

        p.Name = i.Name.Trim();
        p.Type = i.Type;
        p.Description = i.Description.Trim();
        p.City = i.City.Trim();
        p.Area = i.Area.Trim();
        p.Address = i.Address.Trim();
        p.DistanceFromCenterKm = Math.Max(0, i.DistanceFromCenterKm);
        // Six decimals is about 10 cm: plenty for a map pin.
        p.Latitude = Math.Round(lat, 6);
        p.Longitude = Math.Round(lng, 6);
        p.Stars = i.Stars;
        p.AutoAcceptDiscountPercent = i.AutoAcceptDiscountPercent;
        p.ManualApprovalDiscountPercent = i.ManualApprovalDiscountPercent;
        p.Photos = i.Photos.Where(x => !string.IsNullOrWhiteSpace(x)).Take(20).ToList();
        p.Facilities = i.Facilities.Where(Catalog.Facilities.Contains).Distinct().ToList();
        p.Tags = i.Tags.Where(Catalog.Tags.Contains).Distinct().ToList();
        await ApplyRoomsAsync(db, p, i.RoomTypes, ct);
    }

    private static void ValidateRooms(IReadOnlyList<RoomTypeInput>? rooms)
    {
        if (rooms is null || rooms.Count == 0) throw new AppException("Add at least one room type.");
        if (rooms.Count > MaxRoomTypes) throw new AppException($"A listing can have up to {MaxRoomTypes} room types.");
        foreach (var r in rooms)
        {
            var name = string.IsNullOrWhiteSpace(r.Name) ? "A room type" : r.Name.Trim();
            if (string.IsNullOrWhiteSpace(r.Name)) throw new AppException("Give every room type a name, e.g. \"Double room\".");
            if (r.Units < 1 || r.Units > 500) throw new AppException($"{name}: set how many you have (1 to 500).");
            if (r.MaxGuests is < 1 or > 40) throw new AppException($"{name}: allow between 1 and 40 guests.");
            if (r.Bedrooms is < 0 or > 20) throw new AppException($"{name}: check the number of bedrooms.");
            if (r.BasePricePerNight <= 0) throw new AppException($"{name}: set a nightly price above zero.");
            if (r.WeekendPricePerNight is <= 0) throw new AppException($"{name}: set a weekend price above zero, or leave it empty.");
        }
        var duplicate = rooms.GroupBy(r => r.Name.Trim(), StringComparer.OrdinalIgnoreCase).FirstOrDefault(g => g.Count() > 1);
        if (duplicate is not null) throw new AppException($"Two room types are called \"{duplicate.Key}\". Give each a different name.");
    }

    /// <summary>
    /// Room types sent with an id are updated, new ones added, and the ones left out removed. A removed room type
    /// that bookings or offers refer to is archived instead, so their history stays readable.
    /// </summary>
    private static async Task ApplyRoomsAsync(AppDbContext db, Property p, IReadOnlyList<RoomTypeInput> input, CancellationToken ct)
    {
        var current = p.RoomTypes.Where(r => !r.IsArchived).ToDictionary(r => r.Id);
        foreach (var id in input.Where(r => r.Id is > 0).Select(r => r.Id!.Value))
            if (!current.ContainsKey(id)) throw new AppException("One of the room types no longer exists. Reload the page and try again.");

        for (var k = 0; k < input.Count; k++)
        {
            var r = input[k];
            var room = r.Id is > 0 ? current[r.Id.Value] : new RoomType { Name = "" };
            room.Name = r.Name.Trim();
            room.Description = (r.Description ?? "").Trim();
            room.Units = r.Units;
            room.MaxGuests = r.MaxGuests;
            room.Bedrooms = r.Bedrooms;
            room.BasePricePerNight = Math.Round(r.BasePricePerNight, 2);
            room.WeekendPricePerNight = r.WeekendPricePerNight is { } weekend ? Math.Round(weekend, 2) : null;
            room.SortOrder = k;
            if (room.Id == 0) p.RoomTypes.Add(room);
        }

        var kept = input.Where(r => r.Id is > 0).Select(r => r.Id!.Value).ToHashSet();
        var removed = current.Values.Where(r => !kept.Contains(r.Id)).ToList();
        if (removed.Count == 0) return;
        var ids = removed.Select(r => r.Id).ToList();
        var today = Clock.Today;
        if (await db.Bookings.AnyAsync(b => ids.Contains(b.RoomTypeId) && b.Status == BookingStatus.Confirmed && b.CheckOut > today, ct))
            throw new AppException("A room type you removed has upcoming bookings. Close its dates in the calendar instead.");
        var referenced = (await db.Bookings.Where(b => ids.Contains(b.RoomTypeId)).Select(b => b.RoomTypeId)
                .Concat(db.Offers.Where(o => ids.Contains(o.RoomTypeId)).Select(o => o.RoomTypeId))
                .Distinct().ToListAsync(ct)).ToHashSet();
        await db.Offers.Where(o => ids.Contains(o.RoomTypeId) && OfferService.Open.Contains(o.Status))
            .ExecuteUpdateAsync(u => u
                .SetProperty(o => o.Status, OfferStatus.Declined)
                .SetProperty(o => o.OwnerMessage, "This room is no longer offered."), ct);
        foreach (var room in removed)
        {
            if (referenced.Contains(room.Id)) room.IsArchived = true;
            else db.RoomTypes.Remove(room);   // its calendar days go with it (cascade)
        }
    }
}
