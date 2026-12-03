using System.Security.Claims;
using BookADeal.Api.Contracts;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using BookADeal.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Endpoints;

public static class GuestEndpoints
{
    public static void MapGuestEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/auth");

        auth.MapPost("/register", async (RegisterRequest r, AuthService svc, CancellationToken ct) =>
        {
            var user = await svc.RegisterAsync(r.FullName, r.Email, r.Password, r.AsOwner, ct);
            return new AuthResponse(svc.IssueToken(user), user.ToDto());
        });

        auth.MapPost("/login", async (LoginRequest r, AuthService svc, CancellationToken ct) =>
        {
            var user = await svc.LoginAsync(r.Email, r.Password, ct);
            return new AuthResponse(svc.IssueToken(user), user.ToDto());
        });

        auth.MapGet("/me", async (ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
            (await db.Users.FindAsync([me.UserId()], ct) ?? throw AppException.NotFound()).ToDto())
            .RequireAuthorization();

        // A guest who wants to list a property becomes an owner. They keep guest features.
        auth.MapPost("/become-owner", async (ClaimsPrincipal me, AppDbContext db, AuthService svc, CancellationToken ct) =>
        {
            var user = await db.Users.FindAsync([me.UserId()], ct) ?? throw AppException.NotFound();
            if (user.Role == UserRole.Guest) user.Role = UserRole.Owner;
            await db.SaveChangesAsync(ct);
            return new AuthResponse(svc.IssueToken(user), user.ToDto());
        }).RequireAuthorization();

        // ---------- Bookings ----------
        var bookings = app.MapGroup("/api/bookings").RequireAuthorization();

        bookings.MapPost("/", async (CreateBookingRequest r, ClaimsPrincipal me, BookingService svc, AppDbContext db, CancellationToken ct) =>
        {
            var booking = await svc.BookAsync(me.UserId(), r.PropertyId, r.RoomTypeId,
                new StayRequest(r.CheckIn, r.CheckOut, r.Rooms, r.Guests), r.Budget, r.Note, ct);
            return booking.ToDto();
        });

        bookings.MapGet("/mine", async (ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var id = me.UserId();
            var list = await db.Bookings.AsNoTracking().Include(b => b.Property).Include(b => b.RoomType).Include(b => b.Review)
                .Where(b => b.GuestId == id).OrderByDescending(b => b.CheckIn).ToListAsync(ct);
            return list.Select(b => b.ToDto()).ToList();
        });

        bookings.MapGet("/{id:int}", async (int id, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var b = await db.Bookings.AsNoTracking().Include(x => x.Property).Include(x => x.RoomType).Include(x => x.Review).Include(x => x.Guest)
                        .FirstOrDefaultAsync(x => x.Id == id, ct)
                    ?? throw AppException.NotFound("Booking not found.");
            var userId = me.UserId();
            var isHost = b.Property.OwnerId == userId || me.IsAdmin();
            if (b.GuestId != userId && !isHost) throw AppException.Forbidden();
            return b.ToDto(includeGuest: isHost);
        });

        bookings.MapPost("/{id:int}/cancel", async (int id, ClaimsPrincipal me, AppDbContext db, BookingService svc, CancellationToken ct) =>
        {
            var b = await db.Bookings.Include(x => x.Property).Include(x => x.RoomType).Include(x => x.Review).FirstOrDefaultAsync(x => x.Id == id, ct)
                    ?? throw AppException.NotFound("Booking not found.");
            if (b.GuestId != me.UserId() && !me.IsAdmin()) throw AppException.Forbidden();
            await svc.CancelAsync(b, ct);
            return b.ToDto();
        });

        bookings.MapPost("/{id:int}/review", async (int id, CreateReviewRequest r, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var b = await db.Bookings.Include(x => x.Property).Include(x => x.RoomType).Include(x => x.Review).FirstOrDefaultAsync(x => x.Id == id, ct)
                    ?? throw AppException.NotFound("Booking not found.");
            if (b.GuestId != me.UserId()) throw AppException.Forbidden();
            if (b.Review is not null) throw new AppException("You have already reviewed this stay.");
            if (b.Status == BookingStatus.Cancelled || b.CheckOut > Clock.Today) throw new AppException("You can review a stay after check-out.");
            if (r.Score is < 1 or > 10) throw new AppException("Scores go from 1 to 10.");

            var p = b.Property;
            b.Review = new Review { PropertyId = p.Id, GuestId = b.GuestId, Score = r.Score, Comment = r.Comment.Trim() };
            p.Rating = Math.Round((p.Rating * p.ReviewCount + r.Score) / (p.ReviewCount + 1), 2);
            p.ReviewCount++;
            await db.SaveChangesAsync(ct);
            await db.Entry(b.Review).Reference(x => x.Guest).LoadAsync(ct);
            return b.ToDto();
        });

        // ---------- Offers (guest side) ----------
        var offers = app.MapGroup("/api/offers").RequireAuthorization();

        // A signed-in guest's search sends their budget to the hidden owners. Safe to call again for the same search.
        offers.MapPost("/auto", async (AutoOffersRequest r, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var result = await svc.AutoSendAsync(me.UserId(), r.Tokens, ct);
            return new AutoOffersResponse(result.BatchId, result.Items.Select(i => new AutoOfferItemDto(i.Token, i.Offer.ToLiveDto())).ToList());
        });

        // The results page polls this while owners are answering.
        offers.MapGet("/live", async (string? ids, ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            var wanted = SearchParams.Split(ids).Select(s => int.TryParse(s, out var n) ? n : 0).Where(n => n > 0).Take(50).ToList();
            if (wanted.Count == 0) return [];
            await OfferService.ExpireAsync(db, ct);
            var guestId = me.UserId();
            var list = await db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.RoomType)
                .Where(o => o.GuestId == guestId && wanted.Contains(o.Id)).ToListAsync(ct);
            return list.Select(o => o.ToLiveDto()).ToList();
        });

        offers.MapGet("/{id:int}", async (int id, ClaimsPrincipal me, AppDbContext db, OfferService svc, CancellationToken ct) =>
        {
            await OfferService.ExpireAsync(db, ct);
            return (await svc.LoadForGuestAsync(id, me.UserId(), ct)).ToLiveDto();
        });

        offers.MapGet("/mine", async (ClaimsPrincipal me, AppDbContext db, CancellationToken ct) =>
        {
            await OfferService.ExpireAsync(db, ct);
            var id = me.UserId();
            var list = await db.Offers.AsNoTracking().Include(o => o.Property).Include(o => o.RoomType)
                .Where(o => o.GuestId == id).OrderByDescending(o => o.CreatedAt).Take(300).ToListAsync(ct);
            return list.Select(o => o.ToGuestDto()).ToList();
        });

        offers.MapPost("/{id:int}/withdraw", async (int id, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForGuestAsync(id, me.UserId(), ct);
            await svc.WithdrawAsync(offer, ct);
            return offer.ToLiveDto();
        });

        offers.MapPost("/{id:int}/take-counter", async (int id, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForGuestAsync(id, me.UserId(), ct);
            await svc.TakeCounterAsync(offer, ct);
            return offer.ToLiveDto();
        });

        offers.MapPost("/{id:int}/decline-counter", async (int id, ClaimsPrincipal me, OfferService svc, CancellationToken ct) =>
        {
            var offer = await svc.LoadForGuestAsync(id, me.UserId(), ct);
            await svc.DeclineCounterAsync(offer, ct);
            return offer.ToLiveDto();
        });

        offers.MapPost("/{id:int}/book", async (int id, BookOfferRequest r, ClaimsPrincipal me, OfferService svc, AppDbContext db, CancellationToken ct) =>
        {
            var offer = await svc.LoadForGuestAsync(id, me.UserId(), ct);
            var booking = await svc.BookAsync(offer, r.Note, ct);
            return booking.ToDto();
        });
    }
}
