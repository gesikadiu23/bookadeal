using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

/// <summary>Per-property facts for a date range: price overrides, closed nights and rooms already booked.</summary>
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
    public async Task<Dictionary<int, StayContext>> LoadAsync(
        IReadOnlyCollection<int> propertyIds, DateOnly checkIn, DateOnly checkOut, CancellationToken ct = default)
    {
        var result = propertyIds.Distinct().ToDictionary(id => id, _ => new StayContext());
        if (result.Count == 0) return result;
        var ids = result.Keys.ToList();

        var days = await db.CalendarDays.AsNoTracking()
            .Where(d => ids.Contains(d.PropertyId) && d.Date >= checkIn && d.Date < checkOut)
            .ToListAsync(ct);
        foreach (var d in days)
        {
            var c = result[d.PropertyId];
            if (d.Price is { } price) c.PriceOverrides[d.Date] = price;
            if (d.Closed) c.ClosedNights.Add(d.Date);
        }

        var bookings = await db.Bookings.AsNoTracking()
            .Where(b => ids.Contains(b.PropertyId) && b.Status != BookingStatus.Cancelled && b.CheckIn < checkOut && b.CheckOut > checkIn)
            .Select(b => new { b.PropertyId, b.CheckIn, b.CheckOut, b.Rooms })
            .ToListAsync(ct);
        foreach (var b in bookings)
        {
            var c = result[b.PropertyId];
            var from = b.CheckIn > checkIn ? b.CheckIn : checkIn;
            var to = b.CheckOut < checkOut ? b.CheckOut : checkOut;
            for (var d = from; d < to; d = d.AddDays(1))
                c.BookedRooms[d] = c.BookedRooms.GetValueOrDefault(d) + b.Rooms;
        }

        return result;
    }

    public static bool IsAvailable(Property p, StayContext c, StayRequest stay)
    {
        if (p.MaxGuestsPerUnit * stay.Rooms < stay.Guests) return false;
        for (var d = stay.CheckIn; d < stay.CheckOut; d = d.AddDays(1))
        {
            if (c.ClosedNights.Contains(d)) return false;
            if (p.Units - c.BookedRooms.GetValueOrDefault(d) < stay.Rooms) return false;
        }
        return true;
    }

    /// <summary>Quote one property and check it is free. Throws if it is not bookable for this stay.</summary>
    public async Task<StayQuote> QuoteAvailableAsync(Property p, StayRequest stay, CancellationToken ct = default)
    {
        var ctx = (await LoadAsync([p.Id], stay.CheckIn, stay.CheckOut, ct))[p.Id];
        if (!IsAvailable(p, ctx, stay))
            throw AppException.Conflict("Sorry, this property is no longer available for those dates.");
        return PricingEngine.Quote(p, stay.CheckIn, stay.CheckOut, stay.Rooms, ctx.PriceOverrides);
    }
}
