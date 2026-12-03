using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Services;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Tests;

/// <summary>The booking and offer rules end to end, against an in-memory SQLite database.</summary>
public sealed class OfferFlowTests : IDisposable
{
    private readonly SqliteConnection _conn = new("DataSource=:memory:");
    private readonly AppDbContext _db;
    private readonly DealTokenService _tokens = new(new EphemeralDataProtectionProvider());
    private readonly OfferService _offers;
    private readonly BookingService _bookings;

    private readonly User _owner;
    private readonly User _guest;
    private readonly Property _instantHotel;   // €120, instant from −17%, manual from −25%
    private readonly Property _specialHotel;   // €130, instant from −10%, manual from −25%
    private readonly Property _specialVilla;   // €125, instant from −5%, manual from −25%

    private static readonly DateOnly In = Clock.Today.AddDays(20);
    private static readonly DateOnly Out = In.AddDays(3);

    public OfferFlowTests()
    {
        _conn.Open();
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options);
        _db.Database.EnsureCreated();
        _db.Settings.Add(new PlatformSettings { CommissionPercent = 10, OfferExpiryHours = 24 });

        _owner = new User { Email = "o@test", FullName = "Owner", Role = UserRole.Owner };
        _guest = new User { Email = "g@test", FullName = "Guest" };
        _db.Users.AddRange(_owner, _guest);
        _db.SaveChanges();

        _instantHotel = Add("Instant Hotel", 120, 17, 25);
        _specialHotel = Add("Special Hotel", 130, 10, 25);
        _specialVilla = Add("Special Villa", 125, 5, 25);
        _db.SaveChanges();

        var settings = new SettingsService(_db);
        var stays = new StayService(_db);
        _bookings = new BookingService(_db, stays, settings);
        _offers = new OfferService(_db, stays, _bookings, _tokens, settings);
    }

    private Property Add(string name, decimal price, decimal auto, decimal manual)
    {
        var p = new Property
        {
            Name = name, City = "Tirana", OwnerId = _owner.Id, Status = PropertyStatus.Active, Units = 1, MaxGuestsPerUnit = 2,
            BasePricePerNight = price, AutoAcceptDiscountPercent = auto, ManualApprovalDiscountPercent = manual,
        };
        _db.Properties.Add(p);
        return p;
    }

    private string Token(Property p, decimal amount) => _tokens.Create(new DealTicket(p.Id, In, Out, 1, 2, amount));
    private static StayRequest Stay => new(In, Out, 1, 2);

    [Fact]
    public async Task Instant_deal_books_at_the_guests_budget()
    {
        var b = await _bookings.BookAsync(_guest.Id, _instantHotel.Id, Stay, 300, null, default);

        Assert.Equal(BookingSource.InstantDeal, b.Source);
        Assert.Equal(360m, b.ListTotal);
        Assert.Equal(300m, b.PaidTotal);
        Assert.Equal(30m, b.CommissionAmount);
    }

    [Fact]
    public async Task A_budget_in_the_manual_range_cannot_book_directly_and_pays_list_price()
    {
        var b = await _bookings.BookAsync(_guest.Id, _specialHotel.Id, Stay, 300, null, default);
        Assert.Equal(BookingSource.ListPrice, b.Source);
        Assert.Equal(390m, b.PaidTotal);
    }

    [Fact]
    public async Task First_acceptance_wins_and_supersedes_the_rest_of_the_batch()
    {
        var sent = await _offers.SendAsync(_guest.Id, [Token(_specialHotel, 300), Token(_specialVilla, 300)], "hi", default);
        Assert.Equal(2, sent.Sent.Count);
        Assert.All(sent.Sent, o => Assert.Equal(OfferStatus.Pending, o.Status));

        var first = await _offers.LoadForOwnerAsync(sent.Sent[1].Id, _owner.Id, false, default);
        var booking = await _offers.AcceptAsync(first, default);

        Assert.Equal(300m, booking.PaidTotal);
        Assert.Equal(BookingSource.AcceptedOffer, booking.Source);
        Assert.Equal(OfferStatus.Accepted, first.Status);

        var other = await _db.Offers.AsNoTracking().SingleAsync(o => o.Id == sent.Sent[0].Id);
        Assert.Equal(OfferStatus.Superseded, other.Status);
    }

    [Fact]
    public async Task Counter_offer_must_sit_between_the_offer_and_the_list_price()
    {
        var sent = await _offers.SendAsync(_guest.Id, [Token(_specialHotel, 300)], null, default);
        var offer = await _offers.LoadForOwnerAsync(sent.Sent[0].Id, _owner.Id, false, default);

        await Assert.ThrowsAsync<AppException>(() => _offers.CounterAsync(offer, 300, null, default));
        await Assert.ThrowsAsync<AppException>(() => _offers.CounterAsync(offer, 390, null, default));

        await _offers.CounterAsync(offer, 330, "Can do 330", default);
        Assert.Equal(OfferStatus.Countered, offer.Status);

        var mine = await _offers.LoadForGuestAsync(offer.Id, _guest.Id, default);
        var booking = await _offers.AcceptCounterAsync(mine, default);
        Assert.Equal(330m, booking.PaidTotal);
        Assert.Equal(BookingSource.AcceptedCounter, booking.Source);
        Assert.Equal(OfferStatus.CounterAccepted, mine.Status);
    }

    [Fact]
    public async Task Offers_below_the_manual_floor_are_not_sent()
    {
        // €130 × 3 × 0.75 = €292.50 is the lowest the owner considers.
        var ex = await Assert.ThrowsAsync<AppException>(() => _offers.SendAsync(_guest.Id, [Token(_specialHotel, 290)], null, default));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Accepting_fails_once_the_dates_are_taken()
    {
        var sent = await _offers.SendAsync(_guest.Id, [Token(_specialHotel, 300)], null, default);
        await _bookings.BookAsync(_guest.Id, _specialHotel.Id, Stay, null, null, default); // the only unit is gone

        var offer = await _offers.LoadForOwnerAsync(sent.Sent[0].Id, _owner.Id, false, default);
        var ex = await Assert.ThrowsAsync<AppException>(() => _offers.AcceptAsync(offer, default));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Owners_cannot_act_on_someone_elses_offers()
    {
        var sent = await _offers.SendAsync(_guest.Id, [Token(_specialHotel, 300)], null, default);
        var ex = await Assert.ThrowsAsync<AppException>(() => _offers.LoadForOwnerAsync(sent.Sent[0].Id, _guest.Id, false, default));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task Unanswered_offers_expire()
    {
        var sent = await _offers.SendAsync(_guest.Id, [Token(_specialHotel, 300)], null, default);
        await _db.Offers.ExecuteUpdateAsync(u => u.SetProperty(o => o.ExpiresAt, DateTime.UtcNow.AddMinutes(-1)));

        Assert.Equal(1, await OfferService.ExpireAsync(_db, default));
        var offer = await _db.Offers.AsNoTracking().SingleAsync(o => o.Id == sent.Sent[0].Id);
        Assert.Equal(OfferStatus.Expired, offer.Status);
    }

    [Fact]
    public void Deal_tokens_cannot_be_forged()
    {
        Assert.Throws<AppException>(() => _tokens.Read("not-a-token"));
        var other = new DealTokenService(new EphemeralDataProtectionProvider());
        Assert.Throws<AppException>(() => other.Read(Token(_specialHotel, 300)));
    }

    public void Dispose()
    {
        _db.Dispose();
        _conn.Dispose();
    }
}
