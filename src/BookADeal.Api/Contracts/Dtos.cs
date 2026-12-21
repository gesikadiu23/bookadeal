using BookADeal.Api.Domain;

namespace BookADeal.Api.Contracts;

// ---------- Auth ----------
public record RegisterRequest(string FullName, string Email, string Password, bool AsOwner);
public record LoginRequest(string Email, string Password);
public record UserDto(int Id, string Email, string FullName, UserRole Role);
public record AuthResponse(string Token, UserDto User);

// ---------- Catalogue ----------
public record MetaDto(
    IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags, IReadOnlyList<string> Types, IReadOnlyList<string> Cities,
    decimal MaxDiscountPercent, int OfferResponseMinutes, int DealHoldMinutes, IReadOnlyList<CityPointDto> CityCenters);
/// <summary>Where a city's listings are, roughly: the middle of their map pins. Used to centre maps on a city.</summary>
public record CityPointDto(string City, double Latitude, double Longitude);
/// <param name="Gallery">Cover photos of the city's listings, best rated first, for the home page carousel.</param>
public record DestinationDto(string City, string Country, int PropertyCount, decimal FromPrice, string? Image, IReadOnlyList<string> Tags, IReadOnlyList<string> Gallery);

// ---------- Search ----------
public enum ResultKind { Standard, Instant }

public record PropertyCardDto(
    int Id, string Name, PropertyType Type, string City, string Area, int Stars, double Rating, int ReviewCount,
    double DistanceKm, IReadOnlyList<string> Photos, IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags,
    string Summary, int MaxGuestsPerUnit, int Bedrooms,
    ResultKind Kind, decimal ListTotal, decimal PayTotal, decimal Savings, string? DealLabel,
    double? Latitude, double? Longitude,
    int RoomTypeId, string RoomTypeName, int RoomTypeCount, int UnitsLeft);
// A card shows one room type: the cheapest within 5% of the budget, else the best one the budget gets instantly.
// MaxGuestsPerUnit, Bedrooms and the prices are that room type's. RoomTypeCount says how many kinds the listing has.

/// <summary>
/// An anonymous special deal: no name, photos, description or id. <see cref="Token"/> is all the guest needs to send an offer.
/// The map position is only approximate (rounded to about a kilometre), so the pin can't give the property away.
/// </summary>
public record SpecialDealDto(
    string Token, PropertyType Type, string City, string Area, int Stars, double Rating, int ReviewCount,
    double DistanceKm, IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags, int Bedrooms,
    decimal OfferTotal, int SavePercentAtLeast, double? ApproxLatitude, double? ApproxLongitude, string RoomTypeName);

public record SearchResponse(
    string? City, DateOnly CheckIn, DateOnly CheckOut, int Nights, int Rooms, int Guests, decimal? Budget,
    IReadOnlyList<PropertyCardDto> WithinBudget,
    IReadOnlyList<PropertyCardDto> InstantDeals,
    IReadOnlyList<SpecialDealDto> SpecialDeals,
    int TotalCount, decimal MaxListTotal);

// ---------- Property page ----------
public record NightDto(DateOnly Date, decimal Price);
public record QuoteDto(
    bool Available, IReadOnlyList<NightDto> Nights, int Rooms, decimal ListTotal, decimal PayTotal, ResultKind Kind, decimal Savings,
    string? DealLabel, int UnitsLeft);
/// <param name="Quote">For the dates asked about, when there are any. Null in the host portal.</param>
public record RoomTypeDto(
    int Id, string Name, string Description, int Units, int MaxGuests, int Bedrooms,
    decimal BasePricePerNight, decimal? WeekendPricePerNight, QuoteDto? Quote);
public record ReviewDto(int Id, string GuestName, int Score, string Comment, DateTime CreatedAt);
public record PropertyDetailDto(
    int Id, string Name, PropertyType Type, string Description, string City, string Country, string Area, string Address,
    double DistanceKm, int Stars, double Rating, int ReviewCount, decimal FromPrice, double? Latitude, double? Longitude,
    IReadOnlyList<string> Photos, IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags,
    string HostName, IReadOnlyList<ReviewDto> Reviews, IReadOnlyList<RoomTypeDto> RoomTypes);

// ---------- Bookings ----------
public record CreateBookingRequest(int PropertyId, int RoomTypeId, DateOnly CheckIn, DateOnly CheckOut, int Rooms, int Guests, decimal? Budget, string? Note);
public record PropertyRefDto(int Id, string Name, string City, string Area, PropertyType Type, int Stars, string? Photo);
public record BookingDto(
    int Id, string Reference, PropertyRefDto Property, string RoomTypeName, DateOnly CheckIn, DateOnly CheckOut, int Nights, int Rooms, int Guests,
    decimal ListTotal, decimal PaidTotal, decimal Savings, BookingSource Source, BookingStatus Status, DateTime CreatedAt,
    bool CanCancel, bool CanReview, ReviewDto? Review, string? GuestName, string? GuestEmail, string? GuestNote);
public record CreateReviewRequest(int Score, string Comment);

// ---------- Offers ----------
/// <summary>The special-deal tokens from one search; the server sends the guest's budget to those owners.</summary>
public record AutoOffersRequest(IReadOnlyList<string> Tokens);
public record AutoOfferItemDto(string Token, LiveOfferDto Offer);
public record AutoOffersResponse(Guid BatchId, IReadOnlyList<AutoOfferItemDto> Items);
public record BookOfferRequest(string? Note);

/// <summary>Anonymous view of the property behind an offer, until the price is unlocked. The room type's name gives nothing away.</summary>
public record AnonymousPropertyDto(PropertyType Type, string City, string Area, int Stars, double Rating, string RoomTypeName);

/// <summary>
/// An offer as the guest sees it while it plays out. <see cref="Property"/> is only filled once the price is unlocked
/// (accepted, counter taken) or booked. <see cref="PayTotal"/> is what the guest would pay: their offer, or the counter.
/// </summary>
public record LiveOfferDto(
    int Id, OfferStatus Status, DateOnly CheckIn, DateOnly CheckOut, int Rooms, int Guests,
    decimal ListTotal, decimal Amount, decimal? CounterAmount, decimal PayTotal, DateTime ExpiresAt, DateTime? RespondedAt,
    string? OwnerMessage, int? BookingId, AnonymousPropertyDto Anonymous, PropertyCardDto? Property);

public record GuestOfferDto(
    int Id, Guid BatchId, OfferStatus Status, DateOnly CheckIn, DateOnly CheckOut, int Nights, int Rooms, int Guests,
    decimal Amount, decimal? CounterAmount, string? GuestMessage, string? OwnerMessage,
    DateTime CreatedAt, DateTime ExpiresAt, DateTime? RespondedAt, int? BookingId,
    AnonymousPropertyDto Anonymous, PropertyRefDto? Property);

public record OwnerOfferDto(
    int Id, OfferStatus Status, PropertyRefDto Property, string RoomTypeName, string GuestName, DateOnly CheckIn, DateOnly CheckOut, int Nights,
    int Rooms, int Guests, decimal ListTotal, decimal Amount, decimal DiscountPercent, decimal? CounterAmount,
    string? GuestMessage, string? OwnerMessage, DateTime CreatedAt, DateTime ExpiresAt, DateTime? RespondedAt, int? BookingId);
public record RespondRequest(string? Message);
public record CounterRequest(decimal Amount, string? Message);

// ---------- Owner ----------
public record PropertyInput(
    string Name, PropertyType Type, string Description, string City, string Area, string Address, double DistanceFromCenterKm,
    int Stars, decimal AutoAcceptDiscountPercent, decimal ManualApprovalDiscountPercent,
    IReadOnlyList<string> Photos, IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags,
    IReadOnlyList<RoomTypeInput> RoomTypes, double? Latitude = null, double? Longitude = null);

/// <param name="Id">An existing room type of this listing to update; null for a new one. Room types left out are removed.</param>
public record RoomTypeInput(
    int? Id, string Name, string? Description, int Units, int MaxGuests, int Bedrooms,
    decimal BasePricePerNight, decimal? WeekendPricePerNight);

public record OwnerPropertyDto(
    int Id, string Name, PropertyType Type, PropertyStatus Status, string Description, string City, string Area, string Address,
    double DistanceFromCenterKm, int Stars, double Rating, int ReviewCount,
    decimal AutoAcceptDiscountPercent, decimal ManualApprovalDiscountPercent,
    IReadOnlyList<string> Photos, IReadOnlyList<string> Facilities, IReadOnlyList<string> Tags,
    int UpcomingBookings, int PendingOffers, DateTime CreatedAt,
    double? Latitude, double? Longitude, IReadOnlyList<RoomTypeDto> RoomTypes, decimal FromPrice);

public record CalendarDayDto(DateOnly Date, decimal Price, bool IsOverride, bool Closed, int BookedRooms, int Units);
public record CalendarUpdateRequest(int RoomTypeId, DateOnly From, DateOnly To, decimal? Price, bool ResetPrice, bool? Closed);

public record OwnerSummaryDto(
    int Listings, int ActiveListings, int PendingOffers, int UpcomingBookings, decimal RevenueThisMonth,
    decimal RevenueTotal, decimal AverageDiscountPercent, int OffersAcceptedPercent,
    IReadOnlyList<BookingDto> NextArrivals, IReadOnlyList<OwnerOfferDto> LatestOffers);

// ---------- Admin ----------
public record DailyPointDto(DateOnly Date, int Bookings, decimal Revenue);
public record AdminStatsDto(
    int Users, int Guests, int Owners, int Properties, int ActiveProperties, int PendingReview,
    int Bookings, decimal GrossBookingValue, decimal Commission, decimal AverageDiscountPercent,
    int OffersTotal, int OffersOpen, int OffersAcceptedPercent,
    IReadOnlyDictionary<string, int> BookingsBySource, IReadOnlyList<DailyPointDto> Last30Days);
public record AdminUserDto(int Id, string Email, string FullName, UserRole Role, bool IsSuspended, DateTime CreatedAt, int Properties, int Bookings);
public record AdminUserUpdate(UserRole? Role, bool? IsSuspended);
public record AdminPropertyDto(
    int Id, string Name, PropertyType Type, PropertyStatus Status, string City, string Area, string OwnerName, string OwnerEmail,
    int Stars, double Rating, decimal FromPrice, int RoomTypeCount, decimal AutoAcceptDiscountPercent, decimal ManualApprovalDiscountPercent,
    string? Photo, DateTime CreatedAt, int Bookings);
public record StatusUpdate(PropertyStatus Status);
public record SettingsDto(decimal CommissionPercent, int OfferResponseMinutes, int DealHoldMinutes, decimal MaxDiscountPercent);
