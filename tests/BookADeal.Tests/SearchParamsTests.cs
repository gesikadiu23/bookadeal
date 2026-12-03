using BookADeal.Api.Endpoints;
using BookADeal.Api.Services;

namespace BookADeal.Tests;

public class SearchParamsTests
{
    [Fact]
    public void Map_area_reads_west_south_east_north()
    {
        var box = new SearchParams { Bbox = "19.75,41.30,19.85,41.35" }.ParseBbox();
        Assert.Equal((19.75, 41.30, 19.85, 41.35), box);
    }

    [Fact]
    public void No_map_area_means_no_box() => Assert.Null(new SearchParams().ParseBbox());

    [Theory]
    [InlineData("19.75,41.30,19.85")]        // three numbers
    [InlineData("19.85,41.30,19.75,41.35")]  // west east of east
    [InlineData("19.75,41.35,19.85,41.30")]  // south north of north
    [InlineData("19.75,95,19.85,96")]        // not a latitude
    [InlineData("a,b,c,d")]
    public void Broken_map_areas_are_refused(string bbox) =>
        Assert.Throws<AppException>(() => new SearchParams { Bbox = bbox }.ParseBbox());
}
