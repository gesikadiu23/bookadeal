using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

/// <summary>Per-room-type facts for a date range: price overrides, closed nights and units already booked.</summary>
public sealed class StayContext
{
    public Dictionary<DateOnly, decimal> PriceOverrides { get; } = [];
    public HashSet<DateOnly> ClosedNights { get; } = [];
    public Dictionary<DateOnly, int> BookedRooms { get; } = [];
}

public sealed record StayRequest(DateOnly CheckIn, DateOnly CheckOut, int Rooms, int Guests)
{
    public int Nights => CheckOut.DayNumber - CheckIn.DayNumber;

    public void Validate()
    {
        if (CheckOut <= CheckIn) throw new AppException("Check-out must be after check-in.");
        if (CheckIn < Clock.Today) throw new AppException("Check-in cannot be in the past.");
        if (Nights > 30) throw new AppException("Stays are limited to 30 nights.");
        if (Rooms is < 1 or > 10) throw new AppException("Choose between 1 and 10 rooms.");
        if (Guests is < 1 or > 40) throw new AppException("Choose between 1 and 40 guests.");
    }
}

public class StayService(AppDbContext db)
{
    /// <summary>Calendar and bookings for these room types over the stay, keyed by room type id.</summary>
    public async Task<Dictionary<int, StayContext>> LoadAsync(
        IReadOnlyCollection<int> roomTypeIds, DateOnly checkIn, DateOnly checkOut, CancellationToken ct = default)
    {
        var result = roomTypeIds.Distinct().ToDictionary(id => id, _ => new StayContext());
        if (result.Count == 0) return result;
        var ids = result.Keys.ToList();

        var days = await db.CalendarDays.AsNoTracking()
            .Where(d => ids.Contains(d.RoomTypeId) && d.Date >= checkIn && d.Date < checkOut)
            .ToListAsync(ct);
        foreach (var d in days)
        {
            var c = result[d.RoomTypeId];
            if (d.Price is { } price) c.PriceOverrides[d.Date] = price;
            if (d.Closed) c.ClosedNights.Add(d.Date);
        }

        var bookings = await db.Bookings.AsNoTracking()
            .Where(b => ids.Contains(b.RoomTypeId) && b.Status != BookingStatus.Cancelled && b.CheckIn < checkOut && b.CheckOut > checkIn)
            .Select(b => new { b.RoomTypeId, b.CheckIn, b.CheckOut, b.Rooms })
            .ToListAsync(ct);
        foreach (var b in bookings)
        {
            var c = result[b.RoomTypeId];
            var from = b.CheckIn > checkIn ? b.CheckIn : checkIn;
            var to = b.CheckOut < checkOut ? b.CheckOut : checkOut;
            for (var d = from; d < to; d = d.AddDays(1))
                c.BookedRooms[d] = c.BookedRooms.GetValueOrDefault(d) + b.Rooms;
        }

        return result;
    }

    /// <summary>The party fits in the units asked for, and that many units are free and open every night.</summary>
    public static bool IsAvailable(RoomType room, StayContext c, StayRequest stay)
    {
        if (room.IsArchived || room.MaxGuests * stay.Rooms < stay.Guests) return false;
        for (var d = stay.CheckIn; d < stay.CheckOut; d = d.AddDays(1))
        {
            if (c.ClosedNights.Contains(d)) return false;
            if (room.Units - c.BookedRooms.GetValueOrDefault(d) < stay.Rooms) return false;
        }
        return true;
    }

    /// <summary>Fewest units left on any night of the stay (for "only 2 left").</summary>
    public static int UnitsLeft(RoomType room, StayContext c, StayRequest stay)
    {
        var left = room.Units;
        for (var d = stay.CheckIn; d < stay.CheckOut; d = d.AddDays(1))
            left = Math.Min(left, c.ClosedNights.Contains(d) ? 0 : room.Units - c.BookedRooms.GetValueOrDefault(d));
        return Math.Max(0, left);
    }

    /// <summary>Quote one room type and check it is free. Throws if it is not bookable for this stay.</summary>
    public async Task<StayQuote> QuoteAvailableAsync(Property p, RoomType room, StayRequest stay, CancellationToken ct = default)
    {
        var ctx = (await LoadAsync([room.Id], stay.CheckIn, stay.CheckOut, ct))[room.Id];
        if (!IsAvailable(room, ctx, stay))
            throw AppException.Conflict($"Sorry, the {room.Name.ToLowerInvariant()} is no longer available for those dates.");
        return PricingEngine.Quote(p, room, stay.CheckIn, stay.CheckOut, stay.Rooms, ctx.PriceOverrides);
    }

    /// <summary>A live listing's room type, or 404.</summary>
    public async Task<RoomType> LoadRoomAsync(int propertyId, int roomTypeId, CancellationToken ct = default) =>
        await db.RoomTypes.FirstOrDefaultAsync(r => r.Id == roomTypeId && r.PropertyId == propertyId && !r.IsArchived, ct)
        ?? throw AppException.NotFound("That room is no longer offered. Pick another one.");
}
