using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace BookADeal.Api.Services;

/// <summary>Every 15 seconds: expire offers nobody answered in time (owners get minutes, not hours), and mark past stays as completed.</summary>
public class BackgroundJobs(IServiceScopeFactory scopes, ILogger<BackgroundJobs> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

                var expired = await OfferService.ExpireAsync(db, ct);
                var today = Clock.Today;
                var completed = await db.Bookings
                    .Where(b => b.Status == BookingStatus.Confirmed && b.CheckOut <= today)
                    .ExecuteUpdateAsync(u => u.SetProperty(b => b.Status, BookingStatus.Completed), ct);

                if (expired + completed > 0)
                    log.LogInformation("Expired {Expired} offers, completed {Completed} bookings", expired, completed);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogError(e, "Background job failed");
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
