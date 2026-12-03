// Map pins for the seeded listings: invented spots near real places (OpenStreetMap data, adjusted by hand).
// Made with the same rule as tools/demo-listings/generate-listings.mjs. Migration MapsRoomTypesAndInstantListings pins the same
// listings on databases seeded before maps existed.
namespace BookADeal.Api.Data;

public static partial class SeedData
{
    private static readonly Dictionary<string, (double Lat, double Lng)> Pins = new()
    {
        ["Blloku Loft Apartments"] = (41.321815, 19.81833),
        ["Skanderbeg Square Hotel"] = (41.32607, 19.818685),
        ["Grand Park Residence"] = (41.30833, 19.808602),
        ["Tirana e Re Boutique"] = (41.316932, 19.808646),
        ["Pyramid View Suites"] = (41.320922, 19.820268),
        ["Komuna Garden Guesthouse"] = (41.314658, 19.80799),
        ["Dajti Mountain Lodge"] = (41.364009, 19.89044),
        ["Golem Beach Resort"] = (41.249419, 19.522984),
        ["Durrës Old Town Rooms"] = (41.313723, 19.44619),
        ["Adriatic Pearl Hotel"] = (41.293893, 19.505662),
        ["Currila Cliff Villa"] = (41.326028, 19.427138),
        ["Lungomare Suites Vlorë"] = (40.448042, 19.493124),
        ["Radhimë Bay Apartments"] = (40.368952, 19.486535),
        ["Uji i Ftohtë Boutique"] = (40.42176, 19.493746),
        ["Orikum Marina Hotel"] = (40.3315, 19.467938),
        ["Zvërnec Lagoon Retreat"] = (40.517198, 19.40842),
        ["Sarandë Promenade Hotel"] = (39.876354, 20.011692),
        ["Lukovë Olive Villa"] = (39.993688, 19.90687),
        ["Butrint Gate Guesthouse"] = (39.846779, 20.027954),
        ["Ionian Sky Apartments"] = (39.877007, 20.010624),
        ["Mirror Beach Resort"] = (39.803423, 20.007922),
        ["Ksamil Islands Hotel"] = (39.777744, 20.002879),
        ["Bora Bora Beach Rooms"] = (39.772268, 19.999985),
        ["Ksamil Blue Villa"] = (39.776447, 20.003931),
        ["Lemon Grove Apartments"] = (39.766377, 20.004877),
        ["Himarë Old Town Stone House"] = (40.118784, 19.731211),
        ["Livadhi Beach Hotel"] = (40.107766, 19.729106),
        ["Jale Bay Bungalows"] = (40.120137, 19.705402),
        ["Riviera Cliff Apartments"] = (40.09196, 19.756768),
        ["Mangalem Heritage Hotel"] = (40.706269, 19.950075),
        ["Gorica Riverside Rooms"] = (40.702957, 19.946237),
        ["Berat Castle Guesthouse"] = (40.708961, 19.946507),
        ["Osum Canyon Lodge"] = (40.505898, 20.226722),
        ["Gjirokastër Stone Mansion"] = (40.07472, 20.140877),
        ["Castle Hill Rooms"] = (40.072332, 20.13915),
        ["Drino Valley Retreat"] = (40.099854, 20.198895),
        ["Theth Valley Guesthouse"] = (42.39176, 19.782211),
        ["Blue Eye Chalet"] = (42.354287, 19.77089),
        ["Lock-in Tower Lodge"] = (42.384891, 19.783277),
        ["Peaks of the Balkans Hut"] = (42.40512, 19.808492),
        ["Shkodër Lake Resort"] = (42.056826, 19.457827),
        ["Pedonalja Boutique Hotel"] = (42.069894, 19.515389),
        ["Rozafa View Apartments"] = (42.047323, 19.495064),
        ["Tirana Central Hostel"] = (41.32613, 19.817246),
        ["Dhërmi Sunset Studios"] = (40.142417, 19.64292),
        ["Valbona River Cabins"] = (42.446709, 19.882954),
    };
}
