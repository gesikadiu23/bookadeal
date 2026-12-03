using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

public sealed record SendOffersResult(Guid BatchId, IReadOnlyList<Offer> Sent, int Skipped);

public class OfferService(
    AppDbContext db, StayService stays, BookingService bookings, DealTokenService tokens, SettingsService settings)
{
    /// <summary>
    /// Send the guest's budget as an offer to one or more special deals at once. All offers share a batch:
    /// the first one that becomes a booking supersedes the others.
    /// </summary>
    public async Task<SendOffersResult> SendAsync(int guestId, IReadOnlyList<string> dealTokens, string? message, CancellationToken ct)
    {
        if (dealTokens.Count == 0) throw new AppException("Choose at least one deal.");
        if (dealTokens.Count > 25) throw new AppException("You can send up to 25 offers at once.");

        var tickets = dealTokens.Select(tokens.Read).DistinctBy(t => t.PropertyId).ToList();
        var first = tickets[0];
        if (tickets.Any(t => t.CheckIn != first.CheckIn || t.CheckOut != first.CheckOut))
            throw new AppException("All offers in one go must be for the same dates.");

        var stay = new StayRequest(first.CheckIn, first.CheckOut, first.Rooms, first.Guests);
        stay.Validate();

        var ids = tickets.Select(t => t.PropertyId).ToList();
        var properties = await db.Properties
            .Where(p => ids.Contains(p.Id) && p.Status == PropertyStatus.Active && p.OwnerId != guestId)
            .ToDictionaryAsync(p => p.Id, ct);
        var contexts = await stays.LoadAsync(ids, stay.CheckIn, stay.CheckOut, ct);
        var alreadyOpen = (await db.Offers
                .Where(o => o.GuestId == guestId && ids.Contains(o.PropertyId) &&
                            o.CheckIn == stay.CheckIn && o.CheckOut == stay.CheckOut &&
                            (o.Status == OfferStatus.Pending || o.Status == OfferStatus.Countered))
                .Select(o => o.PropertyId)
                .ToListAsync(ct))
            .ToHashSet();

        var s = await settings.GetAsync(ct);
        var now = DateTime.UtcNow;
        var expires = now.AddHours(s.OfferExpiryHours);
        var checkInStarts = stay.CheckIn.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        if (expires > checkInStarts) expires = checkInStarts;

        var batch = Guid.NewGuid();
        var sent = new List<Offer>();
        foreach (var t in tickets)
        {
            if (!properties.TryGetValue(t.PropertyId, out var p) || alreadyOpen.Contains(p.Id)) continue;
            if (!StayService.IsAvailable(p, contexts[p.Id], stay)) continue;

            var quote = PricingEngine.Quote(p, stay.CheckIn, stay.CheckOut, stay.Rooms, contexts[p.Id].PriceOverrides);
            // Prices may have moved since the search. Only send what the owner's floors still allow.
            if (PricingEngine.Classify(quote, t.Amount) is not (DealKind.Special or DealKind.Instant)) continue;

            var offer = new Offer
            {
                BatchId = batch,
                PropertyId = p.Id,
                Property = p,
                GuestId = guestId,
                CheckIn = stay.CheckIn,
                CheckOut = stay.CheckOut,
                Rooms = stay.Rooms,
                Guests = stay.Guests,
                ListTotal = quote.ListTotal,
                Amount = t.Amount,
                GuestMessage = string.IsNullOrWhiteSpace(message) ? null : message.Trim(),
                ExpiresAt = expires,
                CreatedAt = now,
            };
            db.Offers.Add(offer);
            sent.Add(offer);
        }

        if (sent.Count == 0)
            throw new AppException("These deals are no longer available. Please search again.", StatusCodes.Status409Conflict);

        await db.SaveChangesAsync(ct);
        return new SendOffersResult(batch, sent, tickets.Count - sent.Count);
    }

    public async Task<Offer> LoadForOwnerAsync(int offerId, int ownerId, bool isAdmin, CancellationToken ct)
    {
        var offer = await db.Offers.Include(o => o.Property).Include(o => o.Guest).FirstOrDefaultAsync(o => o.Id == offerId, ct)
                    ?? throw AppException.NotFound("Offer not found.");
        if (offer.Property.OwnerId != ownerId && !isAdmin) throw AppException.Forbidden();
        return offer;
    }

    public async Task<Offer> LoadForGuestAsync(int offerId, int guestId, CancellationToken ct)
    {
        var offer = await db.Offers.Include(o => o.Property).FirstOrDefaultAsync(o => o.Id == offerId, ct)
                    ?? throw AppException.NotFound("Offer not found.");
        if (offer.GuestId != guestId) throw AppException.Forbidden();
        return offer;
    }

    public async Task<Booking> AcceptAsync(Offer offer, CancellationToken ct)
    {
        EnsureStatus(offer, OfferStatus.Pending, "Only pending offers can be accepted.");
        var booking = await bookings.BookFromOfferAsync(offer, offer.Amount, BookingSource.AcceptedOffer, ct);
        offer.Status = OfferStatus.Accepted;
        offer.RespondedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return booking;
    }

    public async Task DeclineAsync(Offer offer, string? message, CancellationToken ct)
    {
        EnsureStatus(offer, OfferStatus.Pending, "Only pending offers can be declined.");
        offer.Status = OfferStatus.Declined;
        offer.OwnerMessage = Clean(message);
        offer.RespondedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task CounterAsync(Offer offer, decimal amount, string? message, CancellationToken ct)
    {
        EnsureStatus(offer, OfferStatus.Pending, "Only pending offers can be countered.");
        if (amount <= offer.Amount) throw new AppException("A counter-offer must be higher than the guest's offer.");
        if (amount >= offer.ListTotal) throw new AppException("A counter-offer must be below your list price.");

        var s = await settings.GetAsync(ct);
        var now = DateTime.UtcNow;
        var expires = now.AddHours(s.OfferExpiryHours);
        var checkInStarts = offer.CheckIn.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        offer.Status = OfferStatus.Countered;
        offer.CounterAmount = Math.Round(amount, 2);
        offer.OwnerMessage = Clean(message);
        offer.RespondedAt = now;
        offer.ExpiresAt = expires < checkInStarts ? expires : checkInStarts;
        await db.SaveChangesAsync(ct);
    }

    public async Task<Booking> AcceptCounterAsync(Offer offer, CancellationToken ct)
    {
        EnsureStatus(offer, OfferStatus.Countered, "There is no counter-offer to accept.");
        var booking = await bookings.BookFromOfferAsync(offer, offer.CounterAmount!.Value, BookingSource.AcceptedCounter, ct);
        offer.Status = OfferStatus.CounterAccepted;
        await db.SaveChangesAsync(ct);
        return booking;
    }

    public async Task DeclineCounterAsync(Offer offer, CancellationToken ct)
    {
        EnsureStatus(offer, OfferStatus.Countered, "There is no counter-offer to decline.");
        offer.Status = OfferStatus.CounterDeclined;
        await db.SaveChangesAsync(ct);
    }

    public async Task WithdrawAsync(Offer offer, CancellationToken ct)
    {
        if (offer.Status is not (OfferStatus.Pending or OfferStatus.Countered))
            throw new AppException("Only open offers can be withdrawn.");
        offer.Status = OfferStatus.Withdrawn;
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Close offers whose response window has passed. Run by <see cref="BackgroundJobs"/>.</summary>
    public static async Task<int> ExpireAsync(AppDbContext db, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        return await db.Offers
            .Where(o => (o.Status == OfferStatus.Pending || o.Status == OfferStatus.Countered) && o.ExpiresAt <= now)
            .ExecuteUpdateAsync(u => u.SetProperty(o => o.Status, OfferStatus.Expired), ct);
    }

    private static void EnsureStatus(Offer offer, OfferStatus expected, string message)
    {
        if (offer.Status == expected && offer.ExpiresAt <= DateTime.UtcNow)
            throw new AppException("This offer has expired.");
        if (offer.Status != expected) throw new AppException(message);
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
}
