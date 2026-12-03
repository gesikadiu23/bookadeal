namespace BookADeal.Api.Domain;

public enum UserRole { Guest, Owner, Admin }

public enum PropertyType { Hotel, Apartment, Villa, GuestHouse, Hostel, Resort }

/// <summary>New listings go live straight away (Active). PendingReview is only kept so old rows and requests still read.</summary>
public enum PropertyStatus { PendingReview, Active, Paused, Suspended }

public enum BookingStatus { Confirmed, Cancelled, Completed }

/// <summary>How the price of a booking was reached.</summary>
public enum BookingSource { ListPrice, InstantDeal, AcceptedOffer, AcceptedCounter }

/// <summary>
/// A guest's search sends their budget to every owner in the manual-approval range. The owner has a few minutes
/// to answer (Pending). Accepting unlocks the stay at that price for the guest for a while (Accepted); a counter
/// does the same once the guest takes it (Countered → CounterAccepted). The guest then books it (Booked).
/// </summary>
public enum OfferStatus
{
    /// <summary>Waiting for the owner, who has <see cref="PlatformSettings.OfferResponseMinutes"/> to answer.</summary>
    Pending,
    /// <summary>Owner accepted: the stay is unlocked for the guest at the offered price until it expires.</summary>
    Accepted,
    Declined,
    /// <summary>Owner proposed a higher price: the guest can take it until it expires.</summary>
    Countered,
    /// <summary>Guest took the counter: the stay is unlocked at the counter price until it expires.</summary>
    CounterAccepted,
    /// <summary>Guest said no to the counter.</summary>
    CounterDeclined,
    /// <summary>The owner did not answer in time, or the guest did not book the unlocked price in time.</summary>
    Expired,
    /// <summary>The guest withdrew it, or replaced it by searching with another budget or other dates.</summary>
    Withdrawn,
    /// <summary>The guest booked another stay from the same search.</summary>
    Superseded,
    /// <summary>The guest booked it.</summary>
    Booked,
}

public class User
{
    public int Id { get; set; }
    public required string Email { get; set; }
    public required string FullName { get; set; }
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; } = UserRole.Guest;
    public bool IsSuspended { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<Property> Properties { get; set; } = [];
}

public class Property
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public User Owner { get; set; } = null!;

    public required string Name { get; set; }
    public PropertyType Type { get; set; }
    public PropertyStatus Status { get; set; } = PropertyStatus.Active;
    public string Description { get; set; } = "";

    public required string City { get; set; }
    public string Country { get; set; } = "Albania";
    /// <summary>Neighbourhood or area. Shown on anonymous special-deal cards instead of the address.</summary>
    public string Area { get; set; } = "";
    public string Address { get; set; } = "";
    public double DistanceFromCenterKm { get; set; }
    /// <summary>Where the host pinned the property on the map. Listings made before maps existed may not have it.</summary>
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }

    public int Stars { get; set; }
    public double Rating { get; set; }
    public int ReviewCount { get; set; }

    /// <summary>The kinds of room (or unit) guests can book here, each with its own size, count and prices.</summary>
    public List<RoomType> RoomTypes { get; set; } = [];

    /// <summary>Tier 1: offers at or above list price minus this percentage are confirmed instantly. 0 disables the tier.</summary>
    public decimal AutoAcceptDiscountPercent { get; set; }

    /// <summary>Tier 2: offers at or above list price minus this percentage go to the owner. Must be ≥ the tier 1 percentage.</summary>
    public decimal ManualApprovalDiscountPercent { get; set; }
    // Both tiers apply to every room type, night by night.

    public List<string> Photos { get; set; } = [];
    public List<string> Facilities { get; set; } = [];
    public List<string> Tags { get; set; } = [];

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<CalendarDay> Calendar { get; set; } = [];
    public List<Booking> Bookings { get; set; } = [];
    public List<Review> Reviews { get; set; } = [];
}

/// <summary>
/// One kind of room or unit in a listing: "Double room", "Family suite", "Whole villa", "Bed in a 6-bed dorm".
/// A listing has one or more. Guests book a number of identical units of one room type.
/// </summary>
public class RoomType
{
    public int Id { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;

    public required string Name { get; set; }
    public string Description { get; set; } = "";
    /// <summary>How many identical units of this kind the listing has.</summary>
    public int Units { get; set; } = 1;
    public int MaxGuests { get; set; } = 2;
    public int Bedrooms { get; set; } = 1;

    /// <summary>List price per unit per night, in EUR. Calendar overrides replace it on given dates.</summary>
    public decimal BasePricePerNight { get; set; }
    /// <summary>Optional price per unit for Friday and Saturday nights. Calendar overrides still win on their dates.</summary>
    public decimal? WeekendPricePerNight { get; set; }

    /// <summary>Order on the listing page and in the editor.</summary>
    public int SortOrder { get; set; }
    /// <summary>Removed by the host, but kept because bookings or offers refer to it. Hidden everywhere else.</summary>
    public bool IsArchived { get; set; }
}

/// <summary>A per-date override set by the owner for one room type: a different nightly price, or closed.</summary>
public class CalendarDay
{
    public int Id { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public int RoomTypeId { get; set; }
    public RoomType RoomType { get; set; } = null!;
    public DateOnly Date { get; set; }
    public decimal? Price { get; set; }
    public bool Closed { get; set; }
}

public class Booking
{
    public int Id { get; set; }
    public string Reference { get; set; } = "";
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public int RoomTypeId { get; set; }
    public RoomType RoomType { get; set; } = null!;
    public int GuestId { get; set; }
    public User Guest { get; set; } = null!;

    public DateOnly CheckIn { get; set; }
    public DateOnly CheckOut { get; set; }
    /// <summary>Units of the room type.</summary>
    public int Rooms { get; set; } = 1;
    public int Guests { get; set; } = 1;

    /// <summary>What the stay costs at list price.</summary>
    public decimal ListTotal { get; set; }
    /// <summary>What the guest pays.</summary>
    public decimal PaidTotal { get; set; }
    public decimal CommissionAmount { get; set; }
    public BookingSource Source { get; set; }
    public BookingStatus Status { get; set; } = BookingStatus.Confirmed;

    public int? OfferId { get; set; }
    public string? GuestNote { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CancelledAt { get; set; }

    public Review? Review { get; set; }
}

public class Offer
{
    public int Id { get; set; }
    /// <summary>Offers a guest sent together. The first one to become a booking supersedes the rest.</summary>
    public Guid BatchId { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public int RoomTypeId { get; set; }
    public RoomType RoomType { get; set; } = null!;
    public int GuestId { get; set; }
    public User Guest { get; set; } = null!;

    public DateOnly CheckIn { get; set; }
    public DateOnly CheckOut { get; set; }
    public int Rooms { get; set; } = 1;
    public int Guests { get; set; } = 1;

    public decimal ListTotal { get; set; }
    public decimal Amount { get; set; }
    public decimal? CounterAmount { get; set; }
    public string? GuestMessage { get; set; }
    public string? OwnerMessage { get; set; }

    public OfferStatus Status { get; set; } = OfferStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RespondedAt { get; set; }
    public int? BookingId { get; set; }
}

public class Review
{
    public int Id { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
    public int BookingId { get; set; }
    public Booking Booking { get; set; } = null!;
    public int GuestId { get; set; }
    public User Guest { get; set; } = null!;
    /// <summary>1 to 10, like Booking.com.</summary>
    public int Score { get; set; }
    public string Comment { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Platform-wide settings the admin controls. Single row, Id = 1.</summary>
public class PlatformSettings
{
    public int Id { get; set; } = 1;
    public decimal CommissionPercent { get; set; } = 15;
    /// <summary>How long an owner has to answer an offer a search sent them.</summary>
    public int OfferResponseMinutes { get; set; } = 5;
    /// <summary>How long an accepted (or countered) price stays bookable for the guest.</summary>
    public int DealHoldMinutes { get; set; } = 60;
    /// <summary>Owners cannot set a tier percentage above this.</summary>
    public decimal MaxDiscountPercent { get; set; } = 50;
}

public static class Catalog
{
    /// <summary>
    /// A sensible name for a listing's first room type, from what it is and who it sleeps. Migration
    /// MapsRoomTypesAndInstantListings names the room types of listings made before room types existed the same way.
    /// </summary>
    public static string DefaultRoomName(PropertyType type, int maxGuests, int bedrooms) => type switch
    {
        PropertyType.Villa => "Whole villa",
        PropertyType.Apartment => bedrooms switch
        {
            <= 0 => "Studio",
            1 => "One-bedroom apartment",
            2 => "Two-bedroom apartment",
            3 => "Three-bedroom apartment",
            _ => $"{bedrooms}-bedroom apartment",
        },
        PropertyType.Hostel => maxGuests <= 1 ? "Bed in a shared dorm" : "Private room",
        _ => maxGuests switch
        {
            <= 1 => "Single room",
            2 => "Double room",
            3 => "Triple room",
            _ => "Family room",
        },
    };

    public static readonly string[] Facilities =
    [
        "Free WiFi", "Air conditioning", "Parking", "Swimming pool", "Private pool", "Sea view",
        "Balcony", "Private bathroom", "Double bed", "Room service", "Fitness center", "Jacuzzi",
        "Non-smoking rooms", "Breakfast included", "Kitchen", "Pet friendly", "Airport shuttle", "Family rooms",
    ];

    public static readonly string[] Tags = ["Beach", "Nature", "Village", "Mountain", "Water activities", "City", "Historic"];
}
