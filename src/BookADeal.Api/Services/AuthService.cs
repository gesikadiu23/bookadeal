using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BookADeal.Api.Data;
using BookADeal.Api.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace BookADeal.Api.Services;

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "bookadeal";
    public string Audience { get; set; } = "bookadeal-web";
    /// <summary>At least 32 characters. Set a real secret outside development (user secrets or an environment variable).</summary>
    public string SigningKey { get; set; } = "";
    public int LifetimeHours { get; set; } = 72;

    public SymmetricSecurityKey Key() => new(Encoding.UTF8.GetBytes(SigningKey));
}

public class AuthService(AppDbContext db, IPasswordHasher<User> hasher, Microsoft.Extensions.Options.IOptions<JwtOptions> jwt)
{
    public async Task<User> RegisterAsync(string fullName, string email, string password, bool asOwner, CancellationToken ct)
    {
        email = NormalizeEmail(email);
        if (string.IsNullOrWhiteSpace(fullName)) throw new AppException("Please enter your name.");
        if (!email.Contains('@') || email.Length > 200) throw new AppException("Please enter a valid email address.");
        if (password.Length < 8) throw new AppException("Passwords need at least 8 characters.");
        if (await db.Users.AnyAsync(u => u.Email == email, ct)) throw AppException.Conflict("An account with this email already exists.");

        var user = new User { Email = email, FullName = fullName.Trim(), Role = asOwner ? UserRole.Owner : UserRole.Guest };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        return user;
    }

    public async Task<User> LoginAsync(string email, string password, CancellationToken ct)
    {
        email = NormalizeEmail(email);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is null || hasher.VerifyHashedPassword(user, user.PasswordHash, password) == PasswordVerificationResult.Failed)
            throw new AppException("Wrong email or password.", StatusCodes.Status401Unauthorized);
        if (user.IsSuspended) throw AppException.Forbidden("This account is suspended. Contact support.");
        return user;
    }

    public string IssueToken(User user)
    {
        var o = jwt.Value;
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(ClaimTypes.Role, user.Role.ToString()),
        };
        var token = new JwtSecurityToken(
            o.Issuer, o.Audience, claims,
            expires: DateTime.UtcNow.AddHours(o.LifetimeHours),
            signingCredentials: new SigningCredentials(o.Key(), SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
