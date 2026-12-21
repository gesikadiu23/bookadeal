using BookADeal.Api.Domain;
using BookADeal.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Data;

/// <summary>
/// Demo data: users for each role, about 50 listings across Albania (some with several room types), past stays with reviews,
/// and open offers so the owner inbox and guest offer pages have something in them.
/// Demo sign-ins are listed in README.md.
/// </summary>
public static partial class SeedData
{
    /// <summary>Development default. Deployments set Seed:DemoPassword (or get a random one).</summary>
    public const string DemoPassword = "Bookadeal!2026";

    private const string U = "https://images.unsplash.com/photo-";
    private const string Q = "?auto=format&fit=crop&w=1400&q=80";

    private static readonly string[] Exteriors =
    [
        "1566073771259-6a8506099945", "1542314831-068cd1dbfeeb", "1520250497591-112f2f40a3f4", "1571896349842-33c89424de2d",
        "1551882547-ff40c63fe5fa", "1584132967334-10e028bd69f7", "1613490493576-7fde63acd811", "1600585154340-be6161a56a0c",
        "1600596542815-ffad4c1539a9", "1445019980597-93fa8acb246c", "1568084680786-a84f91d1153c", "1549294413-26f195200c16",
        "1559599238-308793637427", "1595576508898-0ad5c879a061", "1571003123894-1f0594d2b5d9", "1512917774080-9991f1c4c750",
    ];

    private static readonly string[] Rooms =
    [
        "1582719478250-c89cae4dc85b", "1611892440504-42a792e24d32", "1590490360182-c33d57733427", "1631049307264-da0ec9d70304",
        "1618773928121-c32242e63f39", "1564501049412-61c2a3083791", "1578683010236-d716f9a3f461", "1502672260266-1c1ef2d93688",
        "1522708323590-d24dbb6b0267", "1560448204-e02f11c3d0e2", "1505693416388-ac5ce068fe85", "1540518614846-7eded433c457",
        "1455587734955-081b22074882", "1584622650111-993a426fbf0a", "1600607687939-ce8a6c25118c", "1586023492125-27b2c045efd7",
        "1566665797739-1674de7a421a", "1563911302283-d2bc129e7570", "1615874959474-d609969a20ed", "1598928506311-c55ded91a20c",
        "1505691938895-1758d7feb511",
    ];

    private sealed record Def(
        string Name, PropertyType Type, string City, string Area, int Stars, decimal Price, int Auto, int Manual,
        double Km, int Units, int Guests, int Beds, string[] Tags, string[] Facilities, string Blurb, int Owner = 0);

    // Tirana is set up so the classic example works: a €300 budget for 3 weekday nights finds a listing at exactly that price,
    // instant deals (e.g. €120 a night, auto-approves €100) and special deals (e.g. €130, owner can approve €100).
    private static readonly Def[] Listings =
    [
        new("Blloku Loft Apartments", PropertyType.Apartment, "Tirana", "Blloku", 0, 85, 10, 20, 0.8, 4, 3, 1, ["City"], ["Free WiFi", "Air conditioning", "Kitchen", "Balcony", "Double bed"], "Bright lofts above the cafés of Blloku, Tirana's liveliest quarter. Exposed brick, a full kitchen and a balcony over the tree-lined street.", 0),
        new("Skanderbeg Square Hotel", PropertyType.Hotel, "Tirana", "Skanderbeg Square", 4, 120, 17, 25, 0.1, 12, 2, 1, ["City", "Historic"], ["Free WiFi", "Air conditioning", "Room service", "Breakfast included", "Fitness center", "Non-smoking rooms"], "A polished four-star right on the square, steps from the National History Museum and the Et'hem Bey Mosque. Rooftop breakfast with views of Mount Dajti.", 0),
        new("Grand Park Residence", PropertyType.Hotel, "Tirana", "Grand Park", 5, 130, 10, 25, 1.9, 10, 2, 1, ["City", "Nature"], ["Free WiFi", "Air conditioning", "Swimming pool", "Fitness center", "Room service", "Parking", "Breakfast included"], "Five-star calm on the edge of the Grand Park and its artificial lake. Outdoor pool, spa and suites with park views.", 1),
        new("Tirana e Re Boutique", PropertyType.Hotel, "Tirana", "Tirana e Re", 3, 100, 8, 18, 1.2, 8, 2, 1, ["City"], ["Free WiFi", "Air conditioning", "Breakfast included", "Private bathroom"], "A small, design-led hotel in the residential New Tirana district, close to the Grand Park and the best bakeries in town.", 0),
        new("Pyramid View Suites", PropertyType.Apartment, "Tirana", "Blloku", 0, 160, 10, 20, 0.6, 3, 4, 2, ["City"], ["Free WiFi", "Air conditioning", "Kitchen", "Balcony", "Family rooms"], "Two-bedroom suites with floor-to-ceiling windows facing the renovated Pyramid of Tirana.", 1),
        new("Komuna Garden Guesthouse", PropertyType.GuestHouse, "Tirana", "Komuna e Parisit", 0, 55, 5, 15, 2.4, 5, 2, 1, ["City"], ["Free WiFi", "Breakfast included", "Pet friendly"], "A family-run guesthouse with a fig-shaded garden and homemade byrek for breakfast.", 2),
        new("Dajti Mountain Lodge", PropertyType.Resort, "Tirana", "Dajti", 4, 110, 15, 25, 11.5, 6, 4, 2, ["Mountain", "Nature"], ["Free WiFi", "Parking", "Breakfast included", "Family rooms", "Jacuzzi"], "Pine forest, cable-car views over the capital and a wood-fired restaurant, twenty minutes from the centre.", 2),

        new("Golem Beach Resort", PropertyType.Resort, "Durrës", "Golem", 4, 95, 12, 25, 11.0, 20, 3, 1, ["Beach", "Water activities"], ["Free WiFi", "Air conditioning", "Swimming pool", "Sea view", "Breakfast included", "Parking", "Family rooms"], "A beachfront resort on the long sandy stretch of Golem, with loungers, two pools and a kids' club.", 0),
        new("Durrës Old Town Rooms", PropertyType.GuestHouse, "Durrës", "Old Town", 0, 45, 5, 15, 0.4, 6, 2, 1, ["Historic", "City"], ["Free WiFi", "Air conditioning", "Private bathroom"], "Simple, spotless rooms beside the Roman amphitheatre and the Venetian tower.", 3),
        new("Adriatic Pearl Hotel", PropertyType.Hotel, "Durrës", "Plepa", 4, 105, 10, 22, 6.5, 14, 2, 1, ["Beach"], ["Free WiFi", "Air conditioning", "Sea view", "Balcony", "Breakfast included", "Room service"], "Every room faces the sea at this modern four-star on the Plepa promenade.", 3),
        new("Currila Cliff Villa", PropertyType.Villa, "Durrës", "Currila", 0, 210, 8, 20, 2.2, 1, 8, 4, ["Beach", "Nature"], ["Free WiFi", "Private pool", "Sea view", "Kitchen", "Parking", "Family rooms"], "A four-bedroom villa on the Currila hillside with an infinity pool above the bay.", 1),

        new("Lungomare Suites Vlorë", PropertyType.Hotel, "Vlorë", "Lungomare", 4, 115, 15, 25, 1.0, 12, 2, 1, ["Beach", "City"], ["Free WiFi", "Air conditioning", "Sea view", "Balcony", "Breakfast included", "Fitness center"], "Contemporary suites on Vlorë's new seafront promenade, with sunset balconies over the bay.", 0),
        new("Radhimë Bay Apartments", PropertyType.Apartment, "Vlorë", "Radhimë", 0, 70, 10, 20, 7.5, 6, 4, 2, ["Beach", "Water activities"], ["Free WiFi", "Air conditioning", "Kitchen", "Sea view", "Parking"], "Two-bedroom apartments a short walk from the clear water of Radhimë.", 2),
        new("Uji i Ftohtë Boutique", PropertyType.Hotel, "Vlorë", "Uji i Ftohtë", 4, 135, 10, 20, 3.8, 9, 2, 1, ["Beach", "Nature"], ["Free WiFi", "Air conditioning", "Sea view", "Swimming pool", "Breakfast included", "Jacuzzi"], "A boutique hotel among the pines of Uji i Ftohtë, where cold mountain springs meet the sea.", 1),
        new("Orikum Marina Hotel", PropertyType.Hotel, "Vlorë", "Orikum", 3, 80, 12, 22, 16.0, 10, 3, 1, ["Beach", "Water activities"], ["Free WiFi", "Air conditioning", "Parking", "Sea view", "Breakfast included"], "Overlooking the marina at Orikum, the jumping-off point for boat trips to Karaburun and Sazan island.", 3),
        new("Zvërnec Lagoon Retreat", PropertyType.GuestHouse, "Vlorë", "Zvërnec", 0, 60, 5, 15, 9.0, 4, 2, 1, ["Nature", "Village"], ["Free WiFi", "Breakfast included", "Parking", "Pet friendly"], "A quiet stone house by the Narta lagoon, close to the wooden bridge to Zvërnec monastery.", 2),

        new("Sarandë Promenade Hotel", PropertyType.Hotel, "Sarandë", "Promenade", 4, 100, 15, 25, 0.3, 16, 2, 1, ["Beach", "City"], ["Free WiFi", "Air conditioning", "Sea view", "Balcony", "Breakfast included", "Room service"], "Right on the palm-lined promenade, with views across to Corfu.", 0),
        new("Lukovë Olive Villa", PropertyType.Villa, "Sarandë", "Lukovë", 0, 180, 10, 25, 24.0, 1, 6, 3, ["Beach", "Village", "Nature"], ["Free WiFi", "Private pool", "Sea view", "Kitchen", "Parking"], "A three-bedroom villa among olive terraces above the beaches of Lukovë.", 1),
        new("Butrint Gate Guesthouse", PropertyType.GuestHouse, "Sarandë", "Butrint road", 0, 50, 5, 15, 4.0, 5, 3, 1, ["Historic", "Nature"], ["Free WiFi", "Air conditioning", "Breakfast included", "Parking"], "A welcoming guesthouse on the road to the ancient city of Butrint.", 3),
        new("Ionian Sky Apartments", PropertyType.Apartment, "Sarandë", "Promenade", 0, 75, 12, 22, 0.9, 8, 4, 2, ["Beach", "City"], ["Free WiFi", "Air conditioning", "Kitchen", "Sea view", "Balcony"], "Top-floor apartments with wraparound terraces over the Ionian.", 2),
        new("Mirror Beach Resort", PropertyType.Resort, "Sarandë", "Pasqyra", 5, 190, 10, 22, 6.0, 12, 3, 1, ["Beach", "Water activities"], ["Free WiFi", "Air conditioning", "Swimming pool", "Sea view", "Breakfast included", "Fitness center", "Jacuzzi"], "Five-star suites carved into the cliffs above the white pebbles of Mirror Beach.", 0),

        new("Ksamil Islands Hotel", PropertyType.Hotel, "Ksamil", "Ksamil Islands", 4, 140, 12, 25, 0.5, 10, 2, 1, ["Beach", "Water activities"], ["Free WiFi", "Air conditioning", "Sea view", "Balcony", "Breakfast included"], "Wake up to the turquoise water and the four little islands of Ksamil. Kayaks included.", 0),
        new("Bora Bora Beach Rooms", PropertyType.GuestHouse, "Ksamil", "Bora Bora Beach", 0, 65, 8, 18, 0.9, 6, 2, 1, ["Beach"], ["Free WiFi", "Air conditioning", "Private bathroom"], "A short stroll from Bora Bora beach, with a sunny shared terrace.", 3),
        new("Ksamil Blue Villa", PropertyType.Villa, "Ksamil", "Ksamil Islands", 0, 240, 8, 20, 1.2, 1, 8, 4, ["Beach"], ["Free WiFi", "Private pool", "Sea view", "Kitchen", "Parking", "Family rooms"], "A large family villa with a private pool and direct paths down to the coves.", 1),
        new("Lemon Grove Apartments", PropertyType.Apartment, "Ksamil", "Centre", 0, 80, 10, 20, 0.4, 5, 4, 2, ["Beach", "Village"], ["Free WiFi", "Air conditioning", "Kitchen", "Balcony"], "Two-bedroom apartments in a lemon grove, five minutes from the beach.", 2),

        new("Himarë Old Town Stone House", PropertyType.GuestHouse, "Himarë", "Old Town", 0, 70, 10, 20, 2.5, 4, 2, 1, ["Historic", "Village"], ["Free WiFi", "Breakfast included", "Sea view"], "A restored stone house inside Himarë castle, with a terrace over the bay.", 2),
        new("Livadhi Beach Hotel", PropertyType.Hotel, "Himarë", "Livadhi", 3, 90, 12, 25, 1.8, 10, 3, 1, ["Beach"], ["Free WiFi", "Air conditioning", "Sea view", "Parking", "Breakfast included"], "Steps from the long white beach at Livadhi, one of the cleanest on the Riviera.", 3),
        new("Jale Bay Bungalows", PropertyType.Resort, "Himarë", "Jale", 0, 125, 12, 25, 9.0, 8, 3, 1, ["Beach", "Water activities", "Nature"], ["Free WiFi", "Air conditioning", "Sea view", "Breakfast included"], "Wooden bungalows above the tiny cove of Jale, with snorkelling right off the rocks.", 1),
        new("Riviera Cliff Apartments", PropertyType.Apartment, "Himarë", "Potami", 0, 85, 10, 20, 1.1, 6, 4, 2, ["Beach"], ["Free WiFi", "Air conditioning", "Kitchen", "Sea view", "Balcony"], "Sea-view apartments above Potami beach and the village tavernas.", 0),

        new("Mangalem Heritage Hotel", PropertyType.Hotel, "Berat", "Mangalem", 4, 90, 15, 25, 0.3, 9, 2, 1, ["Historic", "City"], ["Free WiFi", "Air conditioning", "Breakfast included", "Non-smoking rooms"], "An Ottoman merchant's house in the 'city of a thousand windows', with views of the Osum river.", 0),
        new("Gorica Riverside Rooms", PropertyType.GuestHouse, "Berat", "Gorica", 0, 50, 8, 18, 0.5, 5, 2, 1, ["Historic"], ["Free WiFi", "Breakfast included", "Private bathroom"], "Across the Gorica bridge, with a balcony facing Mangalem's white houses.", 3),
        new("Berat Castle Guesthouse", PropertyType.GuestHouse, "Berat", "Kala", 0, 60, 10, 20, 1.2, 4, 3, 1, ["Historic", "Village"], ["Free WiFi", "Breakfast included", "Family rooms"], "Sleep inside the walls of Berat castle, a living neighbourhood since the 13th century.", 2),
        new("Osum Canyon Lodge", PropertyType.Resort, "Berat", "Çorovodë road", 3, 95, 12, 25, 38.0, 6, 4, 2, ["Nature", "Water activities", "Mountain"], ["Free WiFi", "Parking", "Breakfast included", "Family rooms"], "A base for rafting the Osum canyon, with guides and gear on site.", 1),

        new("Gjirokastër Stone Mansion", PropertyType.Hotel, "Gjirokastër", "Old Bazaar", 4, 85, 12, 22, 0.2, 8, 2, 1, ["Historic", "City"], ["Free WiFi", "Air conditioning", "Breakfast included", "Non-smoking rooms"], "A tower house in the UNESCO old town, restored with carved ceilings and stone floors.", 0),
        new("Castle Hill Rooms", PropertyType.GuestHouse, "Gjirokastër", "Castle Hill", 0, 45, 5, 15, 0.6, 5, 2, 1, ["Historic"], ["Free WiFi", "Breakfast included"], "Cosy rooms under the castle walls, with breakfast on a terrace over the valley.", 3),
        new("Drino Valley Retreat", PropertyType.Villa, "Gjirokastër", "Drino Valley", 0, 150, 10, 25, 6.5, 1, 6, 3, ["Nature", "Village"], ["Free WiFi", "Private pool", "Kitchen", "Parking", "Pet friendly"], "A country villa with a pool among the vineyards of the Drino valley.", 1),

        new("Theth Valley Guesthouse", PropertyType.GuestHouse, "Theth", "Village centre", 0, 45, 5, 15, 0.3, 6, 3, 1, ["Mountain", "Nature", "Village"], ["Free WiFi", "Breakfast included", "Family rooms"], "Traditional stone guesthouse with three home-cooked meals a day and the Accursed Mountains on every side.", 2),
        new("Blue Eye Chalet", PropertyType.Villa, "Theth", "Ndërlysaj", 0, 120, 10, 25, 4.0, 1, 6, 3, ["Mountain", "Nature", "Water activities"], ["Kitchen", "Parking", "Family rooms", "Pet friendly"], "A timber chalet on the trail to Theth's Blue Eye pool. Wood stove, mountain views, total quiet.", 1),
        new("Lock-in Tower Lodge", PropertyType.GuestHouse, "Theth", "Kulla", 0, 60, 8, 18, 0.8, 4, 2, 1, ["Mountain", "Historic", "Village"], ["Breakfast included", "Private bathroom"], "Rooms beside the 400-year-old lock-in tower, the symbol of Theth.", 3),
        new("Peaks of the Balkans Hut", PropertyType.Hostel, "Theth", "Valbona pass", 0, 30, 5, 15, 6.0, 10, 1, 1, ["Mountain", "Nature"], ["Breakfast included"], "A hikers' hut on the Valbona pass trail. Bunks, hot showers and a big communal dinner.", 2),

        new("Shkodër Lake Resort", PropertyType.Resort, "Shkodër", "Shirokë", 4, 105, 12, 22, 5.0, 12, 3, 1, ["Nature", "Water activities"], ["Free WiFi", "Air conditioning", "Swimming pool", "Breakfast included", "Parking", "Family rooms"], "On the shore of Lake Shkodër, with kayaks, cycling routes and lake fish on the menu.", 0),
        new("Pedonalja Boutique Hotel", PropertyType.Hotel, "Shkodër", "Pedonalja", 3, 70, 10, 20, 0.2, 10, 2, 1, ["City", "Historic"], ["Free WiFi", "Air conditioning", "Breakfast included"], "A colourful townhouse hotel on Shkodër's pedestrian street, with bikes to borrow.", 3),
        new("Rozafa View Apartments", PropertyType.Apartment, "Shkodër", "Rozafa", 0, 55, 8, 18, 2.0, 5, 4, 2, ["Historic", "Nature"], ["Free WiFi", "Air conditioning", "Kitchen", "Balcony"], "Apartments looking up at Rozafa castle where three rivers meet.", 2),
        new("Tirana Central Hostel", PropertyType.Hostel, "Tirana", "Skanderbeg Square", 0, 25, 5, 15, 0.4, 12, 1, 1, ["City"], ["Free WiFi", "Air conditioning"], "A social hostel five minutes from the square, with a bar in the courtyard.", 3),
    ];

    private static readonly (string Name, string Email)[] Owners =
    [
        ("Arben Hoxha", "owner@bookadeal.test"),
        ("Elira Shehu", "elira@bookadeal.test"),
        ("Gentian Kola", "gentian@bookadeal.test"),
        ("Blerina Marku", "blerina@bookadeal.test"),
    ];

    private static readonly (string Name, string Email)[] Guests =
    [
        ("Ana Lewis", "guest@bookadeal.test"),
        ("Luca Bianchi", "luca@bookadeal.test"),
        ("Sophie Martin", "sophie@bookadeal.test"),
        ("Jonas Weber", "jonas@bookadeal.test"),
        ("Emma Clarke", "emma@bookadeal.test"),
        ("Daniel Novak", "daniel@bookadeal.test"),
    ];

    private static readonly (int Score, string Comment)[] ReviewPool =
    [
        (10, "Spotless, friendly hosts and the location could not be better. We would come back tomorrow."),
        (9, "Great value, especially with the deal price. Breakfast was generous and the room was quiet."),
        (9, "Beautiful views and very comfortable beds. Check-in was quick and easy."),
        (8, "Lovely stay overall. The room was a little smaller than the photos suggest, but very clean."),
        (10, "The host went out of their way to help with tips and transfers. A real highlight of our trip."),
        (8, "Good location and helpful staff. Parking can be tricky in the evening."),
        (9, "Felt like home. Perfect for a few days of exploring the area."),
        (7, "Decent place for the price. WiFi was patchy, but everything else was fine."),
        (9, "We got the stay for less than the list price and it was still worth every euro."),
        (10, "Stunning! The photos don't do it justice."),
    ];

    public static async Task EnsureSeededAsync(AppDbContext db, IPasswordHasher<User> hasher, string password = DemoPassword)
    {
        if (await db.Users.AnyAsync()) return;

        var rnd = new Random(2026);
        var today = Clock.Today;

        db.Settings.Add(new PlatformSettings());

        User NewUser(string name, string email, UserRole role, int daysAgo)
        {
            var u = new User { FullName = name, Email = email, Role = role, CreatedAt = DateTime.UtcNow.AddDays(-daysAgo) };
            u.PasswordHash = hasher.HashPassword(u, password);
            db.Users.Add(u);
            return u;
        }

        NewUser("Platform Admin", "admin@bookadeal.test", UserRole.Admin, 400);
        var owners = Owners.Select((o, i) => NewUser(o.Name, o.Email, UserRole.Owner, 380 - i * 20)).ToList();
        var guests = Guests.Select((g, i) => NewUser(g.Name, g.Email, UserRole.Guest, 200 - i * 15)).ToList();
        await db.SaveChangesAsync();

        // ---------- Listings ----------
        var properties = new List<Property>();
        for (var i = 0; i < Listings.Length; i++)
        {
            var d = Listings[i];
            var photos = new List<string> { Photo(Exteriors[i % Exteriors.Length]) };
            for (var k = 0; k < 4; k++) photos.Add(Photo(Rooms[(i * 3 + k) % Rooms.Length]));

            var p = new Property
            {
                Name = d.Name, Type = d.Type, City = d.City, Area = d.Area, Stars = d.Stars,
                Address = $"{d.Area}, {d.City}",
                Description = d.Blurb + "\n\n" + Filler(d),
                DistanceFromCenterKm = d.Km, RoomTypes = RoomsFor(d),
                AutoAcceptDiscountPercent = d.Auto, ManualApprovalDiscountPercent = d.Manual,
                Latitude = Pins[d.Name].Lat, Longitude = Pins[d.Name].Lng,
                Tags = [.. d.Tags], Facilities = [.. d.Facilities], Photos = photos,
                OwnerId = owners[d.Owner].Id,
                Status = PropertyStatus.Active,
                Rating = Math.Round(7.6 + rnd.NextDouble() * 2.2, 1),
                ReviewCount = rnd.Next(18, 640),
                CreatedAt = DateTime.UtcNow.AddDays(-rnd.Next(30, 360)),
            };
            properties.Add(p);
        }

        // Two brand-new listings, still without reviews.
        properties.Add(new Property
        {
            Name = "Dhërmi Sunset Studios", Type = PropertyType.Apartment, City = "Himarë", Area = "Dhërmi", Address = "Dhërmi, Himarë",
            Description = "Brand-new studios above Dhërmi beach, each with a sea-view terrace.", DistanceFromCenterKm = 12,
            RoomTypes =
            [
                new RoomType { Name = "Studio with sea view", Units = 6, MaxGuests = 2, Bedrooms = 0, BasePricePerNight = 90, WeekendPricePerNight = 110 },
                new RoomType { Name = "One-bedroom apartment", Units = 2, MaxGuests = 4, Bedrooms = 1, BasePricePerNight = 130, WeekendPricePerNight = 155, SortOrder = 1 },
            ],
            AutoAcceptDiscountPercent = 10, ManualApprovalDiscountPercent = 20,
            Tags = ["Beach"], Facilities = ["Free WiFi", "Air conditioning", "Sea view", "Kitchen"],
            Photos = [Photo(Exteriors[3]), Photo(Rooms[7])], OwnerId = owners[0].Id, Status = PropertyStatus.Active,
            Latitude = Pins["Dhërmi Sunset Studios"].Lat, Longitude = Pins["Dhërmi Sunset Studios"].Lng,
            CreatedAt = DateTime.UtcNow.AddDays(-2),
        });
        properties.Add(new Property
        {
            Name = "Valbona River Cabins", Type = PropertyType.Villa, City = "Theth", Area = "Valbona", Address = "Valbona valley",
            Description = "Three wooden cabins on the Valbona river, at the end of the Peaks of the Balkans trail.", DistanceFromCenterKm = 30,
            RoomTypes = [new RoomType { Name = "Two-bedroom cabin", Units = 3, MaxGuests = 4, Bedrooms = 2, BasePricePerNight = 75 }],
            AutoAcceptDiscountPercent = 8, ManualApprovalDiscountPercent = 18,
            Tags = ["Mountain", "Nature"], Facilities = ["Parking", "Kitchen", "Family rooms"],
            Photos = [Photo(Exteriors[8])], OwnerId = owners[2].Id, Status = PropertyStatus.Active,
            Latitude = Pins["Valbona River Cabins"].Lat, Longitude = Pins["Valbona River Cabins"].Lng,
            CreatedAt = DateTime.UtcNow.AddDays(-1),
        });

        db.Properties.AddRange(properties);
        await db.SaveChangesAsync();

        // ---------- Past stays with reviews ----------
        var commission = 15m;
        foreach (var p in properties.Where(p => p.Status == PropertyStatus.Active))
        {
            var count = rnd.Next(1, 4);
            for (var k = 0; k < count; k++)
            {
                var guest = guests[rnd.Next(1, guests.Count)];
                var nights = rnd.Next(2, 6);
                var checkIn = today.AddDays(-rnd.Next(20, 160));
                var room = p.RoomTypes[0];
                var list = room.BasePricePerNight * nights;
                var source = (BookingSource)rnd.Next(0, 3);
                var paid = source == BookingSource.ListPrice ? list : Math.Round(list * (1 - p.AutoAcceptDiscountPercent / 100m));
                var (score, comment) = ReviewPool[rnd.Next(ReviewPool.Length)];
                var b = new Booking
                {
                    Reference = References.NewBookingReference(), PropertyId = p.Id, RoomType = room, GuestId = guest.Id,
                    CheckIn = checkIn, CheckOut = checkIn.AddDays(nights), Rooms = 1, Guests = Math.Min(2, room.MaxGuests),
                    ListTotal = list, PaidTotal = paid, CommissionAmount = Math.Round(paid * commission / 100, 2),
                    Source = source, Status = BookingStatus.Completed,
                    CreatedAt = checkIn.AddDays(-rnd.Next(5, 40)).ToDateTime(new TimeOnly(10, 0), DateTimeKind.Utc),
                };
                b.Review = new Review
                {
                    PropertyId = p.Id, GuestId = guest.Id, Score = score, Comment = comment,
                    CreatedAt = b.CheckOut.ToDateTime(new TimeOnly(18, 0), DateTimeKind.Utc),
                };
                db.Bookings.Add(b);
            }
        }

        // ---------- Recent bookings, so the admin chart has a shape ----------
        var active = properties.Where(p => p.Status == PropertyStatus.Active).ToList();
        for (var k = 0; k < 40; k++)
        {
            var p = active[rnd.Next(active.Count)];
            var guest = guests[rnd.Next(1, guests.Count)];
            var nights = rnd.Next(2, 5);
            var checkIn = today.AddDays(rnd.Next(10, 80));
            var room = p.RoomTypes[0];
            var list = room.BasePricePerNight * nights;
            var source = (BookingSource)rnd.Next(0, 4);
            var discount = source switch
            {
                BookingSource.ListPrice => 0,
                BookingSource.InstantDeal => p.AutoAcceptDiscountPercent,
                _ => (p.AutoAcceptDiscountPercent + p.ManualApprovalDiscountPercent) / 2,
            };
            var paid = Math.Round(list * (1 - discount / 100m));
            db.Bookings.Add(new Booking
            {
                Reference = References.NewBookingReference(), PropertyId = p.Id, RoomType = room, GuestId = guest.Id,
                CheckIn = checkIn, CheckOut = checkIn.AddDays(nights), Rooms = 1, Guests = Math.Min(2, room.MaxGuests),
                ListTotal = list, PaidTotal = paid, CommissionAmount = Math.Round(paid * commission / 100, 2),
                Source = source, Status = k % 13 == 0 ? BookingStatus.Cancelled : BookingStatus.Confirmed,
                CreatedAt = DateTime.UtcNow.AddDays(-rnd.Next(0, 30)).AddHours(-rnd.Next(0, 24)),
            });
        }
        await db.SaveChangesAsync();

        // ---------- The demo guest's own trips and offers ----------
        var demoGuest = guests[0];
        var skanderbeg = properties.First(p => p.Name == "Skanderbeg Square Hotel");
        var gjirokaster = properties.First(p => p.Name == "Gjirokastër Stone Mansion");
        var grandPark = properties.First(p => p.Name == "Grand Park Residence");
        var golem = properties.First(p => p.Name == "Golem Beach Resort");
        var mangalem = properties.First(p => p.Name == "Mangalem Heritage Hotel");

        var upcomingIn = today.AddDays(21);
        db.Bookings.Add(new Booking
        {
            Reference = References.NewBookingReference(), PropertyId = skanderbeg.Id, RoomType = skanderbeg.RoomTypes[0], GuestId = demoGuest.Id,
            CheckIn = upcomingIn, CheckOut = upcomingIn.AddDays(3), Rooms = 1, Guests = 2,
            ListTotal = 360, PaidTotal = 300, CommissionAmount = 45, Source = BookingSource.InstantDeal,
            CreatedAt = DateTime.UtcNow.AddDays(-3),
        });
        var pastIn = today.AddDays(-30);
        db.Bookings.Add(new Booking
        {
            Reference = References.NewBookingReference(), PropertyId = gjirokaster.Id, RoomType = gjirokaster.RoomTypes[0], GuestId = demoGuest.Id,
            CheckIn = pastIn, CheckOut = pastIn.AddDays(2), Rooms = 1, Guests = 2,
            ListTotal = 170, PaidTotal = 150, CommissionAmount = 22.5m, Source = BookingSource.AcceptedOffer,
            Status = BookingStatus.Completed, CreatedAt = DateTime.UtcNow.AddDays(-45),
        });

        var batch = Guid.NewGuid();
        var offerIn = today.AddDays(35);
        db.Offers.Add(new Offer
        {
            BatchId = batch, PropertyId = grandPark.Id, RoomType = grandPark.RoomTypes[0], GuestId = demoGuest.Id, CheckIn = offerIn, CheckOut = offerIn.AddDays(3),
            Rooms = 1, Guests = 2, ListTotal = 390, Amount = 300, Status = OfferStatus.Countered, CounterAmount = 330,
            GuestMessage = "Celebrating our anniversary, a quiet room would be lovely.",
            OwnerMessage = "Happy anniversary! I can do €330 and add a late check-out.",
            // Countered a few minutes ago; the guest has the rest of the hour to take it.
            CreatedAt = DateTime.UtcNow.AddMinutes(-8), RespondedAt = DateTime.UtcNow.AddMinutes(-5), ExpiresAt = DateTime.UtcNow.AddMinutes(55),
        });
        db.Offers.Add(new Offer
        {
            // An earlier search (Berat, €215) that the owner accepted, so the price is unlocked for the guest.
            BatchId = Guid.NewGuid(), PropertyId = mangalem.Id, RoomType = mangalem.RoomTypes[0], GuestId = demoGuest.Id, CheckIn = offerIn, CheckOut = offerIn.AddDays(3),
            Rooms = 1, Guests = 2, ListTotal = 270, Amount = 215, Status = OfferStatus.Accepted,
            CreatedAt = DateTime.UtcNow.AddMinutes(-20), RespondedAt = DateTime.UtcNow.AddMinutes(-17), ExpiresAt = DateTime.UtcNow.AddMinutes(43),
        });

        // ---------- Offers waiting in the demo owner's inbox ----------
        var ownerListings = properties.Where(p => p.OwnerId == owners[0].Id && p.Status == PropertyStatus.Active).ToList();
        var messages = new[] { "We are flexible on check-in time.", null, "First time in Albania, can't wait!", "Travelling with a baby, is a cot possible?" };
        for (var k = 0; k < 6; k++)
        {
            var p = ownerListings[k % ownerListings.Count];
            var guest = guests[1 + k % (guests.Count - 1)];
            var nights = 2 + k % 3;
            var checkIn = today.AddDays(12 + k * 4);
            var list = p.RoomTypes[0].BasePricePerNight * nights;
            var pct = (p.AutoAcceptDiscountPercent + p.ManualApprovalDiscountPercent) / 2;
            db.Offers.Add(new Offer
            {
                BatchId = Guid.NewGuid(), PropertyId = p.Id, RoomType = p.RoomTypes[0], GuestId = guest.Id, CheckIn = checkIn, CheckOut = checkIn.AddDays(nights),
                Rooms = 1, Guests = 2, ListTotal = list, Amount = Math.Round(list * (1 - pct / 100m)),
                Status = k < 4 ? OfferStatus.Pending : (k == 4 ? OfferStatus.Declined : OfferStatus.Expired),
                GuestMessage = messages[k % messages.Length],
                // Owners get 5 minutes: these arrived 0–3 minutes before the app started.
                CreatedAt = k < 4 ? DateTime.UtcNow.AddMinutes(-k) : DateTime.UtcNow.AddHours(-k),
                ExpiresAt = k < 4 ? DateTime.UtcNow.AddMinutes(5 - k) : DateTime.UtcNow.AddHours(-k).AddMinutes(5),
                RespondedAt = k == 4 ? DateTime.UtcNow.AddHours(-k).AddMinutes(2) : null,
            });
        }

        // A guest whose offer for Golem is still open.
        db.Offers.Add(new Offer
        {
            BatchId = Guid.NewGuid(), PropertyId = golem.Id, RoomType = golem.RoomTypes.First(r => r.MaxGuests >= 3), GuestId = guests[2].Id, CheckIn = today.AddDays(40), CheckOut = today.AddDays(44),
            Rooms = 1, Guests = 3, ListTotal = 380 * 1.1m, Amount = 320, Status = OfferStatus.Pending,
            CreatedAt = DateTime.UtcNow.AddMinutes(-1), ExpiresAt = DateTime.UtcNow.AddMinutes(4),
        });

        await db.SaveChangesAsync();
    }

    private static string Photo(string id) => U + id + Q;

    /// <summary>
    /// The listing's main room type from its definition, plus a couple more for bigger hotels, resorts and hostels,
    /// so the demo shows listings with several kinds of room. Coastal places charge a fifth more at weekends.
    /// </summary>
    private static List<RoomType> RoomsFor(Def d)
    {
        decimal? Weekend(decimal price) => d.Tags.Contains("Beach") ? Math.Round(price * 1.2m) : null;
        decimal Round5(decimal price) => Math.Round(price / 5) * 5;
        var rooms = new List<RoomType>
        {
            new() { Name = Catalog.DefaultRoomName(d.Type, d.Guests, d.Beds), Units = d.Units, MaxGuests = d.Guests, Bedrooms = d.Beds,
                    BasePricePerNight = d.Price, WeekendPricePerNight = Weekend(d.Price) },
        };
        if (d.Type is PropertyType.Hotel or PropertyType.Resort && d.Units >= 8)
        {
            var superior = Round5(d.Price * 1.35m);
            rooms.Add(new() { Name = d.Stars >= 4 ? "Deluxe double with balcony" : "Superior double", Units = Math.Max(2, d.Units / 3),
                              MaxGuests = 2, Bedrooms = 1, BasePricePerNight = superior, WeekendPricePerNight = Weekend(superior) });
            if (d.Facilities.Contains("Family rooms") && d.Guests < 4)
            {
                var family = Round5(d.Price * 1.7m);
                rooms.Add(new() { Name = "Family room", Units = 2, MaxGuests = 4, Bedrooms = 2, BasePricePerNight = family, WeekendPricePerNight = Weekend(family) });
            }
        }
        else if (d.Type == PropertyType.Hostel && d.Guests == 1)
        {
            var privateRoom = Round5(d.Price * 2.4m);
            rooms.Add(new() { Name = "Private double", Units = 2, MaxGuests = 2, Bedrooms = 1, BasePricePerNight = privateRoom, WeekendPricePerNight = Weekend(privateRoom) });
        }
        for (var k = 0; k < rooms.Count; k++) rooms[k].SortOrder = k;
        return rooms;
    }

    private static string Filler(Def d) => d.Type switch
    {
        PropertyType.Hotel => $"Rooms come with fresh linen daily, blackout curtains and rain showers. The front desk is open 24 hours and can arrange transfers, tours and restaurant bookings around {d.City}.",
        PropertyType.Apartment => $"Self check-in with a keypad, a fully equipped kitchen and fast WiFi make it easy to settle in. Supermarkets, cafés and public transport are all within a few minutes' walk.",
        PropertyType.Villa => $"The whole place is yours: private outdoor space, a kitchen built for long dinners and plenty of room for families or friends travelling together. Daily cleaning on request.",
        PropertyType.GuestHouse => $"Your hosts live on site and are happy to share their favourite places in {d.City}. Breakfast uses produce from local farms.",
        PropertyType.Hostel => $"Dorms and private rooms, lockers for every bed, a shared kitchen and plenty of fellow travellers to swap tips with.",
        _ => $"Facilities include on-site dining, daily housekeeping and staff who can arrange excursions across the region.",
    };
}
