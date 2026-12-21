using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;

namespace BookADeal.Tests;

public class PricingEngineTests
{
    private static readonly DateOnly CheckIn = new(2027, 3, 1);
    private static readonly DateOnly CheckOut = new(2027, 3, 4); // 3 nights

    private static Property Listing(decimal price, decimal auto, decimal manual) => new()
    {
        Name = "Test", City = "Tirana",
        AutoAcceptDiscountPercent = auto, ManualApprovalDiscountPercent = manual,
        RoomTypes = [new RoomType { Name = "Double room", BasePricePerNight = price }],
    };

    private static StayQuote Quote(Property p, DateOnly checkIn, DateOnly checkOut, int rooms, Dictionary<DateOnly, decimal>? overrides = null) =>
        PricingEngine.Quote(p, p.RoomTypes[0], checkIn, checkOut, rooms, overrides);

    private static (StayQuote Quote, DealKind Kind) Classify(Property p, decimal? budget, int rooms = 1,
        Dictionary<DateOnly, decimal>? overrides = null)
    {
        var q = Quote(p, CheckIn, CheckOut, rooms, overrides);
        return (q, PricingEngine.Classify(q, budget));
    }

    [Fact]
    public void The_example_from_the_brief_lands_in_the_three_groups()
    {
        // Budget €300 for 3 nights = €100 a night.
        var (within, k1) = Classify(Listing(100, 10, 20), 300);
        var (instant, k2) = Classify(Listing(120, 17, 25), 300);   // auto-approves €99.60 a night
        var (special, k3) = Classify(Listing(130, 10, 25), 300);   // owner may approve down to €97.50
        var (_, k4) = Classify(Listing(160, 10, 20), 300);         // nothing below €128

        Assert.Equal(DealKind.Standard, k1);
        Assert.Equal(300m, PricingEngine.AmountToPay(within, k1, 300));

        Assert.Equal(DealKind.Instant, k2);
        Assert.Equal(360m, instant.ListTotal);
        Assert.Equal(300m, PricingEngine.AmountToPay(instant, k2, 300)); // the guest pays their offer, not the floor

        Assert.Equal(DealKind.Special, k3);
        Assert.Equal(390m, special.ListTotal);

        Assert.Equal(DealKind.NoMatch, k4);
    }

    [Fact]
    public void Stays_more_than_5_percent_cheaper_are_not_shown_when_searching_with_a_budget()
    {
        var (_, kind) = Classify(Listing(80, 10, 20), 300);   // €240 for a €300 budget
        Assert.Equal(DealKind.NoMatch, kind);
    }

    [Theory]
    [InlineData(100, true)]       // €300
    [InlineData(95, true)]        // €285: 5% under, the edge
    [InlineData(94.99, false)]    // €284.97
    [InlineData(105, true)]       // €315: 5% over, the edge
    [InlineData(105.01, false)]   // €315.03: no tiers here, so nothing
    public void A_stay_within_5_percent_of_the_budget_shows_at_its_list_price(double price, bool shown)
    {
        // €300 budget for 3 nights: €285 to €315. No discount tiers, so only the allowance can show it.
        var (q, kind) = Classify(Listing((decimal)price, 0, 0), 300);
        Assert.Equal(shown, kind == DealKind.Standard);
        if (shown) Assert.Equal(q.ListTotal, PricingEngine.AmountToPay(q, kind, 300));
    }

    [Fact]
    public void Inside_the_allowance_an_instant_tier_wins_so_the_guest_pays_their_budget()
    {
        var (q, kind) = Classify(Listing(104, 10, 20), 300);   // €312, instant from €280.80
        Assert.Equal(DealKind.Instant, kind);
        Assert.Equal(300m, PricingEngine.AmountToPay(q, kind, 300));
    }

    [Fact]
    public void Inside_the_allowance_a_manual_only_stay_is_bookable_at_its_list_price()
    {
        var (q, kind) = Classify(Listing(104, 0, 20), 300);    // €312, owner approval from €249.60
        Assert.Equal(DealKind.Standard, kind);
        Assert.Equal(312m, PricingEngine.AmountToPay(q, kind, 300));
    }

    [Fact]
    public void No_budget_means_list_price_and_no_deals()
    {
        var (_, kind) = Classify(Listing(500, 30, 40), null);
        Assert.Equal(DealKind.Standard, kind);
    }

    [Fact]
    public void Floors_follow_per_night_prices()
    {
        var p = Listing(100, 10, 20);
        var overrides = new Dictionary<DateOnly, decimal> { [CheckIn.AddDays(2)] = 200 }; // pricier last night
        var q = Quote(p, CheckIn, CheckOut, 1, overrides);

        Assert.Equal(400m, q.ListTotal);
        Assert.Equal(90m + 90m + 180m, q.AutoAcceptFloor);
        Assert.Equal(80m + 80m + 160m, q.ManualApprovalFloor);
        Assert.Equal(DealKind.Instant, PricingEngine.Classify(q, 360));
        Assert.Equal(DealKind.Special, PricingEngine.Classify(q, 359.99m));
        Assert.Equal(DealKind.Special, PricingEngine.Classify(q, 320));
        Assert.Equal(DealKind.NoMatch, PricingEngine.Classify(q, 319.99m));
    }

    [Fact]
    public void Rooms_multiply_every_total()
    {
        var q = Quote(Listing(100, 10, 20), CheckIn, CheckOut, 2);
        Assert.Equal(600m, q.ListTotal);
        Assert.Equal(540m, q.AutoAcceptFloor);
        Assert.Equal(480m, q.ManualApprovalFloor);
    }

    [Fact]
    public void A_zero_instant_tier_sends_everything_below_list_to_the_owner()
    {
        var (_, kind) = Classify(Listing(100, 0, 20), 280);   // €300 is more than 5% over €280
        Assert.Equal(DealKind.Special, kind);
    }

    [Fact]
    public void Equal_tiers_mean_no_manual_range()
    {
        var p = Listing(100, 15, 15);
        Assert.Equal(DealKind.Instant, Classify(p, 255).Kind);
        Assert.Equal(DealKind.NoMatch, Classify(p, 254.99m).Kind);
    }

    [Theory]
    [InlineData(10, 20, 50, null)]
    [InlineData(20, 10, 50, "The manual approval discount must be at least the instant discount.")]
    [InlineData(10, 60, 50, "Discounts above 50% are not allowed.")]
    [InlineData(-1, 10, 50, "Discount percentages cannot be negative.")]
    public void Tier_validation(decimal auto, decimal manual, decimal max, string? expected) =>
        Assert.Equal(expected, PricingEngine.ValidateTiers(auto, manual, max));

    [Theory]
    [InlineData(390, 300, 20)] // 23.08% → "20%+"
    [InlineData(100, 96, 0)]   // 4% → nothing advertised
    [InlineData(100, 100, 0)]
    [InlineData(200, 100, 50)]
    public void Anonymous_cards_round_savings_down_to_fives(decimal list, decimal pay, int expected) =>
        Assert.Equal(expected, PricingEngine.RoundedSavingPercent(list, pay));

    [Theory]
    [InlineData(360, 300, "Great deal")]
    [InlineData(400, 300, "Super deal")]
    [InlineData(330, 300, "Good deal")]
    [InlineData(300, 300, null)]
    public void Deal_labels(decimal list, decimal pay, string? expected) =>
        Assert.Equal(expected, PricingEngine.DealLabel(list, pay));

    [Fact]
    public void Weekend_price_applies_to_friday_and_saturday_nights_and_their_floors()
    {
        // Thursday 4 March 2027 to Monday 8 March: Thu, Fri, Sat, Sun nights.
        var p = Listing(100, 10, 20);
        p.RoomTypes[0].WeekendPricePerNight = 150;
        var q = Quote(p, new DateOnly(2027, 3, 4), new DateOnly(2027, 3, 8), 1);

        Assert.Equal([100m, 150m, 150m, 100m], q.Nights.Select(n => n.Price));
        Assert.Equal(500m, q.ListTotal);
        Assert.Equal(450m, q.AutoAcceptFloor);     // 90 + 135 + 135 + 90
        Assert.Equal(400m, q.ManualApprovalFloor); // 80 + 120 + 120 + 80
    }

    [Fact]
    public void Calendar_overrides_beat_the_weekend_price()
    {
        var p = Listing(100, 10, 20);
        p.RoomTypes[0].WeekendPricePerNight = 150;
        var friday = new DateOnly(2027, 3, 5);
        var q = Quote(p, friday, friday.AddDays(1), 1, new Dictionary<DateOnly, decimal> { [friday] = 210 });
        Assert.Equal(210m, q.ListTotal);
    }

    [Fact]
    public void Without_a_weekend_price_every_night_is_the_base_price()
    {
        var q = Quote(Listing(100, 10, 20), new DateOnly(2027, 3, 4), new DateOnly(2027, 3, 8), 1);
        Assert.All(q.Nights, n => Assert.Equal(100m, n.Price));
    }
}
