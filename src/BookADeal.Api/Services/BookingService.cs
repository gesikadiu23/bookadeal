using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

public class BookingService(AppDbContext db, StayService stays, SettingsService settings)
{
    /// <summary>
    /// Book directly from a search: at list price, or at the guest's budget when it reaches the instant-approval floor.
    /// A budget that only reaches the manual floor cannot book here; that goes through an offer.
    /// </summary>
    public async Task<Booking> BookAsync(
        int guestId, int propertyId, int roomTypeId, StayRequest stay, decimal? budget, string? note, CancellationToken ct)
    {
        stay.Validate();
        var property = await db.Properties.FirstOrDefaultAsync(p => p.Id == propertyId && p.Status == PropertyStatus.Active, ct)
                       ?? throw AppException.NotFound("Property not found.");
        if (property.OwnerId == guestId) throw new AppException("You cannot book your own property.");
        var room = await stays.LoadRoomAsync(propertyId, roomTypeId, ct);

        var quote = await stays.QuoteAvailableAsync(property, room, stay, ct);
        var kind = PricingEngine.Classify(quote, budget);
        // Special and no-match budgets book at list price on the property page.
        var (pay, source) = kind == DealKind.Instant
            ? (budget!.Value, BookingSource.InstantDeal)
            : (quote.ListTotal, BookingSource.ListPrice);

        var booking = await NewBookingAsync(property, room, guestId, stay, quote.ListTotal, pay, source, null, note, ct);
        await db.SaveChangesAsync(ct);
        return booking;
    }

    /// <summary>Book an unlocked offer and close the rest of the offers from the same search.</summary>
    public async Task<Booking> BookFromOfferAsync(Offer offer, decimal amount, BookingSource source, string? note, CancellationToken ct)
    {
        var property = offer.Property ?? await db.Properties.FirstAsync(p => p.Id == offer.PropertyId, ct);
        if (property.Status != PropertyStatus.Active)
            throw AppException.Conflict("This listing is not live, so the offer can't become a booking.");
        var room = offer.RoomType ?? await db.RoomTypes.FirstAsync(r => r.Id == offer.RoomTypeId, ct);
        var stay = new StayRequest(offer.CheckIn, offer.CheckOut, offer.Rooms, offer.Guests);
        var quote = await stays.QuoteAvailableAsync(property, room, stay, ct);

        var booking = await NewBookingAsync(property, room, offer.GuestId, stay, quote.ListTotal, amount, source, offer.Id, note ?? offer.GuestMessage, ct);
        await db.SaveChangesAsync(ct);
        offer.BookingId = booking.Id;

        var siblings = await db.Offers
            .Where(o => o.BatchId == offer.BatchId && o.Id != offer.Id && OfferService.Open.Contains(o.Status))
            .ToListAsync(ct);
        foreach (var s in siblings)
        {
            s.Status = OfferStatus.Superseded;
        }

        await db.SaveChangesAsync(ct);
        return booking;
    }

    public async Task CancelAsync(Booking booking, CancellationToken ct)
    {
        if (booking.Status != BookingStatus.Confirmed) throw new AppException("Only confirmed bookings can be cancelled.");
        if (booking.CheckIn <= Clock.Today) throw new AppException("Bookings cannot be cancelled on or after the check-in date.");
        booking.Status = BookingStatus.Cancelled;
        booking.CancelledAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private async Task<Booking> NewBookingAsync(
        Property property, RoomType room, int guestId, StayRequest stay, decimal listTotal, decimal pay,
        BookingSource source, int? offerId, string? note, CancellationToken ct)
    {
        var commission = (await settings.GetAsync(ct)).CommissionPercent;
        var booking = new Booking
        {
            Reference = References.NewBookingReference(),
            PropertyId = property.Id,
            Property = property,
            RoomTypeId = room.Id,
            RoomType = room,
            GuestId = guestId,
            CheckIn = stay.CheckIn,
            CheckOut = stay.CheckOut,
            Rooms = stay.Rooms,
            Guests = stay.Guests,
            ListTotal = listTotal,
            PaidTotal = pay,
            CommissionAmount = Math.Round(pay * commission / 100m, 2),
            Source = source,
            OfferId = offerId,
            GuestNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
        };
        db.Bookings.Add(booking);
        return booking;
    }
}
