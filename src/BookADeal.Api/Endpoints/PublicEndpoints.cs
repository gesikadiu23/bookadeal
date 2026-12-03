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
            return new MetaDto(
                Catalog.Facilities, Catalog.Tags, Enum.GetNames<PropertyType>(),
                await db.Properties.Where(p => p.Status == PropertyStatus.Active).Select(p => p.City).Distinct().OrderBy(c => c).ToListAsync(ct),
                s.MaxDiscountPercent, s.OfferResponseMinutes, s.DealHoldMinutes);
        });

        api.MapGet("/destinations", async (AppDbContext db, CancellationToken ct) =>
        {
            var props = await db.Properties.AsNoTracking()
                .Where(p => p.Status == PropertyStatus.Active)
                .Select(p => new { p.City, p.Country, p.BasePricePerNight, p.Rating, p.Photos, p.Tags })
                .ToListAsync(ct);
            return props.GroupBy(p => (p.City, p.Country))
                .Select(g => new DestinationDto(
                    g.Key.City, g.Key.Country, g.Count(), g.Min(p => p.BasePricePerNight),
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
            .Where(p => p.Units >= stay.Rooms && p.MaxGuestsPerUnit * stay.Rooms >= stay.Guests);

        if (!string.IsNullOrWhiteSpace(q.City))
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

        var candidates = await query.ToListAsync(ct);
        var contexts = await stays.LoadAsync(candidates.Select(p => p.Id).ToList(), stay.CheckIn, stay.CheckOut, ct);

        var within = new List<(PropertyCardDto Card, Property P)>();
        var instant = new List<(PropertyCardDto Card, Property P)>();
        var special = new List<(SpecialDealDto Card, Property P)>();
        decimal maxList = 0;

        foreach (var p in candidates)
        {
            var ctx = contexts[p.Id];
            if (!StayService.IsAvailable(p, ctx, stay)) continue;

            var quote = PricingEngine.Quote(p, stay.CheckIn, stay.CheckOut, stay.Rooms, ctx.PriceOverrides);
            maxList = Math.Max(maxList, quote.ListTotal);
            var kind = PricingEngine.Classify(quote, q.Budget);

            switch (kind)
            {
                case DealKind.Standard:
                    within.Add((Card(p, quote, ResultKind.Standard, quote.ListTotal), p));
                    break;
                case DealKind.Instant:
                    instant.Add((Card(p, quote, ResultKind.Instant, q.Budget!.Value), p));
                    break;
                case DealKind.Special:
                    var token = tokens.Create(new DealTicket(p.Id, stay.CheckIn, stay.CheckOut, stay.Rooms, stay.Guests, q.Budget!.Value));
                    special.Add((new SpecialDealDto(
                        token, p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1), p.ReviewCount,
                        Math.Round(p.DistanceFromCenterKm, 1), p.Facilities, p.Tags, p.Bedrooms,
                        q.Budget.Value, PricingEngine.RoundedSavingPercent(quote.ListTotal, q.Budget.Value)), p));
                    break;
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

    private static PropertyCardDto Card(Property p, StayQuote quote, ResultKind kind, decimal pay) => new(
        p.Id, p.Name, p.Type, p.City, p.Area, p.Stars, Math.Round(p.Rating, 1), p.ReviewCount,
        Math.Round(p.DistanceFromCenterKm, 1), p.Photos, p.Facilities, p.Tags, Mapping.Summary(p.Description),
        p.MaxGuestsPerUnit, p.Bedrooms, kind, quote.ListTotal, pay, quote.ListTotal - pay,
        PricingEngine.DealLabel(quote.ListTotal, pay));

    private static async Task<PropertyDetailDto> GetProperty(
        int id, AppDbContext db, StayService stays, HttpContext http, CancellationToken ct,
        [FromQuery] DateOnly? checkIn, [FromQuery] DateOnly? checkOut, [FromQuery] int? rooms, [FromQuery] int? guests, [FromQuery] decimal? budget)
    {
        var p = await db.Properties.AsNoTracking().Include(x => x.Owner)
                    .FirstOrDefaultAsync(x => x.Id == id, ct)
                ?? throw AppException.NotFound("Property not found.");

        // Owners and admins can preview listings that are not live yet.
        var user = http.User;
        var canPreview = user.Identity?.IsAuthenticated == true && (user.IsAdmin() || user.UserId() == p.OwnerId);
        if (p.Status != PropertyStatus.Active && !canPreview) throw AppException.NotFound("Property not found.");

        var reviews = await db.Reviews.AsNoTracking().Include(r => r.Guest)
            .Where(r => r.PropertyId == id).OrderByDescending(r => r.CreatedAt).Take(12).ToListAsync(ct);

        QuoteDto? quoteDto = null;
        if (checkIn is { } ci && checkOut is { } co && co > ci)
        {
            var stay = new StayRequest(ci, co, rooms ?? 1, guests ?? 2);
            var ctx = (await stays.LoadAsync([p.Id], ci, co, ct))[p.Id];
            var quote = PricingEngine.Quote(p, ci, co, stay.Rooms, ctx.PriceOverrides);
            // Only the instant tier is visible here. A budget in the manual range simply sees the list price.
            var kind = PricingEngine.Classify(quote, budget) == DealKind.Instant ? ResultKind.Instant : ResultKind.Standard;
            var pay = kind == ResultKind.Instant ? budget!.Value : quote.ListTotal;
            quoteDto = new QuoteDto(
                ci >= Clock.Today && StayService.IsAvailable(p, ctx, stay),
                quote.Nights.Select(n => new NightDto(n.Date, n.Price)).ToList(),
                stay.Rooms, quote.ListTotal, pay, kind, quote.ListTotal - pay, PricingEngine.DealLabel(quote.ListTotal, pay));
        }

        return new PropertyDetailDto(
            p.Id, p.Name, p.Type, p.Description, p.City, p.Country, p.Area, p.Address, Math.Round(p.DistanceFromCenterKm, 1),
            p.Stars, Math.Round(p.Rating, 1), p.ReviewCount, p.Units, p.MaxGuestsPerUnit, p.Bedrooms, p.BasePricePerNight,
            p.Photos, p.Facilities, p.Tags, p.Owner.FullName.Split(' ')[0], reviews.Select(r => r.ToDto()).ToList(), quoteDto);
    }
}
