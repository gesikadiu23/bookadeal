using System.Globalization;
using BookADeal.Api.Contracts;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Pricing;
using BookADeal.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Endpoints;

public class SearchParams
{
    public string? City { get; set; }
    public DateOnly? CheckIn { get; set; }
    public DateOnly? CheckOut { get; set; }
    public int? Rooms { get; set; }
    public int? Guests { get; set; }
    public decimal? Budget { get; set; }
    /// <summary>Comma-separated. A property matches if it has any of them.</summary>
    public string? Tags { get; set; }
    /// <summary>Comma-separated star ratings, e.g. "4,5".</summary>
    public string? Stars { get; set; }
    /// <summary>Comma-separated property types.</summary>
    public string? Types { get; set; }
    /// <summary>Comma-separated. A property must have all of them.</summary>
    public string? Facilities { get; set; }
    public double? MaxDistanceKm { get; set; }
    public double? MinRating { get; set; }
    /// <summary>recommended | price | rating | distance | savings</summary>
    public string? Sort { get; set; }
    /// <summary>
    /// A map area, "west,south,east,north" in degrees. When given, the search covers that area instead of the city,
    /// and only listings pinned on the map can match.
    /// </summary>
    public string? Bbox { get; set; }

    public (double West, double South, double East, double North)? ParseBbox()
    {
        if (string.IsNullOrWhiteSpace(Bbox)) return null;
        var parts = Bbox.Split(',');
        var n = new double[4];
        if (parts.Length != 4 || !parts.Select((p, i) => double.TryParse(p, NumberStyles.Float, CultureInfo.InvariantCulture, out n[i])).All(ok => ok))
            throw new AppException("The map area isn't valid. Move the map and search again.");
        var (west, south, east, north) = (n[0], n[1], n[2], n[3]);
        if (south is < -90 or > 90 || north is < -90 or > 90 || west is < -180 or > 180 || east is < -180 or > 180 || south >= north || west >= east)
            throw new AppException("The map area isn't valid. Move the map and search again.");
        return (west, south, east, north);
    }

    public static string[] Split(string? csv) =>
        string.IsNullOrWhiteSpace(csv) ? [] : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");

        api.MapGet("/meta", async (AppDbContext db, SettingsService settings, CancellationToken ct) =>
        {
            var s = await settings.GetAsync(ct);
            var pins = await db.Properties.AsNoTracking()
                .Where(p => p.Status == PropertyStatus.Active && p.Latitude != null && p.Longitude != null)
                .Select(p => new { p.City, Lat = p.Latitude!.Value, Lng = p.Longitude!.Value })
                .ToListAsync(ct);
            // The median pin rather than the average, so one listing far out of town doesn't pull the centre away.
            var centers = pins.GroupBy(p => p.City)
                .Select(g => new CityPointDto(g.Key, Median(g.Select(p => p.Lat)), Median(g.Select(p => p.Lng))))
                .OrderBy(c => c.City)
                .ToList();
            return new MetaDto(
                Catalog.Facilities, Catalog.Tags, Enum.GetNames<PropertyType>(),
                await db.Properties.Where(p => p.Status == PropertyStatus.Active).Select(p => p.City).Distinct().OrderBy(c => c).ToListAsync(ct),
                s.MaxDiscountPercent, s.OfferResponseMinutes, s.DealHoldMinutes, centers);
        });

        api.MapGet("/destinations", async (AppDbContext db, CancellationToken ct) =>
        {
            var props = await db.Properties.AsNoTracking()
                .Where(p => p.Status == PropertyStatus.Active)
                .Select(p => new
                {
                    p.City, p.Country, p.Rating, p.Photos, p.Tags,
                    Prices = p.RoomTypes.Where(r => !r.IsArchived).Select(r => r.BasePricePerNight).ToList(),
                })
                .ToListAsync(ct);
            return props.GroupBy(p => (p.City, p.Country))
                .Select(g => new DestinationDto(
                    g.Key.City, g.Key.Country, g.Count(), g.SelectMany(p => p.Prices).DefaultIfEmpty(0).Min(),
                    g.OrderByDescending(p => p.Rating).SelectMany(p => p.Photos).FirstOrDefault(),
                    g.SelectMany(p => p.Tags).GroupBy(t => t).OrderByDescending(t => t.Count()).Take(3).Select(t => t.Key).ToList(),
                    g.OrderByDescending(p => p.Rating).Select(p => p.Photos.FirstOrDefault()).OfType<string>().Distinct().Take(8).ToList()))
                .OrderByDescending(d => d.PropertyCount)
                .ToList();
        });

        api.MapGet("/search", Search);
        api.MapGet("/properties/{id:int}", GetProperty);
    }

    private static async Task<SearchResponse> Search(
        [AsParameters] SearchParams q, AppDbContext db, StayService stays, DealTokenService tokens, CancellationToken ct)
    {
        if (q.CheckIn is not { } checkIn || q.CheckOut is not { } checkOut)
            throw new AppException("Choose check-in and check-out dates.");
        var stay = new StayRequest(checkIn, checkOut, q.Rooms ?? 1, q.Guests ?? 2);
        stay.Validate();
        if (q.Budget is <= 0) throw new AppException("Budget must be more than zero.");

        var query = db.Properties.AsNoTracking()
            .Where(p => p.Status == PropertyStatus.Active && !p.Owner.IsSuspended)
            .Where(p => p.RoomTypes.Any(r => !r.IsArchived && r.Units >= stay.Rooms && r.MaxGuests * stay.Rooms >= stay.Guests));

        var box = q.ParseBbox();
        if (box is { } b)
        {
            // A little wider than the box: hidden deals are matched on their rounded position below.
            const double margin = 0.01;
            query = query.Where(p => p.Latitude != null && p.Longitude != null
                && p.Latitude >= b.South - margin && p.Latitude <= b.North + margin
                && p.Longitude >= b.West - margin && p.Longitude <= b.East + margin);
        }
        else if (!string.IsNullOrWhiteSpace(q.City))
        {
            var city = q.City.Trim().ToLower();
            query = query.Where(p => p.City.ToLower() == city || p.Area.ToLower() == city);
        }

        var stars = SearchParams.Split(q.Stars).Select(s => int.TryParse(s, out var n) ? n : -1).Where(n => n >= 0).ToList();
        if (stars.Count > 0) query = query.Where(p => stars.Contains(p.Stars));

        var types = SearchParams.Split(q.Types).Select(t => Enum.TryParse<PropertyType>(t, true, out var v) ? v : (PropertyType?)null)
            .OfType<PropertyType>().ToList();
        if (types.Count > 0) query = query.Where(p => types.Contains(p.Type));

        if (q.MaxDistanceKm is { } maxKm) query = query.Where(p => p.DistanceFromCenterKm <= maxKm);
        if (q.MinRating is { } minRating) query = query.Where(p => p.Rating >= minRating);

        var tags = SearchParams.Split(q.Tags);
        if (tags.Length > 0) query = query.Where(p => p.Tags.Any(t => tags.Contains(t)));

        foreach (var facility in SearchParams.Split(q.Facilities))
            query = query.Where(p => p.Facilities.Contains(facility));

        var candidates = await query.Include(p => p.RoomTypes.Where(r => !r.IsArchived)).AsSplitQuery().ToListAsync(ct);
        var contexts = await stays.LoadAsync(candidates.SelectMany(p => p.RoomTypes).Select(r => r.Id).ToList(), stay.CheckIn, stay.CheckOut, ct);

        var within = new List<(PropertyCardDto Card, Property P)>();
        var instant = new List<(PropertyCardDto Card, Property P)>();
        var special = new List<(SpecialDealDto Card, Property P)>();
        decimal maxList = 0;

        foreach (var p in candidates)
        {
            // Every room type that's free for this party, priced for the stay.
            var options = p.Offered()
                .Where(r => StayService.IsAvailable(r, contexts[r.Id], stay))
                .Select(r =>
                {
                    var quote = PricingEngine.Quote(p, r, stay.CheckIn, stay.CheckOut, stay.Rooms, contexts[r.Id].PriceOverrides);
                    return new RoomOption(r, quote, PricingEngine.Classify(quote, q.Budget), StayService.UnitsLeft(r, contexts[r.Id], stay));
                })
                .ToList();
            if (options.Count == 0) continue;
            // What it takes to book this listing at list price: its cheapest room. Sizes the budget slider.
            maxList = Math.Max(maxList, options.Min(o => o.Quote.ListTotal));
            var roomCount = p.RoomTypes.Count;

            // One card per listing: the cheapest room within 5% of the budget; else the best room the budget gets instantly;
            // else, as a hidden deal, the room whose owner is most likely to say yes (the smallest discount asked).
            // In a map area, bookable stays count by their pin and hidden deals only by their rounded position,
            // so shrinking the area can't narrow a hidden deal down to its exact pin.
            bool InBox(double? lat, double? lng) => box is not { } a ||
                (lat >= a.South && lat <= a.North && lng >= a.West && lng <= a.East);

            if (options.Where(o => o.Kind == DealKind.Standard).MinBy(o => o.Quote.ListTotal) is { } standard)
            {
                if (!InBox(p.Latitude, p.Longitude)) continue;
                within.Add((Card(p, standard, ResultKind.Standard, standard.Quote.ListTotal, roomCount), p));
            }
            else if (options.Where(o => o.Kind == DealKind.Instant).MaxBy(o => o.Quote.ListTotal) is { } best)
            {
                if (!InBox(p.Latitude, p.Longitude)) continue;
                instant.Add((Card(p, best, ResultKind.Instant, q.Budget!.Value, roomCount), p));
            }
            else if (options.Where(o => o.Kind == DealKind.Special).MinBy(o => o.Quote.ListTotal) is { } hidden)
            {
                if (!InBox(Approximate(p.Latitude), Approximate(p.Longitude))) continue;
                var room = hidden.Room;
                var token = tokens.Create(new DealTicket(p.Id, room.Id, stay.CheckIn, stay.CheckOut, stay.Rooms, stay.Guests, q.Budget!.Value));
                special.Add((new SpecialDealDto(
                    token, p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1), p.ReviewCount,
                    Math.Round(p.DistanceFromCenterKm, 1), p.Facilities, p.Tags, room.Bedrooms,
                    q.Budget.Value, PricingEngine.RoundedSavingPercent(hidden.Quote.ListTotal, q.Budget.Value),
                    Approximate(p.Latitude), Approximate(p.Longitude), room.Name), p));
            }
        }

        var sort = (q.Sort ?? "recommended").ToLowerInvariant();
        return new SearchResponse(
            q.City, stay.CheckIn, stay.CheckOut, stay.Nights, stay.Rooms, stay.Guests, q.Budget,
            Sort(within, sort).ToList(),
            Sort(instant, sort).ToList(),
            // Special deals are listed best-rated first; any order by price would hint at the list price.
            special.OrderByDescending(s => s.P.Rating).ThenBy(s => s.P.DistanceFromCenterKm).Select(s => s.Card).ToList(),
            within.Count + instant.Count + special.Count,
            Math.Ceiling(maxList / 10) * 10);
    }

    private static IEnumerable<PropertyCardDto> Sort(List<(PropertyCardDto Card, Property P)> items, string sort) => (sort switch
    {
        "price" => items.OrderBy(i => i.Card.PayTotal),
        "rating" => items.OrderByDescending(i => i.Card.Rating),
        "distance" => items.OrderBy(i => i.Card.DistanceKm),
        "savings" => items.OrderByDescending(i => i.Card.Savings),
        _ => items.OrderByDescending(i => i.Card.Rating * 10 + (double)(i.Card.ListTotal > 0 ? i.Card.Savings / i.Card.ListTotal * 20 : 0)),
    }).Select(i => i.Card);

    private sealed record RoomOption(RoomType Room, StayQuote Quote, DealKind Kind, int UnitsLeft);

    private static PropertyCardDto Card(Property p, RoomOption o, ResultKind kind, decimal pay, int roomCount) => new(
        p.Id, p.Name, p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1), p.ReviewCount,
        Math.Round(p.DistanceFromCenterKm, 1), p.Photos, p.Facilities, p.Tags, Mapping.Summary(p.Description),
        o.Room.MaxGuests, o.Room.Bedrooms, kind, o.Quote.ListTotal, pay, o.Quote.ListTotal - pay,
        PricingEngine.DealLabel(o.Quote.ListTotal, pay), p.Latitude, p.Longitude,
        o.Room.Id, o.Room.Name, roomCount, o.UnitsLeft);

    /// <summary>Two decimals: a grid of roughly a kilometre, enough to show the area without pointing at the building.</summary>
    private static double? Approximate(double? degrees) => degrees is { } d ? Math.Round(d, 2) : null;

    private static double Median(IEnumerable<double> values)
    {
        var sorted = values.Order().ToList();
        var mid = sorted.Count / 2;
        return Math.Round(sorted.Count % 2 == 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2, 5);
    }

    private static async Task<PropertyDetailDto> GetProperty(
        int id, AppDbContext db, StayService stays, HttpContext http, CancellationToken ct,
        [FromQuery] DateOnly? checkIn, [FromQuery] DateOnly? checkOut, [FromQuery] int? rooms, [FromQuery] int? guests, [FromQuery] decimal? budget)
    {
        var p = await db.Properties.AsNoTracking().Include(x => x.Owner).Include(x => x.RoomTypes)
                    .FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw AppException.NotFound("Property not found.");

        // Owners and admins can preview listings that are not live yet.
        var user = http.User;
        var canPreview = user.Identity?.IsAuthenticated == true && (user.IsAdmin() || user.UserId() == p.OwnerId);
        if (p.Status != PropertyStatus.Active && !canPreview) throw AppException.NotFound("Property not found.");

        var reviews = await db.Reviews.AsNoTracking().Include(r => r.Guest)
            .Where(r => r.PropertyId == id).OrderByDescending(r => r.CreatedAt).Take(12).ToListAsync(ct);

        var offered = p.Offered().ToList();
        var roomTypes = offered.Select(r => r.ToDto()).ToList();
        if (checkIn is { } ci && checkOut is { } co && co > ci)
        {
            var stay = new StayRequest(ci, co, rooms ?? 1, guests ?? 2);
            var contexts = await stays.LoadAsync(offered.Select(r => r.Id).ToList(), ci, co, ct);
            roomTypes = offered.Select(r =>
            {
                var ctx = contexts[r.Id];
                var quote = PricingEngine.Quote(p, r, ci, co, stay.Rooms, ctx.PriceOverrides);
                // Only the instant tier is visible here. A budget in the manual range simply sees the list price.
                var kind = PricingEngine.Classify(quote, budget) == DealKind.Instant ? ResultKind.Instant : ResultKind.Standard;
                var pay = kind == ResultKind.Instant ? budget!.Value : quote.ListTotal;
                return r.ToDto(new QuoteDto(
                    ci >= Clock.Today && StayService.IsAvailable(r, ctx, stay),
                    quote.Nights.Select(n => new NightDto(n.Date, n.Price)).ToList(),
                    stay.Rooms, quote.ListTotal, pay, kind, quote.ListTotal - pay, PricingEngine.DealLabel(quote.ListTotal, pay),
                    StayService.UnitsLeft(r, ctx, stay)));
            }).ToList();
        }

        return new PropertyDetailDto(
            p.Id, p.Name, p.Type, p.Description, p.City, p.Country, p.Area, p.Address, Math.Round(p.DistanceFromCenterKm, 1),
            p.Stars, Math.Round(p.Rating, 1), p.ReviewCount, p.FromPrice(), p.Latitude, p.Longitude, p.Photos, p.Facilities, p.Tags,
            p.Owner.FullName.Split(' ')[0], reviews.Select(r => r.ToDto()).ToList(), roomTypes);
    }
}
