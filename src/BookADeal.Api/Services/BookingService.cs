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
    public async Task<Booking> BookAsync(int guestId, int propertyId, StayRequest stay, decimal? budget, string? note, CancellationToken ct)
    {
        stay.Validate();
        var property = await db.Properties.FirstOrDefaultAsync(p => p.Id == propertyId && p.Status == PropertyStatus.Active, ct)
                       ?? throw AppException.NotFound("Property not found.");
        if (property.OwnerId == guestId) throw new AppException("You cannot book your own property.");

        var quote = await stays.QuoteAvailableAsync(property, stay, ct);
        var kind = PricingEngine.Classify(quote, budget);
        // Special and no-match budgets book at list price on the property page.
        var (pay, source) = kind == DealKind.Instant
            ? (budget!.Value, BookingSource.InstantDeal)
            : (quote.ListTotal, BookingSource.ListPrice);

        var booking = await NewBookingAsync(property, guestId, stay, quote.ListTotal, pay, source, null, note, ct);
        await db.SaveChangesAsync(ct);
        return booking;
    }

    /// <summary>Turn an accepted offer into a booking and supersede the rest of the guest's batch.</summary>
    public async Task<Booking> BookFromOfferAsync(Offer offer, decimal amount, BookingSource source, CancellationToken ct)
    {
        var property = offer.Property ?? await db.Properties.FirstAsync(p => p.Id == offer.PropertyId, ct);
        if (property.Status != PropertyStatus.Active)
            throw AppException.Conflict("This listing is not live, so the offer can't become a booking.");
        var stay = new StayRequest(offer.CheckIn, offer.CheckOut, offer.Rooms, offer.Guests);
        var quote = await stays.QuoteAvailableAsync(property, stay, ct);

        var booking = await NewBookingAsync(property, offer.GuestId, stay, quote.ListTotal, amount, source, offer.Id, offer.GuestMessage, ct);
        await db.SaveChangesAsync(ct);
        offer.BookingId = booking.Id;

        var now = DateTime.UtcNow;
        var siblings = await db.Offers
            .Where(o => o.BatchId == offer.BatchId && o.Id != offer.Id &&
                        (o.Status == OfferStatus.Pending || o.Status == OfferStatus.Countered))
            .ToListAsync(ct);
        foreach (var s in siblings)
        {
            s.Status = OfferStatus.Superseded;
            s.RespondedAt = now;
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
        Property property, int guestId, StayRequest stay, decimal listTotal, decimal pay,
        BookingSource source, int? offerId, string? note, CancellationToken ct)
    {
        var commission = (await settings.GetAsync(ct)).CommissionPercent;
        var booking = new Booking
        {
            Reference = References.NewBookingReference(),
            PropertyId = property.Id,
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
