using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace BookADeal.Api.Services;

/// <summary>What an anonymous special-deal card stands for. Only the server can read it.</summary>
public sealed record DealTicket(int PropertyId, int RoomTypeId, DateOnly CheckIn, DateOnly CheckOut, int Rooms, int Guests, decimal Amount);

/// <summary>
/// Special deals are shown without the property's name or id. Each card carries an encrypted,
/// time-limited token instead, so the guest can send an offer without learning which property it is.
/// </summary>
public class DealTokenService(IDataProtectionProvider provider)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromHours(6);
    private readonly ITimeLimitedDataProtector _protector =
        provider.CreateProtector("BookADeal.SpecialDeal.v2").ToTimeLimitedDataProtector();

    public string Create(DealTicket ticket) =>
        _protector.Protect(JsonSerializer.Serialize(ticket), Lifetime);

    public DealTicket Read(string token)
    {
        try
        {
            return JsonSerializer.Deserialize<DealTicket>(_protector.Unprotect(token))
                   ?? throw new AppException("This deal is no longer valid. Please search again.");
        }
        catch (Exception e) when (e is not AppException)
        {
            throw new AppException("This deal has expired. Please search again.");
        }
    }
}
