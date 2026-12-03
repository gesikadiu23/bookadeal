using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using BookADeal.Api.Services;

namespace BookADeal.Api.Contracts;

public static class Mapping
{
    public static UserDto ToDto(this User u) => new(u.Id, u.Email, u.FullName, u.Role);

    public static PropertyRefDto ToRef(this Property p) =>
        new(p.Id, p.Name, p.City, p.Area, p.Type, p.Stars, p.Photos.FirstOrDefault());

    public static AnonymousPropertyDto ToAnonymous(this Property p) =>
        new(p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1));

    public static ReviewDto ToDto(this Review r) =>
        new(r.Id, FirstNameAndInitial(r.Guest?.FullName), r.Score, r.Comment, r.CreatedAt);

    public static BookingDto ToDto(this Booking b, bool includeGuest = false)
    {
        var today = Clock.Today;
        return new BookingDto(
            b.Id, b.Reference, b.Property.ToRef(), b.CheckIn, b.CheckOut, b.CheckOut.DayNumber - b.CheckIn.DayNumber,
            b.Rooms, b.Guests, b.ListTotal, b.PaidTotal, Math.Max(0, b.ListTotal - b.PaidTotal), b.Source, b.Status, b.CreatedAt,
            CanCancel: b.Status == BookingStatus.Confirmed && b.CheckIn > today,
            CanReview: b.Review is null && b.Status != BookingStatus.Cancelled && b.CheckOut <= today,
            Review: b.Review?.ToDto(),
            GuestName: includeGuest ? b.Guest?.FullName : null,
            GuestEmail: includeGuest ? b.Guest?.Email : null,
            GuestNote: includeGuest ? b.GuestNote : null);
    }

    /// <summary>The guest learns which property it is only once the price is unlocked for them, or booked.</summary>
    public static bool IsRevealed(this Offer o) =>
        o.Status is OfferStatus.Accepted or OfferStatus.CounterAccepted or OfferStatus.Booked;

    public static GuestOfferDto ToGuestDto(this Offer o) => new(
        o.Id, o.BatchId, o.Status, o.CheckIn, o.CheckOut, o.CheckOut.DayNumber - o.CheckIn.DayNumber, o.Rooms, o.Guests,
        o.Amount, o.CounterAmount, o.GuestMessage, o.OwnerMessage, o.CreatedAt, o.ExpiresAt, o.RespondedAt, o.BookingId,
        o.Property.ToAnonymous(),
        o.IsRevealed() ? o.Property.ToRef() : null);

    public static LiveOfferDto ToLiveDto(this Offer o)
    {
        var pay = OfferService.PriceOf(o);
        PropertyCardDto? card = null;
        if (o.IsRevealed())
        {
            var p = o.Property;
            card = new PropertyCardDto(
                p.Id, p.Name, p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1), p.ReviewCount,
                Math.Round(p.DistanceFromCenterKm, 1), p.Photos, p.Facilities, p.Tags, Summary(p.Description),
                p.MaxGuestsPerUnit, p.Bedrooms, ResultKind.Instant, o.ListTotal, pay, o.ListTotal - pay,
                PricingEngine.DealLabel(o.ListTotal, pay));
        }
        return new LiveOfferDto(
            o.Id, o.Status, o.CheckIn, o.CheckOut, o.Rooms, o.Guests, o.ListTotal, o.Amount, o.CounterAmount, pay,
            o.ExpiresAt, o.RespondedAt, o.OwnerMessage, o.BookingId, o.Property.ToAnonymous(), card);
    }

    public static OwnerOfferDto ToOwnerDto(this Offer o) => new(
        o.Id, o.Status, o.Property.ToRef(), o.Guest.FullName, o.CheckIn, o.CheckOut, o.CheckOut.DayNumber - o.CheckIn.DayNumber,
        o.Rooms, o.Guests, o.ListTotal, o.Amount,
        o.ListTotal > 0 ? Math.Round((o.ListTotal - o.Amount) / o.ListTotal * 100, 1) : 0,
        o.CounterAmount, o.GuestMessage, o.OwnerMessage, o.CreatedAt, o.ExpiresAt, o.RespondedAt, o.BookingId);

    public static OwnerPropertyDto ToOwnerDto(this Property p, int upcomingBookings, int pendingOffers) => new(
        p.Id, p.Name, p.Type, p.Status, p.Description, p.City, p.Area, p.Address, p.DistanceFromCenterKm, p.Stars,
        p.Rating, p.ReviewCount, p.Units, p.MaxGuestsPerUnit, p.Bedrooms, p.BasePricePerNight,
        p.AutoAcceptDiscountPercent, p.ManualApprovalDiscountPercent, p.Photos, p.Facilities, p.Tags,
        upcomingBookings, pendingOffers, p.CreatedAt);

    public static string Summary(string description, int max = 220)
    {
        if (description.Length <= max) return description;
        var cut = description.LastIndexOf(' ', max);
        return description[..(cut > 0 ? cut : max)] + "…";
    }

    private static string FirstNameAndInitial(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName)) return "Guest";
        var parts = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length == 1 ? parts[0] : $"{parts[0]} {parts[^1][0]}.";
    }
}
