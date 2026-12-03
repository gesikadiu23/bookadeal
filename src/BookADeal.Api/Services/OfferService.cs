using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

public sealed record AutoOfferItem(string Token, Offer Offer);
public sealed record AutoSendResult(Guid BatchId, IReadOnlyList<AutoOfferItem> Items);

/// <summary>
/// Offers on hidden special deals.
/// <list type="number">
/// <item>A signed-in guest's search sends their budget to every owner in the manual-approval range (<see cref="AutoSendAsync"/>).</item>
/// <item>Each owner has a few minutes to accept, decline or counter.</item>
/// <item>Accepting unlocks the stay at that price for the guest for a while; a counter unlocks once the guest takes it.</item>
/// <item>The guest books an unlocked price (<see cref="BookAsync"/>); the rest of that search's offers are closed.</item>
/// </list>
/// </summary>
public class OfferService(
    AppDbContext db, StayService stays, BookingService bookings, DealTokenService tokens, SettingsService settings)
{
    /// <summary>An owner who already got this exact offer recently is not sent it again when the guest searches again.</summary>
    public static readonly TimeSpan ResendCooldown = TimeSpan.FromHours(1);

    public static readonly OfferStatus[] Waiting = [OfferStatus.Pending, OfferStatus.Countered];
    public static readonly OfferStatus[] Unlocked = [OfferStatus.Accepted, OfferStatus.CounterAccepted];
    public static readonly OfferStatus[] Open = [.. Waiting, .. Unlocked];

    /// <summary>
    /// Called when a signed-in guest's search shows hidden special deals: sends their budget to each of those owners.
    /// Idempotent for the same search; a search with another budget, dates or party size replaces the offers no owner
    /// has answered yet (counters and unlocked prices stay open until they expire).
    /// </summary>
    public async Task<AutoSendResult> AutoSendAsync(int guestId, IReadOnlyList<string> dealTokens, CancellationToken ct)
    {
        if (dealTokens.Count == 0) return new AutoSendResult(Guid.Empty, []);
        if (dealTokens.Count > 50) throw new AppException("Too many deals in one search.");

        var tickets = dealTokens.Select(t => (Token: t, Ticket: tokens.Read(t))).ToList();
        var first = tickets[0].Ticket;
        if (tickets.Any(x => x.Ticket.CheckIn != first.CheckIn || x.Ticket.CheckOut != first.CheckOut ||
                             x.Ticket.Rooms != first.Rooms || x.Ticket.Guests != first.Guests || x.Ticket.Amount != first.Amount))
            throw new AppException("These deals come from different searches. Please search again.");

        var stay = new StayRequest(first.CheckIn, first.CheckOut, first.Rooms, first.Guests);
        stay.Validate();
        var amount = first.Amount;
        var now = DateTime.UtcNow;
        await ExpireAsync(db, ct);

        // A new search replaces the guest's offers that owners haven't answered yet. Answers (counters, unlocked
        // prices) stay until they expire, so the guest can still take them.
        await db.Offers
            .Where(o => o.GuestId == guestId && o.Status == OfferStatus.Pending &&
                        !(o.CheckIn == stay.CheckIn && o.CheckOut == stay.CheckOut && o.Rooms == stay.Rooms &&
                          o.Guests == stay.Guests && o.Amount == amount))
            .ExecuteUpdateAsync(u => u.SetProperty(o => o.Status, OfferStatus.Withdrawn), ct);

        var ids = tickets.Select(x => x.Ticket.PropertyId).Distinct().ToList();
        var since = now - ResendCooldown;
        var recent = await db.Offers.Include(o => o.Property).Include(o => o.RoomType)
            .Where(o => o.GuestId == guestId && ids.Contains(o.PropertyId) && o.CreatedAt >= since &&
                        o.CheckIn == stay.CheckIn && o.CheckOut == stay.CheckOut && o.Rooms == stay.Rooms &&
                        o.Guests == stay.Guests && o.Amount == amount)
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync(ct);
        var latest = recent.GroupBy(o => o.PropertyId).ToDictionary(g => g.Key, g => g.First());

        var properties = await db.Properties
            .Where(p => ids.Contains(p.Id) && p.Status == PropertyStatus.Active && p.OwnerId != guestId)
            .ToDictionaryAsync(p => p.Id, ct);
        var roomIds = tickets.Select(x => x.Ticket.RoomTypeId).Distinct().ToList();
        var rooms = await db.RoomTypes.Where(r => roomIds.Contains(r.Id) && !r.IsArchived).ToDictionaryAsync(r => r.Id, ct);
        var contexts = await stays.LoadAsync(roomIds, stay.CheckIn, stay.CheckOut, ct);

        var s = await settings.GetAsync(ct);
        var batch = recent.FirstOrDefault(o => Open.Contains(o.Status))?.BatchId ?? Guid.NewGuid();
        var items = new List<AutoOfferItem>();

        foreach (var (token, t) in tickets)
        {
            if (latest.TryGetValue(t.PropertyId, out var existing))
            {
                items.Add(new AutoOfferItem(token, existing));
                continue;
            }
            if (!properties.TryGetValue(t.PropertyId, out var p)) continue;
            if (!rooms.TryGetValue(t.RoomTypeId, out var room) || room.PropertyId != p.Id) continue;
            if (!StayService.IsAvailable(room, contexts[room.Id], stay)) continue;

            var quote = PricingEngine.Quote(p, room, stay.CheckIn, stay.CheckOut, stay.Rooms, contexts[room.Id].PriceOverrides);
            if (PricingEngine.Classify(quote, amount) != DealKind.Special) continue;

            var offer = new Offer
            {
                BatchId = batch,
                PropertyId = p.Id,
                Property = p,
                RoomTypeId = room.Id,
                RoomType = room,
                GuestId = guestId,
                CheckIn = stay.CheckIn,
                CheckOut = stay.CheckOut,
                Rooms = stay.Rooms,
                Guests = stay.Guests,
                ListTotal = quote.ListTotal,
                Amount = amount,
                CreatedAt = now,
                ExpiresAt = now.AddMinutes(s.OfferResponseMinutes),
            };
            db.Offers.Add(offer);
            latest[p.Id] = offer;
            items.Add(new AutoOfferItem(token, offer));
        }

        await db.SaveChangesAsync(ct);
        return new AutoSendResult(batch, items);
    }

    public async Task<Offer> LoadForOwnerAsync(int offerId, int ownerId, bool isAdmin, CancellationToken ct)
    {
        var offer = await db.Offers.Include(o => o.Property).Include(o => o.RoomType).Include(o => o.Guest).FirstOrDefaultAsync(o => o.Id == offerId, ct)
                    ?? throw AppException.NotFound("Offer not found.");
        if (offer.Property.OwnerId != ownerId && !isAdmin) throw AppException.Forbidden();
        return offer;
    }

    public async Task<Offer> LoadForGuestAsync(int offerId, int guestId, CancellationToken ct)
    {
        var offer = await db.Offers.Include(o => o.Property).Include(o => o.RoomType).FirstOrDefaultAsync(o => o.Id == offerId, ct)
                    ?? throw AppException.NotFound("Offer not found.");
        if (offer.GuestId != guestId) throw AppException.Forbidden();
        return offer;
    }

    /// <summary>Owner says yes: the guest can book the stay at their price until the hold runs out.</summary>
    public async Task AcceptAsync(Offer offer, CancellationToken ct)
    {
        EnsureOpen(offer, "Only offers waiting for you can be accepted.", OfferStatus.Pending);
        await EnsureStillAvailableAsync(offer, ct);
        var s = await settings.GetAsync(ct);
        var now = DateTime.UtcNow;
        offer.Status = OfferStatus.Accepted;
        offer.RespondedAt = now;
        offer.ExpiresAt = now.AddMinutes(s.DealHoldMinutes);
        await db.SaveChangesAsync(ct);
    }

    public async Task DeclineAsync(Offer offer, string? message, CancellationToken ct)
    {
        EnsureOpen(offer, "Only offers waiting for you can be declined.", OfferStatus.Pending);
        offer.Status = OfferStatus.Declined;
        offer.OwnerMessage = Clean(message);
        offer.RespondedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Owner proposes a higher price. The guest can take it until the hold runs out.</summary>
    public async Task CounterAsync(Offer offer, decimal amount, string? message, CancellationToken ct)
    {
        EnsureOpen(offer, "Only offers waiting for you can be countered.", OfferStatus.Pending);
        if (amount <= offer.Amount) throw new AppException("A counter-offer must be higher than the guest's offer.");
        if (amount >= offer.ListTotal) throw new AppException("A counter-offer must be below your list price.");
        await EnsureStillAvailableAsync(offer, ct);

        var s = await settings.GetAsync(ct);
        var now = DateTime.UtcNow;
        offer.Status = OfferStatus.Countered;
        offer.CounterAmount = Math.Round(amount, 2);
        offer.OwnerMessage = Clean(message);
        offer.RespondedAt = now;
        offer.ExpiresAt = now.AddMinutes(s.DealHoldMinutes);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Guest takes the owner's counter: the stay unlocks at the counter price (same deadline).</summary>
    public async Task TakeCounterAsync(Offer offer, CancellationToken ct)
    {
        EnsureOpen(offer, "There is no counter-offer to take.", OfferStatus.Countered);
        offer.Status = OfferStatus.CounterAccepted;
        await db.SaveChangesAsync(ct);
    }

    public async Task DeclineCounterAsync(Offer offer, CancellationToken ct)
    {
        EnsureOpen(offer, "There is no counter-offer to decline.", OfferStatus.Countered);
        offer.Status = OfferStatus.CounterDeclined;
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Guest books an unlocked price. Closes the other offers from the same search.</summary>
    public async Task<Booking> BookAsync(Offer offer, string? note, CancellationToken ct)
    {
        EnsureOpen(offer, "This price isn't unlocked for you (yet).", OfferStatus.Accepted, OfferStatus.CounterAccepted);
        var (amount, source) = offer.Status == OfferStatus.CounterAccepted
            ? (offer.CounterAmount!.Value, BookingSource.AcceptedCounter)
            : (offer.Amount, BookingSource.AcceptedOffer);

        var booking = await bookings.BookFromOfferAsync(offer, amount, source, note, ct);
        offer.Status = OfferStatus.Booked;
        await db.SaveChangesAsync(ct);
        return booking;
    }

    public async Task WithdrawAsync(Offer offer, CancellationToken ct)
    {
        if (!Open.Contains(offer.Status)) throw new AppException("Only open offers can be withdrawn.");
        offer.Status = OfferStatus.Withdrawn;
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Close offers past their deadline: owners who didn't answer in time, and unlocked prices the guest didn't book.
    /// Run by <see cref="BackgroundJobs"/> and before offers are listed, so nobody acts on a stale offer.
    /// </summary>
    public static async Task<int> ExpireAsync(AppDbContext db, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        return await db.Offers
            .Where(o => Open.Contains(o.Status) && o.ExpiresAt <= now)
            .ExecuteUpdateAsync(u => u.SetProperty(o => o.Status, OfferStatus.Expired), ct);
    }

    /// <summary>
    /// Share of answered offers the owner said yes to (counters not counted as yes). Only owner actions set
    /// <see cref="Offer.RespondedAt"/>, so this survives the offer later being booked, superseded or expiring.
    /// </summary>
    public static int AcceptancePercent(IEnumerable<(DateTime? RespondedAt, OfferStatus Status, decimal? CounterAmount)> offers)
    {
        var answered = offers.Where(o => o.RespondedAt is not null).ToList();
        if (answered.Count == 0) return 0;
        var yes = answered.Count(o => o.Status != OfferStatus.Declined && o.CounterAmount is null);
        return (int)Math.Round(yes * 100.0 / answered.Count);
    }

    /// <summary>The price the guest would pay if this offer is (or becomes) unlocked.</summary>
    public static decimal PriceOf(Offer o) =>
        o.Status is OfferStatus.Countered or OfferStatus.CounterAccepted || (o.Status == OfferStatus.Booked && o.CounterAmount is not null)
            ? o.CounterAmount ?? o.Amount
            : o.Amount;

    private async Task EnsureStillAvailableAsync(Offer offer, CancellationToken ct)
    {
        var property = offer.Property ?? await db.Properties.FirstAsync(p => p.Id == offer.PropertyId, ct);
        if (property.Status != PropertyStatus.Active) throw AppException.Conflict("This listing is not live.");
        var room = offer.RoomType ?? await db.RoomTypes.FirstAsync(r => r.Id == offer.RoomTypeId, ct);
        await stays.QuoteAvailableAsync(property, room, new StayRequest(offer.CheckIn, offer.CheckOut, offer.Rooms, offer.Guests), ct);
    }

    private static void EnsureOpen(Offer offer, string message, params OfferStatus[] allowed)
    {
        if (!allowed.Contains(offer.Status)) throw new AppException(message);
        if (offer.ExpiresAt <= DateTime.UtcNow) throw new AppException("This offer has expired.");
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
}
