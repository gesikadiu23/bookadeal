using BookADeal.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace BookADeal.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Property> Properties => Set<Property>();
    public DbSet<RoomType> RoomTypes => Set<RoomType>();
    public DbSet<CalendarDay> CalendarDays => Set<CalendarDay>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<Offer> Offers => Set<Offer>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<PlatformSettings> Settings => Set<PlatformSettings>();

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        // SQLite has no decimal type. Storing money as REAL keeps comparisons and sums in SQL.
        // Remove these two lines when moving to SQL Server or Postgres.
        builder.Properties<decimal>().HaveConversion<double>();
        builder.Properties<decimal?>().HaveConversion<double?>();
        builder.Properties<Enum>().HaveConversion<string>();
        // All times are stored in UTC. SQLite forgets that on the way back, and the JSON would then lack the "Z",
        // so browsers would read deadlines as local time (an hour off in Albania).
        builder.Properties<DateTime>().HaveConversion<UtcConverter>();
        builder.Properties<DateTime?>().HaveConversion<NullableUtcConverter>();
    }

    private sealed class UtcConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class NullableUtcConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue ? (v.Value.Kind == DateTimeKind.Utc ? v : v.Value.ToUniversalTime()) : v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>().HasIndex(u => u.Email).IsUnique();

        b.Entity<Property>(e =>
        {
            e.HasOne(p => p.Owner).WithMany(u => u.Properties).HasForeignKey(p => p.OwnerId);
            e.HasIndex(p => new { p.City, p.Status });
        });

        b.Entity<RoomType>(e =>
        {
            e.HasOne(r => r.Property).WithMany(p => p.RoomTypes).HasForeignKey(r => r.PropertyId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(r => r.PropertyId);
        });

        b.Entity<CalendarDay>(e =>
        {
            e.HasIndex(d => new { d.RoomTypeId, d.Date }).IsUnique();
            e.HasIndex(d => new { d.PropertyId, d.Date });
            e.HasOne(d => d.RoomType).WithMany().HasForeignKey(d => d.RoomTypeId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Booking>(e =>
        {
            e.HasIndex(x => x.Reference).IsUnique();
            e.HasIndex(x => new { x.PropertyId, x.CheckIn, x.CheckOut });
            e.HasIndex(x => new { x.RoomTypeId, x.CheckIn, x.CheckOut });
            e.HasOne(x => x.RoomType).WithMany().HasForeignKey(x => x.RoomTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Guest).WithMany().HasForeignKey(x => x.GuestId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Review).WithOne(r => r.Booking).HasForeignKey<Review>(r => r.BookingId);
        });

        b.Entity<Offer>(e =>
        {
            e.HasIndex(x => x.BatchId);
            e.HasIndex(x => new { x.PropertyId, x.Status });
            e.HasOne(x => x.RoomType).WithMany().HasForeignKey(x => x.RoomTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Guest).WithMany().HasForeignKey(x => x.GuestId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Review>().HasOne(r => r.Guest).WithMany().HasForeignKey(r => r.GuestId).OnDelete(DeleteBehavior.Restrict);
    }
}
