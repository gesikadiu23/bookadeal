using BookADeal.Api.Domain;

namespace BookADeal.Api.Pricing;

/// <summary>Where a guest's budget lands against a property's prices.</summary>
public enum DealKind
{
    /// <summary>The list price is within 5% of the budget, either side (or no budget was given). Guest pays the list price.</summary>
    Standard,
    /// <summary>Over budget, but the budget is at or above the tier 1 floor. Guest pays their budget, confirmed instantly.</summary>
    Instant,
    /// <summary>Over budget by more than 5%, and the budget is between the tier 2 and tier 1 floors. Shown anonymously; the owner decides.</summary>
    Special,
    /// <summary>More than 5% cheaper than the budget, or the budget is below every floor. Not shown.</summary>
    NoMatch,
}

public sealed record NightPrice(DateOnly Date, decimal Price);

/// <summary>
/// Prices for one stay. Floors are worked out per night (each night's price minus the tier percentage),
/// then summed, so per-date prices such as weekends and high season carry through to the floors.
/// Floors are internal: they never leave the API in a guest-facing response.
/// </summary>
public sealed record StayQuote(
    IReadOnlyList<NightPrice> Nights,
    int Rooms,
    decimal ListTotal,
    decimal AutoAcceptFloor,
    decimal ManualApprovalFloor)
{
    public int NightCount => Nights.Count;
}

public static class PricingEngine
{
    /// <summary>A stay in <paramref name="rooms"/> units of one room type. Prices come from the room type, tiers from the listing.</summary>
    public static StayQuote Quote(
        Property property,
        RoomType room,
        DateOnly checkIn,
        DateOnly checkOut,
        int rooms,
        IReadOnlyDictionary<DateOnly, decimal>? priceOverrides = null)
    {
        if (checkOut <= checkIn) throw new ArgumentException("Check-out must be after check-in.");
        if (rooms < 1) throw new ArgumentException("At least one room is required.");

        var nights = new List<NightPrice>();
        decimal list = 0, auto = 0, manual = 0;

        for (var d = checkIn; d < checkOut; d = d.AddDays(1))
        {
            var price = priceOverrides is not null && priceOverrides.TryGetValue(d, out var p) ? p : NightlyPrice(room, d);
            nights.Add(new NightPrice(d, price));
            list += price;
            auto += Floor(price, property.AutoAcceptDiscountPercent);
            manual += Floor(price, property.ManualApprovalDiscountPercent);
        }

        return new StayQuote(nights, rooms, list * rooms, auto * rooms, manual * rooms);
    }

    /// <summary>Friday and Saturday nights: the nights hotels usually charge more for.</summary>
    public static bool IsWeekendNight(DateOnly night) => night.DayOfWeek is DayOfWeek.Friday or DayOfWeek.Saturday;

    /// <summary>A room type's own price for a night, before calendar overrides: the weekend price on Friday and Saturday nights when it has one.</summary>
    public static decimal NightlyPrice(RoomType room, DateOnly night) =>
        room.WeekendPricePerNight is { } weekend && IsWeekendNight(night) ? weekend : room.BasePricePerNight;

    /// <summary>How far either side of the budget a stay's list price may be and still show at that price (€95–€105 for €100).</summary>
    public const decimal BudgetAllowancePercent = 5;

    /// <summary>
    /// A guest who searches with a budget sees stays around that price only: stays whose list price is within
    /// <see cref="BudgetAllowancePercent"/> of the budget, and pricier stays whose owner lets the budget through
    /// (instantly, or by approving it). Cheaper stays aren't shown. Without a budget, every stay is shown at its list price.
    /// </summary>
    public static DealKind Classify(StayQuote quote, decimal? budget)
    {
        if (budget is not { } b) return DealKind.Standard;
        var list = quote.ListTotal;
        // Over the budget, an instant tier that takes the budget beats paying the list price, even inside the allowance.
        if (list > b && quote.AutoAcceptFloor < list && b >= quote.AutoAcceptFloor) return DealKind.Instant;
        if (IsNearBudget(list, b)) return DealKind.Standard;
        if (list < b) return DealKind.NoMatch;
        if (quote.ManualApprovalFloor < quote.AutoAcceptFloor && b >= quote.ManualApprovalFloor) return DealKind.Special;
        return DealKind.NoMatch;
    }

    /// <summary>The list price is within <see cref="BudgetAllowancePercent"/> of the budget, either side.</summary>
    public static bool IsNearBudget(decimal listTotal, decimal budget) =>
        listTotal >= budget * (1 - BudgetAllowancePercent / 100m) && listTotal <= budget * (1 + BudgetAllowancePercent / 100m);

    /// <summary>What the guest pays: the list price when it's close to their budget, otherwise their offer.</summary>
    public static decimal AmountToPay(StayQuote quote, DealKind kind, decimal? budget) => kind switch
    {
        DealKind.Standard => quote.ListTotal,
        DealKind.Instant or DealKind.Special => budget ?? throw new ArgumentNullException(nameof(budget)),
        _ => throw new InvalidOperationException("No price applies to a stay that does not match."),
    };

    /// <summary>Booking.com-style label for how good a deal is.</summary>
    public static string? DealLabel(decimal listTotal, decimal pay)
    {
        if (listTotal <= 0 || pay >= listTotal) return null;
        var pct = (listTotal - pay) / listTotal * 100;
        return pct switch
        {
            >= 20 => "Super deal",
            >= 10 => "Great deal",
            _ => "Good deal",
        };
    }

    /// <summary>Whole percent saved, rounded down to a multiple of 5 so anonymous cards don't give away the list price.</summary>
    public static int RoundedSavingPercent(decimal listTotal, decimal pay)
    {
        if (listTotal <= 0 || pay >= listTotal) return 0;
        var pct = (int)Math.Floor((listTotal - pay) / listTotal * 100);
        return pct / 5 * 5;
    }

    public static string? ValidateTiers(decimal autoPercent, decimal manualPercent, decimal maxPercent)
    {
        if (autoPercent < 0 || manualPercent < 0) return "Discount percentages cannot be negative.";
        if (manualPercent < autoPercent) return "The manual approval discount must be at least the instant discount.";
        if (manualPercent > maxPercent) return $"Discounts above {maxPercent}% are not allowed.";
        return null;
    }

    private static decimal Floor(decimal price, decimal discountPercent) =>
        Math.Round(price * (1 - discountPercent / 100m), 2, MidpointRounding.AwayFromZero);
}
