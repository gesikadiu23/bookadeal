namespace BookADeal.Api.Domain;

public enum UserRole { Guest, Owner, Admin }

public enum PropertyType { Hotel, Apartment, Villa, GuestHouse, Hostel, Resort }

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
    public PropertyStatus Status { get; set; } = PropertyStatus.PendingReview;
    public string Description { get; set; } = "";

    public required string City { get; set; }
    public string Country { get; set; } = "Albania";
    /// <summary>Neighbourhood or area. Shown on anonymous special-deal cards instead of the address.</summary>
    public string Area { get; set; } = "";
    public string Address { get; set; } = "";
    public double DistanceFromCenterKm { get; set; }

    public int Stars { get; set; }
    public double Rating { get; set; }
    public int ReviewCount { get; set; }

    /// <summary>Identical bookable units (rooms) this listing has.</summary>
    public int Units { get; set; } = 1;
    public int MaxGuestsPerUnit { get; set; } = 2;
    public int Bedrooms { get; set; } = 1;

    /// <summary>List price per unit per night, in EUR. Calendar overrides replace it on given dates.</summary>
    public decimal BasePricePerNight { get; set; }

    /// <summary>Tier 1: offers at or above list price minus this percentage are confirmed instantly. 0 disables the tier.</summary>
    public decimal AutoAcceptDiscountPercent { get; set; }

    /// <summary>Tier 2: offers at or above list price minus this percentage go to the owner. Must be ≥ the tier 1 percentage.</summary>
    public decimal ManualApprovalDiscountPercent { get; set; }

    public List<string> Photos { get; set; } = [];
    public List<string> Facilities { get; set; } = [];
    public List<string> Tags { get; set; } = [];

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<CalendarDay> Calendar { get; set; } = [];
    public List<Booking> Bookings { get; set; } = [];
    public List<Review> Reviews { get; set; } = [];
}

/// <summary>A per-date override set by the owner: a different nightly price, or closed.</summary>
public class CalendarDay
{
    public int Id { get; set; }
    public int PropertyId { get; set; }
    public Property Property { get; set; } = null!;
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
    public int GuestId { get; set; }
    public User Guest { get; set; } = null!;

    public DateOnly CheckIn { get; set; }
    public DateOnly CheckOut { get; set; }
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
    public static readonly string[] Facilities =
    [
        "Free WiFi", "Air conditioning", "Parking", "Swimming pool", "Private pool", "Sea view",
        "Balcony", "Private bathroom", "Double bed", "Room service", "Fitness center", "Jacuzzi",
        "Non-smoking rooms", "Breakfast included", "Kitchen", "Pet friendly", "Airport shuttle", "Family rooms",
    ];

    public static readonly string[] Tags = ["Beach", "Nature", "Village", "Mountain", "Water activities", "City", "Historic"];
}
