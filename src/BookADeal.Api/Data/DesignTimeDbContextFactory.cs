using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace BookADeal.Api.Data;

/// <summary>
/// Lets `dotnet ef migrations add …` build the model without starting the app (which needs secrets).
/// The connection string is only used to pick the SQLite provider; no database is touched.
/// </summary>
public class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite("Data Source=design-time.db").Options);
}
