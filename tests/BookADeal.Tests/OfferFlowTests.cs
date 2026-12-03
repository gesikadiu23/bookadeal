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
        _db.Settings.Add(new PlatformSettings { CommissionPercent = 10, OfferResponseMinutes = 5, DealHoldMinutes = 60 });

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
            Name = name, City = "Tirana", OwnerId = _owner.Id, Status = PropertyStatus.Active,
            AutoAcceptDiscountPercent = auto, ManualApprovalDiscountPercent = manual,
            RoomTypes = [new RoomType { Name = "Double room", Units = 1, MaxGuests = 2, BasePricePerNight = price }],
        };
        _db.Properties.Add(p);
        return p;
    }

    private string Token(Property p, decimal amount, DateOnly? checkIn = null) =>
        _tokens.Create(new DealTicket(p.Id, p.RoomTypes[0].Id, checkIn ?? In, (checkIn ?? In).AddDays(3), 1, 2, amount));

    private static StayRequest Stay => new(In, Out, 1, 2);

    private async Task<Offer> Reload(Offer o) => await _db.Offers.AsNoTracking().SingleAsync(x => x.Id == o.Id);

    private async Task<IReadOnlyList<Offer>> Search(decimal amount, params Property[] hidden) =>
        (await _offers.AutoSendAsync(_guest.Id, hidden.Select(p => Token(p, amount)).ToList(), default)).Items.Select(i => i.Offer).ToList();

    private async Task<Offer> AsOwner(Offer o) => await _offers.LoadForOwnerAsync(o.Id, _owner.Id, false, default);
    private async Task<Offer> AsGuest(Offer o) => await _offers.LoadForGuestAsync(o.Id, _guest.Id, default);

    [Fact]
    public async Task Each_room_type_has_its_own_availability_and_price()
    {
        var p = Add("Two Rooms Hotel", 100, 10, 20);
        p.RoomTypes.Add(new RoomType { Name = "Suite", Units = 1, MaxGuests = 4, BasePricePerNight = 200 });
        _db.SaveChanges();
        var (doubleRoom, suite) = (p.RoomTypes[0], p.RoomTypes[1]);

        var first = await _bookings.BookAsync(_guest.Id, p.Id, doubleRoom.Id, Stay, null, null, default);
        Assert.Equal(300m, first.ListTotal);
        Assert.Equal(doubleRoom.Id, first.RoomTypeId);

        // The only double is gone, but the suite is still free, at its own price.
        await Assert.ThrowsAsync<AppException>(() => _bookings.BookAsync(_guest.Id, p.Id, doubleRoom.Id, Stay, null, null, default));
        var second = await _bookings.BookAsync(_guest.Id, p.Id, suite.Id, new StayRequest(In, Out, 1, 4), null, null, default);
        Assert.Equal(600m, second.ListTotal);
    }

    [Fact]
    public async Task A_room_type_from_another_listing_cannot_be_booked()
    {
        await Assert.ThrowsAsync<AppException>(() =>
            _bookings.BookAsync(_guest.Id, _instantHotel.Id, _specialHotel.RoomTypes[0].Id, Stay, null, null, default));
    }

    [Fact]
    public async Task Instant_deal_books_at_the_guests_budget()
    {
        var b = await _bookings.BookAsync(_guest.Id, _instantHotel.Id, _instantHotel.RoomTypes[0].Id, Stay, 300, null, default);

        Assert.Equal(BookingSource.InstantDeal, b.Source);
        Assert.Equal(360m, b.ListTotal);
        Assert.Equal(300m, b.PaidTotal);
        Assert.Equal(30m, b.CommissionAmount);
    }

    [Fact]
    public async Task A_budget_in_the_manual_range_cannot_book_directly_and_pays_list_price()
    {
        var b = await _bookings.BookAsync(_guest.Id, _specialHotel.Id, _specialHotel.RoomTypes[0].Id, Stay, 300, null, default);
        Assert.Equal(BookingSource.ListPrice, b.Source);
        Assert.Equal(390m, b.PaidTotal);
    }

    [Fact]
    public async Task A_search_sends_offers_that_owners_have_five_minutes_to_answer()
    {
        var sent = await Search(300, _specialHotel, _specialVilla);

        Assert.Equal(2, sent.Count);
        Assert.All(sent, o => Assert.Equal(OfferStatus.Pending, o.Status));
        Assert.All(sent, o => Assert.InRange(o.ExpiresAt - o.CreatedAt, TimeSpan.FromMinutes(4.9), TimeSpan.FromMinutes(5.1)));
        Assert.Single(sent.Select(o => o.BatchId).Distinct());
    }

    [Fact]
    public async Task Searching_again_does_not_send_the_same_owner_the_same_offer_twice()
    {
        var first = await Search(300, _specialHotel);
        var again = await Search(300, _specialHotel, _specialVilla);

        Assert.Equal(first[0].Id, again.Single(o => o.PropertyId == _specialHotel.Id).Id);
        Assert.Equal(2, await _db.Offers.CountAsync());
        Assert.Equal(first[0].BatchId, again.Single(o => o.PropertyId == _specialVilla.Id).BatchId);
    }

    [Fact]
    public async Task A_new_budget_replaces_unanswered_offers_but_keeps_owners_answers()
    {
        var third = Add("Special Loft", 128, 5, 25);
        await _db.SaveChangesAsync();
        var old = await Search(300, _specialHotel, _specialVilla, third);
        await _offers.AcceptAsync(await AsOwner(old[1]), default);          // villa unlocked at €300
        await _offers.CounterAsync(await AsOwner(old[2]), 330, null, default); // loft countered

        await Search(310, _specialHotel);

        Assert.Equal(OfferStatus.Withdrawn, (await Reload(old[0])).Status);
        Assert.Equal(OfferStatus.Accepted, (await Reload(old[1])).Status);
        Assert.Equal(OfferStatus.Countered, (await Reload(old[2])).Status);
    }

    [Fact]
    public async Task Accepting_unlocks_the_price_for_an_hour_and_booking_it_closes_the_rest()
    {
        var sent = await Search(300, _specialHotel, _specialVilla);

        await _offers.AcceptAsync(await AsOwner(sent[0]), default);
        await _offers.AcceptAsync(await AsOwner(sent[1]), default);
        var unlocked = await Reload(sent[1]);
        Assert.Equal(OfferStatus.Accepted, unlocked.Status);
        Assert.InRange(unlocked.ExpiresAt - DateTime.UtcNow, TimeSpan.FromMinutes(59), TimeSpan.FromMinutes(61));
        Assert.Equal(0, await _db.Bookings.CountAsync()); // nobody is booked just for searching

        var booking = await _offers.BookAsync(await AsGuest(sent[1]), "Arriving late", default);
        Assert.Equal(300m, booking.PaidTotal);
        Assert.Equal(BookingSource.AcceptedOffer, booking.Source);
        Assert.Equal("Arriving late", booking.GuestNote);
        Assert.Equal(OfferStatus.Booked, (await Reload(sent[1])).Status);
        Assert.Equal(OfferStatus.Superseded, (await Reload(sent[0])).Status);
    }

    [Fact]
    public async Task A_counter_unlocks_at_the_counter_price_once_the_guest_takes_it()
    {
        var sent = await Search(300, _specialHotel);
        var offer = await AsOwner(sent[0]);

        await Assert.ThrowsAsync<AppException>(() => _offers.CounterAsync(offer, 300, null, default));
        await Assert.ThrowsAsync<AppException>(() => _offers.CounterAsync(offer, 390, null, default));
        await _offers.CounterAsync(offer, 330, "Can do 330", default);

        var mine = await AsGuest(sent[0]);
        await Assert.ThrowsAsync<AppException>(() => _offers.BookAsync(mine, null, default)); // not unlocked until taken
        await _offers.TakeCounterAsync(mine, default);
        Assert.Equal(OfferStatus.CounterAccepted, mine.Status);

        var booking = await _offers.BookAsync(mine, null, default);
        Assert.Equal(330m, booking.PaidTotal);
        Assert.Equal(BookingSource.AcceptedCounter, booking.Source);
    }

    [Fact]
    public async Task Unanswered_offers_and_unbooked_holds_expire()
    {
        var sent = await Search(300, _specialHotel, _specialVilla);
        await _offers.AcceptAsync(await AsOwner(sent[1]), default);
        await _db.Offers.ExecuteUpdateAsync(u => u.SetProperty(o => o.ExpiresAt, DateTime.UtcNow.AddSeconds(-1)));
        _db.ChangeTracker.Clear(); // bulk updates bypass tracked copies; each request gets a fresh context in the app

        Assert.Equal(2, await OfferService.ExpireAsync(_db, default));
        Assert.All(await _db.Offers.AsNoTracking().ToListAsync(), o => Assert.Equal(OfferStatus.Expired, o.Status));
        var guestCopy = await AsGuest(sent[1]);
        await Assert.ThrowsAsync<AppException>(() => _offers.BookAsync(guestCopy, null, default));
    }

    [Fact]
    public async Task Owners_cannot_answer_after_the_window()
    {
        var sent = await Search(300, _specialHotel);
        await _db.Offers.ExecuteUpdateAsync(u => u.SetProperty(o => o.ExpiresAt, DateTime.UtcNow.AddSeconds(-1)));
        _db.ChangeTracker.Clear();

        var ex = await Assert.ThrowsAsync<AppException>(async () => await _offers.AcceptAsync(await AsOwner(sent[0]), default));
        Assert.Equal("This offer has expired.", ex.Message);
    }

    [Fact]
    public async Task Offers_below_the_manual_floor_are_not_sent()
    {
        // €130 × 3 × 0.75 = €292.50 is the lowest the owner considers.
        Assert.Empty(await Search(290, _specialHotel));
    }

    [Fact]
    public async Task Accepting_fails_once_the_dates_are_taken()
    {
        var sent = await Search(300, _specialHotel);
        await _bookings.BookAsync(_guest.Id, _specialHotel.Id, _specialHotel.RoomTypes[0].Id, Stay, null, null, default); // the only unit is gone

        var ex = await Assert.ThrowsAsync<AppException>(async () => await _offers.AcceptAsync(await AsOwner(sent[0]), default));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Owners_cannot_act_on_someone_elses_offers()
    {
        var sent = await Search(300, _specialHotel);
        var ex = await Assert.ThrowsAsync<AppException>(() => _offers.LoadForOwnerAsync(sent[0].Id, _guest.Id, false, default));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public void Acceptance_rate_counts_only_owner_answers()
    {
        var now = DateTime.UtcNow;
        var rate = OfferService.AcceptancePercent([
            (now, OfferStatus.Booked, null),        // accepted, then booked
            (now, OfferStatus.Expired, null),       // accepted, hold ran out
            (now, OfferStatus.Declined, null),
            (now, OfferStatus.Countered, 330m),     // a counter is not a yes
            (null, OfferStatus.Expired, null),      // never answered: not counted
        ]);
        Assert.Equal(50, rate);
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
